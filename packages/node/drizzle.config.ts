import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/dryrun/database/relations.ts",
  out: "./src/dryrun/database/migrations",
  verbose: true,
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
  migrations: {
    schema: "public",
  },
  introspect: {
    casing: "preserve",
  },
});
