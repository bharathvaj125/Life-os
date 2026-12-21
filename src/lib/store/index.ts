import type { Repository } from "./repository";
import { withReadCache } from "./cached";
import { fileStore } from "./file-store";
import { supabaseStore } from "./supabase-store";

const g = globalThis as typeof globalThis & { __lifeosSupabase?: Repository };

/**
 * Uses Supabase PostgreSQL when its URL and a server-side key are configured, otherwise the local
 * JSON demo store. Services never import a concrete store. The Supabase store sits behind a short read cache
 * (one copy per server process, shared by every route).
 */
export function getRepository(): Repository {
  if (!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)) return fileStore;
  return (g.__lifeosSupabase ??= withReadCache(supabaseStore()));
}

export function storageMode(): "supabase" | "local-demo" {
  return process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "local-demo";
}
