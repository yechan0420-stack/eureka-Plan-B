// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { _resetClientIdCacheForTest, getClientId } from './clientId'

// clientId: 로그인 없는 브라우저 단위 UUID v4 식별자.
// - 첫 호출 시 UUID v4 생성·localStorage 저장, 재호출 시 동일 값 재사용.
// - localStorage 접근 실패(예: 사생활 모드)에도 예외 없이 동작(메모리 폴백).

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** in-memory localStorage 대체 구현(테스트가 완전히 제어). */
function installMemoryLocalStorage(): Map<string, string> {
  const store = new Map<string, string>()
  const mock = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v))
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size
    },
  }
  Object.defineProperty(window, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  })
  return store
}

describe('getClientId', () => {
  beforeEach(() => {
    _resetClientIdCacheForTest()
    installMemoryLocalStorage()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    _resetClientIdCacheForTest()
    vi.restoreAllMocks()
  })

  it('생성값은 UUID v4 형식이다', () => {
    expect(getClientId()).toMatch(UUID_V4)
  })

  it('같은 세션에서 재호출하면 동일 값을 반환한다', () => {
    const a = getClientId()
    const b = getClientId()
    expect(a).toBe(b)
  })

  it('localStorage 에 저장된 값을 재사용한다', () => {
    const first = getClientId()
    _resetClientIdCacheForTest() // 메모리 캐시만 비우고 localStorage 는 유지
    const second = getClientId()
    expect(second).toBe(first)
  })

  it('localStorage 접근이 실패해도 예외 없이 UUID 를 반환한다(메모리 폴백)', () => {
    // getItem/setItem 이 모두 던지는 localStorage 로 교체.
    Object.defineProperty(window, 'localStorage', {
      value: {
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
      },
      configurable: true,
      writable: true,
    })
    const id = getClientId()
    expect(id).toMatch(UUID_V4)
    // 같은 세션에서는 메모리 폴백으로 동일 값 유지.
    expect(getClientId()).toBe(id)
  })
})
