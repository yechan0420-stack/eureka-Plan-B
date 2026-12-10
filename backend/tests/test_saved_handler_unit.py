"""SavedLambda 핸들러 단위 테스트 (saved_handler).

핸들러 전체 경로(X-Client-Id 검증 → store → 응답 json.dumps)를 확인한다.
특히 Decimal 버그 회귀: 가격(소수·정수)이 섞인 목록을 GET /saved 로 조회할 때
핸들러의 json.dumps(응답 body 직렬화)가 성공해야 한다(예전엔 Decimal 때문에
500 이 났다).

get_saved_table 은 실제 boto3 를 부르므로 가짜 테이블로 monkeypatch 한다.
가짜 query 는 DynamoDB 처럼 숫자를 Decimal 로 돌려준다.
"""

import json
from decimal import Decimal

import pytest

from closeller import saved_handler

CLIENT = "11111111-1111-4111-8111-111111111111"


class FakeTable:
    def __init__(self, items):
        self._items = items

    def query(self, **kwargs):
        return {"Items": self._items}


def _event(method, *, client_id=CLIENT, body=None, saved_id=None):
    headers = {}
    if client_id is not None:
        headers["x-client-id"] = client_id  # HTTP API 는 소문자 헤더 키
    event = {
        "headers": headers,
        "requestContext": {"http": {"method": method}},
    }
    if body is not None:
        event["body"] = json.dumps(body)
    if saved_id is not None:
        event["pathParameters"] = {"savedId": saved_id}
    return event


@pytest.fixture(autouse=True)
def set_table_env(monkeypatch):
    monkeypatch.setenv("SAVED_TABLE", "test-saved-table")
    yield


def _patch_table(monkeypatch, items):
    """get_saved_table 이 가짜 테이블을 돌려주도록 교체한다."""
    table = FakeTable(items)
    monkeypatch.setattr(saved_handler.saved_store, "get_saved_table", lambda *a, **k: table)
    return table


def _dynamo_item(saved_id, saved_at, price_sort_value):
    """DynamoDB 가 돌려주는 형태(숫자가 Decimal)의 항목."""
    return {
        "clientId": CLIENT,
        "savedId": saved_id,
        "savedAt": Decimal(str(saved_at)),
        "title": "상품",
        "link": "https://example.com/p",
        "image_url": "https://example.com/i.jpg",
        "platform": "무신사",
        "price": "$29.99",
        "currency": "USD",
        "price_sort_value": (
            None if price_sort_value is None else Decimal(str(price_sort_value))
        ),
        "match_grade": "보통",
        "match_type": "유사 상품",
        "source": "SERP",
        "ttl": Decimal(str(saved_at + 100)),
    }


def test_invalid_client_id_returns_400(monkeypatch):
    _patch_table(monkeypatch, [])
    res = saved_handler.handler(_event("GET", client_id="not-a-uuid"))
    assert res["statusCode"] == 400
    body = json.loads(res["body"])
    assert body["errorCode"] == "VALIDATION_FAILED"


def test_get_saved_with_decimal_numbers_serializes_ok(monkeypatch):
    # 가격 있는 항목(소수·정수)과 없는 항목을 섞어 둔다 — 전부 Decimal 로 온다.
    items = [
        _dynamo_item("f1", 10, 29.99),
        _dynamo_item("i1", 20, 43000),
        _dynamo_item("n1", 30, None),
    ]
    _patch_table(monkeypatch, items)

    res = saved_handler.handler(_event("GET"))
    # 예전 버그: Decimal 때문에 핸들러 json.dumps 가 터져 500 이 났다. 이제 200.
    assert res["statusCode"] == 200
    # 응답 body 는 이미 핸들러가 json.dumps 한 문자열이어야 한다(= 직렬화 성공).
    assert isinstance(res["body"], str)
    parsed = json.loads(res["body"])
    by_id = {it["savedId"]: it for it in parsed["items"]}
    # 값 보존(반올림·절삭 없음) + JSON 숫자 타입.
    assert by_id["f1"]["price_sort_value"] == 29.99
    assert by_id["i1"]["price_sort_value"] == 43000
    assert by_id["n1"]["price_sort_value"] is None
    # 최신순(savedAt desc).
    assert [it["savedId"] for it in parsed["items"]] == ["n1", "i1", "f1"]
