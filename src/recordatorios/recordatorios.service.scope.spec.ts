import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { RecordatoriosService } from './recordatorios.service';

function queryBuilder(options: { one?: unknown; many?: unknown } = {}) {
  const qb: any = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(options.one ?? null),
    getMany: jest.fn().mockResolvedValue(options.many ?? []),
  };
  return qb;
}

function buildService(options: {
  recordatorioOne?: unknown;
  recordatorioMany?: unknown;
  mascotaOne?: unknown;
  mascotaFind?: unknown;
} = {}) {
  const recordatorioQbs: any[] = [];
  const mascotaQbs: any[] = [];
  const recordatorioRepository = {
    createQueryBuilder: jest.fn(() => {
      const qb = queryBuilder({ one: options.recordatorioOne, many: options.recordatorioMany });
      recordatorioQbs.push(qb);
      return qb;
    }),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => data),
    merge: jest.fn((target, data) => Object.assign(target, data)),
    remove: jest.fn(async (entity) => entity),
    find: jest.fn().mockResolvedValue(options.recordatorioMany ?? []),
  };
  const mascotaRepository = {
    createQueryBuilder: jest.fn(() => {
      const qb = queryBuilder({ one: options.mascotaOne });
      mascotaQbs.push(qb);
      return qb;
    }),
    findOne: jest.fn().mockResolvedValue(options.mascotaFind ?? null),
  };
  const service = new RecordatoriosService(recordatorioRepository as any, mascotaRepository as any);
  return { service, recordatorioRepository, mascotaRepository, recordatorioQbs, mascotaQbs };
}

describe('RecordatoriosService clinic scope', () => {
  describe('create', () => {
    it('throws ForbiddenException when the caller has no clinic', async () => {
      const { service, recordatorioRepository } = buildService();

      await expect(
        service.create({ id_mascota: 'm-1' } as any, null as any),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(recordatorioRepository.save).not.toHaveBeenCalled();
    });

    it('looks up the mascota through the owner cliente of the caller clinic', async () => {
      const { service, mascotaQbs, recordatorioRepository } = buildService({
        mascotaOne: { id_mascota: 'm-1' },
      });

      await service.create({ id_mascota: 'm-1' } as any, 'emp-1');

      expect(mascotaQbs[0].innerJoin).toHaveBeenCalledWith(
        'usuario.clientes',
        'cliente',
        'cliente.id_empresa = :empresaId',
        { empresaId: 'emp-1' },
      );
      expect(recordatorioRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ id_mascota: { id_mascota: 'm-1' } }),
      );
    });

    it('throws NotFoundException when the mascota belongs to another clinic', async () => {
      const { service, recordatorioRepository } = buildService({ mascotaOne: null });

      await expect(
        service.create({ id_mascota: 'm-foreign' } as any, 'emp-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(recordatorioRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('lists only recordatorios of the caller clinic through the owner join', async () => {
      const recordatorios = [{ id_recordatorio: 'r-1' }];
      const { service, recordatorioQbs } = buildService({ recordatorioMany: recordatorios });

      await expect(service.findAll('emp-1')).resolves.toBe(recordatorios);

      expect(recordatorioQbs[0].innerJoin).toHaveBeenCalledWith(
        'usuario.clientes',
        'cliente',
        'cliente.id_empresa = :empresaId',
        { empresaId: 'emp-1' },
      );
      expect(recordatorioQbs[0].getMany).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('throws NotFoundException for a recordatorio outside the caller clinic', async () => {
      const { service, recordatorioQbs } = buildService({ recordatorioOne: null });

      await expect(service.findOne('r-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(recordatorioQbs[0].innerJoin).toHaveBeenCalledWith(
        'usuario.clientes',
        'cliente',
        'cliente.id_empresa = :empresaId',
        { empresaId: 'emp-2' },
      );
    });

    it('returns a recordatorio of the caller clinic', async () => {
      const recordatorio = { id_recordatorio: 'r-1' };
      const { service } = buildService({ recordatorioOne: recordatorio });

      await expect(service.findOne('r-1', 'emp-1')).resolves.toBe(recordatorio);
    });
  });

  describe('update', () => {
    it('throws NotFoundException for a recordatorio outside the caller clinic and does not save', async () => {
      const { service, recordatorioRepository } = buildService({ recordatorioOne: null });

      await expect(service.update('r-1', { titulo: 'X' }, 'emp-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(recordatorioRepository.save).not.toHaveBeenCalled();
    });

    it('rejects moving the recordatorio to a mascota of another clinic', async () => {
      const { service, recordatorioRepository } = buildService({
        recordatorioOne: { id_recordatorio: 'r-1' },
        mascotaOne: null,
      });

      await expect(
        service.update('r-1', { id_mascota: 'm-foreign' }, 'emp-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(recordatorioRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws NotFoundException for a recordatorio outside the caller clinic and does not remove', async () => {
      const { service, recordatorioRepository } = buildService({ recordatorioOne: null });

      await expect(service.remove('r-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(recordatorioRepository.remove).not.toHaveBeenCalled();
    });

    it('removes a recordatorio of the caller clinic', async () => {
      const recordatorio = { id_recordatorio: 'r-1' };
      const { service, recordatorioRepository } = buildService({ recordatorioOne: recordatorio });

      await expect(service.remove('r-1', 'emp-1')).resolves.toEqual({
        message: 'Recordatorio eliminado correctamente',
      });
      expect(recordatorioRepository.remove).toHaveBeenCalledWith(recordatorio);
    });
  });

  describe('findByMascotaId access', () => {
    const mascota = { id_mascota: 'm-1', id_usuario: { id_usuario: 'u-1' } };

    it('lets an owner read recordatorios of their own mascota', async () => {
      const recordatorios = [{ id_recordatorio: 'r-1' }];
      const { service, recordatorioQbs } = buildService({
        mascotaFind: mascota,
        recordatorioMany: recordatorios,
      });

      await expect(
        service.findByMascotaId('m-1', { userId: 'u-1', rol: 'usuario', empresaId: null }),
      ).resolves.toBe(recordatorios);
      expect(recordatorioQbs[0].innerJoin).not.toHaveBeenCalled();
    });

    it('answers 404 to another owner without querying recordatorios', async () => {
      const { service, recordatorioRepository } = buildService({ mascotaFind: mascota });

      await expect(
        service.findByMascotaId('m-1', { userId: 'u-2', rol: 'usuario', empresaId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(recordatorioRepository.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('limits staff to recordatorios of mascotas in their own clinic', async () => {
      const recordatorios = [{ id_recordatorio: 'r-1' }];
      const { service, recordatorioQbs } = buildService({
        mascotaFind: mascota,
        recordatorioMany: recordatorios,
      });

      await expect(
        service.findByMascotaId('m-1', { userId: 's-1', rol: 'recepcionista', empresaId: 'emp-1' }),
      ).resolves.toBe(recordatorios);
      expect(recordatorioQbs[0].innerJoin).toHaveBeenCalledWith(
        'usuario.clientes',
        'cliente',
        'cliente.id_empresa = :empresaId',
        { empresaId: 'emp-1' },
      );
    });

    it('answers 404 when staff ask for a mascota outside their clinic', async () => {
      const { service } = buildService({ mascotaFind: mascota, recordatorioMany: [] });

      await expect(
        service.findByMascotaId('m-1', { userId: 's-1', rol: 'admin', empresaId: 'emp-2' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('answers 404 for an unknown mascota', async () => {
      const { service } = buildService({ mascotaFind: null });

      await expect(
        service.findByMascotaId('missing', { userId: 'u-1', rol: 'usuario', empresaId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
