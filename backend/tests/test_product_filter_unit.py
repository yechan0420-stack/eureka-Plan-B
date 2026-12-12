"""비상품 필터·구매 가능성 판정 단위 테스트 (product_filter.py).

신규 순수 모듈 `product_filter`의 세 공개 함수를 구체적·결정적 예시로 검증한다.

- `is_non_product_link`: 연예인 기사·뉴스·인물 소개·백과사전·SNS·동영상 등 비상품
  도메인(또는 하위 도메인)을 True로, 쇼핑/일반 상품 도메인을 False로 판정한다.
  포털(naver/daum)은 뉴스 전용 서브도메인만 비상품으로 보고, 쇼핑 서브도메인은
  막지 않는다(과잉 차단 방지).
- `is_shopping_platform`: Platform_Map(무신사·KREAM·번개장터·후루츠패밀리·eBay·
  Grailed·Vestiaire)과 그 하위 도메인을 쇼핑/중고 거래 플랫폼으로 판정한다.
- `has_purchase_signal`: 쇼핑 플랫폼이거나 가격 정렬값(숫자)이 있으면 구매 가능으로
  본다. bool·None 가격값은 근거로 치지 않는다.

모두 I/O 없는 순수 함수이므로 실제 네트워크·AWS 접근이 없다.
"""

from closeller.product_filter import (
    has_purchase_signal,
    is_non_product_link,
    is_shopping_platform,
)


# --- is_non_product_link: 비상품 도메인 ---------------------------------------


def test_news_and_entertainment_media_are_non_product() -> None:
    """뉴스·연예 매체 도메인은 비상품으로 판정한다."""
    for link in (
        "https://www.yna.co.kr/view/AKR20240101",
        "https://www.dispatch.co.kr/2201234",
        "https://osen.co.kr/article/G1112223334",
        "https://www.chosun.com/entertainments/star/2024/01/01/ABC/",
        "https://news.naver.com/main/read.naver?oid=001&aid=001",
        "https://entertain.naver.com/read?oid=076&aid=000",
    ):
        assert is_non_product_link(link) is True, link


def test_encyclopedia_and_sns_and_video_are_non_product() -> None:
    """백과사전·SNS·동영상 도메인은 비상품으로 판정한다."""
    for link in (
        "https://ko.wikipedia.org/wiki/아이유",
        "https://namu.wiki/w/아이유",
        "https://www.instagram.com/p/ABCDEF/",
        "https://twitter.com/someidol/status/123",
        "https://x.com/someidol/status/123",
        "https://www.youtube.com/watch?v=abcdef",
        "https://youtu.be/abcdef",
        "https://blog.naver.com/someone/22333",
        "https://sometheme.tistory.com/42",
    ):
        assert is_non_product_link(link) is True, link


def test_subdomains_of_blocked_domains_are_non_product() -> None:
    """차단 도메인의 하위 도메인도 비상품으로 판정한다(접미사 매칭)."""
    assert is_non_product_link("https://m.dcinside.com/board/abc") is True
    assert is_non_product_link("https://sports.news1.kr/articles/1") is True


def test_shopping_and_generic_domains_are_not_non_product() -> None:
    """쇼핑/중고 플랫폼과 일반 상품 도메인은 비상품이 아니다."""
    for link in (
        "https://www.musinsa.com/app/goods/123",
        "https://kream.co.kr/products/456",
        "https://m.bunjang.co.kr/products/789",
        "https://www.ebay.com/itm/123",
        "https://shop.example-brand.com/product/1",
        "https://shopping.naver.com/catalog/123",  # 포털 쇼핑 서브도메인은 막지 않음
    ):
        assert is_non_product_link(link) is False, link


def test_lookalike_domain_not_falsely_blocked() -> None:
    """차단 도메인과 접미사가 비슷한 유사 도메인은 오탐하지 않는다."""
    # notyoutube.com 은 youtube.com 의 하위도, 동일도 아니다.
    assert is_non_product_link("https://notyoutube.com/watch") is False
    assert is_non_product_link("https://mytistory.example.com/42") is False


def test_empty_or_hostless_link_is_not_non_product() -> None:
    """호스트를 추출할 수 없으면 비상품 아님(False)으로 둔다."""
    assert is_non_product_link("") is False
    assert is_non_product_link("not-a-url") is False


# --- is_shopping_platform ----------------------------------------------------


def test_known_platforms_are_shopping() -> None:
    """Platform_Map 등록 도메인·하위 도메인은 쇼핑 플랫폼으로 판정한다."""
    for link in (
        "https://www.musinsa.com/app/goods/1",
        "https://kream.co.kr/products/2",
        "https://m.bunjang.co.kr/products/3",
        "https://fruitsfamily.com/product/4",
        "https://www.ebay.com/itm/5",
        "https://www.grailed.com/listings/6",
        "https://www.vestiairecollective.com/x/7",
    ):
        assert is_shopping_platform(link) is True, link


def test_non_platform_is_not_shopping() -> None:
    """Platform_Map에 없는 도메인은 쇼핑 플랫폼이 아니다."""
    assert is_shopping_platform("https://shop.example-brand.com/p/1") is False
    assert is_shopping_platform("https://news.naver.com/x") is False
    assert is_shopping_platform("") is False


# --- has_purchase_signal -----------------------------------------------------


def test_shopping_platform_has_purchase_signal_even_without_price() -> None:
    """쇼핑 플랫폼이면 가격이 없어도(None) 구매 가능 신호로 본다."""
    assert has_purchase_signal("https://www.musinsa.com/app/goods/1", None) is True


def test_price_present_has_purchase_signal_even_on_generic_domain() -> None:
    """가격 정렬값(숫자)이 있으면 일반 도메인이라도 구매 가능 신호로 본다."""
    assert has_purchase_signal("https://shop.example-brand.com/p/1", 59000.0) is True
    assert has_purchase_signal("https://shop.example-brand.com/p/1", 0.0) is True


def test_no_platform_and_no_price_has_no_signal() -> None:
    """쇼핑 플랫폼도 아니고 가격도 없으면 구매 가능 신호가 없다."""
    assert has_purchase_signal("https://shop.example-brand.com/p/1", None) is False


def test_bool_price_value_is_not_a_signal() -> None:
    """bool 가격값(True/False)은 숫자로 치지 않아 신호가 아니다."""
    assert has_purchase_signal("https://shop.example-brand.com/p/1", True) is False
    assert has_purchase_signal("https://shop.example-brand.com/p/1", False) is False
