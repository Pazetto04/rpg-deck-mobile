import { cloudConfiguration } from "./authFlow";
import { Platform } from "react-native";
import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, processLock } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL || "";
// Accept the variable already used in this project's .env.local too.
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_KEY || "";
const configuration = cloudConfiguration(url, key);
export const cloudConfigured = !!configuration;
export const cloudProject = configuration?.project || "unconfigured";
const originalFetch = globalThis.fetch;
export async function timedFetch(input, options = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort);
  if (options.signal?.aborted) controller.abort();
  const requestURL = typeof input === "string" ? input : input?.url || String(input);
  const timer = setTimeout(abort, requestURL.includes("/functions/v1/delete-account") ? 120000 : 20000);
  try { return await originalFetch(input, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); options.signal?.removeEventListener("abort", abort); }
}
export const supabase = cloudConfigured ? createClient(url, key, {
  auth: { storage: AsyncStorage, storageKey: `rpg-deck-auth-${cloudProject}`, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce", lock: Platform.OS === "web" ? undefined : processLock },
  global: { fetch: timedFetch },
}) : null;



