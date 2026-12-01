import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { beforeEach, describe, expect, test } from "vitest";

describe("Get Roles", () => {
  let local: TinyLocalAdapter;
  beforeEach(() => {
    local = createRbacStorage(TinyLocalAdapter);
  });

  test("it should return all roles as array of string", () => {
    local.addRole("admin");
    local.addRole("user");

    expect(local.getRoles()).toEqual(["admin", "user"]);
  });

  test("it should return empty array if no role has been created", () => {
    expect(local.getRoles()).toEqual([]);
  });
});
