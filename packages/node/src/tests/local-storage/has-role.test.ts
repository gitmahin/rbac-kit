import { createRbacStorage } from "@/createRbacStorage";
import { TinyLocalAdapter } from "@/adapters";
import { beforeAll, describe, expect, test, vi } from "vitest";

describe("Check hasRole method", () => {
  let local: TinyLocalAdapter;
  beforeAll(() => {
    local = createRbacStorage(TinyLocalAdapter);
  });

  test("it should call properly with role argument", () => {
    const spy = vi.spyOn(local, "hasRole");
    local.hasRole("admin");

    expect(spy).toHaveBeenCalledWith("admin");
  });

  test("it should return false if no role has been created", () => {
    const res = local.hasRole("admin");
    expect(res).toBe(false);
  });

  test("it should return false with empty string passed", () => {
    const res = local.hasRole("");
    expect(res).toBe(false);
  });
});
