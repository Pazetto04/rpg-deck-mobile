import React, { useState } from "react";
import { Text } from "react-native";
import { useDeck } from "../state/DeckProvider";
import { useTheme } from "../state/ThemeProvider";
import { Button, Card, Editor, Field } from "./controls";
import { SettingsAction } from "./SettingsAction";

export function ClearPresets() {
  const {
    deck, account, syncing,
    erasing,
    clearingSystems,
    systemsError,
    systemsMessage,
    clearAllCustomPresets,
  } = useDeck();
  const { colors, s } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [text, setText] = useState("");
  const count = deck.presets.length;
  const close = () => {
    if (!clearingSystems) {
      setConfirming(false);
      setText("");
    }
  };
  return (
    <>
      <SettingsAction
        title={
          clearingSystems ? "Limpando sistemas…" : "Limpar meus sistemas de RPG"
        }
        icon="layers-outline"
        danger
        disabled={clearingSystems || erasing || syncing || count === 0}
        description={
          count
            ? `${count} ${count === 1 ? "sistema personalizado" : "sistemas personalizados"}. Mantém as fichas e os modelos incluídos.`
            : "Nenhum sistema personalizado. Os modelos incluídos são mantidos."
        }
        onPress={() => {
          setText("");
          setConfirming(true);
        }}
      />
      {(systemsError || systemsMessage) && (
        <Card>
          <Text
            accessibilityRole={systemsError ? "alert" : undefined}
            accessibilityLiveRegion="polite"
            style={[s.text, systemsError && { color: colors.red }]}
          >
            {systemsError || systemsMessage}
          </Text>
        </Card>
      )}
      <Editor
        title="Limpar sistemas personalizados?"
        visible={confirming}
        onClose={close}
      >
        <Text style={s.text}>
          {count}{" "}
          {count === 1
            ? "sistema personalizado será removido"
            : "sistemas personalizados serão removidos"}
          . Esta ação é permanente.
        </Text>
        <Text style={s.muted}>
          {account ? `A exclusão será sincronizada com a conta ${account.email} nos outros aparelhos. ` : "Somente os sistemas do modo local serão alterados. "} Os modelos incluídos no app, como D&D 5e e Sistema livre, serão
          mantidos. As fichas, retratos, notas e rolagens dos seus personagens
          não serão alterados.
        </Text>
        <Field
          label="Digite LIMPAR para confirmar"
          value={text}
          onChangeText={setText}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!clearingSystems}
        />
        {!!systemsError && (
          <Text accessibilityRole="alert" style={{ color: colors.red }}>
            {systemsError}
          </Text>
        )}
        <Button
          title={
            clearingSystems
              ? "Limpando sistemas…"
              : "Confirmar limpeza dos meus sistemas"
          }
          danger
          quiet
          disabled={
            syncing || clearingSystems ||
            erasing ||
            count === 0 ||
            text.trim() !== "LIMPAR"
          }
          onPress={async () => {
            if (text.trim() === "LIMPAR" && (await clearAllCustomPresets())) {
              setConfirming(false);
              setText("");
            }
          }}
        />
        <Button
          title="Manter meus sistemas"
          quiet
          disabled={clearingSystems}
          onPress={close}
        />
      </Editor>
    </>
  );
}

