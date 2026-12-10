// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { savedApi } from './apiClient'

// savedApi: ARCHIVE 저장/목록/삭제. 모든 요청에 X-Client-Id 헤더가 자동 첨부되고,
// 외부 검색 API Key 는 포함되지 않음을 확인한다. clientId 는 고정값으로 모킹한다.

vi.mock('./clientId', () => ({
  getClientId: () => '11111111-1111-4111-8111-111111111111',
}))

interface RecordedCall {
  readonly url: string
  readonly init: RequestInit | undefined
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const CLIENT = '11111111-1111-4111-8111-111111111111'

const SAVE_BODY = {
  title: '니트',
  link: 'https://example.com/p/1',
  image_url: 'https://example.com/i/1.jpg',
  platform: '무신사',
  price: '89,000원',
  currency: 'KRW',
  price_sort_value: 89000,
  match_grade: '높음' as const,
  match_type: '동일 상품 후보' as const,
  source: 'SERP' as const,
}

describe('savedApi', () => {
  let calls: RecordedCall[]

  beforeEach(() => {
    calls = []
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function stubFetch(responses: Response[]): void {
    let i = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init })
        const res = responses[i] ?? jsonResponse(200, {})
        i += 1
        return res
      }),
    )
  }

  function headerValue(init: RequestInit | undefined, name: string): string | null {
    const h = (init?.headers ?? {}) as Record<string, string>
    const lowered = name.toLowerCase()
    for (const [k, v] of Object.entries(h)) {
      if (k.toLowerCase() === lowered) return v
    }
    return null
  }

  it('save 는 POST /saved 로 X-Client-Id 와 본문을 보낸다', async () => {
    stubFetch([jsonResponse(200, { item: { savedId: 's1', savedAt: 1, ...SAVE_BODY } })])
    const res = await savedApi.save(SAVE_BODY)

    expect(calls[0].url).toMatch(/\/saved$/)
    expect(calls[0].init?.method).toBe('POST')
    expect(headerValue(calls[0].init, 'X-Client-Id')).toBe(CLIENT)
    const sent = JSON.parse(String(calls[0].init?.body))
    expect(sent.link).toBe(SAVE_BODY.link)
    expect(res.item.savedId).toBe('s1')
  })

  it('list 는 GET /saved 로 X-Client-Id 를 보낸다', async () => {
    stubFetch([jsonResponse(200, { items: [] })])
    const res = await savedApi.list()
    expect(calls[0].url).toMatch(/\/saved$/)
    expect(calls[0].init?.method).toBe('GET')
    expect(headerValue(calls[0].init, 'X-Client-Id')).toBe(CLIENT)
    expect(res.items).toEqual([])
  })

  it('remove 는 DELETE /saved/{savedId} 로 보낸다', async () => {
    stubFetch([jsonResponse(200, { deleted: 's1' })])
    await savedApi.remove('s1')
    expect(calls[0].url).toMatch(/\/saved\/s1$/)
    expect(calls[0].init?.method).toBe('DELETE')
    expect(headerValue(calls[0].init, 'X-Client-Id')).toBe(CLIENT)
  })

  it('비 2xx 는 errorCode 를 담은 ApiError 로 표면화한다(SAVED_LIMIT)', async () => {
    stubFetch([jsonResponse(400, { errorCode: 'SAVED_LIMIT', message: '한도 초과' })])
    await expect(savedApi.save(SAVE_BODY)).rejects.toMatchObject({
      name: 'ApiError',
      errorCode: 'SAVED_LIMIT',
      status: 400,
    })
  })

  it('어떤 저장 요청에도 외부 검색 API Key 가 포함되지 않는다', async () => {
    stubFetch([jsonResponse(200, { items: [] })])
    await savedApi.list()
    const url = calls[0].url.toLowerCase()
    const headers = JSON.stringify(calls[0].init?.headers ?? {}).toLowerCase()
    const haystack = `${url} ${headers}`
    expect(haystack).not.toContain('serpapi')
    expect(haystack).not.toContain('api_key')
    expect(haystack).not.toContain('apikey')
  })
})
