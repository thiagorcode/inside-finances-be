# Implementation Plan: Auth Security Hardening

**Branch**: `001-auth-security-hardening` | **Date**: 2026-11-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-auth-security-hardening/spec.md`

## Summary

The Inside Finances API (NestJS 11, TypeScript 5, TypeORM, MySQL) currently has a partially implemented auth module with critical security gaps: JWT guard exists but is not applied to routes, passwords use SHA-256 (unsuitable for password storage), no password complexity validation, no rate limiting on auth endpoints, and no account lockout mechanism. This feature hardens authentication by: (1) applying JwtAuthGuard globally (except login/health), (2) migrating password hashing to bcrypt (cost ≥12) with transparent legacy migration, (3) enforcing strong password policies (12+ chars, complexity, breached password check), (4) adding auth-specific rate limits (5 login/min/IP, 3 register/hour/IP), and (5) implementing account lockout after 5 failed attempts (15 min). The existing Users entity and AuthModule provide the foundation; changes span AuthService, Users entity, UsersService, guards, DTOs, and new middleware/interceptors.

## Technical Context

**Language/Version**: TypeScript 5.x (NestJS 11)

**Primary Dependencies**: 
- @nestjs/common, @nestjs/core, @nestjs/jwt, @nestjs/passport, @nestjs/cqrs
- passport, passport-jwt, passport-local
- class-validator, class-transformer
- bcrypt (new) or @node-rs/argon2 (alternative)
- typeorm, mysql2
- express-rate-limit (already used globally)
- @nestjs/throttler (alternative for rate limiting)

**Storage**: MySQL 8.x via TypeORM (synchronize: false, migrations required)

**Testing**: Jest (unit: `yarn test`, e2e: `yarn test:e2e`)

**Target Platform**: Linux server (Docker container), Node.js 20+

**Project Type**: Web service (REST API)

**Performance Goals**: 
- Login latency < 500ms p95 (including bcrypt verification)
- Rate limit check < 10ms overhead
- Support 1000 concurrent authenticated users

**Constraints**: 
- No Node.js/npm/Docker in development WSL (verify by static analysis only)
- JWT_KEY env var required fail-fast at boot
- Migrations must be created for schema changes (TypeORM CLI)
- Global ValidationPipe with whitelist + forbidNonWhitelisted
- Existing MySQL triggers on transactions tables must not be affected
- Legacy SHA-256 hashes must remain verifiable during migration

**Scale/Scope**: 
- Single application (monolith), ~10 modules
- Auth module + Users module primarily affected
- ~5-10 new/modified files per module
- Database migration for 2 new columns on `users` table

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

The constitution file at `.specify/memory/constitution.md` is a template with placeholders and has not been ratified with project-specific principles. Since no binding constitution exists, this gate is **PASSED by default** (no violations to check). If a constitution is later ratified, re-evaluation will be required.

## Project Structure

### Documentation (this feature)

```text
specs/001-auth-security-hardening/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
└── tasks.md             # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
server/
├── src/
│   ├── app/
│   │   └── app.module.ts                 # Root module (AuthModule already imported)
│   ├── main.ts                           # Bootstrap (global rate limit, ValidationPipe, JWT guard NOT applied)
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.module.ts            # AuthModule (JwtModule, PassportModule, strategies)
│   │   │   ├── auth.service.ts           # AuthService (validateUser, login - SHA-256 check)
│   │   │   ├── auth.controller.ts        # AuthController (/auth/login, LocalAuthGuard)
│   │   │   ├── dto/                      # NEW: LoginDTO, RegisterDTO with validation
│   │   │   ├── guards/
│   │   │   │   ├── jwt-auth.guard.ts     # JwtAuthGuard (exists, NOT applied globally)
│   │   │   │   ├── local-auth.guard.ts   # LocalAuthGuard (exists)
│   │   │   │   └── throttler-auth.guard.ts # NEW: Auth-specific rate limit guard
│   │   │   ├── strategies/
│   │   │   │   ├── jwt.strategy.ts       # JwtStrategy (exists)
│   │   │   │   └── local.strategy.ts     # LocalStrategy (exists)
│   │   │   ├── interceptors/
│   │   │   │   └── auth-lockout.interceptor.ts # NEW: Account lockout check
│   │   │   └── services/
│   │   │       └── password.service.ts   # NEW: Bcrypt hash/verify, strength check, breach check
│   │   ├── users/
│   │   │   ├── users.module.ts           # UsersModule
│   │   │   ├── users.service.ts          # UsersService (create, findByLogin, findByEmailAndUser)
│   │   │   ├── users.controller.ts       # UsersController (POST /users for registration)
│   │   │   ├── entities/
│   │   │   │   └── users.entity.ts       # Users entity (SHA-256 hash in @BeforeInsert/@BeforeUpdate)
│   │   │   ├── dtos/
│   │   │   │   ├── createUser.dto.ts     # CreateUserDTO (needs password validation)
│   │   │   │   └── updateUser.dto.ts     # UpdateUserDTO
│   │   │   └── tests/
│   │   ├── transactions/                 # Unaffected
│   │   ├── transactionsCategory/         # Unaffected
│   │   └── summary/                      # Unaffected
│   ├── shared/
│   │   ├── services/
│   │   │   └── api-config.service.ts     # ApiConfigService (jwtConfig, ormConfig - fail-fast env)
│   │   ├── constants/
│   │   │   └── configServer.ts           # WINDOW_MS, LIMIT_EACH_REQUEST (global rate limit)
│   │   └── shared.module.ts              # SharedModule
│   └── migrations/                       # NEW migration for users table columns
│       └── [timestamp]-AddAuthSecurityColumns.ts
```

**Structure Decision**: Option 1 (Single project) — NestJS monolith with modules under `src/modules/`. The auth and users modules are the primary targets; shared config and main bootstrap are secondary touchpoints.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| (none — no ratified constitution) | N/A | N/A |

---

## Phase 0: Research & Clarification

### Unknowns Requiring Research

1. **Password hashing algorithm choice**: bcrypt vs Argon2id
   - bcrypt: mature, wide support, CPU-only cost factor
   - Argon2id: memory-hard, better GPU resistance, requires native binding (@node-rs/argon2)
   - Decision needed for FR-005 implementation

2. **Breached password check integration**: Pwned Passwords API (k-anonymity) vs local dictionary
   - API: always current, network dependency, rate limited
   - Local: offline, stale without updates, no external calls
   - Decision needed for FR-004 implementation

3. **Rate limiting storage**: in-memory (express-rate-limit default) vs Redis
   - In-memory: simple, resets on restart, single-instance only
   - Redis: persistent, distributed, adds infrastructure
   - Current global limit uses in-memory; decision affects FR-009

4. **JWT token invalidation on password change**: short expiry (current 1d) vs refresh token + blacklist
   - Short expiry: simpler, forces re-login on password change
   - Refresh tokens: better UX, more complex, needs token storage
   - Related to FR-013 (optional)

5. **Account lockout storage**: in-memory map vs database columns
   - In-memory: lost on restart, single-instance
   - Database: persistent, survives restart, works distributed
   - Spec FR-010 implies persistent (15 min duration), so DB columns preferred

### Research Tasks

- [ ] Research bcrypt vs Argon2id for NestJS/TypeScript — recommend bcrypt for simplicity (pure JS, no native deps) unless regulatory requirement for Argon2
- [ ] Research Pwned Passwords k-anonymity API integration pattern — recommend local dictionary for v1 (top 10k-100k passwords), API for v2
- [ ] Research @nestjs/throttler vs express-rate-limit for per-route limits — recommend @nestjs/throttler for decorator-based per-route config
- [ ] Research JWT blacklist patterns (Redis SET with TTL) — document for future if refresh tokens added

### Output: research.md

Will be generated with decisions and rationale for each unknown.

---

## Phase 1: Design & Contracts

### Data Model (→ data-model.md)

**User Entity Updates** (add to existing `Users` entity):
| Field | Type | Constraints | Purpose |
|-------|------|-------------|---------|
| `failedLoginAttempts` | int | default: 0, min: 0 | Counter for consecutive failed logins |
| `lockedUntil` | timestamp | nullable | Account lockout expiry; null = not locked |
| `passwordHash` | varchar(255) | NOT NULL | Renamed from `password`; stores bcrypt/Argon2 hash |
| `passwordAlgorithm` | varchar(20) | default: 'bcrypt', enum: ['bcrypt', 'argon2id', 'sha256-legacy'] | Tracks hash algorithm for migration |

**Migration Strategy**:
- Add `failedLoginAttempts`, `lockedUntil`, `passwordAlgorithm` columns
- Rename `password` → `passwordHash` (or keep `password` column, reinterpret content)
- Existing rows: `passwordAlgorithm` = 'sha256-legacy', `failedLoginAttempts` = 0, `lockedUntil` = NULL
- On successful login with legacy hash: verify via SHA-256, then re-hash with bcrypt, update `passwordHash` and `passwordAlgorithm`

### Contracts (→ contracts/)

**Auth API Endpoints**:

| Method | Path | Auth | Rate Limit | Description |
|--------|------|------|------------|-------------|
| POST | `/api/auth/login` | None | 5/min/IP | Login with username/email + password → JWT |
| POST | `/api/users` | None | 3/hour/IP | Register new user (validated password) |
| GET | `/api/users` | JWT | Global | List users (existing) |
| GET | `/api/users/:id` | JWT | Global | Get user by ID (existing) |
| PATCH | `/api/users/:id` | JWT | Global | Update user (existing) |
| PATCH | `/api/users/:id/deactivate` | JWT | Global | Deactivate user (existing) |

**Request/Response Schemas**:

```typescript
// POST /api/auth/login request
interface LoginRequest {
  login: string;      // username or email
  password: string;
}

// POST /api/auth/login success response (202)
interface LoginResponse {
  accessToken: string;
  user: {
    id: string;
    email: string;
    username: string;
    active: boolean;
  };
}

// POST /api/users request (registration)
interface RegisterRequest {
  username: string;
  email: string;
  password: string;   // validated: 12+ chars, complexity, not breached
  isActive?: boolean; // default true
}

// Error responses
interface AuthErrorResponse {
  statusCode: number;
  message: string | string[]; // validation errors array or single message
  error: string;              // "Unauthorized", "Bad Request", "Too Many Requests"
}

// Distinct lockout error
interface LockoutErrorResponse {
  statusCode: 423;
  message: "Account temporarily locked. Try again in 15 minutes.";
  error: "Locked";
}
```

### Quickstart Validation Guide (→ quickstart.md)

**Prerequisites**:
- MySQL 8.x running (Docker: `docker-compose up -d`)
- `server/.env.docker` configured (copy from `.env.docker.example`, set `JWT_KEY`, `DB_*`, `PORT=3333`)
- Node.js 20+ (not available in WSL — verify via static analysis / CI)

**Validation Scenarios**:

1. **Login with valid credentials** → 202 + JWT token
2. **Login with invalid password** → 401 (generic message)
3. **Login with non-existent user** → 401 (same as invalid password)
4. **Login with inactive user** → 401
4. **Rate limit: 6th login attempt in 1 minute** → 429
5. **Account lockout: 5 failed attempts → 6th attempt** → 423 (Locked)
6. **Lockout expiry: wait 15 min → valid login works** → 202
7. **Registration with strong password** → 201, password stored as bcrypt
8. **Registration with weak password (<12 chars)** → 400 validation error
9. **Registration with breached password** → 400 validation error
10. **Protected endpoint without JWT** → 401
11. **Protected endpoint with expired JWT** → 401
12. **Protected endpoint with valid JWT** → 200
13. **Legacy user login (SHA-256 hash)** → 202, hash migrated to bcrypt

**Commands** (run from `server/` when environment available):
```bash
yarn build                          # Compile TypeScript
yarn typeorm migration:run -d ormconfig.ts  # Run migrations
yarn start:dev                      # Start dev server
# Test with curl/Postman against http://localhost:3333/api
yarn test                           # Unit tests
yarn test:e2e                       # E2E tests
```

---

## Phase 2: Implementation Tasks (Preview — for /speckit-tasks)

Key implementation areas:

1. **PasswordService** (new): bcrypt hash/verify, strength validator, breach checker
2. **Users Entity Migration**: Add columns, rename password→passwordHash, add passwordAlgorithm
3. **AuthService**: Replace SHA-256 verify with PasswordService; migrate legacy on login
4. **UsersService.create**: Integrate password strength validation before save
5. **CreateUserDTO / LoginDTO**: Add class-validator decorators for password rules
6. **JwtAuthGuard Application**: Global guard in main.ts (exclude /auth/login, /doc, health)
7. **Auth Rate Limiting**: @nestjs/throttler with per-route decorators on login/register
8. **Account Lockout**: Interceptor or guard checking `lockedUntil`, incrementing `failedLoginAttempts`
9. **Database Migration**: TypeORM migration for new columns
10. **Tests**: Unit tests for PasswordService, AuthService, lockout logic; e2e for auth flows

---

*Plan complete. Ready for Phase 0 research (`research.md`) and Phase 1 design artifacts (`data-model.md`, `contracts/`, `quickstart.md`).*