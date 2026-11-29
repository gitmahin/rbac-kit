import { MESSAGE } from "@rbac/constants";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { sorted } from "../utils";

import { createRedisStorageForTest } from "../setup";

describe("Create Permissions", () => {
  const ctx = createRedisStorageForTest();

  beforeEach(async () => {
    await ctx.storage.addRole("admin");
  });

  describe("Check Getting All Permissions in Array", () => {
    test("it should call properly with role argument", async () => {
      const spy = vi.spyOn(ctx.storage, "getPermissions");
      await ctx.storage.getPermissions("admin");

      expect(spy).toHaveBeenCalledWith("admin");
    });

    test("it should return only __EMPTY__ item in array if no permission has been added", async () => {
      expect(await ctx.storage.getPermissions("admin")).toEqual(["__EMPTY__"]);
    });

    test("it should return empty array of string if no role has been created", async () => {
      expect(await ctx.storage.getPermissions("ghost")).toEqual([]);
    });

    test("it should return empty array if emtpy string is given in role argument", async () => {
      expect(await ctx.storage.getPermissions("")).toEqual([]);
    });
  });

  describe("Creating One Permission at a Time", () => {
    test("it should create one permission", async () => {
      const spy = vi.spyOn(ctx.storage, "addPermission");
      const res = await ctx.storage.addPermission("admin", "post:delete");

      expect(spy).toHaveBeenCalledWith("admin", "post:delete");
      expect(res).toBe(MESSAGE.success);
      expect(sorted(await ctx.storage.getPermissions("admin"))).toEqual(
        sorted(["__EMPTY__", "post:delete"])
      );
    });

    test("it should return failed if empty string passed as role but permission is given", async () => {
      expect(await ctx.storage.addPermission("", "post:delete")).toBe(
        MESSAGE.failed
      );
    });

    test("it should return failed if empty string passed as permission", async () => {
      expect(await ctx.storage.addPermission("admin", "")).toBe(MESSAGE.failed);
      expect(await ctx.storage.getPermissions("admin")).toEqual(["__EMPTY__"]);
    });

    test("it should return nochange when the same permission is created twice", async () => {
      await ctx.storage.addPermission("admin", "post:delete");
      expect(await ctx.storage.addPermission("admin", "post:delete")).toBe(
        MESSAGE.nochange
      );
    });
  });

  describe("Creating Multiple Permission at Once", () => {
    test("it should call properly with role and multiple permissions in argument", async () => {
      const spy = vi.spyOn(ctx.storage, "addMPermissions");
      await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:update",
      ]);

      expect(spy).toHaveBeenCalledWith("admin", ["post:create", "post:update"]);
    });

    test("it should create multiple permissions at once", async () => {
      const res = await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:update",
      ]);

      expect(sorted(await ctx.storage.getPermissions("admin"))).toEqual(
        sorted(["__EMPTY__", "post:create", "post:update"])
      );
      expect(res).toBe(MESSAGE.success);
    });

    test("it should return nochange for creating same permissions twice for multiple permissions", async () => {
      await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:update",
      ]);
      const res = await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:update",
      ]);
      expect(res).toBe(MESSAGE.nochange);
    });

    test("it should return failed if empty permissions passed in argument", async () => {
      expect(await ctx.storage.addMPermissions("admin", [])).toBe(
        MESSAGE.failed
      );
    });

    test("it should return failed if empty string passed in role argument but permissions are given", async () => {
      expect(
        await ctx.storage.addMPermissions("", ["post:create", "post:update"])
      ).toBe(MESSAGE.failed);
    });
  });
});
