import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Equal, FindOperator } from 'typeorm';
import { CreateServicioDto } from './dto/create-servicio.dto';
import { UpdateServicioDto } from './dto/update-servicio.dto';
import { ServiciosService } from './servicios.service';

const baseDto = () => ({
  nombre: 'Consulta general',
  tipo: 'consulta',
  precio: 25,
  duracion_min: 15,
});

// Mirrors TypeORM find options: only an explicit operator keeps the clinic filter.
function matchesClinic(condition: unknown, empresaId: string | null) {
  if (condition === null || condition === undefined) return true;
  return condition instanceof FindOperator && condition.value === empresaId;
}

// A servicio owned by clinic emp-a; the repository mock honours the where clause like the DB would.
function buildService() {
  const servicio = {
    id_servicio: 'serv-a',
    nombre: 'Consulta general',
    tipo: 'consulta',
    precio: 25,
    duracion_min: 15,
    id_empresa: { id_empresa: 'emp-a' },
  };
  const queryBuilder = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([servicio]),
  };
  const servicioRepository = {
    find: jest.fn(async ({ where }) =>
      matchesClinic(where.id_empresa, servicio.id_empresa.id_empresa) ? [servicio] : [],
    ),
    findOne: jest.fn(async ({ where }) =>
      where.id_servicio === servicio.id_servicio &&
      matchesClinic(where.id_empresa, servicio.id_empresa.id_empresa)
        ? servicio
        : null,
    ),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => data),
    merge: jest.fn((target, data) => Object.assign(target, data)),
    remove: jest.fn(async (entity) => entity),
    createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
  };
  const empresaRepository = {
    findOne: jest.fn(async ({ where }) =>
      where.id_empresa === 'emp-a' ? { id_empresa: 'emp-a' } : null,
    ),
  };
  const service = new ServiciosService(servicioRepository as any, empresaRepository as any);
  return { service, servicioRepository, empresaRepository, queryBuilder, servicio };
}

describe('ServiciosService clinic scope', () => {
  it('findAll filters by the JWT clinic with Equal', async () => {
    const { service, servicioRepository } = buildService();

    await service.findAll('emp-a');

    expect(servicioRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id_empresa: Equal('emp-a') } }),
    );
  });

  it('findAll applies an explicit clinic operator for a caller without clinic, seeing nothing', async () => {
    const { service, servicioRepository } = buildService();

    const result = await service.findAll(null);

    const where = servicioRepository.find.mock.calls[0][0].where;
    expect(where.id_empresa).toBeInstanceOf(FindOperator);
    expect(where.id_empresa.value).toBeNull();
    expect(result).toEqual([]);
  });

  it('findOne returns a servicio of the caller clinic', async () => {
    const { service, servicio } = buildService();

    await expect(service.findOne('serv-a', 'emp-a')).resolves.toBe(servicio);
  });

  it('findOne returns 404 for a servicio of another clinic', async () => {
    const { service } = buildService();

    await expect(service.findOne('serv-a', 'emp-b')).rejects.toThrow(
      new NotFoundException('Servicio no encontrado'),
    );
  });

  it('findOne returns 404 for a caller without clinic', async () => {
    const { service } = buildService();

    await expect(service.findOne('serv-a', null)).rejects.toThrow(
      new NotFoundException('Servicio no encontrado'),
    );
  });

  it('create uses the JWT clinic and ignores a body id_empresa', async () => {
    const { service, servicioRepository } = buildService();

    await service.create({ ...baseDto(), id_empresa: 'emp-other' } as any, 'emp-a');

    expect(servicioRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ id_empresa: { id_empresa: 'emp-a' } }),
    );
    expect(servicioRepository.save).toHaveBeenCalled();
  });

  it('create returns 403 for a caller without clinic and does not save', async () => {
    const { service, servicioRepository } = buildService();

    await expect(service.create(baseDto() as any, null)).rejects.toBeInstanceOf(ForbiddenException);
    expect(servicioRepository.save).not.toHaveBeenCalled();
  });

  it('update saves a servicio of the caller clinic and keeps its clinic when the body sends id_empresa', async () => {
    const { service, servicioRepository, servicio } = buildService();

    await service.update('serv-a', { nombre: 'Nueva', id_empresa: 'emp-other' } as any, 'emp-a');

    expect(servicioRepository.save).toHaveBeenCalled();
    expect(servicio.id_empresa).toEqual({ id_empresa: 'emp-a' });
  });

  it('update returns 404 for a servicio of another clinic and does not save', async () => {
    const { service, servicioRepository } = buildService();

    await expect(service.update('serv-a', { nombre: 'Hijack' }, 'emp-b')).rejects.toThrow(
      new NotFoundException('Servicio no encontrado'),
    );
    expect(servicioRepository.save).not.toHaveBeenCalled();
  });

  it('remove deletes a servicio of the caller clinic', async () => {
    const { service, servicioRepository, servicio } = buildService();

    await service.remove('serv-a', 'emp-a');

    expect(servicioRepository.remove).toHaveBeenCalledWith(servicio);
  });

  it('remove returns 404 for a servicio of another clinic and does not delete', async () => {
    const { service, servicioRepository } = buildService();

    await expect(service.remove('serv-a', 'emp-b')).rejects.toThrow(
      new NotFoundException('Servicio no encontrado'),
    );
    expect(servicioRepository.remove).not.toHaveBeenCalled();
  });

  describe('findByEmpresa', () => {
    it('serves the caller clinic scoped by the JWT empresa', async () => {
      const { service, queryBuilder } = buildService();

      const result = await service.findByEmpresa('emp-a', 'emp-a');

      expect(queryBuilder.where).toHaveBeenCalledWith('empresa.id_empresa = :empresaId', {
        empresaId: 'emp-a',
      });
      expect(result).toHaveLength(1);
    });

    it('answers 404 without querying for another clinic or a user without clinic', async () => {
      const { service, servicioRepository } = buildService();

      await expect(service.findByEmpresa('emp-b', 'emp-a')).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.findByEmpresa('emp-a', null)).rejects.toBeInstanceOf(NotFoundException);
      expect(servicioRepository.createQueryBuilder).not.toHaveBeenCalled();
    });
  });
});

describe('Servicios DTOs clinic scope', () => {
  it.each([
    ['CreateServicioDto', CreateServicioDto],
    ['UpdateServicioDto', UpdateServicioDto],
  ])('%s does not accept id_empresa from the client', async (_name, dto) => {
    const errors = await validate(plainToInstance(dto, { id_empresa: 'emp-other' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((e) => e.property)).toContain('id_empresa');
  });
});
