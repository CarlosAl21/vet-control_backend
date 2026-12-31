import { NotFoundException } from '@nestjs/common';
import { HistorialesMedicosService } from './historiales_medicos.service';

const mockRepo = () => ({
  findOne: jest.fn(),
  create: jest.fn((data) => data),
  save: jest.fn(async (data) => data),
  merge: jest.fn((target, data) => Object.assign(target, data)),
});

const mascotaQuery = (result: unknown) => ({
  innerJoin: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  getOne: jest.fn().mockResolvedValue(result),
});

describe('HistorialesMedicosService relation ids', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  const build = (historialRepo: any, mascotaRepo: any) =>
    new HistorialesMedicosService(historialRepo, mockRepo() as any, {} as any, mascotaRepo);

  it('create looks up the clinic mascota and stores the JWT empresa', async () => {
    const historialRepo = mockRepo();
    const mascotaRepo = { ...mockRepo(), createQueryBuilder: jest.fn() };
    mascotaRepo.createQueryBuilder.mockReturnValue(mascotaQuery({ id_mascota: 'm-1' }));

    await build(historialRepo, mascotaRepo).create(
      { diagnostico: 'ok', id_mascota: 'm-1' } as any,
      'e-1',
    );

    expect(mascotaRepo.createQueryBuilder).toHaveBeenCalledWith('mascota');
    expect(historialRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        id_mascota: { id_mascota: 'm-1' },
        id_empresa: { id_empresa: 'e-1' },
      }),
    );
  });

  it('create throws NotFoundException when the mascota does not exist in the clinic', async () => {
    const mascotaRepo = { ...mockRepo(), createQueryBuilder: jest.fn() };
    mascotaRepo.createQueryBuilder.mockReturnValue(mascotaQuery(null));

    await expect(
      build(mockRepo(), mascotaRepo).create({ id_mascota: 'x' } as any, 'e-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
