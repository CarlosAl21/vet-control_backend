import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Equal } from 'typeorm';
import { DetalleHistorialService } from './detalle_historial.service';
import { DetalleHistorialController } from './detalle_historial.controller';
import { ROLES_KEY } from 'src/auth/decorators/roles.decorator';
import { Role } from 'src/auth/enums/role.enum';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((data) => data),
  save: jest.fn(async (data) => data),
  merge: jest.fn((target, data) => Object.assign(target, data)),
  remove: jest.fn(async (entity) => entity),
});

function detailQuery(options: { one?: unknown; many?: unknown } = {}) {
  const qb: any = {
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(options.one ?? null),
    getMany: jest.fn().mockResolvedValue(options.many ?? []),
  };
  return qb;
}

function buildService(options: {
  detailOne?: unknown;
  detailMany?: unknown;
  historialFind?: unknown;
  servicioFind?: unknown;
  veterinarioFind?: unknown;
} = {}) {
  const detailQbs: any[] = [];
  const detalleHistorialRepository = {
    ...mockRepo(),
    createQueryBuilder: jest.fn(() => {
      const qb = detailQuery({ one: options.detailOne, many: options.detailMany });
      detailQbs.push(qb);
      return qb;
    }),
  };
  const historialRepository = { findOne: jest.fn().mockResolvedValue(options.historialFind ?? null) };
  const servicioRepository = { findOne: jest.fn().mockResolvedValue(options.servicioFind ?? null) };
  const usuarioRepository = {
    findOne: jest
      .fn()
      .mockResolvedValue('veterinarioFind' in options ? options.veterinarioFind : { id_usuario: 'vet-1' }),
  };
  const service = new DetalleHistorialService(
    detalleHistorialRepository as any,
    historialRepository as any,
    servicioRepository as any,
    usuarioRepository as any,
  );
  return {
    service,
    detalleHistorialRepository,
    historialRepository,
    servicioRepository,
    usuarioRepository,
    detailQbs,
  };
}

describe('DetalleHistorialService clinic scope', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('create', () => {
    const dto = {
      id_historial: 'h-1',
      id_servicio: 's-1',
      id_veterinario: 'vet-1',
    } as any;

    it('throws ForbiddenException when the caller has no clinic', async () => {
      const { service, detalleHistorialRepository } = buildService();

      await expect(service.create(dto, null)).rejects.toBeInstanceOf(ForbiddenException);
      expect(detalleHistorialRepository.save).not.toHaveBeenCalled();
    });

    it('answers 404 when the historial belongs to another clinic', async () => {
      const { service, detalleHistorialRepository } = buildService({ historialFind: null });

      await expect(service.create(dto, 'emp-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(detalleHistorialRepository.save).not.toHaveBeenCalled();
    });

    it('answers 404 when the servicio belongs to another clinic', async () => {
      const { service, detalleHistorialRepository } = buildService({
        historialFind: { id_historial: 'h-1' },
        servicioFind: null,
      });

      await expect(service.create(dto, 'emp-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(detalleHistorialRepository.save).not.toHaveBeenCalled();
    });

    it('answers 404 when the veterinario belongs to another clinic', async () => {
      const { service, detalleHistorialRepository, usuarioRepository } = buildService({
        historialFind: { id_historial: 'h-1' },
        servicioFind: { id_servicio: 's-1' },
        veterinarioFind: null,
      });

      await expect(service.create(dto, 'emp-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(usuarioRepository.findOne).toHaveBeenCalledWith({
        where: { id_usuario: Equal('vet-1'), id_empresa: Equal('emp-1') },
      });
      expect(detalleHistorialRepository.save).not.toHaveBeenCalled();
    });

    it('creates the detalle for a historial of the caller clinic', async () => {
      const { service, detalleHistorialRepository } = buildService({
        historialFind: { id_historial: 'h-1' },
        servicioFind: { id_servicio: 's-1' },
      });

      const saved = await service.create(dto, 'emp-1');

      expect(saved.id_historial).toEqual({ id_historial: 'h-1' });
      expect(detalleHistorialRepository.save).toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('filters details through the historial clinic', async () => {
      const detalles = [{ id_detalle_historial: 'd-1' }];
      const { service, detailQbs } = buildService({ detailMany: detalles });

      await expect(service.findAll('emp-1')).resolves.toBe(detalles);
      expect(detailQbs[0].innerJoinAndSelect).toHaveBeenCalledWith('detalle.id_historial', 'historial');
      expect(detailQbs[0].where).toHaveBeenCalledWith('historial.id_empresa = :empresaId', {
        empresaId: 'emp-1',
      });
    });
  });

  describe('findOne', () => {
    it('returns a detalle of the caller clinic', async () => {
      const detalle = { id_detalle_historial: 'd-1' };
      const { service } = buildService({ detailOne: detalle });

      await expect(service.findOne('d-1', 'emp-1')).resolves.toBe(detalle);
    });

    it('throws NotFoundException for a detalle outside the caller clinic', async () => {
      const { service, detailQbs } = buildService({ detailOne: null });

      await expect(service.findOne('d-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(detailQbs[0].where).toHaveBeenCalledWith('historial.id_empresa = :empresaId', {
        empresaId: 'emp-2',
      });
    });
  });

  describe('update', () => {
    it('throws NotFoundException for a detalle outside the caller clinic and does not save', async () => {
      const { service, detalleHistorialRepository } = buildService({ detailOne: null });

      await expect(service.update('d-1', { diagnostico: 'X' }, 'emp-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(detalleHistorialRepository.save).not.toHaveBeenCalled();
    });

    it('rejects assigning a veterinario of another clinic and does not save', async () => {
      const { service, detalleHistorialRepository, usuarioRepository } = buildService({
        detailOne: { id_detalle_historial: 'd-1', id_historial: { id_historial: 'h-1' } },
        veterinarioFind: null,
      });

      await expect(
        service.update('d-1', { id_veterinario: 'vet-foreign' } as any, 'emp-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(usuarioRepository.findOne).toHaveBeenCalledWith({
        where: { id_usuario: Equal('vet-foreign'), id_empresa: Equal('emp-1') },
      });
      expect(detalleHistorialRepository.save).not.toHaveBeenCalled();
    });

    it('rejects moving a detalle to a historial of another clinic', async () => {
      const { service, detalleHistorialRepository } = buildService({
        detailOne: { id_detalle_historial: 'd-1', id_historial: { id_historial: 'h-1' } },
        historialFind: null,
      });

      await expect(
        service.update('d-1', { id_historial: 'h-foreign' } as any, 'emp-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(detalleHistorialRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws NotFoundException for a detalle outside the caller clinic and does not remove', async () => {
      const { service, detalleHistorialRepository } = buildService({ detailOne: null });

      await expect(service.remove('d-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(detalleHistorialRepository.remove).not.toHaveBeenCalled();
    });

    it('removes a detalle of the caller clinic', async () => {
      const detalle = { id_detalle_historial: 'd-1' };
      const { service, detalleHistorialRepository } = buildService({ detailOne: detalle });

      await service.remove('d-1', 'emp-1');

      expect(detalleHistorialRepository.remove).toHaveBeenCalledWith(detalle);
    });
  });

  describe('findByHistorialId', () => {
    it('answers 404 when the historial belongs to another clinic', async () => {
      const { service, detailQbs } = buildService({ historialFind: null });

      await expect(service.findByHistorialId('h-1', 'emp-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(detailQbs).toHaveLength(0);
    });

    it('returns the detalles of a historial in the caller clinic', async () => {
      const detalles = [{ id_detalle_historial: 'd-1' }];
      const { service, detailQbs } = buildService({
        historialFind: { id_historial: 'h-1' },
        detailMany: detalles,
      });

      await expect(service.findByHistorialId('h-1', 'emp-1')).resolves.toBe(detalles);
      expect(detailQbs[0].where).toHaveBeenCalledWith('historial.id_empresa = :empresaId', {
        empresaId: 'emp-1',
      });
    });
  });
});

describe('DetalleHistorialController roles', () => {
  const roles = (handler: Function) => Reflect.getMetadata(ROLES_KEY, handler);

  it('declares explicit roles for writes matching historiales_medicos', () => {
    const proto = DetalleHistorialController.prototype;
    for (const handler of [proto.create, proto.update, proto.remove]) {
      expect(roles(handler)).toEqual([Role.ADMIN, Role.VETERINARIO]);
    }
  });

  it('declares explicit roles for reads matching historiales_medicos', () => {
    const proto = DetalleHistorialController.prototype;
    for (const handler of [proto.findAll, proto.findOne, proto.findByHistorialId]) {
      expect(roles(handler)).toEqual([Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA]);
    }
  });
});
