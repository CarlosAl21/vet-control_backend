import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { AllowedCurrency } from './allowed-currency';

export class CreateCheckoutSessionDto {
  @ApiProperty({ example: 1, description: 'ID de la factura a pagar' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id_factura: number;

  @AllowedCurrency()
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
