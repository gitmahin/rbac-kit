import { MESSAGE } from "@rbac/constants";
import { beforeEach, describe, expect, test } from "vitest";
import { createRedisStorageForTest } from "../setup";

describe("Removing Permissions", () => {
  const ctx = createRedisStorageForTest();

  describe("Remove When Role Exists", () => {
    beforeEach(async () => {
      await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:delete",
        "post:update",
      ]);
    });

    test("it should return success after deleting permissions", async () => {
      const res = await ctx.storage.removePermissions("admin", [
        "post:create",
        "post:delete",
      ]);
      expect(res).toBe(MESSAGE.success);
      expect(await ctx.storage.getPermissions("admin")).toEqual([
        "post:update",
      ]);
    });

    test("it should return nochange after deleting permissions which have been already deleted or not exist", async () => {
      await ctx.storage.removePermissions("admin", [
        "post:create",
        "post:delete",
      ]);
      const res = await ctx.storage.removePermissions("admin", [
        "post:create",
        "post:delete",
      ]);
      expect(res).toBe(MESSAGE.nochange);
    });

    test("it should return failed if role is provided but permissions are not given", async () => {
      expect(await ctx.storage.removePermissions("admin", [])).toBe(
        MESSAGE.failed
      );
    });

    test("it should return failed if role is not provided but permissions are given", async () => {
      expect(await ctx.storage.hasPermission("admin", "post:update")).toBe(
        true
      );
      expect(await ctx.storage.removePermissions("", ["post:update"])).toBe(
        MESSAGE.failed
      );
    });

    test("it should return failed if both role and permissions are not given", async () => {
      expect(await ctx.storage.removePermissions("", [])).toBe(MESSAGE.failed);
    });
  });

  describe("Remove When Role Doesn't Exist", () => {
    test("it should return nochange if role doesn't exists", async () => {
      const res = await ctx.storage.removePermissions("admin", [
        "post:create",
        "post:delete",
      ]);
      expect(res).toBe(MESSAGE.nochange);
    });
  });
});
