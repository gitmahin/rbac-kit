import { createClient } from "redis";
import { createRbacStorage } from "./createRbacStorage";
import { LocalStorage, RedisStorage } from "./storage";

const client = createClient({
  url: "redis://localhost:6379",
  username: "default",
  password: "default",
});
await client.connect();

const storage = createRbacStorage(LocalStorage);
await storage.addRole("user");
await storage.addMPermissions("user", [
  "post:create",
  "post:delete",
  "post:update",
]);

await storage.addRole("editor");
await storage.addMPermissions("editor", [
  "video:create",
  "video:delete",
  "video:update",
]);
// await storage.addRole("admin");

// await storage.addRole("custom")

// await storage.extendPermissions({
//   extend_from: ["user", "editor"],
//   extend_to: ["admin", "custom"],
// });

await storage.addRole("admin", {
  extends: ["user"],
});

storage.addMPermissions("admin", ["tran:create", "tran:update"]);

const res = await storage.getPermissions("admin");
const hasPostPermissions = await storage.hasPermissionByPattern(
  "admin",
  "*:creagte",
  {
    get_matched_permissions: false,
  }
);
// const res2 = await storage.getPermissions("custom");
console.log(res);
console.log(hasPostPermissions);
// console.log("=======================");
// console.log(res2);
// console.log("Done");
