import { wildcardMatch } from "@/utils";
import { MESSAGE } from "@rbac/constants";
import type { PermissionType } from "./type";

type UserType = {
  policies: Set<string>;
  roles: Set<string>;
  permissions_boundary_policies: Set<string>;
};

export class LocalAdapter {
  private effective?: Set<string>;
  private user: UserType = {
    roles: new Set<string>(),
    policies: new Set<string>(),
    permissions_boundary_policies: new Set<string>(),
  };
  private policies = new Map<string, Set<string>>();
  private roles = new Map<string, Set<string>>();

  // Policy =====================================================================
  createPolicy(name: string): string {
    if (!name) return MESSAGE.failed;
    if (this.policies.has(name)) return MESSAGE.nochange;
    this.policies.set(name, new Set<string>());
    return MESSAGE.success;
  }

  deletePolicy(name: string): string {
    if (!name) return MESSAGE.failed;
    if (!this.policies.has(name)) return MESSAGE.nochange;
    this.policies.delete(name);
    return MESSAGE.success;
  }

  attachPermissions(
    policyName: string,
    permissions: PermissionType[] | string[]
  ): string {
    if (!policyName || !permissions.length) return MESSAGE.failed;
    if (!this.policies.has(policyName)) MESSAGE.failed;
    for (const permission of permissions) {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;
      if (!key || key == ":") continue;
      this.policies.get(policyName)?.add(key);
    }

    return MESSAGE.success;
  }

  revokePermissions(
    policyName: string,
    permissions: PermissionType[] | string[]
  ): string {
    if (!policyName || !permissions.length) return MESSAGE.failed;
    if (!this.policies.has(policyName)) MESSAGE.failed;
    for (const permission of permissions) {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;
      if (!key || key == ":") continue;
      this.policies.get(policyName)?.delete(key);
    }
    return MESSAGE.success;
  }

  listPolicyPermissions(policyName: string): string[] {
    return [...(this.policies.get(policyName) ?? [])];
  }

  // Role =====================================================================
  createRole(name: string): string {
    if (!name) return MESSAGE.failed;
    if (this.roles.has(name)) return MESSAGE.nochange;
    this.roles.set(name, new Set<string>());
    return MESSAGE.success;
  }

  deleteRole(name: string): string {
    if (!name) return MESSAGE.failed;
    if (!this.roles.has(name)) return MESSAGE.nochange;
    this.roles.delete(name);
    return MESSAGE.success;
  }

  attachPoliciesToRole(roleName: string, policies: string[]): string {
    if (!roleName || !policies.length) return MESSAGE.failed;
    if (!this.roles.has(roleName)) return MESSAGE.failed;
    for (const policy of policies) {
      if (!policy) continue;
      if (!this.policies.has(policy))
        throw new Error("One or more policies do not exist");
      this.roles.get(roleName)?.add(policy);
    }

    return MESSAGE.success;
  }

  removePoliciesFromRole(roleName: string, policies: string[]): string {
    if (!roleName || !policies.length) return MESSAGE.failed;
    if (!this.roles.has(roleName)) return MESSAGE.failed;
    for (const policy of policies) {
      if (!policy) continue;
      this.roles.get(roleName)?.delete(policy);
    }

    return MESSAGE.success;
  }

  listRolePolicies(roleName: string): string[] {
    return [...(this.roles.get(roleName) ?? [])];
  }

  // User =====================================================================
  attachRolesToUser(roles: string[]): string {
    if (!roles.length) return MESSAGE.failed;
    for (const role of roles) {
      if (!role) continue;
      if (!this.roles.has(role))
        throw new Error("One or more roles do not exist");
      this.user.roles.add(role);
    }
    return MESSAGE.success;
  }

  attachPoliciesToUser(policies: string[]): string {
    if (!policies.length) return MESSAGE.failed;
    for (const policy of policies) {
      if (!policy) continue;
      if (!this.policies.has(policy))
        throw new Error("One or more policies do not exist");
      this.user.policies.add(policy);
    }
    return MESSAGE.success;
  }

  removeRolesFromUser(roles: string[]) {
    if (!roles.length) return MESSAGE.failed;
    for (const role of roles) {
      if (!role) continue;
      this.user.roles.delete(role);
    }
    return MESSAGE.success;
  }

  removePoliciesFromUser(policies: string[]): string {
    if (!policies.length) return MESSAGE.failed;
    for (const policy of policies) {
      if (!policy) continue;
      this.user.policies.delete(policy);
    }
    return MESSAGE.success;
  }

  listUserPolicies(): string[] {
    return [...(this.user.policies ?? [])];
  }

  listUserRoles(): string[] {
    return [...(this.user.roles ?? [])];
  }

  private getAllPermissions() {
    if (this.effective) return this.effective;
    const unique_permissions = new Set<string>();
    const add = (policy?: string | null) => {
      if (policy)
        for (const x of this.policies.get(policy) ?? [])
          unique_permissions.add(x);
    };
    this.user.policies.forEach((p) => add(p));
    for (const role of this.user.roles) {
      if (role) for (const policy of this.roles.get(role) ?? []) add(policy);
    }
    return (this.effective = unique_permissions);
  }

  hasPermission(permission: string | PermissionType): boolean {
    const key =
      typeof permission === "string"
        ? permission
        : `${permission.resource}:${permission.action}`;
    const unique_permissions = this.getAllPermissions();
    return unique_permissions.has(key);
  }

  hasBulkPermissions(permissions: PermissionType[] | string[]) {
    if (!permissions.length) return false;
    const unique_permissions = this.getAllPermissions();
    return permissions.every((permission) => {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;
      return unique_permissions.has(key);
    });
  }

  hasPermissionsByPattern(
    pattern: string,
    options?: {
      enableCaseInsensitive?: boolean;
    }
  ): boolean {
    if (!pattern) return false;
    const unique_permissions = this.getAllPermissions();
    for (const permission of unique_permissions) {
      if (
        wildcardMatch(
          permission,
          pattern,
          options?.enableCaseInsensitive ?? false
        )
      )
        return true;
    }

    return false;
  }

  listUserPermissionsByPattern(
    pattern: string,
    options?: {
      enableCaseInsensitive?: boolean;
    }
  ): string[] {
    if (!pattern) return [];
    const matched_permissions: string[] = [];
    const unique_permissions = this.getAllPermissions();
    for (const permission of unique_permissions) {
      if (
        wildcardMatch(
          permission,
          pattern,
          options?.enableCaseInsensitive ?? false
        )
      )
        matched_permissions.push(permission);
    }

    return matched_permissions;
  }

  getHasPermissions(permissions: Array<string | PermissionType>) {
    const matched_permissions: string[] = [];
    const unique_permissions = this.getAllPermissions();
    for (const permission of permissions) {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;
      if (unique_permissions.has(key)) matched_permissions.push(key);
    }

    return matched_permissions;
  }
}
