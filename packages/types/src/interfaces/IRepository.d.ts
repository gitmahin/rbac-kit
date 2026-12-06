import type { PermissionType } from "../rbac";
export type PermissionRow = { id: string; resource: string; action: string };
export type SystemPermissionType = Omit<PermissionType, "Effect">;
export interface IRepository {
  save_system_permissions(permissions: SystemPermissionType[]): Promise<void>;
  add_permission(permission: SystemPermissionType): Promise<PermissionRow>;
  remove_permission(
    permission: SystemPermissionType
  ): Promise<PermissionRow | null>;
  list_system_permissions(): Promise<PermissionRow[]>;

  create_policy(tenant_id: string, name: string, desc?: string): Promise<void>;
  delete_policy(tenant_id: string, name: string): Promise<string>;
  attach_permissions(
    tenant_id: string,
    policyName: string,
    permissions: Map<string, PermissionType>
  ): Promise<void>;
  remove_permissions(
    tenant_id: string,
    policyName: string,
    permissions: Map<string, PermissionType>
  ): Promise<void>;
  get_policy_permissions(
    tenant_id: string,
    policyName: string
  ): Promise<{ resource: string; action: string }[]>;
  create_role(tenant_id: string, name: string, desc?: string): Promise<void>;
  delete_role(tenant_id: string, name: string): Promise<string>;
  attach_policies_to_role(
    tenant_id: string,
    roleName: string,
    policies: Set<string>
  ): Promise<void>;
  remove_policies_from_role(
    tenant_id: string,
    roleName: string,
    policies: Set<string>
  ): Promise<void>;
  get_role_policies(
    tenant_id: string,
    roleName: string
  ): Promise<{ name: string }[]>;
  attach_roles_to_user(
    tenant_id: string,
    user_id: string,
    roles: Set<string>
  ): Promise<void>;
  remove_roles_from_user(
    tenant_id: string,
    user_id: string,
    roles: Set<string>
  ): Promise<void>;
  attach_policies_to_user(
    tenant_id: string,
    user_id: string,
    policies: Set<string>
  ): Promise<void>;
  delete_policies_from_user(
    tenant_id: string,
    user_id: string,
    policies: Set<string>
  ): Promise<void>;
  get_user_policies(
    tenant_id: string,
    user_id: string
  ): Promise<{ name: string }[]>;
  get_user_roles(
    tenant_id: string,
    user_id: string
  ): Promise<{ name: string }[]>;
  list_user_permissions_from_role(
    tenant_id: string,
    user_id: string
  ): Promise<PermissionType[]>;
  list_user_permissions_from_policies(
    tenant_id: string,
    user_id: string
  ): Promise<PermissionType[]>;
}
