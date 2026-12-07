# Graph Report - inside-finances-be  (2026-12-07)

## Corpus Check
- Corpus is ~14,687 words - fits in a single context window. You may not need a graph.

## Summary
- 816 nodes · 1293 edges · 55 communities (33 shown, 22 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 32 edges (avg confidence: 0.87)
- Token cost: 59,257 input · 0 output

## Community Hubs (Navigation)
- Transaction Domain Entity
- Architecture Docs & Roadmap
- DDD Building Blocks & Events
- Summary Module
- Excel Importer Script
- K8s API Deployment
- Runtime Dependencies
- CI/CD Workflow
- Dev Dependencies
- App Module & Guards
- Auth Module
- TypeScript Config
- Transaction Categories
- Users Controller
- Docker Compose
- Transaction DTOs & CQRS
- Secrets Guard Hook
- JWT & Config Service
- Claude Code Settings
- Package Metadata
- Data Migrations & Legacy Entity
- User DTOs & Local Auth
- K8s Migration Job
- Users Entity
- NPM Scripts
- K8s Pod Spec
- Type Enums & Factory
- Transactions TypeORM Entity
- K8s Database
- Bootstrap & Rate Limit
- Create Transaction DTO
- K8s DB Secret
- K8s DB Service
- Jest Config
- Summary Totals Entity
- Users Service Tests
- ESLint Config
- K8s Replica Selector
- K8s Volume Claim
- Nest CLI Config
- Users Table Migration
- Transactions Table Migration
- Category Table Migration
- Summary Table Migration
- Summary YearMonth Migration
- Installment Column Migration
- Update User DTO
- Lint On Stop Hook
- Nest CLI Dep
- tsconfig-paths Dep
- Jest Types Dep
- Node Types Dep
- Passport JWT Types
- Passport Local Types

## God Nodes (most connected - your core abstractions)
1. `Transaction` - 37 edges
2. `@nestjs/common` - 33 edges
3. `typeorm` - 21 edges
4. `CreateTransactionsDTO` - 20 edges
5. `Users` - 19 edges
6. `ApiConfigService` - 19 edges
7. `compilerOptions` - 19 edges
8. `README.md (English)` - 19 edges
9. `CreateUserDTO` - 17 edges
10. `UsersService` - 17 edges

## Surprising Connections (you probably didn't know these)
- `Roadmap (pt-BR)` --semantically_similar_to--> `Roadmap`  [INFERRED] [semantically similar]
  README.pt-BR.md → README.md
- `DDD/CQRS mid-migration architecture` --semantically_similar_to--> `Architecture evolution to DDD + @nestjs/cqrs`  [INFERRED] [semantically similar]
  CLAUDE.md → README.md
- `In-memory Transaction[] repositories` --semantically_similar_to--> `Architecture migration in-progress notice`  [INFERRED] [semantically similar]
  CLAUDE.md → README.md
- `README.pt-BR.md (Portuguese)` --semantically_similar_to--> `README.md (English)`  [INFERRED] [semantically similar]
  README.pt-BR.md → README.md
- `Aviso de migracao de arquitetura em andamento` --semantically_similar_to--> `Architecture migration in-progress notice`  [INFERRED] [semantically similar]
  README.pt-BR.md → README.md

## Import Cycles
- 2-file cycle: `server/src/domain/entities/transaction.entity.ts -> server/src/domain/events/transaction/installments-generated.event.ts -> server/src/domain/entities/transaction.entity.ts`

## Hyperedges (group relationships)
- **Installments domain-event flow** — claude_transaction_factory, claude_installments_event_flow, claude_installments_generated_handler, claude_in_memory_repositories [EXTRACTED 1.00]
- **Roadmap items for DDD migration completion** — readme_roadmap_reconnect_persistence, readme_roadmap_unify_enums, readme_roadmap_jwt_guard, readme_roadmap_bcrypt, readme_roadmap_test_suite [EXTRACTED 1.00]

## Communities (55 total, 22 thin omitted)

### Community 0 - "Transaction Domain Entity"
Cohesion: 0.05
Nodes (5): Transaction, FindAllWithQueryDto, UpdateTransactionsDTO, TransactionsController, TransactionsService

### Community 1 - "Architecture Docs & Roadmap"
Cohesion: 0.05
Nodes (39): ApiConfigService fail-fast env config, Bootstrap (main.ts): /api prefix, Swagger /doc, ValidationPipe, rate limit, JWT_KEY, Git workflow: develop -> prod via PRs, conventional commits, Inside Finances API, Installments flow via CQRS domain events, InstallmentsGeneratedHandler, Lint on Stop hook (lint_on_stop.sh), CLAUDE.md (Claude Code guidance) (+31 more)

### Community 2 - "DDD Building Blocks & Events"
Cohesion: 0.09
Nodes (14): AggregateRoot, DomainEvent, Entity, UniqueEntityID, periodFrom(), TransactionProps, TypeExpenseEnum, ESSENTIAL (+6 more)

### Community 3 - "Summary Module"
Cohesion: 0.09
Nodes (7): @nestjs/testing, CreateSummaryDto, UpdateSummaryDto, SummaryTransactionMonth, SummaryController, SummaryModule, SummaryService

### Community 4 - "Excel Importer Script"
Cohesion: 0.08
Nodes (31): axios, dotenv, http, node-fetch, read-excel-file, dateFns, dotenv, fetch (+23 more)

### Community 5 - "K8s API Deployment"
Cohesion: 0.07
Nodes (31): env, image, imagePullPolicy, name, ports, apiVersion, kind, metadata (+23 more)

### Community 6 - "Runtime Dependencies"
Cohesion: 0.07
Nodes (30): class-transformer, mysql2, @nestjs/mapped-types, @nestjs/platform-express, passport, passport-local, reflect-metadata, rimraf (+22 more)

### Community 7 - "CI/CD Workflow"
Cohesion: 0.08
Nodes (24): runs-on, steps, jobs, build, name, on, pull_request, push (+16 more)

### Community 8 - "Dev Dependencies"
Cohesion: 0.08
Nodes (24): eslint-config-prettier, jest, @nestjs/schematics, source-map-support, supertest, ts-loader, ts-node, @types/express (+16 more)

### Community 9 - "App Module & Guards"
Cohesion: 0.15
Nodes (8): @nestjs/common, @nestjs/config, @nestjs/typeorm, JwtAuthGuard, TransactionsCategoryModule, TransactionsCategoryService, providers, SharedModule

### Community 10 - "Auth Module"
Cohesion: 0.14
Nodes (7): @nestjs/jwt, @nestjs/passport, AuthController, AuthModule, AuthService, LocalAuthGuard, LocalStrategy

### Community 11 - "TypeScript Config"
Cohesion: 0.09
Nodes (21): exclude, extends, compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, experimentalDecorators (+13 more)

### Community 13 - "Users Controller"
Cohesion: 0.14
Nodes (3): UsersController, UsersModule, UsersService

### Community 14 - "Docker Compose"
Cohesion: 0.10
Nodes (19): build, container_name, depends_on, ports, restart, volumes, working_dir, context (+11 more)

### Community 15 - "Transaction DTOs & CQRS"
Cohesion: 0.19
Nodes (4): class-validator, @nestjs/cqrs, @nestjs/swagger, Totalizers

### Community 16 - "Secrets Guard Hook"
Cohesion: 0.21
Nodes (9): block(), check_bash(), git(), is_placeholder(), is_sensitive_path(), main(), scan(), scan_diff() (+1 more)

### Community 18 - "Claude Code Settings"
Cohesion: 0.12
Nodes (16): enabledPlugins, claude-code-setup@claude-plugins-official, context7@claude-plugins-official, ponytail@ponytail, typescript-lsp@claude-plugins-official, extraKnownMarketplaces, ponytail, hooks (+8 more)

### Community 19 - "Package Metadata"
Cohesion: 0.12
Nodes (16): eslint, passport-jwt, prettier, ts-jest, @types/supertest, author, passport-jwt@4.0.1, description (+8 more)

### Community 20 - "Data Migrations & Legacy Entity"
Cohesion: 0.15
Nodes (4): typeorm, PopulateCategory1675178646205, PopulateSummaryTransactionsYearMonth1675390598580, TransactionsCategory

### Community 22 - "K8s Migration Job"
Cohesion: 0.12
Nodes (15): apiVersion, command, env, image, name, kind, metadata, name (+7 more)

### Community 24 - "NPM Scripts"
Cohesion: 0.13
Nodes (15): scripts, build, format, lint, prebuild, start, start:debug, start:dev (+7 more)

### Community 25 - "K8s Pod Spec"
Cohesion: 0.14
Nodes (14): envFrom, image, name, ports, volumeMounts, app, labels, containers (+6 more)

### Community 26 - "Type Enums & Factory"
Cohesion: 0.21
Nodes (7): TypeTransactionEnum, EXPENSE, RECIPE, TypeEnum, Expense, Recipe, TransactionFactory

### Community 28 - "K8s Database"
Cohesion: 0.20
Nodes (10): apiVersion, kind, metadata, PersistentVolumeClaim mysql-data, Deployment db, name, apiVersion, kind (+2 more)

### Community 29 - "Bootstrap & Rate Limit"
Cohesion: 0.22
Nodes (7): express-rate-limit, @nestjs/core, express-rate-limit@8.2.1, @nestjs/core@^11.1.13, AppModule, LIMIT_EACH_REQUEST, WINDOW_MS

### Community 31 - "K8s DB Secret"
Cohesion: 0.22
Nodes (9): Secret db-secret, apiVersion, kind, stringData, type, MYSQL_DATABASE, MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD (+1 more)

### Community 32 - "K8s DB Service"
Cohesion: 0.22
Nodes (9): Service db-service, port, targetPort, apiVersion, kind, metadata, spec, ports (+1 more)

### Community 33 - "Jest Config"
Cohesion: 0.22
Nodes (9): jest, collectCoverageFrom, coverageDirectory, moduleFileExtensions, rootDir, testEnvironment, testRegex, transform (+1 more)

### Community 35 - "Users Service Tests"
Cohesion: 0.29
Nodes (4): PrevEmailSymbol, PrevPasswordSymbol, mockUserCreate, oneUser

### Community 36 - "ESLint Config"
Cohesion: 0.29
Nodes (6): eslint-plugin-prettier, @typescript-eslint/eslint-plugin, prettierRecommended, tseslint, eslint-plugin-prettier@5.5.5, @typescript-eslint/eslint-plugin@8.54.0

### Community 38 - "K8s Replica Selector"
Cohesion: 0.33
Nodes (6): spec, app, app, matchLabels, replicas, selector

### Community 39 - "K8s Volume Claim"
Cohesion: 0.40
Nodes (5): spec, storage, requests, accessModes, resources

### Community 40 - "Nest CLI Config"
Cohesion: 0.50
Nodes (3): collection, $schema, sourceRoot

## Knowledge Gaps
- **25 isolated node(s):** `RECIPE`, `EXPENSE`, `ESSENTIAL`, `NOT_ESSENTIAL`, `LOSS` (+20 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 367 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@nestjs/common` connect `App Module & Guards` to `Transaction Domain Entity`, `Summary Totals Entity`, `Summary Module`, `DDD Building Blocks & Events`, `Users Service Tests`, `Runtime Dependencies`, `Auth Module`, `Users Controller`, `Transaction DTOs & CQRS`, `Package Metadata`, `Data Migrations & Legacy Entity`, `Bootstrap & Rate Limit`?**
  _High betweenness centrality (0.135) - this node is a cross-community bridge._
- **What connects `RECIPE`, `EXPENSE`, `ESSENTIAL` to the rest of the system?**
  _25 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Transaction Domain Entity` be split into smaller, more focused modules?**
  _Cohesion score 0.05451127819548872 - nodes in this community are weakly interconnected._
- **Why does `typeorm` connect `Data Migrations & Legacy Entity` to `Summary Totals Entity`, `Summary Module`, `Excel Importer Script`, `Users Service Tests`, `Runtime Dependencies`, `App Module & Guards`, `Users Table Migration`, `Transactions Table Migration`, `Category Table Migration`, `Summary Table Migration`, `Summary YearMonth Migration`, `Installment Column Migration`, `Users Controller`, `Package Metadata`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Should `Architecture Docs & Roadmap` be split into smaller, more focused modules?**
  _Cohesion score 0.054078014184397165 - nodes in this community are weakly interconnected._
- **Why does `Transaction` connect `Transaction Domain Entity` to `DDD Building Blocks & Events`, `Type Enums & Factory`, `Excel Importer Script`, `Transaction DTOs & CQRS`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `DDD Building Blocks & Events` be split into smaller, more focused modules?**
  _Cohesion score 0.08879492600422834 - nodes in this community are weakly interconnected._