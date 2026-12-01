import { afterAll, beforeAll, beforeEach } from "vitest";
import { PREFIX, redis } from "./utils";
import { TinyRedisAdapter } from "@/adapters";
import { createRbacStorage } from "@/createRbacStorage";

const clearTestKeys = async () => {
  const keys: string[] = [];
  for await (const batch of redis.scanIterator({
    MATCH: `${PREFIX}:*`,
    COUNT: 100,
  })) {
    Array.isArray(batch) ? keys.push(...batch) : keys.push(batch);
  }
  if (keys.length) await redis.del(keys);
};

beforeAll(async () => {
  await redis.connect();
});

afterAll(async () => {
  await clearTestKeys();
  await redis.quit();
});

export function createRedisStorageForTest() {
  let storage: TinyRedisAdapter;

  beforeEach(async () => {
    await clearTestKeys();
    storage = createRbacStorage(
      TinyRedisAdapter,
      redis as any,
      PREFIX
    ) as TinyRedisAdapter;
  });

  return {
    get storage() {
      return storage;
    },
  };
}
