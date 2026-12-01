import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

describe("Checking Permissions Membership", () => {
  let local: TinyLocalAdapter;
  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
    local.addRole("admin");
  });

  describe("Checking Single Permission Membership", () => {
    test("it should return true if permission exists", () => {
      local.addPermission("admin", "post:create");
      expect(local.hasPermission("admin", "post:create")).toBe(true);
    });

    test("it should return false if permission doesn't exist", () => {
      local.addPermission("admin", "post:create");
      expect(local.hasPermission("admin", "post:delete")).toBe(false);
    });

    test("it should return false if no permission has passed in the argument", () => {
      expect(local.hasPermission("admin", "")).toBe(false);
    });
  });

  describe("Checking Bulk Permission Membership", () => {
    test("it should return true if both permissions exists", () => {
      local.addMPermissions("admin", ["post:create", "post:delete"]);
      expect(
        local.hasBulkPermissions("admin", ["post:create", "post:delete"])
      ).toBe(true);
    });

    test("it should return false when any one of the permissions doesn't exist", () => {
      local.addMPermissions("admin", ["post:create", "post:delete"]);
      expect(
        local.hasBulkPermissions("admin", ["post:create", "post:update"])
      ).toBe(false);
    });

    test("it should return false when no permission provided", () => {
      local.addMPermissions("admin", ["post:create", "post:delete"]);
      expect(local.hasBulkPermissions("admin", [])).toBe(false);
    });

    test("it should return false if emtpy role is provided but permissions are given", () => {
      local.addMPermissions("admin", ["post:create", "post:delete"]);
      expect(local.hasBulkPermissions("", ["post:create", "post:delete"])).toBe(
        false
      );
    });
  });

  describe("Check Permissions by Pattern", () => {
    let local: TinyLocalAdapter;
    beforeEach(() => {
      local = createRbacStorage(TinyLocalAdapter);
      local.addRole("admin");
      local.addMPermissions("admin", [
        "post:create",
        "post:update",
        "post:delete",
        "order:create",
        "order:update",
        "order:delete",
      ]);
    });

    test("it should return true for permission '*:create'", () => {
      const res = local.hasPermissionByPattern("admin", "*:create");
      expect(res).toBe(true);
    });

    test("it should return false for permission not found permissions", () => {
      const res = local.hasPermissionByPattern("admin", "*:edit");
      expect(res).toBe(false);
    });

    test("it should return matched permissions as array for permission '*:create'", () => {
      const res = local.hasPermissionByPattern("admin", "*:create", {
        get_matched_permissions: true,
      });
      expect(res).toEqual(["post:create", "order:create"]);
    });

    test("it should return empty array for not matched permission", () => {
      const res = local.hasPermissionByPattern("admin", "*:none", {
        get_matched_permissions: true,
      });
      expect(res).toEqual([]);
    });

    test("it should return empty array for not exists role", () => {
      const res = local.hasPermissionByPattern("editor", "*:create", {
        get_matched_permissions: true,
      });
      expect(res).toEqual([]);
    });

    test("it should return false for not exists role", () => {
      const res = local.hasPermissionByPattern("editor", "*:create");
      expect(res).toBe(false);
    });

    test("it should return false for empty string passed in pattern", () => {
      const res = local.hasPermissionByPattern("admin", "");
      expect(res).toBe(false);
    });

    test("it should return emtpy array for empty string passed in pattern", () => {
      const res = local.hasPermissionByPattern("admin", "", {
        get_matched_permissions: true,
      });
      expect(res).toEqual([]);
    });

    test("it should return false for empty string passed in role", () => {
      const res = local.hasPermissionByPattern("", "*:create");
      expect(res).toBe(false);
    });

    test("it should return emtpy array for empty string passed in role", () => {
      const res = local.hasPermissionByPattern("", "*:create", {
        get_matched_permissions: true,
      });
      expect(res).toEqual([]);
    });
  });
});
