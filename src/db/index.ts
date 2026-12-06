import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getServerEnv } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  __bdcaPostgresClient?: postgres.Sql;
};

function createPostgresClient(): postgres.Sql {
  return postgres(getServerEnv().DATABASE_URL, {
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    prepare: false,
    ssl: "require",
  });
}

// Reuse a single client across Next.js HMR reloads in development so pools never leak.
const client =
  globalForDb.__bdcaPostgresClient ?? createPostgresClient();

if (process.env.NODE_ENV !== "production") {
  globalForDb.__bdcaPostgresClient = client;
}

export const db = drizzle(client, { schema });
