import { scryptSync, timingSafeEqual } from 'crypto';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  isActive: boolean;
  passwordHash: string; // formato `salt:hash` (scrypt, 64 bytes)
}

export function verifyPassword(plain: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(plain, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// shortcut: usuários fake em memória enquanto o banco não está conectado; trocar pelo UsersService/repositório quando conectar.
// Senha de dev dos dois usuários: fake-dev-pass
export const FAKE_USERS: AuthUser[] = [
  {
    id: '7f9c2d4e-1a3b-4c5d-8e6f-000000000001',
    username: 'demo',
    email: 'demo@insidefinances.dev',
    isActive: true,
    passwordHash:
      '9985124d6bd823c361774e2649e7837f:fc8fec3360eaae86c89abc2e086428f5a767fffe724c22870ee35c362d2d5601984937a571e32fff50bde8ba7534a9fcbebda7b7ffbcba4d95bdfb554bcd83d9',
  },
  {
    id: '7f9c2d4e-1a3b-4c5d-8e6f-000000000002',
    username: 'inactive',
    email: 'inactive@insidefinances.dev',
    isActive: false,
    passwordHash:
      '9985124d6bd823c361774e2649e7837f:fc8fec3360eaae86c89abc2e086428f5a767fffe724c22870ee35c362d2d5601984937a571e32fff50bde8ba7534a9fcbebda7b7ffbcba4d95bdfb554bcd83d9',
  },
];
