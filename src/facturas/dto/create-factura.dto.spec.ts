import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateFacturaDto } from './create-factura.dto';

describe('CreateFacturaDto', () => {
  const valid = {
    fecha_emision: '2025-05-14T10:30:00Z',
    metodo_pago: 'Efectivo',
    id_cliente: 'c-1',
  };

  it('accepts a create body without total or estado', async () => {
    expect(await validate(plainToInstance(CreateFacturaDto, valid))).toHaveLength(0);
  });

  it('does not accept total or estado from the client', async () => {
    const dto = plainToInstance(CreateFacturaDto, { ...valid, total: 1, estado: 'pagado' });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map((e) => e.property)).toEqual(expect.arrayContaining(['total', 'estado']));
  });
});
