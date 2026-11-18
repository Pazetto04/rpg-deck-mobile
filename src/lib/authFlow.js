// Only accept auth results delivered to this app's callback, never arbitrary external URLs.
export function parseAuthCallback(url, webOrigin = null) {
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  const native = parsed.protocol === "rpgdeck:" && parsed.hostname === "auth" && parsed.pathname === "/callback";
  const web = webOrigin && parsed.origin === webOrigin && parsed.pathname === "/auth/callback";
  if (!native && !web) return null;
  const params = new URLSearchParams(parsed.search);
  for (const [key, value] of new URLSearchParams(parsed.hash.slice(1))) if (!params.has(key)) params.set(key, value);
  return { code: params.get("code"), access: params.get("access_token"), refresh: params.get("refresh_token"), error: !!params.get("error"), recovery: params.get("type") === "recovery" };
}

export function cloudConfiguration(url, key) {
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol) || !parsed.hostname || !key.startsWith("sb_publishable_") || key.includes("REPLACE")) return null;
    return { project: parsed.host };
  } catch { return null; }
}
