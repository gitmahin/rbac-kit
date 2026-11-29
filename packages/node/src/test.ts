import { createClient } from "redis";
import { createRbacStorage } from "./createRbacStorage";
import { RedisStorage } from "./storage";

const client = createClient({
  url: "redis://localhost:6379",
  username: "default",
  password: "default",
});
await client.connect();

const storage = createRbacStorage(RedisStorage, client, "rbac:username");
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
await storage.addRole("admin", {
  extends: ["user", "editor"],
});

const res = await storage.getPermissions("admin")
console.log(res)
console.log("Done");
