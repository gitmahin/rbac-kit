import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

describe("Removing Permissions", () => {
  let local: TinyLocalAdapter;
  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
  });

  describe("Remove When Role Exists", () => {
    let local: TinyLocalAdapter;
    beforeAll(() => {
      local = createRbacStorage(TinyLocalAdapter);
      local.addRole("admin");
      local.addMPermissions("admin", [
        "post:create",
        "post:delete",
        "post:update",
      ]);
    });

    test("it should return success after deleting permissions", () => {
      const res = local.removePermissions("admin", [
        "post:create",
        "post:delete",
      ]);
      expect(res).toBe(MESSAGE.success);
    });

    test("it should return nochange after deleting permissions which have been already deleted or not exist", () => {
      const res = local.removePermissions("admin", [
        "post:create",
        "post:delete",
      ]);
      expect(res).toBe(MESSAGE.nochange);
    });

    test("it should return failed if role is provided but permissions are not given", () => {
      const res = local.removePermissions("admin", []);
      expect(res).toBe(MESSAGE.failed);
    });

    test("it should return failed if role is not provided but permissions are given", () => {
      expect(local.hasPermission("admin", "post:update")).toBe(true);
      const res = local.removePermissions("", ["post:update"]);
      expect(res).toBe(MESSAGE.failed);
    });

    test("it should return failed if both role and permissions are not given", () => {
      const res = local.removePermissions("", []);
      expect(res).toBe(MESSAGE.failed);
    });
  });

  describe("Remove When Role Doesn't Exist", () => {
    test("it should return nochange if role doesn't exists", () => {
      const res = local.removePermissions("admin", [
        "post:create",
        "post:delete",
      ]);
      expect(res).toBe(MESSAGE.nochange);
    });
  });
});
