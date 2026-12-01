import { getTablesAndRelations, HybridAdapter } from "@/adapters";
import { createRbacStorage } from "@/createRbacStorage";

import { defineRelations } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable } from "drizzle-orm/pg-core";
import * as t from "drizzle-orm/pg-core";
import { createClient } from "redis";
import { v4 as uuidv4 } from "uuid";

export const users_table = pgTable("users_table", {
  id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
  name: t.varchar({ length: 200 }),
  isolation: t.varchar({ length: 100 }).unique(),
});

const tables = getTablesAndRelations({
  user_reference_id: users_table.id,
  isolation_reference_id: users_table.isolation,
});

const {
  roles_table,
  policies_table,
  permissions_table,
  usersWithPolicies,
  rolesWithPolicies,
  policiesWithPermissions,
  usersWithRoles,
} = tables;

export {
  roles_table,
  policies_table,
  permissions_table,
  usersWithPolicies,
  rolesWithPolicies,
  policiesWithPermissions,
  usersWithRoles,
};

export const relations = defineRelations(
  {
    roles_table,
    policies_table,
    permissions_table,
    usersWithPolicies,
    rolesWithPolicies,
    policiesWithPermissions,
    usersWithRoles,
    users_table,
  },
  (r) => ({
    users_table: {
      policies: r.many.usersWithPolicies(),
      roles: r.many.usersWithRoles(),
    },
    policies_table: {
      permissions: r.many.policiesWithPermissions(),
      roles: r.many.rolesWithPolicies(),
      user: r.many.usersWithPolicies(),
    },
    permissions_table: {
      policies: r.many.policiesWithPermissions(),
    },
    roles_table: {
      policies: r.many.rolesWithPolicies(),
      user: r.many.usersWithRoles(),
    },
    policiesWithPermissions: {
      policy: r.one.policies_table({
        from: r.policiesWithPermissions.policy_id,
        to: r.policies_table.id,
      }),
      permission: r.one.permissions_table({
        from: r.policiesWithPermissions.permission_id,
        to: r.permissions_table.id,
      }),
    },
    rolesWithPolicies: {
      role: r.one.roles_table({
        from: r.rolesWithPolicies.role_id,
        to: r.roles_table.id,
      }),
      policy: r.one.policies_table({
        from: r.rolesWithPolicies.policy_id,
        to: r.policies_table.id,
      }),
    },
    usersWithPolicies: {
      user: r.one.users_table({
        from: r.usersWithPolicies.user_id,
        to: r.users_table.id,
      }),
      policy: r.one.policies_table({
        from: r.usersWithPolicies.policy_id,
        to: r.policies_table.id,
      }),
    },
    usersWithRoles: {
      user: r.one.users_table({
        from: r.usersWithRoles.user_id,
        to: r.users_table.id,
      }),
      role: r.one.roles_table({
        from: r.usersWithRoles.role_id,
        to: r.roles_table.id,
      }),
    },
  })
);

export const db = drizzle(
  "postgresql://postgres:postgres@localhost:5432/postgres",
  {
    relations: relations,
  }
);

const client = createClient({
  url: "redis://localhost:6379",
  username: "default",
  password: "default",
});
await client.connect();

export const storage = createRbacStorage(HybridAdapter, {
  isolation_id: "MyCompany",
  dbClient: db,
  tables,
  redis: client,
  redis_key: "rbachybrid",
  options: {
    cache: {
      permissions_by_pattern: {
        disable_cache: false,
        seconds: 20,
      },
      all_permissions: {
        disable_cache: false,
        seconds: 20,
      },
    },
    on_data_change: {
      clear_cache: false,
    },
  },
});
