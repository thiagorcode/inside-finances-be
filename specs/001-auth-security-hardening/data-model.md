# Data Model: Auth Security Hardening

**Feature**: Auth Security Hardening  
**Date**: 2026-11-05  
**Source**: [spec.md](spec.md), [research.md](research.md)

---

## Entities

### User (Existing — Enhanced)

Represents an application user with authentication credentials and security tracking.

**Table**: `users`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | CHAR(36) / UUID | PK, NOT NULL | Unique identifier (UUID v4) |
| `username` | VARCHAR(100) | UNIQUE, NOT NULL | Login username |
| `email` | VARCHAR(100) | UNIQUE, NOT NULL | User email |
| `passwordHash` | VARCHAR(255) | NOT NULL | Bcrypt hash (cost 12) or legacy SHA-256 |
| `passwordAlgorithm` | VARCHAR(20) | NOT NULL, DEFAULT 'bcrypt' | Hash algorithm: `bcrypt`, `argon2id`, `sha256-legacy` |
| `isActive` | BOOLEAN | NOT NULL, DEFAULT true | Account active status |
| `isPasswordChange` | BOOLEAN | NOT NULL, DEFAULT false | Force password change on next login (legacy) |
| `failedLoginAttempts` | INT | NOT NULL, DEFAULT 0 | Consecutive failed login counter |
| `lockedUntil` | TIMESTAMP | NULLABLE | Account lockout expiry; NULL = not locked |
| `dtCreated` | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Record creation timestamp |
| `dtUpdated` | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | Record update timestamp |

**Indexes**:
- `PRIMARY KEY (id)`
- `UNIQUE KEY uk_users_username (username)`
- `UNIQUE KEY uk_users_email (email)`
- `INDEX idx_users_lockedUntil (lockedUntil)` — for lockout queries

**State Transitions**:

```
[Active, unlocked, 0 failed] 
    │
    ├─ Failed login → [Active, unlocked, 1-4 failed]
    │                     │
    │                     ├─ Failed login → ... → [Active, locked, 5 failed, lockedUntil=+15min]
    │                     │                          │
    │                     │                          ├─ Wait 15min → [Active, unlocked, 0 failed]
    │                     │                          │
    │                     │                          └─ Valid login during lock → REJECTED (423)
    │                     │
    │                     └─ Valid login → [Active, unlocked, 0 failed]
    │
    ├─ Valid login → [Active, unlocked, 0 failed] (counter reset)
    │
    └─ Deactivate → [Inactive, unlocked, 0 failed] (isActive=false)
```

**Validation Rules** (from FR-003, FR-004):
- Password must be ≥12 characters
- Password must contain: uppercase, lowercase, number, special character
- Password must not be in breached password dictionary (top 100k)
- Username: unique, 1-100 chars
- Email: unique, valid format, 1-100 chars

**Password Migration Logic** (FR-006):
```
On login attempt:
  1. Fetch user by username/email
  2. If user.passwordAlgorithm === 'sha256-legacy':
        - Verify using legacy SHA-256: sha256(`${username}_${password}`)
        - If valid:
            - Compute bcrypt hash of password
            - Update user: passwordHash = bcryptHash, passwordAlgorithm = 'bcrypt'
            - Save user
            - Proceed with login
        - Else: return invalid credentials
  3. Else (bcrypt/argon2id):
        - Verify using PasswordService.verify(password, passwordHash)
        - Proceed normally
```

---

### AuthToken (Conceptual — Not Persisted)

Represents a JWT access token issued to an authenticated user. Stateless (not stored in DB).

**Structure** (JWT Payload):

| Claim | Type | Description |
|-------|------|-------------|
| `id` | string | User UUID |
| `username` | string | Username |
| `email` | string | User email |
| `active` | boolean | User active status at issuance |
| `iat` | number | Issued at (Unix timestamp) |
| `exp` | number | Expires at (Unix timestamp, default +24h) |

**Validation Rules**:
- Token must be signed with `JWT_KEY` (HS256)
- `exp` > current time (not expired)
- Signature valid
- User referenced by `id` must exist and be `isActive = true`

**Token Lifecycle**:
```
Login (valid credentials) → Generate JWT (24h expiry) → Return to client
                                    │
Client includes: Authorization: Bearer <token>
                                    │
Protected endpoint → JwtAuthGuard validates → JwtStrategy.validate(payload) → Request.user
                                    │
Token expires (24h) → Next request → 401 Unauthorized
                                    │
Password change → No server invalidation (v1) → Token valid until expiry
                                    │
Logout (client-side) → Token discarded
```

---

## Relationships

```
User 1 ──< 0..*  AuthToken (issued)
   │
   │ (no direct FK; token carries userId in payload)
   ▼
[JWT Validation] ──→ User lookup by id
```

No new relationship tables. JWT is stateless; user lookup on each request via `JwtStrategy.validate()`.

---

## Migration Plan

### Migration: `AddAuthSecurityColumnsToUsers`

**File**: `server/src/migrations/[timestamp]-AddAuthSecurityColumnsToUsers.ts`

**Up**:
```sql
ALTER TABLE users
  ADD COLUMN failedLoginAttempts INT NOT NULL DEFAULT 0,
  ADD COLUMN lockedUntil TIMESTAMP NULL,
  ADD COLUMN passwordAlgorithm VARCHAR(20) NOT NULL DEFAULT 'bcrypt';

-- Backfill existing rows
UPDATE users SET passwordAlgorithm = 'sha256-legacy' WHERE passwordAlgorithm = 'bcrypt';

-- Index for lockout queries
CREATE INDEX idx_users_lockedUntil ON users(lockedUntil);
```

**Down**:
```sql
DROP INDEX idx_users_lockedUntil ON users;
ALTER TABLE users
  DROP COLUMN failedLoginAttempts,
  DROP COLUMN lockedUntil,
  DROP COLUMN passwordAlgorithm;
```

**Notes**:
- Run via `yarn typeorm migration:run -d ormconfig.ts`
- Zero-downtime compatible (additive columns with defaults)
- Existing passwords remain verifiable via `passwordAlgorithm` flag

---

## DTOs (Data Transfer Objects)

### LoginRequest (POST /api/auth/login)

```typescript
class LoginRequest {
  @IsString()
  @IsNotEmpty()
  login: string;  // username or email

  @IsString()
  @IsNotEmpty()
  password: string;
}
```

### RegisterRequest (POST /api/users)

```typescript
class RegisterRequest {
  @IsString()
  @IsNotEmpty()
  @Length(1, 100)
  username: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(12)
  @Matches(/[A-Z]/, { message: 'Password must contain at least one uppercase letter' })
  @Matches(/[a-z]/, { message: 'Password must contain at least one lowercase letter' })
  @Matches(/[0-9]/, { message: 'Password must contain at least one number' })
  @Matches(/[^A-Za-z0-9]/, { message: 'Password must contain at least one special character' })
  @CustomValidator(NotBreachedPassword)  // Custom validator for FR-004
  password: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean = true;
}
```

### AuthResponse (202 Login Success)

```typescript
class AuthResponse {
  accessToken: string;
  user: {
    id: string;
    email: string;
    username: string;
    active: boolean;
  };
}
```

### Error Responses

```typescript
// 401 Unauthorized (invalid credentials, inactive, expired token)
class UnauthorizedError {
  statusCode: 401;
  message: 'Invalid credentials' | 'Unauthorized';
  error: 'Unauthorized';
}

// 400 Bad Request (validation errors)
class ValidationError {
  statusCode: 400;
  message: string[];  // e.g., ['password must contain at least one uppercase letter']
  error: 'Bad Request';
}

// 429 Too Many Requests (rate limited)
class RateLimitError {
  statusCode: 429;
  message: 'Too many requests. Try again later.';
  error: 'Too Many Requests';
}

// 423 Locked (account locked)
class LockedError {
  statusCode: 423;
  message: 'Account temporarily locked. Try again in 15 minutes.';
  error: 'Locked';
}
```

---

## Security Considerations

1. **Password Hash Storage**: Only `passwordHash` (bcrypt) stored — never plaintext. Legacy SHA-256 identified by `passwordAlgorithm`.
2. **Constant-Time Comparison**: `bcrypt.compare()` is constant-time; legacy SHA-256 verify must also use constant-time comparison.
3. **Failed Attempt Counter**: Incremented atomically (TypeORM `increment()` or query) to prevent race conditions.
4. **Lockout Duration**: Fixed 15 minutes (configurable via env var in future).
5. **Rate Limit Keys**: By IP address (extracted from request). Consider `X-Forwarded-For` if behind proxy.
6. **User Enumeration Prevention**: Same error message (401 "Invalid credentials") for non-existent user and wrong password.