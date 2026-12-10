"""관심 상품 저장 순수 모듈 속성 테스트 (saved_item).

hypothesis 로 다음 불변식을 확인한다:
  - 생성한 UUID v4 는 항상 is_valid_client_id 를 통과하고, 임의의 비-UUID 문자열은
    통과하지 못한다.
  - normalize_saved_item 결과는 항상 SAVED_FIELDS 키만 가진다(허용 목록 밖 키가
    섞여 들어와도 버려진다 — 새 값 유입 차단).
  - https 가 아닌 링크는 항상 거부된다.
"""

import uuid

from hypothesis import given
from hypothesis import strategies as st

from closeller.saved_item import (
    SAVED_FIELDS,
    SavedItemError,
    is_valid_client_id,
    normalize_saved_item,
)


# Feature: closeller-mvp, Property(saved): 생성한 UUID v4 는 항상 유효, 임의 문자열은 무효
@given(st.integers(min_value=0, max_value=10_000))
def test_generated_uuid4_always_valid(_seed):
    assert is_valid_client_id(str(uuid.uuid4())) is True


@given(st.text(max_size=40))
def test_arbitrary_text_not_uuid(text):
    # uuid 정규식과 우연히 일치할 확률은 사실상 0. 일치하면 실제 uuid 형식이어야 한다.
    if is_valid_client_id(text):
        # 통과했다면 정말 uuid v4 형식이어야 한다(역검증).
        assert uuid.UUID(text).version == 4
    else:
        assert True


def _base_payload():
    return {
        "title": "t",
        "link": "https://example.com/p",
        "image_url": "https://example.com/i.jpg",
        "platform": "무신사",
        "price": "1원",
        "currency": "KRW",
        "price_sort_value": 1,
        "match_grade": "보통",
        "match_type": "유사 상품",
        "source": "SERP",
    }


# Feature: closeller-mvp, Property(saved): 정규화 결과는 SAVED_FIELDS 키만 보유
@given(
    extra_key=st.text(min_size=1, max_size=12).filter(lambda k: k not in SAVED_FIELDS),
    extra_val=st.one_of(st.text(max_size=8), st.integers(), st.none()),
)
def test_normalize_drops_unknown_keys(extra_key, extra_val):
    payload = _base_payload()
    payload[extra_key] = extra_val
    result = normalize_saved_item(payload)
    assert set(result.keys()) == set(SAVED_FIELDS)
    assert extra_key not in result


# Feature: closeller-mvp, Property(saved): https 가 아닌 링크는 항상 거부
@given(
    scheme=st.sampled_from(["http", "ftp", "javascript", "data", "mailto", "file"]),
)
def test_non_https_link_always_rejected(scheme):
    payload = _base_payload()
    payload["link"] = f"{scheme}://example.com/p"
    try:
        normalize_saved_item(payload)
        raised = False
    except SavedItemError:
        raised = True
    assert raised is True
