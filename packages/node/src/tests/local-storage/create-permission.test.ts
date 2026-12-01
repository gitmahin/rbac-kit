import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

describe("Create Permissions", () => {
  let local: TinyLocalAdapter;
  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
    local.addRole("admin");
  });

  describe("Check Getting All Permissions in Array", () => {
    let local: TinyLocalAdapter;
    beforeEach(() => {
      local = createRbacStorage(TinyLocalAdapter);
    });

    test("it should call properly with role argument", () => {
      const spy = vi.spyOn(local, "getPermissions");
      local.getPermissions("admin");

      expect(spy).toHaveBeenCalledWith("admin");
    });

    test("it should return only __EMPTY__ item in array if no permission has been added", () => {
      local.addRole("admin");
      const res = local.getPermissions("admin");
      expect(res).toEqual(["__EMPTY__"]);
    });

    test("it should return empty array of string if no role has been created", () => {
      const res = local.getPermissions("admin");
      expect(res).toEqual([]);
    });

    test("it should return empty array if emtpy string is given in role argument", () => {
      const res = local.getPermissions("");
      expect(res).toEqual([]);
    });
  });

  describe("Creating One Permission at a Time", () => {
    test("it should create one permission", () => {
      const spy = vi.spyOn(local, "addPermission");
      const res = local.addPermission("admin", "post:delete");

      expect(spy).toHaveBeenCalledWith("admin", "post:delete");
      expect(res).toBe(MESSAGE.success);
      expect(local.getPermissions("admin")).toEqual([
        "__EMPTY__",
        "post:delete",
      ]);
    });

    test("it should return failed if empty string passed as role but permission is given", () => {
      const res = local.addPermission("", "post:delete");
      expect(res).toBe(MESSAGE.failed);
    });

    test("it should return failed if empty string passed as permission", () => {
      const res = local.addPermission("admin", "");
      expect(res).toBe(MESSAGE.failed);
      expect(local.getPermissions("admin")).toEqual(["__EMPTY__"]);
    });

    test("it should return nochange when the same permission is created twice", () => {
      local.addPermission("admin", "post:delete");
      const res = local.addPermission("admin", "post:delete");
      expect(res).toBe(MESSAGE.nochange);
    });
  });

  describe("Creating Multiple Permission at Once", () => {
    test("it should call properly with role and multiple permissions in argument", () => {
      const spy = vi.spyOn(local, "addMPermissions");
      local.addMPermissions("admin", ["post:create", "post:update"]);
      expect(spy).toHaveBeenCalledWith("admin", ["post:create", "post:update"]);
    });

    test("it should create multiple permissions at once", () => {
      const res = local.addMPermissions("admin", [
        "post:create",
        "post:update",
      ]);
      expect(local.getPermissions("admin")).toEqual([
        "__EMPTY__",
        "post:create",
        "post:update",
      ]);
      expect(res).toBe(MESSAGE.success);
    });

    test("it should return success for creating same permissions twice for multiple permissions", () => {
      local.addMPermissions("admin", ["post:create", "post:update"]);
      const res = local.addMPermissions("admin", [
        "post:create",
        "post:update",
      ]);
      expect(res).toBe(MESSAGE.success);
    });

    test("it should return failed if empty permissions passed in argument", () => {
      const res = local.addMPermissions("admin", []);
      expect(res).toBe(MESSAGE.failed);
    });

    test("it should return failed if empty string passed in role argument but permissions are given", () => {
      const res = local.addMPermissions("", ["post:create", "post:update"]);
      expect(res).toBe(MESSAGE.failed);
    });

    test("it should stop adding permission and return failed if empty string passed as permission for multiple permissions", () => {
      const res = local.addMPermissions("admin", ["post:update", ""]);
      expect(res).toBe(MESSAGE.failed);
      expect(local.getPermissions("admin")).toEqual([
        "__EMPTY__",
        "post:update",
      ]);
    });
  });
});
