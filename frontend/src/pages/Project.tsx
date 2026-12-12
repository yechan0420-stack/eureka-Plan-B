import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  awsServices,
  costSummary,
  getTodoItems,
  iamSummary,
  increments,
  isTodo,
  knownLimitations,
  problem,
  quality,
  regionNote,
  sections,
  sprintProcess,
  team,
  teamNotionUrl,
  userFlow,
  type TodoField,
} from '../content/project'

/**
 * PROJECT (`/project`) — 제출용 소개 화면.
 *
 * 콘텐츠는 content/project.ts 한 파일에서 온다(이 화면은 렌더만 담당). 저장소
 * 근거가 있는 사실만 표시하고, 아직 못 채운 항목은 "작성 필요" 배지로 보여준다.
 * 외부 이미지 없이 텍스트·도표(표/SVG)만 쓴다. 디자인: 블랙 배경·라임 포인트.
 */

/** "작성 필요" 배지 + 안내(hint)를 렌더. 지어낸 내용 대신 무엇을 적을지 알려준다. */
function TodoBadge({ field }: { field: TodoField }) {
  return (
    <span
      data-testid="todo-field"
      className="inline-flex flex-col gap-1 border border-accent/50 bg-surface/40 px-3 py-2 text-left"
    >
      <span className="text-[0.65rem] font-bold uppercase tracking-tightest text-accent">
        작성 필요
      </span>
      <span className="text-xs text-text/60">{field.hint}</span>
    </span>
  )
}

/** 값이 TodoField 면 배지, 아니면 문자열을 그대로 렌더. */
function Field({ value }: { value: string | TodoField }) {
  if (isTodo(value)) return <TodoBadge field={value} />
  return <span className="text-sm text-text/80 md:text-base">{value}</span>
}

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="scroll-mt-24 border-b border-surface pb-3 text-2xl font-bold tracking-tightest md:text-3xl"
    >
      {children}
    </h2>
  )
}

/** AWS 구성도 — 외부 이미지 없이 SVG로 직접 그린다. */
function AwsDiagram() {
  const box =
    'fill-[#181818] stroke-[#2a2a2a]'
  const label = 'fill-[#F5F5F5] text-[11px]'
  const accent = 'fill-[#C5F277] text-[10px] font-bold'
  const line = 'stroke-[#3a3a3a]'
  return (
    <svg
      data-testid="aws-diagram"
      viewBox="0 0 640 360"
      role="img"
      aria-label="CLOSELLER AWS 구성도"
      className="w-full max-w-3xl"
    >
      {/* 브라우저 */}
      <rect x="20" y="150" width="110" height="60" rx="2" className={box} />
      <text x="75" y="175" textAnchor="middle" className={accent}>CLIENT</text>
      <text x="75" y="192" textAnchor="middle" className={label}>브라우저</text>

      {/* Amplify */}
      <rect x="180" y="60" width="130" height="56" rx="2" className={box} />
      <text x="245" y="83" textAnchor="middle" className={accent}>AMPLIFY</text>
      <text x="245" y="100" textAnchor="middle" className={label}>Hosting</text>

      {/* API Gateway */}
      <rect x="180" y="150" width="130" height="60" rx="2" className={box} />
      <text x="245" y="173" textAnchor="middle" className={accent}>API GATEWAY</text>
      <text x="245" y="190" textAnchor="middle" className={label}>HTTP API</text>

      {/* Lambdas */}
      <rect x="360" y="40" width="120" height="40" rx="2" className={box} />
      <text x="420" y="65" textAnchor="middle" className={label}>Upload Lambda</text>
      <rect x="360" y="95" width="120" height="40" rx="2" className={box} />
      <text x="420" y="120" textAnchor="middle" className={label}>Search Lambda</text>
      <rect x="360" y="150" width="120" height="40" rx="2" className={box} />
      <text x="420" y="175" textAnchor="middle" className={label}>Saved Lambda</text>

      {/* 데이터 계층 */}
      <rect x="520" y="30" width="100" height="34" rx="2" className={box} />
      <text x="570" y="52" textAnchor="middle" className={label}>S3</text>
      <rect x="520" y="74" width="100" height="34" rx="2" className={box} />
      <text x="570" y="96" textAnchor="middle" className={label}>DynamoDB ×3</text>
      <rect x="520" y="118" width="100" height="34" rx="2" className={box} />
      <text x="570" y="140" textAnchor="middle" className={label}>SSM</text>

      {/* SerpApi (외부) */}
      <rect x="360" y="250" width="160" height="48" rx="2" className="fill-[#0A0A0A] stroke-[#C5F277]" />
      <text x="440" y="270" textAnchor="middle" className={accent}>SerpApi (외부)</text>
      <text x="440" y="287" textAnchor="middle" className={label}>Google Lens</text>

      {/* 연결선 */}
      <line x1="130" y1="170" x2="180" y2="170" className={line} strokeWidth="1.5" />
      <line x1="130" y1="165" x2="180" y2="88" className={line} strokeWidth="1.5" />
      <line x1="310" y1="175" x2="360" y2="60" className={line} strokeWidth="1.5" />
      <line x1="310" y1="178" x2="360" y2="115" className={line} strokeWidth="1.5" />
      <line x1="310" y1="182" x2="360" y2="170" className={line} strokeWidth="1.5" />
      <line x1="480" y1="60" x2="520" y2="50" className={line} strokeWidth="1.5" />
      <line x1="480" y1="115" x2="520" y2="91" className={line} strokeWidth="1.5" />
      <line x1="480" y1="170" x2="520" y2="95" className={line} strokeWidth="1.5" />
      <line x1="420" y1="135" x2="420" y2="250" className="stroke-[#C5F277]" strokeWidth="1.5" strokeDasharray="4 3" />
    </svg>
  )
}

function Project() {
  const todoItems = getTodoItems()

  return (
    <section className="flex flex-col gap-12">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-bold uppercase tracking-tightest text-accent">PROJECT</p>
        <h1 className="text-4xl font-bold tracking-tightest md:text-6xl">CLOSELLER</h1>
        <p className="max-w-2xl text-sm text-text/60 md:text-base">{problem.tagline}</p>
        <Link
          to="/search"
          className="mt-2 inline-flex w-fit items-center border border-accent px-6 py-3 text-xs font-bold uppercase tracking-tightest text-accent transition-colors duration-300 ease-editorial hover:bg-accent hover:text-background"
        >
          서비스 바로가기 →
        </Link>
      </header>

      {/* 목차 (앵커) */}
      <nav
        data-testid="project-toc"
        className="flex flex-wrap gap-x-5 gap-y-2 border-y border-surface py-4 text-xs font-bold uppercase tracking-tightest"
      >
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="text-text/60 hover:text-accent">
            {s.label}
          </a>
        ))}
      </nav>

      {/* 1. 문제 정의 */}
      <div className="flex flex-col gap-5">
        <SectionTitle id="problem">1. 문제 정의</SectionTitle>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">대상 사용자</h3>
            <Field value={problem.targetUser} />
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">해결하려는 문제</h3>
            <Field value={problem.problemStatement} />
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">범위 · 포함</h3>
            <ul className="list-disc pl-5 text-sm text-text/70">
              {problem.inScope.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">범위 · 미포함</h3>
            <ul className="list-disc pl-5 text-sm text-text/70">
              {problem.outOfScope.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-2 md:col-span-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">선택 이유</h3>
            <Field value={problem.whyChosen} />
          </div>
        </div>
      </div>

      {/* 2. 핵심 기능·흐름 */}
      <div className="flex flex-col gap-5">
        <SectionTitle id="features">2. 핵심 기능과 사용자 흐름</SectionTitle>
        <ol className="flex flex-col gap-2">
          {userFlow.map((step, i) => (
            <li key={step} className="flex gap-3 text-sm text-text/80">
              <span className="font-bold text-accent">{String(i + 1).padStart(2, '0')}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">알려진 한계</h3>
          <ul className="list-disc pl-5 text-sm text-text/70">
            {knownLimitations.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      </div>

      {/* 3. Increment 성장 */}
      <div className="flex flex-col gap-5">
        <SectionTitle id="increments">3. Increment 성장</SectionTitle>
        <div className="flex flex-col gap-8">
          {increments.map((inc) => (
            <div key={inc.title} className="flex flex-col gap-4 border border-surface bg-surface/20 p-5">
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-bold tracking-tightest text-accent">{inc.title}</h3>
                <p className="text-xs uppercase tracking-tightest text-text/40">{inc.period}</p>
              </div>
              <div className="flex flex-col gap-1">
                <h4 className="text-xs font-bold uppercase tracking-tightest text-text/50">사용자가 쓸 수 있게 된 것</h4>
                <ul className="list-disc pl-5 text-sm text-text/70">
                  {inc.delivered.map((x) => <li key={x}>{x}</li>)}
                </ul>
              </div>
              <div className="flex flex-col gap-1">
                <h4 className="text-xs font-bold uppercase tracking-tightest text-text/50">근거 커밋</h4>
                <ul className="flex flex-col gap-1 font-mono text-[0.7rem] text-text/50">
                  {inc.commits.map((c) => <li key={c}>{c}</li>)}
                </ul>
              </div>
              {inc.fixes.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-tightest text-text/50">문제 발견 → 수정</h4>
                  {inc.fixes.map((f) => (
                    <div key={f.commit} className="border-l-2 border-accent/50 pl-3 text-sm">
                      <p className="text-text/80"><span className="text-accent">문제</span> {f.problem}</p>
                      <p className="text-text/80"><span className="text-accent">수정</span> {f.fix}</p>
                      <p className="font-mono text-[0.7rem] text-text/40">{f.commit}</p>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="flex flex-col gap-1">
                <h4 className="text-xs font-bold uppercase tracking-tightest text-text/50">사용자 피드백 · 재시험</h4>
                <TodoBadge field={inc.feedback} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. AWS 구성 */}
      <div className="flex flex-col gap-5">
        <SectionTitle id="aws">4. AWS 구성</SectionTitle>
        <div className="overflow-x-auto border border-surface bg-surface/20 p-4">
          <AwsDiagram />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">서비스별 역할</h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-surface text-left text-xs uppercase tracking-tightest text-text/50">
                  <th className="py-2 pr-4">서비스</th>
                  <th className="py-2">역할</th>
                </tr>
              </thead>
              <tbody>
                {awsServices.map((s) => (
                  <tr key={s.name} className="border-b border-surface/50 align-top">
                    <td className="py-2 pr-4 font-bold text-text/80">{s.name}</td>
                    <td className="py-2 text-text/60">{s.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">IAM 최소 권한</h3>
            <ul className="list-disc pl-5 text-sm text-text/70">
              {iamSummary.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">비용 · Free Tier</h3>
            <ul className="list-disc pl-5 text-sm text-text/70">
              {costSummary.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">리전</h3>
          <p className="text-sm text-text/70">{regionNote}</p>
        </div>
      </div>

      {/* 5. 스프린트 운영 */}
      <div className="flex flex-col gap-5">
        <SectionTitle id="sprint">5. 스프린트 운영</SectionTitle>
        <p className="text-sm text-text/70">{sprintProcess.specFlow}</p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">Planning</h3>
            <TodoBadge field={sprintProcess.planning} />
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">Review</h3>
            <TodoBadge field={sprintProcess.review} />
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">Retrospective</h3>
            <TodoBadge field={sprintProcess.retrospective} />
          </div>
        </div>
      </div>

      {/* 6. 품질 근거 */}
      <div className="flex flex-col gap-5">
        <SectionTitle id="quality">6. 품질 근거</SectionTitle>
        <div className="flex flex-wrap gap-4">
          <div className="flex flex-col border border-surface bg-surface/20 px-5 py-4">
            <span className="text-3xl font-bold text-accent">217</span>
            <span className="text-xs uppercase tracking-tightest text-text/50">백엔드 테스트 통과</span>
          </div>
          <div className="flex flex-col border border-surface bg-surface/20 px-5 py-4">
            <span className="text-3xl font-bold text-accent">144</span>
            <span className="text-xs uppercase tracking-tightest text-text/50">프론트 테스트 통과</span>
          </div>
        </div>
        <p className="text-sm text-text/70">{quality.backendTests}</p>
        <p className="text-sm text-text/70">{quality.frontendTests}</p>
        <p className="text-sm text-text/70">{quality.propertyTesting}</p>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">승인·보안·정직성 규칙</h3>
          <ul className="list-disc pl-5 text-sm text-text/70">
            {quality.rules.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      </div>

      {/* 7. 팀과 기여 */}
      <div className="flex flex-col gap-5">
        <SectionTitle id="team">7. 팀과 기여</SectionTitle>
        <p className="text-sm text-text/60">
          팀 프로젝트 기록:{' '}
          <a
            href={teamNotionUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="team-notion-link"
            className="text-accent underline underline-offset-2"
          >
            Notion
          </a>
        </p>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {team.map((m, i) => (
            <div key={i} data-testid="team-card" className="flex flex-col gap-3 border border-surface bg-surface/20 p-5">
              <h3 className="text-sm font-bold uppercase tracking-tightest text-text/50">팀원 {i + 1}</h3>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-text/40">이름</span>
                <Field value={m.name} />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-text/40">역할</span>
                <Field value={m.role} />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-text/40">기여</span>
                <Field value={m.contribution} />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-text/40">배운 점</span>
                <Field value={m.learned} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 작성 필요 체크리스트 */}
      <div className="flex flex-col gap-3 border border-accent/40 bg-surface/30 p-5">
        <h2 className="text-lg font-bold tracking-tightest text-accent">제출 전 채워야 할 항목</h2>
        <p className="text-xs text-text/50">
          아래 항목은 저장소에 근거가 없어 비워 두었습니다. content/project.ts 에서 채우세요.
        </p>
        <ul data-testid="todo-checklist" className="list-disc pl-5 text-sm text-text/70">
          {todoItems.map((t, i) => (
            <li key={i}>
              <span className="font-bold text-text/80">{t.section}</span> — {t.hint}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default Project
