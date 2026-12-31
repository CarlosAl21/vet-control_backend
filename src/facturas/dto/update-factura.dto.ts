import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/** total and estado are server-owned: never accepted from the client on update. */
export class UpdateFacturaDto {
  @ApiPropertyOptional({
    example: '2025-05-14T10:30:00Z',
    description: 'Fecha de emisión de la factura en formato ISO 8601',
  })
  @IsOptional()
  @IsDateString()
  @IsNotEmpty()
  fecha_emision?: Date;

  @ApiPropertyOptional({
    example: 'Tarjeta de crédito',
    description: 'Método de pago utilizado',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  metodo_pago?: string;

  @ApiPropertyOptional({
    example: 'uuid-cliente-1234',
    description: 'ID del cliente asociado a la factura',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  id_cliente?: string;
}
