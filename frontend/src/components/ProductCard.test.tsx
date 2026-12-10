// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NormalizedResult } from '../lib/apiTypes'
import ProductCard, { formatKrwPrice, shouldAppendCurrency } from './ProductCard'
import ResultGrid from './ResultGrid'

// task 22.1 ResultGrid/ProductCard 예시 테스트 (Req 14.1~14.4).
// 이미지·상품명·플랫폼·가격(또는 "미확인")·동일/유사 배지·Match_Grade·
// 새 탭 원본 링크(target=_blank, rel 에 noopener)·브랜드(있을 때)를 확인한다.
// fast-check 속성 테스트(Property 25)는 task 22.3 으로 분리된다.

const withPriceAndBrand: NormalizedResult = {
  title: '빈티지 데님 재킷',
  link: 'https://example.com/item/denim-jacket',
  image_url: 'https://img.example.com/denim.jpg',
  price: '₩129,000',
  currency: 'KRW',
  price_sort_value: 129000,
  platform: '번개장터',
  region: '국내',
  match_type: '동일 상품 후보',
  match_grade: '높음',
  source: 'SERP',
  brand: 'CLOSELLER',
}

const noPriceNoBrand: NormalizedResult = {
  title: 'Unknown Price Hoodie',
  link: 'https://example.com/item/hoodie',
  image_url: 'https://img.example.com/hoodie.jpg',
  price: '미확인',
  currency: null,
  price_sort_value: null,
  platform: 'eBay',
  region: '해외',
  match_type: '유사 상품',
  match_grade: '낮음',
  source: 'SERP',
  brand: null,
}

describe('ProductCard (task 22.1)', () => {
  afterEach(() => cleanup())

  it('renders image, title, platform, price+currency, badges and brand when present', () => {
    render(<ProductCard result={withPriceAndBrand} />)

    const image = screen.getByTestId('product-image') as HTMLImageElement
    expect(image.getAttribute('src')).toBe(withPriceAndBrand.image_url)
    expect(image.getAttribute('alt')).toBe(withPriceAndBrand.title)

    expect(screen.getByTestId('product-title').textContent).toBe(
      withPriceAndBrand.title,
    )
    expect(screen.getByTestId('product-platform').textContent).toBe(
      withPriceAndBrand.platform,
    )

    // 가격 (Req 14.2). 원화(KRW)이고 price_sort_value 가 숫자이므로
    // "129,000원" 형식으로 표시하고 currency 는 덧붙이지 않는다.
    expect(screen.getByTestId('product-price-value').textContent).toBe('129,000원')
    expect(screen.queryByTestId('product-currency')).toBeNull()

    // 동일/유사 배지 + Match_Grade (Req 14.2)
    expect(screen.getByTestId('match-type-badge').textContent).toBe('동일 상품 후보')
    expect(screen.getByTestId('match-grade-badge').textContent).toBe('높음')

    // 브랜드 표시 (Req 14.3)
    expect(screen.getByTestId('product-brand').textContent).toBe('CLOSELLER')
  })

  it('opens the original sale page in a NEW TAB with safe rel (Req 14.4)', () => {
    render(<ProductCard result={withPriceAndBrand} />)
    const link = screen.getByTestId('product-original-link') as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe(withPriceAndBrand.link)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('shows "미확인" with no currency and no brand when those fields are missing', () => {
    render(<ProductCard result={noPriceNoBrand} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('미확인')
    expect(screen.queryByTestId('product-currency')).toBeNull()
    expect(screen.queryByTestId('product-brand')).toBeNull()
    expect(screen.getByTestId('match-type-badge').textContent).toBe('유사 상품')
    expect(screen.getByTestId('match-grade-badge').textContent).toBe('낮음')
  })

  it('does not render the 22.2 seams (badge/purchase slots) unless provided', () => {
    render(<ProductCard result={withPriceAndBrand} />)
    expect(screen.queryByTestId('product-badge-slot')).toBeNull()
    expect(screen.queryByTestId('product-purchase-slot')).toBeNull()
  })
})

describe('가격 통화 중복 표기 방지 (shouldAppendCurrency)', () => {
  it('price 에 통화 기호가 이미 있으면 기호 currency 를 덧붙이지 않는다 ("₩25,760*","₩")', () => {
    expect(shouldAppendCurrency('₩25,760*', '₩')).toBe(false)
  })

  it('price 에 통화 기호가 있으면 코드 currency 도 덧붙이지 않는다 ("₩25,760*","KRW")', () => {
    expect(shouldAppendCurrency('₩25,760*', 'KRW')).toBe(false)
  })

  it('price 가 숫자뿐이면 currency 를 덧붙인다 ("25,760","₩")', () => {
    expect(shouldAppendCurrency('25,760', '₩')).toBe(true)
  })

  it('가격이 "미확인"이고 currency 가 null 이면 덧붙이지 않는다', () => {
    expect(shouldAppendCurrency('미확인', null)).toBe(false)
  })

  it('price 에 코드 currency 가 이미 포함돼 있으면 덧붙이지 않는다 ("USD 25.00","USD")', () => {
    expect(shouldAppendCurrency('USD 25.00', 'USD')).toBe(false)
  })
})

describe('원화 가격 포맷 (formatKrwPrice)', () => {
  it('("₩43,000*","₩",43000) → "43,000원*" (원문 * 보존)', () => {
    expect(formatKrwPrice('₩43,000*', '₩', 43000)).toBe('43,000원*')
  })

  it('("₩98,450","KRW",98450) → "98,450원"', () => {
    expect(formatKrwPrice('₩98,450', 'KRW', 98450)).toBe('98,450원')
  })

  it('("$120.00","USD",120) → null (원화 아님 → 원문 사용)', () => {
    expect(formatKrwPrice('$120.00', 'USD', 120)).toBeNull()
  })

  it('("미확인",null,null) → null (원화 아님 → 원문 사용)', () => {
    expect(formatKrwPrice('미확인', null, null)).toBeNull()
  })

  it('원화지만 price_sort_value 가 null 이면 null (원문 사용)', () => {
    expect(formatKrwPrice('₩25,760*', '₩', null)).toBeNull()
    expect(formatKrwPrice('₩25,760*', 'KRW', null)).toBeNull()
  })
})

describe('가격 렌더 — 통화 중복 방지 (PriceLine)', () => {
  afterEach(() => cleanup())

  function priceResult(
    price: string,
    currency: string | null,
    priceSortValue: number | null = null,
  ): NormalizedResult {
    return { ...noPriceNoBrand, price, currency, price_sort_value: priceSortValue }
  }

  it('("₩25,760*","₩") → 기호 한 번만, 원문(*)은 보존', () => {
    render(<ProductCard result={priceResult('₩25,760*', '₩')} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('₩25,760*')
    expect(screen.queryByTestId('product-currency')).toBeNull()
  })

  it('("₩25,760*","KRW") → "₩25,760*"만 (코드도 안 붙음)', () => {
    render(<ProductCard result={priceResult('₩25,760*', 'KRW')} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('₩25,760*')
    expect(screen.queryByTestId('product-currency')).toBeNull()
  })

  it('("25,760","₩") → 기호가 붙는다', () => {
    render(<ProductCard result={priceResult('25,760', '₩')} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('25,760')
    expect(screen.getByTestId('product-currency').textContent).toBe('₩')
  })

  it('("미확인",null) → "미확인"만', () => {
    render(<ProductCard result={priceResult('미확인', null)} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('미확인')
    expect(screen.queryByTestId('product-currency')).toBeNull()
  })
})

describe('원화 가격 렌더 — "43,000원" 형식 (PriceLine)', () => {
  afterEach(() => cleanup())

  function priceResult(
    price: string,
    currency: string | null,
    priceSortValue: number | null,
  ): NormalizedResult {
    return { ...noPriceNoBrand, price, currency, price_sort_value: priceSortValue }
  }

  it('("₩43,000*","₩",43000) → "43,000원*"', () => {
    render(<ProductCard result={priceResult('₩43,000*', '₩', 43000)} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('43,000원*')
    expect(screen.queryByTestId('product-currency')).toBeNull()
  })

  it('("₩98,450","KRW",98450) → "98,450원"', () => {
    render(<ProductCard result={priceResult('₩98,450', 'KRW', 98450)} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('98,450원')
    expect(screen.queryByTestId('product-currency')).toBeNull()
  })

  it('("$120.00","USD",120) → "$120.00" (원문 그대로)', () => {
    render(<ProductCard result={priceResult('$120.00', 'USD', 120)} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('$120.00')
    expect(screen.queryByTestId('product-currency')).toBeNull()
  })

  it('("미확인",null,null) → "미확인"', () => {
    render(<ProductCard result={priceResult('미확인', null, null)} />)
    expect(screen.getByTestId('product-price-value').textContent).toBe('미확인')
    expect(screen.queryByTestId('product-currency')).toBeNull()
  })
})

describe('관심 상품 저장 버튼 (ARCHIVE)', () => {
  afterEach(() => cleanup())

  it('save 프롭을 넘기면 저장 버튼이 보이고 클릭 시 onSave 가 결과와 함께 호출된다', () => {
    const onSave = vi.fn()
    render(<ProductCard result={withPriceAndBrand} save={{ onSave }} />)
    const btn = screen.getByTestId('product-save') as HTMLButtonElement
    expect(btn.disabled).toBe(false)
    expect(btn.textContent).toBe('저장')
    fireEvent.click(btn)
    expect(onSave).toHaveBeenCalledWith(withPriceAndBrand)
  })

  it('save 프롭이 없으면 저장 버튼이 없다', () => {
    render(<ProductCard result={withPriceAndBrand} />)
    expect(screen.queryByTestId('product-save')).toBeNull()
  })

  it('MOCK 결과는 저장 버튼이 비활성화된다(데이터 정직성)', () => {
    const mockResult = { ...withPriceAndBrand, source: 'MOCK' as const }
    render(<ProductCard result={mockResult} save={{ onSave: () => {} }} />)
    expect((screen.getByTestId('product-save') as HTMLButtonElement).disabled).toBe(true)
  })

  it('state=saving 이면 "저장 중…", saved 면 "저장됨"으로 바뀌고 비활성화된다', () => {
    const { rerender } = render(
      <ProductCard result={withPriceAndBrand} save={{ onSave: () => {}, state: 'saving' }} />,
    )
    let btn = screen.getByTestId('product-save') as HTMLButtonElement
    expect(btn.textContent).toBe('저장 중…')
    expect(btn.disabled).toBe(true)

    rerender(
      <ProductCard result={withPriceAndBrand} save={{ onSave: () => {}, state: 'saved' }} />,
    )
    btn = screen.getByTestId('product-save') as HTMLButtonElement
    expect(btn.textContent).toBe('저장됨')
    expect(btn.disabled).toBe(true)
  })
})

describe('ResultGrid (task 22.1)', () => {
  afterEach(() => cleanup())

  it('renders one ProductCard per result (Req 14.1)', () => {
    render(<ResultGrid results={[withPriceAndBrand, noPriceNoBrand]} />)
    const cards = screen.getAllByTestId('product-card')
    expect(cards).toHaveLength(2)

    // 각 카드에 올바른 상품명이 매핑되는지 확인한다.
    const titles = screen
      .getAllByTestId('product-title')
      .map((node) => node.textContent)
    expect(titles).toEqual([withPriceAndBrand.title, noPriceNoBrand.title])

    // 각 카드의 원본 링크가 새 탭으로 열린다.
    for (const card of cards) {
      const link = within(card).getByTestId(
        'product-original-link',
      ) as HTMLAnchorElement
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toContain('noopener')
    }
  })

  it('renders an empty grid for an empty result list', () => {
    render(<ResultGrid results={[]} />)
    expect(screen.queryAllByTestId('product-card')).toHaveLength(0)
  })
})
