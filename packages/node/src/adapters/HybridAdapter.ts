import { pgTable } from "drizzle-orm/pg-core";
import { v4 as uuidv4 } from "uuid";
import * as t from "drizzle-orm/pg-core";

const timestamps = {
  udpated_at: t.timestamp({ withTimezone: true }).$onUpdateFn(() => new Date()),
  created_at: t
    .timestamp({ withTimezone: true })
    .notNull()
    .$defaultFn(() => new Date()),
};

export class HybridAdapter {
  getTablesAndRelations({
    user_reference_id,
  }: {
    user_reference_id: t.PgUUIDBuilder | t.PgColumn<any>;
  }) {
    const roles_table = pgTable("roles_table", {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      name: t.varchar({ length: 100 }).notNull(),
      desc: t.varchar({ length: 500 }),
      ...timestamps,
    });

    const policies_table = pgTable("policies_table", {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      name: t.varchar({ length: 100 }).notNull(),
      desc: t.varchar({ length: 500 }),
      ...timestamps,
    });

    const permissions_table = pgTable("permissions_table", {
      id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
      resource: t.varchar({ length: 100 }).notNull(),
      action: t.varchar({ length: 100 }).notNull(),
    });

    const rolesWithPolicies = pgTable("roles_with_policies", {
      role_id: t
        .uuid()
        .notNull()
        .references(() => roles_table.id, { onDelete: "cascade" }),
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
    });

    const usersWithRoles = pgTable("users_with_roles", {
      user_id: t
        .uuid()
        .notNull()
        .references(() => user_reference_id as any, { onDelete: "cascade" }),
      role_id: t
        .uuid()
        .notNull()
        .references(() => roles_table.id, { onDelete: "cascade" }),
    });

    const usersWithPolicies = pgTable("users_with_policies", {
      user_id: t
        .uuid()
        .notNull()
        .references(() => user_reference_id as any, { onDelete: "cascade" }),
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
    });

    const policiesWithPermissions = pgTable("policies_with_permissions", {
      policy_id: t
        .uuid()
        .notNull()
        .references(() => policies_table.id, { onDelete: "cascade" }),
      permission_id: t
        .uuid()
        .notNull()
        .references(() => permissions_table.id, { onDelete: "cascade" }),
    });

    return {
      roles_table,
      policies_table,
      permissions_table,
      usersWithPolicies,
      rolesWithPolicies,
      policiesWithPermissions,
      usersWithRoles,
    };
  }
}
