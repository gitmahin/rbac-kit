import { describe, expect, test } from "vitest";
import { createRedisStorageForTest } from "../setup";

describe("Checking Role Membership", () => {
  const ctx = createRedisStorageForTest();

  test("it should return true if role exists", async () => {
    await ctx.storage.addRole("admin");
    expect(await ctx.storage.hasRole("admin")).toBe(true);
  });

  test("it should return false if role doesn't exist", async () => {
    expect(await ctx.storage.hasRole("admin")).toBe(false);
  });
});
