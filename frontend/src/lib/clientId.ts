/**
 * clientId — 로그인 없는 브라우저 단위 식별자(UUID v4).
 *
 * Cognito 등 인증을 쓰지 않는 대신, 첫 방문 시 UUID v4 를 만들어 localStorage 에
 * 저장하고 이후 재사용한다. 이 값은 ARCHIVE 저장 기능에서 요청 헤더 `X-Client-Id`
 * 로 보내 "어느 브라우저가 저장한 목록인지" 구분하는 데만 쓴다.
 *
 * [알려진 한계 — README/ABOUT 에도 명시]
 * 이것은 인증이 아니다. localStorage 를 지우거나 다른 브라우저/기기를 쓰면 다른
 * 사용자로 취급되며, 값은 클라이언트가 바꿀 수 있다(위조 가능). 따라서 민감한
 * 접근 제어 용도로 쓰지 않는다.
 *
 * localStorage 접근은 사생활 보호 모드·차단 환경에서 예외를 던질 수 있으므로
 * 모든 접근을 try/catch 로 감싸, 실패해도 앱이 깨지지 않게 한다(세션 내 메모리
 * 폴백 사용).
 */

const STORAGE_KEY = 'closeller.clientId'

/** 메모리 폴백: localStorage 를 못 쓸 때 현재 세션 동안만 유지되는 값. */
let memoryClientId: string | null = null

/** UUID v4 를 생성한다. crypto.randomUUID 가 없으면 수동 폴백을 쓴다. */
function generateUuidV4(): string {
  const c: Crypto | undefined =
    typeof globalThis !== 'undefined' ? (globalThis.crypto as Crypto) : undefined
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID()
  }
  // 폴백: getRandomValues 기반 RFC4122 v4.
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40 // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80 // variant 10
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex
    .slice(6, 8)
    .join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`
}

function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStored(value: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // 저장 실패(사생활 모드 등) — 메모리 폴백만 사용한다. 앱은 계속 동작.
  }
}

/**
 * 현재 브라우저의 clientId 를 돌려준다. 없으면 UUID v4 를 만들어 저장(가능하면
 * localStorage, 아니면 메모리)하고 반환한다. 어떤 경우에도 예외를 던지지 않는다.
 */
export function getClientId(): string {
  if (memoryClientId) return memoryClientId

  const stored = readStored()
  if (stored) {
    memoryClientId = stored
    return stored
  }

  const fresh = generateUuidV4()
  memoryClientId = fresh
  writeStored(fresh)
  return fresh
}

/** 테스트용: 메모리 폴백 캐시를 초기화한다. */
export function _resetClientIdCacheForTest(): void {
  memoryClientId = null
}
