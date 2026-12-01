<div align="center">

<a href="https://github.com/gitmahin/rbac-kit">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/gitmahin/rbac-kit/blob/main/public/logo-dark.png">
    <img src="https://github.com/gitmahin/rbac-kit/blob/main/public/logo.png" alt="RBAC Kit logo" width="350">
  </picture>
</a>

# RBAC Kit

<div align="center">

**Type-safe multi-tenant RBAC (Role-Based Access Control) for Node.js, designed to manage roles, permissions, and access control across isolated tenants and applications.**

[![npm version](https://img.shields.io/npm/v/@rbac-kit/node?style=for-the-badge&logo=npm&color=cb3837)](https://www.npmjs.com/package/@rbac-kit/node)
[![npm downloads](https://img.shields.io/npm/dm/@rbac-kit/node?style=for-the-badge&logo=npm&color=blue)](https://www.npmjs.com/package/@rbac-kit/node)
[![License](https://img.shields.io/github/license/gitmahin/rbac-kit?style=for-the-badge&color=green)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[![Stars](https://img.shields.io/github/stars/gitmahin/rbac-kit?style=flat-square&logo=github)](https://github.com/gitmahin/rbac-kit/stargazers)
[![Forks](https://img.shields.io/github/forks/gitmahin/rbac-kit?style=flat-square&logo=github)](https://github.com/gitmahin/rbac-kit/network/members)
[![Issues](https://img.shields.io/github/issues/gitmahin/rbac-kit?style=flat-square)](https://github.com/gitmahin/rbac-kit/issues)
[![Pull Requests](https://img.shields.io/github/issues-pr/gitmahin/rbac-kit?style=flat-square)](https://github.com/gitmahin/rbac-kit/pulls)
[![Last Commit](https://img.shields.io/github/last-commit/gitmahin/rbac-kit?style=flat-square)](https://github.com/gitmahin/rbac-kit/commits)

</div>

<br />

[**Documentation**](https://github.com/gitmahin/rbac-kit/tree/main/packages/node#readme) &nbsp;•&nbsp;
[**Report Bug**](https://github.com/gitmahin/rbac-kit/issues/new?template=bug_report.yaml) &nbsp;•&nbsp;
[**Request Feature**](https://github.com/gitmahin/rbac-kit/issues/new?template=feature_request.yaml)

<br />

<a href="https://github.com/gitmahin/rbac-kit/stargazers"><img src="https://img.shields.io/badge/%E2%AD%90_Star_this_repo-yellow?style=for-the-badge" alt="Star this repo" /></a>
<a href="https://github.com/gitmahin/rbac-kit/fork"><img src="https://img.shields.io/badge/%F0%9F%8D%B4_Fork-blue?style=for-the-badge" alt="Fork" /></a>

</div>

---

## Table of Contents

- [Choosing an adapter](#choosing-an-adapter)
- [Installation](#installation)
- [Core concepts](#core-concepts)
- [TinyLocalAdapter and TinyRedisAdapter](#tinylocaladapter-and-tinyredisadapter)
- [LocalAdapter](#localadapter)
- [HybridAdapter](#hybridadapter)
- [Return values](#return-values)
- [Complexity](#complexity)
- [Known limitations](#known-limitations)
- [Migrating from 1.6.0](#migrating-from-160)
- [License](#license)

## Choosing an adapter

| | TinyLocalAdapter | TinyRedisAdapter | LocalAdapter | HybridAdapter |
|---|---|---|---|---|
| Model | role → permissions | role → permissions | user → roles / policies → permissions | user → roles / policies → permissions |
| Storage | Memory | Redis Sets | Memory | PostgreSQL (source of truth) + Redis cache |
| API | Sync | Async | Sync | Async |
| Subject of a check | A role | A role | One user held by the instance | Any user (`user_id` per call) |
| Multi-tenant | n/a | Key prefix | n/a | `isolation_id` |
| Best for | Tests, small apps | Shared role checks across instances | Many roles, policies and permissions in one process | Production apps with users, persistence and several instances |

## Installation

```bash
npm install @rbac-kit/node
```

| Adapter | Extra requirements |
|---|---|
| `TinyLocalAdapter`, `LocalAdapter` | none |
| `TinyRedisAdapter` | [`redis`](https://www.npmjs.com/package/redis) (node-redis) and Redis **6.2+** (`SMISMEMBER`) |
| `HybridAdapter` | `redis` and Redis **7.0+** (`EXPIRE ... NX`), `drizzle-orm` with a PostgreSQL driver such as `pg`, and `uuid` |

## Core concepts

- **Permission**: a string, by convention `resource:action` (`"post:delete"`). Checks are exact matches. Wildcards are accepted only in the pattern APIs.
- **Tiny adapters**: a **role** is a named set of permissions.
- **LocalAdapter and HybridAdapter**:
  - A **policy** is a named set of permissions.
  - A **role** is a named set of policies.
  - A **user** has roles and can also have policies directly.
  - A user's effective permissions are the union of the permissions of their direct policies and of the policies of all their roles. Permissions are additive, and there are no deny rules.
- **Pattern**: a glob such as `*:create` or `post:*`, matched against permission strings.
- **Isolation** (HybridAdapter): a tenant. Roles and policies are unique per `(isolation_id, name)`.
- **`"__EMPTY__"` placeholder** (tiny adapters): `addRole` stores it so an empty role still exists. It appears in `getPermissions`.

All adapters are created with the factory:

```typescript
import { createRbacStorage } from "@rbac-kit/node";

createRbacStorage(TinyLocalAdapter);
createRbacStorage(TinyRedisAdapter, redisClient, "prefix");
createRbacStorage(LocalAdapter);
createRbacStorage(HybridAdapter, config);
```

## TinyLocalAdapter and TinyRedisAdapter

The two tiny adapters share one API. `TinyLocalAdapter` is synchronous and `TinyRedisAdapter` returns Promises, so code that uses `await` runs on both.

```typescript
import { createClient } from "redis";
import { createRbacStorage, TinyRedisAdapter, TinyLocalAdapter } from "@rbac-kit/node";

const client = createClient({ url: "redis://localhost:6379" });
await client.connect();

// roles are stored as `rbac:username:<role>`
const storage = createRbacStorage(TinyRedisAdapter, client, "rbac:username");
// or: const storage = createRbacStorage(TinyLocalAdapter);

await storage.addRole("admin");
await storage.addMPermissions("admin", ["post:read", "post:write", "post:delete"]);

await storage.hasPermission("admin", "post:read");                       // true
await storage.hasBulkPermissions("admin", ["post:read", "post:write"]);  // true (AND)
await storage.getHasPermissions("admin", ["post:read", "post:ban"]);     // ["post:read"]
await storage.getHasPermissions("admin", ["post:read", "post:ban"], "number"); // [1, 0]
```

### Methods

| Method | Description | Returns |
|---|---|---|
| `addRole(role, options?)` | Create a role, optionally copy permissions (see below) | `success` / `nochange` / `failed` |
| `addPermission(role, permission)` | Add one permission. Creates the role if missing | `success` / `nochange` / `failed` |
| `addMPermissions(role, permissions[])` | Add many permissions. Creates the role if missing | `success` / `nochange` / `failed` |
| `extendPermissions({ extend_from, extend_to, pattern?, enableCaseInsensitive? })` | Copy permissions between roles | `success` / `nochange` / `failed` |
| `hasRole(role)` | Does the role exist? | `boolean` |
| `getPermissions(role)` | All permissions of a role. `[]` for an empty or unknown role | `string[]` |
| `hasPermission(role, permission)` | Exact match | `boolean` |
| `hasPermissionByPattern(role, pattern, options?)` | Does the role hold a permission matching the pattern? | `boolean` or `string[]` |
| `hasBulkPermissions(role, permissions[])` | `true` only if **all** exist (AND). `false` for an empty role or list | `boolean` |
| `getHasPermissions(role, permissions[], output?)` | Matching permissions (`"string"`, default) or `1`/`0` flags in input order (`"number"`) | `string[]` / `number[]` |
| `removePermissions(role, permissions[])` | Remove permissions | `success` / `nochange` / `failed` |
| `deleteRole(role)` | Delete a role | `success` / `nochange` |
| `getRoles()` | List role names | `string[]` |
| `loadFromRedis(client, uid)` | `TinyLocalAdapter` only: load roles from Redis | `Promise<success / failed>` |

### Copy Permissions From Other Roles

```typescript
await storage.addMPermissions("customer", ["order:create", "order:delete"]);

await storage.addRole("support", { extends: ["customer"] });                         // both permissions
await storage.addRole("creator", { extends: ["customer"], pattern: "*:create" });    // order:create
await storage.addRole("remover", {
  extends: ["customer"],
  pattern: "*:Delete",
  enableCaseInsensitive: true,
});                                                                                  // order:delete
```

It copies permissions at call time. Later changes to the source role are not propagated.

| `addRole` options | Result |
|---|---|
| `extends: ["a"]` | Copies all permissions of `a` |
| `extends` + `pattern` | Copies only matching permissions |
| `pattern: ""` | Copies nothing |
| `extends: []` or only missing roles | Copies nothing; missing roles are skipped |
| `role: ""` | `failed` |

### Pattern queries

```typescript
await storage.hasPermissionByPattern("admin", "*:create");   // true / false
await storage.hasPermissionByPattern("admin", "*:create", { get_matched_permissions: true });
// ["post:create", "order:create"]
await storage.hasPermissionByPattern("admin", "*:CREATE", { enableCaseInsensitive: true });
```

An empty `role` or `pattern`, or an unknown role, returns `false` (or `[]` with `get_matched_permissions`).

### extendPermissions

```typescript
await storage.extendPermissions({
  extend_from: ["viewer", "editor"],
  extend_to: ["admin", "moderator"],
  pattern: "post:*",   // optional
});
```

- `failed` if either list is empty.
- Missing source roles and empty-string names are skipped.
- `nochange` if nothing was collected (target roles are not created).
- Permissions are merged without duplicates, existing target permissions are kept, and sources are not modified.
- An empty `pattern` copies everything.

### loadFromRedis

```typescript
const local = createRbacStorage(TinyLocalAdapter);
await local.loadFromRedis(client, "rbac:username");
local.hasPermission("admin", "post:read"); // sync, no network call
```

Scans keys matching `rbac:username*` of type `set` across all `SCAN` pages, reads them with `SMEMBERS` in one `MULTI`, and merges them into local roles. It returns `failed` if nothing matches. It is a snapshot, so call it again to refresh. The role name is the part of the key after the last `:`.

### Redis data model

Each role is one Redis Set at `<prefix>:<role>`:

```
rbac:username:admin  -> { "__EMPTY__", "post:read", "post:write" }
```

| Operation | Redis command |
|---|---|
| `addRole` | `SADD key __EMPTY__` |
| `addPermission` / `addMPermissions` | `SADD key member [member ...]` |
| `getPermissions`, `hasPermissionByPattern` | `SMEMBERS key` |
| `hasPermission` | `SISMEMBER key member` |
| `hasBulkPermissions` / `getHasPermissions` | `SMISMEMBER key member [member ...]` |
| `hasRole` | `EXISTS key` |
| `removePermissions` | `SREM key member [member ...]` |
| `deleteRole` | `DEL key` |
| `getRoles` | `SCAN <cursor> MATCH <prefix>:* COUNT 100` until the cursor is `0` |

## LocalAdapter

An in-memory adapter for the policy model. One instance holds the policies and roles plus **one user context**, so there is no `user_id` argument. Permissions are flattened into a single `Set` the first time a check runs, and later checks are `Set` lookups.

```typescript
import { createRbacStorage, LocalAdapter } from "@rbac-kit/node";

const rbac = createRbacStorage(LocalAdapter);

// policies: sets of permissions
rbac.createPolicy("post-editor");
rbac.attachPermissions("post-editor", ["post:read", "post:write"]);
rbac.attachPermissions("post-editor", [{ resource: "post", action: "delete" }]);

// roles: sets of policies
rbac.createRole("editor");
rbac.attachPoliciesToRole("editor", ["post-editor"]);

// the user: roles and/or direct policies
rbac.attachRolesToUser(["editor"]);
rbac.attachPoliciesToUser(["audit-reader"]);

rbac.hasPermission("post:write");                          // true
rbac.hasPermission({ resource: "post", action: "write" }); // true
rbac.hasBulkPermissions(["post:read", "post:write"]);      // true (AND)
rbac.hasPermissionsByPattern("post:*");                    // true
rbac.listUserPermissionsByPattern("*:read");               // ["post:read", ...]
rbac.getHasPermissions(["post:read", "post:ban"]);         // ["post:read"]
```

### Methods

| Group | Method |
|---|---|
| Policy | `createPolicy(name)` |
| | `attachPermissions(policy, permissions[])` |
| | `revokePermissions(policy, permissions[])` |
| | `listPolicyPermissions(policy)` |
| | `deletePolicy(name: string)` |
| Role | `createRole(name)` |
| | `attachPoliciesToRole(role, policies[])` |
| | `removePoliciesFromRole(role, policies[])` |
| | `listRolePolicies(role)` |
| | `deleteRole(name: string)` |
| User | `attachRolesToUser(roles[])` |
| | `attachPoliciesToUser(policies[])` |
| | `removeRolesFromUser(roles[])` |
| | `removePoliciesFromUser(policies[])` |
| | `listUserRoles()` / `listUserPolicies()` |
| Checks | `hasPermission(permission)` |
| | `hasBulkPermissions(permissions[])` |
| | `hasPermissionsByPattern(pattern, options?)` |
| | `listUserPermissionsByPattern(pattern, options?)` |
| | `getHasPermissions(permissions[])` |

An empty `pattern` returns `false` or `[]`.

## HybridAdapter

PostgreSQL (through [Drizzle ORM](https://orm.drizzle.team)) is the source of truth, and Redis caches each user's effective permissions. It is multi-tenant through `isolation_id`, and every method is async and takes a `user_id`.

### 1. Define your schema

```typescript
import { pgTable } from "drizzle-orm/pg-core";
import * as t from "drizzle-orm/pg-core";
import { v4 as uuidv4 } from "uuid";
import { getTablesAndRelations } from "@rbac-kit/node";

// your own users table: a uuid primary key plus a unique isolation column
export const users_table = pgTable("users_table", {
  id: t.uuid().unique().primaryKey().notNull().$defaultFn(uuidv4),
  name: t.varchar({ length: 200 }),
  isolation: t.varchar({ length: 100 }).unique(), // it can be another table
});

export const tables = getTablesAndRelations({
  user_reference_id: users_table.id,
  isolation_reference_id: users_table.isolation,
});

// Destructure the generated RBAC tables
const {
  roles_table,
  policies_table,
  permissions_table,
  usersWithPolicies,
  rolesWithPolicies,
  policiesWithPermissions,
  usersWithRoles,
} = tables;

// Export every table. drizzle-kit only creates the tables it finds exported from your schema file.
export {
  roles_table,
  policies_table,
  permissions_table,
  usersWithPolicies,
  rolesWithPolicies,
  policiesWithPermissions,
  usersWithRoles,
};

// Register these tables in your Drizzle relations (`defineRelations`), using the same definitions as in the example below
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
      users: r.many.usersWithPolicies(),
    },
    permissions_table: {
      policies: r.many.policiesWithPermissions(),
    },
    roles_table: {
      policies: r.many.rolesWithPolicies(),
      users: r.many.usersWithRoles(),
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
```

> [!NOTE]
> `isolation` uses `varchar` to support flexible isolation identifiers, including UUIDs, slugs, and other string-based identifiers.

Then generate and run migrations with `drizzle-kit`.

| Table | Purpose |
|---|---|
| `roles_table` | Roles, unique per `(isolation_id, name)` |
| `policies_table` | Policies, unique per `(isolation_id, name)` |
| `permissions_table` | Shared `(resource, action)` pairs |
| `roles_with_policies` | role ↔ policy |
| `policies_with_permissions` | policy ↔ permission |
| `users_with_roles` | user ↔ role |
| `users_with_policies` | user ↔ policy |

### 2. Create the adapter

```typescript
import { drizzle } from "drizzle-orm/node-postgres";
import { createClient } from "redis";
import { createRbacStorage, HybridAdapter } from "@rbac-kit/node";

export const db = drizzle("postgresql://user:pass@localhost:5432/db");

export const client = createClient({ url: "redis://localhost:6379" });
await client.connect();

export const rbac = createRbacStorage(HybridAdapter, {
  isolation_id: "MyCompany",
  dbClient: db,
  tables,
  redis: client,
  redis_key: "rbachybrid",
  options: {
    cache: {
      all_permissions: { seconds: 20 },
      permissions_by_pattern: { seconds: 20 },
    },
    on_data_change: { clear_cache: true },
  },
});
```

### 3. Use it

```typescript
await rbac.createPolicy({ name: "post-editor", desc: "Edit posts" });
await rbac.attachPermissions("post-editor", [
  { resource: "post", action: "read" },
  { resource: "post", action: "write" },
]);

await rbac.createRole("editor");
await rbac.attachPoliciesToRole("editor", ["post-editor"]);
await rbac.attachRolesToUser(userId, ["editor"]);

await rbac.hasPermission(userId, "post:write");                                 // true
await rbac.hasPermission(userId, { resource: "post", action: "write" });       // true
await rbac.hasBulkPermissions(userId, ["post:read", "post:write"]);             // true (AND)
await rbac.hasPermissionsByPattern(userId, "post:*");                           // true
await rbac.listUserPermissionsByPattern(userId, "*:read");                      // ["post:read"]
await rbac.getHasPermissions(userId, ["post:read", "post:ban"]);                // ["post:read"]
```

### Methods

| Group | Method |
|---|---|
| Policy | `createPolicy({ name, desc? })` |
| | `attachPermissions(policy, permissions[])` |
| | `revokePermissions(policy, permissions[])` |
| | `listPolicyPermissions(policy)` |
| | `deletePolicy(name: string)` |
| Role | `createRole(name)` |
| | `attachPoliciesToRole(role, policies[])` |
| | `removePoliciesFromRole(role, policies[])` |
| | `listRolePolicies(role)` |
| | `deleteRole(name: string)` |
| User | `attachRolesToUser(user_id, roles[])` |
| | `attachPoliciesToUser(user_id, policies[])` |
| | `removeRolesFromUser(user_id, roles[])` |
| | `removePoliciesFromUser(user_id, policies[])` |
| | `listUserRoles(user_id)` |
| | `listUserPolicies(user_id)` |
| Checks | `hasPermission(user_id, permission)` |
| | `hasBulkPermissions(user_id, permissions[])` |
| | `hasPermissionsByPattern(user_id, pattern, options?)` |
| | `listUserPermissionsByPattern(user_id, pattern, options?)` |
| | `getHasPermissions(user_id, permissions[])` |
| Cache | `clearAllCache()`, `clearSingleUserCache(user_id)` |

- `attachPermissions` and `revokePermissions` take `{ resource, action }` objects. Checks accept strings or objects.
- Write methods run inside a transaction where they touch several tables. If a role or policy does not exist in the current isolation, the call returns `failed` and nothing is written.
- Roles and policies are looked up within `isolation_id` only.

### Caching

A check loads the user's effective permissions with one query and caches them in a Redis Set:

```
<redis_key>:<isolation_id>:<user_id>             -> { "post:read", "post:write", ... }
<redis_key>:<isolation_id>:<user_id>:<pattern>   -> matches of listUserPermissionsByPattern
```

| Option | Default | Description |
|---|---|---|
| `cache.all_permissions.seconds` | `30` | TTL of the effective-permissions cache |
| `cache.all_permissions.mode` | `"NX"` | `EXPIRE` mode (needs Redis 7.0+) |
| `cache.all_permissions.disable_cache` | `false` | Always read from PostgreSQL |
| `cache.permissions_by_pattern.*` | same | Same options for pattern results |
| `on_data_change.clear_cache` | `true` | Clear the isolation's cache after every write |

With `clear_cache: false`, permission changes become visible only after the TTL expires. Clearing removes every cached key under `<redis_key>:<isolation_id>:*` (all users of that isolation) with `SCAN` + `UNLINK`.

### Pattern syntax

Patterns support two wildcards:

| Wildcard | Matches |
|---|---|
| `*` | Any run of characters, including none, and including `:` |
| `?` | Exactly one character |

| Pattern | Matches |
|---|---|
| `post:*` | `post:read`, `post:write`, `post:comment:read` |
| `*:read` | `post:read`, `user:read` |
| `p*:r*` | `post:read` |
| `post:?ead` | `post:read`, `post:lead` |
| `*` | every permission (including the `"__EMPTY__"` placeholder on tiny adapters) |

## Return values

| Value | Meaning |
|---|---|
| `"success"` | The call succeeded |
| `"nochange"` | Valid call, nothing to change |
| `"failed"` | Invalid input, missing role or policy, or a database error |

These come from `MESSAGE` in `@rbac/constants`. A few differences:

- `LocalAdapter.createPolicy` returns `nochange` for a duplicate. `HybridAdapter.createPolicy` and `createRole` return `failed`.
- `HybridAdapter` attach methods return `success` even when the link already existed, and remove methods return `success` when there was nothing to remove.
- `LocalAdapter` attach methods **throw** for unknown roles or policies, while `HybridAdapter` returns `failed`.

## Complexity

`k` = items passed in, `p` = permissions in a role, `r` = roles, `N` = keys in Redis, `E` = a user's effective permissions, `S` = total size of the permission sets of the user's policies.

| Operation | TinyLocalAdapter | TinyRedisAdapter | LocalAdapter |
|---|---|---|---|
| Create role / policy | O(1) | O(1) | O(1) |
| Add / attach / revoke `k` items | O(k) | O(k) | O(k) |
| `hasPermission` | O(1) | O(1) | O(1) |
| `hasBulkPermissions`, `getHasPermissions` | O(k) | O(k) | O(k) |
| Pattern check / list | O(p) | O(p) | O(E) |
| Build the effective set | n/a | n/a | O(S), once per change |
| `getRoles` | O(r) | O(N) | n/a |

**HybridAdapter:**

- **Check with a warm cache:** one Redis `SMEMBERS` of the user's effective permissions, O(E).
- **Check with a cold cache:** one PostgreSQL query (a multi-join `SELECT DISTINCT`) plus a Redis `SADD`.
- **Write:** one transaction, plus a cache clear that scans the isolation's keys.

## Known limitations

- **Additive only.** There are no deny rules or permission boundaries.
- **LocalAdapter holds one user.** Policies, roles and the user are stored on the instance, so use one instance per user context or use `HybridAdapter` for many users.
- **Copy Permissions** (tiny adapters). Changes to the source role are not propagated.
- **HybridAdapter requires Redis 7.0+**

## Migrating from 1.6.0

The storage classes were renamed. The tiny adapters keep the old API:

| 1.6.0 | Now |
|---|---|
| `LocalStorage` | `TinyLocalAdapter` |
| `RedisStorage` | `TinyRedisAdapter` |

## License

MIT
