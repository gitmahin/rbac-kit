import { pgTable } from "drizzle-orm/pg-core";
import { v4 as uuidv4 } from "uuid";
import * as t from "drizzle-orm/pg-core";
import { wildcardMatch } from "@/utils";
import { MESSAGE } from "@rbac/constants";
import type { PermissionType } from "./type";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";

const timestamps = {
  udpated_at: t.timestamp({ withTimezone: true }).$onUpdateFn(() => new Date()),
  created_at: t
    .timestamp({ withTimezone: true })
    .notNull()
    .$defaultFn(() => new Date()),
};

export function getTablesAndRelations({
  user_reference_id,
  isolation_reference_id,
}: {
  user_reference_id: t.PgUUIDBuilder | t.PgColumn<any>;
  isolation_reference_id: t.PgVarcharBuilder | t.PgColumn<any>;
}) {
  const roles_table = pgTable(
    "roles_table",
    {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      isolation_id: t
        .varchar({ length: 100 })
        .notNull()
        .references(() => isolation_reference_id as any, {
          onDelete: "cascade",
        }),
      name: t.varchar({ length: 100 }).notNull(),
      desc: t.varchar({ length: 500 }),
      ...timestamps,
    },
    (table) => [
      t.uniqueIndex("uq_rolename_isolate").on(table.isolation_id, table.name),
    ]
  );

  const policies_table = pgTable(
    "policies_table",
    {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      isolation_id: t
        .varchar({ length: 100 })
        .notNull()
        .references(() => isolation_reference_id as any, {
          onDelete: "cascade",
        }),
      name: t.varchar({ length: 100 }).notNull(),
      desc: t.varchar({ length: 500 }),
      ...timestamps,
    },
    (table) => [
      t.uniqueIndex("uq_policyname_isolate").on(table.isolation_id, table.name),
    ]
  );

  const permissions_table = pgTable(
    "permissions_table",
    {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      resource: t.varchar({ length: 100 }).notNull(),
      action: t.varchar({ length: 100 }).notNull(),
    },
    (table) => [
      t.uniqueIndex("uq_resource_action").on(table.resource, table.action),
    ]
  );

  const rolesWithPolicies = pgTable(
    "roles_with_policies",
    {
      role_id: t
        .uuid()
        .notNull()
        .references(() => roles_table.id, { onDelete: "cascade" }),
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
    },
    (table) => [
      t.primaryKey({
        columns: [table.role_id, table.policy_id],
      }),
    ]
  );

  const usersWithRoles = pgTable(
    "users_with_roles",
    {
      user_id: t
        .uuid()
        .notNull()
        .references(() => user_reference_id as any, { onDelete: "cascade" }),
      role_id: t
        .uuid()
        .notNull()
        .references(() => roles_table.id, { onDelete: "cascade" }),
    },
    (table) => [
      t.primaryKey({
        columns: [table.user_id, table.role_id],
      }),
    ]
  );

  const usersWithPolicies = pgTable(
    "users_with_policies",
    {
      user_id: t
        .uuid()
        .notNull()
        .references(() => user_reference_id as any, { onDelete: "cascade" }),
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
    },
    (table) => [
      t.primaryKey({
        columns: [table.user_id, table.policy_id],
      }),
    ]
  );

  const policiesWithPermissions = pgTable(
    "policies_with_permissions",
    {
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
      permission_id: t
        .uuid()
        .notNull()
        .references(() => permissions_table.id, { onDelete: "cascade" }),
    },
    (table) => [
      t.primaryKey({
        columns: [table.policy_id, table.permission_id],
      }),
    ]
  );

  const tables = {
    roles_table,
    policies_table,
    permissions_table,
    usersWithPolicies,
    rolesWithPolicies,
    policiesWithPermissions,
    usersWithRoles,
  };

  return tables;
}

export class HybridAdapter {
  private effective?: Set<string>;
  private tables?: ReturnType<typeof getTablesAndRelations>;
  private isolation_id: string;
  private db: unknown;

  constructor(
    isolation_id: string,
    dbClient: unknown,
    tables: ReturnType<typeof getTablesAndRelations>
  ) {
    this.isolation_id = isolation_id;
    this.db = dbClient;
    this.tables = tables;
  }

  async createPolicy({
    name,
    desc,
  }: {
    name: string;
    desc?: string;
  }): Promise<string> {
    if (!name) return MESSAGE.failed;
    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        const [existingPolicy] = await tx
          .select({ id: this.tables!.policies_table.id })
          .from(this.tables!.policies_table)
          .where(eq(this.tables!.policies_table.name, name))
          .limit(1);

        if (existingPolicy) {
          throw new Error(`Policy "${name}" already exists`);
        }

        await tx.insert(this.tables!.policies_table).values({
          name,
          desc,
          isolation_id: this.isolation_id,
        });
      });

      return MESSAGE.success;
    } catch (error) {
      return MESSAGE.failed;
    }
  }

  async attachPermissions(
    policyName: string,
    permissions: PermissionType[]
  ): Promise<string> {
    if (!policyName || !permissions.length) return MESSAGE.failed;
    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        const [policy] = await tx
          .select({ id: this.tables!.policies_table.id })
          .from(this.tables!.policies_table)
          .where(
            and(
              eq(this.tables!.policies_table.isolation_id, this.isolation_id),
              eq(this.tables!.policies_table.name, policyName)
            )
          )
          .limit(1);

        if (!policy) throw new Error("Policy not found");

        await tx
          .insert(this.tables!.permissions_table)
          .values(permissions)
          .onConflictDoNothing({
            target: [
              this.tables!.permissions_table.resource,
              this.tables!.permissions_table.action,
            ],
          })
          .returning({
            id: this.tables!.permissions_table.id,
          });

        const allPermissions = await tx
          .select({
            id: this.tables!.permissions_table.id,
          })
          .from(this.tables!.permissions_table)
          .where(
            or(
              ...permissions.map((permission) =>
                and(
                  eq(
                    this.tables!.permissions_table.resource,
                    permission.resource
                  ),
                  eq(this.tables!.permissions_table.action, permission.action)
                )
              )
            )
          );

        await tx
          .insert(this.tables!.policiesWithPermissions)
          .values(
            // @ts-ignore
            allPermissions.map(({ id }) => ({
              policy_id: policy.id,
              permission_id: id,
            }))
          )
          .onConflictDoNothing();
      });
      return MESSAGE.success;
    } catch (error) {
      return MESSAGE.failed;
    }
  }

  async revokePermissions(
    policyName: string,
    permissions: PermissionType[]
  ): Promise<string> {
    if (!policyName || !permissions.length) {
      return MESSAGE.failed;
    }

    const tables = this.tables!;

    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        // Find policy within isolation
        const [policy] = await tx
          .select({ id: tables.policies_table.id })
          .from(tables.policies_table)
          .where(
            and(
              eq(tables.policies_table.isolation_id, this.isolation_id),
              eq(tables.policies_table.name, policyName)
            )
          )
          .limit(1);

        if (!policy) {
          throw new Error("Policy not found");
        }

        // Find matching permissions
        const permissionConditions = permissions.map((permission) =>
          and(
            eq(tables.permissions_table.resource, permission.resource),
            eq(tables.permissions_table.action, permission.action)
          )
        );

        const existingPermissions = await tx
          .select({ id: tables.permissions_table.id })
          .from(tables.permissions_table)
          .where(or(...permissionConditions));

        if (!existingPermissions.length) return;

        // Revoke permissions from policy
        await tx.delete(tables.policiesWithPermissions).where(
          and(
            eq(tables.policiesWithPermissions.policy_id, policy.id),
            inArray(
              tables.policiesWithPermissions.permission_id,
              existingPermissions.map((permission: any) => permission.id)
            )
          )
        );
      });

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async listPolicyPermissions(policyName: string): Promise<string[]> {
    if (!policyName) return [];

    const tables = this.tables!;

    const [policy] = await this.db.select({ id: tables.policies_table.id })
      .from(tables.policies_table)
      .where(
        and(
          eq(tables.policies_table.isolation_id, this.isolation_id),
          eq(tables.policies_table.name, policyName)
        )
      )
      .limit(1);

    if (!policy) return [];

    const permissions = await this.db
      .select({
        resource: tables.permissions_table.resource,
        action: tables.permissions_table.action,
      })
      .from(tables.policiesWithPermissions)
      .innerJoin(
        tables.permissions_table,
        eq(
          tables.policiesWithPermissions.permission_id,
          tables.permissions_table.id
        )
      )
      .where(eq(tables.policiesWithPermissions.policy_id, policy.id));

    return permissions.map(({ resource, action }) => `${resource}:${action}`);
  }

  async createRole(name: string): Promise<string> {
    if (!name) return MESSAGE.failed;

    const tables = this.tables!;

    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        const [existingRole] = await tx
          .select({ id: tables.roles_table.id })
          .from(tables.roles_table)
          .where(
            and(
              eq(tables.roles_table.isolation_id, this.isolation_id),
              eq(tables.roles_table.name, name)
            )
          )
          .limit(1);

        if (existingRole) {
          throw new Error("Role already exists");
        }

        await tx.insert(tables.roles_table).values({
          isolation_id: this.isolation_id,
          name,
        });
      });

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async attachPoliciesToRole(
    roleName: string,
    policies: string[]
  ): Promise<string> {
    if (!roleName || !policies.length) return MESSAGE.failed;

    const tables = this.tables!;

    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        // Find role
        const [role] = await tx
          .select({ id: tables.roles_table.id })
          .from(tables.roles_table)
          .where(
            and(
              eq(tables.roles_table.isolation_id, this.isolation_id),
              eq(tables.roles_table.name, roleName)
            )
          )
          .limit(1);

        if (!role) throw new Error("Role not found");

        // Find policies within the same isolation
        const existingPolicies = await tx
          .select({ id: tables.policies_table.id })
          .from(tables.policies_table)
          .where(
            and(
              eq(tables.policies_table.isolation_id, this.isolation_id),
              inArray(tables.policies_table.name, policies.filter(Boolean))
            )
          );

        if (
          existingPolicies.length !== new Set(policies.filter(Boolean)).size
        ) {
          throw new Error("One or more policies do not exist");
        }

        // Attach policies to role
        await tx
          .insert(tables.rolesWithPolicies)
          .values(
            // @ts-ignore
            existingPolicies.map((policy) => ({
              role_id: role.id,
              policy_id: policy.id,
            }))
          )
          .onConflictDoNothing();
      });

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async removePoliciesFromRole(
    roleName: string,
    policies: string[]
  ): Promise<string> {
    if (!roleName || !policies.length) return MESSAGE.failed;

    const tables = this.tables!;

    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        // Find role
        const [role] = await tx
          .select({ id: tables.roles_table.id })
          .from(tables.roles_table)
          .where(
            and(
              eq(tables.roles_table.isolation_id, this.isolation_id),
              eq(tables.roles_table.name, roleName)
            )
          )
          .limit(1);

        if (!role) throw new Error("Role not found");

        const policyNames = [...new Set(policies.filter(Boolean))];

        if (!policyNames.length) return;

        // Find policies within the current isolation
        const existingPolicies = await tx
          .select({ id: tables.policies_table.id })
          .from(tables.policies_table)
          .where(
            and(
              eq(tables.policies_table.isolation_id, this.isolation_id),
              inArray(tables.policies_table.name, policyNames)
            )
          );

        if (!existingPolicies.length) return;

        // Remove role-policy associations
        await tx.delete(tables.rolesWithPolicies).where(
          and(
            eq(tables.rolesWithPolicies.role_id, role.id),
            inArray(
              tables.rolesWithPolicies.policy_id,
              // @ts-ignore
              existingPolicies.map((policy) => policy.id)
            )
          )
        );
      });

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async listRolePolicies(roleName: string): Promise<string[]> {
    if (!roleName) return [];

    const tables = this.tables!;

    const [role] = await this.db
      .select({ id: tables.roles_table.id })
      .from(tables.roles_table)
      .where(
        and(
          eq(tables.roles_table.isolation_id, this.isolation_id),
          eq(tables.roles_table.name, roleName)
        )
      )
      .limit(1);

    if (!role) return [];

    const policies = await this.db
      .select({ name: tables.policies_table.name })
      .from(tables.rolesWithPolicies)
      .innerJoin(
        tables.policies_table,
        eq(tables.rolesWithPolicies.policy_id, tables.policies_table.id)
      )
      .where(eq(tables.rolesWithPolicies.role_id, role.id));

    return policies.map(({ name }) => name);
  }

  async attachRolesToUser(user_id: string, roles: string[]): Promise<string> {
    if (!roles.length || !user_id) return MESSAGE.failed;

    const tables = this.tables!;

    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        const roleNames = [...new Set(roles.filter(Boolean))];

        if (!roleNames.length) return;

        const existingRoles = await tx
          .select({ id: tables.roles_table.id })
          .from(tables.roles_table)
          .where(
            and(
              eq(tables.roles_table.isolation_id, this.isolation_id),
              inArray(tables.roles_table.name, roleNames)
            )
          );

        if (existingRoles.length !== roleNames.length) {
          throw new Error("One or more roles do not exist");
        }

        await tx
          .insert(tables.usersWithRoles)
          .values(
            // @ts-ignore
            existingRoles.map((role) => ({
              user_id: user_id,
              role_id: role.id,
            }))
          )
          .onConflictDoNothing();
      });

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async attachPoliciesToUser(
    user_id: string,
    policies: string[]
  ): Promise<string> {
    if (!user_id || !policies.length) return MESSAGE.failed;

    const tables = this.tables!;

    try {
      // @ts-ignore
      await this.db.transaction(async (tx) => {
        const policyNames = [...new Set(policies.filter(Boolean))];

        if (!policyNames.length) return;

        const existingPolicies = await tx
          .select({ id: tables.policies_table.id })
          .from(tables.policies_table)
          .where(
            and(
              eq(tables.policies_table.isolation_id, this.isolation_id),
              inArray(tables.policies_table.name, policyNames)
            )
          );

        if (existingPolicies.length !== policyNames.length) {
          throw new Error("One or more policies do not exist");
        }

        await tx
          .insert(tables.usersWithPolicies)
          .values(
            // @ts-ignore
            existingPolicies.map((policy) => ({
              user_id,
              policy_id: policy.id,
            }))
          )
          .onConflictDoNothing();
      });

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async removeRolesFromUser(user_id: string, roles: string[]): Promise<string> {
    if (!user_id || !roles.length) return MESSAGE.failed;

    const tables = this.tables!;

    try {
      const roleNames = [...new Set(roles.filter(Boolean))];

      if (!roleNames.length) return MESSAGE.success;

      const existingRoles = await this.db
        .select({ id: tables.roles_table.id })
        .from(tables.roles_table)
        .where(
          and(
            eq(tables.roles_table.isolation_id, this.isolation_id),
            inArray(tables.roles_table.name, roleNames)
          )
        );

      if (!existingRoles.length) return MESSAGE.success;
      // @ts-ignore
      await this.db.delete(tables.usersWithRoles).where(
        and(
          eq(tables.usersWithRoles.user_id, user_id),
          inArray(
            tables.usersWithRoles.role_id,
            // @ts-ignore
            existingRoles.map((role) => role.id)
          )
        )
      );

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async removePoliciesFromUser(
    user_id: string,
    policies: string[]
  ): Promise<string> {
    if (!user_id || !policies.length) return MESSAGE.failed;

    const tables = this.tables!;

    try {
      const policyNames = [...new Set(policies.filter(Boolean))];

      if (!policyNames.length) return MESSAGE.success;

      const existingPolicies = await this.db
        .select({ id: tables.policies_table.id })
        .from(tables.policies_table)
        .where(
          and(
            eq(tables.policies_table.isolation_id, this.isolation_id),
            inArray(tables.policies_table.name, policyNames)
          )
        );

      if (!existingPolicies.length) return MESSAGE.success;
      // @ts-ignore
      await this.db.delete(tables.usersWithPolicies).where(
        and(
          eq(tables.usersWithPolicies.user_id, user_id),
          inArray(
            tables.usersWithPolicies.policy_id,
            existingPolicies.map((policy) => policy.id)
          )
        )
      );

      return MESSAGE.success;
    } catch {
      return MESSAGE.failed;
    }
  }

  async listUserPolicies(user_id: string): Promise<string[]> {
    if (!user_id) return [];

    const tables = this.tables!;

    const policies = await this.db
      .select({ name: tables.policies_table.name })
      .from(tables.usersWithPolicies)
      .innerJoin(
        tables.policies_table,
        eq(tables.usersWithPolicies.policy_id, tables.policies_table.id)
      )
      .where(
        and(
          eq(tables.usersWithPolicies.user_id, user_id),
          eq(tables.policies_table.isolation_id, this.isolation_id)
        )
      );

    return policies.map(({ name }) => name);
  }

  async listUserRoles(user_id: string): Promise<string[]> {
    if (!user_id) return [];

    const tables = this.tables!;

    const roles = await this.db
      .select({ name: tables.roles_table.name })
      .from(tables.usersWithRoles)
      .innerJoin(
        tables.roles_table,
        eq(tables.usersWithRoles.role_id, tables.roles_table.id)
      )
      .where(
        and(
          eq(tables.usersWithRoles.user_id, user_id),
          eq(tables.roles_table.isolation_id, this.isolation_id)
        )
      );

    return roles.map(({ name }) => name);
  }

  private async getAllPermissions(user_id: string): Promise<Set<string>> {
    if (this.effective) return this.effective;

    const tables = this.tables!;

    const permissions = await this.db
      .selectDistinct({
        resource: tables.permissions_table.resource,
        action: tables.permissions_table.action,
      })
      .from(tables.permissions_table)
      .innerJoin(
        tables.policiesWithPermissions,
        eq(
          tables.policiesWithPermissions.permission_id,
          tables.permissions_table.id
        )
      )
      .innerJoin(
        tables.policies_table,
        eq(tables.policiesWithPermissions.policy_id, tables.policies_table.id)
      )
      .leftJoin(
        tables.usersWithPolicies,
        and(
          eq(tables.usersWithPolicies.policy_id, tables.policies_table.id),
          eq(tables.usersWithPolicies.user_id, user_id)
        )
      )
      .leftJoin(
        tables.rolesWithPolicies,
        eq(tables.rolesWithPolicies.policy_id, tables.policies_table.id)
      )
      .leftJoin(
        tables.usersWithRoles,
        and(
          eq(tables.usersWithRoles.role_id, tables.rolesWithPolicies.role_id),
          eq(tables.usersWithRoles.user_id, user_id)
        )
      )
      .where(
        and(
          eq(tables.policies_table.isolation_id, this.isolation_id),
          or(
            isNotNull(tables.usersWithPolicies.user_id),
            isNotNull(tables.usersWithRoles.user_id)
          )
        )
      );

    return (this.effective = new Set(
      permissions.map(({ resource, action }) => `${resource}:${action}`)
    ));
  }

  async hasPermission(
    user_id: string,
    permission: string | PermissionType
  ): Promise<boolean> {
    const key =
      typeof permission === "string"
        ? permission
        : `${permission.resource}:${permission.action}`;

    const permissions = await this.getAllPermissions(user_id);

    return permissions.has(key);
  }

  async hasBulkPermissions(
    user_id: string,
    permissions: PermissionType[] | string[]
  ): Promise<boolean> {
    if (!user_id || !permissions.length) return false;

    const unique_permissions = await this.getAllPermissions(user_id);

    return permissions.every((permission) => {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;

      return unique_permissions.has(key);
    });
  }

  async hasPermissionsByPattern(
    user_id: string,
    pattern: string,
    options?: {
      enableCaseInsensitive?: boolean;
    }
  ): Promise<boolean> {
    if (!user_id || !pattern) return false;

    const unique_permissions = await this.getAllPermissions(user_id);

    for (const permission of unique_permissions) {
      if (
        wildcardMatch(
          permission,
          pattern,
          options?.enableCaseInsensitive ?? false
        )
      ) {
        return true;
      }
    }

    return false;
  }

  async listUserPermissionsByPattern(
    user_id: string,
    pattern: string,
    options?: {
      enableCaseInsensitive?: boolean;
    }
  ): Promise<string[]> {
    if (!user_id || !pattern) return [];

    const matched_permissions: string[] = [];
    const unique_permissions = await this.getAllPermissions(user_id);

    for (const permission of unique_permissions) {
      if (
        wildcardMatch(
          permission,
          pattern,
          options?.enableCaseInsensitive ?? false
        )
      ) {
        matched_permissions.push(permission);
      }
    }

    return matched_permissions;
  }

  async getHasPermissions(
    user_id: string,
    permissions: Array<string | PermissionType>
  ): Promise<string[]> {
    if (!user_id || !permissions.length) return [];

    const matched_permissions: string[] = [];
    const unique_permissions = await this.getAllPermissions(user_id);

    for (const permission of permissions) {
      const key =
        typeof permission === "string"
          ? permission
          : `${permission.resource}:${permission.action}`;

      if (unique_permissions.has(key)) {
        matched_permissions.push(key);
      }
    }

    return matched_permissions;
  }
}
