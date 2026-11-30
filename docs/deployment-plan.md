# 배포 계획 (Deployment Plan) — 지정 리전 ap-southeast-2 (시드니)

> 최종 갱신: 2026-11-27. 아직 **배포하지 않음**(교수님 승인 대기). 본 문서는 계획·근거만 기록한다.

## 1. 리전 재조사 결과 (중요 — 기존 결론 수정)

이전에 "무료 플랜이라 배포 불가"로 판단했으나 **오판이었다.** 원인은 플랜이 아니라 **리전**이었다.
조직 SCP(`p-hkhiixfp`)는 **서울(ap-northeast-2)은 차단**하지만 **지정 프로젝트 리전 시드니(ap-southeast-2)는 허용**한다.

### 지정 리전(ap-southeast-2) 조회 결과 — 전부 성공

| 서비스 | 명령 | 결과 |
| --- | --- | --- |
| CloudFormation | `aws cloudformation list-stacks --region ap-southeast-2` | 성공 `{"StackSummaries": []}` |
| Lambda | `aws lambda list-functions --region ap-southeast-2` | 성공 `{"Functions": []}` |
| DynamoDB | `aws dynamodb list-tables --region ap-southeast-2` | 성공 `{"TableNames": []}` |
| API Gateway | `aws apigatewayv2 get-apis --region ap-southeast-2` | 성공 `{"Items": []}` |
| SSM | `aws ssm describe-parameters --region ap-southeast-2` | 성공 `{"Parameters": []}` |
| S3 | `aws s3api list-buckets --region ap-southeast-2 --bucket-region ap-southeast-2 --max-items 10` | 성공 `{"Buckets": []}` |

- 참고: `aws s3api list-buckets`(옵션 없음)는 글로벌 작업 `s3:ListAllMyBuckets`라 SCP로 차단됨.
  `--bucket-region ap-southeast-2`로 리전을 한정하면 허용됨.
- CLI 신원: 계정 `399008175110`, 사용자 `closeller-dev`, 프로필 default, 기본 리전 `ap-southeast-2`로 변경함.

## 2. 로컬 설정 변경 (완료)

리전 관련 로컬 설정을 모두 `ap-southeast-2`로 맞춤:
- `.env.example`: `AWS_REGION=ap-southeast-2`, API URL 예시 리전
- `README.md`, `docs/setup-guide.md`, `docs/aws-free-tier.md`, `design.md`: 서울 → 시드니
- `.kiro/steering/closeller.md`: 리전 규칙을 시드니로 변경(사유 기록)
- AWS CLI 기본 리전: `aws configure set region ap-southeast-2`
- `template.yaml`: 리전 하드코딩 없음(`AWS::Region` 의사 파라미터 사용) — 변경 불필요

리전 변경 후 로컬 검증: 백엔드 pytest 136 통과, 프론트 빌드 성공·테스트 86 통과, `sam validate`/`sam build` 성공.

## 3. 배포 시 생성될 AWS 자원 (ap-southeast-2)

CloudFormation 스택 1개(`sam deploy`)로 아래를 생성한다. 상시 과금 리소스(EC2/RDS/NAT) 없음.

| 논리 자원 | 유형 | 비용 성격 |
| --- | --- | --- |
| ImageBucket | S3 버킷 (비공개·암호화·CORS·1일 Lifecycle) | 저장/요청당, 1일 후 자동 삭제 |
| CacheTable | DynamoDB (1 RCU / 1 WCU, TTL) | 무료 한도 범위 소용량 |
| CounterTable | DynamoDB (1 RCU / 1 WCU, TTL) | 무료 한도 범위 소용량 |
| UploadLambda | Lambda (128MB, 3s) | 호출당, 유휴 0 |
| SearchLambda | Lambda (128MB, 10s) | 호출당, 유휴 0 |
| HttpApi | API Gateway HTTP API (스로틀·CORS) | 요청당, 유휴 0 |
| LogGroup x2 | CloudWatch Logs (14일 보존) | 저장량당 |

## 4. 필요한 권한 / 사전 준비

- 배포 실행 IAM: CloudFormation, S3, DynamoDB, Lambda, API Gateway, IAM(역할 생성), Logs, SSM 읽기 — 모두 ap-southeast-2에서 허용 확인됨(S3는 리전 한정).
- SerpApi Key: `aws ssm put-parameter`로 SecureString 등록 필요(사용자가 직접, 리전 ap-southeast-2). Mock 모드면 생략 가능.
- 프론트 Amplify 호스팅: 별도 확인 필요(이전 서울 조회에서 amplify는 차단됐었음 → ap-southeast-2에서 재확인 대상).

## 5. 무료 이용 범위 / 비용

- 계정: 무료 플랜, 크레딧 $120 남음, 무료 플랜 잔여 175일(2027-05-23).
- 설계상 모든 자원이 무료 한도 또는 종량제(유휴 0). 상시 과금 리소스 없음.
- 외부 비용(SerpApi)은 캐시·호출 상한·스로틀로 보호. 개발 중에는 Mock 모드로 호출 0.

## 6. 다음 단계 (승인 후 실행)

1. (선택) SerpApi Key를 ap-southeast-2 SSM에 등록
2. `sam deploy --guided --region ap-southeast-2` (스택 생성)
3. 출력된 API URL을 프론트 `.env`의 `VITE_API_BASE_URL`에 반영
4. 프론트 호스팅(Amplify 또는 대안) 배포 — ap-southeast-2 가용성 확인 후
5. 배포 URL에서 업로드→크롭→검색→결과 전체 흐름 확인

**주의**: 2~5단계는 AWS 자원 생성/비용 발생 작업이므로 사용자 승인 후에만 실행한다(Req 23.1).
