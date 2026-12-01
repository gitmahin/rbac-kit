import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

describe("Getting Permissions by Membership", () => {
  let local: TinyLocalAdapter;
  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
  });

  describe("Checking When Permissions Exist", () => {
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

    test("it should return only the permissions the role has, as strings", () => {
      expect(
        local.getHasPermissions("admin", [
          "post:create",
          "post:update",
          "post:edit",
        ])
      ).toEqual(["post:create", "post:update"]);
    });

    test("it should return only the permissions the role has, as number", () => {
      expect(
        local.getHasPermissions(
          "admin",
          ["post:create", "post:update", "post:edit"],
          "number"
        )
      ).toEqual([1, 1, 0]);
    });

    test("it should return empty array if role is passed but permissions are not given to match", () => {
      expect(local.getHasPermissions("admin", [])).toEqual([]);
    });

    test("it should return empty array if permissions are passed but role is not given to match", () => {
      expect(
        local.getHasPermissions("", ["post:create", "post:update"])
      ).toEqual([]);
    });

    test("it should return empty array if both role and permissions are not given to match", () => {
      expect(local.getHasPermissions("", [])).toEqual([]);
    });
  });

  describe("Check When Permissions not Exist", () => {
    test("it should return empty array if no role has been created, as strings", () => {
      expect(
        local.getHasPermissions("admin", ["post:create", "post:delete"])
      ).toEqual([]);
    });

    test("it should return array of Zeroes if no role has been created, as number", () => {
      expect(
        local.getHasPermissions(
          "admin",
          ["post:create", "post:delete"],
          "number"
        )
      ).toEqual([0, 0]);
    });
  });
});
