import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { Permission } from './permission.enum';

describe('PermissionsGuard', () => {
  let guard: PermissionsGuard;
  let reflector: Reflector;

  const buildContext = (permissions: Permission[]): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { userId: 'u1', role: 'STUDENT', permissions } }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new PermissionsGuard(reflector);
  });

  it('allows the request when no permission is required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(buildContext([]))).toBe(true);
  });

  it('allows the request when the user has the required permission', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([Permission.READ]);
    expect(guard.canActivate(buildContext([Permission.READ]))).toBe(true);
  });

  it('throws ForbiddenException (403) when the user lacks the required permission', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([Permission.ADD]);
    expect(() => guard.canActivate(buildContext([Permission.READ]))).toThrow(
      ForbiddenException,
    );
  });

  it('throws ForbiddenException when only some required permissions are present', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([Permission.READ, Permission.DELETE]);
    expect(() => guard.canActivate(buildContext([Permission.READ]))).toThrow(
      ForbiddenException,
    );
  });
});
