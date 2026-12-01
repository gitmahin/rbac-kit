import { beforeEach, describe, expect, test } from "vitest";
import { createRedisStorageForTest } from "../setup";
import { sorted } from "../utils";

describe("Checking Permissions Membership", () => {
  const ctx = createRedisStorageForTest();

  beforeEach(async () => {
    await ctx.storage.addRole("admin");
  });

  describe("Checking Single Permission Membership", () => {
    test("it should return true if permission exists", async () => {
      await ctx.storage.addPermission("admin", "post:create");
      expect(await ctx.storage.hasPermission("admin", "post:create")).toBe(
        true
      );
    });

    test("it should return false if permission doesn't exist", async () => {
      await ctx.storage.addPermission("admin", "post:create");
      expect(await ctx.storage.hasPermission("admin", "post:delete")).toBe(
        false
      );
    });

    test("it should return false if no permission has passed in the argument", async () => {
      expect(await ctx.storage.hasPermission("admin", "")).toBe(false);
    });
  });

  describe("Checking Bulk Permission Membership", () => {
    beforeEach(async () => {
      await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:delete",
      ]);
    });

    test("it should return true if both permissions exists", async () => {
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:create",
          "post:delete",
        ])
      ).toBe(true);
    });

    test("it should return false when any one of the permissions doesn't exist", async () => {
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:create",
          "post:update",
        ])
      ).toBe(false);
    });

    test("it should return false when no permission provided", async () => {
      expect(await ctx.storage.hasBulkPermissions("admin", [])).toBe(false);
    });

    test("it should return false if emtpy role is provided but permissions are given", async () => {
      expect(
        await ctx.storage.hasBulkPermissions("", ["post:create", "post:delete"])
      ).toBe(false);
    });
  });

  describe("Check Permissions by Pattern", () => {
    // registered after the setup's beforeEach, so it runs after the key cleanup
    beforeEach(async () => {
      await ctx.storage.addRole("admin");
      await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:update",
        "post:delete",
        "order:create",
        "order:update",
        "order:delete",
      ]);
    });

    test("it should return true for permission '*:create'", async () => {
      const res = await ctx.storage.hasPermissionByPattern("admin", "*:create");
      expect(res).toBe(true);
    });

    test("it should return false for permission not found permissions", async () => {
      const res = await ctx.storage.hasPermissionByPattern("admin", "*:edit");
      expect(res).toBe(false);
    });

    test("it should return matched permissions as array for permission '*:create'", async () => {
      const res = await ctx.storage.hasPermissionByPattern(
        "admin",
        "*:create",
        {
          get_matched_permissions: true,
        }
      );
      expect(sorted(res as string[])).toEqual(
        sorted(["post:create", "order:create"])
      );
    });

    test("it should return empty array for not matched permission", async () => {
      const res = await ctx.storage.hasPermissionByPattern("admin", "*:none", {
        get_matched_permissions: true,
      });
      expect(res).toEqual([]);
    });

    test("it should return empty array for not exists role", async () => {
      const res = await ctx.storage.hasPermissionByPattern(
        "editor",
        "*:create",
        {
          get_matched_permissions: true,
        }
      );
      expect(res).toEqual([]);
    });

    test("it should return false for not exists role", async () => {
      const res = await ctx.storage.hasPermissionByPattern(
        "editor",
        "*:create"
      );
      expect(res).toBe(false);
    });

    test("it should return false for empty string passed in pattern", async () => {
      const res = await ctx.storage.hasPermissionByPattern("admin", "");
      expect(res).toBe(false);
    });

    test("it should return emtpy array for empty string passed in pattern", async () => {
      const res = await ctx.storage.hasPermissionByPattern("admin", "", {
        get_matched_permissions: true,
      });
      expect(res).toEqual([]);
    });

    test("it should return false for empty string passed in role", async () => {
      const res = await ctx.storage.hasPermissionByPattern("", "*:create");
      expect(res).toBe(false);
    });

    test("it should return emtpy array for empty string passed in role", async () => {
      const res = await ctx.storage.hasPermissionByPattern("", "*:create", {
        get_matched_permissions: true,
      });
      expect(res).toEqual([]);
    });
  });
});
