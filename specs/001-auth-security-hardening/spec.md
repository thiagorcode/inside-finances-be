# Feature Specification: Auth Security Hardening

**Feature Branch**: `001-auth-security-hardening`

**Created**: 2026-11-05

**Status**: Draft

**Input**: User description: "Reativar os auth das aplicação, corrigir e melhorar o módulo de auth, trazendo mais segurança para sistema, evitando chamadas excessivas de bots por exemplo, validação para senhas mais fortes. Melhor configuração para encrypt e decrypt da senhas"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Secure User Login (Priority: P1)

Users can securely log in to the application with their credentials, receiving a JWT access token for subsequent authenticated requests.

**Why this priority**: Login is the primary entry point; securing it protects all downstream functionality.

**Independent Test**: Can be fully tested by sending valid/invalid credentials to `/api/auth/login` and verifying token issuance, rejection, and rate limiting behavior.

**Acceptance Scenarios**:

1. **Given** a registered active user with valid credentials, **When** they POST to `/api/auth/login`, **Then** they receive a 202 response with an access token and user payload.
2. **Given** a registered user with incorrect password, **When** they POST to `/api/auth/login`, **Then** they receive a 401 Unauthorized response.
3. **Given** a non-existent username, **When** they POST to `/api/auth/login`, **Then** they receive a 401 Unauthorized response (same as incorrect password to prevent user enumeration).
4. **Given** an inactive user, **When** they POST to `/api/auth/login`, **Then** they receive a 401 Unauthorized response.
5. **Given** repeated failed login attempts from the same IP, **When** the threshold is exceeded, **Then** subsequent requests receive a 429 Too Many Requests response for a cooldown period.

---

### User Story 2 - Strong Password Enforcement (Priority: P1)

New users must create passwords meeting minimum strength requirements during registration.

**Why this priority**: Weak passwords are the most common attack vector; enforcing strength at creation prevents credential stuffing and brute force.

**Independent Test**: Can be fully tested by attempting user registration with various password strengths via `/api/users` (or registration endpoint) and verifying acceptance/rejection.

**Acceptance Scenarios**:

1. **Given** a registration request with password meeting all criteria (min 12 chars, uppercase, lowercase, number, special char), **When** the request is processed, **Then** the user is created successfully.
2. **Given** a registration request with password shorter than 12 characters, **When** the request is processed, **Then** it is rejected with a 400 validation error describing the requirement.
3. **Given** a registration request with password missing uppercase/lowercase/number/special character, **When** the request is processed, **Then** it is rejected with a 400 validation error.
4. **Given** a registration request with a commonly used/breached password, **When** the request is processed, **Then** it is rejected with a 400 validation error.

---

### User Story 3 - Secure Password Storage with Modern Hashing (Priority: P1)

User passwords are stored using a modern, adaptive hashing algorithm (bcrypt or Argon2id) instead of SHA-256.

**Why this priority**: SHA-256 is fast and unsuitable for password storage; adaptive hashing significantly increases cracking cost.

**Independent Test**: Can be verified by inspecting the database `users.password` column after registration — values should be bcrypt/Argon2 hashes (identifiable by prefix `$2b$`, `$argon2id$`), not 64-char hex SHA-256.

**Acceptance Scenarios**:

1. **Given** a new user registration, **When** the user is persisted, **Then** the stored password hash uses bcrypt (cost factor ≥12) or Argon2id (memory ≥64MB, iterations ≥3, parallelism ≥4).
2. **Given** an existing user with legacy SHA-256 hash, **When** they successfully log in, **Then** their password is transparently re-hashed to the new algorithm.
3. **Given** a login attempt with correct password, **When** verified against bcrypt/Argon2 hash, **Then** authentication succeeds.
4. **Given** a login attempt with incorrect password, **When** verified against bcrypt/Argon2 hash, **Then** authentication fails.

---

### User Story 4 - JWT Authentication on Protected Routes (Priority: P1)

All application endpoints (except `/api/auth/login` and health checks) require a valid JWT Bearer token.

**Why this priority**: The JWT guard exists but is not applied; without it, all data endpoints are publicly accessible.

**Independent Test**: Can be fully tested by accessing any protected endpoint (e.g., `/api/transactions`) without a token (expect 401), with an expired token (expect 401), and with a valid token (expect 200).

**Acceptance Scenarios**:

1. **Given** a request to a protected endpoint without Authorization header, **When** the request is processed, **Then** it receives a 401 Unauthorized response.
2. **Given** a request with an expired JWT, **When** the request is processed, **Then** it receives a 401 Unauthorized response.
3. **Given** a request with a valid JWT, **When** the request is processed, **Then** it succeeds with the authenticated user context available.
4. **Given** a request with a malformed/invalid JWT signature, **When** the request is processed, **Then** it receives a 401 Unauthorized response.

---

### User Story 5 - Auth-Specific Rate Limiting (Priority: P2)

Login and registration endpoints have stricter rate limits than the global default to prevent credential stuffing and bot abuse.

**Why this priority**: Global rate limit (1000 req/15min) is too permissive for auth endpoints; targeted limits deter automated attacks.

**Independent Test**: Can be tested by sending rapid requests to `/api/auth/login` and `/api/users` (registration) and verifying 429 responses after the stricter threshold.

**Acceptance Scenarios**:

1. **Given** more than 5 login attempts per minute from the same IP, **When** the 6th attempt is made, **Then** it receives a 429 Too Many Requests response.
2. **Given** more than 3 registration attempts per hour from the same IP, **When** the 4th attempt is made, **Then** it receives a 429 Too Many Requests response.
3. **Given** a 429 response, **When** the client waits for the cooldown period, **Then** subsequent requests are accepted again.

---

### User Story 6 - Account Lockout After Failed Attempts (Priority: P2)

User accounts are temporarily locked after consecutive failed login attempts to prevent targeted brute force.

**Why this priority**: Rate limiting by IP can be bypassed with distributed IPs; account lockout protects specific targeted accounts.

**Independent Test**: Can be tested by repeatedly failing login for a specific user and verifying lockout, then verifying unlock after cooldown or admin action.

**Acceptance Scenarios**:

1. **Given** 5 consecutive failed login attempts for a specific username, **When** the 6th attempt is made, **Then** the account is locked and returns a distinct "account locked" error (not generic 401).
2. **Given** a locked account, **When** valid credentials are provided, **Then** login is still rejected with "account locked" error.
3. **Given** a locked account, **When** the lockout duration (e.g., 15 minutes) expires, **Then** the account automatically unlocks and accepts valid credentials.
4. **Given** a successful login, **When** the user had previous failed attempts, **Then** the failed attempt counter resets to zero.

---

### Edge Cases

- What happens when a user's password hash algorithm is upgraded? (Handled in User Story 3, Scenario 2)
- How does system handle clock skew for JWT expiration? (JWT library default tolerance applies)
- What happens when rate limit storage (in-memory) restarts? (Acceptable: limits reset on restart; can be upgraded to Redis later)
- How are password reset flows secured? (Out of scope for this feature; current commented code shows placeholder)
- What if a user is locked out and needs immediate access? (Admin unlock via API or automatic expiry; no manual DB edit required)

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST authenticate users via email/username and password, returning a JWT access token on success.
- **FR-002**: System MUST reject authentication requests with invalid credentials using a generic error message (no user enumeration).
- **FR-003**: System MUST enforce password complexity: minimum 12 characters, at least one uppercase, one lowercase, one number, one special character.
- **FR-004**: System MUST reject commonly used or breached passwords (integration with haveibeenpwned Pwned Passwords API or local dictionary).
- **FR-005**: System MUST store passwords using bcrypt (cost ≥12) or Argon2id (memory ≥64MB, iterations ≥3, parallelism ≥4).
- **FR-006**: System MUST transparently migrate legacy SHA-256 hashes to the new algorithm on successful login.
- **FR-007**: System MUST require a valid JWT Bearer token on all endpoints except `/api/auth/login`, `/api/doc`, and health checks.
- **FR-008**: System MUST return 401 Unauthorized for missing, expired, malformed, or invalid JWT tokens.
- **FR-009**: System MUST apply stricter rate limits on auth endpoints: ≤5 login attempts/minute/IP, ≤3 registrations/hour/IP.
- **FR-010**: System MUST lock user accounts after 5 consecutive failed login attempts for a configurable duration (default 15 minutes).
- **FR-011**: System MUST reset failed login counter on successful authentication.
- **FR-012**: System MUST provide distinct error responses for "invalid credentials" vs "account locked" to guide legitimate users.
- **FR-013**: System MUST invalidate JWT tokens on password change (optional: implement token blacklist or short expiry with refresh tokens).
- **FR-014**: System MUST use constant-time comparison for password verification to prevent timing attacks.

### Key Entities *(include if feature involves data)*

- **User**: Represents an application user with credentials. Key attributes: `id` (UUID), `username` (unique), `email` (unique), `passwordHash` (bcrypt/Argon2), `isActive` (boolean), `failedLoginAttempts` (integer), `lockedUntil` (nullable timestamp), `dtCreated`, `dtUpdated`.
- **AuthToken**: Represents a JWT access token issued to a user. Key attributes: `userId`, `issuedAt`, `expiresAt`, `payload` (email, username, id, active). Not persisted (stateless JWT), but validation logic is part of the auth system.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Legitimate users can complete login and access protected resources in under 3 seconds under normal load.
- **SC-002**: Brute force attack simulation (1000 attempts/minute from single IP) results in >99% requests blocked by rate limiting within 1 minute.
- **SC-003**: Targeted account brute force (100 attempts on single account) results in account lockout after 5 failures, preventing further attempts for 15 minutes.
- **SC-004**: Password strength validation rejects 100% of passwords from common weak password lists (e.g., top 10,000 from rockyou.txt).
- **SC-005**: Password hashing upgrade: 100% of new registrations use bcrypt/Argon2; 100% of existing users migrate on next successful login.
- **SC-006**: Zero protected endpoints accessible without valid JWT (verified by automated scan of all routes).
- **SC-007**: JWT token expiration enforced: tokens older than 24 hours (default) are rejected with 401.

## Assumptions

- The application uses NestJS 11 with Passport.js for authentication strategies (already in place).
- JWT secret (`JWT_KEY`) is already required as a fail-fast env var via `ApiConfigService`.
- Global rate limiting (1000 req/15min) exists but is insufficient for auth endpoints; per-route limits will be added.
- User registration currently exists via `/api/users` POST (UsersController); this will be enhanced with password validation.
- The database is MySQL with TypeORM; migrations will be needed for new columns (`failedLoginAttempts`, `lockedUntil`).
- In-memory rate limiting and lockout tracking is acceptable for initial implementation; Redis-backed storage can be added later.
- No refresh token mechanism exists currently; access token expiry remains 1 day (configurable via `JwtModule`).
- Password reset / forgot password flows are out of scope (commented placeholder code exists in UsersService).
- Two-factor authentication (2FA) is out of scope for this feature but should be considered in future roadmap.
- The `JwtAuthGuard` already exists but is not applied globally or to controllers; this feature will apply it.