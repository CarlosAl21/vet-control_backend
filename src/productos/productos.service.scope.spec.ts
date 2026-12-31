import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Equal, FindOperator } from 'typeorm';
import { CreateProductoDto } from './dto/create-producto.dto';
import { UpdateProductoDto } from './dto/update-producto.dto';
import { ProductosService } from './productos.service';

const baseDto = () => ({
  nombre: 'Vacuna',
  descripcion: 'Vacuna anual',
  precio_unitario: 12,
});

// Mirrors TypeORM find options: only an explicit operator keeps the clinic filter.
function matchesClinic(condition: unknown, empresaId: string | null) {
  if (condition === null || condition === undefined) return true;
  return condition instanceof FindOperator && condition.value === empresaId;
}

// A producto owned by clinic emp-a; the repository mock honours the where clause like the DB would.
function buildService() {
  const producto = {
    id_producto: 'prod-a',
    nombre: 'Vacuna',
    descripcion: 'Vacuna anual',
    precio_unitario: 12,
    id_empresa: { id_empresa: 'emp-a' },
  };
  const productoRepository = {
    find: jest.fn(async ({ where }) =>
      matchesClinic(where.id_empresa, producto.id_empresa.id_empresa) ? [producto] : [],
    ),
    findOne: jest.fn(async ({ where }) =>
      where.id_producto === producto.id_producto &&
      matchesClinic(where.id_empresa, producto.id_empresa.id_empresa)
        ? producto
        : null,
    ),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => data),
    merge: jest.fn((target, data) => Object.assign(target, data)),
    remove: jest.fn(async (entity) => entity),
  };
  const service = new ProductosService(productoRepository as any);
  return { service, productoRepository, producto };
}

describe('ProductosService clinic scope', () => {
  it('findAll filters by the JWT clinic with Equal', async () => {
    const { service, productoRepository } = buildService();

    await service.findAll('emp-a');

    expect(productoRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id_empresa: Equal('emp-a') } }),
    );
  });

  it('findAll applies an explicit clinic operator for a caller without clinic, seeing nothing', async () => {
    const { service, productoRepository } = buildService();

    const result = await service.findAll(null);

    const where = productoRepository.find.mock.calls[0][0].where;
    expect(where.id_empresa).toBeInstanceOf(FindOperator);
    expect(where.id_empresa.value).toBeNull();
    expect(result).toEqual([]);
  });

  it('findOne returns a producto of the caller clinic', async () => {
    const { service, producto } = buildService();

    await expect(service.findOne('prod-a', 'emp-a')).resolves.toBe(producto);
  });

  it('findOne returns 404 for a producto of another clinic', async () => {
    const { service } = buildService();

    await expect(service.findOne('prod-a', 'emp-b')).rejects.toThrow(
      new NotFoundException('Producto no encontrado'),
    );
  });

  it('findOne returns 404 for a caller without clinic', async () => {
    const { service } = buildService();

    await expect(service.findOne('prod-a', null)).rejects.toThrow(
      new NotFoundException('Producto no encontrado'),
    );
  });

  it('create uses the JWT clinic and ignores a body id_empresa', async () => {
    const { service, productoRepository } = buildService();

    await service.create({ ...baseDto(), id_empresa: { id_empresa: 'emp-other' } } as any, 'emp-a');

    expect(productoRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ id_empresa: { id_empresa: 'emp-a' } }),
    );
    expect(productoRepository.save).toHaveBeenCalled();
  });

  it('create returns 403 for a caller without clinic and does not save', async () => {
    const { service, productoRepository } = buildService();

    await expect(service.create(baseDto() as any, null)).rejects.toBeInstanceOf(ForbiddenException);
    expect(productoRepository.save).not.toHaveBeenCalled();
  });

  it('update saves a producto of the caller clinic and keeps its clinic when the body sends id_empresa', async () => {
    const { service, productoRepository, producto } = buildService();

    await service.update('prod-a', { nombre: 'Nueva', id_empresa: { id_empresa: 'emp-other' } } as any, 'emp-a');

    expect(productoRepository.save).toHaveBeenCalled();
    expect(producto.id_empresa).toEqual({ id_empresa: 'emp-a' });
  });

  it('update returns 404 for a producto of another clinic and does not save', async () => {
    const { service, productoRepository } = buildService();

    await expect(
      service.update('prod-a', { nombre: 'Hijack' }, 'emp-b'),
    ).rejects.toThrow(new NotFoundException('Producto no encontrado'));
    expect(productoRepository.save).not.toHaveBeenCalled();
  });

  it('remove deletes a producto of the caller clinic', async () => {
    const { service, productoRepository, producto } = buildService();

    await service.remove('prod-a', 'emp-a');

    expect(productoRepository.remove).toHaveBeenCalledWith(producto);
  });

  it('remove returns 404 for a producto of another clinic and does not delete', async () => {
    const { service, productoRepository } = buildService();

    await expect(service.remove('prod-a', 'emp-b')).rejects.toThrow(
      new NotFoundException('Producto no encontrado'),
    );
    expect(productoRepository.remove).not.toHaveBeenCalled();
  });
});

describe('Productos DTOs clinic scope', () => {
  it.each([
    ['CreateProductoDto', CreateProductoDto],
    ['UpdateProductoDto', UpdateProductoDto],
  ])('%s does not accept id_empresa from the client', async (_name, dto) => {
    const errors = await validate(plainToInstance(dto, { id_empresa: 'emp-other' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((e) => e.property)).toContain('id_empresa');
  });
});
