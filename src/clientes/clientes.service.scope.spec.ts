import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Equal, FindOperator } from 'typeorm';
import { ClientesService } from './clientes.service';
import { CreateClienteDto } from './dto/create-cliente.dto';
import { UpdateClienteDto } from './dto/update-cliente.dto';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findOneBy: jest.fn(),
  create: jest.fn((data) => data),
  save: jest.fn(async (data) => data),
  merge: jest.fn((target, data) => Object.assign(target, data)),
  remove: jest.fn(async (entity) => entity),
});

const mockMail = () => ({
  sendWelcomeWithTempPassword: jest.fn(async () => undefined),
});

function clinicValue(condition: unknown): string | null | undefined {
  return condition instanceof FindOperator ? (condition.value as string | null) : undefined;
}

describe('ClientesService clinic scope', () => {
  let clienteRepo: ReturnType<typeof mockRepo>;
  let usuarioRepo: ReturnType<typeof mockRepo>;
  let mail: ReturnType<typeof mockMail>;
  let empresaRepo: ReturnType<typeof mockRepo>;
  let service: ClientesService;

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    clienteRepo = mockRepo();
    usuarioRepo = mockRepo();
    mail = mockMail();
    empresaRepo = mockRepo();
    empresaRepo.findOne.mockResolvedValue({ id_empresa: 'emp-1' });
    service = new ClientesService(
      clienteRepo as any,
      usuarioRepo as any,
      mail as any,
      empresaRepo as any,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  describe('create', () => {
    it('throws ForbiddenException when the caller has no clinic', async () => {
      await expect(
        service.create({ nombre: 'Juan', apellido: 'Pérez' } as any, 'juan@mail.com', null),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(clienteRepo.save).not.toHaveBeenCalled();
    });

    it('uses the JWT clinic and ignores id_empresa smuggled in the body', async () => {
      usuarioRepo.findOne.mockResolvedValue({ id_usuario: 'u-1', email: 'juan@mail.com' });

      const saved = await service.create(
        {
          nombre: 'Juan',
          apellido: 'Pérez',
          id_empresa: { id_empresa: 'emp-other' },
        } as any,
        'juan@mail.com',
        'emp-1',
      );

      expect(clienteRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          id_empresa: { id_empresa: 'emp-1' },
          id_usuario: expect.objectContaining({ id_usuario: 'u-1' }),
        }),
      );
      expect(saved.id_empresa).toEqual({ id_empresa: 'emp-1' });
    });
  });

  describe('findAll', () => {
    it('filters by the caller clinic using Equal', async () => {
      await service.findAll('emp-1');

      expect(clienteRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id_empresa: Equal('emp-1') } }),
      );
    });

    it('keeps the clinic filter when the caller has no clinic', async () => {
      await service.findAll(null as any);

      const where = clienteRepo.find.mock.calls[0][0].where;
      expect(where.id_empresa).toBeInstanceOf(FindOperator);
      expect(where.id_empresa.value).toBeNull();
    });
  });

  describe('findOne', () => {
    it('returns a cliente of the caller clinic', async () => {
      const cliente = { id_cliente: 'c-1', id_empresa: { id_empresa: 'emp-1' } };
      clienteRepo.findOne.mockImplementation(async ({ where }) =>
        where.id_cliente === 'c-1' && clinicValue(where.id_empresa) === 'emp-1' ? cliente : null,
      );

      await expect(service.findOne('c-1', 'emp-1')).resolves.toBe(cliente);
    });

    it('throws NotFoundException for a cliente of another clinic', async () => {
      clienteRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne('c-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(clienteRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_cliente: 'c-1', id_empresa: Equal('emp-2') },
        }),
      );
    });
  });

  describe('update', () => {
    it('throws NotFoundException for a cliente of another clinic and does not save', async () => {
      clienteRepo.findOne.mockResolvedValue(null);

      await expect(service.update('c-1', { nombre: 'X' }, 'emp-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(clienteRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_cliente: 'c-1', id_empresa: Equal('emp-2') },
        }),
      );
      expect(clienteRepo.save).not.toHaveBeenCalled();
    });

    it('updates a cliente of the caller clinic without accepting a body clinic', async () => {
      const cliente = { id_cliente: 'c-1', nombre: 'Old', id_empresa: { id_empresa: 'emp-1' } };
      clienteRepo.findOne.mockResolvedValue(cliente);

      const saved = await service.update(
        'c-1',
        { nombre: 'New', id_empresa: { id_empresa: 'emp-other' } } as any,
        'emp-1',
      );

      expect(saved.nombre).toBe('New');
      expect(saved.id_empresa).toEqual({ id_empresa: 'emp-1' });
      expect(clienteRepo.save).toHaveBeenCalled();
    });

    it('keeps the linked usuario when the body tries to re-point it', async () => {
      const cliente = {
        id_cliente: 'c-1',
        nombre: 'Old',
        id_usuario: { id_usuario: 'u-owner' },
        id_empresa: { id_empresa: 'emp-1' },
      };
      clienteRepo.findOne.mockResolvedValue(cliente);

      const saved = await service.update(
        'c-1',
        { nombre: 'New', id_usuario: { id_usuario: 'u-other' } } as any,
        'emp-1',
      );

      expect(saved.nombre).toBe('New');
      expect(saved.id_usuario).toEqual({ id_usuario: 'u-owner' });
    });
  });

  describe('remove', () => {
    it('throws NotFoundException for a cliente of another clinic and does not remove', async () => {
      clienteRepo.findOne.mockResolvedValue(null);

      await expect(service.remove('c-1', 'emp-2')).rejects.toBeInstanceOf(NotFoundException);
      expect(clienteRepo.remove).not.toHaveBeenCalled();
    });

    it('removes a cliente of the caller clinic', async () => {
      const cliente = { id_cliente: 'c-1' };
      clienteRepo.findOne.mockResolvedValue(cliente);

      await service.remove('c-1', 'emp-1');

      expect(clienteRepo.remove).toHaveBeenCalledWith(cliente);
    });
  });

  describe('obtenerMascotasPorCliente', () => {
    it('throws NotFoundException for a cliente of another clinic', async () => {
      clienteRepo.findOne.mockResolvedValue(null);

      await expect(service.obtenerMascotasPorCliente('c-1', 'emp-2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(clienteRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id_cliente: 'c-1', id_empresa: Equal('emp-2') },
        }),
      );
    });

    it('returns the mascotas of a cliente of the caller clinic', async () => {
      const mascotas = [{ id_mascota: 'm-1' }];
      clienteRepo.findOne.mockResolvedValue({ id_usuario: { mascotas } });

      await expect(service.obtenerMascotasPorCliente('c-1', 'emp-1')).resolves.toBe(mascotas);
    });
  });

  describe('FindByEmail', () => {
    it('answers 404 when the URL clinic does not match the JWT clinic', async () => {
      await expect(service.FindByEmail('juan@mail.com', 'emp-2', 'emp-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(clienteRepo.findOne).not.toHaveBeenCalled();
    });

    it('serves the caller clinic and ignores a matching URL clinic', async () => {
      const cliente = { id_cliente: 'c-1' };
      usuarioRepo.findOne.mockResolvedValue({ id_usuario: 'u-1' });
      clienteRepo.findOne.mockResolvedValue(cliente);

      await expect(service.FindByEmail('juan@mail.com', 'emp-1', 'emp-1')).resolves.toBe(cliente);
      expect(clienteRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id_usuario: { id_usuario: 'u-1' }, id_empresa: { id_empresa: 'emp-1' } } }),
      );
    });
  });
});

describe('Cliente DTO clinic scope', () => {
  it.each([
    ['CreateClienteDto', CreateClienteDto],
    ['UpdateClienteDto', UpdateClienteDto],
  ])('%s does not whitelist id_empresa', async (_name, dto) => {
    const errors = await validate(plainToInstance(dto, { id_empresa: 'emp-other' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.map((e) => e.property)).toContain('id_empresa');
  });
});
