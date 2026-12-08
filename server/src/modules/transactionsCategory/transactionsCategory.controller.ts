import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpStatus,
} from '@nestjs/common';

import { TransactionsCategoryService } from './transactionsCategory.service';
import { TransactionsCategoryDTO } from './dtos/createTransactionsCategory.dto';

@Controller('category')
export class TransactionsCategoryController {
  constructor(
    private transactionsCategoryService: TransactionsCategoryService,
  ) {}

  @Get()
  async findAllCategory() {
    const category = await this.transactionsCategoryService.findAll();
    return {
      statusCode: HttpStatus.OK,
      message: 'Category fetched successfully',
      category,
    };
  }

  @Post()
  async create(@Body() data: TransactionsCategoryDTO) {
    const category = await this.transactionsCategoryService.create(data);

    return {
      statusCode: HttpStatus.CREATED,
      message: 'Category created successfully',
      category,
    };
  }

  // @Get(':id')
  // async findTransaction(@Param('id') id: string) {
  //   const category = await this.transactionsCategoryService.find(id);
  //   return {
  //     statusCode: HttpStatus.OK,
  //     message: 'Category fetched successfully',
  //     category,
  //   };
  // }

  @Patch(':id')
  async updateTransaction(
    @Param('id') id: string,
    @Body() data: Partial<TransactionsCategoryDTO>,
  ) {
    await this.transactionsCategoryService.update(id, data);
    return {
      statusCode: HttpStatus.OK,
      message: 'Category updated successfully',
    };
  }

  @Delete(':id')
  async deleteTransaction(@Param('id') id: string) {
    await this.transactionsCategoryService.delete(id);
    return {
      statusCode: HttpStatus.OK,
      message: 'Category deleted successfully',
    };
  }
}
