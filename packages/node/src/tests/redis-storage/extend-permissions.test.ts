import { MESSAGE } from "@rbac/constants";
import { describe, expect, test, beforeEach } from "vitest";
import { sorted } from "../utils";
import { createRedisStorageForTest } from "../setup";

describe("RedisStorage extendPermissions", () => {
  const ctx = createRedisStorageForTest();

  // registered after the setup's beforeEach, so it runs after the key cleanup
  beforeEach(async () => {
    await ctx.storage.addMPermissions("viewer", ["post:read", "comment:read"]);
    await ctx.storage.addMPermissions("editor", ["post:write", "post:read"]);
  });

  describe("input validation", () => {
    test("it should return failed when extend_from is empty", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: [],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.failed);
      expect(await ctx.storage.hasRole("admin")).toBe(false);
    });

    test("it should return failed when extend_to is empty", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: [],
      });
      expect(res).toBe(MESSAGE.failed);
    });
  });

  describe("source roles", () => {
    test("it should return nochange when the source role does not exist", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["ghost"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(await ctx.storage.hasRole("admin")).toBe(false);
    });

    test("it should skip a missing source role and copy from the valid ones", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer", "ghost"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:read",
          "comment:read",
        ])
      ).toBe(true);
    });

    test("it should skip a missing source regardless of its position", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["ghost", "viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(await ctx.storage.hasPermission("admin", "post:read")).toBe(true);
    });

    test("it should return nochange when every source role is missing", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["ghost", "phantom"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(await ctx.storage.hasRole("admin")).toBe(false);
    });

    test("it should not modify the source role", async () => {
      const before = sorted(await ctx.storage.getPermissions("viewer"));
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(sorted(await ctx.storage.getPermissions("viewer"))).toEqual(
        before
      );
    });
  });

  describe("copying permissions", () => {
    test("it should copy all permissions to a single target", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:read",
          "comment:read",
        ])
      ).toBe(true);
    });

    test("it should copy permissions to multiple targets", async () => {
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin", "moderator"],
      });
      expect(await ctx.storage.hasPermission("admin", "post:read")).toBe(true);
      expect(await ctx.storage.hasPermission("moderator", "post:read")).toBe(
        true
      );
    });

    test("it should merge permissions from multiple sources without duplicates", async () => {
      await ctx.storage.extendPermissions({
        extend_from: ["viewer", "editor"],
        extend_to: ["admin"],
      });
      const perms = await ctx.storage.getPermissions("admin");
      expect(perms).toEqual(
        expect.arrayContaining(["post:read", "post:write", "comment:read"])
      );
      expect(perms.filter((p) => p === "post:read")).toHaveLength(1);
    });

    test("it should create the target role when it does not exist", async () => {
      expect(await ctx.storage.hasRole("admin")).toBe(false);
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(await ctx.storage.hasRole("admin")).toBe(true);
    });

    test("it should keep the target's existing permissions", async () => {
      await ctx.storage.addMPermissions("admin", ["user:delete"]);
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "user:delete",
          "post:read",
        ])
      ).toBe(true);
    });

    test("it should produce the same permission set when run twice", async () => {
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      const first = sorted(await ctx.storage.getPermissions("admin"));
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(sorted(await ctx.storage.getPermissions("admin"))).toEqual(first);
    });

    test("it should leave a role unchanged when extending it onto itself", async () => {
      const before = await ctx.storage.getPermissions("viewer");
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["viewer"],
      });
      const after = await ctx.storage.getPermissions("viewer");
      expect(after).toEqual(expect.arrayContaining(before));
      expect(after.filter((p) => p === "post:read")).toHaveLength(1);
    });
  });

  describe("pattern filtering", () => {
    test("it should copy only permissions matching the pattern", async () => {
      await ctx.storage.extendPermissions({
        extend_from: ["editor", "viewer"],
        extend_to: ["admin"],
        pattern: "post:*",
      });
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:read",
          "post:write",
        ])
      ).toBe(true);
      expect(await ctx.storage.hasPermission("admin", "comment:read")).toBe(
        false
      );
    });

    test("it should return nochange and not create the target when nothing matches", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "user:*",
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(await ctx.storage.hasRole("admin")).toBe(false);
    });

    test("it should support a suffix pattern like *:read", async () => {
      await ctx.storage.extendPermissions({
        extend_from: ["editor", "viewer"],
        extend_to: ["admin"],
        pattern: "*:read",
      });
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:read",
          "comment:read",
        ])
      ).toBe(true);
      expect(await ctx.storage.hasPermission("admin", "post:write")).toBe(
        false
      );
    });

    test("it should be case-sensitive by default", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "POST:*",
      });
      expect(res).toBe(MESSAGE.nochange);
    });

    test("it should ignore case when enableCaseInsensitive is true", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "POST:*",
        enableCaseInsensitive: true,
      });
      expect(res).toBe(MESSAGE.success);
      expect(await ctx.storage.hasPermission("admin", "post:read")).toBe(true);
    });
  });

  describe("optional and missing arguments", () => {
    test("it should copy all permissions when pattern is not provided", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:read",
          "comment:read",
        ])
      ).toBe(true);
    });

    test("it should copy all permissions when pattern is undefined", async () => {
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: undefined,
      });
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:read",
          "comment:read",
        ])
      ).toBe(true);
    });

    test("it should treat an empty string pattern as no pattern", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["admin"],
        pattern: "",
      });
      expect(res).toBe(MESSAGE.success);
      expect(
        await ctx.storage.hasBulkPermissions("admin", [
          "post:read",
          "comment:read",
        ])
      ).toBe(true);
    });

    // the async wrapper handles both a sync throw and a rejected promise
    test("it should throw when extend_from is not provided", async () => {
      await expect(
        (async () =>
          // @ts-expect-error extend_from is required
          ctx.storage.extendPermissions({ extend_to: ["admin"] }))()
      ).rejects.toThrow(TypeError);
    });

    test("it should throw when extend_to is not provided", async () => {
      await expect(
        (async () =>
          // @ts-expect-error extend_to is required
          ctx.storage.extendPermissions({ extend_from: ["viewer"] }))()
      ).rejects.toThrow(TypeError);
    });

    test("it should throw when called with no arguments", async () => {
      await expect(
        (async () =>
          // @ts-expect-error argument is required
          ctx.storage.extendPermissions())()
      ).rejects.toThrow(TypeError);
    });
  });

  describe("empty string roles", () => {
    test("it should return nochange when extend_from contains only an empty string", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: [""],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.nochange);
      expect(await ctx.storage.hasRole("admin")).toBe(false);
    });

    test("it should skip an empty string in extend_from and copy from the valid roles", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["", "viewer"],
        extend_to: ["admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(await ctx.storage.hasPermission("admin", "post:read")).toBe(true);
    });

    test("it should not create an empty-string target role", async () => {
      await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: [""],
      });
      expect(await ctx.storage.hasRole("")).toBe(false);
    });

    test("it should skip an empty-string target and still extend the valid ones", async () => {
      const res = await ctx.storage.extendPermissions({
        extend_from: ["viewer"],
        extend_to: ["", "admin"],
      });
      expect(res).toBe(MESSAGE.success);
      expect(await ctx.storage.hasRole("")).toBe(false);
      expect(await ctx.storage.hasPermission("admin", "post:read")).toBe(true);
    });
  });
});
