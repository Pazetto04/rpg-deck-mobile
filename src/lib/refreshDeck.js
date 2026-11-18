export async function refreshDeck({ store, refreshProfile, transport }) {
  if (!store.ready) throw Error("Aguarde o deck abrir antes de atualizar.");
  if (!store.writable) throw Error(store.error || "Não foi possível abrir os dados locais. Tente novamente.");
  await store.flush();
  if (!store.owner) return { kind: "local", message: "Modo local: entre em uma conta para sincronizar com outros aparelhos." };
  const [profile, deck] = await Promise.allSettled([refreshProfile(), store.sync(transport)]);
  const deckFailed = deck.status === "rejected" || !!store.syncError;
  if (profile.status === "rejected" || deckFailed) {
    const cause = profile.status === "rejected" ? profile.reason : deck.status === "rejected" ? deck.reason : Error(store.syncError);
    if (cause?.status === 401 || /sessão|session|jwt|entre novamente/i.test(cause?.message || "")) throw Error("Sua sessão expirou ou mudou. Entre novamente nesta conta para atualizar.");
    if (profile.status === "rejected" && !deckFailed) throw Error("As fichas foram sincronizadas, mas não foi possível atualizar o perfil. Tente novamente.");
    throw Error("Não foi possível concluir a atualização. Verifique sua conexão e tente novamente. Suas alterações locais foram mantidas.");
  }
  return { kind: "success", message: "Dados e perfil atualizados." };
}

