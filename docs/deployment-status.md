# 배포 상태 기록 (Deployment Status)

> 로컬 작동 / 실제 AWS 배포 / Mock vs 실연동을 구분해 기록한다.
> 최종 갱신: 2026-11-30.

## 요약 (현황)

- **리전**: 서울(ap-northeast-2)은 조직 SCP로 차단 → **지정 프로젝트 리전 시드니(ap-southeast-2)로 전환**.
- **시드니 조회**: CloudFormation/Lambda/DynamoDB/API Gateway/SSM/S3(리전 한정)/Amplify **모두 조회 성공**.
- **실제 배포**: 시드니에 **Mock 모드로 `sam deploy` 성공**(스택 `closeller-mvp`, 상태 UPDATE_COMPLETE).
- **검증**: `/uploads` 엔드포인트 **HTTP 200** 정상 응답 확인(Presigned POST 발급). 전체 E2E(업로드→S3 저장→검색) **검증 성공**.
- **프론트엔드 배포 완료**: Amplify Hosting에 배포 → 접속 URL **https://main.dmcrfb1faombu.amplifyapp.com** (실제 CLOSELLER 앱 서빙 확인).
- **CORS**: 백엔드 AllowedOrigin을 Amplify 도메인으로 좁힘(preflight OPTIONS 204, ACAO=Amplify URL 확인).
- 유료 전환·관리자 권한 무조건 추가 **안 함**. 무료 플랜 + 크레딧 $120 범위 내.

## 1. 계정 상태

- 계정 번호: `399008175110` (Kiro CLI와 AWS 콘솔 동일)
- IAM 사용자: `closeller-dev`
- 플랜: 무료 플랜(Free Plan), 크레딧 $120 남음, 무료 플랜 잔여 ~175일(2027-05-23)
- 리전 제한: 조직 SCP `p-hkhiixfp`가 **서울은 차단, 시드니(ap-southeast-2)는 허용**

## 2. 로컬에서 작동하는 부분 (검증 완료)

| 항목 | 명령 | 결과 |
| --- | --- | --- |
| 백엔드 단위·속성 테스트 | `pytest` | 136 통과 |
| 프론트엔드 테스트 | `npm test` | 86 통과 |
| 프론트엔드 빌드 | `npm run build` | 성공 |
| SAM 검증/빌드 | `sam validate` / `sam build` | 성공 |

## 3. 리전별 조회 결과

| 서비스 | 서울(ap-northeast-2) | 시드니(ap-southeast-2) |
| --- | --- | --- |
| CloudFormation | 차단(SCP) | 성공 |
| Lambda | 차단(SCP) | 성공 |
| DynamoDB | 차단(SCP) | 성공 |
| API Gateway | 차단(SCP) | 성공 |
| SSM | 차단(SCP) | 성공 |
| S3 | 차단(글로벌 list) | 성공(`--bucket-region` 한정) |
| Amplify | 차단(SCP) | 성공 |

## 4. 실제 배포 결과 (시드니, Mock 모드)

> (초기 기록 — 현재는 `UseMockSearch=false` 실연동 운영 중. 섹션 6·8·9 참고.)

스택 `closeller-mvp` / 리전 ap-southeast-2 / `UseMockSearch=true`

생성된 자원:
- API 엔드포인트: `https://sugoyx7tve.execute-api.ap-southeast-2.amazonaws.com`
- S3 ImageBucket 1 (비공개·암호화·1일 Lifecycle)
- DynamoDB Cache/Counter 2 (Provisioned 1+1, 무료 한도 대상)
- Lambda Upload/Search 2 (호출당 과금, 유휴 0)
- API Gateway HTTP API 1 (스로틀·CORS)
- CloudWatch LogGroup 2 (14일 보존), IAM Role 2

검증:
- `POST /uploads` → **HTTP 200**, Presigned POST 정상 발급 확인.
- 초기 3초 타임아웃(콜드스타트) 발견 → Lambda 타임아웃 10초로 조정, S3 클라이언트에 리전·SigV4 명시 후 해결.
- **전체 E2E(업로드→S3 직접 업로드→검색 Mock) 검증 성공**:
  - `POST /uploads` → 200, objectKey 발급
  - presigned POST로 S3 직접 업로드 → **HTTP 204(저장 성공)**
  - `POST /search` → `source=MOCK, count=5, cached=false` (검증→해시→캐시→정규화 파이프라인 정상)
  - 즉 "업로드→S3 저장→Lambda 처리→결과 반환" 전체 흐름이 실제 AWS에서 라이브 동작 확인.

## 5. Mock vs 실제 AWS 연동 구분

- **실제 AWS 연동(라이브)**: API Gateway 수신, Lambda 실행, S3 Presigned 발급·저장, DynamoDB 캐시/카운터는 **실제 AWS에서 동작**.
- **Mock 처리 부분**: 외부 검색(SerpApi)만 Mock. `USE_MOCK_SEARCH=true`라 SerpApi 미호출, 고정 MOCK 결과 반환(source="MOCK", 화면 TEST DATA 배지, 구매 버튼 비활성).
- 즉 "업로드→저장→처리→결과" 인프라 흐름은 실제 AWS, 상품 데이터만 Mock. 실연동(SerpApi Key 등록)은 후속 단계.

## 6. 비용 / 무료 범위

- 상시 과금 리소스(EC2/RDS/NAT) 없음. DynamoDB Provisioned 소용량만 상시 요소(무료 한도 범위).
- 외부 비용(SerpApi)은 Mock 모드라 현재 0.
- 크레딧 $120 범위 내, 유료 전환·관리자 권한 추가 안 함.

## 7. 진행 상태 / 남은 단계

완료:
1. [x] 백엔드 `sam deploy`(시드니, Mock 모드)
2. [x] 전체 E2E(업로드→S3 204→검색 MOCK 5건) 검증
3. [x] 프론트 Amplify 배포 → 접속 URL 확보(https://main.dmcrfb1faombu.amplifyapp.com)
4. [x] CORS를 Amplify 도메인으로 좁힘

남은(후속) 단계:
5. [x] 브라우저에서 업로드→크롭→검색→결과 UI 흐름 육안 확인 완료(2026-11-30)
6. [x] (실연동) SerpApi Key를 시드니 SSM에 등록하고 `UseMockSearch=false`로 전환 → 실제 상품 검색

## 8. 호출 한도 변경 (IP 일일 한도 상향, 2026-12-10)

발표·시연을 위해 IP별 일일 검색 한도를 사실상 무제한으로 올렸다.

- **IP별 일일 한도(IpDailyLimit)를 5 → 1,000,000(사실상 무제한)으로 변경.**
  - 이유: 발표·시연 시 같은 와이파이를 쓰는 사용자들이 하나의 공인 IP로 묶여,
    하루 5회 한도를 여럿이 함께 소진해 버리는 문제를 피하기 위함.
- **월간 전체 상한(MonthlyCallLimit) 200은 그대로 유지** → SerpApi 무료 250회 보호.
- 실제 Lambda 환경변수로 확인(CloudFormation 파라미터가 아니라 `aws lambda
  get-function-configuration` 결과): Timeout 29, USE_MOCK_SEARCH "false",
  IP_DAILY_LIMIT "1000000", MONTHLY_CALL_LIMIT "200", SERP_COUNTRY "kr", SERP_HL "ko".

**주의사항**

- 월 200회를 모두 쓰면, **다음 달 1일 09:00(KST, UTC 자정 기준)**까지 전체 사용자가
  한도 초과 상태가 된다(월간 카운터가 그때 리셋). IP 한도를 풀어도 월간 상한은 공유된다.
- 원래대로 되돌리려면 **같은 명령에서 `IpDailyLimit=5`로 재배포**한다.
- 재배포 시 **모든 파라미터를 함께 지정**해야 한다. 누락하면 기본값으로 돌아가고,
  특히 `AllowedOrigin`은 기본값이 없어 배포가 실패한다.

적용한 명령(참고):

```
sam deploy --stack-name closeller-mvp --region ap-southeast-2 --resolve-s3 \
  --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset \
  --parameter-overrides AllowedOrigin=https://main.dmcrfb1faombu.amplifyapp.com \
  UseMockSearch=false SerpTimeoutSeconds=25 SerpCountry=kr SerpHl=ko IpDailyLimit=1000000
```


## 9. 검색 결과 필터링 배포 (2026-12-12)

팀원 PR #1(커밋 `3991cae`, feat(search): 의류 검색 결과 필터링 및 매칭 정확도 개선)을
main 머지 후 **배포 완료**했다.

- **내용**: 결과 필터링 — 비상품 도메인(뉴스·위키·블로그·SNS 등) 제외, 구매 가능한
  결과(쇼핑/중고 플랫폼·가격 있는 결과) 우선 정렬. 백엔드만 변경
  (`normalize.py` 수정 + `product_filter.py` 신규 + 단위 테스트 2개).
- **배포**: `sam deploy`(스택 `closeller-mvp`, ap-southeast-2) →
  `Successfully created/updated stack`. SearchLambda UPDATE_COMPLETE.
- **배포 시각(Search Lambda LastModified)**: 2026-12-12T14:30:45Z (UTC).
- **배포 후 Lambda 확인**: Timeout 29, USE_MOCK_SEARCH "false", IP_DAILY_LIMIT "1000000".
- **검증**: 배포 전 백엔드 pytest 217 통과, 프론트 npm test 144 통과, npm run build 성공.
- 프론트엔드·template.yaml 변경은 없어 Amplify 재배포는 불필요.

> 확인 시 주의: 검색 결과 캐시(Cache_Table, TTL 24시간)에 **이미 저장된 이미지**는
> 배포 전 결과가 그대로 반환될 수 있다. 필터링 변경을 확인하려면 **새 사진**이나
> **다르게 자른 크롭**(= 다른 이미지 해시)으로 검색해야 한다.
