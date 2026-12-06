import { wildcardMatch } from "@/utils";
import { MESSAGE } from "@rbac/constants";
import type {
  IRepository,
  PermissionType,
  SystemPermissionType,
} from "@rbac/types";

type PermissionsMapType = Map<PermissionType["Effect"], Set<string>>;

export class HybridAdapter {
  private repository: IRepository;

  constructor(repository: IRepository) {
    this.repository = repository;
  }

  async createPolicy(
    tenant_id: string,
    {
      name,
      desc,
    }: {
      name: string;
      desc?: string;
    }
  ): Promise<string> {
    if (!name) return MESSAGE.failed;
    try {
      await this.repository.create_policy(tenant_id, name, desc);
      return MESSAGE.success;
    } catch (error) {
      return MESSAGE.failed;
    }
  }

  async deletePolicy(tenant_id: string, name: string): Promise<string> {
    if (!name) return MESSAGE.failed;
    try {
      const deleted_id = await this.repository.delete_policy(tenant_id, name);
      if (!deleted_id) return MESSAGE.nochange;
      return MESSAGE.success;
    } catch (error) {
      return MESSAGE.failed;
    }
  }

  async attachPermissions(
    tenant_id: string,
    policyName: string,
    permissions: PermissionType[]
  ): Promise<string> {
    if (!policyName || !permissions.length) return MESSAGE.failed;
    const PermissionsMap = new Map<string, PermissionType>(
      permissions.map((item) => [`${item.resource}:${item.action}`, item])
    );
    try {
      await this.repository.attach_permissions(
        tenant_id,
        policyName,
        PermissionsMap
      );
      return MESSAGE.success;
    } catch (error) {
      return MESSAGE.failed;
    }
  }

  async revokePermissions(
    tenant_id: string,
    policyName: string,
    permissions: PermissionType[]
  ): Promise<string> {
    if (!policyName || !permissions.length) {
      return MESSAGE.failed;
    }
    const PermissionsMap = new Map<string, PermissionType>(
      permissions.map((item) => [`${item.resource}:${item.action}`, item])
    );
    try {
      await this.repository.remove_permissions(
        tenant_id,
        policyName,
        PermissionsMap
      );

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async listPolicyPermissions(
    tenant_id: string,
    policyName: string
  ): Promise<string[]> {
    if (!policyName) return [];

    const permissions = await this.repository.get_policy_permissions(
      tenant_id,
      policyName
    );

    return permissions.map(({ resource, action }) => `${resource}:${action}`);
  }

  async createRole(
    tenant_id: string,
    name: string,
    desc?: string
  ): Promise<string> {
    if (!name) return MESSAGE.failed;

    try {
      await this.repository.create_role(tenant_id, name, desc);

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async deleteRole(tenant_id: string, name: string): Promise<string> {
    if (!name) return MESSAGE.failed;

    try {
      const deleted_id = await this.repository.delete_role(tenant_id, name);

      if (!deleted_id) return MESSAGE.nochange;

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async attachPoliciesToRole(
    tenant_id: string,
    roleName: string,
    policies: string[]
  ): Promise<string> {
    if (!roleName || !policies.length) return MESSAGE.failed;

    const UniquePolicies = new Set(policies);

    try {
      await this.repository.attach_policies_to_role(
        tenant_id,
        roleName,
        UniquePolicies
      );
      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async removePoliciesFromRole(
    tenant_id: string,
    roleName: string,
    policies: string[]
  ): Promise<string> {
    if (!roleName || !policies.length) return MESSAGE.failed;

    const UniquePolicies = new Set(policies);

    try {
      await this.repository.remove_policies_from_role(
        tenant_id,
        roleName,
        UniquePolicies
      );
      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async listRolePolicies(
    tenant_id: string,
    roleName: string
  ): Promise<string[]> {
    if (!roleName) return [];

    const policies = await this.repository.get_role_policies(
      tenant_id,
      roleName
    );

    return policies.map(({ name }) => name);
  }

  async attachRolesToUser(
    tenant_id: string,
    user_id: string,
    roles: string[]
  ): Promise<string> {
    if (!roles.length || !user_id) return MESSAGE.failed;
    const UniqueRoles = new Set(roles);

    try {
      await this.repository.attach_roles_to_user(
        tenant_id,
        user_id,
        UniqueRoles
      );

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async removeRolesFromUser(
    tenant_id: string,
    user_id: string,
    roles: string[]
  ): Promise<string> {
    if (!user_id || !roles.length) return MESSAGE.failed;

    const UniqueRoles = new Set(roles);
    try {
      await this.repository.remove_roles_from_user(
        tenant_id,
        user_id,
        UniqueRoles
      );
      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async attachPoliciesToUser(
    tenant_id: string,
    user_id: string,
    policies: string[]
  ): Promise<string> {
    if (!user_id || !policies.length) return MESSAGE.failed;

    const UniquePolicies = new Set(policies);
    try {
      await this.repository.attach_policies_to_user(
        tenant_id,
        user_id,
        UniquePolicies
      );
      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async removePoliciesFromUser(
    tenant_id: string,
    user_id: string,
    policies: string[]
  ): Promise<string> {
    if (!user_id || !policies.length) return MESSAGE.failed;

    const UniquePolicies = new Set(policies);

    try {
      await this.repository.delete_policies_from_user(
        tenant_id,
        user_id,
        UniquePolicies
      );

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async listUserPolicies(
    tenant_id: string,
    user_id: string
  ): Promise<string[]> {
    if (!user_id || user_id == "" || tenant_id == "") return [];

    const policies = await this.repository.get_user_policies(
      tenant_id,
      user_id
    );

    return policies.map(({ name }) => name);
  }

  async listUserRoles(tenant_id: string, user_id: string): Promise<string[]> {
    if (!user_id || user_id == "") return [];

    const roles = await this.repository.get_user_roles(tenant_id, user_id);

    return roles.map(({ name }) => name);
  }

  async getAllPermissions(
    tenant_id: string,
    user_id: string
  ): Promise<PermissionsMapType> {
    const UniquePermissions = new Map<PermissionType["Effect"], Set<string>>();
    UniquePermissions.set("Allow", new Set());
    UniquePermissions.set("Deny", new Set());

    const data_from_roles =
      await this.repository.list_user_permissions_from_role(tenant_id, user_id);
    const data_from_policies =
      await this.repository.list_user_permissions_from_policies(
        tenant_id,
        user_id
      );

    for (const { resource, action, Effect } of data_from_roles) {
      UniquePermissions.get(Effect)?.add(resource + ":" + action);
    }

    for (const { resource, action, Effect } of data_from_policies) {
      UniquePermissions.get(Effect)?.add(resource + ":" + action);
    }

    return UniquePermissions;
  }

  async hasPermission(
    from_permissions: PermissionsMapType,
    permission: string | Omit<PermissionType, "Effect">
  ): Promise<boolean> {
    if (!from_permissions.size) return false;
    const key =
      typeof permission === "string"
        ? permission
        : `${permission.resource}:${permission.action}`;

    const denied = from_permissions.get("Deny");
    const allowed = from_permissions.get("Allow");

    return !denied?.has(key) && !!allowed?.has(key);
  }

  async hasBulkPermissions(
    from_permissions: PermissionsMapType,
    permissions: Omit<PermissionType, "Effect">[] | string[]
  ): Promise<boolean> {
    if (!permissions.length || !from_permissions.size) return false;
    const denied = from_permissions.get("Deny");
    const allowed = from_permissions.get("Allow");

    return permissions.every((permission) => {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;

      return !denied?.has(key) && !!allowed?.has(key);
    });
  }

  async hasPermissionsByPattern(
    from_permissions: PermissionsMapType,
    pattern: string,
    options?: {
      enableCaseInsensitive?: boolean;
    }
  ): Promise<boolean> {
    if (!from_permissions.size || !pattern) return false;

    const ci = options?.enableCaseInsensitive ?? false;
    const denied = from_permissions.get("Deny") ?? new Set<string>();

    for (const permission of from_permissions.get("Allow") ?? []) {
      if (!denied.has(permission) && wildcardMatch(permission, pattern, ci)) {
        return true;
      }
    }
    return false;
  }

  async listUserPermissionsByPattern(
    from_permissions: PermissionsMapType,
    pattern: string,
    options?: {
      enableCaseInsensitive?: boolean;
    }
  ): Promise<string[]> {
    if (!from_permissions.size || !pattern) return [];

    const matched_permissions: string[] = [];
    const denied_permissions = new Set<string>();

    for (const permission of from_permissions.get("Deny")!.values()) {
      if (
        wildcardMatch(
          permission,
          pattern,
          options?.enableCaseInsensitive ?? false
        )
      ) {
        denied_permissions.add(permission);
      }
    }

    for (const permission of from_permissions.get("Allow")!.values()) {
      if (
        wildcardMatch(
          permission,
          pattern,
          options?.enableCaseInsensitive ?? false
        )
      ) {
        if (!denied_permissions.has(permission))
          matched_permissions.push(permission);
      }
    }
    return matched_permissions;
  }

  async getHasPermissions(
    from_permissions: PermissionsMapType,
    permissions: Array<string | PermissionType>,
    output_format: "number" | "string"
  ): Promise<Array<any>> {
    if (!from_permissions.size || !permissions.length) return [];

    const matched_permissions = [];
    const denied = from_permissions.get("Deny");
    const allowed = from_permissions.get("Allow");

    for (const permission of permissions) {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;

      const isAllowed = !denied?.has(key) && !!allowed?.has(key);

      if (output_format === "number") {
        matched_permissions.push(isAllowed ? 1 : 0);
      } else if (isAllowed) {
        matched_permissions.push(key);
      }
    }

    return matched_permissions;
  }

  // system permissions ====================================================================================
  async saveSystemPermissions(permissions: SystemPermissionType[]) {
    await this.repository.save_system_permissions(permissions);
  }

  async addSystemPermission(permission: SystemPermissionType) {
    return await this.repository.add_permission(permission);
  }

  async removeSystemPermission(permission: SystemPermissionType) {
    return await this.repository.remove_permission(permission);
  }

  async listSystemPermissions() {
    return await this.repository.list_system_permissions();
  }
}
