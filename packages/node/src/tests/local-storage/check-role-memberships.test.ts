import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

describe("Checking Role Membership", () => {
  let local: TinyLocalAdapter;
  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
  });

  test("it should return true if role exists", () => {
    local.addRole("admin");
    expect(local.hasRole("admin")).toBe(true);
  });

  test("it should return false if role doesn't exist", () => {
    expect(local.hasRole("admin")).toBe(false);
  });
});
