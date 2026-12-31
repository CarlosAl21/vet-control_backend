import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { DeepPartial } from 'typeorm';
import { Factura } from 'src/facturas/entities/factura.entity';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDetalleFacturaDto {
  @ApiProperty({
    description: 'Descripción del detalle de la factura',
    example: 'Venta de medicamento X',
  })
  @IsString()
  @IsNotEmpty()
  descripcion: string;

  @ApiProperty({
    description: 'Cantidad de productos',
    example: 10,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsNotEmpty()
  cantidad: number;

  @ApiProperty({
    description: 'Precio unitario del producto',
    example: 15.5,
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  precio_unitario: number;

  @ApiProperty({
    description: 'ID de la factura relacionada',
    example: { id_factura: 123 },
    type: Object,
  })
  @IsNotEmpty()
  id_factura: DeepPartial<Factura>;

  @ApiPropertyOptional({
    description: 'ID del lote relacionado (opcional)',
    example: 'uuid-lote-456',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  id_lote?: string;

  /** Ignored by the server (it always computes cantidad * precio_unitario); kept only for numeric transform compatibility. */
  @ApiPropertyOptional({ deprecated: true, description: 'Ignorado: el servidor calcula el subtotal' })
  @Type(() => Number)
  subtotal?: number;
}
