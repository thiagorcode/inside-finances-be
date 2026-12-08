import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FAKE_USERS, verifyPassword } from './fake-users';

export interface JwtUser {
  id: string;
  username: string;
  email: string;
}

@Injectable()
export class AuthService {
  constructor(private jwtService: JwtService) {}

  async validateUser(login: string, password: string): Promise<JwtUser | null> {
    const user = FAKE_USERS.find((u) => u.username === login);

    if (
      !user ||
      !user.isActive ||
      !verifyPassword(password, user.passwordHash)
    ) {
      return null;
    }

    return { id: user.id, username: user.username, email: user.email };
  }

  async login(user: JwtUser) {
    return {
      accessToken: this.jwtService.sign({
        sub: user.id,
        username: user.username,
        email: user.email,
      }),
      user,
    };
  }
}
