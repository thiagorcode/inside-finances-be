import {
  Body,
  Controller,
  HttpCode,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LocalAuthGuard } from './local-strategy/local-auth.guard';
import { Public } from './jwt/jwt-auth.guard';
import { LoginDTO } from './dtos/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @UseGuards(LocalAuthGuard)
  @HttpCode(200)
  @Post('login')
  // @Body só para o Swagger; a validação de credenciais é feita pelo LocalAuthGuard
  async login(@Request() req, @Body() _body: LoginDTO) {
    return this.authService.login(req.user);
  }
}
