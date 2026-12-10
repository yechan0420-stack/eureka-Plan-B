"""관심 상품 저장 I/O 모듈 단위 테스트 (saved_store).

가짜 in-memory DynamoDB Table 을 주입해 실제 AWS 없이 저장/목록/삭제 규칙을
확인한다:
  - 목록은 최신순(savedAt 내림차순)
  - 같은 link 재저장은 중복을 만들지 않고 기존 항목 유지(put_item 미호출)
  - clientId 당 최대 50개, 초과 시 SAVED_LIMIT 오류
  - 삭제는 clientId+savedId 로만

boto3.dynamodb.conditions.Key 를 쓰는 _query_all 을 피하기 위해, 가짜 Table 의
query 는 KeyConditionExpression 을 해석하지 않고 저장된 전체에서 clientId 로
필터링한다(테스트 전용). conditions import 자체는 boto3 가 있어야 하므로,
테스트에서는 list_saved/save_item 이 query 를 호출하기 전에 Key 를 쓰는 부분을
우회하도록 가짜가 전체를 반환한다.
"""

import json
import sys
import types
from decimal import Decimal

import pytest

# 모듈 로드 시점에 진짜 boto3 의 TypeSerializer/Key 를 확보해 둔다.
# (아래 stub_conditions fixture 가 sys.modules["boto3"] 를 가짜로 바꾸므로,
#  그 전에 실제 클래스를 참조로 잡아 둬야 한다.)
from boto3.dynamodb.conditions import Key as _RealKey
from boto3.dynamodb.types import TypeSerializer

from closeller import saved_store
from closeller.saved_item import SAVED_MAX_PER_CLIENT, SavedItemError


class FakeTable:
    """clientId 파티션을 흉내 내는 in-memory Table.

    실제 DynamoDB 규칙을 재현하기 위해:
      - put_item: boto3 TypeSerializer 로 Item 을 직렬화한다. float 이 들어오면
        실제 boto3 처럼 "Float types are not supported..." 로 실패한다. 저장은
        직렬화가 성공한 경우에만 수행한다(원본 dict 를 그대로 보관).
      - query: 저장된 숫자를 DynamoDB 가 돌려주듯 Decimal 로 변환해 반환한다.
    """

    def __init__(self):
        self.items: list[dict] = []
        self.put_calls = 0

    def query(self, **kwargs):
        # 가짜: KeyConditionExpression 객체에서 clientId 를 끌어내기 어려우므로
        # _query_all 이 넘긴 조건 대신, 테스트가 설정한 _client 로 필터한다.
        client = getattr(self, "_client", None)
        items = [it for it in self.items if it["clientId"] == client]
        # DynamoDB 는 숫자를 Decimal 로 돌려준다 — 읽기 경로를 실제처럼 만든다.
        return {"Items": [_to_dynamo_numbers(it) for it in items]}

    def put_item(self, *, Item):
        # 실제 DynamoDB 쓰기 규칙 검사: float 이 있으면 TypeSerializer 가 던진다.
        serializer = TypeSerializer()
        for value in Item.values():
            serializer.serialize(value)  # float → TypeError("Float types are not supported...")
        self.put_calls += 1
        self.items.append(dict(Item))
        return {}

    def delete_item(self, *, Key):
        self.items = [
            it
            for it in self.items
            if not (it["clientId"] == Key["clientId"] and it["savedId"] == Key["savedId"])
        ]
        return {}


def _to_dynamo_numbers(item: dict) -> dict:
    """저장된 항목의 숫자(int/Decimal)를 DynamoDB 가 돌려주듯 Decimal 로 바꾼다.

    실제 DynamoDB 는 모든 숫자를 Decimal 로 반환하므로, 읽기 테스트가 실제와
    같도록 int/Decimal 숫자를 Decimal 로 통일한다(bool 은 숫자로 보지 않음).
    """
    out: dict = {}
    for k, v in item.items():
        if isinstance(v, bool):
            out[k] = v
        elif isinstance(v, int):
            out[k] = Decimal(str(v))
        elif isinstance(v, Decimal):
            out[k] = v
        else:
            out[k] = v
    return out


@pytest.fixture(autouse=True)
def stub_conditions(monkeypatch):
    """boto3.dynamodb.conditions.Key 를 가짜로 대체해 _query_all 이 동작하게 한다.

    _query_all 은 `from boto3.dynamodb.conditions import Key` 후 Key("clientId").eq(id)
    를 만든다. 테스트 FakeTable.query 는 이 객체를 쓰지 않고 self._client 로 필터하므로,
    Key 는 호출만 되면 되는 더미면 충분하다.
    """
    fake_boto3 = types.ModuleType("boto3")
    fake_dynamodb = types.ModuleType("boto3.dynamodb")
    fake_conditions = types.ModuleType("boto3.dynamodb.conditions")

    class _Key:
        def __init__(self, name):
            self.name = name

        def eq(self, value):
            return ("eq", self.name, value)

    fake_conditions.Key = _Key
    fake_dynamodb.conditions = fake_conditions
    fake_boto3.dynamodb = fake_dynamodb

    monkeypatch.setitem(sys.modules, "boto3", fake_boto3)
    monkeypatch.setitem(sys.modules, "boto3.dynamodb", fake_dynamodb)
    monkeypatch.setitem(sys.modules, "boto3.dynamodb.conditions", fake_conditions)
    yield


CLIENT = "11111111-1111-4111-8111-111111111111"


def _norm(link, title="상품"):
    return {
        "title": title,
        "link": link,
        "image_url": "https://example.com/i.jpg",
        "platform": "무신사",
        "price": "1,000원",
        "currency": "KRW",
        "price_sort_value": 1000,
        "match_grade": "보통",
        "match_type": "유사 상품",
        "source": "SERP",
    }


def _table_for(client):
    t = FakeTable()
    t._client = client
    return t


def test_list_newest_first():
    t = _table_for(CLIENT)
    saved_store.save_item(t, CLIENT, _norm("https://example.com/a"), saved_id="a", saved_at=100)
    saved_store.save_item(t, CLIENT, _norm("https://example.com/b"), saved_id="b", saved_at=300)
    saved_store.save_item(t, CLIENT, _norm("https://example.com/c"), saved_id="c", saved_at=200)
    listed = saved_store.list_saved(t, CLIENT)
    assert [it["savedId"] for it in listed] == ["b", "c", "a"]


def test_duplicate_link_keeps_existing():
    t = _table_for(CLIENT)
    first = saved_store.save_item(t, CLIENT, _norm("https://example.com/x", "원본"), saved_id="x1", saved_at=100)
    before = t.put_calls
    again = saved_store.save_item(t, CLIENT, _norm("https://example.com/x", "다른제목"), saved_at=999)
    # 중복이면 put_item 추가 호출 없이 기존 항목(savedId x1, 제목 '원본') 유지.
    assert t.put_calls == before
    assert again["savedId"] == "x1"
    assert again["title"] == "원본"
    assert len(saved_store.list_saved(t, CLIENT)) == 1


def test_limit_exceeded_raises():
    t = _table_for(CLIENT)
    for i in range(SAVED_MAX_PER_CLIENT):
        saved_store.save_item(t, CLIENT, _norm(f"https://example.com/{i}"), saved_id=str(i), saved_at=i)
    with pytest.raises(SavedItemError) as exc:
        saved_store.save_item(t, CLIENT, _norm("https://example.com/over"), saved_at=9999)
    assert exc.value.error_code == "SAVED_LIMIT"
    assert exc.value.status_code == 400


def test_delete_only_matching():
    t = _table_for(CLIENT)
    saved_store.save_item(t, CLIENT, _norm("https://example.com/a"), saved_id="a", saved_at=1)
    saved_store.save_item(t, CLIENT, _norm("https://example.com/b"), saved_id="b", saved_at=2)
    saved_store.delete_item(t, CLIENT, "a")
    remaining = [it["savedId"] for it in saved_store.list_saved(t, CLIENT)]
    assert remaining == ["b"]


# ---------------------------------------------------------------------------
# DynamoDB 숫자 타입(Decimal) 버그 회귀 테스트
#   쓰기: float(29.99) 을 그대로 put 하면 boto3 가 거부 → Decimal 로 변환해야 성공.
#   읽기: DynamoDB 가 숫자를 Decimal 로 돌려줌 → json.dumps 가능하도록 int/float 변환.
# FakeTable.put_item 은 TypeSerializer 로 직렬화하므로 float 이 들어오면 실제처럼
# 실패한다. FakeTable.query 는 숫자를 Decimal 로 돌려줘 읽기 경로를 실제처럼 만든다.
# ---------------------------------------------------------------------------

from closeller.saved_item import normalize_saved_item  # noqa: E402


def _payload(link, price_sort_value, price="가격"):
    return {
        "title": "상품",
        "link": link,
        "image_url": "https://example.com/i.jpg",
        "platform": "무신사",
        "price": price,
        "currency": "USD",
        "price_sort_value": price_sort_value,
        "match_grade": "보통",
        "match_type": "유사 상품",
        "source": "SERP",
    }


def test_save_float_price_sort_value_succeeds_via_decimal():
    # 29.99(float) 는 예전엔 boto3 가 거부했다. 이제 Decimal 변환으로 저장 성공.
    t = _table_for(CLIENT)
    norm = normalize_saved_item(_payload("https://example.com/f", 29.99, "$29.99"))
    saved = saved_store.save_item(t, CLIENT, norm, saved_id="f1", saved_at=10)
    assert t.put_calls == 1
    # 반환(공개 dict)은 JSON 직렬화 가능한 float 로 복원되고 값이 그대로다.
    assert saved["price_sort_value"] == 29.99
    assert isinstance(saved["price_sort_value"], float)


def test_save_integer_and_none_price_sort_value_succeed():
    t = _table_for(CLIENT)
    norm_int = normalize_saved_item(_payload("https://example.com/i", 43000, "43,000원"))
    saved_int = saved_store.save_item(t, CLIENT, norm_int, saved_id="i1", saved_at=20)
    # 정수는 int 로 복원(값 보존).
    assert saved_int["price_sort_value"] == 43000
    assert isinstance(saved_int["price_sort_value"], int)

    norm_none = normalize_saved_item(_payload("https://example.com/n", None, "미확인"))
    saved_none = saved_store.save_item(t, CLIENT, norm_none, saved_id="n1", saved_at=30)
    assert saved_none["price_sort_value"] is None


def test_list_saved_is_json_serializable_and_preserves_values():
    # 가격 있는 항목(소수·정수)과 없는 항목을 섞어 저장한 뒤 목록을 json.dumps.
    t = _table_for(CLIENT)
    saved_store.save_item(
        t, CLIENT, normalize_saved_item(_payload("https://example.com/f", 29.99, "$29.99")),
        saved_id="f1", saved_at=10,
    )
    saved_store.save_item(
        t, CLIENT, normalize_saved_item(_payload("https://example.com/i", 43000, "43,000원")),
        saved_id="i1", saved_at=20,
    )
    saved_store.save_item(
        t, CLIENT, normalize_saved_item(_payload("https://example.com/n", None, "미확인")),
        saved_id="n1", saved_at=30,
    )

    listed = saved_store.list_saved(t, CLIENT)
    # 예전 버그: Decimal 때문에 json.dumps 가 "Object of type Decimal is not JSON
    # serializable" 로 실패했다. 이제 성공해야 한다.
    encoded = json.dumps({"items": listed}, ensure_ascii=False)
    assert isinstance(encoded, str)

    # 값 보존 확인(반올림·절삭 없음). 최신순(savedAt desc): n(30) → i(20) → f(10).
    by_id = {it["savedId"]: it for it in listed}
    assert by_id["f1"]["price_sort_value"] == 29.99
    assert by_id["i1"]["price_sort_value"] == 43000
    assert by_id["n1"]["price_sort_value"] is None
    # savedAt 도 JSON 가능한 int.
    assert isinstance(by_id["f1"]["savedAt"], int)
