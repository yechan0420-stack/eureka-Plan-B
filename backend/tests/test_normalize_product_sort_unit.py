"""정규화 비상품 제외·매칭/구매가능성 우선 정렬 단위 테스트 (normalize.py).

검색 정확도 개선분을 검증한다:

- 비상품 제외: 연예인 기사·뉴스·인물 소개·SNS 등 비상품 링크는 결과에서 제외된다
  (product_filter.is_non_product_link를 normalize가 적용).
- 우선 정렬(확장된 _sort_key):
    1. 매칭 정확도 등급(높음 → 보통 → 낮음)
    2. 구매 가능성(쇼핑/중고 플랫폼 또는 가격 있는 결과 우선)
    3. 가격 오름차순
    4. 상품명 가나다순
- 동일 정확도·구매가능성에서 가격 오름차순 유지(기존 Req 9.7 하위 호환).

모든 항목은 필수 필드(title/image/link)·http(s) 스킴·유일 링크를 갖도록 구성해
필수필드(Req 9.2)·스킴(Req 9.8)·중복(Req 9.6) 필터의 영향을 배제하고, 신규 필터와
정렬 거동만 분리해 관찰한다. 순수 함수 테스트라 실제 네트워크·AWS 접근이 없다.
"""

from closeller.match_grade import GRADE_HIGH, GRADE_LOW, GRADE_MEDIUM
from closeller.normalize import normalize_visual_matches


def _item(
    *,
    link: str,
    title: str = "상품",
    price: object = None,
    exact: object = None,
    position: object = None,
) -> dict:
    """필수 필드를 갖춘 visual_matches 항목을 만든다.

    link/price/exact/position 만 테스트 대상으로 주입하고, title/image 는 유효하게
    고정한다(링크가 테스트별로 유일하도록 호출부가 준다).
    """
    item: dict = {
        "title": title,
        "image": "https://img.example.com/a.jpg",
        "link": link,
    }
    if price is not None:
        item["price"] = price
    if exact is not None:
        item["exact_matches"] = exact
    if position is not None:
        item["position"] = position
    return item


def _priced(value: str, extracted: float) -> dict:
    return {"value": value, "currency": "KRW", "extracted_value": extracted}


# --- 비상품 제외 -------------------------------------------------------------


def test_non_product_links_are_excluded() -> None:
    """뉴스·연예 기사·위키·SNS 링크는 결과에서 제외된다."""
    items = [
        _item(link="https://www.dispatch.co.kr/2201234", title="연예 기사"),
        _item(link="https://namu.wiki/w/아이유", title="인물 문서"),
        _item(link="https://www.instagram.com/p/ABC/", title="SNS 게시물"),
        _item(
            link="https://www.musinsa.com/app/goods/1",
            title="실제 상품",
            price=_priced("₩39,000", 39000),
        ),
    ]
    results = normalize_visual_matches(items)
    titles = [r.title for r in results]
    assert titles == ["실제 상품"]
    assert all("기사" not in t and "문서" not in t for t in titles)


def test_all_non_product_yields_empty() -> None:
    """모든 항목이 비상품이면 결과는 빈 목록이다(NO_RESULTS로 이어짐)."""
    items = [
        _item(link="https://news.naver.com/read?oid=1&aid=2"),
        _item(link="https://www.youtube.com/watch?v=abc"),
    ]
    assert normalize_visual_matches(items) == []


# --- 매칭 정확도 우선 정렬 ---------------------------------------------------


def test_match_grade_orders_before_price() -> None:
    """매칭 등급(높음→보통→낮음)이 가격보다 우선한다."""
    items = [
        # 낮음 등급·싼 가격
        _item(
            link="https://www.musinsa.com/app/goods/low",
            title="낮음상품",
            price=_priced("₩1,000", 1000),
            exact=False,
            position=50,
        ),
        # 높음 등급·비싼 가격 (동일 상품 후보 + 상위 순위)
        _item(
            link="https://kream.co.kr/products/high",
            title="높음상품",
            price=_priced("₩900,000", 900000),
            exact=True,
            position=1,
        ),
        # 보통 등급·중간 가격
        _item(
            link="https://www.ebay.com/itm/mid",
            title="보통상품",
            price=_priced("₩50,000", 50000),
            exact=True,
            position=5,
        ),
    ]
    results = normalize_visual_matches(items)
    assert [r.title for r in results] == ["높음상품", "보통상품", "낮음상품"]
    assert [r.match_grade for r in results] == [GRADE_HIGH, GRADE_MEDIUM, GRADE_LOW]


# --- 구매 가능성 우선 정렬 ---------------------------------------------------


def test_purchasable_orders_before_non_purchasable_same_grade() -> None:
    """같은 등급에서 구매 가능(쇼핑 플랫폼/가격 있음) 결과가 먼저 온다."""
    items = [
        # 같은 '낮음' 등급(순위 없음) — 구매 근거 없음(일반 도메인 + 가격 미확인)
        _item(link="https://shop.unknown-site.com/a", title="근거없음"),
        # 같은 '낮음' 등급 — 쇼핑 플랫폼(가격 미확인이어도 구매 가능 신호)
        _item(link="https://www.grailed.com/listings/b", title="중고매물"),
        # 같은 '낮음' 등급 — 일반 도메인이지만 가격 있음(구매 가능 신호)
        _item(
            link="https://shop.unknown-site.com/c",
            title="가격있음",
            price=_priced("₩20,000", 20000),
        ),
    ]
    results = normalize_visual_matches(items)
    # 구매 가능(중고매물·가격있음)이 앞, 근거없음이 맨 뒤.
    assert results[-1].title == "근거없음"
    front_titles = {results[0].title, results[1].title}
    assert front_titles == {"중고매물", "가격있음"}


# --- 동일 정확도·구매가능성에서 가격 오름차순(기존 하위 호환) ----------------


def test_same_grade_and_purchasable_sorted_by_price_ascending() -> None:
    """등급·구매가능성이 같으면 가격 오름차순으로 정렬된다(Req 9.7 유지)."""
    items = [
        _item(
            link="https://www.musinsa.com/app/goods/3",
            title="C",
            price=_priced("₩30,000", 30000),
            exact=True,
            position=2,
        ),
        _item(
            link="https://www.musinsa.com/app/goods/1",
            title="A",
            price=_priced("₩10,000", 10000),
            exact=True,
            position=2,
        ),
        _item(
            link="https://www.musinsa.com/app/goods/2",
            title="B",
            price=_priced("₩20,000", 20000),
            exact=True,
            position=2,
        ),
    ]
    results = normalize_visual_matches(items)
    assert [r.price_sort_value for r in results] == [10000.0, 20000.0, 30000.0]
    assert [r.title for r in results] == ["A", "B", "C"]


def test_equal_everything_falls_back_to_title() -> None:
    """등급·구매가능성·가격이 모두 같으면 상품명 가나다순으로 결정한다."""
    items = [
        _item(
            link="https://www.musinsa.com/app/goods/na",
            title="나",
            price=_priced("₩5,000", 5000),
            exact=True,
            position=1,
        ),
        _item(
            link="https://www.musinsa.com/app/goods/ga",
            title="가",
            price=_priced("₩5,000", 5000),
            exact=True,
            position=1,
        ),
    ]
    results = normalize_visual_matches(items)
    assert [r.title for r in results] == ["가", "나"]
