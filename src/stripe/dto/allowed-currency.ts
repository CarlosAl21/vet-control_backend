import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn } from 'class-validator';

// Amounts are computed as two-decimal minor units, so only two-decimal currencies are safe.
export const ALLOWED_CURRENCIES = ['usd'] as const;

export const AllowedCurrency = () =>
  applyDecorators(
    ApiProperty({ example: 'usd', enum: ALLOWED_CURRENCIES, description: 'Moneda del pago' }),
    Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value)),
    IsIn(ALLOWED_CURRENCIES),
  );
