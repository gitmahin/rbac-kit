import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";

export function wildcardMatch(
  str: string,
  pattern: string,
  enableCaseInsensitivity: boolean
) {
  const escapeRegex = (s: string) => s.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  const regexPattern = pattern
    .split("*")
    .map(escapeRegex)
    .join(".*")
    .replace(/\?/g, ".");
  const regex = new RegExp(
    `^${regexPattern}$`,
    enableCaseInsensitivity ? "i" : ""
  );
  return regex.test(str);
}

export const db = drizzle(process.env.DATABASE_URL!);
