import { IsEnum, IsOptional, IsString } from 'class-validator';

export enum PaymentModeDto {
  CASH = 'Cash',
  QR = 'QR',
  DD = 'DD',
}

export class RecordPaymentDto {
  @IsEnum(PaymentModeDto, {
    message: 'mode must be one of: Cash, QR, DD',
  })
  mode: PaymentModeDto;

  @IsOptional()
  @IsString()
  remarks?: string;
}
