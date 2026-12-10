// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import SearchProgress from './SearchProgress'
import { SEARCH_STAGE } from '../lib/searchProgress'

// SearchProgress 안내 문구 테스트.
// 소요 시간 안내("최대 25초")가 백엔드 SerpApi 타임아웃과 일치하게 표시되는지 확인.

describe('SearchProgress 안내', () => {
  afterEach(() => cleanup())

  it('소요 시간 안내(최대 25초)를 표시한다', () => {
    render(<SearchProgress stage={SEARCH_STAGE.SearchingMarketplaces} />)
    const hint = screen.getByTestId('search-progress-hint')
    expect(hint.textContent).toContain('최대 25초')
  })
})
