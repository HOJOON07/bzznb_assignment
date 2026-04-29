# 환율 CRUD GraphQL API (BE 과제 #02)

원화(KRW) ↔ 미화(USD) 환율 정보를 GraphQL로 CRUD하고 MongoDB에 저장하는 서버.

설계 결정과 비즈니스 규칙은 [RESEARCH.md](./RESEARCH.md) 참고.

## 기술 스택

| 영역 | 기술 |
|---|---|
| 언어 | TypeScript 5 |
| GraphQL | Apollo Server v5 + `@apollo/subgraph` (Federation v2) + Express |
| MongoDB | Mongoose 9 |
| 인프라 | Docker Compose (MongoDB 7) |
| 테스트 | Jest + ts-jest + supertest + mongodb-memory-server |
| Node.js | ≥ 20 |

## 세팅

```bash
docker compose up -d
cp .env.example .env
npm install
```

환경 변수 (.env):

| 키 | 기본값 |
|---|---|
| `PORT` | `5110` |
| `MONGO_URI` | `mongodb://localhost:27017/exchange` |
| `HUB_CURRENCY` | `krw` |

## 실행

```bash
# dev (watch)
npm run dev

# production
npm run build && npm start
```

서버: http://localhost:5110/graphql

## 검증

```bash
# 단위 + 통합 테스트
npm test

# 실 서버 대상 8 spec curl 자동 검증
bash scripts/verify.sh
```

## 폴더 구조

```
.
├── src/
│   ├── index.ts                              # 부트스트랩
│   ├── config/env.ts                         # 환경변수
│   ├── db/mongo.ts                           # mongoose 연결
│   ├── graphql/
│   │   ├── schema.ts                         # SDL (Federation v2)
│   │   ├── resolvers.ts                      # Query/Mutation/__resolveReference
│   │   └── server.ts                         # buildSubgraphSchema + ApolloServer
│   ├── modules/exchange/
│   │   ├── exchange.model.ts                 # Mongoose 스키마/인덱스
│   │   ├── exchange.service.ts               # 비즈니스 로직
│   │   ├── exchange.types.ts                 # SUPPORTED_CURRENCIES, DTO
│   │   └── exchange.errors.ts                # ValidationError 등
│   └── utils/
│       ├── currency.ts
│       ├── date.ts
│       └── rate.ts
├── tests/
│   ├── setup/memory-mongo.ts
│   ├── unit/exchange.service.spec.ts         # 19 unit tests
│   └── integration/graphql.spec.ts           # 8 integration tests
├── scripts/verify.sh                         # 실 서버 대상 8 spec 자동 검증
├── docker-compose.yml
├── tsconfig.json / tsconfig.build.json
├── jest.config.ts
├── package.json
└── .env.example
```
