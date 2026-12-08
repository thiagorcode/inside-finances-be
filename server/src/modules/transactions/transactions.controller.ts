import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpStatus,
  Query,
  ValidationPipe,
} from '@nestjs/common';

import { TransactionsService } from './transactions.service';
import { CreateTransactionsDTO } from './dtos/createTransactions.dto';
import { FindAllWithQueryDto } from './dtos/findAllWithQuery.dto';
import { UpdateTransactionsDTO } from './dtos/updateTransactions.dto';

@Controller('transactions')
export class TransactionsController {
  constructor(private transactionsService: TransactionsService) {}

  @Get('user/:userId')
  // TODO: Verificar a possibilidade se vai criar os valores totais aqui ou em outra rota
  async findAllWithQuery(
    @Param('userId') userId: string,
    @Query(
      new ValidationPipe({
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        forbidNonWhitelisted: true,
      }),
    )
    query: FindAllWithQueryDto,
  ) {
    const transactions = await this.transactionsService.findAllWithQuery({
      userId,
      categoryId: query.categoryId,
      type: query.type,
      date: query.date,
      isPaid: query.isPaid,
    });
    return {
      statusCode: HttpStatus.OK,
      message: 'Transactions fetched successfully',
      transactions,
    };
  }

  @Get('user/:userId/last')
  // TODO: Verificar possibilidade de pegar o ID pelo token
  async findLastTransactionsByUser(@Param('userId') userId: string) {
    const transactions = await this.transactionsService.findLastByUser(userId);

    return {
      statusCode: HttpStatus.OK,
      message: 'Transactions fetched successfully',
      transactions,
    };
  }

  @Get(':id')
  async findTransaction(@Param('id') id: string) {
    const transaction = await this.transactionsService.find(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Transactions fetched successfully',
      transaction,
    };
  }

  @Post()
  async create(@Body() data: CreateTransactionsDTO) {
    const transaction = await this.transactionsService.create(data);

    return {
      statusCode: HttpStatus.CREATED,
      message: 'Transactions created successfully',
      transaction,
    };
  }

  @Patch(':id')
  async updateTransaction(
    @Param('id') id: string,
    @Body() data: UpdateTransactionsDTO,
  ) {
    const transaction = await this.transactionsService.update(id, data);
    return {
      statusCode: HttpStatus.OK,
      message: 'Transactions updated successfully',
      transaction,
    };
  }

  @Delete(':id')
  async deleteTransaction(@Param('id') id: string) {
    const transaction = await this.transactionsService.delete(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Transactions deleted successfully',
      transaction,
    };
  }

  @Get('user/:userId/totalizer')
  // Temporária
  async findTotalizersValue(
    @Param('userId') userId: string,
    @Query(
      new ValidationPipe({
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        forbidNonWhitelisted: true,
      }),
    )
    query: FindAllWithQueryDto,
  ) {
    const transactions = await this.transactionsService.findAllWithQuery({
      userId,
      categoryId: query.categoryId,
      type: query.type,
      date: query.date,
      isPaid: true,
    });
    // TODO: Criar um utils que gerencie tudo isso.
    const totalizers =
      this.transactionsService.findTotalizersValue(transactions);
    return {
      statusCode: HttpStatus.OK,
      message: 'Totalizers fetched successfully',
      totalizers,
    };
  }
}
