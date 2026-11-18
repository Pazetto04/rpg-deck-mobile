import React, { useEffect } from "react";
import { Platform, Text } from "react-native";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { Page, Button } from "../../components/ui";
import { useAuth } from "../../state/AuthProvider";
import { useTheme } from "../../state/ThemeProvider";
export default function Callback() {
  const { completeAuth, callbackError } = useAuth();
  const { s } = useTheme();
  useEffect(() => {
    let alive = true;
    void (async () => {
      const url = Platform.OS === "web" ? window.location.href : await Linking.getInitialURL();
      await completeAuth(url);
      if (Platform.OS === "web") window.history.replaceState({}, "", "/auth/callback");
      if (alive) router.replace("/options/account");
    })();
    return () => { alive = false; };
  }, [completeAuth]);
  return <Page title="Conectando sua conta" subtitle="Validando seu link de acesso…" showCharacterSelector={false} allowWelcome>
    {!!callbackError && <Text style={s.text}>{callbackError}</Text>}
    <Button title="Voltar à conta" onPress={() => router.replace("/options/account")} />
  </Page>;
}

