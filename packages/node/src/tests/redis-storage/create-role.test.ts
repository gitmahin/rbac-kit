import { MESSAGE } from "@rbac/constants";
import { describe, expect, test, vi } from "vitest";
import { sorted } from "../utils";
import { createRedisStorageForTest } from "../setup";

describe("Create Admin role", () => {
  const ctx = createRedisStorageForTest();

  test("it should call properly with role argument", async () => {
    const spy = vi.spyOn(ctx.storage, "addRole");
    await ctx.storage.addRole("user");

    expect(spy).toHaveBeenCalledWith("user");
  });

  test("it should return success response after creating new role", async () => {
    expect(await ctx.storage.addRole("admin")).toBe(MESSAGE.success);
  });

  test("it should return failed if empty string passed in role argument to create new role", async () => {
    expect(await ctx.storage.addRole("")).toBe(MESSAGE.failed);
  });

  test("returns nochange when the same role is created twice", async () => {
    await ctx.storage.addRole("admin");
    expect(await ctx.storage.addRole("admin")).toBe(MESSAGE.nochange);
  });

  test("it should return true if role is created", async () => {
    await ctx.storage.addRole("admin");
    expect(await ctx.storage.hasRole("admin")).toBe(true);
  });

  describe("Redis-specific behavior (no role pre-creation required)", () => {
    test("addPermission creates the role implicitly, without the '__EMPTY__' placeholder", async () => {
      expect(await ctx.storage.hasRole("admin")).toBe(false);

      expect(await ctx.storage.addPermission("admin", "post:create")).toBe(
        MESSAGE.success
      );

      expect(await ctx.storage.hasRole("admin")).toBe(true);
      expect(await ctx.storage.getPermissions("admin")).toEqual([
        "post:create",
      ]);
    });

    test("addMPermissions creates the role implicitly, without the '__EMPTY__' placeholder", async () => {
      const res = await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:update",
      ]);

      expect(res).toBe(MESSAGE.success);
      expect(await ctx.storage.hasRole("admin")).toBe(true);
      expect(sorted(await ctx.storage.getPermissions("admin"))).toEqual(
        sorted(["post:create", "post:update"])
      );
    });

    test("addRole on an implicitly created role adds '__EMPTY__' and returns success", async () => {
      await ctx.storage.addPermission("admin", "post:create");

      expect(await ctx.storage.addRole("admin")).toBe(MESSAGE.success);
      expect(sorted(await ctx.storage.getPermissions("admin"))).toEqual(
        sorted(["__EMPTY__", "post:create"])
      );
    });

    test("removing the last member deletes the role", async () => {
      await ctx.storage.addPermission("admin", "post:create");

      expect(
        await ctx.storage.removePermissions("admin", ["post:create"])
      ).toBe(MESSAGE.success);
      expect(await ctx.storage.hasRole("admin")).toBe(false);
      expect(await ctx.storage.getRoles()).toEqual([]);
    });

    test("hasPermission returns false for a role that doesn't exist", async () => {
      expect(await ctx.storage.hasPermission("ghost", "post:create")).toBe(
        false
      );
    });

    test("hasBulkPermissions returns false for a role that doesn't exist", async () => {
      expect(
        await ctx.storage.hasBulkPermissions("ghost", ["post:create"])
      ).toBe(false);
    });
  });
});
