import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { FeesService } from './fees.service';
import { CreateFeeDto } from './dto/create-fee.dto';
import { UpdateFeeDto } from './dto/update-fee.dto';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { Permission } from '../auth/permission.enum';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthUser } from '../auth/identity.middleware';

@Controller('fees')
@UseGuards(PermissionsGuard)
export class FeesController {
  constructor(private readonly feesService: FeesService) {}

  // Admin: create a new fee record (status starts as Pending).
  @Post()
  @RequirePermissions(Permission.ADD)
  create(@Body() dto: CreateFeeDto) {
    return this.feesService.createFee(dto);
  }

  // Admin: record a Cash/QR/DD payment. Atomically creates the FeeReceipt
  // and marks the Fee as Paid — see FeesService.recordPayment.
  @Post(':id/pay')
  @RequirePermissions(Permission.ADD)
  recordPayment(@Param('id') id: string, @Body() dto: RecordPaymentDto) {
    return this.feesService.recordPayment(id, dto);
  }

  // Admin or Student: list fee records (students see only their own).
  @Get()
  @RequirePermissions(Permission.READ)
  findAll(@CurrentUser() user: AuthUser) {
    return this.feesService.findAll(user);
  }

  // Student: view completed (Paid) payments.
  @Get('completed')
  @RequirePermissions(Permission.READ)
  findCompleted(@CurrentUser() user: AuthUser) {
    return this.feesService.findCompletedPayments(user);
  }

  // Admin or Student (own record only): fee detail.
  @Get(':id')
  @RequirePermissions(Permission.READ)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.feesService.findOne(id, user);
  }

  // Admin or Student (own record only): printable receipt for a paid fee.
  @Get(':id/receipt')
  @RequirePermissions(Permission.READ)
  getReceipt(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.feesService.getReceipt(id, user);
  }

  // Admin: modify a fee record that has not yet been paid.
  @Patch(':id')
  @RequirePermissions(Permission.MODIFY)
  update(@Param('id') id: string, @Body() dto: UpdateFeeDto) {
    return this.feesService.update(id, dto);
  }

  // Admin: delete a fee record that has not yet been paid.
  @Delete(':id')
  @RequirePermissions(Permission.DELETE)
  remove(@Param('id') id: string) {
    return this.feesService.remove(id);
  }
}
