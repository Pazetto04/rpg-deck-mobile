import { authErrorMessage, loginAccount, validateLoginFields } from "../lib/authFeedback";
import { PASSWORD_HINT, passwordIssue, confirmationIssue, validatePassword } from "../lib/passwordRules";
import { PasswordField } from "./PasswordField";
import { registerAccount, validateSignup } from "../lib/signupFlow";
import React, { useState } from "react";
import { Text } from "react-native";
import { router } from "expo-router";
import { Page, Button, Card, Field, Editor } from "./ui";
import { useAuth, authRedirect } from "../state/AuthProvider";
import { useDeck } from "../state/DeckProvider";
import { useTheme } from "../state/ThemeProvider";
import { supabase } from "../lib/supabase";

export default function AccountScreen({ welcome = false }) {
  const auth = useAuth(), deck = useDeck();
  const { colors, s } = useTheme();
  const [mode, setMode] = useState("login"), [email, setEmail] = useState(auth.account?.email || "");
  const [password, setPassword] = useState(""), [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [errorField, setErrorField] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [touchedPassword, setTouchedPassword] = useState(false), [touchedConfirm, setTouchedConfirm] = useState(false);
  const passwordProblem = errorField === "password" ? error : mode === "signup" && (submitted || touchedPassword) ? passwordIssue(password) : submitted && !password ? "Informe sua senha para entrar." : "";
  const confirmProblem = errorField === "confirm" ? error : (submitted || touchedConfirm) ? confirmationIssue(password, confirm) : "";
  const [displayName, setDisplayName] = useState("");
  const signedIn = !!auth.session && auth.session.user.id === auth.account?.id;
  async function action(work) {
    if (busy || auth.signingOut) return;
    setBusy(true); setError(""); setErrorField(""); setMessage("");
    try { await work(); } catch (e) { setError(authErrorMessage(e, mode)); setErrorField(e.field || (e.code === "weak_password" ? "password" : "")); }
    finally { setBusy(false); }
  }
  const requireEmail = () => { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw Error("Informe um e-mail válido."); };
  async function submit() {
    setSubmitted(true);
    if (mode === "signup") validateSignup({ displayName, email, password, confirm });
    else validateLoginFields({ email, password });
    if (deck.writable) await deck.flush();
    if (mode === "signup") {
      const feedback = await registerAccount(supabase.auth, { displayName, email, password, confirm }, authRedirect());
      setPassword(""); setConfirm(""); setMode("login"); setSubmitted(false); setTouchedPassword(false); setTouchedConfirm(false);
      auth.setFeedback(feedback);
    } else {
      await loginAccount(supabase.auth, { email, password });
      setPassword(""); setConfirm(""); setSubmitted(false);
      await auth.finishWelcome();
      if (welcome) router.replace("/");
    }
  }
  return <Page title={welcome ? "Bem-vindo ao RPG Deck" : "Sua conta"} subtitle={welcome ? "Sua próxima aventura começa aqui." : "Jogue offline. Sincronize quando estiver conectado."} showCharacterSelector={false} allowUnavailable allowWelcome showSaveStatus={!welcome}>
    {!welcome && <Button title="Voltar às opções" quiet onPress={() => router.navigate("/options")} />}
    {!auth.configured && <Card><Text style={s.heading}>Configure o Supabase</Text><Text style={s.muted}>Preencha a URL e a chave pública em .env.local e reinicie o Expo. Suas fichas locais continuam disponíveis.</Text></Card>}
    {!!auth.callbackError && <Text accessibilityRole="alert" style={{ color: colors.red }}>{auth.callbackError}</Text>}
    {auth.account && <Card>
      <Text style={s.heading}>{auth.account.displayName || auth.account.email}</Text>
      {!!auth.account.displayName && <Text style={s.muted}>{auth.account.email}</Text>}
      <Text style={s.muted}>{signedIn ? "Conta conectada" : "Cache offline da conta · entre novamente para enviar alterações"}</Text>
      <Text style={s.text}>{deck.pending ? `${deck.pending} alteração(ões) aguardando envio` : "Nenhuma alteração local aguardando envio"}</Text>
      <Text style={s.muted}>{deck.syncing ? "Sincronizando…" : deck.lastSync ? `Última sincronização: ${new Date(deck.lastSync).toLocaleString("pt-BR")}` : "Ainda não sincronizado nesta sessão"}</Text>
      {!!deck.syncError && <Text accessibilityRole="alert" style={{ color: colors.red }}>{deck.syncError}</Text>}
      <Button title={deck.syncing ? "Sincronizando…" : "Sincronizar agora"} icon="sync-outline" disabled={!signedIn || busy || deck.syncing || auth.recovery} onPress={() => action(() => deck.syncNow())} />
      <Button title="Importar fichas do modo local" icon="download-outline" quiet disabled={!deck.writable || busy || deck.syncing} onPress={() => setDialog("import")} />
      <Button title="Sair desta conta" quiet disabled={busy || auth.signingOut} onPress={() => setDialog("logout")} />
    </Card>}
    {auth.recovery && signedIn ? <Card>
      <Text style={s.heading}>Definir nova senha</Text>
      <PasswordField label="Nova senha" value={password} onChangeText={(value) => { setPassword(value); setError(""); setErrorField(""); }} autoComplete="new-password" />
      <PasswordField label="Confirmar nova senha" value={confirm} onChangeText={(value) => { setConfirm(value); setError(""); setErrorField(""); }} autoComplete="new-password" />
      <Button title="Salvar nova senha" disabled={busy || auth.signingOut} onPress={() => action(async () => {
        validatePassword(password, confirm);
        const result = await supabase.auth.updateUser({ password }); if (result.error) throw result.error;
        setPassword(""); setConfirm(""); auth.setRecovery(false); setMessage("Senha atualizada.");
      })} />
    </Card> : !signedIn && auth.configured ? <Card>
      <Text style={s.heading}>{mode === "login" ? "Entrar" : "Criar conta"}</Text>
      {mode === "signup" && <Field label="Nome de exibição" placeholder="Como você quer ser chamado?" value={displayName} onChangeText={setDisplayName} maxLength={60} autoComplete="nickname" />}
      <Field label="E-mail" value={email} onChangeText={(value) => { setEmail(value); setError(""); setErrorField(""); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} />
      <PasswordField key={`${mode}-password`} label="Senha" value={password} onChangeText={(value) => { setPassword(value); setError(""); setErrorField(""); }} autoComplete={mode === "signup" ? "new-password" : "current-password"} onBlur={() => setTouchedPassword(true)} editable={!busy} />
      {mode === "signup" && <Text style={s.muted}>{PASSWORD_HINT}</Text>}
      {!!passwordProblem && <Text accessibilityRole="alert" style={{ color: colors.red }}>{passwordProblem}</Text>}
      {mode === "signup" && <PasswordField label="Confirmar senha" value={confirm} onChangeText={(value) => { setConfirm(value); setError(""); setErrorField(""); }} autoComplete="new-password" onBlur={() => setTouchedConfirm(true)} editable={!busy} />}
      {mode === "signup" && !!confirmProblem && <Text accessibilityRole="alert" style={{ color: colors.red }}>{confirmProblem}</Text>}
      {!!error && !errorField && <Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text>}
      <Button title={busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"} disabled={busy || auth.signingOut} onPress={() => action(submit)} />
      <Button title={mode === "login" ? "Não tenho conta" : "Já tenho conta"} quiet disabled={busy || auth.signingOut} onPress={() => { setMode(mode === "login" ? "signup" : "login"); setSubmitted(false); setTouchedPassword(false); setTouchedConfirm(false); setErrorField(""); setPassword(""); setConfirm(""); setError(""); setMessage(""); }} />
      {mode === "login" && <>
      <Button title="Esqueci minha senha" quiet disabled={busy || auth.signingOut} onPress={() => action(async () => {
        requireEmail(); const result = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirect() });
        if (result.error) throw result.error; setMessage("Se este e-mail estiver cadastrado, você receberá um link para criar outra senha.");
      })} />
      <Button title="Reenviar confirmação de e-mail" quiet disabled={busy || auth.signingOut} onPress={() => action(async () => {
        requireEmail(); const result = await supabase.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: authRedirect() } });
        if (result.error) throw result.error; auth.setFeedback({ title: "Confira seu e-mail", message: "Solicitação enviada. Verifique sua caixa de entrada e a pasta de spam para confirmar sua conta." });
      })} />
      </>}
      <Text style={s.muted}>O modo local fica separado das contas. Entrar não envia automaticamente os personagens locais.</Text>
    </Card> : null}
    {welcome && !signedIn && <Button title="Continuar sem conta" icon="phone-portrait-outline" quiet disabled={busy || auth.signingOut} onPress={() => action(async () => { await auth.finishWelcome(); router.replace("/"); })} />}
    {!!error && (signedIn || !auth.configured) && <Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text>}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.text}>{message}</Text>}
    {!!deck.conflicts.length && <Card>
      <Text style={s.heading}>Alterações preservadas</Text>
      <Text style={s.muted}>Confira as cópias locais no seletor de personagens ou na lista de sistemas.</Text>
      {deck.conflicts.map((conflict) => <Text key={conflict.id} style={s.muted}>{conflict.message}</Text>)}
      <Button title="Entendi" quiet onPress={deck.dismissConflicts} />
    </Card>}
    <Editor title={dialog === "import" ? "Importar fichas locais?" : "Sair desta conta?"} visible={!!dialog} onClose={() => { if (!busy) setDialog(null); }}>
      <Text style={s.text}>{dialog === "import" ? `Copiar personagens e sistemas do modo local para ${auth.account?.email}? Eles serão enviados para esta conta na próxima sincronização. Os originais ficam no modo local; itens já importados não são duplicados.` : `As ${deck.pending} alteração(ões) pendentes ficam guardadas nesta conta e voltam quando você entrar novamente. O app abrirá o modo local.`}</Text>
      <Button title={busy ? "Aguarde…" : dialog === "import" ? "Importar para esta conta" : "Sair e abrir modo local"} disabled={busy || deck.syncing} onPress={() => action(async () => {
        if (deck.writable) await deck.flush();
        if (dialog === "import") { const count = await deck.importGuest(); setMessage(count ? `${count} item(ns) importado(s).` : "Os itens locais já foram importados."); }
        else await auth.logout();
        setDialog(null);
      })} />
      <Button title="Cancelar" quiet disabled={busy || auth.signingOut} onPress={() => setDialog(null)} />
    </Editor>
  </Page>;
}




