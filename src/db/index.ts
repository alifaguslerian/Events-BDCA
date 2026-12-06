import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getServerEnv } from "@/lib/env";
import * as schema from "./schema";

// Instantiated once at module scope.
// Uses max: 1 in production (Vercel Serverless + Supabase Transaction Pooler)
// and max: 5 in local dev so parallel RSC prefetches do not queue serially.
const client = postgres(getServerEnv().DATABASE_URL, {
  max: process.env.NODE_ENV === "production" ? 1 : 5,
  prepare: false,
  ssl: "require",
});

export const db = drizzle(client, { schema });
