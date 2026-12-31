import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateCheckoutSessionDto {
  @ApiProperty({ example: 1, description: 'ID de la factura a pagar' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id_factura: number;

  @ApiProperty({ example: 'mxn', description: 'Moneda del pago' })
  @IsString()
  @IsNotEmpty()
  currency: string;

  @ApiPropertyOptional({ example: 'https://front.example.com/success' })
  @IsOptional()
  @IsString()
  successUrl?: string;

  @ApiPropertyOptional({ example: 'https://front.example.com/cancel' })
  @IsOptional()
  @IsString()
  cancelUrl?: string;
}
