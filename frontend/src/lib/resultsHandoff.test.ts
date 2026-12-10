// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LAST_RESULTS_KEY,
  loadLastResults,
  saveLastResults,
  type ResultsHandoff,
} from './resultsHandoff'

// resultsHandoff sessionStorage 폴백 헬퍼 단위 테스트.

const SUCCESS: ResultsHandoff = {
  kind: 'success',
  source: 'MOCK',
  cached: false,
  currencyMixed: true,
  results: [],
}

describe('saveLastResults / loadLastResults', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    vi.restoreAllMocks()
  })
  afterEach(() => {
    window.sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('성공 핸드오프를 저장하고 복원한다', () => {
    saveLastResults(SUCCESS)
    expect(loadLastResults()).toEqual(SUCCESS)
  })

  it('오류 핸드오프는 저장하지 않는다', () => {
    saveLastResults({ kind: 'error', errorCode: 'RATE_LIMITED' })
    expect(window.sessionStorage.getItem(LAST_RESULTS_KEY)).toBeNull()
    expect(loadLastResults()).toBeNull()
  })

  it('새 성공이 이전 값을 덮어쓴다', () => {
    saveLastResults(SUCCESS)
    const next: ResultsHandoff = { ...SUCCESS, source: 'SERP', currencyMixed: false }
    saveLastResults(next)
    expect(loadLastResults()).toEqual(next)
  })

  it('깨진 JSON 은 null 로 복원된다', () => {
    window.sessionStorage.setItem(LAST_RESULTS_KEY, '{broken')
    expect(loadLastResults()).toBeNull()
  })

  it('유효하지 않은 형식은 null 로 복원된다', () => {
    window.sessionStorage.setItem(LAST_RESULTS_KEY, JSON.stringify({ kind: 'x' }))
    expect(loadLastResults()).toBeNull()
  })

  it('setItem 이 던져도 saveLastResults 는 예외를 전파하지 않는다', () => {
    vi.spyOn(window.sessionStorage.__proto__, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => saveLastResults(SUCCESS)).not.toThrow()
  })

  it('getItem 이 던져도 loadLastResults 는 null 을 반환한다', () => {
    vi.spyOn(window.sessionStorage.__proto__, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(loadLastResults()).toBeNull()
  })
})
