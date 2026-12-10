"""관심 상품 저장(ARCHIVE) 순수 모듈.

ARCHIVE 저장 기능의 **검증·정규화 로직**을 핸들러와 분리한 순수 함수로 담는다
(I/O·boto3·네트워크 의존 없음). 저장할 데이터가 데이터 정직성 규칙을 지키는지
검사하고, 저장용 항목(dict)으로 정규화하는 책임만 진다.

데이터 정직성 규칙(steering):
  - 저장 필드는 검색 결과(NormalizedResult)에 있던 값만 사용한다. 새 값을
    지어내지 않는다.
  - link 는 https 만 허용한다(url_tools 재사용).
  - source 가 "MOCK" 인 결과는 저장을 거부한다(테스트 데이터는 보관하지 않음).
  - 사용자가 올린 원본/크롭 이미지는 저장하지 않는다(image_url 은 검색 결과의
    상품 이미지 URL 일 뿐, 업로드 이미지가 아니다).

식별:
  - clientId 는 로그인 없는 브라우저 단위 구분자다. UUID v4 형식만 허용한다
    (인증이 아니며 위조 가능 — 한계는 README/ABOUT 에 명시).
"""

import re
import time
import uuid
from decimal import Decimal
from typing import Any, Optional

from .url_tools import is_http_scheme

__all__ = [
    "SAVED_TTL_SECONDS",
    "SAVED_MAX_PER_CLIENT",
    "SOURCE_MOCK",
    "SAVED_FIELDS",
    "SavedItemError",
    "is_valid_client_id",
    "is_https_url",
    "normalize_saved_item",
    "build_saved_item",
    "to_public_item",
]

# 저장 항목 TTL: 90일(초). ttl = savedAt + SAVED_TTL_SECONDS 로 고정한다.
SAVED_TTL_SECONDS: int = 90 * 24 * 60 * 60  # 7,776,000

# clientId 당 최대 저장 개수. 초과 시 SAVED_LIMIT 오류.
SAVED_MAX_PER_CLIENT: int = 50

# source 가 이 값이면 저장을 거부한다(테스트 데이터 미보관).
SOURCE_MOCK: str = "MOCK"

# 저장을 허용하는 필드(검색 결과에 있던 값만). savedId/savedAt/ttl 은 서버가 부여.
SAVED_FIELDS: tuple[str, ...] = (
    "title",
    "link",
    "image_url",
    "platform",
    "price",
    "currency",
    "price_sort_value",
    "match_grade",
    "match_type",
    "source",
)

# UUID v4 정규식: 8-4-4-4-12, 세 번째 그룹 첫 자리 '4', 네 번째 그룹 첫 자리 8/9/a/b.
_UUID_V4_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


class SavedItemError(Exception):
    """저장 검증 실패를 나타내는 예외.

    `error_code` 는 프론트가 매핑하는 안정적 코드이며, `status_code` 는 HTTP 상태,
    `message` 는 한국어 안내다. 핸들러가 이를 오류 응답으로 변환한다.
    """

    def __init__(self, error_code: str, status_code: int, message: str) -> None:
        super().__init__(message)
        self.error_code = error_code
        self.status_code = status_code
        self.message = message


def is_valid_client_id(client_id: Optional[str]) -> bool:
    """clientId 가 UUID v4 형식인지 검증한다(로그인 없는 브라우저 단위 구분)."""
    return isinstance(client_id, str) and bool(_UUID_V4_RE.match(client_id))


def is_https_url(url: Any) -> bool:
    """link 가 문자열이고 스킴이 https 인지 검사한다(http 는 거부).

    url_tools.is_http_scheme 는 http/https 둘 다 허용하므로, 여기서는 그 결과에
    더해 스킴이 정확히 'https' 인지까지 확인한다(저장 데이터는 https 만, 요청사항).
    """
    if not isinstance(url, str) or not url:
        return False
    if not is_http_scheme(url):
        return False
    from urllib.parse import urlsplit

    return urlsplit(url).scheme.lower() == "https"


def normalize_saved_item(payload: Any) -> dict[str, Any]:
    """요청 본문에서 저장 허용 필드만 추출·검증해 정규화 dict 를 만든다.

    규칙:
      - payload 는 dict 여야 한다. 아니면 VALIDATION_FAILED.
      - title/link/image_url/platform/price/source 는 비어 있지 않은 문자열이어야
        한다(필수). match_grade/match_type 도 문자열 필수.
      - currency 는 문자열 또는 None. price_sort_value 는 숫자(int/float) 또는 None.
      - link 는 https 만 허용(아니면 VALIDATION_FAILED).
      - source 가 "MOCK" 이면 SAVED_MOCK 거부.
      - 허용 목록(SAVED_FIELDS) 밖의 키는 모두 버린다(새 값 유입 차단).

    반환값은 SAVED_FIELDS 키만 가진 dict 이며, 서버가 savedId/savedAt/ttl 을
    나중에 덧붙인다(build_saved_item).
    """
    if not isinstance(payload, dict):
        raise SavedItemError(
            "VALIDATION_FAILED", 400, "저장할 상품 데이터가 올바르지 않습니다."
        )

    source = payload.get("source")
    if source == SOURCE_MOCK:
        raise SavedItemError(
            "VALIDATION_FAILED", 400, "테스트 데이터(MOCK)는 저장할 수 없습니다."
        )

    required_str = ("title", "link", "image_url", "platform", "price", "source",
                    "match_grade", "match_type")
    for key in required_str:
        value = payload.get(key)
        if not isinstance(value, str) or value == "":
            raise SavedItemError(
                "VALIDATION_FAILED", 400, "저장할 상품 데이터가 올바르지 않습니다."
            )

    link = payload["link"]
    if not is_https_url(link):
        raise SavedItemError(
            "VALIDATION_FAILED", 400, "저장할 수 있는 링크(https)가 아닙니다."
        )

    currency = payload.get("currency")
    if currency is not None and not isinstance(currency, str):
        raise SavedItemError(
            "VALIDATION_FAILED", 400, "저장할 상품 데이터가 올바르지 않습니다."
        )

    price_sort_value = payload.get("price_sort_value")
    if price_sort_value is not None and not isinstance(price_sort_value, (int, float)):
        raise SavedItemError(
            "VALIDATION_FAILED", 400, "저장할 상품 데이터가 올바르지 않습니다."
        )
    # bool 은 int 의 서브클래스이므로 명시적으로 거부한다.
    if isinstance(price_sort_value, bool):
        raise SavedItemError(
            "VALIDATION_FAILED", 400, "저장할 상품 데이터가 올바르지 않습니다."
        )

    normalized: dict[str, Any] = {}
    for key in SAVED_FIELDS:
        normalized[key] = payload.get(key)
    # 필수 문자열은 위에서 보장됨. currency/price_sort_value 는 None 허용.
    return normalized


def build_saved_item(
    client_id: str,
    normalized: dict[str, Any],
    *,
    saved_id: Optional[str] = None,
    saved_at: Optional[int] = None,
) -> dict[str, Any]:
    """정규화된 저장 데이터에 식별·시각 필드를 더해 DynamoDB 저장 항목을 만든다.

    - clientId(PK), savedId(SK, 기본 uuid4), savedAt(epoch 초, 기본 현재), ttl
      (= savedAt + 90일)을 부여한다.
    - normalized 의 SAVED_FIELDS 값만 담는다(새 값 유입 없음).
    """
    effective_saved_at = int(time.time()) if saved_at is None else int(saved_at)
    item: dict[str, Any] = {
        "clientId": client_id,
        "savedId": saved_id if saved_id is not None else str(uuid.uuid4()),
        # savedAt·ttl 은 정수(epoch)라 int 그대로 넣어도 boto3 가 처리한다.
        "savedAt": effective_saved_at,
        "ttl": effective_saved_at + SAVED_TTL_SECONDS,
    }
    for key in SAVED_FIELDS:
        value = normalized.get(key)
        # DynamoDB 는 float 을 거부한다("Float types are not supported. Use Decimal
        # types instead."). price_sort_value 같은 숫자는 Decimal(str(value)) 로
        # 변환해 넣는다. str() 를 거쳐 10진 표현을 보존하므로 값이 바뀌지 않는다
        # (반올림·절삭 없음, 데이터 정직성). None/문자열은 그대로 둔다.
        if key == "price_sort_value" and isinstance(value, (int, float)) and not isinstance(value, bool):
            item[key] = Decimal(str(value))
        else:
            item[key] = value
    return item


def _number_from_dynamo(value: Any) -> Any:
    """DynamoDB 에서 읽은 숫자(Decimal)를 JSON 직렬화 가능한 int/float 로 바꾼다.

    DynamoDB 는 숫자를 Decimal 로 돌려주는데, Python 기본 json.dumps 는 Decimal 을
    직렬화하지 못한다("Object of type Decimal is not JSON serializable"). 정수값
    (예: 43000, epoch)은 int 로, 소수값(예: 29.99)은 float 로 변환한다. 값 자체는
    바꾸지 않는다(반올림·절삭 없음). Decimal 이 아니면 그대로 반환한다.
    """
    if isinstance(value, Decimal):
        # 정수인 Decimal 이면 int, 아니면 float. (29.99 는 float 29.99 로 복원)
        return int(value) if value == value.to_integral_value() else float(value)
    return value


def to_public_item(item: dict[str, Any]) -> dict[str, Any]:
    """DynamoDB 항목을 응답용 공개 dict 로 변환한다.

    프론트가 쓰는 필드: savedId, savedAt, + SAVED_FIELDS. clientId 와 ttl 은
    응답에 포함하지 않는다(clientId 는 요청자가 이미 알고, ttl 은 내부 운영값).

    DynamoDB 에서 읽은 숫자는 Decimal 로 오므로, JSON 직렬화가 가능하도록
    _number_from_dynamo 로 int/float 으로 변환한다(savedAt, price_sort_value).
    """
    saved_at = item.get("savedAt")
    public: dict[str, Any] = {
        "savedId": item.get("savedId"),
        "savedAt": int(saved_at) if saved_at is not None else None,
    }
    for key in SAVED_FIELDS:
        public[key] = _number_from_dynamo(item.get(key))
    return public
