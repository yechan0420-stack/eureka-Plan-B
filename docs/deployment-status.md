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
6. [ ] (실연동) SerpApi Key를 시드니 SSM에 등록하고 `UseMockSearch=false`로 전환 → 실제 상품 검색
