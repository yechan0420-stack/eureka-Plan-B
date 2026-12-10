/**
 * resultsHandoff — VISUAL SEARCH → RESULTS 화면으로 검색 결과를 넘겨주는
 * **타입드 핸드오프 계약** (task 21.2 → task 22.x).
 *
 * [핸드오프 메커니즘 결정]
 * 전역 스토어·컨텍스트를 새로 들이지 않고, react-router 의 네비게이션 상태
 * (`navigate('/results', { state })`)로 넘긴다. 이유:
 *   - 검색 결과는 "한 번의 검색"에 종속된 휘발성 데이터이고, 새로고침 시
 *     되살아날 필요가 없다(URL 공유 대상이 아님). 따라서 라우터 state 가 가장
 *     단순하고 결합도가 낮은 선택이다.
 *   - 결과를 추가 전역 상태로 만들면 Search/Results 양쪽에 수명 관리 부담이
 *     생긴다. 라우터 state 는 전환과 함께 전달되고 전환이 끝나면 사라진다.
 *
 * RESULTS(Results.tsx, task 22.x)는 `useLocation().state` 를 이 타입으로 읽어
 * 그리드·정렬·필터·배지(22.1/22.2/22.4/22.8)와 오류 안내(22.10)를 렌더한다.
 * Search.tsx 는 성공 시 SearchResponse 의 네 필드(source/cached/currencyMixed/
 * results)를 그대로, 실패 시 errorCode 를 담아 넘긴다.
 *
 * state 는 신뢰할 수 없는 입력처럼 다룬다(직접 입력된 URL·뒤로가기 등으로 state
 * 가 없을 수 있다). 따라서 Results 는 `isResultsHandoff` 로 방어적으로 좁힌 뒤
 * 사용해야 하며, state 가 없으면 빈 상태를 보여준다.
 */

import type {
  NormalizedResult,
  ResultSource,
} from './apiTypes'

/**
 * 검색 성공 시 RESULTS 로 넘기는 결과 묶음. SearchResponse 의 네 필드를 그대로
 * 담아(task 22.x 가 가공 없이 렌더할 수 있도록) 전달한다.
 */
export interface ResultsHandoffSuccess {
  readonly kind: 'success'
  /** 결과 출처(SERP/MOCK). 22.2 TestDataBadge 가 MOCK 배지·구매 비활성에 쓴다. */
  readonly source: ResultSource
  /** 캐시 적중 여부(표시·디버깅용). */
  readonly cached: boolean
  /** 통화 혼재 여부. 22.4 SortControls 상단 안내 문구에 쓴다. */
  readonly currencyMixed: boolean
  /** 정규화된 상품 결과 목록. 22.1 ResultGrid 가 카드로 렌더한다. */
  readonly results: readonly NormalizedResult[]
}

/**
 * 검색 실패 시 RESULTS 로 넘기는 오류 묶음. 안정적 errorCode 를 보존해 22.10
 * ErrorNotice 가 한국어 메시지로 매핑한다(Req 17.x). 여기서 문구를 만들지 않고
 * 코드만 넘긴다.
 */
export interface ResultsHandoffError {
  readonly kind: 'error'
  /** 백엔드 오류 코드(없으면 'INTERNAL_ERROR'). ErrorNotice 매핑 키. */
  readonly errorCode: string
}

/** RESULTS 화면이 라우터 state 로 받는 핸드오프 유니온. */
export type ResultsHandoff = ResultsHandoffSuccess | ResultsHandoffError

/**
 * 임의의 라우터 state 가 유효한 핸드오프인지 방어적으로 좁힌다. Results(22.x)는
 * 직접 URL 접근·뒤로가기 등으로 state 가 없거나 형태가 다를 수 있으므로, 이
 * 가드를 통과한 값만 사용한다.
 */
export function isResultsHandoff(state: unknown): state is ResultsHandoff {
  if (typeof state !== 'object' || state === null) return false
  const kind = (state as { kind?: unknown }).kind
  if (kind === 'success') {
    const s = state as Partial<ResultsHandoffSuccess>
    return (
      (s.source === 'SERP' || s.source === 'MOCK') &&
      typeof s.cached === 'boolean' &&
      typeof s.currencyMixed === 'boolean' &&
      Array.isArray(s.results)
    )
  }
  if (kind === 'error') {
    return typeof (state as { errorCode?: unknown }).errorCode === 'string'
  }
  return false
}

/**
 * sessionStorage 보관 키. RESULTS 를 라우터 state 없이(상단 메뉴로) 다시 열어도
 * 마지막 검색 결과를 복원하기 위한 폴백 저장소다.
 *
 * 왜 sessionStorage 인가: 검색 결과는 "이번 방문" 동안만 의미 있는 휘발성
 * 데이터다. 탭을 닫으면 사라지는 sessionStorage 가 적합하다(localStorage 처럼
 * 영구 보관하지 않는다). 사용자가 올린 원본/크롭 이미지는 저장하지 않으며, 검색
 * 결과 데이터(핸드오프의 success)만 담는다.
 */
export const LAST_RESULTS_KEY = 'closeller:lastResults'

/**
 * 검색 성공 핸드오프를 sessionStorage 에 저장한다(RESULTS 메뉴 재진입 폴백용).
 *
 * - 성공(kind: 'success')만 저장한다. 오류(kind: 'error')는 저장하지 않는다.
 * - results 배열(검색 결과 데이터)만 보존하며, 이미지 등 다른 데이터는 담지
 *   않는다(핸드오프 구조상 이미지가 포함되지 않는다).
 * - sessionStorage 접근은 막혀 있을 수 있으므로(사생활 모드 등) try/catch 로
 *   감싸 실패해도 앱이 깨지지 않게 한다.
 * - 새 검색 성공마다 호출되어 이전 값을 덮어쓴다.
 */
export function saveLastResults(handoff: ResultsHandoff): void {
  if (handoff.kind !== 'success') return
  try {
    window.sessionStorage.setItem(LAST_RESULTS_KEY, JSON.stringify(handoff))
  } catch {
    // 저장 실패(접근 차단 등) — 폴백만 없을 뿐 앱은 정상 동작한다.
  }
}

/**
 * sessionStorage 에서 마지막 검색 성공 핸드오프를 복원한다. 값이 없거나, JSON
 * 파싱이 실패하거나, 형식이 유효한 핸드오프가 아니면 null 을 반환한다(무시).
 * 모든 접근은 try/catch 로 감싼다.
 */
export function loadLastResults(): ResultsHandoff | null {
  try {
    const raw = window.sessionStorage.getItem(LAST_RESULTS_KEY)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    return isResultsHandoff(parsed) ? parsed : null
  } catch {
    // 접근 차단·깨진 JSON 등 → 폴백 없음으로 처리(빈 화면).
    return null
  }
}
