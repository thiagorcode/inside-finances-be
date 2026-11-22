# Quickstart Validation Guide: Auth Security Hardening

**Feature**: Auth Security Hardening  
**Date**: 2026-11-05  
**Spec**: [spec.md](spec.md) | **Contracts**: [contracts/auth-api.yaml](contracts/auth-api.yaml) | **Data Model**: [data-model.md](data-model.md)

---

## Prerequisites

### Environment Setup (when Node.js/Docker available)

```bash
# 1. Start MySQL database
docker-compose up -d

# 2. Configure environment
cd server
cp .env.docker.example .env.docker
# Edit .env.docker with:
# - DB_HOST=localhost (or docker service name)
# - DB_PORT=3306
# - DB_USERNAME, DB_PASSWORD, DB_DATABASE
# - PORT=3333
# - ENVIRONMENT=local
# - ENABLE_ORM_LOGS=true
# - JWT_KEY=<strong-random-string-32-chars-min>

# 3. Install dependencies (when npm available)
yarn install

# 4. Run migrations
yarn typeorm migration:run -d ormconfig.ts

# 5. Build and start
yarn build
yarn start:dev
```

**API Base URL**: `http://localhost:3333/api`  
**Swagger Docs**: `http://localhost:3333/doc`

---

## Validation Scenarios

Each scenario includes: **Setup**, **Request**, **Expected Response**, **Verification**.

### Scenario 1: Login with Valid Credentials

**Setup**: Create a user via registration (Scenario 7) or ensure test user exists in DB.

**Request**:
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"login": "testuser", "password": "SecureP@ss123!"}'
```

**Expected**: `202 Accepted`
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "test@example.com",
    "username": "testuser",
    "active": true
  }
}
```

**Verification**:
- Response status 202
- `accessToken` present and valid JWT (decode at jwt.io — check `exp` ~24h)
- User payload matches DB record

---

### Scenario 2: Login with Invalid Password

**Setup**: User exists with known password.

**Request**:
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"login": "testuser", "password": "WrongPassword123!"}'
```

**Expected**: `401 Unauthorized`
```json
{
  "statusCode": 401,
  "message": "Invalid credentials",
  "error": "Unauthorized"
}
```

**Verification**:
- Status 401
- Generic message (no user enumeration)
- No token returned

---

### Scenario 3: Login with Non-Existent User

**Setup**: No user with username "nonexistent".

**Request**:
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"login": "nonexistent", "password": "AnyPassword123!"}'
```

**Expected**: `401 Unauthorized` (same as Scenario 2)

**Verification**:
- Identical response to Scenario 2 (prevents user enumeration)

---

### Scenario 4: Login with Inactive User

**Setup**: User exists but `isActive = false`.

**Request**:
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"login": "inactiveuser", "password": "SecureP@ss123!"}'
```

**Expected**: `401 Unauthorized` (same as Scenario 2)

**Verification**:
- Inactive users cannot log in
- Same generic error message

---

### Scenario 5: Login Rate Limiting (5 requests/minute/IP)

**Setup**: No recent login attempts from this IP.

**Request**: Run 6 rapid login attempts (can use same or different credentials):
```bash
for i in {1..6}; do
  curl -s -w "\n%{http_code}" -X POST http://localhost:3333/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"login": "testuser", "password": "WrongPass'"$i"'"}' | tail -1
done
```

**Expected**: First 5 → `401`, 6th → `429 Too Many Requests`
```json
{
  "statusCode": 429,
  "message": "Too many requests. Try again later.",
  "error": "Too Many Requests"
}
```

**Verification**:
- 6th request returns 429
- Response includes `Retry-After` header (seconds until reset)
- After waiting ~60 seconds, requests accepted again

---

### Scenario 6: Account Lockout (5 Failed Attempts → 15 Min Lock)

**Setup**: User "locktest" exists, no recent failures.

**Request**: 6 failed login attempts for same user:
```bash
for i in {1..6}; do
  curl -s -w "\n%{http_code}" -X POST http://localhost:3333/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"login": "locktest", "password": "WrongPass'"$i"'"}' | tail -1
done
```

**Expected**: 
- Attempts 1-5: `401 Unauthorized`
- Attempt 6: `423 Locked`
```json
{
  "statusCode": 423,
  "message": "Account temporarily locked. Try again in 15 minutes.",
  "error": "Locked"
}
```

**Verification**:
- 6th attempt returns 423 (distinct from 401/429)
- Subsequent attempts with **correct** password also return 423
- Check DB: `failedLoginAttempts = 5`, `lockedUntil = NOW() + 15min`

**Unlock Test**: Wait 15 minutes (or manually update `lockedUntil` to past), then:
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"login": "locktest", "password": "CorrectSecureP@ss123!"}'
```
**Expected**: `202 Accepted` (lock expired, counter reset)

---

### Scenario 7: Registration with Strong Password

**Request**:
```bash
curl -X POST http://localhost:3333/api/users \
  -H "Content-Type: application/json" \
  -d '{
    "username": "newuser",
    "email": "newuser@example.com",
    "password": "VeryStrongP@ss123!",
    "isActive": true
  }'
```

**Expected**: `201 Created`
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440001",
  "username": "newuser",
  "email": "newuser@example.com",
  "isActive": true,
  "isPasswordChange": false,
  "dtCreated": "2026-11-05T10:30:00.000Z",
  "dtUpdated": "2026-11-05T10:30:00.000Z"
}
```

**Verification**:
- Status 201
- User in DB with `passwordAlgorithm = 'bcrypt'`
- Password hash starts with `$2b$12$` (bcrypt cost 12)
- `failedLoginAttempts = 0`, `lockedUntil = NULL`

---

### Scenario 8: Registration with Weak Password (Too Short)

**Request**:
```bash
curl -X POST http://localhost:3333/api/users \
  -H "Content-Type: application/json" \
  -d '{
    "username": "weakuser",
    "email": "weak@example.com",
    "password": "Short1!",
    "isActive": true
  }'
```

**Expected**: `400 Bad Request`
```json
{
  "statusCode": 400,
  "message": [
    "password must be longer than or equal to 12 characters"
  ],
  "error": "Bad Request"
}
```

**Verification**:
- Validation error mentions length requirement
- No user created in DB

---

### Scenario 9: Registration with Missing Complexity

**Request** (missing uppercase):
```bash
curl -X POST http://localhost:3333/api/users \
  -H "Content-Type: application/json" \
  -d '{
    "username": "weakuser2",
    "email": "weak2@example.com",
    "password": "verystrongpass123!",
    "isActive": true
  }'
```

**Expected**: `400 Bad Request`
```json
{
  "statusCode": 400,
  "message": [
    "password must contain at least one uppercase letter"
  ],
  "error": "Bad Request"
}
```

**Verification**:
- Specific validation message for each missing requirement
- Test all 4: uppercase, lowercase, number, special char

---

### Scenario 10: Registration with Breached Password

**Request** (using "Password123!" — common in breach lists):
```bash
curl -X POST http://localhost:3333/api/users \
  -H "Content-Type: application/json" \
  -d '{
    "username": "breacheduser",
    "email": "breached@example.com",
    "password": "Password123!",
    "isActive": true
  }'
```

**Expected**: `400 Bad Request`
```json
{
  "statusCode": 400,
  "message": [
    "This password has appeared in data breaches. Choose a different one."
  ],
  "error": "Bad Request"
}
```

**Verification**:
- Breach check rejects known compromised passwords
- Error message guides user to choose different password

---

### Scenario 11: Protected Endpoint Without JWT

**Request**:
```bash
curl -X GET http://localhost:3333/api/users
```

**Expected**: `401 Unauthorized`
```json
{
  "statusCode": 401,
  "message": "Unauthorized",
  "error": "Unauthorized"
}
```

**Verification**:
- All endpoints except `/auth/login`, `/doc`, `/health` require JWT
- No `Authorization` header → 401

---

### Scenario 12: Protected Endpoint with Expired JWT

**Setup**: Obtain token, wait for expiry (or manually create expired token).

**Request**:
```bash
curl -X GET http://localhost:3333/api/users \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjU1MGU4NDAwLWUyOWItNDFkNC1hNzE2LTQ0NjY1NTQ0MDAwMCIsImVtYWlsIjoidGVzdEBleGFtcGxlLmNvbSIsInVzZXJuYW1lIjoidGVzdHVzZXIiLCJhY3RpdmUiOnRydWUsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoxNzAwMDAwMDAwfQ.expired_signature"
```

**Expected**: `401 Unauthorized`
```json
{
  "statusCode": 401,
  "message": "Unauthorized",
  "error": "Unauthorized"
}
```

**Verification**:
- Expired token rejected
- `exp` claim validated by JwtStrategy

---

### Scenario 13: Protected Endpoint with Valid JWT

**Setup**: Login first (Scenario 1), copy `accessToken`.

**Request**:
```bash
curl -X GET http://localhost:3333/api/users \
  -H "Authorization: Bearer <valid_access_token>"
```

**Expected**: `200 OK`
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "username": "testuser",
    "email": "test@example.com",
    "isActive": true,
    ...
  }
]
```

**Verification**:
- Valid token accepted
- User data returned
- `request.user` populated in controller

---

### Scenario 14: Legacy User Login (SHA-256 Hash Migration)

**Setup**: Direct DB insert with legacy SHA-256 hash:
```sql
INSERT INTO users (id, username, email, password, passwordAlgorithm, isActive, failedLoginAttempts, lockedUntil)
VALUES (
  'legacy-user-uuid',
  'legacyuser',
  'legacy@example.com',
  SHA2(CONCAT('legacyuser', '_', 'LegacyPass123!'), 256),
  'sha256-legacy',
  true, 0, NULL
);
```

**Request**:
```bash
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"login": "legacyuser", "password": "LegacyPass123!"}'
```

**Expected**: `202 Accepted` (login succeeds + hash migrated)

**Verification**:
- Login successful despite legacy hash
- Check DB: `passwordAlgorithm = 'bcrypt'`, `password` now starts with `$2b$12$`
- Subsequent logins use bcrypt verification

---

## Automated Test Commands

When test environment available:

```bash
cd server

# Unit tests
yarn test auth.service
yarn test users.service
yarn test password.service

# E2E tests
yarn test:e2e auth
yarn test:e2e users

# All tests
yarn test
yarn test:e2e
```

---

## Success Criteria Checklist

| # | Criterion | Verified |
|---|-----------|----------|
| SC-001 | Login + protected access < 3s | [ ] |
| SC-002 | 1000 brute force attempts/min → >99% blocked | [ ] |
| SC-003 | 5 failures → lockout 15 min | [ ] |
| SC-004 | 100% weak passwords rejected (top 10k list) | [ ] |
| SC-005 | 100% new registrations use bcrypt; 100% legacy migrate on login | [ ] |
| SC-006 | Zero protected endpoints accessible without JWT | [ ] |
| SC-007 | JWT expiry enforced (24h) | [ ] |

---

## Troubleshooting

| Issue | Cause | Fix |
|-------|-------|-----|
| `JWT_KEY` missing at startup | Env var not set | Add to `.env.docker` |
| Migration fails | DB not running / wrong creds | Check `docker-compose ps`, verify `.env.docker` |
| Rate limit not working | ThrottlerModule not configured | Verify `AuthModule` imports `ThrottlerModule` |
| Lockout not persisting | Columns missing | Run migration `AddAuthSecurityColumnsToUsers` |
| Bcrypt verify slow | Cost factor too high | Confirm cost=12 (not 15+) |
| Breach check passes weak passwords | Dictionary not loaded | Verify `PasswordService` initializes breach set |

---

## Next Steps

After validation passes:
1. Run `/speckit-tasks` to generate implementation task list
2. Implement tasks in order (PasswordService → Entity migration → AuthService → Guards → Controllers → Tests)
3. Create PR targeting `develop` branch
4. CI/CD runs build, lint, tests on push to `develop`