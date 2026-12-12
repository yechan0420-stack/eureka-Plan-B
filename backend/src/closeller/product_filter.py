"""비상품 결과 필터·구매 가능성 판정(순수 모듈).

정규화 파이프라인(normalize.py)이 사용하는 두 가지 결정을 담당한다:

1. **비상품 제외**: 연예인 기사·뉴스·인물 소개·백과사전·SNS·동영상 등
   "상품 판매 페이지가 아닌" 결과를 결과 목록에서 제외한다. 판단 근거는
   호스트(도메인)다. 아래 `NON_PRODUCT_DOMAINS` 차단목록(또는 그 하위 도메인)에
   해당하면 비상품으로 본다.

2. **구매 가능성 판정**: 결과가 "실제 구매 가능한 의류 상품/중고 매물"로 볼
   근거가 있는지 판정한다. 근거는 (a) 알려진 쇼핑/중고 거래 플랫폼이거나
   (b) 파싱 가능한 가격이 있는 경우다. 이 신호는 정렬에서 구매 가능한 결과를
   앞세우는 데 쓰인다(normalize._sort_key).

I/O·외부 의존성(boto3·네트워크·파일)이 없는 순수 함수만 포함하며, 표준 라이브러리
`urllib.parse`와 형제 순수 모듈(`platform_map`)만 사용한다(design.md 모듈 분리표
원칙과 동일).

데이터 정직성(Req 9.9): 응답에 없는 값을 생성·추론하지 않는다. 비상품 판정은
명시적 차단목록(도메인) 기반이며, 애매한 경우를 임의로 상품/비상품으로 단정하지
않는다. 차단목록에 없는 도메인은 "비상품 아님"으로 보되(과잉 차단 방지), 구매
가능성 신호가 없으면 정렬에서 뒤로 밀릴 뿐 제외되지는 않는다.

동일 입력에 대해 항상 동일한 결과를 반환하는 결정적 함수들로 구성된다.
"""

from urllib.parse import urlsplit

from .platform_map import PLATFORM_MAP

__all__ = [
    "NON_PRODUCT_DOMAINS",
    "is_non_product_link",
    "is_shopping_platform",
    "has_purchase_signal",
]

# ---------------------------------------------------------------------------
# 비상품 도메인 차단목록(단일 출처).
#
# 상품 판매 페이지가 아닌, 대표적인 "정보/미디어/SNS" 도메인을 모은다. 여기(또는
# 그 하위 도메인)에 해당하는 결과는 정규화 단계에서 제외한다. 선택 근거:
#   - 뉴스/연예 기사: 인물·연예인 기사가 Google Lens 인물 매칭으로 섞여 드는 주
#     경로다(naver 뉴스, daum, 조선/중앙/동아, 연합뉴스, 스포츠·연예 매체 등).
#   - 백과사전/위키: namu.wiki, wikipedia — 인물 소개 문서.
#   - 블로그/커뮤니티: tistory, blog.naver, velog, brunch, dcinside 등 — 판매 페이지 아님.
#   - SNS/동영상: instagram, facebook, x/twitter, youtube, tiktok — 상품 식별·구매 불가.
# 키는 선행 `www.`를 제거한 소문자 호스트이며, 하위 도메인은 접미사 매칭으로 함께
# 처리한다(예: `news.naver.com`, `entertain.naver.com` → `naver.com`가 아니라
# 명시된 뉴스 호스트로 잡거나, 포털 뉴스 서브도메인을 개별 등록). 포털(naver/daum)은
# 쇼핑 서브도메인(shopping.naver.com 등)과 섞이지 않도록 **뉴스 전용 서브도메인만**
# 등록한다(포털 루트를 통째로 막지 않는다).
# ---------------------------------------------------------------------------
NON_PRODUCT_DOMAINS: frozenset[str] = frozenset(
    {
        # --- 포털 뉴스/연예 전용 서브도메인(루트 포털은 막지 않는다) ---
        "news.naver.com",
        "entertain.naver.com",
        "sports.naver.com",
        "news.daum.net",
        "entertain.daum.net",
        "sports.daum.net",
        # --- 뉴스/연예 매체 ---
        "yna.co.kr",            # 연합뉴스
        "chosun.com",
        "joongang.co.kr",
        "donga.com",
        "hani.co.kr",
        "khan.co.kr",
        "mk.co.kr",
        "sedaily.com",
        "newsis.com",
        "news1.kr",
        "dispatch.co.kr",       # 연예 매체
        "osen.co.kr",
        "tvreport.co.kr",
        "sportsseoul.com",
        "xportsnews.com",
        "mydaily.co.kr",
        "edaily.co.kr",
        # --- 백과사전/위키 ---
        "wikipedia.org",
        "namu.wiki",
        "wikitree.co.kr",
        # --- 블로그/커뮤니티 ---
        "tistory.com",
        "blog.naver.com",
        "post.naver.com",
        "cafe.naver.com",
        "blog.daum.net",
        "cafe.daum.net",
        "velog.io",
        "brunch.co.kr",
        "dcinside.com",
        "fmkorea.com",
        "ruliweb.com",
        "clien.net",
        # --- SNS/동영상 ---
        "instagram.com",
        "facebook.com",
        "twitter.com",
        "x.com",
        "youtube.com",
        "youtu.be",
        "tiktok.com",
        "pinterest.com",
        "threads.net",
    }
)


def _extract_host(link: str) -> str:
    """URL에서 호스트를 추출해 소문자로 바꾸고 선행 `www.`를 제거한다(내부 헬퍼).

    호스트가 없으면 빈 문자열을 반환한다. platform_map._extract_host와 동일 규칙을
    쓰되, 순수 모듈 간 의존을 단순하게 유지하기 위해 여기서 재구현한다(둘 다
    표준 라이브러리만 사용하는 작은 헬퍼).
    """
    host = urlsplit(link).hostname or ""
    host = host.lower()
    if host.startswith("www."):
        host = host[len("www.") :]
    return host


def _host_matches(host: str, domains: frozenset[str]) -> bool:
    """호스트가 집합의 도메인과 정확히 일치하거나 그 하위 도메인인지 판정한다.

    점 경계를 확인하므로(`host == domain` 또는 `host`가 `"." + domain`으로 끝남)
    `notnaver.com` 같은 유사 도메인을 오탐하지 않는다. platform_map의 하위 도메인
    매칭과 동일한 규칙이다.
    """
    for domain in domains:
        if host == domain or host.endswith("." + domain):
            return True
    return False


def is_non_product_link(link: str) -> bool:
    """링크가 비상품(뉴스·연예 기사·인물 소개·SNS 등) 페이지인지 판정한다.

    호스트가 `NON_PRODUCT_DOMAINS`(또는 그 하위 도메인)에 해당하면 True를 반환한다.
    차단목록에 없는 도메인은 False(비상품 아님)로 보아 과잉 차단을 피한다. 호스트를
    추출할 수 없으면(빈 문자열) False로 둔다 — 스킴·필수필드 필터가 상위에서 이미
    부적합 결과를 걸러내기 때문이다.

    결정적 함수이므로 동일 입력은 항상 동일한 결과를 반환한다.
    """
    host = _extract_host(link)
    if not host:
        return False
    return _host_matches(host, NON_PRODUCT_DOMAINS)


def is_shopping_platform(link: str) -> bool:
    """링크가 알려진 쇼핑/중고 거래 플랫폼인지 판정한다(구매 가능성 신호).

    `platform_map.PLATFORM_MAP`의 도메인(또는 하위 도메인)에 해당하면 True다. 즉
    무신사·KREAM·번개장터·후루츠패밀리(국내)와 eBay·Grailed·Vestiaire(해외) 같은
    실판매/중고 거래 플랫폼이면 구매 가능성이 높다고 본다. Platform_Map을 단일
    출처로 재사용하므로(Req 10.6) 플랫폼 추가 시 이 판정도 자동 반영된다.

    결정적 함수이므로 동일 입력은 항상 동일한 결과를 반환한다.
    """
    host = _extract_host(link)
    if not host:
        return False
    return _host_matches(host, frozenset(PLATFORM_MAP.keys()))


def has_purchase_signal(link: str, price_sort_value: object) -> bool:
    """결과가 "실제 구매 가능"으로 볼 근거가 있는지 판정한다(정렬 신호).

    근거(둘 중 하나라도 성립하면 True):
      - 알려진 쇼핑/중고 거래 플랫폼 링크(`is_shopping_platform`).
      - 파싱 가능한 가격이 있음(`price_sort_value`가 숫자). 가격이 "미확인"이면
        None이 들어오며, 이 경우 가격 근거는 성립하지 않는다.

    `price_sort_value`는 normalize가 산출한 정렬용 숫자값(float) 또는 None이다.
    bool은 숫자로 취급하지 않는다(normalize._coerce_float가 이미 bool을 배제하지만,
    방어적으로 한 번 더 걸러 둔다). 결정적 함수다.
    """
    if is_shopping_platform(link):
        return True
    if isinstance(price_sort_value, bool):
        return False
    return isinstance(price_sort_value, (int, float))
