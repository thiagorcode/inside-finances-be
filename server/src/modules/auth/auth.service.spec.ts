import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { verifyPassword } from './fake-users';

const DEV_PASS = 'fake-dev-pass';

describe('AuthService', () => {
  const jwtService = new JwtService({ secret: 'unit-test' });
  const service = new AuthService(jwtService);

  it('valida usuário ativo com senha correta sem expor a senha', async () => {
    const user = await service.validateUser('demo', DEV_PASS);
    expect(user).toEqual({
      id: expect.any(String),
      username: 'demo',
      email: 'demo@insidefinances.dev',
    });
  });

  it.each([
    ['senha errada', 'demo', 'wrong'],
    ['usuário inativo', 'inactive', DEV_PASS],
    ['usuário inexistente', 'ghost', DEV_PASS],
  ])('retorna null para %s', async (_case, login, password) => {
    expect(await service.validateUser(login, password)).toBeNull();
  });

  it('login assina token com sub = id do usuário', async () => {
    const user = await service.validateUser('demo', DEV_PASS);
    const { accessToken } = await service.login(user);
    expect(jwtService.verify(accessToken)).toMatchObject({
      sub: user.id,
      username: 'demo',
    });
  });

  it('verifyPassword rejeita hash malformado', () => {
    expect(verifyPassword(DEV_PASS, 'sem-separador')).toBe(false);
  });
});
