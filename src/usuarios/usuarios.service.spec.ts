import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from 'src/auth/enums/role.enum';
import { Requester } from 'src/auth/user-access';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Equal, getMetadataArgsStorage, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { UsuariosService } from './usuarios.service';
import { Usuario } from './entities/usuario.entity';
import { UpdateUsuarioDto } from './dto/update-usuario.dto';

function reachQuery(count: number) {
  const qb: any = {
    leftJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(count),
  };
  return qb;
}

describe('UsuariosService token revocation', () => {
  let repository: {
    findOne: jest.Mock;
    findOneBy: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    increment: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let service: UsuariosService;

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    repository = {
      createQueryBuilder: jest.fn(() => reachQuery(1)),
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn().mockImplementation(async (u) => u),
      update: jest.fn().mockResolvedValue(undefined),
      increment: jest.fn().mockResolvedValue(undefined),
    };
    service = new UsuariosService(
      repository as unknown as Repository<Usuario>,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('incrementTokenVersion increments token_version by one', async () => {
    await service.incrementTokenVersion('user-1');

    expect(repository.increment).toHaveBeenCalledWith(
      { id_usuario: 'user-1' },
      'token_version',
      1,
    );
  });

  it('getTokenVersion returns the stored version or null', async () => {
    repository.findOne.mockResolvedValueOnce({ token_version: 5 });
    await expect(service.getTokenVersion('user-1')).resolves.toBe(5);

    repository.findOne.mockResolvedValueOnce(null);
    await expect(service.getTokenVersion('missing')).resolves.toBeNull();
  });

  it('resetPasswordWithToken revokes existing sessions', async () => {
    repository.findOne.mockResolvedValue({
      id_usuario: 'user-1',
      contraseña: 'old-hash',
      resetPasswordToken: 'token',
      resetPasswordExpires: new Date(Date.now() + 60_000),
    });

    await expect(
      service.resetPasswordWithToken('token', 'NewPassword123'),
    ).resolves.toBe(true);
    expect(repository.increment).toHaveBeenCalledWith(
      { id_usuario: 'user-1' },
      'token_version',
      1,
    );
  });

  it('update revokes existing sessions when the password changes', async () => {
    const currentHash = await bcrypt.hash('OldPassword123', 4);
    repository.findOneBy.mockResolvedValue({ id_usuario: 'user-1' });
    repository.findOne
      .mockResolvedValueOnce({ id_usuario: 'user-1', contraseña: currentHash })
      .mockResolvedValueOnce({ id_usuario: 'user-1' });

    await service.update(
      'user-1',
      {
        contraseña: 'NewPassword123',
        currentPassword: 'OldPassword123',
      },
      { userId: 'user-1', rol: Role.USUARIO, empresaId: 'emp-1' },
    );

    expect(repository.increment).toHaveBeenCalledWith(
      { id_usuario: 'user-1' },
      'token_version',
      1,
    );
  });

  it('update does not revoke sessions when the password is unchanged', async () => {
    repository.findOneBy.mockResolvedValue({ id_usuario: 'user-1' });
    repository.findOne.mockResolvedValue({ id_usuario: 'user-1' });

    await service.update('user-1', { nombre: 'Ana' }, { userId: 'user-1', rol: Role.USUARIO, empresaId: 'emp-1' });

    expect(repository.increment).not.toHaveBeenCalled();
  });

  it('update lets another user (admin) change a password without currentPassword', async () => {
    repository.findOneBy.mockResolvedValue({
      id_usuario: 'user-1',
      contraseña: 'old-hash',
    });
    repository.findOne.mockResolvedValue({ id_usuario: 'user-1' });

    await service.update('user-1', { contraseña: 'NewPassword123' }, { userId: 'admin-1', rol: Role.ADMIN, empresaId: 'emp-1' });

    const [, updateData] = repository.update.mock.calls[0];
    expect(await bcrypt.compare('NewPassword123', updateData.contraseña)).toBe(true);
    expect(repository.increment).toHaveBeenCalled();
  });

  it('update requires currentPassword when users change their own password', async () => {
    repository.findOneBy.mockResolvedValue({
      id_usuario: 'user-1',
      contraseña: 'old-hash',
    });

    await expect(
      service.update('user-1', { contraseña: 'NewPassword123' }, { userId: 'user-1', rol: Role.USUARIO, empresaId: 'emp-1' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('update returns 404 when the stored password hash is missing', async () => {
    repository.findOneBy.mockResolvedValue({ id_usuario: 'user-1' });
    repository.findOne.mockResolvedValueOnce(null);

    await expect(
      service.update('user-1', { contraseña: 'NewPassword123', currentPassword: 'OldPassword123' }, { userId: 'user-1', rol: Role.USUARIO, empresaId: 'emp-1' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('update returns 404 when the updated user cannot be read back', async () => {
    const currentHash = await bcrypt.hash('OldPassword123', 4);
    repository.findOneBy.mockResolvedValue({ id_usuario: 'user-1' });
    repository.findOne
      .mockResolvedValueOnce({ id_usuario: 'user-1', contraseña: currentHash })
      .mockResolvedValueOnce(null);

    await expect(
      service.update('user-1', { contraseña: 'NewPassword123', currentPassword: 'OldPassword123' }, { userId: 'user-1', rol: Role.USUARIO, empresaId: 'emp-1' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('UpdateUsuarioDto treats currentPassword as optional', async () => {
    const errors = await validate(plainToInstance(UpdateUsuarioDto, {}));
    expect(errors.map((e) => e.property)).toEqual([]);
  });

  it('findAll filters by empresa FK using Equal so the uuid is bound as a scalar', async () => {
    (repository as any).find = jest.fn().mockResolvedValue([]);

    await service.findAll('empresa-1');

    expect((repository as any).find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id_empresa: Equal('empresa-1') } }),
    );
  });

  describe('create relation ids', () => {
    const dto = {
      nombre: 'Ana',
      apellido: 'Lopez',
      email: 'ana@mail.com',
      telefono: '0987654321',
      direccion: 'Quito',
      contraseña: 'Secret123',
    };
    let manager: { findOne: jest.Mock };

    beforeEach(() => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      manager = { findOne: jest.fn() };
      (repository as any).manager = manager;
      (repository as any).create = jest.fn((data) => data);
      repository.findOne.mockResolvedValue(null);
    });

    it('looks up the empresa by its plain string id', async () => {
      manager.findOne.mockResolvedValue({ id_empresa: 'e-1' });

      await service.create({ ...dto, id_empresa: 'e-1' });

      expect(manager.findOne).toHaveBeenCalledWith('Empresa', { where: { id_empresa: 'e-1' } });
    });

    it('does not return the password hash', async () => {
      const result = await service.create(dto);

      expect(result).not.toHaveProperty('contraseña');
      expect(result).toMatchObject({ email: 'ana@mail.com' });
    });

    it('does not log the creation DTO (plaintext password and PII)', async () => {
      (console.log as jest.Mock).mockClear();

      await service.create(dto);

      expect(console.log).not.toHaveBeenCalled();
    });

    it('throws NotFoundException when the empresa does not exist', async () => {
      manager.findOne.mockResolvedValue(null);

      await expect(service.create({ ...dto, id_empresa: 'missing' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('sensitive columns', () => {
    it.each(['contraseña', 'resetPasswordToken', 'resetPasswordExpires'])(
      '%s is excluded from default selects',
      (propertyName) => {
        const column = getMetadataArgsStorage().columns.find(
          (c) => c.target === Usuario && c.propertyName === propertyName,
        );
        expect(column?.options.select).toBe(false);
      },
    );
  });

  describe('validateUser', () => {
    it('returns the user without the password hash when credentials match', async () => {
      const hash = await bcrypt.hash('Secret123', 4);
      repository.findOne
        .mockResolvedValueOnce({ id_usuario: 'user-1', contraseña: hash })
        .mockResolvedValueOnce({ id_usuario: 'user-1', email: 'ana@mail.com' });

      const user = await service.validateUser('ana@mail.com', 'Secret123');

      expect(user).toEqual({ id_usuario: 'user-1', email: 'ana@mail.com' });
      expect(repository.findOne).toHaveBeenNthCalledWith(1, {
        where: { email: 'ana@mail.com' },
        select: { id_usuario: true, contraseña: true },
      });
    });

    it('returns null when the password is wrong', async () => {
      const hash = await bcrypt.hash('Secret123', 4);
      repository.findOne.mockResolvedValueOnce({ id_usuario: 'user-1', contraseña: hash });

      expect(await service.validateUser('ana@mail.com', 'wrong')).toBeNull();
      expect(repository.findOne).toHaveBeenCalledTimes(1);
    });

    it('returns null when the email does not exist', async () => {
      repository.findOne.mockResolvedValueOnce(null);

      expect(await service.validateUser('nobody@mail.com', 'Secret123')).toBeNull();
    });
  });
});

describe('UsuariosService read and update access', () => {
  let repository: {
    findOne: jest.Mock;
    findOneBy: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    increment: jest.Mock;
    delete: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let service: UsuariosService;
  let reach: ReturnType<typeof reachQuery>;

  const self: Requester = { userId: 'user-1', rol: Role.USUARIO, empresaId: 'emp-1' };
  const admin: Requester = { userId: 'admin-1', rol: Role.ADMIN, empresaId: 'emp-1' };

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    reach = reachQuery(1);
    repository = {
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn().mockImplementation(async (u) => u),
      update: jest.fn().mockResolvedValue(undefined),
      increment: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(() => reach),
    };
    service = new UsuariosService(repository as unknown as Repository<Usuario>);
  });

  afterEach(() => jest.restoreAllMocks());

  it('lets a usuario read their own record without the password', async () => {
    repository.findOne.mockResolvedValue({
      id_usuario: 'user-1',
      nombre: 'Ana',
      contraseña: 'hash',
    });

    const result = await service.findOne('user-1', self);

    expect(result).toEqual({ id_usuario: 'user-1', nombre: 'Ana' });
  });

  it('hides another user from a plain usuario', async () => {
    repository.findOne.mockResolvedValue({ id_usuario: 'user-2', nombre: 'Luis' });

    await expect(service.findOne('user-2', self)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lets an admin read another user', async () => {
    repository.findOne.mockResolvedValue({ id_usuario: 'user-2', nombre: 'Luis' });

    const result = await service.findOne('user-2', admin);

    expect(result).toEqual({ id_usuario: 'user-2', nombre: 'Luis' });
  });

  it('lets a usuario update their own profile fields', async () => {
    repository.findOneBy.mockResolvedValue({ id_usuario: 'user-1' });
    repository.findOne.mockResolvedValue({ id_usuario: 'user-1' });

    await service.update('user-1', { nombre: 'Ana María' }, self);

    expect(repository.update).toHaveBeenCalledWith('user-1', { nombre: 'Ana María' });
  });

  it('refuses a rol or empresa change from a non-admin, even on the own record', async () => {
    repository.findOneBy.mockResolvedValue({ id_usuario: 'user-1' });

    await expect(service.update('user-1', { rol: Role.ADMIN }, self)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.update('user-1', { id_empresa: 'emp-2' }, self),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('hides another user from a non-admin update', async () => {
    repository.findOneBy.mockResolvedValue({ id_usuario: 'user-2' });

    await expect(service.update('user-2', { nombre: 'X' }, self)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  describe('admin reach is limited to the admin clinic', () => {
    it('answers 404 when an admin reads a user outside the clinic', async () => {
      reach.getCount.mockResolvedValue(0);
      repository.findOne.mockResolvedValue({ id_usuario: 'user-2' });

      await expect(service.findOne('user-2', admin)).rejects.toBeInstanceOf(NotFoundException);
      expect(reach.andWhere).toHaveBeenCalledWith(expect.stringContaining(':empresaId'), {
        empresaId: 'emp-1',
      });
    });

    it('answers 404 when an admin updates a user outside the clinic and does not write', async () => {
      reach.getCount.mockResolvedValue(0);
      repository.findOneBy.mockResolvedValue({ id_usuario: 'user-2' });

      await expect(
        service.update('user-2', { contraseña: 'NewPassword123' }, admin),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.update).not.toHaveBeenCalled();
      expect(repository.increment).not.toHaveBeenCalled();
    });

    it('answers 404 when an admin deletes a user outside the clinic and does not delete', async () => {
      reach.getCount.mockResolvedValue(0);
      repository.findOneBy.mockResolvedValue({ id_usuario: 'user-2' });

      await expect(service.remove('user-2', admin)).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('deletes a user inside the clinic', async () => {
      repository.findOneBy.mockResolvedValue({ id_usuario: 'user-2' });

      await service.remove('user-2', admin);

      expect(repository.delete).toHaveBeenCalledWith('user-2');
    });

    it('answers 404 for an admin with no clinic on any other user', async () => {
      const noClinic: Requester = { userId: 'admin-2', rol: Role.ADMIN, empresaId: null };
      repository.findOne.mockResolvedValue({ id_usuario: 'user-2' });
      repository.findOneBy.mockResolvedValue({ id_usuario: 'user-2' });

      await expect(service.findOne('user-2', noClinic)).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.update('user-2', { nombre: 'X' }, noClinic)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(service.remove('user-2', noClinic)).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.update).not.toHaveBeenCalled();
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('does not check clinic reach for the own record', async () => {
      repository.findOne.mockResolvedValue({ id_usuario: 'user-1', nombre: 'Ana' });

      await service.findOne('user-1', self);

      expect(repository.createQueryBuilder).not.toHaveBeenCalled();
    });
  });
});
