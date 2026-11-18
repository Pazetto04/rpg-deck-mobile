import { refreshDeck } from "../lib/refreshDeck";
import { requestAccountDeletion, clearAccountCache } from "../lib/deleteAccount";
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CloudStore, accountKey, guestKey } from "../lib/cloudStore";
import { builtinPresets, emptyCharacters, clearCustomPresets, updateCharacter } from "../lib/characters";
import { createTransport } from "../lib/cloudTransport";
import { cloudProject, supabase } from "../lib/supabase";
import { useAuth } from "./AuthProvider";

const Context = createContext(null);
export function DeckProvider({ children }) {
  const auth = useAuth();
  const key = auth.account ? accountKey(cloudProject, auth.account.id) : guestKey;
  return <ScopedDeck cacheKey={key} auth={auth}>{children}</ScopedDeck>;
}
function ScopedDeck({ cacheKey, auth, children }) {
  const owner = auth.account?.id || null;
  const store = useMemo(() => new CloudStore(AsyncStorage, cacheKey, owner), [cacheKey, owner]);
  const [, refresh] = useState(0);
  const [erasing, setErasing] = useState(false), [clearingSystems, setClearing] = useState(false);
  const [eraseError, setEraseError] = useState(""), [systemsError, setSystemsError] = useState("");
  const [eraseMessage, setEraseMessage] = useState(""), [systemsMessage, setSystemsMessage] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const maintenance = useRef(false);
  const canSync = !!auth.session && auth.session.user.id === store.owner && !auth.recovery;
  const manualRefresh = useRef(null);
  const syncRef = useRef(() => Promise.resolve());
  useEffect(() => {
    syncRef.current = async () => {
      if (canSync && !maintenance.current) await store.sync(createTransport(store.owner));
    };
  }, [canSync, store]);
  useEffect(() => {
    const unsubscribe = store.subscribe(() => refresh((version) => version + 1));
    if (auth.ready) void store.load();
    return unsubscribe;
  }, [store, auth.ready]);
  useEffect(() => {
    if (!canSync || !store.ready || !store.writable) return;
    const timer = setTimeout(() => { void syncRef.current(); }, 1500);
    return () => clearTimeout(timer);
  }, [canSync, store, store.ready, store.state.deck]);
  useEffect(() => {
    const interval = setInterval(() => { if (AppState.currentState === "active") void syncRef.current(); }, 30000);
    const listener = AppState.addEventListener("change", (state) => { if (state === "active") void syncRef.current(); });
    return () => { clearInterval(interval); listener.remove(); };
  }, []);
  async function remove(kind) {
    if (maintenance.current || store.syncing) return false;
    maintenance.current = true;
    const isCharacters = kind === "characters";
    const setBusy = isCharacters ? setErasing : setClearing;
    const setError = isCharacters ? setEraseError : setSystemsError;
    const setMessage = isCharacters ? setEraseMessage : setSystemsMessage;
    setBusy(true); setError(""); setMessage("");

    try {
      await store.commitDeck(isCharacters ? emptyCharacters : clearCustomPresets);
      if (!store.owner && isCharacters) {
        try { await AsyncStorage.multiRemove(["@rpg-deck/v1", "@rpg-deck/v1-backup"]); }
        catch { setError("Personagens removidos; não foi possível limpar a cópia antiga. Tente novamente."); return true; }
      }
      setMessage(store.owner ? "Exclusão salva neste aparelho. A sincronização enviará a exclusão para esta conta." : "Dados removidos do modo local. As contas foram preservadas.");
      return true;
    } catch {
      // Never discard the in-memory originals if local persistence fails.

      setError("Não foi possível concluir a exclusão. Os dados foram mantidos; tente novamente.");
      return false;
    } finally { maintenance.current = false; setBusy(false); }
  }
  const deck = store.state.deck;
  return <Context.Provider value={{
    deck, data: deck.characters.find((c) => c.id === deck.activeCharacterId),
    update: (updater) => { if (!maintenance.current) store.edit((d) => updateCharacter(d, d.activeCharacterId, updater)); },
    updateDeck: (updater) => { if (!maintenance.current) { setEraseMessage(""); setSystemsMessage(""); store.edit(updater); } },
    presets: [...builtinPresets(), ...deck.presets], ready: auth.ready && store.ready,
    writable: store.writable, saved: store.saved, error: store.error,
    retry: () => { void store.flush().catch(() => {}); }, flush: () => store.flush(),
    erasing, clearingSystems, eraseError, systemsError, eraseMessage, systemsMessage,
    eraseAllCharacters: () => remove("characters"), clearAllCustomPresets: () => remove("presets"),
    account: auth.account, syncing: store.syncing, syncError: store.syncError,
    pending: store.pending, lastSync: store.lastSync, conflicts: store.state.conflicts,
    syncNow: () => syncRef.current(),
    refreshNow: () => {
      if (manualRefresh.current?.store === store) return manualRefresh.current.task;
      if (maintenance.current) return Promise.reject(Error("Aguarde a operação atual terminar antes de atualizar."));
      if (auth.recovery) return Promise.reject(Error("Conclua a alteração de senha antes de atualizar."));
      const entry = { store, task: null };
      entry.task = refreshDeck({ store, refreshProfile: () => auth.refreshAccount(owner), transport: owner ? createTransport(owner) : null })
        .finally(() => { if (manualRefresh.current === entry) manualRefresh.current = null; });
      manualRefresh.current = entry;
      return entry.task;
    },
    importGuest: async () => {
      if (maintenance.current || store.syncing) throw Error("Aguarde a sincronização terminar.");
      maintenance.current = true;
      try { return await store.importGuest(); } finally { maintenance.current = false; }
    },
    deletingAccount,
    deleteAccount: async (password, confirmation) => {
      if (maintenance.current || store.syncing) throw Error("Aguarde a sincronização terminar.");
      if (!owner) throw Error("Entre na conta que deseja excluir.");
      maintenance.current = true; setDeletingAccount(true);
      const writable = store.writable;
      let deleted = false;
      try {
        if (writable) await store.flush();
        store.writable = false; store.emit();
        await requestAccountDeletion(supabase, owner, password, confirmation);
        deleted = true;
        let warning = "";
        try { await store.queue.catch(() => {}); await clearAccountCache(AsyncStorage, cloudProject, owner, cacheKey); }
        catch { warning = " Não foi possível limpar todo o cache deste aparelho."; }
        try { await auth.forgetDeletedAccount(); }
        catch { warning += " Confira a limpeza da sessão neste aparelho antes de compartilhá-lo."; }
        auth.setFeedback({ title: "Conta excluída", message: `Sua conta e os dados dela na nuvem foram excluídos.${warning}` });
      } finally {
        if (!deleted) { store.writable = writable; store.emit(); }
        maintenance.current = false; setDeletingAccount(false);
      }
    },
    dismissConflicts: () => store.change((state) => ({ ...state, conflicts: [] })),
  }}>
    {children}
  </Context.Provider>;
}
export const useDeck = () => useContext(Context);






