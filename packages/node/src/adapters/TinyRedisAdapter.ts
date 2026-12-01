import type {
  AddRoleOptionsType,
  HasPermissionByPatternOptionsType,
  IStorage,
} from "@rbac/types";
import { EMPTY_SET_ITEM, MESSAGE } from "@rbac/constants";
import type { RedisClientType } from "../type";
import { wildcardMatch } from "@/utils";

export class TinyRedisAdapter implements IStorage {
  static redis: RedisClientType;
  uid: string = "";

  constructor(redis: RedisClientType, uid: string) {
    TinyRedisAdapter.redis = redis;
    this.uid = `${uid}:`;
  }

  async addRole(role: string, options?: AddRoleOptionsType): Promise<string> {
    if (!role) return MESSAGE.failed;
    const roles = options?.extends;
    const pattern = options?.pattern;

    if (roles) {
      const multi = TinyRedisAdapter.redis.multi();
      for (const role of roles) {
        multi.sMembers(this.uid + role);
      }

      const data = await multi.exec();

      const unique_permissions = new Set<string>();
      for (const permissions of data) {
        if (!(permissions as unknown as string[]).length) continue;
        for (const permission of permissions as unknown as string[]) {
          if (pattern) {
            if (
              wildcardMatch(
                permission,
                pattern,
                options.enableCaseInsensitive ?? false
              )
            )
              unique_permissions.add(permission);
          } else {
            if (pattern !== "") unique_permissions.add(permission);
            else break;
          }
        }
      }
      if (!unique_permissions.size) return MESSAGE.nochange;
      return await this.addMPermissions(role, [...unique_permissions]);
    }
    const res = await TinyRedisAdapter.redis.sAdd(
      this.uid + role,
      EMPTY_SET_ITEM
    );
    if (res == 1) return MESSAGE.success;
    else return MESSAGE.nochange;
  }

  async addPermission(role: string, permission: string): Promise<string> {
    if (!role || !permission) return MESSAGE.failed;
    const res = await TinyRedisAdapter.redis.sAdd(this.uid + role, permission);
    if (res == 1) return MESSAGE.success;
    else return MESSAGE.nochange;
  }

  async addMPermissions(role: string, permissions: string[]): Promise<string> {
    if (!role || !permissions.length) return MESSAGE.failed;
    const res = await TinyRedisAdapter.redis.sAdd(this.uid + role, permissions);
    if (Number(res) >= 1) return MESSAGE.success;
    else return MESSAGE.nochange;
  }

  async extendPermissions({
    extend_from,
    extend_to,
    pattern,
    enableCaseInsensitive = false,
  }: {
    extend_from: string[];
    extend_to: string[];
    pattern?: string;
    enableCaseInsensitive?: boolean;
  }): Promise<string> {
    if (!extend_from.length || !extend_to.length) return MESSAGE.failed;
    const multi_for_permissions = TinyRedisAdapter.redis.multi();
    for (const role of extend_from) {
      multi_for_permissions.sMembers(this.uid + role);
    }
    const data = await multi_for_permissions.exec();
    if (!data.length) return MESSAGE.nochange;
    const unique_permissions = new Set<string>();
    for (const permissions of data) {
      if (!(permissions as unknown as string[]).length) continue;
      for (const permission of permissions as unknown as string[]) {
        if (!permission) continue;
        if (pattern) {
          if (wildcardMatch(permission, pattern, enableCaseInsensitive))
            unique_permissions.add(permission);
        } else {
          unique_permissions.add(permission);
        }
      }
    }
    if (!unique_permissions.size) return MESSAGE.nochange;
    const multi_for_extend_to = TinyRedisAdapter.redis.multi();
    for (const role of extend_to) {
      if (!role) continue;
      multi_for_extend_to.sAdd(this.uid + role, [
        ...unique_permissions,
        ...EMPTY_SET_ITEM,
      ]);
    }
    await multi_for_extend_to.exec();
    return MESSAGE.success;
  }

  async getPermissions(role: string): Promise<string[]> {
    if (!role) return [];
    // @ts-ignore
    return (await TinyRedisAdapter.redis.sMembers(this.uid + role)) ?? [];
  }

  async hasPermission(role: string, permission: string): Promise<boolean> {
    return (
      Number(
        await TinyRedisAdapter.redis.sIsMember(this.uid + role, permission)
      ) === 1
    );
  }

  async hasPermissionByPattern(
    role: string,
    pattern: string,
    options?: HasPermissionByPatternOptionsType
  ): Promise<boolean | string[]> {
    const get_matched = options?.get_matched_permissions ?? false;
    if (!role || !pattern) {
      if (get_matched) return [];
      return false;
    }
    const permissions = await TinyRedisAdapter.redis.sMembers(this.uid + role);
    const matched_permissions = new Set<string>();
    for (const permission of permissions) {
      const str_permission = String(permission);
      if (
        wildcardMatch(
          String(str_permission),
          pattern,
          options?.enableCaseInsensitive ?? false
        )
      ) {
        if (get_matched) {
          matched_permissions.add(str_permission);
        } else {
          return true;
        }
      }
    }

    if (get_matched) {
      return [...matched_permissions];
    }
    return false;
  }

  async hasBulkPermissions(
    role: string,
    permissions: string[]
  ): Promise<boolean> {
    if (!role || !permissions.length) return false;
    let is_has: boolean | null = null;
    const data = await TinyRedisAdapter.redis.smIsMember(
      this.uid + role,
      permissions
    );

    for (const permission of data) {
      is_has = Number(permission) === 1;

      if (is_has == false) {
        break;
      }
    }

    return is_has ?? false;
  }

  async hasRole(role: string): Promise<boolean> {
    return Number(await TinyRedisAdapter.redis.exists(this.uid + role)) === 1;
  }

  async getHasPermissions(
    role: string,
    permissions: string[],
    output: "number" | "string" = "string"
  ): Promise<string[] | number[]> {
    if (!role || !permissions.length) return [];
    const arr_str: string[] = [];
    const data = await TinyRedisAdapter.redis.smIsMember(
      this.uid + role,
      permissions
    );
    // @ts-ignore
    if (output == "number") return data;
    if (output == "string") {
      for (let i = 0; i < data.length; i++) {
        if (Number(data[i]) === 1) {
          arr_str.push(permissions[i] as string);
        }
      }
    }

    if (arr_str.length > 0) return arr_str;
    return [];
  }

  async removePermissions(
    role: string,
    permissions: string[]
  ): Promise<string> {
    if (!role || !permissions.length) return MESSAGE.failed;
    const res = await TinyRedisAdapter.redis.sRem(this.uid + role, permissions);
    if (Number(res) >= 1) return MESSAGE.success;
    else return MESSAGE.nochange;
  }

  async deleteRole(role: string): Promise<string> {
    const res = await TinyRedisAdapter.redis.del(this.uid + role);
    if (res == 1) return MESSAGE.success;
    else return MESSAGE.nochange;
  }

  async getRoles(): Promise<string[]> {
    const roles = new Set<string>();
    let cursor = "0";

    do {
      const res = await TinyRedisAdapter.redis.scan(cursor, {
        MATCH: `${this.uid}*`,
        COUNT: 100,
      });
      cursor = String(res.cursor);
      for (const key of res.keys)
        roles.add((key as string).slice(this.uid.length));
    } while (cursor !== "0");

    return [...roles];
  }
}
