# Research & Design Decisions

## 1. 리서치한 기술과 개념

### 1.1 GraphQL과 SDL

#### 개념

- GraphQL: 클라이언트가 필요한 데이터를 직접 선택해 요청하는 API Query Language
- SDL(Schema Definition Language): GraphQL API의 타입, Query, Mutation, Input 구조를 정의하는 스키마 문법
- Resolver: SDL에 정의된 요청을 실제 비즈니스 로직으로 연결하는 함수

#### REST와의 차이

| 구분 | REST | GraphQL |
|---|---|---|
| 엔드포인트 | 리소스별 URL 분리 | `/graphql` 단일 엔드포인트 |
| 작업 구분 | HTTP Method 중심 | `query`, `mutation` 중심 |
| 응답 구조 | 서버가 응답 형태 결정 | 클라이언트가 필요한 필드 선택 |
| 스키마 | OpenAPI 등 별도 문서화 | SDL 기반 타입 계약 |
| 검증 | 라우터/컨트롤러 진입 후 처리 | GraphQL validation 단계에서 사전 검증 |

#### 적용 지점

- `getExchangeRate`: 환율 조회 Query
- `postExchangeRate`: 환율 등록/수정 Mutation
- `deleteExchangeRate`: 환율 삭제 Mutation
- `InputUpdateExchangeInfo`: 등록/수정 입력 타입
- `InputDeleteExchangeInfo`: 삭제 입력 타입
- `ExchangeInfo`: 환율 응답 타입

#### 정리

- REST 대비 요청/응답 구조의 유연성 확인
- SDL 기반으로 API 계약을 먼저 정의한 뒤 resolver 구현
- `String!`, `Float!`, `input`, `type` 등 GraphQL 타입 시스템 활용
- 잘못된 필수값 누락 요청은 resolver 실행 전 GraphQL 레벨에서 차단

---

### 1.2 Resolver와 Resolution Strategy

#### 개념

- Resolver: GraphQL 요청 필드와 실제 처리 로직을 연결하는 함수
- Query Resolver: 데이터 조회 처리
- Mutation Resolver: 데이터 생성, 수정, 삭제 처리
- Field Resolver: 특정 타입의 필드 계산 또는 참조 처리

#### 환율 조회 케이스

- 같은 통화 조회
  - `usd -> usd`
  - `krw -> krw`
  - 항상 `rate = 1`
- 직접 방향 조회
  - `usd -> krw`
  - DB 저장값 그대로 반환
- 역방향 조회
  - `krw -> usd`
  - DB에 저장된 `usd -> krw` 값의 역수 반환
- 데이터 없음
  - 조회 가능한 환율 없음
  - `null` 반환

#### 적용 방식

```ts
return (
  (await tryIdentity(src, tgt))
  ?? (await tryDirectMatch(src, tgt))
  ?? (await tryInverseMatch(src, tgt))
  ?? null
);
```

#### 설계 의도

- 큰 if/else 블록 대신 조회 전략별 함수 분리
- 같은 통화, 직접 조회, 역방향 조회의 책임 분리
- 향후 JPY, EUR 등 통화 추가 시 `tryHubCurrency`, `tryGraphPath` 같은 전략 확장 가능
- 현재 요구사항은 KRW/USD 중심으로 단순 유지

---

### 1.3 Apollo Server와 Federation

#### 개념

- Apollo Server: Node.js 환경에서 GraphQL API 서버를 구성하기 위한 라이브러리
- Apollo Federation: 여러 GraphQL subgraph를 하나의 supergraph로 조합하기 위한 아키텍처
- Subgraph: 특정 도메인의 GraphQL 스키마와 resolver를 독립적으로 제공하는 서비스
- Supergraph: 여러 subgraph를 조합한 통합 GraphQL 스키마

#### 조사 배경

과제 SDL에 다음과 같은 `@key` directive 포함.

```graphql
type ExchangeInfo @key(fields: "src, tgt") {
  src: String!
  tgt: String!
  rate: Float!
  date: String!
}
```

`@key`는 일반 GraphQL SDL이 아니라 Apollo Federation에서 사용하는 directive이므로, federation subgraph 구성 방식 확인 필요.

#### 주요 개념

- `@key(fields: "src tgt")`
  - `ExchangeInfo`를 `src`, `tgt` 조합으로 식별하는 federation entity 선언
  - 다른 subgraph에서 동일 entity를 참조할 때 사용하는 key 정보
- `buildSubgraphSchema`
  - `@apollo/subgraph`에서 제공하는 schema builder
  - Federation directive와 entity resolver 처리를 위한 subgraph schema 생성
  - `_service`, `_entities` 등 federation 메타 필드 생성
- `__resolveReference`
  - Federation gateway/router가 key만 가지고 entity를 다시 조회할 때 호출되는 resolver
  - 본 구현에서는 `exchangeService.getExchangeRate`로 위임

#### 구현 판단

- 과제는 단일 GraphQL 서버 구조
- 다만 명세에 `@key` 포함 → 일반 schema가 아닌 federation subgraph schema로 구성
- 명세의 `@key(fields: "src, tgt")`는 콤마 구분 형태
- Apollo Federation FieldSet 문법은 `@key(fields: "src tgt")` 공백 구분 형태
- 실제 구현은 federation 문법에 맞춰 공백 구분 방식 사용

#### 정리

- 단일 서버 과제이지만 명세의 federation directive 반영
- `@apollo/subgraph`와 `buildSubgraphSchema` 사용
- `__resolveReference` 추가로 federation entity resolver 구성
- 명세와 federation 문법 차이는 문서에 별도 기록

---

### 1.4 MongoDB와 RDBMS 차이

#### 개념 비교

| RDBMS | MongoDB |
|---|---|
| Table | Collection |
| Row | Document |
| Column | Field |
| Primary Key | `_id` |
| Schema | Flexible Schema |
| JOIN | Embed, Reference, Aggregation |

#### 차이점

- RDBMS
  - 테이블 스키마 기반 데이터 저장
  - row 단위 정형 데이터 관리
  - foreign key, join 중심 관계 모델링
  - DB 레벨 제약 조건 활용
- MongoDB
  - collection 안에 document 저장
  - JSON-like 구조의 유연한 데이터 모델
  - collection 내 document 구조 차이 허용
  - application 레벨 검증 중요

#### 장점

- document 기반 데이터 저장 구조
- JSON과 유사한 형태로 Node.js 객체와 자연스러운 매핑
- 단순한 CRUD 구조에서 빠른 개발 가능
- schema 변경에 대한 부담 감소

#### 주의점

- 스키마가 강제되지 않아 데이터 형태가 흐트러질 가능성
- application 레벨 validation 필요
- 관계형 데이터 모델링에는 RDBMS 대비 추가 설계 필요
- unique index 등 명시적인 제약 설정 필요

#### 적용 지점

환율 데이터는 구조가 단순하고 명확한 document 형태.

```json
{
  "src": "usd",
  "tgt": "krw",
  "rate": 1342.11,
  "date": "2022-11-28"
}
```

#### 정리

- 단일 collection 기반 CRUD에 적합한 구조
- 복잡한 join 필요 없음
- Mongoose를 통해 schema, validation, index 보완
- `(src, tgt, date)` unique index로 중복 upsert 방지

---

### 1.5 Mongoose

#### 개념

- MongoDB용 ODM(Object-Document Mapper)
- MongoDB document를 application object처럼 다룰 수 있도록 지원
- schema, validation, middleware, index를 application 레벨에서 관리

#### 사용 이유

- MongoDB의 flexible schema 보완
- 환율 데이터 구조 고정
- 필수값 및 형식 검증
- unique index 선언
- 저장 전 방어 로직 추가

#### 적용 기능

- Schema 정의
  - `src`, `tgt`, `rate`, `date` 필드 정의
  - 필수값 검증
- Field option
  - `lowercase`
  - `trim`
  - `required`
  - `match`
- Custom validator
  - `rate > 0`
  - `Number.isFinite(rate)`
- Index
  - `{ src: 1, tgt: 1, date: 1 }`
  - unique index로 같은 날짜의 같은 통화쌍 중복 방지
- Middleware
  - `pre('save')`
  - `pre('findOneAndUpdate')`
  - `src === tgt` 형태의 document 저장 방지
- `.lean()`
  - 조회 결과를 Mongoose document가 아닌 plain object로 반환
  - 단순 read-only 조회에서 불필요한 wrapping 비용 감소

#### 정리

- MongoDB의 유연성은 유지
- 환율 데이터의 최소 무결성은 Mongoose로 보완
- service 레벨 검증과 schema 레벨 검증을 함께 사용
- 잘못된 데이터 저장 가능성 최소화

---

### 1.6 mongodb-memory-server

#### 개념

- 테스트 실행 시 임시 MongoDB 인스턴스를 생성하는 패키지
- 실제 MongoDB 컨테이너 없이 테스트 가능
- 테스트 종료 후 인스턴스 제거
- Mongoose 연결 URI만 변경해 동일한 model/service 코드 테스트 가능

#### 사용 이유

- 테스트 데이터 격리
- 로컬 MongoDB 상태에 영향받지 않는 테스트
- 테스트 실행마다 깨끗한 DB 상태 보장
- service 로직과 Mongoose schema 검증을 실제 MongoDB와 유사한 환경에서 확인

#### 적용 방식

- unit test
  - exchange service 비즈니스 로직 검증
  - 같은 통화 처리
  - 직접 조회
  - 역방향 조회
  - upsert
  - delete
  - validation
- integration test
  - GraphQL endpoint 대상 요청 검증
  - query/mutation 응답 구조 검증
  - 과제 curl 시나리오 기반 테스트
- verify script
  - Docker Compose MongoDB 대상 실제 실행 검증
  - `localhost:5110/graphql` 기준 end-to-end 확인

#### 정리

- 자동화 테스트는 mongodb-memory-server 사용
- 실제 실행 검증은 Docker Compose MongoDB 사용
- 테스트 환경과 실제 실행 환경을 분리해 안정성 확보

---

## 2. 비즈니스 로직 의사 결정

### 2.1 Hub Currency 정규화 — 양방향 등록 sync 보장

#### 문제

환율은 본질적으로 양방향 정보다. `usd -> krw = 1342.11`이면 `krw -> usd = 1/1342.11`. 같은 환율 정보를 양쪽 방향으로 따로 저장하면 두 도큐먼트가 sync 안 맞을 위험이 있다.

- 사용자가 직접 양방향을 모두 등록하면 도큐먼트 2개 생성
- 사용자가 정확한 역수가 아닌 값을 등록할 경우 응답이 모순

#### 결정

- 모든 환율을 외국통화 → KRW 방향으로만 저장
- `HUB_CURRENCY = 'krw'`
- `krw -> usd` 입력은 `1/rate`로 변환해 `(usd, krw)`로 upsert
- 응답은 사용자가 요청한 방향대로 변환해서 돌려줌

#### 효과

- 같은 환율 정보는 DB에 도큐먼트 1개로 일원화
- 어느 방향으로 등록하든 동일 도큐먼트 갱신
- 저장 규칙: 모든 도큐먼트는 `tgt = HUB_CURRENCY`이고 `src ≠ tgt`

#### 구현 위치

- `canonicalPair(src, tgt)` in `exchange.service.ts`
- post / delete 모두 동일한 정규화 적용

---

### 2.2 같은 통화 (`src === tgt`) 처리

#### 결정

- 항상 `rate = 1` 응답
- DB에는 저장하지 않음

#### 이유

- 같은 통화 환율은 시간 무관 상수
- "데이터"가 아니라 "정의된 값"
- DB에 저장해도 의미 없는 도큐먼트만 누적
- 데이터 invariant 유지: `src ≠ tgt`

#### 케이스별 동작

- `get`: `tryIdentity` short-circuit → `rate = 1`
- `post`: short-circuit, DB 안 건드림, 응답만 `rate = 1`
- `delete`: short-circuit, DB 안 건드림, 응답만 `rate = 1`

---

### 2.3 역방향 자동 계산

#### 결정

- DB에는 한 방향만 저장
- 반대 방향 조회 시 `1/rate`로 계산해 응답

#### 구현

- `tryDirectMatch`가 못 찾으면 `tryInverseMatch` 시도
- `(tgt, src)` 도큐먼트 찾아서 `1/rate` 반환

#### 효과

- 데이터 중복 제거
- 명세의 `krw -> usd` 조회 기대값(`0.0007450954094671824`)과 일치

---

### 2.4 부동소수점 Round-off 방어

#### 문제

JavaScript `number` 특성상 `1 / rate` 계산을 거치면 마지막 자릿수에 미세한 오차가 생길 수 있음.

```txt
1 / 1342.11                  = 0.0007450954094671824
1 / 0.0007450954094671824    = 1342.1099999999997
```

사용자가 역방향 환율을 다시 등록하면 hub 정규화 과정에서 `1 / rate` 변환이 발생하고, 기존에 저장된 값이 미세한 round-off 오차로 덮어써질 수 있다.

#### 방어 처리

- 입력 검증 (`assertValidRate`)
  - `rate > 0`
  - `Number.isFinite(rate)`
  - 0, NaN, Infinity 입력 차단
- 기존 값 유지 (`nearlyEqual`)
  - 기존 DB 값과 새로 계산한 값이 실질적으로 같으면 update 생략
  - round-off 오차로 기존 값이 덮어써지는 문제 방지
- 저장값 정규화 (`normalizeStoredRate`)
  - 새 값을 저장해야 하는 경우에만 `toPrecision(12)` 적용
  - DB에 불필요하게 긴 부동소수점 노이즈가 저장되는 문제 완화
- 응답값 정규화 미적용
  - 조회 응답에는 `toPrecision` 미적용
  - 명세의 `krw -> usd` 응답값 유지

#### 구현 위치

- `src/utils/rate.ts`: `assertValidRate`, `normalizeStoredRate`, `nearlyEqual`
- `exchange.service.ts` post에서 적용

---

### 2.5 date 처리

#### post: 미지정 시 today (UTC)

- 명세 코멘트: *"값이 없으면, 최신일자로 등록"*
- 등록 요청의 date 미지정은 등록 시점의 today로 해석
- UTC `YYYY-MM-DD`로 통일해 timezone 일관성 확보

#### get: 항상 DB latest

- SDL에 `date` 인자 자체가 없음 → 클라이언트가 date를 보낼 방법이 없음
- 명세 코멘트: *"값이 없으면, 최신일자의 환율을 응답"*
- 조회 요청은 별도 date 인자가 없으므로 환율 history 중 최신값으로 해석
- `findOne({src, tgt}).sort({date: -1})`

#### delete: SDL상 필수

- `InputDeleteExchangeInfo.date: String!` (!)
- 미지정 시 GraphQL 라이브러리가 자동 reject

#### 같은 통화 응답의 date

- get(usd, usd): DB에서 `usd`가 등장하는 가장 최신 도큐먼트 date
- `$or: [{src}, {tgt: src}]`로 어느 방향이든 매칭
- DB가 비어있으면 today fallback

#### date 정밀 검증

- 정규식 `^\d{4}-\d{2}-\d{2}$`만으로는 부족 (`2022-99-99`, `2022-02-30` 통과)
- `isValidDateString`: Date 파싱 후 ISO 재직렬화 비교
  - `new Date("2022-02-30T00:00:00Z")`는 `2022-03-02`로 자동 보정됨
  - 입력값과 재직렬화 결과를 비교해 rollover 차단

---

### 2.6 통화 검증 — Allowlist 기반 확장 가능 enum

#### 결정

```ts
export const SUPPORTED_CURRENCIES = ['krw', 'usd'] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];
export const isCurrency = (v: string): v is Currency => ...
```

- 통화 목록을 한 곳에서 관리
- 컴파일 타임 literal union 타입 + 런타임 type guard
- 통화 추가는 배열에 한 줄 추가

#### 이유

- 명세는 `krw`, `usd`로 한정되어 있지만 `SDL`은 `String!`로 임의 통화 입력 가능
- allowlist 검증으로 잘못된 통화 코드 차단
- 미래 EUR/JPY 추가 시 코드 수정 최소화

---

### 2.7 Cross-pair 거부

#### 결정

둘 다 hub가 아닌 페어(`usd -> eur` 등)는 `ValidationError`로 거부.

#### 이유

- 현재는 `krw`, `usd`만 지원하므로 실제로는 allowlist 검증 단계에서 대부분의 cross-pair가 먼저 거부됨
- 다만 향후 `eur`, `jpy` 같은 통화를 추가하더라도, 둘 다 hub가 아닌 페어는 별도 cross-rate 전략이 없으면 `ValidationError`로 거부하도록 설계
- 이렇게 하면 현재 구현과 미래 확장 설명이 충돌하지 않음

#### 미래 확장 자리

- `tryHubCurrency` 전략을 strategy chain에 추가하면 KRW를 hub로 cross rate 계산 가능
- 그래프 BFS 기반 다중 경로 변환은 별도 strategy로 확장

---

## 3. 테스트 작성 및 검증

### 3.1 테스트 전략 (3-Tier)

| Tier | 도구 | 대상 |
|---|---|---|
| 단위 (unit) | Jest + ts-jest + mongodb-memory-server | service layer 비즈니스 로직 |
| 통합 (integration) | + supertest | GraphQL 엔드포인트 응답 |
| E2E (verify) | bash + curl + python3 | 실 mongo + 실 서버 |

#### 분리 이유

- 단위는 비즈니스 룰을 빠르게 회귀 검증 (서버 부팅 X)
- 통합은 GraphQL 직렬화/계약 검증 (Apollo 스택 포함)
- E2E는 채점자가 jest 없이도 실 환경 동작 확인

---

### 3.2 단위 테스트 (19건)

#### 환경

- `mongodb-memory-server`로 테스트용 MongoDB 인스턴스 생성
- mongoose URI만 변경하면 실제 service/model 코드를 그대로 사용
- 매 테스트 시작 시 collection 초기화 (`beforeEach`로 격리)

#### 카테고리

- `getExchangeRate` (7건)
  - 같은 통화 short-circuit (DB 비어있을 때)
  - 같은 통화 (DB latest 사용)
  - 직접 매칭
  - 역방향 매칭 (1/rate 정확도)
  - 여러 date 중 최신 반환
  - 데이터 없을 때 null
  - 입력 통화 normalize (대소문자/공백)
- `postExchangeRate` (8건)
  - 같은 통화 → DB 저장 안 함
  - 역방향 입력 → canonical 변환
  - upsert
  - `nearlyEqual`로 round-off 오염 차단
  - cross-pair reject
  - `rate <= 0` reject
  - invalid date reject (rollover 포함)
  - date 미지정 시 today
- `deleteExchangeRate` (4건)
  - 같은 통화 → DB 안 건드림
  - 직접 삭제
  - 역방향 삭제 (1/rate 응답)
  - 삭제 대상 없을 때 null

#### 의도

- 비즈니스 룰 1개당 테스트 1건 매칭
- 룰 변경 시 즉시 빨간불로 회귀 발견

---

### 3.3 통합 테스트 (8건)

#### 환경

- supertest로 Apollo Server를 in-process로 띄움
- mongoose는 단위 테스트와 동일한 테스트용 MongoDB 사용
- 실제 HTTP request → response cycle을 검증

#### 케이스

- 명세 8개 curl 시나리오를 그대로 코드화
- 응답 JSON 구조 + 비즈니스 룰 동시 검증
- 부동소수점 정확도 (`0.0007450954094671824` 등) 명세값 그대로 일치

---

### 3.4 verify.sh — 실 환경 E2E 검증

#### 환경

- `npm run dev`로 실 dev 서버 띄움
- Docker Compose의 실 mongo 컨테이너(`bzznb-mongo`) 사용
- 실제 데이터가 mongo에 insert/delete 됨

#### 동작

1. `docker exec`로 collection 초기화 (`deleteMany`)
2. SETUP: `postExchangeRate(usd, krw, 1342.11, "2022-11-28")` 실행
3. 명세에 제공된 8개 curl 시나리오 실행
4. python3로 응답 JSON 정렬 후 기대값과 비교
5. PASS/FAIL 카운트 출력

#### 의도

- 채점자가 jest 환경 없이도 실행 결과 즉시 확인
- bash + curl + python3는 거의 모든 dev 환경에 존재
- 실제 mongo 컨테이너 동작까지 보장 (테스트용 MongoDB로는 검증 안 되는 부분)

---

### 3.5 결과

- `npm test`: 27/27 PASS (단위 19 + 통합 8)
- `bash scripts/verify.sh`: 8/8 PASS

테스트용 MongoDB와 Docker MongoDB를 분리해 빠른 회귀 테스트와 실제 실행 환경 검증을 함께 확보.
