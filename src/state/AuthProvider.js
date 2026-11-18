import { accountIdentity, needsWelcome as shouldWelcome } from "../lib/signupFlow";
import { guestProfileKey, loadAccountPhoto } from "../lib/userProfile";
import { parseAuthCallback } from "../lib/authFlow";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";
import * as Linking from "expo-linking";
import { cloudConfigured, cloudProject, supabase } from "../lib/supabase";

const Context = createContext(null);
const welcomeKey = "@rpg-deck/welcome/v1";
const rememberedKey = `@rpg-deck/account/${cloudProject}`;
export const authRedirect = () => Platform.OS === "web" ? `${window.location.origin}/auth/callback` : "rpgdeck://auth/callback";
export function AuthProvider({ children }) {
  const [guestDisplayName, setGuestDisplayName] = useState("Jogador");
  const [account, setAccount] = useState(null);
  const [welcomeReady, setWelcomeReady] = useState(false);
  const [welcomeCompleted, setWelcomeCompleted] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!supabase);
  const [recovery, setRecovery] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [callbackError, setCallbackError] = useState("");
  const restoreRemembered = useRef(true);
  const epoch = useRef(0), explicitLogout = useRef(false), callbacks = useRef(new Map());
  useEffect(() => {
    let alive = true;
    if (!supabase) return;
    const startEpoch = epoch.current;
    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      if (!alive || event === "INITIAL_SESSION") return;
      epoch.current++;
      if (explicitLogout.current && next) return;
      setSession(next);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (next?.user) {
        restoreRemembered.current = false;
        const identity = accountIdentity(next.user);
        setAccount(identity);
        void AsyncStorage.setItem(rememberedKey, JSON.stringify(identity)).catch(() => setCallbackError("Não foi possível guardar a conta neste aparelho."));
      } else if (explicitLogout.current) setAccount(null);
      // An expired session keeps its local cache accessible, but cannot upload.
    });
    // Open the remembered local cache immediately; never wait for network/session refresh.
    void AsyncStorage.getItem(rememberedKey).then((raw) => {
      if (!alive || !restoreRemembered.current) return;
      const remembered = raw ? JSON.parse(raw) : null;
      if (remembered && /^[0-9a-f-]{36}$/i.test(remembered.id) && typeof remembered.email === "string") setAccount(remembered);
    }).catch(() => { if (alive) setCallbackError("Não foi possível abrir a conta salva."); })
      .finally(() => { if (alive) setReady(true); });
    void supabase.auth.getSession().then((result) => {
      if (!alive || epoch.current !== startEpoch) return;
      const identity = result.data.session?.user;
      setSession(result.data.session);
      if (identity) {
        restoreRemembered.current = false;
        epoch.current++;
        const remembered = accountIdentity(identity);
        setAccount(remembered);
        void AsyncStorage.setItem(rememberedKey, JSON.stringify(remembered)).catch(() => {});
      }
    }).catch(() => {});
    if (AppState.currentState === "active") supabase.auth.startAutoRefresh();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") supabase.auth.startAutoRefresh(); else supabase.auth.stopAutoRefresh();
    });
    return () => { alive = false; listener.subscription.unsubscribe(); appState.remove(); supabase.auth.stopAutoRefresh(); };
  }, []);
  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(guestProfileKey).then((raw) => {
      const name = raw ? JSON.parse(raw)?.displayName : null;
      if (alive && typeof name === "string" && name.trim()) setGuestDisplayName(name.trim().slice(0, 60));
    }).catch(() => {});
    void AsyncStorage.getItem(welcomeKey).then((value) => { if (alive) setWelcomeCompleted(value === "done"); })
      .catch(() => {}).finally(() => { if (alive) setWelcomeReady(true); });
    return () => { alive = false; };
  }, []);
  async function finishWelcome() {
    await AsyncStorage.setItem(welcomeKey, "done");
    setWelcomeCompleted(true);
  }
  const completeAuth = useCallback(async (url) => {
    if (!url || !supabase) return;
    const parsed = parseAuthCallback(url, Platform.OS === "web" ? window.location.origin : null);
    if (!parsed) return;
    const { code, access, refresh } = parsed;
    if (parsed.error) { setCallbackError("O link de acesso expirou ou foi recusado. Solicite um novo link."); return; }
    if (!code && !(access && refresh)) return;
    const tokenKey = code || access;
    if (callbacks.current.has(tokenKey)) return callbacks.current.get(tokenKey);
    const task = (async () => {
      setCallbackError("");
      const result = code ? await supabase.auth.exchangeCodeForSession(code) : await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
      if (result.error) { setCallbackError("Não foi possível abrir este link. Solicite outro e abra no aparelho em que iniciou o pedido."); return; }
      if (parsed.recovery) setRecovery(true);
    })().catch(() => setCallbackError("Sem conexão para validar o link. Tente novamente."));
    callbacks.current.set(tokenKey, task);
    return task;
  }, []);
  useEffect(() => {
    const listener = Linking.addEventListener("url", ({ url }) => { void completeAuth(url); });
    return () => listener.remove();
  }, [completeAuth]);
  async function logout() {
    restoreRemembered.current = false;
    explicitLogout.current = true;
    setSigningOut(true);
    try {
      await finishWelcome();
      await AsyncStorage.removeItem(rememberedKey);
      setAccount(null); setSession(null); setRecovery(false);
      await supabase?.auth.signOut({ scope: "local" });
    } finally { explicitLogout.current = false; setSigningOut(false); }
  }
  async function refreshAccount(owner) {
    if (!supabase || !owner || explicitLogout.current) throw Error("Entre novamente na sua conta para atualizar.");
    const current = await supabase.auth.getSession();
    if (current.error) throw current.error;
    if (current.data.session?.user.id !== owner) throw Error("Sua sessão expirou. Entre novamente nesta conta para atualizar.");
    const result = await supabase.auth.refreshSession();
    if (result.error) throw result.error;
    if (result.data.user?.id !== owner || result.data.session?.user.id !== owner) throw Error("Sua sessão mudou. Entre novamente na conta para atualizar.");
    // refreshSession also persists fresh profile metadata in the SDK cache, so focus events cannot restore old details.
    const started = epoch.current;
    const identity = accountIdentity(result.data.user);
    if (identity.avatar) await loadAccountPhoto({ client: supabase, storage: AsyncStorage, project: cloudProject, owner, avatar: identity.avatar });
    const latest = await supabase.auth.getSession();
    if (latest.error) throw latest.error;
    if (explicitLogout.current || epoch.current !== started || latest.data.session?.user.id !== owner) throw Error("Sua sessão mudou durante a atualização. Tente novamente.");
    epoch.current++; restoreRemembered.current = false;
    setAccount(identity); setSession({ ...latest.data.session, user: result.data.user });
    await AsyncStorage.setItem(rememberedKey, JSON.stringify(identity));
  }
  async function forgetDeletedAccount() {
    restoreRemembered.current = false; explicitLogout.current = true;
    epoch.current++; setSigningOut(true);
    setAccount(null); setSession(null); setRecovery(false);
    try {
      const results = await Promise.allSettled([
        AsyncStorage.removeItem(rememberedKey),
        supabase?.auth.signOut({ scope: "local" }),
      ]);
      if (results.some((result) => result.status === "rejected" || (result.status === "fulfilled" && result.value && result.value.error))) throw Error("Falha ao limpar a sessão local.");
    } finally { explicitLogout.current = false; setSigningOut(false); }
  }
  return <Context.Provider value={{ refreshAccount, guestDisplayName, setGuestDisplayName, forgetDeletedAccount, account, session, ready, welcomeReady, welcomeCompleted, finishWelcome, needsWelcome: shouldWelcome({ ready, welcomeReady, welcomeCompleted, account }), feedback, setFeedback, recovery, setRecovery, signingOut, configured: cloudConfigured, callbackError, completeAuth, logout }}>{children}</Context.Provider>;
}
export const useAuth = () => useContext(Context);














