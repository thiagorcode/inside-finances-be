---
description: "Task list for Auth Security Hardening feature implementation"
---

# Tasks: Auth Security Hardening

**Input**: Design documents from `/specs/001-auth-security-hardening/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: The examples below include test tasks. Tests are OPTIONAL - only include them if explicitly requested in the feature specification.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Single project (NestJS monolith)**: `server/src/` at repository root
- Paths shown below use `server/src/` prefix

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [ ] T001 Install bcrypt dependency: `yarn add bcrypt @types/bcrypt` (in server/)
- [ ] T002 Install @nestjs/throttler dependency: `yarn add @nestjs/throttler` (in server/)
- [ ] T003 [P] Configure TypeScript path aliases for new auth services in `server/tsconfig.json`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T004 Create database migration for auth security columns in `server/src/migrations/[timestamp]-AddAuthSecurityColumnsToUsers.ts` with:
  - `failedLoginAttempts` INT NOT NULL DEFAULT 0
  - `lockedUntil` TIMESTAMP NULL
  - `passwordAlgorithm` VARCHAR(20) NOT NULL DEFAULT 'bcrypt'
  - Backfill: `UPDATE users SET passwordAlgorithm = 'sha256-legacy'`
  - Index: `CREATE INDEX idx_users_lockedUntil ON users(lockedUntil)`
- [ ] T005 [P] Create PasswordService in `server/src/modules/auth/services/password.service.ts` with:
  - `hash(password: string): Promise<string>` — bcrypt cost 12
  - `verify(password: string, hash: string): Promise<boolean>` — constant-time via bcrypt.compare
  - `verifyLegacy(username: string, password: string, hash: string): boolean` — SHA-256(`${username}_${password}`)
  - `validateStrength(password: string): { valid: boolean; errors: string[] }` — min 12 chars, uppercase, lowercase, number, special char
  - `isBreached(password: string): boolean` — check against embedded top-100k SHA-1 set (load at module init)
- [ ] T006 [P] Update Users entity in `server/src/modules/users/entities/users.entity.ts`:
  - Rename `password` column → `passwordHash` (keep @Column name as 'password' for DB compatibility, or use @Column({name: 'password'}) on passwordHash property)
  - Add `passwordAlgorithm: string` column with default 'bcrypt', enum: ['bcrypt', 'argon2id', 'sha256-legacy']
  - Add `failedLoginAttempts: number` column with default 0
  - Add `lockedUntil: Date | null` column nullable
  - Remove `@BeforeInsert()`/`@BeforeUpdate()` SHA-256 hashing logic (moved to PasswordService)
  - Keep `@AfterLoad()` masking for `passwordHash` property
- [ ] T007 [P] Create LoginDTO in `server/src/modules/auth/dto/login.dto.ts`:
  - `login: string` (@IsString, @IsNotEmpty) — username or email
  - `password: string` (@IsString, @IsNotEmpty)
- [ ] T008 [P] Create RegisterDTO in `server/src/modules/auth/dto/register.dto.ts` (or update CreateUserDTO):
  - `username: string` (@IsString, @IsNotEmpty, @Length(1, 100))
  - `email: string` (@IsEmail, @IsNotEmpty)
  - `password: string` (@IsString, @IsNotEmpty, @MinLength(12), @Matches for uppercase, lowercase, number, special char)
  - `isActive?: boolean` (@IsBoolean, @IsOptional, default true)
  - Custom validator `@IsNotBreached()` for breach check
- [ ] T009 [P] Configure @nestjs/throttler in `server/src/modules/auth/auth.module.ts`:
  - Import `ThrottlerModule.forRoot([{name: 'global', ttl: 900000, limit: 1000}, {name: 'auth', ttl: 60000, limit: 5}, {name: 'register', ttl: 3600000, limit: 3}])`
  - Export ThrottlerModule for use in controllers

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Secure User Login (Priority: P1) 🎯 MVP

**Goal**: Users can securely log in with credentials, receiving JWT token; rate limiting prevents brute force

**Independent Test**: Send valid/invalid credentials to `/api/auth/login` — verify token issuance, 401 rejection, 429 rate limiting

### Implementation for User Story 1

- [ ] T010 [US1] Update AuthService.validateUser in `server/src/modules/auth/auth.service.ts`:
  - Inject PasswordService
  - Find user by username/email via UsersService
  - Check `isActive` — return null if false
  - Check lockout: if `lockedUntil > new Date()` → throw LockedException (423)
  - If `user.passwordAlgorithm === 'sha256-legacy'`:
    - Verify via `PasswordService.verifyLegacy(username, password, user.passwordHash)`
    - If valid: re-hash via `PasswordService.hash(password)`, update user with new hash and `passwordAlgorithm = 'bcrypt'`, reset `failedLoginAttempts = 0`, `lockedUntil = null`
  - Else: verify via `PasswordService.verify(password, user.passwordHash)`
  - On failure: increment `failedLoginAttempts` atomically; if `>= 5` → set `lockedUntil = new Date(Date.now() + 15*60*1000)`
  - On success: reset `failedLoginAttempts = 0`, `lockedUntil = null`
  - Return user payload or null
- [ ] T011 [US1] Update AuthController.login in `server/src/modules/auth/auth.controller.ts`:
  - Use LoginDTO for request body validation
  - Return 202 with accessToken and user payload (already done)
  - Handle LockedException → return 423 with "Account temporarily locked. Try again in 15 minutes."
- [ ] T012 [US1] Create LockedException in `server/src/modules/auth/exceptions/locked.exception.ts`:
  - Extends HttpException with status 423 (Locked)
  - Message: "Account temporarily locked. Try again in 15 minutes."
- [ ] T013 [US1] Apply @Throttle({auth: true}) decorator to AuthController.login in `server/src/modules/auth/auth.controller.ts`
- [ ] T014 [US1] Add unit tests for AuthService.validateUser in `server/src/modules/auth/tests/auth.service.spec.ts`:
  - Valid credentials → returns user
  - Invalid password → returns null, increments failedLoginAttempts
  - Non-existent user → returns null (no enumeration)
  - Inactive user → returns null
  - Locked account → throws LockedException
  - Legacy hash migration → updates to bcrypt on success
  - Successful login → resets failedLoginAttempts

---

## Phase 4: User Story 2 - Strong Password Enforcement (Priority: P1)

**Goal**: Registration enforces strong passwords (12+ chars, complexity, not breached)

**Independent Test**: POST `/api/users` with various passwords — verify acceptance/rejection with specific validation messages

### Implementation for User Story 2

- [ ] T015 [US2] Update UsersService.create in `server/src/modules/users/users.service.ts`:
  - Inject PasswordService
  - Before saving: call `PasswordService.validateStrength(password)` — if invalid, throw BadRequestException with errors array
  - Call `PasswordService.isBreached(password)` — if true, throw BadRequestException with "This password has appeared in data breaches. Choose a different one."
  - Hash password via `PasswordService.hash(password)` before creating user entity
  - Set `passwordAlgorithm = 'bcrypt'`, `failedLoginAttempts = 0`, `lockedUntil = null`
- [ ] T016 [US2] Apply @Throttle({register: true}) decorator to UsersController.create in `server/src/modules/users/users.controller.ts`
- [ ] T017 [US2] Update UsersController.create in `server/src/modules/users/users.controller.ts`:
  - Use RegisterDTO for request body validation (or updated CreateUserDTO)
  - Return 201 with user response (exclude passwordHash)
- [ ] T018 [US2] Add unit tests for UsersService.create in `server/src/modules/users/tests/users.service.spec.ts`:
  - Strong password → user created with bcrypt hash
  - Short password (<12 chars) → 400 with length error
  - Missing uppercase → 400 with uppercase error
  - Missing lowercase → 400 with lowercase error
  - Missing number → 400 with number error
  - Missing special char → 400 with special char error
  - Breached password → 400 with breach error
  - Duplicate username/email → 409

---

## Phase 5: User Story 3 - Secure Password Storage with Modern Hashing (Priority: P1)

**Goal**: All passwords stored as bcrypt (cost 12); legacy SHA-256 migrated on login

**Independent Test**: Inspect DB after registration (bcrypt prefix `$2b$12$`); login with legacy hash → migrates to bcrypt

### Implementation for User Story 3

- [ ] T019 [US3] Verify PasswordService.hash uses bcrypt cost 12 in `server/src/modules/auth/services/password.service.ts` (already in T005)
- [ ] T020 [US3] Verify legacy migration logic in AuthService.validateUser (already in T010)
- [ ] T021 [US3] Add unit tests for PasswordService in `server/src/modules/auth/tests/password.service.spec.ts`:
  - hash() → returns string starting with `$2b$12$`
  - verify() with correct password → true
  - verify() with incorrect password → false
  - verifyLegacy() with correct password → true
  - verifyLegacy() with incorrect password → false
  - validateStrength() with valid password → {valid: true, errors: []}
  - validateStrength() with invalid passwords → {valid: false, errors: [...]}
  - isBreached() with known breached password → true
  - isBreached() with strong unique password → false

---

## Phase 6: User Story 4 - JWT Authentication on Protected Routes (Priority: P1)

**Goal**: All endpoints (except /auth/login, /doc, health) require valid JWT Bearer token

**Independent Test**: Access protected endpoint without token (401), with expired token (401), with valid token (200)

### Implementation for User Story 4

- [ ] T022 [US4] Apply JwtAuthGuard globally in `server/src/main.ts`:
  - Import `JwtAuthGuard` from `@/modules/auth/guards/jwt-auth.guard`
  - Add `app.useGlobalGuards(new JwtAuthGuard(new Reflector()))` after ValidationPipe
  - OR use `APP_GUARD` provider in AppModule (preferred for NestJS)
- [ ] T023 [US4] Configure JwtAuthGuard as global provider in `server/src/app/app.module.ts`:
  - Add to providers: `{ provide: APP_GUARD, useClass: JwtAuthGuard }`
  - Import Reflector from @nestjs/core
- [ ] T024 [US4] Exclude public routes from JWT guard in `server/src/modules/auth/auth.controller.ts`:
  - Add `@Public()` decorator to login endpoint (create Public decorator + SetMetadata)
  - Create `@Public()` decorator in `server/src/modules/auth/decorators/public.decorator.ts`
  - Update JwtAuthGuard to check for `@Public()` metadata and skip validation
- [ ] T025 [US4] Exclude Swagger (/doc) and health endpoints from JWT guard:
  - Add `@Public()` to Swagger controller (if exists) or configure in main.ts
  - Health check typically at `/health` — add `@Public()` or exclude via path
- [ ] T026 [US4] Add unit tests for JwtAuthGuard in `server/src/modules/auth/tests/jwt-auth.guard.spec.ts`:
  - Valid JWT → allows request, attaches user
  - Missing token → 401
  - Expired token → 401
  - Malformed token → 401
  - Invalid signature → 401
  - @Public() route → allows without token

---

## Phase 7: User Story 5 - Auth-Specific Rate Limiting (Priority: P2)

**Goal**: Login limited to 5/min/IP; registration limited to 3/hour/IP

**Independent Test**: Rapid requests to /auth/login (6th → 429) and /users (4th → 429)

### Implementation for User Story 5

- [ ] T027 [US5] Verify @Throttle({auth: true}) on AuthController.login (already in T013)
- [ ] T028 [US5] Verify @Throttle({register: true}) on UsersController.create (already in T016)
- [ ] T029 [US5] Configure ThrottlerModule in AuthModule with named throttlers (already in T009)
- [ ] T030 [US5] Add e2e tests for rate limiting in `server/test/auth-rate-limit.e2e-spec.ts`:
  - 5 rapid logins → all 401 (or 202 for valid)
  - 6th login → 429 Too Many Requests
  - 3 rapid registrations → all 201 (or 400 for invalid)
  - 4th registration → 429 Too Many Requests
  - Wait for TTL → requests accepted again

---

## Phase 8: User Story 6 - Account Lockout After Failed Attempts (Priority: P2)

**Goal**: Accounts locked after 5 failed attempts for 15 minutes; distinct 423 error

**Independent Test**: 5 failed logins for same user → 6th returns 423; valid creds during lock → 423; wait 15 min → works

### Implementation for User Story 6

- [ ] T031 [US6] Verify lockout logic in AuthService.validateUser (already in T010):
  - Check `lockedUntil > now` at start → throw LockedException
  - Increment failedLoginAttempts atomically on failure
  - Set `lockedUntil = now + 15min` when `failedLoginAttempts >= 5`
  - Reset on success
- [ ] T032 [US6] Verify LockedException returns 423 (already in T012)
- [ ] T033 [US6] Add unit tests for lockout in `server/src/modules/auth/tests/auth-lockout.spec.ts`:
  - 5 failures → lockedUntil set, failedLoginAttempts = 5
  - 6th attempt → throws LockedException (423)
  - Valid creds during lock → throws LockedException
  - After 15 min (mock time) → login succeeds, counter reset
  - Successful login after 3 failures → counter reset to 0
- [ ] T034 [US6] Add e2e test for lockout flow in `server/test/auth-lockout.e2e-spec.ts`:
  - 5 failed logins for same user
  - 6th attempt → 423
  - Valid password during lock → 423
  - Wait (or mock) → login succeeds

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T035 [P] Update Swagger/OpenAPI documentation in `server/src/modules/auth/auth.controller.ts` and `server/src/modules/users/users.controller.ts` with @ApiResponse for 423, 429, 400 validation errors
- [ ] T036 [P] Add integration test for full auth flow in `server/test/auth-flow.e2e-spec.ts`:
  - Register → Login → Access protected endpoint → Logout (client-side)
- [ ] T037 Run quickstart.md validation scenarios (when environment available):
  - Scenarios 1-14 from quickstart.md
- [ ] T038 [P] Update README.md with auth security features (password requirements, rate limits, lockout)
- [ ] T039 [P] Run lint and format: `yarn lint && yarn format` (in server/)
- [ ] T040 [P] Run all tests: `yarn test && yarn test:e2e` (in server/)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phases 3-8)**: All depend on Foundational phase completion
  - User stories can then proceed in parallel (if staffed)
  - Or sequentially in priority order (P1 → P2)
- **Polish (Phase 9)**: Depends on all desired user stories being complete

### User Story Dependencies

- **US1 (P1)**: Can start after Foundational - No dependencies on other stories
- **US2 (P1)**: Can start after Foundational - Uses PasswordService from Foundational
- **US3 (P1)**: Can start after Foundational - Uses PasswordService from Foundational
- **US4 (P1)**: Can start after Foundational - Uses JwtAuthGuard (exists)
- **US5 (P2)**: Can start after Foundational - Uses ThrottlerModule from Foundational
- **US6 (P2)**: Can start after Foundational - Uses lockout logic from US1

**Note**: US1, US2, US3, US4 are all P1 and can be implemented in parallel after Foundational. US5 and US6 are P2 and depend on US1/US4 infrastructure.

### Within Each User Story

- Tests (if included) MUST be written and FAIL before implementation
- Services before controllers
- Core implementation before decorators/guards
- Story complete before moving to next priority

### Parallel Opportunities

- All Setup tasks (T001-T003) can run in parallel
- All Foundational tasks (T004-T009) marked [P] can run in parallel
- Once Foundational phase completes, all P1 user stories (US1-US4) can start in parallel
- US5 and US6 can start in parallel after US1/US4 infrastructure exists
- All tests for a user story marked [P] can run in parallel
- All Polish tasks (T035-T040) marked [P] can run in parallel

---

## Parallel Example: User Story 1 (US1)

```bash
# Launch tests for US1 together:
Task: "Add unit tests for AuthService.validateUser in server/src/modules/auth/tests/auth.service.spec.ts"

# Launch implementation tasks for US1 (after tests written):
Task: "Update AuthService.validateUser in server/src/modules/auth/auth.service.ts"
Task: "Create LockedException in server/src/modules/auth/exceptions/locked.exception.ts"
Task: "Apply @Throttle({auth: true}) decorator in server/src/modules/auth/auth.controller.ts"
```

---

## Parallel Example: Foundational Phase

```bash
# Launch all foundational tasks together:
Task: "Create database migration in server/src/migrations/[timestamp]-AddAuthSecurityColumnsToUsers.ts"
Task: "Create PasswordService in server/src/modules/auth/services/password.service.ts"
Task: "Update Users entity in server/src/modules/users/entities/users.entity.ts"
Task: "Create LoginDTO in server/src/modules/auth/dto/login.dto.ts"
Task: "Create RegisterDTO in server/src/modules/auth/dto/register.dto.ts"
Task: "Configure @nestjs/throttler in server/src/modules/auth/auth.module.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test User Story 1 independently (login, rate limit, lockout)
5. Deploy/demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Deploy/Demo (MVP!)
3. Add User Story 2 → Test independently → Deploy/Demo
4. Add User Story 3 → Test independently → Deploy/Demo
5. Add User Story 4 → Test independently → Deploy/Demo
6. Add User Story 5 → Test independently → Deploy/Demo
7. Add User Story 6 → Test independently → Deploy/Demo
8. Each story adds value without breaking previous stories

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: User Story 1 (login, lockout)
   - Developer B: User Story 2 (password enforcement)
   - Developer C: User Story 3 (hashing migration)
   - Developer D: User Story 4 (JWT guard)
3. Then P2 stories:
   - Developer A: User Story 5 (rate limiting)
   - Developer B: User Story 6 (lockout refinement)
4. Stories complete and integrate independently

---

## Task Summary

| Phase | Tasks | User Story |
|-------|-------|------------|
| 1: Setup | T001-T003 (3) | — |
| 2: Foundational | T004-T009 (6) | — |
| 3: US1 | T010-T014 (5) | US1 |
| 4: US2 | T015-T018 (4) | US2 |
| 5: US3 | T019-T021 (3) | US3 |
| 6: US4 | T022-T026 (5) | US4 |
| 7: US5 | T027-T030 (4) | US5 |
| 8: US6 | T031-T034 (4) | US6 |
| 9: Polish | T035-T040 (6) | — |
| **Total** | **40 tasks** | **6 stories** |

**MVP Scope**: Phases 1-3 (14 tasks) — Secure login with rate limiting and lockout
**Full Scope**: All 40 tasks across 9 phases