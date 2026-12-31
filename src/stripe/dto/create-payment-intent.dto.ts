import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

export class CreatePaymentIntentDto {
  @ApiProperty({ example: 1, description: 'ID de la factura a pagar' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id_factura: number;

  @ApiProperty({ example: 'mxn', description: 'Moneda del pago' })
  @IsString()
  @IsNotEmpty()
  currency: string;
}
