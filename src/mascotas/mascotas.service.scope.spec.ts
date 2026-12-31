import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Equal } from 'typeorm';
import { MascotasService } from './mascotas.service';
import { CreateMascotaDto } from './dto/create-mascota.dto';
import { UpdateMascotaDto } from './dto/update-mascota.dto';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((data) => data),
  save: jest.fn(async (data) => data),
  merge: jest.fn((target, data) => Object.assign(target, data)),
  remove: jest.fn(async (entity) => entity),
});

function queryBuilder(result: unknown) {
  const qb: any = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(result),
    getMany: jest.fn().mockResolvedValue(result),
  };
  return qb;
}

function buildService(
  options: { one?: unknown; many?: unknown; user?: unknown; cliente?: unknown } = {},
) {
  const qbs: any[] = [];
  const mascotaRepository = {
    ...mockRepo(),
    createQueryBuilder: jest.fn(() => {
      const qb = queryBuilder(options.many ?? options.one ?? null);
      if (options.one !== undefined) qb.getOne.mockResolvedValue(options.one);
      if (options.many !== undefined) qb.getMany.mockResolvedValue(options.many);
      qbs.push(qb);
      return qb;
    }),
  };
  const usuarioRepository = { findOne: jest.fn().mockResolvedValue(options.user ?? null) };
  const clienteRepository = {
    findOne: jest.fn().mockResolvedValue(options.cliente ?? null),
  };
  const service = new MascotasService(
    mascotaRepository as any,
    usuarioRepository as any,
    clienteRepository as any,
  );
  return { service, mascotaRepository, usuarioRepository, clienteRepository, qbs };
}

describe('MascotasService clinic scope', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('create', () => {
    it('throws ForbiddenException when the caller has no clinic', async () => {
      const { service, mascotaRepository } = buildService();

      await expect(
        service.create({ nombre: 'Firulais', id_usuario: 'owner-1' } as any, null),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(mascotaRepository.save).not.toHaveBeenCalled();
    });

    it('assigns the owner validated as a cliente of the caller clinic', async () => {
      const { service, mascotaRepository, clienteRepository } = buildService({
        cliente: { id_cliente: 'c-1' },
      });

      const saved = await service.create(
        { nombre: 'Firulais', id_usuario: 'owner-1' } as any,
        'emp-1',
      );

      expect(clienteRepository.findOne).toHaveBeenCalledWith({
        where: { id_usuario: Equal('owner-1'), id_empresa: Equal('emp-1') },
      });
      expect(mascotaRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ nombre: 'Firulais', id_usuario: { id_usuario: 'owner-1' } }),
      );
      expect(saved.id_usuario).toEqual({ id_usuario: 'owner-1' });
      expect(mascotaRepository.save).toHaveBeenCalled();
    });

    it('answers 404 when the owner is not a cliente of the caller clinic and saves nothing', async () => {
      const { service, mascotaRepository } = buildService({ cliente: null });

      await expect(
        service.create({ nombre: 'Firulais', id_usuario: 'owner-2' } as any, 'emp-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mascotaRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('looks up only mascotas whose owner is a cliente of the caller clinic', async () => {
      const mascota = { id_mascota: 'm-1' };
      const { service, qbs } = buildService({ one: mascota });

      await expect(service.findOne('m-1', 'emp-1')).resolves.toBe(mascota);

      expect(qbs[0].leftJoinAndSelect).toHaveBeenCalledWith('mascota.id_usuario', 'usuario');
      expect(qbs[0].innerJoin).toHaveBeenCalledWith(
        'usuario.clientes',
        'cliente',
        'cliente.id_empresa = :empresaId',
        { empresaId: 'emp-1' },
      );
      expect(qbs[0].where).toHaveBeenCalledWith('mascota.id_mascota = :id', { id: 'm-1' });
    });

    it('throws NotFoundException for a mascota outside the caller clinic', async () => {
      const { service } = buildService({ one: null });

      await expect(service.findOne('m-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update', () => {
    it('throws NotFoundException for a mascota outside the caller clinic and does not save', async () => {
      const { service, mascotaRepository } = buildService({ one: null });

      await expect(service.update('m-1', { nombre: 'X' }, 'emp-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(mascotaRepository.save).not.toHaveBeenCalled();
    });

    it('updates a mascota inside the caller clinic', async () => {
      const mascota = { id_mascota: 'm-1', nombre: 'Old' };
      const { service, mascotaRepository } = buildService({ one: mascota });

      const saved = await service.update('m-1', { nombre: 'New' }, 'emp-1');

      expect(saved.nombre).toBe('New');
      expect(mascotaRepository.save).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws NotFoundException for a mascota outside the caller clinic and does not remove', async () => {
      const { service, mascotaRepository } = buildService({ one: null });

      await expect(service.remove('m-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(mascotaRepository.remove).not.toHaveBeenCalled();
    });

    it('removes a mascota inside the caller clinic', async () => {
      const mascota = { id_mascota: 'm-1' };
      const { service, mascotaRepository } = buildService({ one: mascota });

      await service.remove('m-1', 'emp-1');

      expect(mascotaRepository.remove).toHaveBeenCalledWith(mascota);
    });
  });

  describe('findByIdUser access', () => {
    it('lets an owner read their own mascotas across clinics', async () => {
      const mascotas = [{ id_mascota: 'm-1' }];
      const { service, qbs } = buildService({ many: mascotas });

      await expect(
        service.findByIdUser('u-1', { userId: 'u-1', rol: 'usuario', empresaId: null }),
      ).resolves.toBe(mascotas);
      expect(qbs[0].where).toHaveBeenCalledWith('usuario.id_usuario = :id', { id: 'u-1' });
      expect(qbs[0].innerJoin).not.toHaveBeenCalled();
    });

    it('answers 404 to another owner without querying', async () => {
      const { service, mascotaRepository } = buildService({ many: [] });

      await expect(
        service.findByIdUser('u-2', { userId: 'u-1', rol: 'usuario', empresaId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mascotaRepository.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('limits staff to mascotas of usuarios in their own clinic', async () => {
      const mascotas = [{ id_mascota: 'm-1' }];
      const { service, qbs } = buildService({ many: mascotas });

      await expect(
        service.findByIdUser('u-1', { userId: 's-1', rol: 'recepcionista', empresaId: 'emp-1' }),
      ).resolves.toBe(mascotas);
      expect(qbs[0].innerJoin).toHaveBeenCalledWith(
        'usuario.clientes',
        'cliente',
        'cliente.id_empresa = :empresaId',
        { empresaId: 'emp-1' },
      );
    });

    it('answers 404 when staff ask for a usuario outside their clinic', async () => {
      const { service } = buildService({ many: [] });

      await expect(
        service.findByIdUser('u-1', { userId: 's-1', rol: 'admin', empresaId: 'emp-2' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('answers 404 for staff without a clinic', async () => {
      const { service, mascotaRepository } = buildService({ many: [] });

      await expect(
        service.findByIdUser('u-1', { userId: 's-1', rol: 'admin', empresaId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mascotaRepository.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('findByUserEmail access', () => {
    it('lets an owner read their own mascotas by email', async () => {
      const mascotas = [{ id_mascota: 'm-1' }];
      const { service } = buildService({
        many: mascotas,
        user: { id_usuario: 'u-1', email: 'owner@mail.com' },
      });

      await expect(
        service.findByUserEmail('owner@mail.com', {
          userId: 'u-1',
          rol: 'usuario',
          empresaId: null,
        }),
      ).resolves.toBe(mascotas);
    });

    it('answers 404 to another owner by email', async () => {
      const { service, mascotaRepository } = buildService({
        many: [],
        user: { id_usuario: 'u-1', email: 'owner@mail.com' },
      });

      await expect(
        service.findByUserEmail('owner@mail.com', {
          userId: 'u-2',
          rol: 'usuario',
          empresaId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mascotaRepository.createQueryBuilder).not.toHaveBeenCalled();
    });
  });
});

describe('Mascota DTO clinic scope', () => {
  it('CreateMascotaDto accepts the owner id validated against the caller clinic', async () => {
    const errors = await validate(plainToInstance(CreateMascotaDto, { id_usuario: 'owner-1' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((e) => e.property)).not.toContain('id_usuario');
  });

  it('UpdateMascotaDto does not whitelist id_usuario', async () => {
    const errors = await validate(plainToInstance(UpdateMascotaDto, { id_usuario: 'u-other' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((e) => e.property)).toContain('id_usuario');
  });
});
