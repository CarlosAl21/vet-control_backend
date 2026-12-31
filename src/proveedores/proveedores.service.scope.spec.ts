import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Equal, FindOperator } from 'typeorm';
import { CreateProveedoreDto } from './dto/create-proveedor.dto';
import { UpdateProveedoreDto } from './dto/update-proveedor.dto';
import { ProveedoresService } from './proveedores.service';

const baseDto = () => ({
  nombre: 'Distribuidora López',
  direccion: 'Av. Principal 123',
  telefono: '0991234567',
  email: 'proveedor@ejemplo.com',
});

// Mirrors TypeORM find options: only an explicit operator keeps the clinic filter.
function matchesClinic(condition: unknown, empresaId: string | null) {
  if (condition === null || condition === undefined) return true;
  return condition instanceof FindOperator && condition.value === empresaId;
}

// A proveedor owned by clinic emp-a; the repository mock honours the where clause like the DB would.
function buildService() {
  const proveedor = {
    id_proveedor: 'prov-a',
    nombre: 'Distribuidora López',
    direccion: 'Av. Principal 123',
    telefono: '0991234567',
    email: 'proveedor@ejemplo.com',
    id_empresa: { id_empresa: 'emp-a' },
  };
  const proveedorRepository = {
    find: jest.fn(async ({ where }) =>
      matchesClinic(where.id_empresa, proveedor.id_empresa.id_empresa) ? [proveedor] : [],
    ),
    findOne: jest.fn(async ({ where }) =>
      where.id_proveedor === proveedor.id_proveedor &&
      matchesClinic(where.id_empresa, proveedor.id_empresa.id_empresa)
        ? proveedor
        : null,
    ),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => data),
    merge: jest.fn((target, data) => Object.assign(target, data)),
    remove: jest.fn(async (entity) => entity),
  };
  const service = new ProveedoresService(proveedorRepository as any);
  return { service, proveedorRepository, proveedor };
}

describe('ProveedoresService clinic scope', () => {
  it('findAll filters by the JWT clinic with Equal', async () => {
    const { service, proveedorRepository } = buildService();

    await service.findAll('emp-a');

    expect(proveedorRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id_empresa: Equal('emp-a') } }),
    );
  });

  it('findAll applies an explicit clinic operator for a caller without clinic, seeing nothing', async () => {
    const { service, proveedorRepository } = buildService();

    const result = await service.findAll(null);

    const where = proveedorRepository.find.mock.calls[0][0].where;
    expect(where.id_empresa).toBeInstanceOf(FindOperator);
    expect(where.id_empresa.value).toBeNull();
    expect(result).toEqual([]);
  });

  it('findOne returns a proveedor of the caller clinic', async () => {
    const { service, proveedor } = buildService();

    await expect(service.findOne('prov-a', 'emp-a')).resolves.toBe(proveedor);
  });

  it('findOne returns 404 for a proveedor of another clinic', async () => {
    const { service } = buildService();

    await expect(service.findOne('prov-a', 'emp-b')).rejects.toThrow(
      new NotFoundException('Proveedor no encontrado'),
    );
  });

  it('findOne returns 404 for a caller without clinic', async () => {
    const { service } = buildService();

    await expect(service.findOne('prov-a', null)).rejects.toThrow(
      new NotFoundException('Proveedor no encontrado'),
    );
  });

  it('create uses the JWT clinic and ignores a body id_empresa', async () => {
    const { service, proveedorRepository } = buildService();

    await service.create({ ...baseDto(), id_empresa: { id_empresa: 'emp-other' } } as any, 'emp-a');

    expect(proveedorRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ id_empresa: { id_empresa: 'emp-a' } }),
    );
    expect(proveedorRepository.save).toHaveBeenCalled();
  });

  it('create returns 403 for a caller without clinic and does not save', async () => {
    const { service, proveedorRepository } = buildService();

    await expect(service.create(baseDto() as any, null)).rejects.toBeInstanceOf(ForbiddenException);
    expect(proveedorRepository.save).not.toHaveBeenCalled();
  });

  it('update saves a proveedor of the caller clinic and keeps its clinic when the body sends id_empresa', async () => {
    const { service, proveedorRepository, proveedor } = buildService();

    await service.update('prov-a', { nombre: 'Nueva', id_empresa: { id_empresa: 'emp-other' } } as any, 'emp-a');

    expect(proveedorRepository.save).toHaveBeenCalled();
    expect(proveedor.id_empresa).toEqual({ id_empresa: 'emp-a' });
  });

  it('update returns 404 for a proveedor of another clinic and does not save', async () => {
    const { service, proveedorRepository } = buildService();

    await expect(
      service.update('prov-a', { nombre: 'Hijack' }, 'emp-b'),
    ).rejects.toThrow(new NotFoundException('Proveedor no encontrado'));
    expect(proveedorRepository.save).not.toHaveBeenCalled();
  });

  it('remove deletes a proveedor of the caller clinic', async () => {
    const { service, proveedorRepository, proveedor } = buildService();

    await service.remove('prov-a', 'emp-a');

    expect(proveedorRepository.remove).toHaveBeenCalledWith(proveedor);
  });

  it('remove returns 404 for a proveedor of another clinic and does not delete', async () => {
    const { service, proveedorRepository } = buildService();

    await expect(service.remove('prov-a', 'emp-b')).rejects.toThrow(
      new NotFoundException('Proveedor no encontrado'),
    );
    expect(proveedorRepository.remove).not.toHaveBeenCalled();
  });
});

describe('Proveedores DTOs clinic scope', () => {
  it.each([
    ['CreateProveedoreDto', CreateProveedoreDto],
    ['UpdateProveedoreDto', UpdateProveedoreDto],
  ])('%s does not accept id_empresa from the client', async (_name, dto) => {
    const errors = await validate(plainToInstance(dto, { id_empresa: 'emp-other' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((e) => e.property)).toContain('id_empresa');
  });
});
