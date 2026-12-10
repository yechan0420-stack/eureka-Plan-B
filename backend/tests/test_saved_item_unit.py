"""관심 상품 저장 순수 모듈 단위 테스트 (saved_item).

검증·정규화 로직(핸들러와 분리된 순수 함수)을 예시로 확인한다:
  - clientId UUID v4 검증
  - https 링크만 허용(http/기타 거부)
  - MOCK source 저장 거부
  - 필수 필드 누락 거부, 허용 목록 밖 키 제거(새 값 유입 차단)
  - build_saved_item 의 savedId/savedAt/ttl(=savedAt+90일) 부여
실제 AWS/boto3 는 호출하지 않는다(순수 함수).
"""

import pytest

from closeller.saved_item import (
    SAVED_FIELDS,
    SAVED_TTL_SECONDS,
    SavedItemError,
    build_saved_item,
    is_https_url,
    is_valid_client_id,
    normalize_saved_item,
    to_public_item,
)


def _valid_payload(**overrides):
    base = {
        "title": "테스트 니트",
        "link": "https://example.com/p/1",
        "image_url": "https://example.com/i/1.jpg",
        "platform": "무신사",
        "price": "89,000원",
        "currency": "KRW",
        "price_sort_value": 89000,
        "match_grade": "높음",
        "match_type": "동일 상품 후보",
        "source": "SERP",
        # 허용 목록 밖 키(유입 차단 대상)
        "brand": "BRAND",
        "evil": "should-be-dropped",
    }
    base.update(overrides)
    return base


class TestClientId:
    def test_valid_uuid_v4(self):
        assert is_valid_client_id("11111111-1111-4111-8111-111111111111") is True

    @pytest.mark.parametrize(
        "bad",
        [
            None,
            "",
            "not-a-uuid",
            "11111111-1111-1111-8111-111111111111",  # version 1 (세 번째 그룹 '1')
            "11111111-1111-4111-c111-111111111111",  # variant 'c' (8/9/a/b 아님)
            "11111111111141118111111111111111",       # 하이픈 없음
        ],
    )
    def test_invalid(self, bad):
        assert is_valid_client_id(bad) is False


class TestHttpsUrl:
    def test_https_ok(self):
        assert is_https_url("https://example.com/x") is True

    @pytest.mark.parametrize(
        "bad",
        ["http://example.com/x", "ftp://example.com", "javascript:alert(1)", "", None, 123],
    )
    def test_non_https_rejected(self, bad):
        assert is_https_url(bad) is False


class TestNormalize:
    def test_keeps_only_allowed_fields(self):
        result = normalize_saved_item(_valid_payload())
        assert set(result.keys()) == set(SAVED_FIELDS)
        assert "evil" not in result
        # brand 는 SAVED_FIELDS 에 없으므로 저장 대상에서 제외된다.
        assert "brand" not in result
        assert result["title"] == "테스트 니트"
        assert result["price_sort_value"] == 89000

    def test_mock_source_rejected(self):
        with pytest.raises(SavedItemError) as exc:
            normalize_saved_item(_valid_payload(source="MOCK"))
        assert exc.value.status_code == 400

    def test_http_link_rejected(self):
        with pytest.raises(SavedItemError):
            normalize_saved_item(_valid_payload(link="http://example.com/p/1"))

    @pytest.mark.parametrize("missing", ["title", "link", "image_url", "platform", "price", "source"])
    def test_required_field_missing_rejected(self, missing):
        payload = _valid_payload()
        payload[missing] = ""
        with pytest.raises(SavedItemError):
            normalize_saved_item(payload)

    def test_non_dict_rejected(self):
        with pytest.raises(SavedItemError):
            normalize_saved_item("not a dict")

    def test_currency_null_ok(self):
        result = normalize_saved_item(_valid_payload(currency=None, price_sort_value=None))
        assert result["currency"] is None
        assert result["price_sort_value"] is None

    def test_bool_price_sort_value_rejected(self):
        with pytest.raises(SavedItemError):
            normalize_saved_item(_valid_payload(price_sort_value=True))


class TestBuildAndPublic:
    def test_build_sets_ids_and_ttl(self):
        normalized = normalize_saved_item(_valid_payload())
        item = build_saved_item("c" * 8 + "-1111-4111-8111-111111111111", normalized, saved_at=1000)
        assert item["savedAt"] == 1000
        assert item["ttl"] == 1000 + SAVED_TTL_SECONDS
        assert item["savedId"]  # uuid4 생성됨
        assert item["clientId"].endswith("111111111111")

    def test_to_public_excludes_internal(self):
        normalized = normalize_saved_item(_valid_payload())
        item = build_saved_item("11111111-1111-4111-8111-111111111111", normalized, saved_at=1000, saved_id="s1")
        public = to_public_item(item)
        assert public["savedId"] == "s1"
        assert public["savedAt"] == 1000
        assert "clientId" not in public
        assert "ttl" not in public
        assert public["title"] == "테스트 니트"
