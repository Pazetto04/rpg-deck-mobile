import { SettingsAction } from "./SettingsAction";
import React, { useState } from "react";
import { Text } from "react-native";
import { useDeck } from "../state/DeckProvider";
import { useTheme } from "../state/ThemeProvider";
import { Button, Card, Editor, Field } from "./controls";

export function EraseCharacters() {
  const {
    deck, account, syncing,
    erasing,
    clearingSystems,
    eraseError,
    eraseMessage,
    eraseAllCharacters,
  } = useDeck();
  const { colors, s } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [text, setText] = useState("");
  const close = () => {
    if (!erasing) {
      setConfirming(false);
      setText("");
    }
  };
  return (
    <>
      <SettingsAction
        title={
          erasing ? "Apagando personagens…" : "Apagar todos os personagens"
        }
        icon="trash-outline"
        danger
        disabled={
          erasing || clearingSystems || syncing || (!deck.characters.length && !eraseError)
        }
        description={`${deck.characters.length} ${deck.characters.length === 1 ? "personagem salvo" : "personagens salvos"}. ${account ? "Exclui nesta conta e sincroniza com os outros aparelhos." : "Remove os personagens do modo local."}`}
        onPress={() => {
          setText("");
          setConfirming(true);
        }}
      />
      {(eraseError || eraseMessage) && (
        <Card>
          <Text
            accessibilityRole={eraseError ? "alert" : undefined}
            accessibilityLiveRegion="polite"
            style={[s.text, eraseError && { color: colors.red }]}
          >
            {eraseError || eraseMessage}
          </Text>
        </Card>
      )}
      <Editor
        title="Apagar todos os personagens?"
        visible={confirming}
        onClose={close}
      >
        <Text style={s.text}>
          {deck.characters.length}{" "}
          {deck.characters.length === 1
            ? "personagem será apagado"
            : "personagens serão apagados"}
          . Esta ação é permanente.
        </Text>
        <Text style={s.muted}>
          {account ? `A exclusão será enviada para ${account.email} e para os outros aparelhos ao sincronizar.` : "Somente o modo local será alterado. Os decks das contas são preservados."} Sistemas e tema serão mantidos. Imagens em cache podem ser retidas para proteger outros decks.
        </Text>
        <Field
          label="Digite APAGAR para confirmar"
          value={text}
          onChangeText={setText}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!erasing}
        />
        {!!eraseError && (
          <Text accessibilityRole="alert" style={{ color: colors.red }}>
            {eraseError}
          </Text>
        )}
        <Button
          title={
            erasing
              ? "Apagando personagens…"
              : "Confirmar exclusão de todos os personagens"
          }
          danger
          quiet
          disabled={text.trim() !== "APAGAR" || erasing || syncing}
          onPress={async () => {
            if (text.trim() === "APAGAR") {
              await eraseAllCharacters();
              setConfirming(false);
              setText("");
            }
          }}
        />
        <Button
          title="Manter personagens"
          quiet
          disabled={erasing}
          onPress={close}
        />
      </Editor>
    </>
  );
}

