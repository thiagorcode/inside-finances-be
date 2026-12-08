import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpStatus,
  Res,
} from '@nestjs/common';

import { UsersService } from './users.service';
import { CreateUserDTO } from './dtos/createUser.dto';
import { Public } from '../auth/jwt/jwt-auth.guard';

@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get()
  async findAllUsers(@Res() response) {
    const users = await this.usersService.findAll();

    return response.status(200).send({
      statusCode: HttpStatus.OK,
      message: 'Users fetched successfully',
      users,
    });
  }

  @Public()
  @Post()
  async create(@Body() data: CreateUserDTO) {
    const user = await this.usersService.create(data);

    return {
      statusCode: HttpStatus.CREATED,
      message: 'User created successfully',
      user,
    };
  }

  @Get(':id')
  async findUser(@Param('id') id: string) {
    const data = await this.usersService.find(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'User fetched successfully',
      data,
    };
  }

  @Patch(':id')
  async updateUser(
    @Param('id') id: string,
    @Body() data: Partial<CreateUserDTO>,
  ) {
    await this.usersService.update(id, data);
    return {
      statusCode: HttpStatus.OK,
      message: 'User updated successfully',
    };
  }

  @Delete(':userId')
  async deleteUser(@Param('userId') userId: string) {
    await this.usersService.inactiveUser(userId);
    return {
      statusCode: HttpStatus.OK,
      message: 'User deleted successfully',
    };
  }

  // @Post('forgot-password')
  // async forgotPassword(@Body() { email }: Partial<UsersDTO>) {
  //   const user = await this.usersService.findByEmail(email);

  //   if (!user) {
  //     return {
  //       status: HttpStatus.OK,
  //       message: 'Failed to reset the password, email does not exist!',
  //     };
  //   }

  //   await this.usersService.forgotPassword(user);

  //   return {
  //     status: HttpStatus.OK,
  //     message: 'Password reset email was sent successfully.',
  //   };
  // }

  // @Post('reset-password')
  // async resetPassword(@Body() { email, password }: Partial<UsersDTO>) {
  //   const user = await this.usersService.findByEmail(email);

  //   if (!user) {
  //     return {
  //       status: HttpStatus.INTERNAL_SERVER_ERROR,
  //       message: 'Failed to reset the password, email does not exist!',
  //     };
  //   }

  //   await this.usersService.resetPassword(user, password);

  //   return {
  //     statusCode: HttpStatus.OK,
  //     message: 'User created successfully',
  //   };
  // }
}
