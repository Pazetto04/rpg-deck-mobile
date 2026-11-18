import { DeleteAccount } from "../../../components/DeleteAccount";
import { useAuth } from "../../../state/AuthProvider";
import React from "react";
import { Text } from "react-native";
import { router } from "expo-router";
import { Page } from "../../../components/ui";
import { SettingsAction } from "../../../components/SettingsAction";
import { EraseCharacters } from "../../../components/EraseCharacters";
import { ClearPresets } from "../../../components/ClearPresets";
import { useTheme } from "../../../state/ThemeProvider";
import { themes } from "../../../lib/themes";

export default function Options() {
  const { account } = useAuth();
  const { theme, s, colors, error } = useTheme();
  return (
    <Page
      pullToRefresh
      title="Opções"
      subtitle="Do seu jeito, para cada aventura."
      showCharacterSelector={false}
      allowUnavailable
    >
      <SettingsAction title="Conta e sincronização" icon="cloud-outline" description={account ? account.email : "Entrar ou criar conta. O modo offline continua disponível."} onPress={() => router.push("/options/account")} />
      <Text style={[s.label, { letterSpacing: 1.5 }]}>PERSONALIZAÇÃO</Text>
      <SettingsAction
        title="Temas"
        icon="color-palette-outline"
        description={`${theme.name} · ${themes.length} paletas para o seu Deck.`}
        onPress={() => router.push("/options/themes")}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: colors.red }}>
          Seu tema não foi salvo. Abra Temas para tentar novamente.
        </Text>
      )}
      <Text style={[s.label, { letterSpacing: 1.5, marginTop: 10 }]}>
        GERENCIAR DADOS
      </Text>
      <EraseCharacters />
      <ClearPresets />
      <DeleteAccount />
    </Page>
  );
}




