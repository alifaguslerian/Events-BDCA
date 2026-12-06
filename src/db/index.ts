import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getServerEnv } from "@/lib/env";
import * as schema from "./schema";

// Instantiated once at module scope for Vercel Serverless + Supabase Transaction Pooler.
const client = postgres(getServerEnv().DATABASE_URL, {
  max: 1,
  prepare: false,
  ssl: "require",
});

export const db = drizzle(client, { schema });
