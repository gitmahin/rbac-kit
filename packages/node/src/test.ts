import { createClient } from "redis";
import { storage, users_table } from "./database/relations";

const client = createClient({
  url: "redis://localhost:6379",
  username: "default",
  password: "default",
});
await client.connect();

const user_id = "f3152a78-1605-4f6c-9f04-36e59ce39b06"

// await storage.addRole("user");
// await storage.addMPermissions("user", [
//   "post:create",
//   "post:delete",
//   "post:update",
// ]);

// await storage.addRole("editor");
// await storage.addMPermissions("editor", [
//   "video:create",
//   "video:delete",
//   "video:update",
// ]);
// // await storage.addRole("admin");

// // await storage.addRole("custom")

// // await storage.extendPermissions({
// //   extend_from: ["user", "editor"],
// //   extend_to: ["admin", "custom"],
// // });

// await storage.addRole("admin", {
//   extends: ["user"],
// });

// storage.addMPermissions("admin", ["tran:create", "tran:update"]);

// const res = await storage.getPermissions("admin");
// const hasPostPermissions = await storage.hasPermissionByPattern(
//   "admin",
//   "*:creagte",
//   {
//     get_matched_permissions: false,
//   }
// );
// // const res2 = await storage.getPermissions("custom");
// console.log(res);
// console.log(hasPostPermissions);
// // console.log("=======================");
// // console.log(res2);
// // console.log("Done");

// ---------- 800 permissions (modules × entities × actions) ----------
const modules = [
  "catalog",
  "sales",
  "billing",
  "inventory",
  "shipping",
  "marketing",
  "crm",
  "support",
  "cms",
  "hr",
  "finance",
  "analytics",
  "auth",
  "settings",
  "vendor",
  "logistics",
  "loyalty",
  "content",
  "reporting",
  "system",
] as const;

const entities = [
  "product",
  "order",
  "payment",
  "customer",
  "report",
  "coupon",
  "invoice",
  "ticket",
  "media",
  "log",
] as const;

const bigActions = ["create", "read", "update", "delete"] as const;

const bigResources = modules.flatMap((m) => entities.map((e) => `${m}.${e}`));

export const bigPermissions = bigResources.flatMap((resource) =>
  bigActions.map((action) => ({ resource, action }))
); // 200 × 4 = 800

// ---------- 300 permissions (resources × actions) ----------
const billingResources = [
  "payment",
  "order",
  "product",
  "category",
  "brand",
  "cart",
  "wishlist",
  "customer",
  "user",
  "role",
  "permission",
  "inventory",
  "warehouse",
  "supplier",
  "shipment",
  "delivery",
  "courier",
  "invoice",
  "refund",
  "return",
  "coupon",
  "discount",
  "promotion",
  "banner",
  "review",
  "rating",
  "notification",
  "email",
  "sms",
  "report",
  "analytics",
  "dashboard",
  "setting",
  "tax",
  "currency",
  "address",
  "region",
  "district",
  "city",
  "area",
  "media",
  "file",
  "blog",
  "page",
  "menu",
  "tag",
  "attribute",
  "variant",
  "sku",
  "stock",
  "transaction",
  "wallet",
  "payout",
  "ticket",
  "faq",
  "audit-log",
  "webhook",
  "api-key",
  "employee",
  "branch",
] as const;

const billingActions = ["create", "read", "update", "delete", "list"] as const;

export const billingPermissions = billingResources.flatMap((resource) =>
  billingActions.map((action) => ({ resource, action }))
); // 60 × 5 = 300

// ---------- policies ----------
const policy_name = "MyPolicy";
const billing_policy_name = "Billing";
const admin_policy_name = "Admin";

await storage.createPolicy(
  {
    name: policy_name,
    desc: "Something like"
  }
);
await storage.attachPermissions(policy_name, [
  { resource: "product", action: "create" },
  { resource: "product", action: "update" },
  { resource: "product", action: "delete" },
]);
// console.log(storage.listPolicyPermissions(policy_name));

await storage.createPolicy( {
    name: billing_policy_name,
    desc: "Something like"
  });
await storage.attachPermissions(billing_policy_name, billingPermissions);

await storage.createPolicy( {
    name: admin_policy_name,
    desc: "Something like"
  });
await storage.attachPermissions(admin_policy_name, bigPermissions);

await storage.createRole("Admin");
await storage.attachPoliciesToRole("Admin", [policy_name]);

// console.log(storage.listPolicyPermissions(policy_name))
// console.log(storage.listRolePolicies("Admin"))

async function createUser(name: string, isolation: string): Promise<string> {
  const [user] = await db
    .insert(users_table)
    .values({
      name,
      isolation,
    })
    .returning({ id: users_table.id });

  return user!.id;
}



await storage.attachPoliciesToUser(user_id, [billing_policy_name]);
await storage.attachRolesToUser(user_id, ["Admin"]);

console.log("my policy: ", await storage.listPolicyPermissions(policy_name));
console.log(await storage.listPolicyPermissions(billing_policy_name));
console.log(await storage.listUserRoles(user_id));
console.log(await storage.listUserPolicies(user_id));
console.log(await storage.listUserPermissionsByPattern(user_id, "*:create"));
console.log(await storage.listUserPermissionsByPattern(user_id, "*:update"));
console.log(
 await  storage.getHasPermissions(user_id, [
    {
      resource: "webhook",
      action: "delete",
    },
    "refund:update",
    "shipment:list",
    "tata:bye",
  ])
);

const keys = [
  "payment:create",
  "order:read",
  "invoice:update",
  "refund:delete",
  "wallet:list",
];

// // 1. Quick: console.time
// console.time("hasBulk");
// const result = storage.hasBulkPermissions(keys);
// console.timeEnd("hasBulk");
// console.log(result);

// // 2. Precise: performance.now()
// const start = performance.now();
// storage.hasBulkPermissions(keys);
// const end = performance.now();
// console.log(`${(end - start).toFixed(4)} ms`);

// const N = 100_000;

// // warmup
// for (let i = 0; i < 1_000; i++) storage.hasBulkPermissions(keys);

// const t0 = performance.now();
// for (let i = 0; i < N; i++) storage.hasBulkPermissions(keys);
// const t1 = performance.now();

// const total = t1 - t0;
// console.log(`total: ${total.toFixed(2)} ms`);
// console.log(`avg:   ${((total / N) * 1000).toFixed(3)} µs/call`);
// console.log(`ops/s: ${Math.round(N / (total / 1000))}`);

// const toKey = (p: { resource: string; action: string }) =>
//   `${p.resource}:${p.action}`;

// // 100 keys that exist in the Billing policy -> should return true
// const keys100 = billingPermissions.slice(0, 100).map(toKey);
// console.log(keys100.length); // 100
// console.log(storage.hasBulkPermissions(keys100)); // true

// // warmup
// for (let i = 0; i < 1_000; i++) storage.hasBulkPermissions(keys100);

// const N = 100_000;
// const t0 = performance.now();
// for (let i = 0; i < N; i++) storage.hasBulkPermissions(keys100);
// const t1 = performance.now();

// const total = t1 - t0;
// const perCallUs = (total / N) * 1000;

// console.log(`total:      ${total.toFixed(2)} ms`);
// console.log(`avg/call:   ${perCallUs.toFixed(3)} µs`);
// console.log(`per check:  ${((perCallUs * 1000) / 100).toFixed(1)} ns`);
// console.log(`calls/s:    ${Math.round(N / (total / 1000))}`);

// function build(nUserPolicies: number, nRoles: number, polPerRole: number, permPerPolicy = 50) {
//   const a = new LocalAdapter();
//   let id = 0;
//   let lastPerm = "";

//   const mkPolicy = () => {
//     const name = `p${id++}`;
//     a.createPolicy(name);
//     a.attachPermissions(
//       name,
//       Array.from({ length: permPerPolicy }, (_, i) => ({ resource: `${name}.res${i}`, action: "read" }))
//     );
//     lastPerm = `${name}.res0:read`;
//     return name;
//   };

//   a.attachPoliciesToUser(Array.from({ length: nUserPolicies }, mkPolicy));
//   for (let r = 0; r < nRoles; r++) {
//     a.createRole(`r${r}`);
//     a.attachRolePolicies(`r${r}`, Array.from({ length: polPerRole }, mkPolicy));
//     a.attachRolesToUser([`r${r}`]);
//   }
//   a.loadAllPermissionsAtOnce()
//   return { a, lastPerm }; // lastPerm lives in the LAST role = worst-case hit
// }

// function bench(label: string, a: LocalAdapter, keys: string[], N = 20_000) {
//   for (let i = 0; i < 500; i++) a.hasBulkPermissions(keys);
//   const t0 = performance.now();
//   for (let i = 0; i < N; i++) a.hasBulkPermissions(keys);
//   const us = ((performance.now() - t0) / N) * 1000;
//   console.log(`${label.padEnd(40)} ${us.toFixed(2).padStart(10)} µs/call`);
// }

// for (const [p, r] of [[1, 1], [5, 5], [20, 20], [50, 50], [100, 100]]) {
//   const { a, lastPerm } = build(p, r, 5);

//   bench(`p=${p} r=${r} | 100 HIT (last role)`, a, Array(100).fill(lastPerm));
//   bench(`p=${p} r=${r} | 100 MISS`, a, Array(100).fill("nope:none"));
//   bench(`p=${p} r=${r} | 1st MISS + 99 valid`, a, ["nope:none", ...Array(99).fill(lastPerm)]);
// }

// // correctness: overwrite bug
// const t = new LocalAdapter();
// t.createPolicy("A"); t.createPolicy("B");
// t.attachPermissions("A", [{ resource: "x", action: "read" }]);
// t.attachPermissions("B", [{ resource: "y", action: "read" }]);
// t.createRole("roleA"); t.createRole("roleB");
// t.attachRolePolicies("roleA", ["A"]); t.attachRolePolicies("roleB", ["B"]);
// t.attachRolesToUser(["roleA", "roleB"]);
// console.log("bulk  (expect true):", t.hasBulkPermissions(["x:read"]));
// console.log("single (expect true):", t.hasPermission("x:read"));

// // same build() as before
// function build(nUserPolicies: number, nRoles: number, polPerRole: number, permPerPolicy = 50) {
//   const a = new LocalAdapter();
//   let id = 0;
//   let firstPerm = "";
//   let lastPerm = "";

//   const mkPolicy = () => {
//     const name = `p${id++}`;
//     a.createPolicy(name);
//     a.attachPermissions(
//       name,
//       Array.from({ length: permPerPolicy }, (_, i) => ({ resource: `${name}.res${i}`, action: "read" }))
//     );
//     if (!firstPerm) firstPerm = `${name}.res0:read`;
//     lastPerm = `${name}.res0:read`;
//     return name;
//   };

//   a.attachPoliciesToUser(Array.from({ length: nUserPolicies }, mkPolicy));
//   for (let r = 0; r < nRoles; r++) {
//     a.createRole(`r${r}`);
//     a.attachRolePolicies(`r${r}`, Array.from({ length: polPerRole }, mkPolicy));
//     a.attachRolesToUser([`r${r}`]);
//   }
//   return { a, firstPerm, lastPerm };
// }

// function bench(
//   label: string,
//   fn: () => boolean,
//   N = 1_000_000
// ) {
//   let result = false;

//   for (let i = 0; i < 20_000; i++) {
//     result = fn();
//   }

//   const t0 = performance.now();

//   for (let i = 0; i < N; i++) {
//     result = fn();
//   }

//   const ms = (performance.now() - t0) / N;

//   console.log(
//     `${label.padEnd(42)} ${ms.toFixed(8)} ms/call`,
//     result
//   );
// }

// for (const [p, r] of [[1, 1], [5, 5], [20, 20], [50, 50], [100, 100]]) {
//   const { a, firstPerm, lastPerm } = build(p, r, 5);

//   bench(`p=${p} r=${r} | HIT first user policy`, () => a.hasPermission(firstPerm));
//   bench(`p=${p} r=${r} | HIT last role (worst)`, () => a.hasPermission(lastPerm));
//   bench(`p=${p} r=${r} | MISS (worst)`, () => a.hasPermission("nope:none"));
// }

// // correctness
// const t = build(1, 2, 1);
// console.log("hit  (expect true): ", t.a.hasPermission(t.lastPerm));
// console.log("miss (expect false):", t.a.hasPermission("nope:none"));
