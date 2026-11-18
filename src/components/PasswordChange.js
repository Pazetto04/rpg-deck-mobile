import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useAuth } from "../state/AuthProvider";
import { useTheme } from "../state/ThemeProvider";
import { supabase } from "../lib/supabase";
import { changeWithCurrentPassword, passwordError } from "../lib/passwordChange";
import { Button } from "./controls";
import { PasswordField } from "./PasswordField";

export function PasswordChange({ onBack, onBusy }) {
  const auth = useAuth();
  const { colors, s } = useTheme();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const working = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function save() {
    if (working.current || auth.signingOut) return;
    working.current = true; setBusy(true); onBusy(true); setError("");
    try {
      await changeWithCurrentPassword(supabase?.auth, auth.account?.id, current, password, confirm);
      if (!alive.current) return;
      setCurrent(""); setPassword(""); setConfirm("");
      auth.setRecovery(false); setDone(true);
    } catch (e) {
      if (alive.current) setError(passwordError(e));
    } finally {
      working.current = false;
      if (alive.current) { setBusy(false); onBusy(false); }
    }
  }
  if (done) return <View style={{ gap: 18 }}>
    <Text accessibilityLiveRegion="polite" style={s.heading}>Senha alterada!</Text>
    <Text style={s.text}>Use sua nova senha nos próximos acessos em qualquer aparelho.</Text>
    <Button title="Voltar" onPress={onBack} />
  </View>;
  return <View style={{ gap: 18 }}>
    <Text style={s.muted}>Confirme sua senha atual e escolha uma nova senha para sua conta.</Text>
    <PasswordField label="Senha atual" value={current} onChangeText={setCurrent} editable={!busy} />
    <PasswordField label="Nova senha" value={password} onChangeText={setPassword} autoComplete="new-password" editable={!busy} />
    <PasswordField label="Confirmar nova senha" value={confirm} onChangeText={setConfirm} autoComplete="new-password" editable={!busy} />
    <Text style={s.muted}>Use de 8 a 200 caracteres.</Text>
    <Button title={busy ? "Salvando…" : "Alterar senha"} disabled={busy || auth.signingOut} onPress={save} />
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text>}
    <Button title="Voltar" quiet disabled={busy} onPress={onBack} />
  </View>;
}
