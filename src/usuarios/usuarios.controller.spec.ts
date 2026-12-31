import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from 'src/auth/decorators/roles.decorator';
import { Role } from 'src/auth/enums/role.enum';
import { RolesGuard } from 'src/auth/roles.guard';
import { UsuariosController } from './usuarios.controller';

describe('UsuariosController role metadata', () => {
  const reflector = new Reflector();
  const allRoles = [
    Role.ADMIN,
    Role.VETERINARIO,
    Role.RECEPCIONISTA,
    Role.USUARIO,
  ];

  it.each(['findOne', 'update'] as const)(
    'declares @Roles for %s so RolesGuard admits any authenticated user',
    (method) => {
      const handler = UsuariosController.prototype[method];

      expect(
        reflector.getAllAndOverride<Role[]>(ROLES_KEY, [handler, UsuariosController]),
      ).toEqual(expect.arrayContaining(allRoles));
      expect(
        reflector.getAllAndOverride<Role[]>(ROLES_KEY, [handler, UsuariosController]),
      ).toHaveLength(allRoles.length);
    },
  );

  describe('RolesGuard on the real handlers', () => {
    let guard: RolesGuard;
    let parentCanActivate: jest.SpyInstance;

    beforeEach(() => {
      const parentPrototype = Object.getPrototypeOf(RolesGuard.prototype) as any;
      parentCanActivate = jest
        .spyOn(parentPrototype, 'canActivate')
        .mockResolvedValue(true);
      guard = new RolesGuard(new Reflector());
    });

    afterEach(() => jest.restoreAllMocks());

    function contextFor(handler: Function, rol: string): ExecutionContext {
      return {
        getHandler: () => handler,
        getClass: () => UsuariosController,
        switchToHttp: () => ({ getRequest: () => ({ user: { rol } }) }),
      } as unknown as ExecutionContext;
    }

    it.each(['findOne', 'update'] as const)(
      'admits each authenticated role on %s and still rejects unauthenticated requests',
      async (method) => {
        const handler = UsuariosController.prototype[method];

        for (const rol of allRoles) {
          await expect(guard.canActivate(contextFor(handler, rol))).resolves.toBe(
            true,
          );
        }

        parentCanActivate.mockResolvedValue(false);
        await expect(
          guard.canActivate(contextFor(handler, Role.ADMIN)),
        ).resolves.toBe(false);
      },
    );
  });
});
