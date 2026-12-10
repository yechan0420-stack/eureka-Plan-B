"""serp_client 단위 테스트 (예시 기반, 실제 네트워크·SSM 없음).

이번 Google Lens 실연동 준비 변경에 대한 결정적 시나리오를 검증한다:

  - timeout 전달: search_visual_matches(timeout=...)가 주입된 http_get에 그대로
    전달된다(핸들러가 환경변수 타임아웃을 끝까지 흘려보낼 수 있어야 함, Req 17.2).
  - country/hl 전달: 주어진 country/hl이 요청 파라미터에 포함된다(Req 8.3~8.5).
  - URLError(타임아웃) 매핑: urllib이 타임아웃을 URLError(reason=socket.timeout)로
    감싸 던져도 _default_http_get이 표준 TimeoutError로 올린다(Req 17.2).
  - SerpApi 오류 응답: HTTP 401→SerpAuthError, 429→SerpRateLimitedError,
    응답 JSON "error" 필드→SerpApiError 로 변환된다(Req 8.5, 17.x).
  - 🔒 보안(Req 21.4): 예외 메시지에 api_key/요청 URL이 노출되지 않는다.

실제 네트워크를 타지 않도록 http_get을 가짜로 주입하고, _default_http_get의
예외 변환은 urllib.request.urlopen을 monkeypatch 해 검증한다.
"""

import socket
import urllib.error

import pytest

from closeller import serp_client


def _fixed_loader(key: str = "TEST_KEY"):
    """고정 api_key를 돌려주는 가짜 로더(실제 SSM 접근 없음)."""

    def _loader() -> str:
        return key

    return _loader


def test_search_visual_matches_passes_timeout_to_http_get():
    """search_visual_matches의 timeout이 주입된 http_get에 그대로 전달된다."""
    captured: dict = {}

    def fake_get(url: str, *, timeout: float) -> dict:
        captured["url"] = url
        captured["timeout"] = timeout
        return {"visual_matches": []}

    serp_client.search_visual_matches(
        image_url="https://example.com/img.jpg",
        api_key_loader=_fixed_loader(),
        http_get=fake_get,
        timeout=25.0,
    )

    assert captured["timeout"] == 25.0


def test_search_visual_matches_includes_country_and_hl():
    """country/hl이 주어지면 요청 URL 파라미터에 포함된다."""
    captured: dict = {}

    def fake_get(url: str, *, timeout: float) -> dict:
        captured["url"] = url
        return {"visual_matches": []}

    serp_client.search_visual_matches(
        image_url="https://example.com/img.jpg",
        api_key_loader=_fixed_loader(),
        country="kr",
        hl="ko",
        http_get=fake_get,
    )

    assert "country=kr" in captured["url"]
    assert "hl=ko" in captured["url"]
    assert "engine=google_lens" in captured["url"]


def test_search_visual_matches_omits_country_hl_when_absent():
    """country/hl이 없으면 요청에 해당 파라미터를 넣지 않는다(없는 값 금지)."""
    captured: dict = {}

    def fake_get(url: str, *, timeout: float) -> dict:
        captured["url"] = url
        return {"visual_matches": []}

    serp_client.search_visual_matches(
        image_url="https://example.com/img.jpg",
        api_key_loader=_fixed_loader(),
        http_get=fake_get,
    )

    assert "country=" not in captured["url"]
    assert "hl=" not in captured["url"]


def test_response_error_field_raises_serpapi_error():
    """응답 JSON에 "error" 문자열이 있으면 SerpApiError로 올린다."""

    def fake_get(url: str, *, timeout: float) -> dict:
        return {"error": "Google hasn't returned any results for this query."}

    with pytest.raises(serp_client.SerpApiError):
        serp_client.search_visual_matches(
            image_url="https://example.com/img.jpg",
            api_key_loader=_fixed_loader(),
            http_get=fake_get,
        )


def test_default_http_get_maps_urlerror_timeout_to_timeouterror(monkeypatch):
    """urllib이 타임아웃을 URLError(reason=socket.timeout)로 감싸면 TimeoutError로 변환."""

    def fake_urlopen(request, timeout=None):
        raise urllib.error.URLError(reason=socket.timeout("timed out"))

    monkeypatch.setattr(serp_client.urllib.request, "urlopen", fake_urlopen)

    with pytest.raises(TimeoutError):
        serp_client._default_http_get(
            "https://serpapi.com/search?engine=google_lens", timeout=1.0
        )


def test_default_http_get_maps_socket_timeout_to_timeouterror(monkeypatch):
    """urllib이 socket.timeout을 직접 던져도 TimeoutError로 변환한다."""

    def fake_urlopen(request, timeout=None):
        raise socket.timeout("timed out")

    monkeypatch.setattr(serp_client.urllib.request, "urlopen", fake_urlopen)

    with pytest.raises(TimeoutError):
        serp_client._default_http_get(
            "https://serpapi.com/search?engine=google_lens", timeout=1.0
        )


def test_default_http_get_maps_http_429_to_rate_limited(monkeypatch):
    """HTTP 429는 SerpRateLimitedError로 변환한다."""

    def fake_urlopen(request, timeout=None):
        raise urllib.error.HTTPError(
            url="https://serpapi.com/search", code=429, msg="Too Many Requests",
            hdrs=None, fp=None,
        )

    monkeypatch.setattr(serp_client.urllib.request, "urlopen", fake_urlopen)

    with pytest.raises(serp_client.SerpRateLimitedError):
        serp_client._default_http_get(
            "https://serpapi.com/search?engine=google_lens", timeout=1.0
        )


def test_default_http_get_maps_http_401_to_auth_error(monkeypatch):
    """HTTP 401은 SerpAuthError로 변환한다."""

    def fake_urlopen(request, timeout=None):
        raise urllib.error.HTTPError(
            url="https://serpapi.com/search", code=401, msg="Unauthorized",
            hdrs=None, fp=None,
        )

    monkeypatch.setattr(serp_client.urllib.request, "urlopen", fake_urlopen)

    with pytest.raises(serp_client.SerpAuthError):
        serp_client._default_http_get(
            "https://serpapi.com/search?engine=google_lens", timeout=1.0
        )


def test_default_http_get_timeout_exception_has_no_api_key(monkeypatch):
    """🔒 타임아웃 변환 예외 메시지에 api_key/요청 URL이 노출되지 않는다(Req 21.4)."""

    def fake_urlopen(request, timeout=None):
        raise urllib.error.URLError(reason=socket.timeout("timed out"))

    monkeypatch.setattr(serp_client.urllib.request, "urlopen", fake_urlopen)

    url = "https://serpapi.com/search?engine=google_lens&api_key=SECRET123"
    with pytest.raises(TimeoutError) as exc_info:
        serp_client._default_http_get(url, timeout=1.0)

    assert "SECRET123" not in str(exc_info.value)
    assert "api_key" not in str(exc_info.value)
