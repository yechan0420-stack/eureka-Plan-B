# 배포 상태 기록 (Deployment Status)

> 교수님 안내에 따라 **로컬에서 작동하는 부분**과 **AWS 배포가 막힌 부분**을 구분해 기록한다.
> 최종 확인일: 2026-11-27 (서울 기준)

## 요약

CLOSELLER 1차 MVP의 코드·테스트·인프라 정의(SAM)는 모두 완성되어 **로컬에서 검증 통과**했다.
그러나 실제 AWS 배포는 **계정이 "무료 플랜(Free Plan)" 상태라 AWS가 자동으로 건 SCP(서비스 제어 정책)**
때문에 차단되어 있어, 교수님 지침대로 **임의 유료 전환 없이 대기 중**이다.

## 1. 계정 상태

- 계정 번호: `399008175110` (Kiro CLI와 AWS 콘솔 **동일 확인**)
- IAM 사용자: `closeller-dev` (생성일 2026-11-26)
- 플랜: **무료 플랜(Free Plan) 계정** — "무료 플랜 기간 만료 또는 크레딧 소진 시 이용 종료", 크레딧 $120 남음
- 제한 주체: AWS 관리 조직 SCP `p-hkhiixfp` (org `589885115119`) — **학교/교수가 건 것이 아니라 AWS가 신규 무료 계정에 자동 적용**

## 2. 로컬에서 작동하는 부분 (검증 완료)

| 항목 | 명령 | 결과 |
| --- | --- | --- |
| 백엔드 단위·속성 테스트 | `pytest` | 136개 전부 통과 |
| 프론트엔드 테스트 | `npm test` | 86개 전부 통과 |
| 프론트엔드 빌드 | `npm run build` | 성공 (dist 생성) |
| SAM 템플릿 검증 | `sam validate` | 통과 |
| SAM 빌드 | `sam build` | 성공 |
| Mock 전체 흐름 | `npm run dev` (`VITE_USE_MOCK=true`) | 업로드→크롭→동의→결과 로컬 작동 |

## 3. AWS 배포가 막힌 부분 (SCP explicit deny)

여러 리전(서울/버지니아/오리건/도쿄/아일랜드)에서 동일하게 차단됨.

| 서비스 | 접근 | 배포 역할 |
| --- | --- | --- |
| STS | 허용 | 신원 확인 |
| IAM | 허용 | 권한 관리 |
| CloudFront | 허용 | CDN |
| CloudFormation | **차단** | sam deploy 엔진 |
| S3 | **차단** | 이미지 저장 |
| DynamoDB | **차단** | 캐시/카운터 |
| Lambda | **차단** | 백엔드 함수 |
| API Gateway | **차단** | 엔드포인트 |
| SSM Parameter Store | **차단** | 비밀값 저장 |
| Amplify | **차단** | 프론트 호스팅 |

### 대표 오류 원문

```
aws cloudformation list-stacks --region ap-northeast-2
AccessDenied: User: arn:aws:iam::399008175110:user/closeller-dev
is not authorized to perform: cloudformation:ListStacks
with an explicit deny in a service control policy:
arn:aws:organizations::589885115119:policy/o-zvet3vtav3/service_control_policy/p-hkhiixfp
```

## 4. 판단과 다음 단계

- 배포에 필요한 핵심 서비스(S3/DynamoDB/Lambda/API Gateway/CloudFormation)와 프론트 호스팅(Amplify)이
  모두 막혀, **무료 플랜 SCP 범위 안에서는 배포 경로가 없다.**
- "업그레이드 계획"(유료 전환)을 하면 풀릴 것으로 보이나, **교수님이 임의 유료 전환을 금지**하여 보류.
- 교수님께 플랜 상태와 오류 원문을 보고하고, **유료 전환 가능 여부 또는 대체 환경 안내를 대기** 중.
