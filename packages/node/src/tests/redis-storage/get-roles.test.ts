import { describe, expect, test } from "vitest";
import { sorted } from "../utils";
import { createRedisStorageForTest } from "../setup";

describe("Get Roles", () => {
  const ctx = createRedisStorageForTest();

  test("it should return all roles as array of string", async () => {
    await ctx.storage.addRole("admin");
    await ctx.storage.addRole("user");

    expect(sorted(await ctx.storage.getRoles())).toEqual(["admin", "user"]);
  });

  test("it should include roles created implicitly through addPermission", async () => {
    await ctx.storage.addRole("admin");
    await ctx.storage.addPermission("editor", "post:update");

    expect(sorted(await ctx.storage.getRoles())).toEqual(["admin", "editor"]);
  });

  test("it should return empty array if no role has been created", async () => {
    expect(await ctx.storage.getRoles()).toEqual([]);
  });
});
