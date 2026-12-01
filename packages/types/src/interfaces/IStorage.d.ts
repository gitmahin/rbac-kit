export type PatternMatcherType = {
  pattern?: string;
  enableCaseInsensitive?: boolean;
};

export type AddRoleOptionsType = {
  extends?: string[];
} & PatternMatcherType;

export type HasPermissionByPatternOptionsType = {
  enableCaseInsensitive?: boolean;
  get_matched_permissions?: boolean;
};

export interface IStorage {
  /**
   * Only create role. Can inherits permissions from other roles
   * Supports get permissions pattern matching.
   * Supports case insensitive for pattern matching
   */
  addRole(role: string, options?: AddRoleOptionsType): string | Promise<string>;

  //   Add permissions to the existed role.
  // If role not exists, create and then add permissions
  addMPermissions(
    role: string,
    permissions: string[]
  ): string | Promise<string>;

  // Add permission to the existed role.
  // If role not exists, create and then add permission
  addPermission(role: string, permission: string): string | Promise<string>;

  /**
   * Can extend permissions from many roles to many roles
   * Supports pattern matching
   * Support case insensitive
   */
  extendPermissions({
    extend_from,
    extend_to,
    pattern,
    enableCaseInsensitive,
  }: {
    extend_from: string[];
    extend_to: string[];
  } & PatternMatcherType): string | Promise<string>;

  hasRole(role: string): boolean | Promise<boolean>;
  getPermissions(role: string): string[] | undefined | Promise<string[]>;
  hasPermission(role: string, permission: string): boolean | Promise<boolean>;

  /**
   * Supports pattern matching membership check
   * You can also get pattern matched permissions
   */
  hasPermissionByPattern(
    role: string,
    pattern: string,
    options?: HasPermissionByPatternOptionsType
  ): boolean | Promise<boolean | string[]> | string[];
  // Performs AND Operation
  hasBulkPermissions(
    role: string,
    permissions: string[]
  ): boolean | Promise<boolean>;
  getHasPermissions(
    role: string,
    permissions: string[],
    output: "number" | "string"
  ): string[] | Promise<string[] | number[]> | number[];
  removePermissions(
    role: string,
    permissions: string[]
  ): Promise<string> | string;
  deleteRole(role: string): Promise<string> | string;
  getRoles(): string[] | Promise<string[]>;
}
