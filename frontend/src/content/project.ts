/**
 * project.ts — 제출용 PROJECT 화면(/project)의 콘텐츠 데이터.
 *
 * [원칙 — 데이터 정직성]
 * 이 파일에는 저장소에 근거가 있는 사실만 담는다(git log, docs/*.md, template.yaml,
 * README, .kiro/specs, 실제 테스트 실행 결과). 저장소에 없는 내용(팀원 이름·역할·
 * 개인 기여, 사용자 피드백, 스프린트 회고 등)은 지어내지 않고, 값 자리에 상수
 * `TODO`("작성 필요")와 무엇을 적어야 하는지 안내(hint)만 남긴다.
 *
 * 사람이 채워 넣을 때는 이 파일만 고치면 된다(화면 Project.tsx 는 수정 불필요).
 * "작성 필요" 로 남은 항목은 getTodoItems() 로 한곳에서 모아볼 수 있다.
 */

/** "작성 필요" 표식. 화면은 이 값을 만나면 안내 배지로 렌더한다. */
export const TODO = '작성 필요' as const

/** 아직 채우지 않은(작성 필요) 항목. hint 는 "무엇을 적어야 하는지" 안내. */
export interface TodoField {
  readonly status: typeof TODO
  /** 이 자리에 무엇을 적어야 하는지 한국어 안내. */
  readonly hint: string
}

export function todo(hint: string): TodoField {
  return { status: TODO, hint }
}

export function isTodo(value: unknown): value is TodoField {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { status?: unknown }).status === TODO
  )
}

/* ========================================================================== */
/* 1. 문제 정의 (README, requirements.md 근거)                                */
/* ========================================================================== */

export const problem = {
  /** 서비스 한 줄 소개 (README 기준). */
  tagline:
    '패션 사진을 올리면 사진 속 옷과 같거나 비슷한 실제 판매 상품과 판매처를 찾아주는 비주얼 검색 서비스.',
  /** 대상 사용자 — 근거: README/requirements 에 특정 페르소나 서술이 없어 작성 필요. */
  targetUser: todo(
    '대상 사용자(페르소나)를 한두 문장으로. 저장소에 근거가 없으니 팀이 정한 내용을 적으세요.',
  ),
  /** 해결하려는 문제 (README 개요 기준). */
  problemStatement:
    '사진 속 옷이 마음에 들어도 어떤 상품인지·어디서 파는지 찾기 어렵다. 이미지 한 장으로 같은/유사 상품과 판매 링크를 모아 보여준다.',
  /** 범위 — 포함 (README "범위" 기준). */
  inScope: [
    '사진 업로드 → 브라우저 크롭 → 외부 전송 동의 → SerpApi Google Lens 검색 → 결과 카드',
    '관심 상품 저장·조회(ARCHIVE): 저장·목록·삭제 (로그인 없이 브라우저 단위 식별)',
    '가격은 검색 API가 돌려준 통화 그대로 표시(환율 변환 없음)',
  ],
  /** 범위 — 미포함 (README "범위" 기준). */
  outOfScope: [
    'Amazon Bedrock (AI 분석)',
    'Amazon Cognito (로그인·인증)',
    '검색 기록(이력) 저장 — 관심 상품 저장만 포함',
    '환율 변환 (통화가 섞여도 변환하지 않고 숫자값 그대로 정렬·안내만)',
  ],
  /** 이 아이템/주제를 고른 이유 — 저장소에 근거 없음 → 작성 필요. */
  whyChosen: todo(
    '이 아이템을 선택한 이유(동기)를 적으세요. 저장소에는 선택 이유 기록이 없습니다.',
  ),
} as const

/* ========================================================================== */
/* 2. 핵심 기능과 사용자 흐름 (requirements.md, 화면 구현 근거)               */
/* ========================================================================== */

export const userFlow: readonly string[] = [
  '업로드 — 옷이 잘 보이는 사진 선택(JPG·PNG·WEBP, 최대 10MB)',
  '크롭 — 찾고 싶은 옷 하나만 브라우저에서 선택(원본은 서버로 보내지 않음)',
  '외부 전송 동의 — 잘라낸 이미지가 Google Lens로 전송됨을 안내하고 동의 받기',
  '검색 — 업로드 → S3 저장 → Lambda 처리 → SerpApi Google Lens 호출',
  '결과 — 같은/유사 상품 카드(플랫폼·가격·일치도·원본 이동)',
  '저장 — 마음에 드는 결과를 ARCHIVE에 저장',
  'ARCHIVE 조회·삭제 — 저장 목록 확인, 원본 이동, 삭제',
]

/** 알려진 한계 — 모두 저장소 근거가 있는 사실. */
export const knownLimitations: readonly string[] = [
  '관심 상품 저장은 인증이 아니라 브라우저 단위 식별(X-Client-Id, UUID v4)이다. 다른 브라우저·기기·시크릿 창에서는 목록이 보이지 않고, 저장소를 지우면 연결이 끊긴다.',
  '크롭에 얼굴·배경이 함께 들어가면 의류가 아닌 기사·인물 사진 위주 결과가 나올 수 있어, 옷만 잘라내길 권장한다.',
  '가격·판매 상태는 검색 시점 정보이며, 가격을 알 수 없으면 "미확인"으로 표시한다(지어내지 않음).',
  'SerpApi 무료 한도 보호를 위해 월간 전체 호출 상한(기본 200)을 둔다. 한도 도달 시 매월 1일 09시(KST)까지 신규 외부 검색이 막힌다.',
  '외부 검색은 SerpApi Google Lens 결과에 의존하며, SerpApi의 Google Lens Products 타입 지원 중단 등 외부 변경의 영향을 받을 수 있다.',
]

/* ========================================================================== */
/* 3. Increment 성장 (git log 날짜·커밋 근거)                                 */
/* ========================================================================== */

export interface IncrementFix {
  /** 발견한 문제. */
  readonly problem: string
  /** 수정 내용. */
  readonly fix: string
  /** 근거 커밋(해시 + 요약). */
  readonly commit: string
}

export interface IncrementStage {
  readonly title: string
  /** 기간/날짜(git log 기준). */
  readonly period: string
  /** 이 단계에서 "사용자가 쓸 수 있게 된 것". */
  readonly delivered: readonly string[]
  /** 근거 커밋 목록(해시 + 요약 + 날짜). */
  readonly commits: readonly string[]
  /** 실제로 있었던 문제 발견 → 수정 사례(커밋 근거 있음). */
  readonly fixes: readonly IncrementFix[]
  /** 사용자 피드백·재시험 결과 — 저장소에 근거 없음 → 작성 필요. */
  readonly feedback: TodoField
}

export const increments: readonly IncrementStage[] = [
  {
    title: '1차 — Mock 데이터로 전체 흐름 + AWS 배포',
    period: '2026-11-25 ~ 2026-11-30',
    delivered: [
      '업로드 → 크롭 → 동의 → 결과(Mock)까지 전체 흐름을 브라우저에서 사용',
      '시드니(ap-southeast-2) 리전에 백엔드 배포(S3/DynamoDB/Lambda/API Gateway)',
      '프론트 Amplify Hosting 배포로 접속 가능한 URL 확보, E2E(업로드→S3 204→검색 MOCK) 검증',
    ],
    commits: [
      'b7f2af8 (11-26) 프론트엔드 프로젝트 초기화 (Vite + React + TS strict + Tailwind)',
      'fb8766f (11-27) 백엔드 I/O+handler, SAM 인프라, 프론트 업로드·크롭·크롭',
      '607f9d6 (11-27) 로컬 Mock 데모 어댑터 + 배포 준비 문서',
      '1d44abb (11-30) 프로젝트 리전 서울→시드니(ap-southeast-2) 전환',
      'c609789 (11-30) 프론트 Amplify 배포 완료 + CORS 적용',
      '61541f3 (11-30) E2E 검증 성공 기록(업로드→S3 204→검색 MOCK 5건)',
    ],
    fixes: [
      {
        problem: '첫 배포 시 Upload Lambda가 콜드스타트에서 3초 타임아웃',
        fix: 'S3 클라이언트에 리전·SigV4 명시, Upload 타임아웃 조정',
        commit: '8078e3d (11-30) fix(deploy): S3 클라이언트 리전·SigV4 명시, Upload 타임아웃 조정',
      },
    ],
    feedback: todo('1차 Increment에 대한 사용자 시험 반응·재시험 결과를 적으세요(저장소에 기록 없음).'),
  },
  {
    title: '2차 — Google Lens 실연동 + 결과 화면 버그 수정',
    period: '2026-12-10',
    delivered: [
      'SerpApi Google Lens 실연동(UseMockSearch=false), 타임아웃·country/hl 파라미터',
      '결과 카드 품질 개선(크롭 상자 위치, 가격 표시)',
    ],
    commits: [
      'c9f0c07 (12-10) feat(serp): SerpApi 타임아웃·country/hl 파라미터 추가, CORS 기본값 제거',
    ],
    fixes: [
      {
        problem: '크롭 선택 상자가 이미지가 가운데 정렬되면 이미지 왼쪽 바깥에 표시됨',
        fix: 'img와 오버레이를 같은 relative 래퍼로 묶어 기준점 일치',
        commit: 'feef2fe (12-10) fix(CropTool): 선택 오버레이 기준점을 이미지에 맞춰 정렬',
      },
      {
        problem: '가격에 통화 기호가 두 번 표시됨(예: "₩25,760* ₩")',
        fix: 'price에 통화 기호/코드가 이미 있으면 currency를 덧붙이지 않도록 수정',
        commit: '27cf0c7 (12-10) fix(ProductCard): 가격 통화 중복 표기 방지',
      },
      {
        problem: '원화 표시가 통화 기호 형태라 가독성이 낮음',
        fix: '원화를 "43,000원" 형식으로 표시(값 보존)',
        commit: '6f88392 (12-10) feat(ProductCard): 원화 가격을 \'43,000원\' 형식으로 표시',
      },
    ],
    feedback: todo('2차 Increment에 대한 사용자 시험 반응·재시험 결과를 적으세요(저장소에 기록 없음).'),
  },
  {
    title: '3차 — ARCHIVE 저장·조회 + 안정화',
    period: '2026-12-10 ~ 2026-12-11',
    delivered: [
      '관심 상품 저장·조회(ARCHIVE): DynamoDB SavedTable + SavedLambda(POST/GET/DELETE)',
      '검색 결과를 저장하고 ARCHIVE에서 목록·원본 이동·삭제',
      '사용 안내·개인정보·한도 안내 문구 보강',
    ],
    commits: [
      '04defa6 (12-10) feat(archive): 관심 상품 저장 기능 (SavedTable, SavedLambda, ARCHIVE 화면)',
      '77fa925 (12-11) feat(ui): 사용 안내·개인정보·한도 안내 문구 보강',
    ],
    fixes: [
      {
        problem: '가격이 소수(예: 29.99)인 결과를 저장하면 DynamoDB가 float을 거부해 실패, 조회 시 Decimal이 JSON 직렬화 실패로 500',
        fix: '쓰기는 Decimal(str(value))로, 읽기는 Decimal을 int/float으로 변환(값 보존)',
        commit: 'f75387f (12-10) fix(archive): DynamoDB 숫자 타입(Decimal) 저장/조회 버그 수정',
      },
      {
        problem: '검색 후 상단 메뉴로 RESULTS에 다시 들어오면 결과가 사라지고 "NO RESULTS YET" 표시',
        fix: '검색 결과를 sessionStorage에 저장해 메뉴 재진입 시 복원, 빈 화면 정리',
        commit: '46eb066 (12-10) fix(results): 메뉴 이동 후에도 마지막 검색 결과 유지, 빈 화면 정리',
      },
    ],
    feedback: todo('3차 Increment에 대한 사용자 시험 반응·재시험 결과를 적으세요(저장소에 기록 없음).'),
  },
]

/* ========================================================================== */
/* 4. AWS 구성 (template.yaml, docs 근거)                                     */
/* ========================================================================== */

export interface AwsService {
  readonly name: string
  readonly role: string
}

export const awsServices: readonly AwsService[] = [
  { name: 'AWS Amplify Hosting', role: '프론트엔드(React/TS/Vite) 정적 호스팅, 접속 URL 제공' },
  { name: 'Amazon API Gateway (HTTP API)', role: 'POST /uploads, POST /search, POST/GET /saved, DELETE /saved/{savedId} 라우트 + 스로틀 + CORS' },
  { name: 'AWS Lambda — Upload', role: 'S3 Presigned POST 발급(크롭 이미지 직접 업로드)' },
  { name: 'AWS Lambda — Search', role: '검증 → 해시 → 캐시 → 호출제한 → Presigned GET → SerpApi(또는 Mock) → 정규화 → 캐시저장 → 원본 삭제' },
  { name: 'AWS Lambda — Saved', role: '관심 상품 저장/목록/삭제(SavedTable)' },
  { name: 'Amazon S3 (ImageBucket)', role: '업로드 이미지 저장(비공개·암호화·CORS·1일 Lifecycle)' },
  { name: 'Amazon DynamoDB — CacheTable', role: '이미지 해시 기준 검색 결과 캐시(TTL 24시간)' },
  { name: 'Amazon DynamoDB — CounterTable', role: '월간/IP일일 호출 수 카운터(TTL)' },
  { name: 'Amazon DynamoDB — SavedTable', role: '관심 상품 저장(PK clientId, SK savedId, TTL 90일)' },
  { name: 'AWS SSM Parameter Store', role: 'SerpApi Key를 SecureString으로 보관(런타임 로드)' },
  { name: 'Amazon CloudWatch Logs', role: 'Lambda 로그(보존 14일)' },
  { name: 'SerpApi Google Lens (외부)', role: 'AWS 밖 외부 검색 서비스 — 이미지로 상품 후보 검색' },
]

/** IAM 최소 권한 요약 (template.yaml 기준). */
export const iamSummary: readonly string[] = [
  'Upload Lambda: ImageBucket 객체에 s3:PutObject 만 (와일드카드 리소스 없음)',
  'Search Lambda: ImageBucket 객체 s3:GetObject/DeleteObject, Cache/Counter 테이블 Get/Put/UpdateItem, SerpApi Key SSM 파라미터 1개에 ssm:GetParameter',
  'Saved Lambda: SavedTable ARN 하나에 dynamodb:PutItem/Query/DeleteItem 만',
  '정책 리소스에 와일드카드(*)를 쓰지 않고, 각 함수에 필요한 ARN만 부여',
]

/** 비용·Free Tier 요약 (docs/aws-free-tier.md, cost-and-budgets.md 기준). */
export const costSummary: readonly string[] = [
  '상시 과금 리소스(EC2/RDS/NAT Gateway 등) 미정의 — 유휴 시 시간당 요금 없음',
  'DynamoDB 3테이블 각 Provisioned 1 RCU/1 WCU(합계 3/3). 무료 한도(계정·리전당 월 25/25, 25GB)는 테이블별이 아니라 합산 적용이라 그 안으로 판단됨',
  'S3는 1일 Lifecycle + 검색 완료 즉시 원본 삭제(이중)로 저장 최소화',
  'CloudWatch 로그 보존 14일로 저장 비용 상한',
'SerpApi 비용 보호는 캐시(24h) + 월간 전체 상한(200, 무료 250 대비 ~50회 버퍼) + API Gateway 스로틀이 담당. IP 일일 상한(IP_DAILY_LIMIT)은 현재 1,000,000(사실상 무제한)으로 두는데, 발표·시연 때 같은 와이파이 사용자들이 하나의 공인 IP로 묶여 일일 한도를 함께 소진하는 문제를 피하기 위함이다. 비용 상한은 월간 200회가 지킨다.',
  '무료 한도의 "12개월 한정 vs 상시" 여부는 계정 유형·가입 시점에 따라 달라 Billing 화면 확인 필요',
]

/** 리전 선택 이유 (deployment 기록 근거). */
export const regionNote =
  '리전은 시드니(ap-southeast-2)를 쓴다. 이 계정은 서울(ap-northeast-2)이 조직 SCP로 차단되어 있고, 지정 프로젝트 리전이 ap-southeast-2라 전환했다. 리전·모델 ID는 환경변수로 바꿀 수 있다.'

/* ========================================================================== */
/* 5. 스프린트 운영 (.kiro/specs 근거 + 작성 필요)                            */
/* ========================================================================== */

export const sprintProcess = {
  /** 스펙 흐름 소개 (.kiro/specs/closeller-mvp 근거). */
  specFlow:
    '.kiro/specs/closeller-mvp에 Requirements(요구사항, EARS 형식) → Design(아키텍처·데이터 모델·정확성 속성) → Tasks(구현 작업 목록)의 순서로 스펙을 두고, 작업 단위로 구현했다.',
  planning: todo('Sprint Planning 내용(이번 목표·범위 조정)을 적으세요. 저장소에 회의 기록이 없습니다.'),
  review: todo('Sprint Review 내용(목표 대비 실제 작동·피드백)을 적으세요. 저장소에 기록이 없습니다.'),
  retrospective: todo('Sprint Retrospective 내용(잘한 점·개선점·다음 행동)을 적으세요. 저장소에 기록이 없습니다.'),
} as const

/* ========================================================================== */
/* 6. 품질 근거 (실제 테스트 실행 결과 + 규칙)                                */
/* ========================================================================== */

export const quality = {
  /** 실제 실행 결과(2026-12-12 기준). 숫자를 갱신하면 여기만 고친다. */
  backendTests: '백엔드 pytest 217개 통과 (단위 + hypothesis 속성 기반 테스트)',
  frontendTests: '프론트엔드 npm test 144개 통과',
  propertyTesting:
    'hypothesis(백엔드)·fast-check(프론트) 기반 속성 테스트로 매직 바이트 검증, URL 정규화·중복 제거, 호출 제한, Match_Grade, 저장 검증 등의 불변식을 확인',
  rules: [
    '승인 규칙: sam deploy·AWS 리소스 변경·실제 SerpApi 호출은 사용자 승인 후에만 실행',
    '보안 규칙: API Key는 프론트에 넣지 않고 Lambda에서만 사용(SSM SecureString), S3 비공개+암호화, Presigned URL(5분), 업로드 서버 재검증(형식·크기·매직 바이트)',
    '데이터 정직성: 실제 검색 API가 돌려준 값만 표시, 모르면 "미확인", 숫자 점수 대신 등급, Mock은 "TEST DATA" 배지+구매 비활성',
  ],
} as const

/* ========================================================================== */
/* 7. 팀과 기여 (전부 작성 필요 — 저장소에 개인 정보 없음)                    */
/* ========================================================================== */

export interface TeamMember {
  /** 채워진 값은 문자열, 아직이면 TodoField("작성 필요"). */
  readonly name: string | TodoField
  readonly role: string | TodoField
  readonly contribution: string | TodoField
  readonly learned: string | TodoField
}

/** 팀 프로젝트 기록(Notion) URL. 과제 요구 기록 페이지. */
export const teamNotionUrl =
  'https://app.notion.com/p/PlanB-43497f008d60808db22dc2bbc2e75353?source=copy_link'

/** 팀원 카드. 이름·역할은 확정값, 기여·배운 점은 아직 "작성 필요". */
export const team: readonly TeamMember[] = [
  {
    name: '김예찬',
    role: '홈페이지 개설, 수정',
    contribution: todo('주요 기여(어떤 기능·작업을 했는지)'),
    learned: todo('이번 프로젝트에서 배운 점'),
  },
  {
    name: '송민준',
    role: '홈페이지 개설, 수정',
    contribution: todo('주요 기여(어떤 기능·작업을 했는지)'),
    learned: todo('이번 프로젝트에서 배운 점'),
  },
]

/* ========================================================================== */
/* "작성 필요" 항목 모으기 (화면 하단 체크리스트·보고용)                      */
/* ========================================================================== */

export interface TodoEntry {
  readonly section: string
  readonly hint: string
}

export function getTodoItems(): readonly TodoEntry[] {
  const items: TodoEntry[] = []
  const push = (section: string, field: unknown) => {
    if (isTodo(field)) items.push({ section, hint: field.hint })
  }

  push('1. 문제 정의 · 대상 사용자', problem.targetUser)
  push('1. 문제 정의 · 선택 이유', problem.whyChosen)
  increments.forEach((inc, i) => push(`3. Increment ${i + 1}차 · 피드백/재시험`, inc.feedback))
  push('5. 스프린트 · Planning', sprintProcess.planning)
  push('5. 스프린트 · Review', sprintProcess.review)
  push('5. 스프린트 · Retrospective', sprintProcess.retrospective)
  team.forEach((m, i) => {
    push(`7. 팀원 ${i + 1} · 이름`, m.name)
    push(`7. 팀원 ${i + 1} · 역할`, m.role)
    push(`7. 팀원 ${i + 1} · 기여`, m.contribution)
    push(`7. 팀원 ${i + 1} · 배운 점`, m.learned)
  })
  return items
}

/** 화면 섹션 목차(앵커). */
export const sections: readonly { id: string; label: string }[] = [
  { id: 'problem', label: '1. 문제 정의' },
  { id: 'features', label: '2. 핵심 기능·흐름' },
  { id: 'increments', label: '3. Increment 성장' },
  { id: 'aws', label: '4. AWS 구성' },
  { id: 'sprint', label: '5. 스프린트 운영' },
  { id: 'quality', label: '6. 품질 근거' },
  { id: 'team', label: '7. 팀과 기여' },
]
