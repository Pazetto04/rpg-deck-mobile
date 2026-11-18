import React, { useRef, useState } from "react";
import { Text } from "react-native";
import { useAuth } from "../state/AuthProvider";
import { useDeck } from "../state/DeckProvider";
import { useTheme } from "../state/ThemeProvider";
import { SettingsAction } from "./SettingsAction";
import { Button, Editor, Field } from "./controls";
import { PasswordField } from "./PasswordField";

export function DeleteAccount() {
  const auth = useAuth();
  return <Deletion key={auth.account?.id || "guest"} />;
}
function Deletion() {
  const auth = useAuth(), deck = useDeck();
  const { colors, s } = useTheme();
  const [open, setOpen] = useState(false), [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState(""), [error, setError] = useState("");
  const working = useRef(false);
  const busy = deck.deletingAccount || auth.signingOut;
  const close = () => { if (!busy && !working.current) { setOpen(false); setPassword(""); setConfirmation(""); setError(""); } };
  return <>
    <SettingsAction title="Excluir conta" icon="person-remove-outline" danger disabled={!auth.account || busy || deck.syncing} description={auth.account ? "Exclui permanentemente sua conta e os dados dela na nuvem." : "Entre em uma conta para solicitar a exclusão."} onPress={() => setOpen(true)} />
    <Editor title="Excluir sua conta?" visible={open} onClose={close}>
      <Text style={s.text}>A conta {auth.account?.email}, seus personagens, notas, sistemas personalizados e fotos na nuvem serão excluídos permanentemente. Campanhas que você criou e os documentos delas também serão apagados; você sairá das outras mesas. Não será possível desfazer.</Text>
      <Text style={s.muted}>O modo local e outras contas serão preservados. Cópias offline em outros aparelhos não podem ser apagadas remotamente. É necessário estar conectado à internet.</Text>
      {!!deck.pending && <Text style={{ color: colors.red }}>Há {deck.pending} alteração(ões) pendentes nesta conta. Elas também serão descartadas neste aparelho.</Text>}
      <PasswordField label="Senha atual" value={password} onChangeText={setPassword} editable={!busy} />
      <Field label="Digite EXCLUIR para confirmar" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} editable={!busy} maxLength={20} />
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text>}
      <Button title={busy ? "Excluindo conta…" : "Excluir conta permanentemente"} danger disabled={busy || deck.syncing || confirmation !== "EXCLUIR" || !password} onPress={async () => {
        if (working.current || confirmation !== "EXCLUIR" || !password) return;
        working.current = true; setError("");
        try { await deck.deleteAccount(password, confirmation); }
        catch (e) { setError(e.message || "Não foi possível excluir a conta. Tente novamente."); }
        finally { working.current = false; }
      }} />
      <Button title="Manter minha conta" quiet disabled={busy} onPress={close} />
    </Editor>
  </>;
}
