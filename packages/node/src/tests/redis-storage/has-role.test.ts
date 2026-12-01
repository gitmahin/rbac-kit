import { createRedisStorageForTest } from "../setup";
import { describe, expect, test, vi } from "vitest";

describe("Check hasRole method", () => {
  const ctx = createRedisStorageForTest();

  test("it should call properly with role argument", async () => {
    const spy = vi.spyOn(ctx.storage, "hasRole");
    await ctx.storage.hasRole("admin");

    expect(spy).toHaveBeenCalledWith("admin");
  });

  test("it should return false if no role has been created", async () => {
    expect(await ctx.storage.hasRole("admin")).toBe(false);
  });

  test("it should return false with empty string passed", async () => {
    expect(await ctx.storage.hasRole("")).toBe(false);
  });
});
