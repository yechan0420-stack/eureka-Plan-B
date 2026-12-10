"""SavedLambda — ARCHIVE 관심 상품 저장/목록/삭제 핸들러(I/O 진입점).

하나의 Lambda 가 세 라우트를 처리한다(API Gateway HTTP API payload v2):
  - POST   /saved          저장(본문: NormalizedResult 의 저장 허용 필드)
  - GET    /saved          목록(최신순)
  - DELETE /saved/{savedId} 삭제

사용자 식별(로그인 없음):
  - 요청 헤더 `X-Client-Id` 로 브라우저 단위 UUID v4 를 받는다. UUID v4 가
    아니면 400(VALIDATION_FAILED). 인증이 아니며 위조 가능 — 한계는 README/ABOUT.

도메인 로직은 순수 모듈 saved_item.py(검증·정규화)와 I/O 모듈 saved_store.py
(DynamoDB)로 분리돼 있고, 이 핸들러는 그것들을 조립해 HTTP 응답으로 변환할 뿐이다
(handler.py / upload_handler.py 와 동일한 지연 import·주입 관례).
"""

import json
import os
from typing import Any, Optional

from . import saved_store
from .saved_item import SavedItemError, is_valid_client_id, normalize_saved_item

__all__ = ["handler"]


def _response(status_code: int, body: dict[str, Any]) -> dict[str, Any]:
    """HTTP API payload v2 형식 응답(한글 보존)."""
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body, ensure_ascii=False),
    }


def _error(error_code: str, status_code: int, message: str) -> dict[str, Any]:
    return _response(status_code, {"errorCode": error_code, "message": message})


def _get_header(event: dict[str, Any], name: str) -> Optional[str]:
    """이벤트 헤더에서 대소문자 무시로 값을 찾는다(HTTP API 는 소문자 키로 전달)."""
    headers = event.get("headers") or {}
    lowered = name.lower()
    for key, value in headers.items():
        if isinstance(key, str) and key.lower() == lowered:
            return value
    return None


def _get_method(event: dict[str, Any]) -> str:
    ctx = event.get("requestContext") or {}
    http = ctx.get("http") or {}
    method = http.get("method")
    if isinstance(method, str) and method:
        return method.upper()
    # 폴백(일부 테스트/통합 환경).
    return str(event.get("httpMethod", "")).upper()


def _parse_body(event: dict[str, Any]) -> Any:
    raw = event.get("body")
    if raw is None:
        return None
    if isinstance(raw, (dict, list)):
        return raw
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return None


def _saved_id_from_path(event: dict[str, Any]) -> Optional[str]:
    params = event.get("pathParameters") or {}
    saved_id = params.get("savedId")
    return saved_id if isinstance(saved_id, str) and saved_id else None


def handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """SavedLambda 진입점. 메서드별로 저장/목록/삭제를 처리한다.

    환경변수:
      SAVED_TABLE  — SavedTable 이름(필수).
      AWS_REGION   — 리전(선택, boto3 기본 해석).
    """
    table_name = os.environ.get("SAVED_TABLE")
    if not table_name:
        return _error("INTERNAL_ERROR", 500, "서버 리소스 설정이 올바르지 않습니다.")

    # 1) clientId(X-Client-Id) 검증 — 모든 메서드 공통.
    client_id = _get_header(event, "X-Client-Id")
    if not is_valid_client_id(client_id):
        return _error(
            "VALIDATION_FAILED", 400, "클라이언트 식별자가 올바르지 않습니다."
        )
    assert client_id is not None  # is_valid_client_id 로 보장

    region_name = os.environ.get("AWS_REGION")
    table = saved_store.get_saved_table(table_name, region_name=region_name)
    method = _get_method(event)

    try:
        if method == "GET":
            items = saved_store.list_saved(table, client_id)
            return _response(200, {"items": items})

        if method == "POST":
            payload = _parse_body(event)
            normalized = normalize_saved_item(payload)
            saved = saved_store.save_item(table, client_id, normalized)
            return _response(200, {"item": saved})

        if method == "DELETE":
            saved_id = _saved_id_from_path(event)
            if not saved_id:
                return _error(
                    "VALIDATION_FAILED", 400, "삭제할 항목 식별자가 없습니다."
                )
            saved_store.delete_item(table, client_id, saved_id)
            return _response(200, {"deleted": saved_id})

        return _error("VALIDATION_FAILED", 405, "지원하지 않는 메서드입니다.")
    except SavedItemError as exc:
        return _error(exc.error_code, exc.status_code, exc.message)
