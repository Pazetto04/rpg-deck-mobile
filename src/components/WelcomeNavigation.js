import { useEffect, useRef } from "react";
import { router, usePathname, useRootNavigationState } from "expo-router";
import { useAuth } from "../state/AuthProvider";
import { welcomeDestination } from "../lib/welcomeNavigation";

export function WelcomeNavigation() {
  const auth = useAuth();
  const path = usePathname();
  const navigationKey = useRootNavigationState()?.key;
  const destination = welcomeDestination(auth, path);
  const requested = useRef(null);
  useEffect(() => {
    if (!destination) { requested.current = null; return; }
    if (!navigationKey) return;
    const request = `${navigationKey}:${path}->${destination}`;
    if (requested.current === request) return;
    requested.current = request;
    router.replace(destination);
  }, [navigationKey, path, destination]);
  return null;
}
