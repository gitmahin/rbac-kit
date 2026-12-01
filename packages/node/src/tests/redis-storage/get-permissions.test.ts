import { beforeEach, describe, expect, test } from "vitest";
import { createRedisStorageForTest } from "../setup";

describe("Getting Permissions by Membership", () => {
  const ctx = createRedisStorageForTest();

  describe("Checking When Permissions Exist", () => {
    beforeEach(async () => {
      await ctx.storage.addMPermissions("admin", [
        "post:create",
        "post:delete",
        "post:update",
      ]);
    });

    test("it should return only the permissions the role has, as strings", async () => {
      expect(
        await ctx.storage.getHasPermissions("admin", [
          "post:create",
          "post:update",
          "post:edit",
        ])
      ).toEqual(["post:create", "post:update"]);
    });

    test("it should return only the permissions the role has, as number", async () => {
      expect(
        await ctx.storage.getHasPermissions(
          "admin",
          ["post:create", "post:update", "post:edit"],
          "number"
        )
      ).toEqual([1, 1, 0]);
    });

    test("it should return empty array if role is passed but permissions are not given to match", async () => {
      expect(await ctx.storage.getHasPermissions("admin", [])).toEqual([]);
    });

    test("it should return empty array if permissions are passed but role is not given to match", async () => {
      expect(
        await ctx.storage.getHasPermissions("", ["post:create", "post:update"])
      ).toEqual([]);
    });

    test("it should return empty array if both role and permissions are not given to match", async () => {
      expect(await ctx.storage.getHasPermissions("", [])).toEqual([]);
    });
  });

  describe("Check When Permissions not Exist", () => {
    test("it should return empty array if no role has been created, as strings", async () => {
      expect(
        await ctx.storage.getHasPermissions("admin", [
          "post:create",
          "post:delete",
        ])
      ).toEqual([]);
    });

    test("it should return array of Zeroes if no role has been created, as number", async () => {
      expect(
        await ctx.storage.getHasPermissions(
          "admin",
          ["post:create", "post:delete"],
          "number"
        )
      ).toEqual([0, 0]);
    });
  });
});
