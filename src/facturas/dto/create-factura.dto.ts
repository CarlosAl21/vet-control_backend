import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNotEmpty, IsString } from 'class-validator';

/** total and estado are server-owned: never taken from the client. */
export class CreateFacturaDto {
  @ApiProperty({
    example: '2025-05-14T10:30:00Z',
    description: 'Fecha de emisión de la factura en formato ISO 8601',
  })
  @IsDateString()
  @IsNotEmpty()
  fecha_emision: Date;

  @ApiProperty({
    example: 'Tarjeta de crédito',
    description: 'Método de pago utilizado',
  })
  @IsString()
  @IsNotEmpty()
  metodo_pago: string;

  @ApiProperty({
    example: 'uuid-cliente-1234',
    description: 'ID del cliente asociado a la factura',
  })
  @IsString()
  @IsNotEmpty()
  id_cliente: string;

  /** Ignored by the server (it computes total from persisted detalles); kept only for numeric transform compatibility. */
  @ApiPropertyOptional({ deprecated: true, description: 'Ignorado: el servidor calcula el total desde los detalles' })
  @Type(() => Number)
  total?: number;
}
