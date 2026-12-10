// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Results from './Results'
import {
  LAST_RESULTS_KEY,
  type ResultsHandoff,
} from '../lib/resultsHandoff'

// RESULTS 폴백 버그 회귀 테스트.
// 검색 후 상단 메뉴 ARCHIVE → RESULTS 로 돌아오면 location.state 가 없어
// "NO RESULTS YET" 이 뜨던 버그를 sessionStorage 폴백으로 고쳤다. 아래는:
//  - state 없음 + sessionStorage 있음 → 결과 카드 표시
//  - state 없음 + sessionStorage 없음 → 빈 화면 + VISUAL SEARCH 버튼
//  - sessionStorage 깨진 JSON → 빈 화면(오류 없이)
//  - sessionStorage 접근 예외 → 앱이 깨지지 않음
// 을 확인한다.

// clientId 는 고정(저장 목록 동기화 fetch 가 X-Client-Id 를 쓴다).
vi.mock('../lib/clientId', () => ({
  getClientId: () => '11111111-1111-4111-8111-111111111111',
}))

const HANDOFF: ResultsHandoff = {
  kind: 'success',
  source: 'SERP',
  cached: false,
  currencyMixed: false,
  results: [
    {
      title: '세션 복원 재킷',
      link: 'https://example.com/item/jacket',
      image_url: 'https://img.example.com/jacket.jpg',
      price: '129,000원',
      currency: 'KRW',
      price_sort_value: 129000,
      platform: '무신사',
      region: '국내',
      match_type: '동일 상품 후보',
      match_grade: '높음',
      source: 'SERP',
      brand: null,
    },
  ],
}

function renderResults() {
  // state 없이 /results 직접 진입(= 상단 메뉴 클릭 상황).
  return render(
    <MemoryRouter initialEntries={['/results']}>
      <Results />
    </MemoryRouter>,
  )
}

describe('Results sessionStorage 폴백', () => {
  beforeEach(() => {
    // 저장 목록 동기화 fetch 는 항상 빈 목록으로(결과 표시와 무관하게).
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    try {
      window.sessionStorage.clear()
    } catch {
      /* ignore */
    }
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    try {
      window.sessionStorage.clear()
    } catch {
      /* ignore */
    }
  })

  it('state 없음 + sessionStorage 에 결과 있음 → 결과 카드 표시', async () => {
    window.sessionStorage.setItem(LAST_RESULTS_KEY, JSON.stringify(HANDOFF))
    renderResults()
    await waitFor(() => {
      expect(screen.getByText('세션 복원 재킷')).toBeTruthy()
    })
    // 빈 화면 버튼은 없어야 한다.
    expect(screen.queryByTestId('go-visual-search')).toBeNull()
  })

  it('결과가 있으면 출처·정확성 안내(Google Lens/미확인/검색 시점)를 표시한다', async () => {
    window.sessionStorage.setItem(LAST_RESULTS_KEY, JSON.stringify(HANDOFF))
    renderResults()
    await waitFor(() => {
      expect(screen.getByTestId('results-notice')).toBeTruthy()
    })
    const notice = screen.getByTestId('results-notice')
    expect(notice.textContent).toContain('Google Lens')
    expect(notice.textContent).toContain('미확인')
    expect(notice.textContent).toContain('검색 시점')
  })

  it('state 없음 + sessionStorage 없음 → 빈 화면과 VISUAL SEARCH 버튼', async () => {
    renderResults()
    expect(screen.getByText('아직 검색 결과가 없습니다')).toBeTruthy()
    const link = screen.getByTestId('go-visual-search') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/search')
  })

  it('sessionStorage 값이 깨진 JSON → 빈 화면(오류 없이)', async () => {
    window.sessionStorage.setItem(LAST_RESULTS_KEY, '{not valid json')
    renderResults()
    expect(screen.getByText('아직 검색 결과가 없습니다')).toBeTruthy()
  })

  it('sessionStorage 값이 유효하지 않은 형식 → 빈 화면', async () => {
    window.sessionStorage.setItem(LAST_RESULTS_KEY, JSON.stringify({ kind: 'nope' }))
    renderResults()
    expect(screen.getByText('아직 검색 결과가 없습니다')).toBeTruthy()
  })

  it('sessionStorage 접근 시 예외가 나도 앱이 깨지지 않는다', async () => {
    // getItem 이 던지도록 교체 → loadLastResults 가 try/catch 로 삼키고 빈 화면.
    const original = window.sessionStorage
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        return {
          getItem: () => {
            throw new Error('blocked')
          },
          setItem: () => {
            throw new Error('blocked')
          },
          removeItem: () => {},
          clear: () => {},
          key: () => null,
          length: 0,
        }
      },
    })
    try {
      expect(() => renderResults()).not.toThrow()
      expect(screen.getByText('아직 검색 결과가 없습니다')).toBeTruthy()
    } finally {
      Object.defineProperty(window, 'sessionStorage', {
        configurable: true,
        value: original,
      })
    }
  })
})
