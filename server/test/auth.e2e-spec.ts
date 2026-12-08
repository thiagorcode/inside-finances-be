import { Controller, Get, INestApplication, Request } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'crypto';
import * as request from 'supertest';
import { AuthModule } from '../src/modules/auth/auth.module';
import { SharedModule } from '../src/shared/shared.module';

@Controller('protected')
class ProtectedController {
  @Get()
  me(@Request() req) {
    return req.user;
  }
}

// Sobe só o AuthModule (sem TypeORM/banco) para validar login + guard global
describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ JWT_KEY: randomBytes(32).toString('hex') })],
        }),
        SharedModule,
        AuthModule,
      ],
      controllers: [ProtectedController],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  it('bloqueia rota protegida sem token', () =>
    request(app.getHttpServer()).get('/protected').expect(401));

  it('rejeita credenciais inválidas', () =>
    request(app.getHttpServer())
      .post('/auth/login')
      .send({ login: 'demo', password: 'wrong' })
      .expect(401));

  it('login retorna token que libera a rota protegida', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ login: 'demo', password: 'fake-dev-pass' })
      .expect(200);

    expect(login.body.user).not.toHaveProperty('passwordHash');

    const me = await request(app.getHttpServer())
      .get('/protected')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);

    expect(me.body).toEqual(login.body.user);
  });
});
