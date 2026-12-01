import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { MESSAGE } from "@rbac/constants";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

describe("Deleting Roles", () => {
  let local: TinyLocalAdapter;
  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
  });

  test("it should return success after deleting an existed role", () => {
    local.addRole("admin");
    const res = local.deleteRole("admin");
    expect(res).toBe(MESSAGE.success);
  });

  test("it should return nochange after deleting a non-existed role", () => {
    const res = local.deleteRole("admin");
    expect(res).toBe(MESSAGE.nochange);
  });
});
