# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Inside Finances API** — personal finance REST API (income/expenses, categories, totalizers, monthly summary) built with NestJS 11, TypeScript 5, TypeORM, MySQL and Docker. Documentation is bilingual: `README.md` (English) and `README.pt-BR.md` (Portuguese) — keep both in sync when documenting user-facing changes. The `script/` folder holds a standalone Node.js importer for the author's Excel history.

## Environment constraints

The WSL shell has **Node.js (via nvm), npm and Docker**, but **not yarn** — use the `npm run <script>` equivalents of the commands below. `server/node_modules` is installed and `server/package-lock.json` is committed.

## Claude Code hooks & plugins (`.claude/`)

- **Lint on Stop** (`.claude/hooks/lint_on_stop.sh`): at the end of each turn, runs `eslint --fix` on the `server/{src,test}/**/*.ts` files changed vs `HEAD` (plus untracked ones). Remaining errors block the stop once (exit 2) so they get fixed; on the second attempt it only warns.
- **Secrets guardrail** (`.claude/hooks/secrets_guard.py` + `permissions.deny`): blocks reading/grepping real `.env*` files (`*.example` is allowed), keys/kubeconfig, printing env vars, `kubectl get secret -o …`, writing literal credentials (tokens, private keys, connection strings with passwords, `password|secret|token|*_key` literals), and `git commit`/`git push` whose diff contains them. Secrets go in env vars read through `ApiConfigService`, with placeholders in `.env.example`/`.env.docker.example`. False positives: adjust `PLACEHOLDER_HINTS`/patterns in the script — don't work around the hook.
- **Review before push** (`.claude/hooks/review_before_push.py`): blocks `git push` until `security-reviewer` and `infra-consistency-reviewer` have reviewed `<upstream>..HEAD`; approval is the reviewed HEAD SHA in `.claude/.review-ok` (gitignored), so any new commit requires a new review. Don't write the marker without running both reviewers, and don't push if they report a 🔴 finding introduced by the pushed commits — show it to the user instead.
- **Subagents** (`.claude/agents/`, read-only): `security-reviewer` (auth/JWT, IDOR, secrets, DTO validation, infra credentials) and `infra-consistency-reviewer` (cross-checks env vars, ports, image tags, Node versions and package manager across `ApiConfigService`, `ormconfig.ts`, `.env*.example`, Dockerfile, compose, `k8s/`, CI and README).
- **Plugins** (project scope): `typescript-lsp` (requires global `typescript-language-server`), `context7`, `claude-code-setup`, `ponytail` (marketplace `DietrichGebert/ponytail`).

## Commands

All commands run from `server/` (package manager: **yarn**):

```bash
yarn start:dev                          # dev server (watch mode)
yarn build                              # nest build
yarn lint                               # eslint (with --fix)
yarn format                             # prettier
yarn test                               # jest unit tests (*.spec.ts in src/)
yarn test transactions.service          # single test file (name pattern)
yarn test -t "test name"                # single test case
yarn test:e2e                           # e2e tests (server/test/, separate jest config)
yarn typeorm migration:run -d ormconfig.ts   # run TypeORM migrations
```

Local stack (Docker, when available): `docker-compose up -d --build` — requires `server/.env.docker` first (copy from `.env.docker.example`; needs `DB_*`, `PORT`, `ENVIRONMENT=local`, `ENABLE_ORM_LOGS`, `JWT_KEY`). API at `http://localhost:3333/api`, Swagger at `/doc`.

## Architecture

The codebase is **mid-migration from classic NestJS+TypeORM modules to DDD/CQRS**. Only the `transactions` module has started the migration; `auth`, `users`, `transactionsCategory` and `summary` still follow the classic pattern (controller → service → TypeORM entity/repository).

### Two Transaction entities coexist

- `src/domain/entities/transaction.entity.ts` — DDD entity (extends `AggregateRoot`, props hidden behind getters, created via `Transaction.create()`). Also defines `TypeTransactionEnum` (`RECIPE`/`EXPENSE`) and `TypeExpenseEnum`.
- `src/modules/transactions/entities/transaction.entity.ts` — legacy TypeORM entity, still the one wired to the DB (migrations, summary triggers).

A second, simpler enum `TypeEnum` (`+`/`-`) lives in `src/enums/`; unifying both is a known roadmap item — the API↔domain conversion lives in `TransactionFactory.toTransactionType()`.

### DDD layer (`src/domain/`)

- `common/` — building blocks: `Entity`, `AggregateRoot` (collects `_domainEvents`), `DomainEvent`, `UniqueEntityID`.
- `entities/` — domain models; `events/` — domain events.
- `modules/transactions/factory/transaction.factory.ts` — builds the domain entity from the DTO (maps `type` `+`/`-` → `RECIPE`/`EXPENSE` via `toTransactionType()`, derives the installment series from `installment`/`finalInstallment` and passes `userId`; `expenseType` is still a placeholder until the enums are unified).

### Installments flow via CQRS domain events

`TransactionsService.create()` → `TransactionFactory.create()` → `Transaction.generateInstallments()` records an `InstallmentsGeneratedEvent` on the aggregate → the service publishes `domainEvents` to the `EventBus` (`@nestjs/cqrs`) → `InstallmentsGeneratedHandler` creates the remaining installments.

**Both the service and the event handler currently use in-memory `Transaction[]` "repositories"** (marked with TODOs) — persistence is intentionally disconnected during the migration, and installments generated by the handler are not visible to the service until the DDD repository connects them. Reconnecting a TypeORM DDD repository is the top roadmap item. `yearMonth` (`YYYY-MM`) and `year` are derived from `date` inside `Transaction.create()`/`update()` (don't pass them in), and entities serialize through `toJSON()` — never send raw props to the API layer.

### TypeORM & configuration

- `synchronize: false` — all schema changes must go through migrations in `src/migrations/` (`yarn typeorm migration:run -d ormconfig.ts`). `ormconfig.ts` is a standalone DataSource used only by the CLI.
- Entity autoload glob is `src/modules/**/*.entity` (set in `ApiConfigService.ormConfig`) — domain entities are intentionally NOT registered as TypeORM entities.
- Env vars are read through `SharedModule`/`ApiConfigService` and are **fail-fast**: any missing var crashes the app at boot, so always add new vars to `.env.example` and `.env.docker.example`.

### Bootstrap (`src/main.ts`)

Global prefix `/api`; Swagger at `/doc` (version string mirrors `server/package.json` version — update both together); global `ValidationPipe` with `whitelist + forbidNonWhitelisted`, so DTOs must declare every accepted field; global rate limiting; the JWT secret is required fail-fast via `JWT_KEY` (`ApiConfigService.jwtConfig`); `JwtAuthGuard` is registered globally (`APP_GUARD` in `AuthModule`) — every route requires a Bearer token unless decorated with `@Public()` (from `modules/auth/jwt/jwt-auth.guard.ts`; currently `POST /auth/login` and `POST /users`). `AuthService` validates against in-memory fake users (`modules/auth/fake-users.ts`, scrypt `salt:hash`) — it does NOT touch `UsersService`/the DB yet; the JWT payload is `{ sub, username, email }` and `req.user` is `{ id, username, email }`.

## Git workflow & conventions

- Branches: work on `develop`, merge into `prod` (the default branch) via PRs.
- CI/CD (`.github/workflows/main.yml`): build on push to `develop` and on PRs to `prod`; push to `prod` also deploys via rsync/SSH.
- Commits follow conventional-commit style (`feat:`, `fix:`, `chore:`).
- Comments and user-facing error messages mix Portuguese and English (both are acceptable; match the surrounding file).
- Migrations are named `<timestamp>-<PascalCaseName>.ts`.

## Roadmap

The README carries an authoritative Roadmap section (reconnect persistence to the DDD model, unify type enums, user id from JWT instead of `:userId`, scrypt migration of the users table, restore the test suite). Consult it before planning refactors — some quirks in the code (hardcoded values, stubs, stale `main` trigger in CI) are known transition artifacts, not oversights.
