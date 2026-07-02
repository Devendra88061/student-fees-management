/**
 * Permission codes as required by the assignment:
 * 101 = Read
 * 102 = Add
 * 103 = Modify
 * 104 = Delete
 */
export enum Permission {
  READ = 101,
  ADD = 102,
  MODIFY = 103,
  DELETE = 104,
}

export enum Role {
  ADMIN = 'ADMIN',
  STUDENT = 'STUDENT',
}

/**
 * Default permission sets per role.
 * Admin can do everything. Student can only read (view payments/receipts).
 */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  [Role.ADMIN]: [Permission.READ, Permission.ADD, Permission.MODIFY, Permission.DELETE],
  [Role.STUDENT]: [Permission.READ],
};
