import type { ReactNode } from 'react'
import type { NormalizedResult } from '../lib/apiTypes'

/**
 * ProductCard — RESULTS 화면의 단일 상품 카드 (Req 14.1, 14.2, 14.3, 14.4).
 *
 * 카드는 하나의 정규화 결과(NormalizedResult, snake_case)를 받아 다음을 표시한다:
 *   - 상품 이미지(image_url)
 *   - 상품명(title)
 *   - 판매 플랫폼(platform) · 브랜드가 있으면 함께 표시(Req 14.3)
 *   - 가격+통화 또는 "미확인"(Req 14.2) — price 문자열을 그대로 쓰고(이미 포맷된
 *     가격이거나 "미확인"), currency 가 있으면 옆에 덧붙인다.
 *   - 동일/유사 배지(match_type) · Match_Grade 배지(match_grade) — 단순 표시
 *   - 원본 판매 페이지 이동 버튼 — 새 탭(target="_blank", rel="noopener
 *     noreferrer")으로 link 를 연다(Req 14.4).
 *
 * [이후 작업(task 22.2)을 위한 심(seam)]
 * source=MOCK 의 "TEST DATA" 배지와 구매 버튼 활성/비활성 제어는 task 22.2 의
 * 책임이다. 여기서는 그 책임을 떠안지 않되, 22.2 가 ProductCard 를 수정하지 않고
 * 끼워 넣을 수 있도록 선택적 프롭 두 개로 명시적 심을 남긴다:
 *   - `badgeSlot`: source 배지(예: TEST DATA)를 넣을 자리. 미지정 시 아무것도
 *     렌더하지 않는다.
 *   - `purchaseSlot`: 구매 버튼 등 추가 액션을 넣을 자리. "원본 이동" 버튼과
 *     나란히 렌더된다. 미지정 시 원본 이동 버튼만 보인다.
 * 이렇게 하면 22.2 는 `result.source` 를 보고 두 슬롯을 채우기만 하면 된다.
 */

interface ProductCardProps {
  /** 표시할 정규화 결과(백엔드 snake_case 그대로). */
  readonly result: NormalizedResult
  /**
   * source 배지 자리(task 22.2 TestDataBadge). 미지정 시 배지 없음.
   * 22.1 범위에서는 채우지 않는다.
   */
  readonly badgeSlot?: ReactNode
  /**
   * 추가 액션(구매 버튼 등, task 22.2) 자리. "원본 이동" 버튼과 함께 렌더된다.
   * 22.1 범위에서는 채우지 않는다.
   */
  readonly purchaseSlot?: ReactNode
  /**
   * 관심 상품 저장(ARCHIVE) 동작. 지정하면 카드에 "저장" 버튼이 나타난다.
   * RESULTS 화면에서만 넘기고, ARCHIVE 목록에서는 넘기지 않는다(저장 버튼 없음).
   * MOCK 결과는 저장할 수 없으므로 버튼이 비활성화된다(데이터 정직성).
   */
  readonly save?: {
    /** 저장 버튼 클릭 시 호출. */
    readonly onSave: (result: NormalizedResult) => void
    /** 저장 진행 상태: idle(기본)·saving(저장 중)·saved(저장됨). */
    readonly state?: 'idle' | 'saving' | 'saved'
  }
}

/** 동일/유사 배지의 표시 문구는 match_type 값을 그대로 쓴다(단순 표시). */
function MatchTypeBadge({ matchType }: { matchType: NormalizedResult['match_type'] }) {
  return (
    <span
      data-testid="match-type-badge"
      className="inline-flex items-center border border-text/30 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-tightest text-text/80"
    >
      {matchType}
    </span>
  )
}

/** Match_Grade 배지(높음/보통/낮음). 숫자 점수 없이 등급 문자열만 표시한다. */
function MatchGradeBadge({ matchGrade }: { matchGrade: NormalizedResult['match_grade'] }) {
  return (
    <span
      data-testid="match-grade-badge"
      className="inline-flex items-center border border-accent/60 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-tightest text-accent"
    >
      {matchGrade}
    </span>
  )
}

/**
 * 흔한 통화 기호 집합. price 문자열에 이 중 하나라도 이미 들어 있으면 통화가
 * 이미 표기된 것으로 보고 currency 를 덧붙이지 않는다.
 * (백엔드 normalize.py 는 SerpApi price.value 원문 — 예: "₩25,760*" — 을 그대로
 *  보존하므로, 그 안에 이미 기호가 있을 수 있다.)
 */
const CURRENCY_SYMBOLS = ['₩', '$', '€', '£', '¥', '₫', '₹', '฿', '₺', '₴', 'R$']

/**
 * price 문자열 옆에 currency 를 덧붙여야 하는지 판정한다(표시 전용, 원문 불변).
 *
 * 덧붙이지 않는 경우(= false):
 *   - currency 가 없음(null/빈 문자열).
 *   - price 에 통화 기호(₩, $, € 등)가 이미 들어 있음 — currency 가 기호든
 *     코드("KRW")든 무관하게 덧붙이지 않는다(중복 방지).
 *   - price 에 currency 값 자체(기호 또는 코드)가 이미 포함돼 있음.
 *
 * 그 외(= price 가 숫자/구분자뿐이고 통화 표기가 없음)일 때만 true.
 * price 원문은 어떤 경우에도 변형하지 않는다(데이터 정직성 규칙).
 */
export function shouldAppendCurrency(
  price: string,
  currency: string | null,
): boolean {
  if (!currency) return false
  // price 에 통화 기호가 이미 있으면(코드 currency 여도) 덧붙이지 않는다.
  if (CURRENCY_SYMBOLS.some((sym) => price.includes(sym))) return false
  // price 에 currency 값(기호/코드) 자체가 이미 들어 있으면 덧붙이지 않는다.
  if (price.includes(currency)) return false
  return true
}

/**
 * 원화(₩/KRW) 가격을 "43,000원" 형식으로 표시용 문자열로 만든다(표시 전용).
 *
 * 적용 조건(모두 만족할 때만 포맷 문자열 반환, 아니면 null):
 *   - currency 가 "₩" 또는 "KRW"
 *   - priceSortValue 가 유한한 숫자
 *
 * 표시 = priceSortValue 를 ko-KR 천 단위 쉼표로 포맷한 값 + "원".
 * 원문 price 끝에 "*"(SerpApi 가 붙이는 근사/부가 표시)가 있으면 그대로 뒤에
 * 덧붙인다(예: "43,000원*"). 원문 표시를 임의로 지우지 않는다(데이터 정직성).
 *
 * 숫자 변환은 price_sort_value(백엔드가 파싱한 값)만 사용하며, price 원문
 * 문자열의 숫자를 재파싱하지 않는다 — 값을 지어내거나 바꾸지 않기 위함이다.
 */
export function formatKrwPrice(
  price: string,
  currency: string | null,
  priceSortValue: number | null,
): string | null {
  const isKrw = currency === '₩' || currency === 'KRW'
  if (!isKrw) return null
  if (priceSortValue === null || !Number.isFinite(priceSortValue)) return null
  const suffix = price.trimEnd().endsWith('*') ? '*' : ''
  return `${priceSortValue.toLocaleString('ko-KR')}원${suffix}`
}

/**
 * 가격 표시.
 *   - 원화(₩/KRW)이고 price_sort_value 가 숫자면 "43,000원" 형식으로 표시한다
 *     (원문 끝의 "*"는 보존). 이때 currency 를 따로 덧붙이지 않는다.
 *   - 그 외에는 price 원문을 그대로 노출하고(Req 14.2, 9.5, 데이터 정직성),
 *     통화가 아직 표기되지 않은 경우에만 currency 를 옆에 덧붙인다(중복 방지).
 *   - "미확인"은 그대로 "미확인".
 */
function PriceLine({
  price,
  currency,
  priceSortValue,
}: {
  price: string
  currency: string | null
  priceSortValue: number | null
}) {
  const krw = formatKrwPrice(price, currency, priceSortValue)
  if (krw !== null) {
    return (
      <p data-testid="product-price" className="text-sm font-bold text-text">
        <span data-testid="product-price-value">{krw}</span>
      </p>
    )
  }

  const appendCurrency = shouldAppendCurrency(price, currency)
  return (
    <p data-testid="product-price" className="text-sm font-bold text-text">
      <span data-testid="product-price-value">{price}</span>
      {appendCurrency ? (
        <span data-testid="product-currency" className="ml-1 text-text/60">
          {currency}
        </span>
      ) : null}
    </p>
  )
}

/**
 * 관심 상품 저장 버튼. MOCK 결과는 저장할 수 없어 비활성화한다(데이터 정직성).
 * 저장됨 상태면 "저장됨"으로 바뀌고 비활성화된다.
 */
function SaveButton({
  result,
  save,
}: {
  result: NormalizedResult
  save: NonNullable<ProductCardProps['save']>
}) {
  const state = save.state ?? 'idle'
  const isMock = result.source === 'MOCK'
  const disabled = isMock || state === 'saving' || state === 'saved'
  const label =
    state === 'saving' ? '저장 중…' : state === 'saved' ? '저장됨' : '저장'
  return (
    <button
      type="button"
      data-testid="product-save"
      disabled={disabled}
      aria-pressed={state === 'saved'}
      onClick={() => save.onSave(result)}
      className="inline-flex items-center border border-text/40 px-3 py-1.5 text-[0.65rem] font-bold uppercase tracking-tightest text-text/80 transition-colors duration-300 ease-editorial hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
    >
      {label}
    </button>
  )
}

function ProductCard({ result, badgeSlot, purchaseSlot, save }: ProductCardProps) {
  return (
    <article
      data-testid="product-card"
      className="flex flex-col bg-background"
    >
      {/* 상품 이미지 (Req 14.2) */}
      <div className="relative aspect-square overflow-hidden bg-surface">
        <img
          data-testid="product-image"
          src={result.image_url}
          alt={result.title}
          loading="lazy"
          className="h-full w-full object-cover"
        />
        {/* source 배지 자리 (task 22.2). 미지정 시 아무것도 렌더하지 않는다. */}
        {badgeSlot ? (
          <div data-testid="product-badge-slot" className="absolute left-2 top-2">
            {badgeSlot}
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-3">
        {/* 플랫폼 · 브랜드(있을 때만, Req 14.3) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.65rem] uppercase tracking-tightest text-text/50">
          <span data-testid="product-platform">{result.platform}</span>
          {result.brand ? (
            <>
              <span aria-hidden="true">·</span>
              <span data-testid="product-brand">{result.brand}</span>
            </>
          ) : null}
        </div>

        {/* 상품명 (Req 14.2) */}
        <h3
          data-testid="product-title"
          className="line-clamp-2 text-sm font-bold normal-case tracking-normal text-text"
        >
          {result.title}
        </h3>

        {/* 가격 + 통화 또는 "미확인" (Req 14.2). 원화는 "43,000원" 형식으로 표시. */}
        <PriceLine
          price={result.price}
          currency={result.currency}
          priceSortValue={result.price_sort_value}
        />

        {/* 동일/유사 배지 · Match_Grade 배지 (Req 14.2) */}
        <div className="flex flex-wrap items-center gap-2">
          <MatchTypeBadge matchType={result.match_type} />
          <MatchGradeBadge matchGrade={result.match_grade} />
        </div>

        {/* 액션: 원본 이동(새 탭) + 추가 액션 자리(task 22.2) */}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          {/* 원본 판매 페이지 이동 — 새 탭 (Req 14.4) */}
          <a
            data-testid="product-original-link"
            href={result.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center border border-accent px-3 py-1.5 text-[0.65rem] font-bold uppercase tracking-tightest text-accent transition-colors duration-300 ease-editorial hover:bg-accent hover:text-background"
          >
            원본 이동
          </a>
          {/* 관심 상품 저장 버튼(ARCHIVE). save 프롭을 넘긴 경우에만 표시. */}
          {save ? <SaveButton result={result} save={save} /> : null}
          {/* 구매 버튼 등 (task 22.2). 미지정 시 아무것도 렌더하지 않는다. */}
          {purchaseSlot ? (
            <div data-testid="product-purchase-slot">{purchaseSlot}</div>
          ) : null}
        </div>
      </div>
    </article>
  )
}

export default ProductCard
export type { ProductCardProps }
