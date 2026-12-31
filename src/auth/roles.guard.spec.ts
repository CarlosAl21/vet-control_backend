import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { Roles } from './decorators/roles.decorator';
import { Role } from './enums/role.enum';

class TestController {
  noRoles() {}

  @Roles(Role.ADMIN, Role.VETERINARIO)
  staffOnly() {}

  @Roles(Role.ADMIN)
  adminOnly() {}
}

function contextFor(handler: Function, rol: string): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => TestController,
    switchToHttp: () => ({ getRequest: () => ({ user: { rol } }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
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

  it('denies a handler without @Roles metadata (fail closed)', async () => {
    const handler = TestController.prototype.noRoles;

    await expect(guard.canActivate(contextFor(handler, Role.ADMIN))).resolves.toBe(
      false,
    );
  });

  it('allows the roles listed in @Roles', async () => {
    const handler = TestController.prototype.staffOnly;

    await expect(guard.canActivate(contextFor(handler, Role.ADMIN))).resolves.toBe(
      true,
    );
    await expect(
      guard.canActivate(contextFor(handler, Role.VETERINARIO)),
    ).resolves.toBe(true);
  });

  it('denies roles not listed in @Roles', async () => {
    await expect(
      guard.canActivate(contextFor(TestController.prototype.staffOnly, Role.RECEPCIONISTA)),
    ).resolves.toBe(false);
    await expect(
      guard.canActivate(contextFor(TestController.prototype.staffOnly, Role.USUARIO)),
    ).resolves.toBe(false);
    await expect(
      guard.canActivate(contextFor(TestController.prototype.adminOnly, Role.VETERINARIO)),
    ).resolves.toBe(false);
  });

  it('denies when the JWT guard rejects the request', async () => {
    parentCanActivate.mockResolvedValue(false);

    await expect(
      guard.canActivate(contextFor(TestController.prototype.adminOnly, Role.ADMIN)),
    ).resolves.toBe(false);
  });
});
