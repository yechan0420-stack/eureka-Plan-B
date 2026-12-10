"""handler.run_search_pipeline 의 SerpApi 연동 전달·오류 매핑 단위 테스트.

Google Lens 실연동 준비 변경을 검증한다(실제 네트워크·AWS 없음):

  - country/hl/timeout 전달: 파이프라인에 넘긴 serp_country/serp_hl/serp_timeout이
    search_visual_matches를 거쳐 주입된 serp_http_get 까지 도달한다(Req 8.3~8.5, 17.2).
  - 오류 매핑(Req 17.x):
      * TimeoutError            → SEARCH_TIMEOUT (504)
      * SerpRateLimitedError    → RATE_LIMITED (429)
      * SerpAuthError           → INTERNAL_ERROR (502)
      * SerpApiError("error")   → NO_RESULTS (200)
  - 환경변수 파싱: _read_serp_timeout 기본값·잘못된 값 처리.

cache/rate_limit/cleanup 의 외부 I/O는 monkeypatch로 무력화하고, SerpApi 호출은
가짜 serp_http_get 으로 대체한다. 어떤 경로든 원본 삭제(finally)가 호출되는지도 본다.
"""

import pytest

from closeller import cache, cleanup, handler, rate_limit, serp_client

# validation.validate_image 를 통과하는 최소 유효 PNG 매직 바이트.
_PNG_BYTES = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + b"\x00" * 64


def _event_with_ip(object_key: str = "uploads/x.png") -> dict:
    return {
        "body": {"objectKey": object_key},
        "requestContext": {"http": {"sourceIp": "203.0.113.9"}},
    }


@pytest.fixture
def patched_pipeline_deps(monkeypatch):
    """cache/rate_limit/cleanup 의 외부 의존을 결정적으로 무력화한다."""
    # 캐시 미적중, 저장 no-op.
    monkeypatch.setattr(cache, "lookup", lambda table, h: None)
    monkeypatch.setattr(cache, "store", lambda *a, **k: None)
    # 호출 제한은 항상 통과.
    monkeypatch.setattr(rate_limit, "try_increment", lambda *a, **k: True)
    monkeypatch.setattr(rate_limit, "monthly_counter_id", lambda now: "m")
    monkeypatch.setattr(rate_limit, "ip_daily_counter_id", lambda ip, now: "d")
    # 원본 삭제 호출 여부를 기록.
    deleted: dict = {"called": False}
    monkeypatch.setattr(
        cleanup,
        "delete_original_safe",
        lambda *a, **k: deleted.__setitem__("called", True),
    )
    return deleted


def _run(monkeypatch, patched_pipeline_deps, *, serp_http_get, **pipeline_kwargs):
    """공통 실행 헬퍼: 유효 이미지 로더/presign 을 주입해 파이프라인을 돌린다."""
    return handler.run_search_pipeline(
        event=_event_with_ip(),
        bucket="bucket",
        cache_table=object(),
        counter_table=object(),
        s3_client=object(),
        serp_http_get=serp_http_get,
        api_key_loader=lambda: "TEST_KEY",
        use_mock=False,
        monthly_limit=200,
        ip_daily_limit=5,
        load_object=lambda s3, b, k: (_PNG_BYTES, len(_PNG_BYTES)),
        presign_get=lambda s3, b, k, exp: "https://example.com/presigned",
        now=1_700_000_000,
        **pipeline_kwargs,
    )


def test_pipeline_forwards_country_hl_timeout_to_http_get(
    monkeypatch, patched_pipeline_deps
):
    """serp_country/serp_hl/serp_timeout 이 serp_http_get 까지 전달된다."""
    captured: dict = {}

    def fake_get(url: str, *, timeout: float) -> dict:
        captured["url"] = url
        captured["timeout"] = timeout
        # 결과가 있어야 NO_RESULTS 가 아닌 성공 경로로 끝난다.
        return {"visual_matches": [{"title": "t", "link": "https://a.com", "thumbnail": "https://a.com/t.jpg"}]}

    result = _run(
        monkeypatch,
        patched_pipeline_deps,
        serp_http_get=fake_get,
        serp_country="kr",
        serp_hl="ko",
        serp_timeout=25.0,
    )

    assert captured["timeout"] == 25.0
    assert "country=kr" in captured["url"]
    assert "hl=ko" in captured["url"]
    assert result.source == handler.SOURCE_SERP
    assert patched_pipeline_deps["called"] is True  # 원본 삭제 실행됨


def test_pipeline_timeout_maps_to_search_timeout(monkeypatch, patched_pipeline_deps):
    """serp_http_get 이 TimeoutError 를 던지면 SEARCH_TIMEOUT(504)."""

    def fake_get(url: str, *, timeout: float) -> dict:
        raise TimeoutError("timed out")

    with pytest.raises(handler.SearchError) as exc:
        _run(monkeypatch, patched_pipeline_deps, serp_http_get=fake_get)

    assert exc.value.error_code == handler.ERROR_SEARCH_TIMEOUT
    assert exc.value.status_code == 504
    assert patched_pipeline_deps["called"] is True


def test_pipeline_rate_limited_maps_to_rate_limited(monkeypatch, patched_pipeline_deps):
    """SerpRateLimitedError(429) → RATE_LIMITED(429)."""

    def fake_get(url: str, *, timeout: float) -> dict:
        raise serp_client.SerpRateLimitedError("429")

    with pytest.raises(handler.SearchError) as exc:
        _run(monkeypatch, patched_pipeline_deps, serp_http_get=fake_get)

    assert exc.value.error_code == handler.ERROR_RATE_LIMITED
    assert exc.value.status_code == 429


def test_pipeline_auth_error_maps_to_internal_error(monkeypatch, patched_pipeline_deps):
    """SerpAuthError(401, 잘못된 키) → INTERNAL_ERROR(502)."""

    def fake_get(url: str, *, timeout: float) -> dict:
        raise serp_client.SerpAuthError("401")

    with pytest.raises(handler.SearchError) as exc:
        _run(monkeypatch, patched_pipeline_deps, serp_http_get=fake_get)

    assert exc.value.error_code == handler.ERROR_INTERNAL_ERROR
    assert exc.value.status_code == 502


def test_pipeline_error_field_maps_to_no_results(monkeypatch, patched_pipeline_deps):
    """응답 "error" 필드(SerpApiError) → NO_RESULTS(200)."""

    def fake_get(url: str, *, timeout: float) -> dict:
        return {"error": "no results"}

    with pytest.raises(handler.SearchError) as exc:
        _run(monkeypatch, patched_pipeline_deps, serp_http_get=fake_get)

    assert exc.value.error_code == handler.ERROR_NO_RESULTS
    assert exc.value.status_code == 200
    assert patched_pipeline_deps["called"] is True


def test_pipeline_default_timeout_used_when_none(monkeypatch, patched_pipeline_deps):
    """serp_timeout 미지정 시 serp_client 기본 타임아웃이 전달된다."""
    captured: dict = {}

    def fake_get(url: str, *, timeout: float) -> dict:
        captured["timeout"] = timeout
        return {"visual_matches": []}

    # visual_matches 가 비면 normalize 후 NO_RESULTS 가 뜨므로 예외를 허용한다.
    with pytest.raises(handler.SearchError):
        _run(monkeypatch, patched_pipeline_deps, serp_http_get=fake_get)

    assert captured["timeout"] == serp_client.DEFAULT_TIMEOUT_SECONDS


@pytest.mark.parametrize(
    "raw,expected",
    [
        (None, handler.DEFAULT_SERP_TIMEOUT_SECONDS),
        ("", handler.DEFAULT_SERP_TIMEOUT_SECONDS),
        ("abc", handler.DEFAULT_SERP_TIMEOUT_SECONDS),
        ("0", handler.DEFAULT_SERP_TIMEOUT_SECONDS),
        ("-5", handler.DEFAULT_SERP_TIMEOUT_SECONDS),
        ("25", 25.0),
        ("10.5", 10.5),
    ],
)
def test_read_serp_timeout(raw, expected):
    """SERP_TIMEOUT_SECONDS 파싱: 잘못된/비양수 값은 기본값으로 떨어진다."""
    assert handler._read_serp_timeout(raw) == expected
