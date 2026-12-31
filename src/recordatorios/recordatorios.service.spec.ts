import { NotFoundException } from '@nestjs/common';
import { RecordatoriosService } from './recordatorios.service';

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

describe('RecordatoriosService relation ids', () => {
  it('create looks up the clinic mascota and stores it by relation', async () => {
    const recordatorioRepo = mockRepo();
    const mascotaRepo = { ...mockRepo(), createQueryBuilder: jest.fn() };
    mascotaRepo.createQueryBuilder.mockReturnValue(mascotaQuery({ id_mascota: 'm-1' }));
    const service = new RecordatoriosService(recordatorioRepo as any, mascotaRepo as any);

    await service.create({ id_mascota: 'm-1' } as any, 'emp-1');

    expect(mascotaRepo.createQueryBuilder).toHaveBeenCalledWith('mascota');
    expect(recordatorioRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ id_mascota: { id_mascota: 'm-1' } }),
    );
  });

  it('create throws NotFoundException when the mascota does not exist in the clinic', async () => {
    const mascotaRepo = { ...mockRepo(), createQueryBuilder: jest.fn() };
    mascotaRepo.createQueryBuilder.mockReturnValue(mascotaQuery(null));
    const service = new RecordatoriosService(mockRepo() as any, mascotaRepo as any);

    await expect(service.create({ id_mascota: 'missing' } as any, 'emp-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
