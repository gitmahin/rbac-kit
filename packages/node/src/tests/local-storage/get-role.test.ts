import { createRbacStorage } from "@/createRbacStorage";
import { LocalStorage } from "@/storage";
import { beforeEach, describe, expect, test } from "vitest";

describe("Get Roles", () => {
  let local: LocalStorage;
  beforeEach(() => {
    local = createRbacStorage(LocalStorage);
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
