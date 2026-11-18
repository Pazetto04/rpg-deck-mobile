export async function requestAccountDeletion(client, owner, password, confirmation) {
  if (confirmation !== "EXCLUIR") throw Error("Digite EXCLUIR para confirmar.");
  if (!password || password.length > 200) throw Error("Informe sua senha atual.");
  if (!client || !owner) throw Error("Entre na sua conta para excluí-la.");
  const session = await client.auth.getSession();
  if (session.error) throw session.error;
  if (session.data.session?.user?.id !== owner) throw Error("Entre novamente nesta conta antes de excluí-la.");
  const result = await client.functions.invoke("delete-account", {
    headers: { Authorization: `Bearer ${session.data.session.access_token}` },
    body: { password, confirmation },
  });
  if (result.error) {
    const status = result.error.context?.status;
    if (status === 404) throw Error("A função de exclusão ainda não está disponível. Publique delete-account no Supabase.");
    let message;
    try { message = (await result.error.context?.json())?.error; } catch { /* Network failures have no JSON response. */ }
    throw Error(message || "Não foi possível confirmar a exclusão. Verifique sua conexão e tente novamente. Se a conta não permitir mais entrar, a exclusão pode já ter sido concluída.");
  }
  if (result.data?.deleted !== true || result.data?.userId !== owner) throw Error("O servidor não confirmou a exclusão desta conta.");
}
export async function clearAccountCache(storage, project, owner, deckKey) {
  const profilePrefix = `@rpg-deck/user-profile/${project}/${owner}/`;
  const keys = await storage.getAllKeys();
  const remove = keys.filter((key) => key === deckKey || key === `@rpg-deck/sync/v1/import-backup/${encodeURIComponent(deckKey)}` || key.startsWith(profilePrefix));
  if (remove.length) await storage.multiRemove(remove);
}
