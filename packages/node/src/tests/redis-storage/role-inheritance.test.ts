import { describe, expect, test, beforeEach } from "vitest";
import { sorted } from "../utils";
import { createRedisStorageForTest } from "../setup";

describe("Create Role With Inheritance", () => {
  const ctx = createRedisStorageForTest();

  // registered after the setup's beforeEach, so it runs after the key cleanup
  beforeEach(async () => {
    await ctx.storage.addRole("customer");
    await ctx.storage.addMPermissions("customer", [
      "order:create",
      "order:delete",
    ]);
  });

  test("it should create role with inherited permissions from another role", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["customer"],
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(res).toEqual(
      expect.arrayContaining(["order:create", "order:delete"])
    );
  });

  test("it should create role with inherited permissions from another role by matching pattern", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["customer"],
      pattern: "*:create",
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(sorted(res)).toEqual(["order:create"]);
  });

  test("it should create a role that inherits permissions from other roles by matching a pattern, case-insensitively", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["customer"],
      pattern: "*:Delete",
      enableCaseInsensitive: true,
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(sorted(res)).toEqual(["order:delete"]);
  });

  test("it should fail to inherit permissions from any role by matching pattern when case insensitive is disabled, returns no permissions", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["customer"],
      pattern: "*:Delete",
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(res).toEqual([]);
  });

  test("it should fail to inherit permissions from not exists role, returns no permissions", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["notexistsrole"],
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(res).toEqual([]);
  });

  test("it should fail to inherit permissions from where extend role is empty, returns no permissions", async () => {
    await ctx.storage.addRole("editor", {
      extends: [],
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(res).toEqual([]);
  });

  test("it should fail to inherit permissions from where pattern is empty, returns no permissions", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["customer"],
      pattern: "",
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(res).toEqual([]);
  });

  test("it should inherit only one existed role while another roles are not exists", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["customer", "another_10", "another_11"],
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(res).toEqual(
      expect.arrayContaining(["order:create", "order:delete"])
    );
  });

  test("it should inherit only one existed role while another roles are not exists with pattern matching", async () => {
    await ctx.storage.addRole("editor", {
      extends: ["another_10", "customer", "another_11"],
      pattern: "*:create",
    });

    const res = await ctx.storage.getPermissions("editor");
    expect(sorted(res)).toEqual(["order:create"]);
  });
});
