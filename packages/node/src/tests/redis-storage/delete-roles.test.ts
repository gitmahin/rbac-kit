import { MESSAGE } from "@rbac/constants";
import { describe, expect, test } from "vitest";
import { createRedisStorageForTest } from "../setup";

describe("Deleting Roles", () => {
  const ctx = createRedisStorageForTest();

  test("it should return success after deleting an existed role", async () => {
    await ctx.storage.addRole("admin");
    expect(await ctx.storage.deleteRole("admin")).toBe(MESSAGE.success);
  });

  test("it should return success after deleting an implicitly created role", async () => {
    await ctx.storage.addPermission("admin", "post:create");
    expect(await ctx.storage.deleteRole("admin")).toBe(MESSAGE.success);
    expect(await ctx.storage.hasRole("admin")).toBe(false);
  });

  test("it should return nochange after deleting a non-existed role", async () => {
    expect(await ctx.storage.deleteRole("admin")).toBe(MESSAGE.nochange);
  });
});
