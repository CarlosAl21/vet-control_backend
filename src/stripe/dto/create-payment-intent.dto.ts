import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';
import { AllowedCurrency } from './allowed-currency';

export class CreatePaymentIntentDto {
  @ApiProperty({ example: 1, description: 'ID de la factura a pagar' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id_factura: number;

  @AllowedCurrency()
  currency: string;
}
