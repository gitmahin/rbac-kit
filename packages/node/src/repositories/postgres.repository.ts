import { pgTable, pgEnum } from "drizzle-orm/pg-core";
import { v4 as uuidv4 } from "uuid";
import * as t from "drizzle-orm/pg-core";
import { MESSAGE } from "@rbac/constants";
import { and, eq, inArray, or } from "drizzle-orm";
import type {
  IRepository,
  PermissionRow,
  PermissionType,
  SystemPermissionType,
} from "@rbac/types";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

const timestamps = {
  udpated_at: t.timestamp({ withTimezone: true }).$onUpdateFn(() => new Date()),
  created_at: t
    .timestamp({ withTimezone: true })
    .notNull()
    .$defaultFn(() => new Date()),
};

const EFFECTS = ["Allow", "Deny"] as const;

export function getTablesAndRelations({
  user_reference_id,
  tenant_reference_id,
}: {
  user_reference_id: t.PgUUIDBuilder | t.PgColumn<any>;
  tenant_reference_id: t.PgVarcharBuilder | t.PgColumn<any>;
}) {
  const permissionEffectEnum = pgEnum("permission_effects", EFFECTS);
  const roles_table = pgTable(
    "roles_table",
    {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      tenant_id: t
        .varchar({ length: 100 })
        .notNull()
        .references(() => tenant_reference_id as any, {
          onDelete: "cascade",
        }),
      name: t.varchar({ length: 100 }).notNull(),
      desc: t.varchar({ length: 500 }),
      ...timestamps,
    },
    (table) => [
      t.uniqueIndex("uq_tenant_rolename").on(table.tenant_id, table.name),
    ]
  );

  const policies_table = pgTable(
    "policies_table",
    {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      tenant_id: t
        .varchar({ length: 100 })
        .notNull()
        .references(() => tenant_reference_id as any, {
          onDelete: "cascade",
        }),
      name: t.varchar({ length: 100 }).notNull(),
      desc: t.varchar({ length: 500 }),
      ...timestamps,
    },
    (table) => [
      t.uniqueIndex("uq_tenant_policyname").on(table.tenant_id, table.name),
    ]
  );

  const role_with_policies = pgTable(
    "role_with_policies",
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

  const permissions_table = pgTable(
    "permissions_table",
    {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      resource: t.varchar({ length: 100 }).notNull(),
      action: t.varchar({ length: 100 }).notNull(),
    },
    (table) => [t.uniqueIndex("uq_permission").on(table.resource, table.action)]
  );

  const policy_with_permissions = pgTable(
    "policy_with_permissions",
    {
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
      permission_id: t
        .uuid()
        .notNull()
        .references(() => permissions_table.id, { onDelete: "cascade" }),
      effect: permissionEffectEnum().default("Allow").notNull(),
    },
    (table) => [
      t.primaryKey({
        columns: [table.policy_id, table.permission_id, table.effect],
      }),
    ]
  );

  const user_with_roles = pgTable(
    "user_with_roles",
    {
      user_id: t
        .uuid()
        .notNull()
        .references(() => user_reference_id as any, { onDelete: "cascade" }),

      role_id: t
        .uuid()
        .notNull()
        .references(() => roles_table.id, { onDelete: "cascade" }),
      tenant_id: t
        .varchar({ length: 100 })
        .notNull()
        .references(() => tenant_reference_id as any, {
          onDelete: "cascade",
        }),
    },
    (table) => [
      t.primaryKey({
        columns: [table.user_id, table.role_id, table.tenant_id],
      }),
    ]
  );

  const user_with_policies = pgTable(
    "user_with_policies",
    {
      user_id: t
        .uuid()
        .notNull()
        .references(() => user_reference_id as any, { onDelete: "cascade" }),
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
      tenant_id: t
        .varchar({ length: 100 })
        .notNull()
        .references(() => tenant_reference_id as any, {
          onDelete: "cascade",
        }),
    },
    (table) => [
      t.primaryKey({
        columns: [table.user_id, table.policy_id, table.tenant_id],
      }),
    ]
  );

  const tables = {
    permissionEffectEnum,
    roles_table,
    policies_table,
    role_with_policies,
    policy_with_permissions,
    user_with_roles,
    user_with_policies,
    permissions_table,
  };

  return tables;
}
type DbClient = NodePgDatabase<any>;
export class PostgresRepository implements IRepository {
  private tables?: ReturnType<typeof getTablesAndRelations>;
  private readonly db: DbClient;

  constructor(
    tables: ReturnType<typeof getTablesAndRelations>,
    dbClient: DbClient
  ) {
    this.db = dbClient;
    this.tables = tables;
  }

  async create_policy(
    tenant_id: string,
    name: string,
    desc?: string
  ): Promise<void> {
    const tables = this.tables!;
    await this.db.transaction(async (tx) => {
      const [existingPolicy] = await tx
        .select({ id: tables.policies_table.id })
        .from(tables.policies_table)
        .where(
          and(
            eq(tables.policies_table.name, name),
            eq(tables.policies_table.tenant_id, tenant_id)
          )
        );

      if (existingPolicy) {
        throw new Error(`Policy "${name}" already exists`);
      }

      await tx.insert(tables.policies_table).values({
        name,
        desc,
        tenant_id: tenant_id,
      });
    });
  }

  async delete_policy(tenant_id: string, name: string): Promise<string> {
    const tables = this.tables!;
    const [deletedPolicy] = await this.db
      .delete(tables.policies_table)
      .where(
        and(
          eq(tables.policies_table.name, name),
          eq(tables.policies_table.tenant_id, tenant_id)
        )
      )
      .returning({ id: tables.policies_table.id });
    return deletedPolicy?.id ?? "";
  }

  async attach_permissions(
    tenant_id: string,
    policyName: string,
    permissions: Map<string, PermissionType>
  ): Promise<void> {
    const tables = this.tables!;
    await this.db.transaction(async (tx) => {
      const [policy] = await tx
        .select({ id: tables.policies_table.id })
        .from(tables.policies_table)
        .where(
          and(
            eq(tables.policies_table.tenant_id, tenant_id),
            eq(tables.policies_table.name, policyName)
          )
        );

      if (!policy?.id) throw new Error("Policy not found");

      const allPermissions = await tx
        .select({
          id: tables.permissions_table.id,
          resource: tables.permissions_table.resource,
          action: tables.permissions_table.action,
        })
        .from(tables.permissions_table)
        .where(
          or(
            ...permissions
              .values()
              .map((permission) =>
                and(
                  eq(tables.permissions_table.resource, permission.resource),
                  eq(tables.permissions_table.action, permission.action)
                )
              )
          )
        );

      type PolicyWithPermissionsInsert = NonNullable<
        PostgresRepository["tables"]
      >["policy_with_permissions"]["$inferInsert"];

      await tx
        .insert(tables.policy_with_permissions)
        .values(
          allPermissions.map(
            ({ id, resource, action }) =>
              ({
                policy_id: policy.id,
                permission_id: id,
                effect: permissions.get(`${resource}:${action}`)?.Effect,
              }) satisfies PolicyWithPermissionsInsert
          )
        )
        .onConflictDoNothing();
    });
  }

  async remove_permissions(
    tenant_id: string,
    policyName: string,
    permissions: Map<string, PermissionType>
  ): Promise<void> {
    const tables = this.tables!;
    await this.db.transaction(async (tx) => {
      // Find policy within isolation
      const [policy] = await tx
        .select({ id: tables.policies_table.id })
        .from(tables.policies_table)
        .where(
          and(
            eq(tables.policies_table.tenant_id, tenant_id),
            eq(tables.policies_table.name, policyName)
          )
        );

      if (!policy?.id) {
        throw new Error("Policy not found");
      }

      // Find matching permissions
      const permissionConditions = permissions
        .values()
        .map((permission) =>
          and(
            eq(tables.permissions_table.resource, permission.resource),
            eq(tables.permissions_table.action, permission.action)
          )
        );

      const existingPermissions = await tx
        .select({ id: tables.permissions_table.id })
        .from(tables.permissions_table)
        .where(or(...permissionConditions));

      if (!existingPermissions.length) throw new Error("No permissions found");

      // Revoke permissions from policy
      await tx.delete(tables.policy_with_permissions).where(
        and(
          eq(tables.policy_with_permissions.policy_id, policy.id),
          inArray(
            tables.policy_with_permissions.permission_id,
            existingPermissions.map((permission: any) => permission.id)
          )
        )
      );
    });
  }

  async get_policy_permissions(
    tenant_id: string,
    policyName: string
  ): Promise<{ resource: string; action: string }[]> {
    const tables = this.tables!;

    const [policy] = await this.db
      .select({ id: tables.policies_table.id })
      .from(tables.policies_table)
      .where(
        and(
          eq(tables.policies_table.tenant_id, tenant_id),
          eq(tables.policies_table.name, policyName)
        )
      );

    if (!policy) return [];

    return await this.db
      .select({
        resource: tables.permissions_table.resource,
        action: tables.permissions_table.action,
      })
      .from(tables.policy_with_permissions)
      .innerJoin(
        tables.permissions_table,
        eq(
          tables.policy_with_permissions.permission_id,
          tables.permissions_table.id
        )
      )
      .where(eq(tables.policy_with_permissions.policy_id, policy.id));
  }

  async create_role(
    tenant_id: string,
    name: string,
    desc?: string
  ): Promise<void> {
    const tables = this.tables!;

    await this.db.transaction(async (tx) => {
      const [existingRole] = await tx
        .select({ id: tables.roles_table.id })
        .from(tables.roles_table)
        .where(
          and(
            eq(tables.roles_table.tenant_id, tenant_id),
            eq(tables.roles_table.name, name)
          )
        );

      if (existingRole?.id) {
        throw new Error("Role already exists");
      }

      await tx.insert(tables.roles_table).values({
        tenant_id: tenant_id,
        name,
        desc,
      } as NonNullable<
        PostgresRepository["tables"]
      >["roles_table"]["$inferInsert"]);
    });
  }

  async delete_role(tenant_id: string, name: string): Promise<string> {
    const tables = this.tables!;

    const [deletedRole] = await this.db
      .delete(tables.roles_table)
      .where(
        and(
          eq(tables.roles_table.tenant_id, tenant_id),
          eq(tables.roles_table.name, name)
        )
      )
      .returning({ id: tables.roles_table.id });
    return deletedRole?.id ?? "";
  }

  async attach_policies_to_role(
    tenant_id: string,
    roleName: string,
    policies: Set<string>
  ): Promise<void> {
    const tables = this.tables!;
    await this.db.transaction(async (tx) => {
      // Find role
      const [role] = await tx
        .select({ id: tables.roles_table.id })
        .from(tables.roles_table)
        .where(
          and(
            eq(tables.roles_table.tenant_id, tenant_id),
            eq(tables.roles_table.name, roleName)
          )
        );

      if (!role?.id) throw new Error("Role not found");

      // Find policies within the same isolation
      const existingPolicies = await tx
        .select({ id: tables.policies_table.id })
        .from(tables.policies_table)
        .where(
          and(
            eq(tables.policies_table.tenant_id, tenant_id),
            inArray(tables.policies_table.name, [...policies])
          )
        );

      // Attach policies to role
      await tx
        .insert(tables.role_with_policies)
        .values(
          existingPolicies.map(
            (policy) =>
              ({
                role_id: role.id,
                policy_id: policy.id,
              }) as NonNullable<
                PostgresRepository["tables"]
              >["role_with_policies"]["$inferInsert"]
          )
        )
        .onConflictDoNothing();
    });
  }

  async remove_policies_from_role(
    tenant_id: string,
    roleName: string,
    policies: Set<string>
  ): Promise<void> {
    const tables = this.tables!;
    await this.db.transaction(async (tx) => {
      // Find role
      const [role] = await tx
        .select({ id: tables.roles_table.id })
        .from(tables.roles_table)
        .where(
          and(
            eq(tables.roles_table.tenant_id, tenant_id),
            eq(tables.roles_table.name, roleName)
          )
        );

      if (!role?.id) throw new Error("Role not found");

      // Find policies within the current isolation
      const existingPolicies = await tx
        .select({ id: tables.policies_table.id })
        .from(tables.policies_table)
        .where(
          and(
            eq(tables.policies_table.tenant_id, tenant_id),
            inArray(tables.policies_table.name, [...policies])
          )
        );

      if (!existingPolicies.length) throw new Error("No policies found");

      // Remove role-policy associations
      await tx.delete(tables.role_with_policies).where(
        and(
          eq(tables.role_with_policies.role_id, role.id),
          inArray(
            tables.role_with_policies.policy_id,

            existingPolicies.map((policy) => policy.id)
          )
        )
      );
    });
  }

  async get_role_policies(
    tenant_id: string,
    roleName: string
  ): Promise<{ name: string }[]> {
    const tables = this.tables!;

    const [role] = await this.db
      .select({ id: tables.roles_table.id })
      .from(tables.roles_table)
      .where(
        and(
          eq(tables.roles_table.tenant_id, tenant_id),
          eq(tables.roles_table.name, roleName)
        )
      );

    if (!role) return [];

    return await this.db
      .select({ name: tables.policies_table.name })
      .from(tables.role_with_policies)
      .innerJoin(
        tables.policies_table,
        eq(tables.role_with_policies.policy_id, tables.policies_table.id)
      )
      .where(eq(tables.role_with_policies.role_id, role.id));
  }

  async attach_roles_to_user(
    tenant_id: string,
    user_id: string,
    roles: Set<string>
  ): Promise<void> {
    const tables = this.tables!;

    await this.db.transaction(async (tx) => {
      const existingRoles = await tx
        .select({ id: tables.roles_table.id })
        .from(tables.roles_table)
        .where(
          and(
            eq(tables.roles_table.tenant_id, tenant_id),
            inArray(tables.roles_table.name, [...roles])
          )
        );

      await tx
        .insert(tables.user_with_roles)
        .values(
          existingRoles.map(
            (role) =>
              ({
                user_id: user_id,
                role_id: role.id,
                tenant_id: tenant_id,
              }) as NonNullable<
                PostgresRepository["tables"]
              >["user_with_roles"]["$inferInsert"]
          )
        )
        .onConflictDoNothing();
    });
  }

  async remove_roles_from_user(
    tenant_id: string,
    user_id: string,
    roles: Set<string>
  ): Promise<void> {
    const tables = this.tables!;

    const existingRoles = await this.db
      .select({ id: tables.roles_table.id })
      .from(tables.roles_table)
      .where(
        and(
          eq(tables.roles_table.tenant_id, tenant_id),
          inArray(tables.roles_table.name, [...roles])
        )
      );

    if (!existingRoles.length) throw new Error("No roles found");

    await this.db.delete(tables.user_with_roles).where(
      and(
        eq(tables.user_with_roles.user_id, user_id),
        inArray(
          tables.user_with_roles.role_id,

          existingRoles.map((role) => role.id)
        )
      )
    );
  }

  async attach_policies_to_user(
    tenant_id: string,
    user_id: string,
    policies: Set<string>
  ): Promise<void> {
    const tables = this.tables!;
    await this.db.transaction(async (tx) => {
      const existingPolicies = await tx
        .select({ id: tables.policies_table.id })
        .from(tables.policies_table)
        .where(
          and(
            eq(tables.policies_table.tenant_id, tenant_id),
            inArray(tables.policies_table.name, [...policies])
          )
        );

      await tx
        .insert(tables.user_with_policies)
        .values(
          existingPolicies.map(
            (policy) =>
              ({
                user_id,
                policy_id: policy.id,
                tenant_id,
              }) as NonNullable<
                PostgresRepository["tables"]
              >["user_with_policies"]["$inferInsert"]
          )
        )
        .onConflictDoNothing();
    });
  }

  async delete_policies_from_user(
    tenant_id: string,
    user_id: string,
    policies: Set<string>
  ): Promise<void> {
    const tables = this.tables!;

    const existingPolicies = await this.db
      .select({ id: tables.policies_table.id })
      .from(tables.policies_table)
      .where(
        and(
          eq(tables.policies_table.tenant_id, tenant_id),
          inArray(tables.policies_table.name, [...policies])
        )
      );

    if (!existingPolicies.length) throw new Error("No policies found");

    await this.db.delete(tables.user_with_policies).where(
      and(
        eq(tables.user_with_policies.user_id, user_id),
        inArray(
          tables.user_with_policies.policy_id,

          existingPolicies.map((policy) => policy.id)
        )
      )
    );
  }

  async get_user_policies(
    tenant_id: string,
    user_id: string
  ): Promise<{ name: string }[]> {
    const tables = this.tables!;

    return await this.db
      .select({ name: tables.policies_table.name })
      .from(tables.user_with_policies)
      .innerJoin(
        tables.policies_table,
        eq(tables.user_with_policies.policy_id, tables.policies_table.id)
      )
      .where(
        and(
          eq(tables.user_with_policies.user_id, user_id),
          eq(tables.policies_table.tenant_id, tenant_id)
        )
      );
  }

  async get_user_roles(
    tenant_id: string,
    user_id: string
  ): Promise<{ name: string }[]> {
    const tables = this.tables!;

    return await this.db
      .select({ name: tables.roles_table.name })
      .from(tables.user_with_roles)
      .innerJoin(
        tables.roles_table,
        eq(tables.user_with_roles.role_id, tables.roles_table.id)
      )
      .where(
        and(
          eq(tables.user_with_roles.user_id, user_id),
          eq(tables.roles_table.tenant_id, tenant_id)
        )
      );
  }

  async list_user_permissions_from_role(
    tenant_id: string,
    user_id: string
  ): Promise<PermissionType[]> {
    const tables = this.tables!;

    return await this.db
      .selectDistinct({
        resource: tables.permissions_table.resource,
        action: tables.permissions_table.action,
        Effect: tables.policy_with_permissions.effect,
      })
      .from(tables.user_with_roles)
      .innerJoin(
        tables.role_with_policies,
        eq(tables.role_with_policies.role_id, tables.user_with_roles.role_id)
      )
      .innerJoin(
        tables.policies_table,
        eq(tables.policies_table.id, tables.role_with_policies.policy_id)
      )
      .innerJoin(
        tables.policy_with_permissions,
        eq(tables.policy_with_permissions.policy_id, tables.policies_table.id)
      )
      .innerJoin(
        tables.permissions_table,
        eq(
          tables.permissions_table.id,
          tables.policy_with_permissions.permission_id
        )
      )
      .where(
        and(
          eq(tables.user_with_roles.user_id, user_id),
          eq(tables.user_with_roles.tenant_id, tenant_id),
          eq(tables.policies_table.tenant_id, tenant_id)
        )
      );
  }

  async list_user_permissions_from_policies(
    tenant_id: string,
    user_id: string
  ): Promise<PermissionType[]> {
    const tables = this.tables!;

    return await this.db
      .selectDistinct({
        resource: tables.permissions_table.resource,
        action: tables.permissions_table.action,
        Effect: tables.policy_with_permissions.effect,
      })
      .from(tables.user_with_policies)
      .innerJoin(
        tables.policies_table,
        eq(tables.policies_table.id, tables.user_with_policies.policy_id)
      )
      .innerJoin(
        tables.policy_with_permissions,
        eq(tables.policy_with_permissions.policy_id, tables.policies_table.id)
      )
      .innerJoin(
        tables.permissions_table,
        eq(
          tables.permissions_table.id,
          tables.policy_with_permissions.permission_id
        )
      )
      .where(
        and(
          eq(tables.user_with_policies.user_id, user_id),
          eq(tables.user_with_policies.tenant_id, tenant_id),
          eq(tables.policies_table.tenant_id, tenant_id)
        )
      );
  }

  /**
   * Add one permission. Idempotent: returns the existing row if it exists.
   */
  async add_permission({
    resource,
    action,
  }: SystemPermissionType): Promise<PermissionRow> {
    const { permissions_table } = this.tables!;

    const [inserted] = await this.db
      .insert(permissions_table)
      .values({ resource, action })
      .onConflictDoNothing()
      .returning({
        id: permissions_table.id,
        resource: permissions_table.resource,
        action: permissions_table.action,
      });

    if (inserted) return inserted;

    // already existed, fetch it

    const [existing] = await this.db
      .select({
        id: permissions_table.id,
        resource: permissions_table.resource,
        action: permissions_table.action,
      })
      .from(permissions_table)
      .where(
        and(
          eq(permissions_table.resource, resource),
          eq(permissions_table.action, action)
        )
      )
      .limit(1);

    return existing!;
  }

  /**
   * Remove one permission. Returns the deleted row, or null if it didn't exist.
   * Cascades to policy_with_permissions via the FK's onDelete: "cascade".
   */
  async remove_permission({
    resource,
    action,
  }: SystemPermissionType): Promise<PermissionRow | null> {
    const { permissions_table } = this.tables!;

    const [deleted] = await this.db
      .delete(permissions_table)
      .where(
        and(
          eq(permissions_table.resource, resource),
          eq(permissions_table.action, action)
        )
      )
      .returning({
        id: permissions_table.id,
        resource: permissions_table.resource,
        action: permissions_table.action,
      });

    return deleted ?? null;
  }

  /**
   * List every permission defined in the system.
   */
  async list_system_permissions(): Promise<PermissionRow[]> {
    const { permissions_table } = this.tables!;

    return this.db
      .select({
        id: permissions_table.id,
        resource: permissions_table.resource,
        action: permissions_table.action,
      })
      .from(permissions_table)
      .orderBy(permissions_table.resource, permissions_table.action);
  }

  async save_system_permissions(
    permissions: SystemPermissionType[]
  ): Promise<void> {
    const { permissions_table } = this.tables!;
    if (!permissions.length) return;

    // de-dupe input by "resource:action"
    const unique = [
      ...new Map(
        permissions.map((p) => [`${p.resource}:${p.action}`, p])
      ).values(),
    ];

    await this.db
      .insert(permissions_table)
      .values(unique.map(({ resource, action }) => ({ resource, action })))
      .onConflictDoNothing();
  }
}
