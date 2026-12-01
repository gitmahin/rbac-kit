import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

describe("Create Admin role", () => {
  let local: TinyLocalAdapter;
  beforeAll(() => {
    local = createRbacStorage(TinyLocalAdapter);
  });

  test("it should call properly with role argument", () => {
    const spy = vi.spyOn(local, "addRole");
    local.addRole("user");
    expect(spy).toHaveBeenCalledWith("user");
  });

  test("it should return success response after creating new role", () => {
    const res = local.addRole("admin");
    expect(res).toBe(MESSAGE.success);
  });

  test("it should return failed if empty string passed in role argument to create new role", () => {
    const res = local.addRole("");
    expect(res).toBe(MESSAGE.failed);
  });

  test("returns nochange when the same role is created twice", () => {
    const res = local.addRole("admin");
    expect(res).toBe(MESSAGE.nochange);
  });

  test("it should return true if role is created", () => {
    const res = local.hasRole("admin");
    expect(res).toBe(true);
  });

  test("addPermission should creates the role if role is missing and adds the permission", () => {
    expect(local.addPermission("admin", "post:delete")).toBe(MESSAGE.success);
    expect(local.hasRole("admin")).toBe(true);
    expect(local.getPermissions("admin")).toEqual(["__EMPTY__", "post:delete"]);
  });

  describe("Create Role With Inheritance", () => {
    let local: TinyLocalAdapter;
    beforeEach(() => {
      local = createRbacStorage(TinyLocalAdapter);
      local.addRole("customer");
      local.addMPermissions("customer", ["order:create", "order:delete"]);
    });
    test("it should create role with inherited permissions from another role", () => {
      local.addRole("editor", {
        extends: ["customer"],
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__", "order:create", "order:delete"]);
    });

    test("it should create role with inherited permissions from another role by matching pattern", () => {
      local.addRole("editor", {
        extends: ["customer"],
        pattern: "*:create",
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__", "order:create"]);
    });

    test("it should create a role that inherits permissions from other roles by matching a pattern, case-insensitively", () => {
      local.addRole("editor", {
        extends: ["customer"],
        pattern: "*:Delete",
        enableCaseInsensitive: true,
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__", "order:delete"]);
    });

    test("it should fail to inherit permissions from any role by matching pattern when case insensitive is disabled, returns empty placeholder", () => {
      local.addRole("editor", {
        extends: ["customer"],
        pattern: "*:Delete",
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__"]);
    });

    test("it should fail to inherit permissions from not exists role, returns empty placeholder", () => {
      local.addRole("editor", {
        extends: ["notexistsrole"],
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__"]);
    });

    test("it should fail to inherit permissions from where extend role is empty, returns empty placeholder", () => {
      local.addRole("editor", {
        extends: [],
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__"]);
    });
    test("it should fail to inherit permissions from where pattern is empty, returns empty placeholder", () => {
      local.addRole("editor", {
        extends: ["customer"],
        pattern: "",
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__"]);
    });

    test("it should inherit only one existed role while another roles are not exists", () => {
      local.addRole("editor", {
        extends: ["customer", "another_10", "another_11"],
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__", "order:create", "order:delete"]);
    });

    test("it should inherit only one existed role while another roles are not exists with pattern matching", () => {
      local.addRole("editor", {
        extends: ["another_10", "customer", "another_11"],
        pattern: "*:create",
      });

      const res = local.getPermissions("editor");
      expect(res).toEqual(["__EMPTY__", "order:create"]);
    });
  });
});
