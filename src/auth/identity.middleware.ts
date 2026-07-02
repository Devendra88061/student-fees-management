import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { Permission, ROLE_PERMISSIONS, Role } from './permission.enum';

export interface AuthUser {
  userId: string;
  role: Role;
  permissions: Permission[];
}

declare module 'express' {
  interface Request {
    user?: AuthUser;
  }
}

/**
 * In a production system this middleware would verify a JWT and decode the
 * user's identity/role/permissions from it. Since no auth provider was
 * specified for this assignment, identity is simulated via headers so the
 * RBAC logic can be exercised end-to-end:
 *
 *   x-user-id      -> the student's id (required for STUDENT role)
 *   x-role         -> ADMIN | STUDENT (defaults to STUDENT)
 *   x-permissions  -> optional comma separated override, e.g. "101,102"
 *
 * Swap this middleware for real JWT verification without touching the
 * guard or controllers.
 */
@Injectable()
export class IdentityMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const role = (req.header('x-role') as Role) || Role.STUDENT;
    const userId = req.header('x-user-id') || 'anonymous';
    const permissionsHeader = req.header('x-permissions');

    const permissions = permissionsHeader
      ? permissionsHeader
          .split(',')
          .map((p) => parseInt(p.trim(), 10))
          .filter((p) => !isNaN(p))
      : ROLE_PERMISSIONS[role] || [];

    req.user = { userId, role, permissions };
    next();
  }
}
