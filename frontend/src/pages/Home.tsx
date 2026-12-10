import { Link } from 'react-router-dom'

/**
 * HOME (`/`) — 메인 랜딩/업로드 진입 화면 (Req 18.1).
 * 메인 문구는 design.md 의 "메인 문구(그대로 사용)"를 한 글자도 바꾸지 않고
 * 그대로 표시한다. (번역/수정 금지)
 */
function Home() {
  return (
    <section className="flex flex-col gap-10">
      {/* 메인 문구 — design.md 그대로 */}
      <div className="flex flex-col gap-4">
        <p className="text-sm font-bold uppercase tracking-tightest text-accent md:text-base">
          CLOSELLER.
        </p>
        <h1 className="text-5xl font-bold tracking-tightest md:text-8xl">
          FIND WHAT THEY WEAR.
        </h1>
        <p className="text-base font-bold uppercase tracking-tightest text-text/70 md:text-xl">
          UPLOAD. IDENTIFY. DISCOVER.
        </p>
        <p className="max-w-xl text-sm text-text/60 md:text-base">
          사진 한 장으로 당신이 찾던 옷을 발견하세요.
        </p>
      </div>

      {/* 3단계 사용법 — 간단 안내(실제 흐름: 업로드 → 크롭 → 결과). */}
      <ol
        data-testid="home-how-to"
        className="grid grid-cols-1 gap-4 border-t border-surface pt-8 sm:grid-cols-3"
      >
        <li className="flex flex-col gap-2">
          <span className="text-sm font-bold tracking-tightest text-accent">01 UPLOAD</span>
          <span className="text-sm text-text/60">옷이 잘 보이는 사진을 올리세요</span>
        </li>
        <li className="flex flex-col gap-2">
          <span className="text-sm font-bold tracking-tightest text-accent">02 CROP</span>
          <span className="text-sm text-text/60">찾고 싶은 옷 하나만 선택하세요</span>
        </li>
        <li className="flex flex-col gap-2">
          <span className="text-sm font-bold tracking-tightest text-accent">03 DISCOVER</span>
          <span className="text-sm text-text/60">같거나 비슷한 상품과 판매처를 확인하세요</span>
        </li>
      </ol>

      <div>
        <Link
          to="/search"
          className="inline-block border border-accent px-8 py-4 text-sm font-bold uppercase tracking-tightest text-accent transition-colors duration-300 ease-editorial hover:bg-accent hover:text-background"
        >
          Start Visual Search
        </Link>
      </div>
    </section>
  )
}

export default Home
