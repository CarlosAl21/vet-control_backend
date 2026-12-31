import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateDetalleFacturaDto } from './create-detalle_factura.dto';
import { UpdateDetalleFacturaDto } from './update-detalle_factura.dto';

describe('DetalleFactura DTO bounds', () => {
  const valid = {
    descripcion: 'Medicamento',
    cantidad: 1,
    precio_unitario: 0,
    id_factura: { id_factura: 1 },
  };

  it('accepts a valid body without a client subtotal', async () => {
    expect(await validate(plainToInstance(CreateDetalleFacturaDto, valid))).toHaveLength(0);
  });

  it('rejects cantidad < 1', async () => {
    for (const cantidad of [0, -1]) {
      const errors = await validate(plainToInstance(CreateDetalleFacturaDto, { ...valid, cantidad }));
      expect(errors.map((e) => e.property)).toContain('cantidad');
    }
  });

  it('rejects negative precio_unitario', async () => {
    const errors = await validate(
      plainToInstance(CreateDetalleFacturaDto, { ...valid, precio_unitario: -0.01 }),
    );
    expect(errors.map((e) => e.property)).toContain('precio_unitario');
  });

  it('applies the same bounds on update', async () => {
    const zero = await validate(plainToInstance(UpdateDetalleFacturaDto, { cantidad: 0 }));
    expect(zero.map((e) => e.property)).toContain('cantidad');
    const negative = await validate(plainToInstance(UpdateDetalleFacturaDto, { precio_unitario: -1 }));
    expect(negative.map((e) => e.property)).toContain('precio_unitario');
  });
});
