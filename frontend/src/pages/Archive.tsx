import { useCallback, useEffect, useState } from 'react'
import ProductCard from '../components/ProductCard'
import { ApiError, savedApi } from '../lib/apiClient'
import type { NormalizedResult, SavedItem } from '../lib/apiTypes'

/**
 * ARCHIVE (`/archive`) — 저장한 관심 상품 목록.
 *
 * 기존 "COMING SOON" 안내를 실제 저장 목록으로 교체한다. 저장한 카드 그리드
 * (ResultGrid/ProductCard 스타일 재사용), 원본 이동(ProductCard 기본)과 삭제
 * 버튼, 빈 상태 안내, 오류 메시지를 제공한다.
 *
 * 데이터는 `GET /saved`(X-Client-Id 자동 첨부)로 가져온다. 로그인은 없고
 * 브라우저 단위 식별자로 구분한다(한계는 README/ABOUT 에 명시).
 */

/** SavedItem(저장 응답)을 ProductCard 가 받는 NormalizedResult 형태로 맞춘다.
 *  저장 대상이 아닌 region/brand 는 표시에 쓰지 않으므로 중립값을 채운다. */
function toCardResult(item: SavedItem): NormalizedResult {
  return {
    title: item.title,
    link: item.link,
    image_url: item.image_url,
    price: item.price,
    currency: item.currency,
    price_sort_value: item.price_sort_value,
    platform: item.platform,
    region: '미확인',
    match_type: item.match_type,
    match_grade: item.match_grade,
    source: item.source,
    brand: null,
  }
}

function Archive() {
  const [items, setItems] = useState<SavedItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await savedApi.list()
      setItems([...res.items])
    } catch (err) {
      setItems([])
      setError(
        err instanceof ApiError
          ? '저장 목록을 불러오지 못했습니다. 잠시 후 다시 시도하세요.'
          : '저장 목록을 불러오지 못했습니다.',
      )
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleRemove = useCallback(
    async (savedId: string) => {
      setRemovingId(savedId)
      setError(null)
      try {
        await savedApi.remove(savedId)
        setItems((prev) => (prev ? prev.filter((it) => it.savedId !== savedId) : prev))
      } catch {
        setError('삭제하지 못했습니다. 잠시 후 다시 시도하세요.')
      } finally {
        setRemovingId(null)
      }
    },
    [],
  )

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold tracking-tightest md:text-6xl">ARCHIVE</h1>
        <p className="text-sm text-text/50">저장한 관심 상품</p>
      </header>

      {error ? (
        <p
          data-testid="archive-error"
          role="alert"
          className="border border-accent/50 px-4 py-3 text-xs text-accent"
        >
          {error}
        </p>
      ) : null}

      {items === null ? (
        <p data-testid="archive-loading" className="text-sm text-text/40">
          불러오는 중…
        </p>
      ) : items.length === 0 ? (
        <div
          data-testid="archive-empty"
          className="flex min-h-[30vh] flex-col items-center justify-center gap-3 text-center"
        >
          <p className="text-lg font-bold text-text/70">아직 저장한 상품이 없습니다</p>
          <p className="max-w-sm text-sm text-text/40">
            VISUAL SEARCH 결과에서 마음에 드는 상품을 저장하면 여기에 모입니다.
          </p>
        </div>
      ) : (
        <div data-testid="archive-grid" className="editorial-grid">
          {items.map((item) => (
            <ProductCard
              key={item.savedId}
              result={toCardResult(item)}
              purchaseSlot={
                <button
                  type="button"
                  data-testid="archive-remove"
                  disabled={removingId === item.savedId}
                  onClick={() => void handleRemove(item.savedId)}
                  className="inline-flex items-center border border-text/30 px-3 py-1.5 text-[0.65rem] font-bold uppercase tracking-tightest text-text/60 transition-colors duration-300 ease-editorial hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {removingId === item.savedId ? '삭제 중…' : '삭제'}
                </button>
              }
            />
          ))}
        </div>
      )}
    </section>
  )
}

export default Archive
