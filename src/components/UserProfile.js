import { PasswordChange } from "./PasswordChange";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useAuth } from "../state/AuthProvider";
import { useDeck } from "../state/DeckProvider";
import { useTheme } from "../state/ThemeProvider";
import { cloudProject, supabase } from "../lib/supabase";
import { uid } from "../lib/game";
import { guestProfileKey, loadAccountPhoto, saveAccountProfile, saveGuestProfile } from "../lib/userProfile";
import { UserAvatar } from "./UserAvatar";
import { PortraitEditor } from "./PortraitEditor";
import { CropEditor } from "./CropEditor";
import { Button, Editor, Field } from "./controls";

export function UserProfile() {
  const { account } = useAuth();
  return <Profile key={account?.id || "guest"} />;
}
function Profile() {
  const auth = useAuth(), deck = useDeck();
  const { colors, s } = useTheme();
  const owner = auth.account?.id;
  const avatar = auth.account?.avatar;
  const token = avatar?.token;
  const [profile, setProfile] = useState({ version: null, displayName: "Jogador", portrait: null, error: "" });
  const [reload, setReload] = useState(0);
  const version = `${token || "default"}:${reload}`;
  const loading = profile.version !== version;
  const loadError = loading ? "" : profile.error;
  const [draft, setDraft] = useState(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [crop, setCrop] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const working = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let current = true;
    const task = owner
      ? loadAccountPhoto({ client: supabase, storage: AsyncStorage, project: cloudProject, owner, avatar })
          .then((portrait) => ({ displayName: "Jogador", portrait }))
      : AsyncStorage.getItem(guestProfileKey).then((raw) => raw ? JSON.parse(raw) : { displayName: "Jogador", portrait: null });
    void task.then((value) => { if (current) setProfile({ ...value, version, error: "" }); })
      .catch(() => { if (current) setProfile({ version, displayName: "Jogador", portrait: null, error: "Não foi possível carregar a foto. Conecte-se à internet e tente novamente." }); });
    return () => { current = false; };
    // Only a new avatar version, owner or explicit retry should reload the image.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, token, version]);
  const name = auth.account?.displayName || profile.displayName || "Jogador";
  function open() {
    if (loading) return;
    setDraft({ name, portrait: profile.portrait, photoKey: null });
    setPhotoChanged(false); setError(""); setConfirmLogout(false);
  }
  function close() {
    if (busy || working.current) return;
    if (crop) setCrop(null); else if (changingPassword) { setChangingPassword(false); auth.setRecovery(false); } else setDraft(null);
  }
  async function action(task) {
    if (working.current || busy) return;
    working.current = true; setBusy(true); setError("");
    try { await task(); }
    catch (e) { if (alive.current) setError(e.message || "Não foi possível salvar. Verifique sua conexão e tente novamente."); }
    finally { working.current = false; if (alive.current) setBusy(false); }
  }
  async function save() {
    await action(async () => {
      if (owner) {
        await saveAccountProfile({ client: supabase, storage: AsyncStorage, project: cloudProject, owner, displayName: draft.name, photoChanged, photo: draft.portrait, token: uid() });
      } else {
        const saved = await saveGuestProfile(AsyncStorage, draft.name, draft.portrait);
        if (alive.current) { setProfile({ ...saved, version, error: "" }); auth.setGuestDisplayName?.(saved.displayName); }
      }
      if (alive.current) setDraft(null);
    });
  }
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={loading ? "Carregando perfil" : `Abrir perfil de ${name}`} disabled={loading} onPress={open} style={({ pressed }) => ({ opacity: pressed || loading ? 0.65 : 1, padding: 2 })}>
      <UserAvatar uri={loading ? null : profile.portrait?.uri} />
    </Pressable>
    {draft && <Editor closeDisabled={busy || auth.signingOut} onBack={changingPassword ? () => { setChangingPassword(false); auth.setRecovery(false); } : confirmLogout ? () => setConfirmLogout(false) : undefined} title={changingPassword ? "Alterar senha" : confirmLogout ? "Sair desta conta?" : "Meu perfil"} visible onClose={close} overlay={crop ? <CropEditor photo={crop} onBusy={setBusy} onConfirm={(photo) => { setDraft((value) => ({ ...value, portrait: photo })); setPhotoChanged(true); setCrop(null); }} /> : null}>
      {changingPassword ? <PasswordChange onBusy={setBusy} onBack={() => { setChangingPassword(false); auth.setRecovery(false); }} /> : confirmLogout ? <>
        <Text style={s.text}>Suas {deck.pending} alteração(ões) pendentes ficam guardadas nesta conta para enviar quando você entrar novamente. O app abrirá o modo local.</Text>
        <Button title={busy ? "Saindo…" : "Sair e abrir modo local"} danger disabled={busy || deck.syncing || auth.signingOut} onPress={() => action(async () => {
          if (deck.writable) await deck.flush();
          await auth.logout();
        })} />
        <Button title="Voltar ao perfil" quiet disabled={busy} onPress={() => setConfirmLogout(false)} />
      </> : <>
        <View style={{ gap: 6 }}>
          <Text style={s.muted}>{owner ? auth.account.email : "Modo local · sem conta"}</Text>
          <Text style={s.muted}>{owner ? "Nome e foto são salvos na sua conta. A foto fica disponível offline após carregar neste aparelho." : "Seu perfil fica salvo neste aparelho."}</Text>
        </View>
        {!!loadError && <>
          <Text style={{ color: colors.red }} accessibilityRole="alert">{loadError}</Text>
          <Button title="Carregar foto novamente" quiet disabled={busy} onPress={() => { setDraft(null); setReload((value) => value + 1); }} />
        </>}
        <PortraitEditor draft={draft} label="FOTO DO PERFIL" preview={<UserAvatar uri={draft.portrait?.uri} size={104} />} hint="Arraste com os dedos e use o gesto de pinça para ajustar o recorte. Salve para aplicar." disabled={busy} onBusy={setBusy} onCropRequest={setCrop} onChange={(photo) => { setDraft((value) => ({ ...value, portrait: photo })); setPhotoChanged(true); }} />
        <Field label="Nome de exibição" value={draft.name} maxLength={60} editable={!busy} autoCapitalize="words" onChangeText={(value) => setDraft((current) => ({ ...current, name: value }))} />
        <Button title={busy ? "Salvando…" : "Salvar perfil"} icon="checkmark" disabled={busy || loading || auth.signingOut} onPress={save} />
        {owner && <Button title="Alterar senha" icon="lock-closed-outline" quiet disabled={busy || auth.signingOut} onPress={() => { setError(""); setChangingPassword(true); }} />}
        {owner ? <Button title="Sair da conta" icon="log-out-outline" danger quiet disabled={busy || auth.signingOut} onPress={() => { setError(""); setConfirmLogout(true); }} /> : <Button title="Entrar ou criar conta" icon="log-in-outline" quiet disabled={busy} onPress={() => { setDraft(null); router.push("/options/account"); }} />}
      </>}
      {!!error && <Text style={{ color: colors.red }} accessibilityRole="alert">{error}</Text>}
    </Editor>}
  </>;
}




