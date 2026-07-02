import { IsDateString, IsNumber, IsOptional, IsPositive, IsString } from 'class-validator';

export class UpdateFeeDto {
  @IsOptional()
  @IsString()
  studentName?: string;

  @IsOptional()
  @IsNumber()
  @IsPositive()
  amount?: number;

  @IsOptional()
  @IsString()
  feeType?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}
