// A single route decision for the mounted root navigator. Background tabs never redirect.
export function welcomeDestination({ ready, welcomeReady, needsWelcome, account, welcomeCompleted, recovery }, pathname) {
  if (!ready || !welcomeReady) return null;
  const path = pathname.replace(/\/+$/, "") || "/";
  // Confirmation/recovery links must finish before any welcome navigation.
  if (path === "/auth/callback") return null;
  if (needsWelcome) return path === "/auth/login" ? null : "/auth/login";
  if (path === "/auth/login" && (account || welcomeCompleted)) return recovery ? "/options/account" : "/";
  return null;
}
