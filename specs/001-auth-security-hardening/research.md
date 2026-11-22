# Research Findings: Auth Security Hardening

**Feature**: Auth Security Hardening  
**Date**: 2026-11-05  
**Status**: Complete — all unknowns resolved

---

## 1. Password Hashing Algorithm: bcrypt vs Argon2id

**Decision**: **bcrypt (cost factor 12)**

**Rationale**:
- Pure JavaScript implementation available (`bcrypt` npm package) — no native bindings, works in any Node.js environment including Alpine Docker images
- Mature, widely audited, NIST-approved for password hashing
- Cost factor 12 provides ~250-500ms verification on modern CPUs — acceptable for login latency budget (<500ms p95)
- Argon2id (`@node-rs/argon2`) requires Rust toolchain for native compilation; adds complexity to Docker builds and CI
- If regulatory requirement for memory-hard hashing emerges later, migration path exists (store algorithm identifier per hash)

**Alternatives Considered**:
| Algorithm | Pros | Cons | Verdict |
|-----------|------|------|---------|
| bcrypt | Pure JS, mature, simple | CPU-only cost, vulnerable to GPU | **Selected** |
| Argon2id | Memory-hard, GPU-resistant | Native binding, build complexity | Future consideration |
| scrypt | Memory-hard, native in Node | Less common, similar GPU issues | Not preferred |
| PBKDF2 | Built into Node crypto | Requires high iterations for equivalent security | Too slow at high iterations |

**Implementation Note**: Use `bcryptjs` (pure JS) or `bcrypt` (native) — `bcrypt` package auto-falls back to JS if native fails. Cost factor 12 = 2^12 = 4096 rounds.

---

## 2. Breached Password Check: Pwned Passwords API vs Local Dictionary

**Decision**: **Local dictionary (top 100k passwords) for v1; Pwned Passwords API for v2**

**Rationale**:
- Zero external dependencies — works offline, no network latency, no rate limits
- Top 100k passwords from `rockyou.txt` / `haveibeenpwned` cover ~90% of credential stuffing attempts
- Dictionary can be embedded as a compressed bloom filter (~200KB) or simple Set for O(1) lookup
- Pwned Passwords k-anonymity API requires HTTP call per registration (adds ~100-300ms latency) and has rate limits
- Local approach aligns with "no external calls in critical path" principle

**Implementation**:
- Download `pwned-passwords-sha1-ordered-by-count-vX.txt` (or similar) at build time
- Extract top 100k SHA-1 hashes → store as `Set<string>` in memory
- On registration: SHA-1 hash the candidate password, check if in set
- If match: reject with "This password has appeared in data breaches. Choose a different one."

**Alternatives Considered**:
| Approach | Pros | Cons | Verdict |
|----------|------|------|---------|
| Local top-100k Set | Fast, offline, no deps | Stale without updates | **Selected for v1** |
| Pwned Passwords API | Always current | Network call, latency, rate limits | **v2 enhancement** |
| zxcvbn (entropy scoring) | Nuanced strength feedback | Doesn't catch breached passwords | Complementary, not replacement |

---

## 3. Rate Limiting: @nestjs/throttler vs express-rate-limit

**Decision**: **@nestjs/throttler (ThrottlerModule)**

**Rationale**:
- Native NestJS integration with decorators (`@Throttle()`) for per-route configuration
- Supports multiple named throttlers (e.g., `auth`, `global`) with different limits
- Built-in storage adapters: in-memory (default), Redis (`@nestjs/throttler-storage-redis`)
- Works with NestJS guard system — composable with JwtAuthGuard
- Current global rate limit uses `express-rate-limit` in `main.ts`; replacing with ThrottlerModule provides consistency

**Configuration**:
```typescript
// Global throttler (replaces express-rate-limit in main.ts)
ThrottlerModule.forRoot([
  {
    name: 'global',
    ttl: 900000,        // 15 minutes (matches WINDOW_MS)
    limit: 1000,        // matches LIMIT_EACH_REQUEST
  },
  {
    name: 'auth',
    ttl: 60000,         // 1 minute
    limit: 5,           // 5 requests per minute
  },
  {
    name: 'register',
    ttl: 3600000,       // 1 hour
    limit: 3,           // 3 requests per hour
  },
])
```

**Usage**:
```typescript
@Post('login')
@Throttle({ default: false, auth: true })  // Use 'auth' throttler
async login() { ... }

@Post()
@Throttle({ default: false, register: true })  // Use 'register' throttler
async createUser() { ... }
```

**Alternatives Considered**:
| Library | Pros | Cons | Verdict |
|---------|------|------|---------|
| @nestjs/throttler | Decorator-based, multiple throttlers, Redis adapter | Slightly more setup | **Selected** |
| express-rate-limit | Already in use, simple middleware | Global only, hard to customize per-route | Replace for consistency |
| Fastify rate-limit | Fast | Not compatible with Express-based NestJS | N/A |

---

## 4. JWT Token Invalidation on Password Change

**Decision**: **Short expiry (1 day) + forced re-login on password change; no blacklist for v1**

**Rationale**:
- Current `JwtModule` config: `expiresIn: '1d'` — already short
- Implementing token blacklist requires Redis (token → expiry TTL) or database table — adds infrastructure
- Password change is infrequent; forcing re-login is acceptable UX trade-off
- If refresh tokens added later, blacklist becomes necessary

**Implementation**:
- On password change: return 200 with message "Password changed. Please log in again."
- Client clears stored token; user logs in fresh
- No server-side token invalidation needed

**Alternatives Considered**:
| Approach | Pros | Cons | Verdict |
|----------|------|------|---------|
| Short expiry only | Simple, no infra | Token valid until expiry (max 1 day) | **Selected for v1** |
| Redis blacklist | Immediate invalidation | Requires Redis, adds complexity | v2 with refresh tokens |
| Database blacklist | Persistent, no Redis | DB write on every auth check | Overhead not justified |

---

## 5. Account Lockout Storage: In-Memory vs Database

**Decision**: **Database columns (`failedLoginAttempts`, `lockedUntil`) on `users` table**

**Rationale**:
- Spec FR-010 requires 15-minute lockout duration — must survive server restarts
- In-memory map loses state on restart → attacker could bypass by waiting for deploy/restart
- Database columns are persistent, work across multiple instances (if scaled horizontally)
- Only 2 columns added; minimal schema change
- Lockout check: `WHERE lockedUntil > NOW()` — efficient with index

**Schema Changes**:
```sql
ALTER TABLE users 
  ADD COLUMN failedLoginAttempts INT NOT NULL DEFAULT 0,
  ADD COLUMN lockedUntil TIMESTAMP NULL,
  ADD COLUMN passwordAlgorithm VARCHAR(20) NOT NULL DEFAULT 'bcrypt';
-- Optional: rename password → passwordHash (or keep name, change interpretation)
CREATE INDEX idx_users_lockedUntil ON users(lockedUntil);
```

**Logic**:
- On failed login: `failedLoginAttempts += 1`; if `>= 5` → `lockedUntil = NOW() + INTERVAL 15 MINUTE`
- On successful login: `failedLoginAttempts = 0`, `lockedUntil = NULL`
- On login attempt: if `lockedUntil > NOW()` → throw 423 Locked error

**Alternatives Considered**:
| Storage | Pros | Cons | Verdict |
|---------|------|------|---------|
| Database columns | Persistent, distributed, survives restart | Schema migration needed | **Selected** |
| In-memory Map | Simple, fast | Lost on restart, single-instance | Rejected (spec requires persistence) |
| Redis | Fast, distributed, TTL support | Extra infrastructure | Overkill for v1 |

---

## Summary of Decisions

| Unknown | Decision | Key Reason |
|---------|----------|------------|
| Hash algorithm | bcrypt (cost 12) | Pure JS, mature, no native deps |
| Breached check | Local top-100k Set | Offline, fast, no external deps |
| Rate limiting | @nestjs/throttler | Per-route decorators, multiple throttlers |
| Token invalidation | Short expiry only | No Redis needed for v1 |
| Lockout storage | DB columns | Persistent, survives restart |

All NEEDS CLARIFICATION items from Technical Context resolved. Ready for Phase 1 design artifacts.