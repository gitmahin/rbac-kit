import { describe, test, expect, beforeEach } from "vitest";
import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";

describe("extendPermissions", () => {
  let local: TinyLocalAdapter;

  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
    local.addMPermissions("viewer", ["post:read", "comment:read"]);
    local.addMPermissions("editor", ["post:write", "post:read"]);
  });

  describe("input validation", () => {
    test("it should return failed when extend_from is empty", async () => {
      const res = await local.extendPermissions({
        extend_from: [],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.failed);
      expect(local.hasRole("admin")).toBe(false);
    });

    test("it should return failed when extend_to is empty", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: [],
      });
      expect(res).toBe(MESSAGE.failed);
    });
  });

  describe("source roles", () => {
    test("it should return nochange when the source role does not exist", async () => {
      const res = await local.extendPermissions({
        extend_from: ["ghost"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(local.hasRole("admin")).toBe(false);
    });

    test("it should skip a missing source role and copy from the valid ones", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer", "ghost"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        local.hasBulkPermissions("admin", ["post:read", "comment:read"])
      ).toBe(true);
    });

    test("it should skip a missing source regardless of its position", async () => {
      const res = await local.extendPermissions({
        extend_from: ["ghost", "viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(local.hasPermission("admin", "post:read")).toBe(true);
    });

    test("it should return nochange when every source role is missing", async () => {
      const res = await local.extendPermissions({
        extend_from: ["ghost", "phantom"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(local.hasRole("admin")).toBe(false);
    });

    test("it should not modify the source role", async () => {
      const before = [...local.getPermissions("viewer")!].sort();
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect([...local.getPermissions("viewer")!].sort()).toEqual(before);
    });
  });

  describe("copying permissions", () => {
    test("it should copy all permissions to a single target", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        local.hasBulkPermissions("admin", ["post:read", "comment:read"])
      ).toBe(true);
    });

    test("it should copy permissions to multiple targets", async () => {
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin", "moderator"],
      });
      expect(local.hasPermission("admin", "post:read")).toBe(true);
      expect(local.hasPermission("moderator", "post:read")).toBe(true);
    });

    test("it should merge permissions from multiple sources without duplicates", async () => {
      await local.extendPermissions({
        extend_from: ["viewer", "editor"],
        extend_to: ["admin"],
      });
      const perms = local.getPermissions("admin");
      expect(perms).toEqual(
        expect.arrayContaining(["post:read", "post:write", "comment:read"])
      );
      expect(perms?.filter((p) => p === "post:read")).toHaveLength(1);
    });

    test("it should create the target role when it does not exist", async () => {
      expect(local.hasRole("admin")).toBe(false);
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(local.hasRole("admin")).toBe(true);
    });

    test("it should keep the target's existing permissions", async () => {
      local.addMPermissions("admin", ["user:delete"]);
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(
        local.hasBulkPermissions("admin", ["user:delete", "post:read"])
      ).toBe(true);
    });

    test("it should produce the same permission set when run twice", async () => {
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      const first = [...local.getPermissions("admin")!].sort();
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect([...local.getPermissions("admin")!].sort()).toEqual(first);
    });

    test("it should leave a role unchanged when extending it onto itself", async () => {
      const before = [...local.getPermissions("viewer")!].sort();
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["viewer"],
      });
      expect([...local.getPermissions("viewer")!].sort()).toEqual(before);
    });
  });

  describe("pattern filtering", () => {
    test("it should copy only permissions matching the pattern", async () => {
      await local.extendPermissions({
        extend_from: ["editor", "viewer"],
        extend_to: ["admin"],
        pattern: "post:*",
      });
      expect(
        local.hasBulkPermissions("admin", ["post:read", "post:write"])
      ).toBe(true);
      expect(local.hasPermission("admin", "comment:read")).toBe(false);
    });

    test("it should return nochange and not create the target when nothing matches", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "user:*",
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(local.hasRole("admin")).toBe(false);
    });

    test("it should support a suffix pattern like *:read", async () => {
      await local.extendPermissions({
        extend_from: ["editor", "viewer"],
        extend_to: ["admin"],
        pattern: "*:read",
      });
      expect(
        local.hasBulkPermissions("admin", ["post:read", "comment:read"])
      ).toBe(true);
      expect(local.hasPermission("admin", "post:write")).toBe(false);
    });

    test("it should be case-sensitive by default", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "POST:*",
      });
      expect(res).toBe(MESSAGE.nochange);
    });

    test("it should ignore case when enableCaseInsensitive is true", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "POST:*",
        enableCaseInsensitive: true,
      });
      expect(res).toBe(MESSAGE.success);
      expect(local.hasPermission("admin", "post:read")).toBe(true);
    });
  });

  describe("optional and missing arguments", () => {
    test("it should copy all permissions when pattern is not provided", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        local.hasBulkPermissions("admin", ["post:read", "comment:read"])
      ).toBe(true);
    });

    test("it should copy all permissions when pattern is undefined", async () => {
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: undefined,
      });
      expect(
        local.hasBulkPermissions("admin", ["post:read", "comment:read"])
      ).toBe(true);
    });

    test("it should treat an empty string pattern as no pattern", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "",
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        local.hasBulkPermissions("admin", ["post:read", "comment:read"])
      ).toBe(true);
    });

    test("it should throw when extend_from is not provided", () => {
      expect(() =>
        // @ts-expect-error extend_from is required
        local.extendPermissions({ extend_to: ["admin"] })
      ).toThrow(TypeError);
    });

    test("it should throw when extend_to is not provided", () => {
      expect(() =>
        // @ts-expect-error extend_to is required
        local.extendPermissions({ extend_from: ["viewer"] })
      ).toThrow(TypeError);
    });

    test("it should throw when called with no arguments", () => {
      // @ts-expect-error argument is required
      expect(() => local.extendPermissions()).toThrow(TypeError);
    });
  });

  describe("empty string roles", () => {
    test("it should return nochange when extend_from contains only an empty string", async () => {
      const res = await local.extendPermissions({
        extend_from: [""],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(local.hasRole("admin")).toBe(false);
    });

    test("it should skip an empty string in extend_from and copy from the valid roles", async () => {
      const res = await local.extendPermissions({
        extend_from: ["", "viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(local.hasPermission("admin", "post:read")).toBe(true);
    });

    test("it should not create an empty-string target role", async () => {
      await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: [""],
      });
      expect(local.hasRole("")).toBe(false);
    });

    test("it should skip an empty-string target and still extend the valid ones", async () => {
      const res = await local.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["", "admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(local.hasRole("")).toBe(false);
      expect(local.hasPermission("admin", "post:read")).toBe(true);
    });
  });
});
