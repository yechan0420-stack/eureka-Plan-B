/**
 * ABOUT (`/about`) — 서비스 소개 + Match_Grade 휴리스틱 명시 (Req 11.7, 18.1).
 * Match_Grade(일치도 등급)가 SerpApi 결과의 "유형"(동일 상품 후보 / 유사 상품)과
 * "순위(position)"에 기반한 휴리스틱이며 숫자 점수가 아니라는 점을 명시한다.
 */
function About() {
  return (
    <section className="flex flex-col gap-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold tracking-tightest md:text-6xl">
          About
        </h1>
        <p className="max-w-2xl text-sm text-text/60 md:text-base">
          CLOSELLER는 사진 한 장으로 비슷하거나 동일한 옷을 파는 페이지를 찾아주는
          비주얼 검색 서비스입니다. 외부 검색은 SerpApi의 Google Lens API만
          사용합니다.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold tracking-tightest md:text-3xl">
          Match_Grade
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-text/70 md:text-base">
          일치도 등급(Match_Grade)은 검색 결과의 <strong>유형</strong>(동일 상품
          후보 / 유사 상품)과 <strong>순위(position)</strong>를 기반으로 한
          휴리스틱으로 산정됩니다. 숫자 점수를 사용하지 않으며 값은 항상 "높음",
          "보통", "낮음" 세 등급 중 하나입니다. 유형·순위 기반 휴리스틱이므로
          실제 일치 정도를 정밀하게 보장하지 않습니다.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold tracking-tightest md:text-3xl">
          이용 안내
        </h2>
        <ul
          data-testid="about-usage"
          className="flex max-w-2xl list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-text/70 md:text-base"
        >
          <li>
            사용법: 옷이 잘 보이는 사진을 올리고(UPLOAD), 찾고 싶은 옷 하나만
            선택한 뒤(CROP), 같거나 비슷한 상품과 판매처를 확인합니다(DISCOVER).
          </li>
          <li>
            얼굴·배경을 빼고 옷만 선택하면 정확도가 높아집니다.
          </li>
          <li>
            올린 사진은 선택한 영역만 잘라 외부 검색 서비스(Google Lens)로 전송하며,
            원본은 서버로 보내지 않습니다. 잘라낸 이미지는 검색이 끝나면 바로
            삭제되고, 남아 있더라도 1일 안에 자동 삭제됩니다. 사진 속 인물은
            식별하지 않으며 옷만 검색합니다.
          </li>
          <li>
            결과는 외부 판매 사이트로 연결되며, 가격과 판매 상태는 검색 시점
            정보라 실제와 다를 수 있습니다. 가격이 없으면 '미확인'으로 표시합니다.
          </li>
          <li>
            같은 이미지는 24시간 동안 저장된 결과를 다시 보여줍니다.
          </li>
          <li>
            ARCHIVE 저장 항목은 90일 후 자동 삭제됩니다.
          </li>
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold tracking-tightest md:text-3xl">
          알려진 한계 · 관심 상품 저장
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-text/70 md:text-base">
          ARCHIVE의 관심 상품 저장은 <strong>로그인(인증)이 아니라</strong> 브라우저
          단위 구분입니다. 처음 방문 시 브라우저에 임의의 식별자(clientId)를 만들어
          저장하고, 저장 요청에 함께 보냅니다. 따라서 다른 브라우저·기기·시크릿
          창에서는 다른 사용자로 취급되어 저장 목록이 보이지 않고, 브라우저 저장소를
          지우면 연결이 끊깁니다. 이 식별자는 위조할 수 있어 민감한 접근 제어
          용도로는 쓰지 않으며, 저장되는 값도 공개된 상품 정보(제목·링크·가격 등)뿐
          입니다.
        </p>
      </div>
    </section>
  )
}

export default About
