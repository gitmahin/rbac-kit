/**
 * Manual live test for HybridAdapter (real PostgreSQL + real Redis, no mocks).
 *
 * Run:  npx tsx src/manual-test.ts
 *
 * Every check prints PASS/FAIL with the actual value. A failed check prints what was
 * expected and, when we already suspect the cause, a hint. Exit code is 1 if anything fails.
 * All test data is namespaced with a random run id and removed at the end.
 */
import { and, eq, inArray, like } from "drizzle-orm";
import { randomUUID } from "node:crypto";

// ---- adjust these three imports to your project ------------------------------------------
import { storage, db, tables, users_table } from "./database/relations"; // the file that creates `storage`
import { HybridAdapter } from "@/adapters";
import { createRbacStorage } from "@/createRbacStorage";
// -------------------------------------------------------------------------------------------

// must match the values used when `storage` was created
const ISO = "MyCompany";
const REDIS_KEY = "rbachybrid";

const OK = "success";
const NOCHANGE = "nochange";
const FAILED = "failed";

const redis: any = (HybridAdapter as any).redis;
const run = Date.now().toString(36);
const ISO_B = `OtherCo-${run}`;
const N = (s: string) => `${run}-${s}`;
const POST = `${run}_post`;
const USER = `${run}_user`;
const R = (resource: string, action: string) => ({ resource, action });
const KEY = (iso: string, uid: string) => `${REDIS_KEY}:${iso}:${uid}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ tiny test harness
let passed = 0;
let failed = 0;
const failures: {
  name: string;
  expected: unknown;
  actual: unknown;
  hint?: string;
}[] = [];

const norm = (v: unknown) =>
  Array.isArray(v)
    ? JSON.stringify([...v].map(String).sort())
    : JSON.stringify(v);
const short = (v: unknown) => {
  const s = JSON.stringify(v);
  return s && s.length > 110 ? s.slice(0, 107) + "..." : s;
};

function check(
  name: string,
  actual: unknown,
  expected: unknown,
  hint?: string
) {
  const ok = norm(actual) === norm(expected);
  if (ok) {
    passed++;
    console.log(`  ✅ ${name}  ->  ${short(actual)}`);
  } else {
    failed++;
    failures.push({ name, expected, actual, hint });
    console.log(`  ❌ ${name}`);
    console.log(`       expected: ${short(expected)}`);
    console.log(`       actual:   ${short(actual)}`);
    if (hint) console.log(`       hint:     ${hint}`);
  }
}

const section = (title: string) => console.log(`\n=== ${title} ===`);

async function attempt<T>(fn: () => Promise<T>): Promise<T | string> {
  try {
    return await fn();
  } catch (e: any) {
    return `THROWS: ${String(e?.message ?? e)
      .split("\n")[0]
      .slice(0, 90)}`;
  }
}

// ------------------------------------------------------------------ helpers
const DEFAULT_OPTIONS = {
  cache: {
    all_permissions: { seconds: 30 },
    permissions_by_pattern: { seconds: 30 },
  },
  on_data_change: { clear_cache: true },
};

/** A brand-new adapter instance: empty in-memory state, same DB + Redis. */
function fresh(isolation: string = ISO, options: any = DEFAULT_OPTIONS) {
  return createRbacStorage(HybridAdapter, {
    isolation_id: isolation,
    dbClient: db,
    tables,
    redis,
    redis_key: REDIS_KEY,
    options,
  });
}

const created = { users: [] as string[], owners: [] as string[] };

async function makeUser(label: string) {
  const [u] = await (db as any)
    .insert(users_table)
    .values({ name: `${run}-${label}` })
    .returning({ id: users_table.id });
  created.users.push(u.id);
  return u.id as string;
}

async function makeIsolationOwner(isolation: string) {
  const rows = await (db as any)
    .insert(users_table)
    .values({ name: `${run}-owner-${isolation}`, isolation })
    .onConflictDoNothing()
    .returning({ id: users_table.id });
  if (rows.length) created.owners.push(rows[0].id); // only delete what we created
}

// ------------------------------------------------------------------ fixtures
const reader = N("reader");
const writer = N("writer");
const editor = N("editor");
const PR = `${POST}:read`;
const UR = `${USER}:read`;
const PW = `${POST}:write`;

let A = "";
let B = "";
let C = "";
let D = "";

async function main() {
  console.log(
    `HybridAdapter manual test  |  run id: ${run}  |  isolation: ${ISO}`
  );
  await makeIsolationOwner(ISO);
  await makeIsolationOwner(ISO_B);
  A = await makeUser("A"); // will get role editor + direct policy writer
  B = await makeUser("B"); // nothing assigned
  C = await makeUser("C"); // scratch user for add/remove tests
  D = await makeUser("D"); // second cached user
  await storage.clearAllCache();

  // ================================================================== 1. POLICIES
  section("1. POLICIES");
  check(
    "createPolicy (new)",
    await storage.createPolicy({ name: reader, desc: "read things" }),
    OK
  );
  check(
    "createPolicy (duplicate name)",
    await storage.createPolicy({ name: reader }),
    FAILED
  );
  check(
    "createPolicy (empty name)",
    await storage.createPolicy({ name: "" }),
    FAILED
  );
  check(
    "createPolicy (name > 100 chars)",
    await storage.createPolicy({ name: "x".repeat(101) }),
    FAILED
  );
  check(
    "createPolicy writer",
    await storage.createPolicy({ name: writer }),
    OK
  );

  check(
    "attachPermissions (2 permissions)",
    await storage.attachPermissions(reader, [R(POST, "read"), R(USER, "read")]),
    OK
  );
  check("listPolicyPermissions", await storage.listPolicyPermissions(reader), [
    PR,
    UR,
  ]);
  check(
    "attachPermissions again (idempotent)",
    await storage.attachPermissions(reader, [R(POST, "read"), R(USER, "read")]),
    OK
  );
  check(
    "listPolicyPermissions has no duplicates",
    await storage.listPolicyPermissions(reader),
    [PR, UR]
  );
  check(
    "attachPermissions (duplicates inside one call)",
    await storage.attachPermissions(writer, [
      R(POST, "write"),
      R(POST, "write"),
    ]),
    OK
  );
  check(
    "listPolicyPermissions writer",
    await storage.listPolicyPermissions(writer),
    [PW]
  );
  check(
    "attachPermissions (unknown policy)",
    await storage.attachPermissions(N("nope"), [R(POST, "read")]),
    FAILED
  );
  check(
    "attachPermissions (empty array)",
    await storage.attachPermissions(reader, []),
    FAILED
  );
  check(
    "attachPermissions (empty policy name)",
    await storage.attachPermissions("", [R(POST, "read")]),
    FAILED
  );

  const scratchPol = N("scratch-pol");
  await storage.createPolicy({ name: scratchPol });
  check(
    "attachPermissions (empty resource/action should be rejected)",
    await storage.attachPermissions(scratchPol, [R("", "")]),
    FAILED,
    "no validation: stores the permission ':'"
  );
  await storage.deletePolicy(scratchPol);

  check(
    "revokePermissions (one)",
    await storage.revokePermissions(reader, [R(USER, "read")]),
    OK
  );
  check(
    "listPolicyPermissions after revoke",
    await storage.listPolicyPermissions(reader),
    [PR]
  );
  check(
    "revokePermissions (permission not linked)",
    await storage.revokePermissions(reader, [R(POST, "write")]),
    OK
  );
  check(
    "listPolicyPermissions unchanged",
    await storage.listPolicyPermissions(reader),
    [PR]
  );
  check(
    "revokePermissions (permission that never existed)",
    await storage.revokePermissions(reader, [R(POST, "never-existed")]),
    OK
  );
  check(
    "revokePermissions (unknown policy)",
    await storage.revokePermissions(N("nope"), [R(POST, "read")]),
    FAILED
  );
  check(
    "revokePermissions (empty array)",
    await storage.revokePermissions(reader, []),
    FAILED
  );
  await storage.attachPermissions(reader, [R(USER, "read")]); // restore
  check(
    "listPolicyPermissions restored",
    await storage.listPolicyPermissions(reader),
    [PR, UR]
  );
  check(
    "listPolicyPermissions (unknown policy)",
    await storage.listPolicyPermissions(N("nope")),
    []
  );
  check(
    "listPolicyPermissions (empty name)",
    await storage.listPolicyPermissions(""),
    []
  );

  // ================================================================== 2. ROLES
  section("2. ROLES");
  check("createRole (new)", await storage.createRole(editor), OK);
  check("createRole (duplicate)", await storage.createRole(editor), FAILED);
  check("createRole (empty)", await storage.createRole(""), FAILED);
  check(
    "createRole (name > 100 chars)",
    await storage.createRole("x".repeat(101)),
    FAILED
  );

  check(
    "attachPoliciesToRole",
    await storage.attachPoliciesToRole(editor, [reader]),
    OK
  );
  check("listRolePolicies", await storage.listRolePolicies(editor), [reader]);
  check(
    "attachPoliciesToRole again (idempotent)",
    await storage.attachPoliciesToRole(editor, [reader]),
    OK
  );
  check(
    "listRolePolicies has no duplicates",
    await storage.listRolePolicies(editor),
    [reader]
  );
  check(
    "attachPoliciesToRole (same policy twice in one call)",
    await storage.attachPoliciesToRole(editor, [writer, writer]),
    OK
  );
  check(
    "listRolePolicies (2 policies)",
    await storage.listRolePolicies(editor),
    [reader, writer]
  );

  const emptyRole = N("empty-role");
  await storage.createRole(emptyRole);
  check(
    "attachPoliciesToRole (one policy missing -> all or nothing)",
    await storage.attachPoliciesToRole(emptyRole, [reader, N("missing")]),
    FAILED
  );
  check(
    "nothing was attached after the failed call (rollback)",
    await storage.listRolePolicies(emptyRole),
    []
  );
  check(
    "attachPoliciesToRole (unknown role)",
    await storage.attachPoliciesToRole(N("nope"), [reader]),
    FAILED
  );
  check(
    "attachPoliciesToRole (empty policies)",
    await storage.attachPoliciesToRole(editor, []),
    FAILED
  );
  check(
    "attachPoliciesToRole (empty role name)",
    await storage.attachPoliciesToRole("", [reader]),
    FAILED
  );

  check(
    "removePoliciesFromRole",
    await storage.removePoliciesFromRole(editor, [writer]),
    OK
  );
  check(
    "listRolePolicies after remove",
    await storage.listRolePolicies(editor),
    [reader]
  );
  check(
    "removePoliciesFromRole (policy not attached)",
    await storage.removePoliciesFromRole(editor, [writer]),
    OK
  );
  check(
    "removePoliciesFromRole (policy does not exist)",
    await storage.removePoliciesFromRole(editor, [N("missing")]),
    OK
  );
  check(
    "removePoliciesFromRole (unknown role)",
    await storage.removePoliciesFromRole(N("nope"), [reader]),
    FAILED
  );
  check(
    "removePoliciesFromRole (empty array)",
    await storage.removePoliciesFromRole(editor, []),
    FAILED
  );
  check(
    "listRolePolicies (unknown role)",
    await storage.listRolePolicies(N("nope")),
    []
  );
  check(
    "listRolePolicies (empty name)",
    await storage.listRolePolicies(""),
    []
  );

  // ================================================================== 3. USER LINKS
  section("3. USER <-> ROLE / POLICY LINKS");
  check(
    "attachRolesToUser(A, editor)",
    await storage.attachRolesToUser(A, [editor]),
    OK
  );
  check("listUserRoles(A)", await storage.listUserRoles(A), [editor]);
  check(
    "attachRolesToUser (same role twice in one call)",
    await storage.attachRolesToUser(A, [editor, editor]),
    OK
  );
  check("listUserRoles(A) has no duplicates", await storage.listUserRoles(A), [
    editor,
  ]);
  check(
    "attachRolesToUser (one role missing)",
    await storage.attachRolesToUser(C, [editor, N("missing")]),
    FAILED
  );
  check(
    "nothing attached to C after the failed call",
    await storage.listUserRoles(C),
    []
  );
  check(
    "attachRolesToUser (user id does not exist)",
    await storage.attachRolesToUser(randomUUID(), [editor]),
    FAILED
  );
  check(
    "attachRolesToUser (empty user id)",
    await storage.attachRolesToUser("", [editor]),
    FAILED
  );
  check(
    "attachRolesToUser (empty roles)",
    await storage.attachRolesToUser(A, []),
    FAILED
  );
  check(
    "attachRolesToUser (invalid uuid)",
    await storage.attachRolesToUser("not-a-uuid", [editor]),
    FAILED
  );

  check(
    "attachPoliciesToUser(A, writer)",
    await storage.attachPoliciesToUser(A, [writer]),
    OK
  );
  check("listUserPolicies(A)", await storage.listUserPolicies(A), [writer]);
  check(
    "attachPoliciesToUser (one policy missing)",
    await storage.attachPoliciesToUser(C, [writer, N("missing")]),
    FAILED
  );
  check(
    "nothing attached to C after the failed call",
    await storage.listUserPolicies(C),
    []
  );
  check(
    "attachPoliciesToUser (empty user id)",
    await storage.attachPoliciesToUser("", [writer]),
    FAILED
  );
  check(
    "attachPoliciesToUser (empty policies)",
    await storage.attachPoliciesToUser(A, []),
    FAILED
  );

  check(
    "listUserRoles(B) (nothing assigned)",
    await storage.listUserRoles(B),
    []
  );
  check(
    "listUserPolicies(B) (nothing assigned)",
    await storage.listUserPolicies(B),
    []
  );
  check("listUserRoles (empty id)", await storage.listUserRoles(""), []);
  check(
    "listUserRoles (invalid uuid should not throw)",
    await attempt(() => storage.listUserRoles("not-a-uuid")),
    [],
    "invalid uuid reaches Postgres and throws"
  );
  check(
    "listUserPolicies (invalid uuid should not throw)",
    await attempt(() => storage.listUserPolicies("not-a-uuid")),
    [],
    "invalid uuid reaches Postgres and throws"
  );

  // remove on scratch user C
  await storage.attachRolesToUser(C, [editor]);
  await storage.attachPoliciesToUser(C, [writer]);
  check(
    "removeRolesFromUser",
    await storage.removeRolesFromUser(C, [editor]),
    OK
  );
  check("listUserRoles(C) after remove", await storage.listUserRoles(C), []);
  check(
    "removeRolesFromUser (role not attached)",
    await storage.removeRolesFromUser(C, [editor]),
    OK
  );
  check(
    "removeRolesFromUser (role does not exist)",
    await storage.removeRolesFromUser(C, [N("missing")]),
    OK
  );
  check(
    "removeRolesFromUser (empty user id)",
    await storage.removeRolesFromUser("", [editor]),
    FAILED
  );
  check(
    "removeRolesFromUser (empty roles)",
    await storage.removeRolesFromUser(C, []),
    FAILED
  );
  check(
    "removePoliciesFromUser",
    await storage.removePoliciesFromUser(C, [writer]),
    OK
  );
  check(
    "listUserPolicies(C) after remove",
    await storage.listUserPolicies(C),
    []
  );
  check(
    "removePoliciesFromUser (policy not attached)",
    await storage.removePoliciesFromUser(C, [writer]),
    OK
  );
  check(
    "removePoliciesFromUser (empty user id)",
    await storage.removePoliciesFromUser("", [writer]),
    FAILED
  );

  // state now: A = role editor(reader) + policy writer -> post:read, user:read, post:write
  const A_ALL = [PR, UR, PW];

  // ================================================================== 4. CHECKS (fresh instance per user)
  section(
    "4. PERMISSION CHECKS (fresh adapter per user, so only DB/Redis logic is tested)"
  );
  await storage.clearAllCache();
  const sA = fresh();
  check(
    "hasPermission A post:read (via role -> policy)",
    await sA.hasPermission(A, PR),
    true
  );
  check(
    "hasPermission A user:read (via role -> policy)",
    await sA.hasPermission(A, UR),
    true
  );
  check(
    "hasPermission A post:write (direct policy)",
    await sA.hasPermission(A, PW),
    true
  );
  check(
    "hasPermission A object form",
    await sA.hasPermission(A, R(POST, "write")),
    true
  );
  check(
    "hasPermission A post:delete (not granted)",
    await sA.hasPermission(A, `${POST}:delete`),
    false
  );
  check(
    "hasPermission A wildcard string is exact match only",
    await sA.hasPermission(A, `${POST}:*`),
    false
  );
  check(
    "hasPermission B (no roles/policies)",
    await fresh().hasPermission(B, PR),
    false
  );
  check(
    "hasPermission C (all links removed)",
    await fresh().hasPermission(C, PR),
    false
  );

  check(
    "hasBulkPermissions (all granted)",
    await sA.hasBulkPermissions(A, [PR, UR, PW]),
    true
  );
  check(
    "hasBulkPermissions (one missing)",
    await sA.hasBulkPermissions(A, [PR, `${POST}:delete`]),
    false
  );
  check(
    "hasBulkPermissions (objects)",
    await sA.hasBulkPermissions(A, [R(POST, "read"), R(POST, "write")]),
    true
  );
  check(
    "hasBulkPermissions (empty list)",
    await sA.hasBulkPermissions(A, []),
    false
  );
  check(
    "hasBulkPermissions (empty user id)",
    await sA.hasBulkPermissions("", [PR]),
    false
  );

  check(
    "hasPermissionsByPattern '*:read'",
    await sA.hasPermissionsByPattern(A, "*:read"),
    true
  );
  check(
    `hasPermissionsByPattern '${POST}:*'`,
    await sA.hasPermissionsByPattern(A, `${POST}:*`),
    true
  );
  check(
    "hasPermissionsByPattern '*:nope'",
    await sA.hasPermissionsByPattern(A, "*:nope"),
    false
  );
  check(
    "hasPermissionsByPattern '?' single char",
    await sA.hasPermissionsByPattern(A, `${POST}:rea?`),
    true
  );
  check(
    "hasPermissionsByPattern (empty pattern)",
    await sA.hasPermissionsByPattern(A, ""),
    false
  );
  check(
    "hasPermissionsByPattern (empty user id)",
    await sA.hasPermissionsByPattern("", "*"),
    false
  );
  check(
    "hasPermissionsByPattern '*:READ' case-sensitive",
    await sA.hasPermissionsByPattern(A, "*:READ"),
    false
  );
  check(
    "hasPermissionsByPattern '*:READ' case-insensitive",
    await sA.hasPermissionsByPattern(A, "*:READ", {
      enableCaseInsensitive: true,
    }),
    true
  );

  check(
    "listUserPermissionsByPattern '*:read'",
    await sA.listUserPermissionsByPattern(A, "*:read"),
    [PR, UR]
  );
  check(
    "listUserPermissionsByPattern '*' (everything)",
    await sA.listUserPermissionsByPattern(A, "*"),
    A_ALL
  );
  check(
    "listUserPermissionsByPattern '*:nope'",
    await sA.listUserPermissionsByPattern(A, "*:nope"),
    []
  );
  check(
    "listUserPermissionsByPattern (empty pattern)",
    await sA.listUserPermissionsByPattern(A, ""),
    []
  );
  check(
    "listUserPermissionsByPattern (empty user id)",
    await sA.listUserPermissionsByPattern("", "*"),
    []
  );
  check(
    "listUserPermissionsByPattern B (nothing assigned)",
    await fresh().listUserPermissionsByPattern(B, "*"),
    []
  );

  check(
    "getHasPermissions (subset)",
    await sA.getHasPermissions(A, [PR, `${POST}:delete`]),
    [PR]
  );
  check(
    "getHasPermissions (objects)",
    await sA.getHasPermissions(A, [R(POST, "read"), R(POST, "delete")]),
    [PR]
  );
  check(
    "getHasPermissions (empty list)",
    await sA.getHasPermissions(A, []),
    []
  );
  check(
    "getHasPermissions (empty user id)",
    await sA.getHasPermissions("", [PR]),
    []
  );

  check(
    "hasPermission (empty user id should be false, not throw)",
    await attempt(() => fresh().hasPermission("", PR)),
    false,
    "empty user id reaches Postgres and throws"
  );
  check(
    "hasPermission (invalid uuid should be false, not throw)",
    await attempt(() => fresh().hasPermission("not-a-uuid", PR)),
    false,
    "invalid uuid reaches Postgres and throws"
  );
  check(
    "hasPermission (user that does not exist)",
    await attempt(() => fresh().hasPermission(randomUUID(), PR)),
    false
  );

  // ================================================================== 5. REDIS CACHE
  section("5. REDIS CACHE CONTENT, TTL, PATTERN KEYS");
  await storage.clearAllCache();
  const keyA = KEY(ISO, A);
  check("no cache key before the first check", await redis.exists(keyA), 0);
  await fresh().hasPermission(A, PR); // cold: hits the database, writes the cache
  check("cache key exists after the first check", await redis.exists(keyA), 1);
  check(
    "cache holds exactly the effective permissions",
    await redis.sMembers(keyA),
    A_ALL
  );
  const ttl = await redis.ttl(keyA);
  check("cache TTL is within (0, 30]", ttl > 0 && ttl <= 30, true);
  check(
    "cache hit path returns the same permissions",
    await fresh().getHasPermissions(A, A_ALL),
    A_ALL
  );

  await fresh().listUserPermissionsByPattern(A, "*:read");
  const patKey = `${keyA}:*:read`;
  check("pattern cache key exists", await redis.exists(patKey), 1);
  check("pattern cache members", await redis.sMembers(patKey), [PR, UR]);
  const pttl = await redis.ttl(patKey);
  check("pattern cache TTL is within (0, 30]", pttl > 0 && pttl <= 30, true);
  check(
    "pattern cache hit returns the same list",
    await fresh().listUserPermissionsByPattern(A, "*:read"),
    [PR, UR]
  );

  await storage.clearAllCache();
  await fresh().listUserPermissionsByPattern(A, "*:READ", {
    enableCaseInsensitive: true,
  }); // caches 2 matches
  check(
    "pattern cache must not leak case-insensitive results into a case-sensitive call",
    await fresh().listUserPermissionsByPattern(A, "*:READ"),
    [],
    "pattern cache key ignores enableCaseInsensitive"
  );

  await storage.clearAllCache();
  const short2 = {
    cache: {
      all_permissions: { seconds: 2 },
      permissions_by_pattern: { seconds: 2 },
    },
    on_data_change: { clear_cache: true },
  };
  await fresh(ISO, short2).hasPermission(A, PR);
  check(
    "TTL test: key exists right after caching",
    await redis.exists(keyA),
    1
  );
  console.log("  ... waiting 2.5s for the key to expire");
  await sleep(2500);
  check("TTL test: key expired", await redis.exists(keyA), 0);

  const noCache = {
    cache: {
      all_permissions: { disable_cache: true },
      permissions_by_pattern: { disable_cache: true },
    },
    on_data_change: { clear_cache: true },
  };
  await storage.clearAllCache();
  check(
    "disable_cache: answers correctly",
    await fresh(ISO, noCache).hasPermission(A, PR),
    true
  );
  check("disable_cache: writes nothing to Redis", await redis.exists(keyA), 0);

  await storage.clearAllCache();
  check(
    "user with zero permissions: no Redis error",
    await attempt(() => fresh().hasPermission(B, PR)),
    false
  );
  check(
    "user with zero permissions: nothing cached",
    await redis.exists(KEY(ISO, B)),
    0
  );

  // ================================================================== 6. INVALIDATION
  section(
    "6. CACHE INVALIDATION AFTER DATA CHANGES (fresh adapter used for every read)"
  );
  const hasA = (p: string) => fresh().hasPermission(A, p);
  const warmA = async () => {
    await storage.clearAllCache();
    await fresh().hasPermission(A, PR);
  };
  const STALE_USER =
    "clearSingleUserCache pattern '<redis_key>:<iso>:<user>:*' never matches the main key '<redis_key>:<iso>:<user>'";

  await warmA();
  await storage.removePoliciesFromUser(A, [writer]);
  check(
    "removePoliciesFromUser -> permission disappears",
    await hasA(PW),
    false,
    STALE_USER
  );
  await storage.attachPoliciesToUser(A, [writer]);
  await storage.clearAllCache();

  const extraPol = N("extra-pol");
  const EXTRA = `${POST}:extra`;
  await storage.createPolicy({ name: extraPol });
  await storage.attachPermissions(extraPol, [R(POST, "extra")]);
  await warmA();
  await storage.attachPoliciesToUser(A, [extraPol]);
  check(
    "attachPoliciesToUser -> new permission appears",
    await hasA(EXTRA),
    true,
    STALE_USER
  );
  await warmA();
  await storage.removePoliciesFromUser(A, [extraPol]);
  check(
    "removePoliciesFromUser (extra) -> permission disappears",
    await hasA(EXTRA),
    false,
    STALE_USER
  );

  const auditorPol = N("audit-pol");
  const auditor = N("auditor");
  const AUD = `${USER}:audit`;
  await storage.createPolicy({ name: auditorPol });
  await storage.attachPermissions(auditorPol, [R(USER, "audit")]);
  await storage.createRole(auditor);
  await storage.attachPoliciesToRole(auditor, [auditorPol]);
  await warmA();
  await storage.attachRolesToUser(A, [auditor]);
  check(
    "attachRolesToUser -> new permission appears",
    await hasA(AUD),
    true,
    STALE_USER
  );
  await warmA();
  await storage.removeRolesFromUser(A, [auditor]);
  check(
    "removeRolesFromUser -> permission disappears",
    await hasA(AUD),
    false,
    STALE_USER
  );

  await storage.attachRolesToUser(A, [auditor]);
  await warmA();
  await storage.removePoliciesFromRole(auditor, [auditorPol]);
  check(
    "removePoliciesFromRole -> permission disappears",
    await hasA(AUD),
    false
  );
  await storage.attachPoliciesToRole(auditor, [auditorPol]);

  await warmA();
  await storage.revokePermissions(reader, [R(POST, "read")]);
  check("revokePermissions -> permission disappears", await hasA(PR), false);
  await storage.attachPermissions(reader, [R(POST, "read")]);
  await warmA();
  await storage.attachPermissions(reader, [R(POST, "late")]);
  check(
    "attachPermissions -> new permission appears for role holders",
    await hasA(`${POST}:late`),
    true
  );
  await storage.revokePermissions(reader, [R(POST, "late")]);

  await warmA();
  await storage.deleteRole(auditor);
  check("deleteRole -> its permissions disappear", await hasA(AUD), false);

  await warmA();
  await storage.deletePolicy(writer);
  check(
    "deletePolicy -> its permissions disappear",
    await hasA(PW),
    false,
    "deletePolicy only clears the cache when clear_cache is falsy (inverted check)"
  );
  // restore writer
  await storage.createPolicy({ name: writer });
  await storage.attachPermissions(writer, [R(POST, "write")]);
  await storage.attachPoliciesToUser(A, [writer]);
  await storage.clearAllCache();
  check(
    "state restored: A has all 3 permissions again",
    await fresh().getHasPermissions(A, A_ALL),
    A_ALL
  );

  // clear_cache: true -> every writer should clear
  await warmA();
  await storage.createRole(N("tmp-role"));
  check(
    "clear_cache:true -> createRole clears the cache",
    await redis.exists(keyA),
    0
  );
  await warmA();
  await storage.createPolicy({ name: N("tmp-pol") });
  check(
    "clear_cache:true -> createPolicy clears the cache (same as every other writer)",
    await redis.exists(keyA),
    0,
    "createPolicy/deletePolicy use '!clear_cache' instead of '!== false'"
  );

  // clear_cache: false -> nothing should clear
  const noClear = fresh(ISO, {
    ...DEFAULT_OPTIONS,
    on_data_change: { clear_cache: false },
  });
  await warmA();
  await noClear.attachPermissions(reader, [R(POST, "nc")]);
  check(
    "clear_cache:false -> attachPermissions keeps the cache",
    await redis.exists(keyA),
    1
  );
  await noClear.createRole(N("nc-role"));
  check(
    "clear_cache:false -> createRole keeps the cache",
    await redis.exists(keyA),
    1
  );
  await noClear.createPolicy({ name: N("nc-pol") });
  check(
    "clear_cache:false -> createPolicy keeps the cache",
    await redis.exists(keyA),
    1,
    "createPolicy/deletePolicy use '!clear_cache' (clears when the option is false)"
  );
  await noClear.deletePolicy(N("nc-pol"));
  check(
    "clear_cache:false -> deletePolicy keeps the cache",
    await redis.exists(keyA),
    1,
    "createPolicy/deletePolicy use '!clear_cache' (clears when the option is false)"
  );
  await storage.revokePermissions(reader, [R(POST, "nc")]);

  // per-user clearing
  await storage.attachRolesToUser(D, [editor]);
  await storage.clearAllCache();
  await fresh().hasPermission(A, PR);
  await fresh().hasPermission(D, PR);
  await fresh().listUserPermissionsByPattern(A, "*:read");
  check(
    "both users cached",
    [await redis.exists(keyA), await redis.exists(KEY(ISO, D))],
    [1, 1]
  );
  await storage.clearSingleUserCache(A);
  check(
    "clearSingleUserCache(A) removes A's main cache key",
    await redis.exists(keyA),
    0,
    STALE_USER
  );
  check(
    "clearSingleUserCache(A) removes A's pattern keys",
    await redis.exists(`${keyA}:*:read`),
    0
  );
  check(
    "clearSingleUserCache(A) leaves D untouched",
    await redis.exists(KEY(ISO, D)),
    1
  );
  await storage.clearAllCache();
  check(
    "clearAllCache removes every user's cache",
    [await redis.exists(keyA), await redis.exists(KEY(ISO, D))],
    [0, 0]
  );

  // ================================================================== 7. SHARED INSTANCE
  section(
    "7. ONE ADAPTER INSTANCE SERVING SEVERAL USERS (how a real server uses it)"
  );
  const shared = fresh();
  check("shared: A has post:read", await shared.hasPermission(A, PR), true);
  check(
    "shared: B (no permissions) must NOT inherit A's permissions",
    await shared.hasPermission(B, PR),
    false,
    "CRITICAL: getAllPermissions returns this.effective for every user_id"
  );
  check(
    "shared: C (no permissions) must NOT inherit A's permissions",
    await shared.hasPermission(C, PW),
    false,
    "CRITICAL: getAllPermissions returns this.effective for every user_id"
  );
  check(
    "shared: B's bulk check",
    await shared.hasBulkPermissions(B, [PR]),
    false,
    "CRITICAL: getAllPermissions returns this.effective for every user_id"
  );
  check(
    "shared: B's pattern list",
    await shared.listUserPermissionsByPattern(B, "*"),
    [],
    "CRITICAL: getAllPermissions returns this.effective for every user_id"
  );

  const sameInstance = fresh();
  check(
    "same instance: sees post:read before the change",
    await sameInstance.hasPermission(A, PR),
    true
  );
  await storage.revokePermissions(reader, [R(POST, "read")]);
  check(
    "same instance: sees the revoke afterwards",
    await sameInstance.hasPermission(A, PR),
    false,
    "this.effective is memoised forever and never invalidated"
  );
  await storage.attachPermissions(reader, [R(POST, "read")]);
  await storage.clearAllCache();

  // ================================================================== 8. TENANT ISOLATION
  section("8. TENANT ISOLATION (second isolation: " + ISO_B + ")");
  const sOther = fresh(ISO_B);
  check(
    "same policy name in another isolation is allowed",
    await sOther.createPolicy({ name: reader }),
    OK,
    "createPolicy duplicate check has no isolation_id filter"
  );
  check(
    "same role name in another isolation is allowed",
    await sOther.createRole(editor),
    OK
  );
  check(
    "other isolation cannot see our role's policies",
    await fresh(ISO_B).listRolePolicies(N("only-in-A-role")),
    []
  );
  check(
    "other isolation cannot attach our policy to its role",
    await sOther.attachPoliciesToRole(editor, [writer]),
    FAILED
  );
  check(
    "other isolation cannot delete our policy",
    await sOther.deletePolicy(writer),
    FAILED
  );
  check(
    "our policy still exists",
    await storage.listPolicyPermissions(writer),
    [PW]
  );
  check(
    "other isolation cannot attach our role to a user",
    await sOther.attachRolesToUser(A, [N("only-in-A-role")]),
    FAILED
  );
  check(
    "A's permissions are invisible through the other isolation",
    await fresh(ISO_B).hasPermission(A, PR),
    false
  );
  check(
    "other isolation list roles of A",
    await fresh(ISO_B).listUserRoles(A),
    []
  );
  check("our isolation still sees A's roles", await storage.listUserRoles(A), [
    editor,
  ]);
  check(
    "deleting our policy name in the other isolation only removes theirs",
    await sOther.deletePolicy(reader),
    OK
  );
  check(
    "our 'reader' policy is untouched",
    await storage.listPolicyPermissions(reader),
    [PR, UR]
  );

  // ================================================================== 9. CONCURRENCY
  section("9. CONCURRENCY");
  const racePol = N("race-pol");
  const polRes = await Promise.all(
    Array.from({ length: 8 }, () => storage.createPolicy({ name: racePol }))
  );
  check(
    "8 parallel createPolicy(same name): exactly one wins",
    polRes.filter((r) => r === OK).length,
    1
  );
  check(
    "8 parallel createPolicy(same name): the rest fail cleanly",
    polRes.filter((r) => r === FAILED).length,
    7
  );
  const raceRole = N("race-role");
  const roleRes = await Promise.all(
    Array.from({ length: 8 }, () => storage.createRole(raceRole))
  );
  check(
    "8 parallel createRole(same name): exactly one wins",
    roleRes.filter((r) => r === OK).length,
    1
  );

  const linkRes = await Promise.all(
    Array.from({ length: 8 }, () => storage.attachRolesToUser(C, [editor]))
  );
  check(
    "8 parallel attachRolesToUser(same link): all succeed",
    linkRes.filter((r) => r === OK).length,
    8
  );
  check(
    "8 parallel attachRolesToUser(same link): stored once",
    await storage.listUserRoles(C),
    [editor]
  );

  const concPol = N("conc-pol");
  await storage.createPolicy({ name: concPol });
  const acts = ["a1", "a2", "a3", "a4", "a5", "a6"];
  const permRes = await Promise.all(
    acts.map((a) => storage.attachPermissions(concPol, [R(POST, a)]))
  );
  check(
    "6 parallel attachPermissions(different permissions): all succeed",
    permRes.filter((r) => r === OK).length,
    6
  );
  check(
    "6 parallel attachPermissions: all stored",
    await storage.listPolicyPermissions(concPol),
    acts.map((a) => `${POST}:${a}`)
  );
  const sameRes = await Promise.all(
    Array.from({ length: 6 }, () =>
      storage.attachPermissions(concPol, [R(POST, "same")])
    )
  );
  check(
    "6 parallel attachPermissions(same new permission): all succeed",
    sameRes.filter((r) => r === OK).length,
    6
  );
  await storage.removeRolesFromUser(C, [editor]);

  // ================================================================== 10. DELETES
  section("10. DELETE POLICY / DELETE ROLE");
  check(
    "deletePolicy (unknown)",
    await storage.deletePolicy(N("nope")),
    FAILED
  );
  check("deletePolicy (empty name)", await storage.deletePolicy(""), FAILED);
  check("deleteRole (unknown)", await storage.deleteRole(N("nope")), FAILED);
  check("deleteRole (empty name)", await storage.deleteRole(""), FAILED);

  await storage.attachRolesToUser(D, [editor]);
  check(
    "before delete: editor has policies",
    await storage.listRolePolicies(editor),
    [reader, writer].filter((p) => p === reader)
  );
  check("deletePolicy(reader)", await storage.deletePolicy(reader), OK);
  check(
    "deleted policy is detached from the role",
    await storage.listRolePolicies(editor),
    []
  );
  check(
    "deleted policy no longer lists permissions",
    await storage.listPolicyPermissions(reader),
    []
  );
  check("deleteRole(editor)", await storage.deleteRole(editor), OK);
  check(
    "deleted role is detached from users",
    [await storage.listUserRoles(A), await storage.listUserRoles(D)],
    [[], []]
  );
  check("deleting twice fails", await storage.deleteRole(editor), FAILED);
  await storage.clearAllCache();
  check(
    "after deletes: A only keeps the direct policy permission",
    await fresh().getHasPermissions(A, A_ALL),
    [PW]
  );
}

async function cleanup() {
  section("CLEANUP");
  try {
    await storage.clearAllCache();
    await fresh(ISO_B).clearAllCache();
    const t = tables as any;
    for (const iso of [ISO, ISO_B]) {
      await (db as any)
        .delete(t.policies_table)
        .where(
          and(
            eq(t.policies_table.isolation_id, iso),
            like(t.policies_table.name, `${run}%`)
          )
        );
      await (db as any)
        .delete(t.roles_table)
        .where(
          and(
            eq(t.roles_table.isolation_id, iso),
            like(t.roles_table.name, `${run}%`)
          )
        );
    }
    await (db as any)
      .delete(t.permissions_table)
      .where(like(t.permissions_table.resource, `${run}%`));
    await (db as any)
      .delete(t.permissions_table)
      .where(
        and(
          eq(t.permissions_table.resource, ""),
          eq(t.permissions_table.action, "")
        )
      );
    const ids = [...created.users, ...created.owners];
    if (ids.length)
      await (db as any).delete(users_table).where(inArray(users_table.id, ids));
    console.log("  test data removed");
  } catch (e: any) {
    console.log("  cleanup failed:", e?.message ?? e);
  }
}

try {
  await main();
} catch (e) {
  failed++;
  console.log(
    "\n💥 TEST SCRIPT CRASHED (an unexpected exception, itself a finding):"
  );
  console.log(e);
} finally {
  await cleanup();
  console.log("\n================ SUMMARY ================");
  console.log(`passed: ${passed}   failed: ${failed}`);
  if (failures.length) {
    console.log("\nFailures:");
    failures.forEach((f, i) => {
      console.log(`${i + 1}. ${f.name}`);
      console.log(
        `     expected ${short(f.expected)}  actual ${short(f.actual)}${f.hint ? `\n     hint: ${f.hint}` : ""}`
      );
    });
  }
  try {
    await redis.quit();
  } catch {}
  process.exit(failed ? 1 : 0);
}
