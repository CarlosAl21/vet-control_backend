import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Equal, FindOperator } from 'typeorm';
import { HistorialesMedicosService } from './historiales_medicos.service';
import { CreateHistorialesMedicoDto } from './dto/create-historiales_medico.dto';
import { UpdateHistorialesMedicoDto } from './dto/update-historiales_medico.dto';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((data) => data),
  save: jest.fn(async (data) => data),
  merge: jest.fn((target, data) => Object.assign(target, data)),
  remove: jest.fn(async (entity) => entity),
});

const mascotaQuery = (result: unknown) => {
  const qb = {
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(result),
  };
  return qb;
};

function clinicValue(condition: unknown): string | null | undefined {
  return condition instanceof FindOperator ? (condition.value as string | null) : undefined;
}

describe('HistorialesMedicosService clinic scope', () => {
  let historialRepo: ReturnType<typeof mockRepo>;
  let mascotaRepo: ReturnType<typeof mockRepo> & { createQueryBuilder: jest.Mock };
  let service: HistorialesMedicosService;

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    historialRepo = mockRepo();
    mascotaRepo = { ...mockRepo(), createQueryBuilder: jest.fn() };
    service = new HistorialesMedicosService(
      historialRepo as any,
      mockRepo() as any,
      {} as any,
      mascotaRepo as any,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  describe('create', () => {
    it('throws ForbiddenException when the caller has no clinic', async () => {
      await expect(
        service.create({ diagnostico: 'ok', id_mascota: 'm-1' } as any, null as any),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(historialRepo.save).not.toHaveBeenCalled();
    });

    it('uses the JWT clinic and ignores id_empresa smuggled in the body', async () => {
      const mascotaQb = mascotaQuery({ id_mascota: 'm-1' });
      mascotaRepo.createQueryBuilder.mockReturnValue(mascotaQb);

      await service.create(
        {
          diagnostico: 'ok',
          id_mascota: 'm-1',
          id_empresa: { id_empresa: 'emp-other' },
        } as any,
        'emp-1',
      );

      expect(mascotaQb.innerJoin).toHaveBeenCalledWith(
        'usuario.clientes',
        'cliente',
        'cliente.id_empresa = :empresaId',
        { empresaId: 'emp-1' },
      );
      expect(historialRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          id_mascota: { id_mascota: 'm-1' },
          id_empresa: { id_empresa: 'emp-1' },
        }),
      );
      expect(historialRepo.save).toHaveBeenCalled();
    });

    it('throws NotFoundException when the mascota belongs to another clinic', async () => {
      mascotaRepo.createQueryBuilder.mockReturnValue(mascotaQuery(null));

      await expect(
        service.create({ diagnostico: 'ok', id_mascota: 'm-foreign' } as any, 'emp-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(historialRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('filters by the caller clinic using Equal', async () => {
      await service.findAll('emp-1');

      expect(historialRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id_empresa: Equal('emp-1') } }),
      );
    });

    it('keeps the clinic filter when the caller has no clinic', async () => {
      await service.findAll(null as any);

      const where = historialRepo.find.mock.calls[0][0].where;
      expect(where.id_empresa).toBeInstanceOf(FindOperator);
      expect(where.id_empresa.value).toBeNull();
    });
  });

  describe('findOne', () => {
    it('returns a historial of the caller clinic', async () => {
      const historial = { id_historial: 'h-1' };
      historialRepo.findOne.mockImplementation(async ({ where }) =>
        where.id_historial === 'h-1' && clinicValue(where.id_empresa) === 'emp-1' ? historial : null,
      );

      await expect(service.findOne('h-1', 'emp-1')).resolves.toBe(historial);
    });

    it('throws NotFoundException for a historial of another clinic', async () => {
      historialRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('h-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(historialRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_historial: 'h-1', id_empresa: Equal('emp-2') },
        }),
      );
    });
  });

  describe('update', () => {
    it('throws NotFoundException for a historial of another clinic and does not save', async () => {
      historialRepo.findOne.mockResolvedValue(null);

      await expect(service.update('h-1', { diagnostico: 'X' }, 'emp-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(historialRepo.save).not.toHaveBeenCalled();
    });

    it('cannot move the historial to another clinic via the body', async () => {
      const historial = { id_historial: 'h-1', diagnostico: 'Old', id_empresa: { id_empresa: 'emp-1' } };
      historialRepo.findOne.mockResolvedValue(historial);

      const saved = await service.update(
        'h-1',
        { diagnostico: 'New', id_empresa: { id_empresa: 'emp-other' } } as any,
        'emp-1',
      );

      expect(saved.diagnostico).toBe('New');
      expect(saved.id_empresa).toEqual({ id_empresa: 'emp-1' });
      expect(historialRepo.save).toHaveBeenCalled();
    });

    it('rejects moving to a mascota of another clinic with 404', async () => {
      historialRepo.findOne.mockResolvedValue({ id_historial: 'h-1' });
      mascotaRepo.createQueryBuilder.mockReturnValue(mascotaQuery(null));

      await expect(
        service.update('h-1', { id_mascota: 'm-foreign' }, 'emp-1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(historialRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws NotFoundException for a historial of another clinic and does not remove', async () => {
      historialRepo.findOne.mockResolvedValue(null);

      await expect(service.remove('h-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(historialRepo.remove).not.toHaveBeenCalled();
    });

    it('removes a historial of the caller clinic', async () => {
      const historial = { id_historial: 'h-1' };
      historialRepo.findOne.mockResolvedValue(historial);

      await service.remove('h-1', 'emp-1');

      expect(historialRepo.remove).toHaveBeenCalledWith(historial);
    });
  });

  describe('FindByMascotaId access', () => {
    const mascota = { id_mascota: 'm-1', id_usuario: { id_usuario: 'u-1' } };

    it('lets an owner read historiales of their own mascota', async () => {
      const historiales = [{ id_historial: 'h-1' }];
      mascotaRepo.findOne.mockResolvedValue(mascota);
      historialRepo.find.mockResolvedValue(historiales);

      await expect(
        service.FindByMascotaId('m-1', { userId: 'u-1', rol: 'usuario', empresaId: null }),
      ).resolves.toBe(historiales);
      expect(historialRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id_mascota: Equal('m-1') } }),
      );
    });

    it('answers 404 to another owner without querying historiales', async () => {
      mascotaRepo.findOne.mockResolvedValue(mascota);

      await expect(
        service.FindByMascotaId('m-1', { userId: 'u-2', rol: 'usuario', empresaId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(historialRepo.find).not.toHaveBeenCalled();
    });

    it('limits staff to historiales of their own clinic', async () => {
      const historiales = [{ id_historial: 'h-1' }];
      mascotaRepo.findOne.mockResolvedValue(mascota);
      historialRepo.find.mockImplementation(async ({ where }) =>
        clinicValue(where.id_empresa) === 'emp-1' ? historiales : [],
      );

      await expect(
        service.FindByMascotaId('m-1', { userId: 's-1', rol: 'recepcionista', empresaId: 'emp-1' }),
      ).resolves.toBe(historiales);
      expect(historialRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_mascota: Equal('m-1'), id_empresa: Equal('emp-1') },
        }),
      );
    });

    it('answers 404 when staff ask for a mascota without historiales in their clinic', async () => {
      mascotaRepo.findOne.mockResolvedValue(mascota);
      historialRepo.find.mockResolvedValue([]);

      await expect(
        service.FindByMascotaId('m-1', { userId: 's-1', rol: 'admin', empresaId: 'emp-2' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('answers 404 for an unknown mascota', async () => {
      mascotaRepo.findOne.mockResolvedValue(null);

      await expect(
        service.FindByMascotaId('missing', { userId: 'u-1', rol: 'usuario', empresaId: null }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

describe('Historial DTO clinic scope', () => {
  it.each([
    ['CreateHistorialesMedicoDto', CreateHistorialesMedicoDto],
    ['UpdateHistorialesMedicoDto', UpdateHistorialesMedicoDto],
  ])('%s does not whitelist id_empresa', async (_name, dto) => {
    const errors = await validate(plainToInstance(dto, { id_empresa: 'emp-other' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((e) => e.property)).toContain('id_empresa');
  });
});
