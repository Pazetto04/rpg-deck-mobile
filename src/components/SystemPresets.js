import React, { useState } from "react";
import { Text } from "react-native";
import { useDeck } from "../state/DeckProvider";
import { useTheme } from "../state/ThemeProvider";
import { applyPreset } from "../lib/characters";
import { Button, Card, Editor } from "./controls";
import { PresetManager } from "./PresetManager";

export function SystemPresets() {
  const { data, update } = useDeck();
  const { s } = useTheme();
  const [visible, setVisible] = useState(false);
  const [applying, setApplying] = useState(null);
  const close = () => {
    setVisible(false);
    setApplying(null);
  };
  return (
    <>
      <Button
        title="Meus sistemas e presets"
        icon="layers-outline"
        quiet
        onPress={() => setVisible(true)}
      />
      <Editor
        title={applying ? "Aplicar sistema" : "Sistemas de RPG"}
        visible={visible}
        onClose={close}
        onBack={applying ? () => setApplying(null) : undefined}
      >
        {applying && data ? (
          <Card>
            <Text style={s.heading}>Aplicar {applying.name}?</Text>
            <Text style={s.muted}>
              Os atributos, recursos, receitas e blocos de {data.character.name} serão
              substituídos pelos valores iniciais deste preset. Nome, retrato,
              notas e histórico serão mantidos.
            </Text>
            <Button
              title="Confirmar aplicação do preset"
              onPress={() => {
                update((sheet) => applyPreset(sheet, applying));
                close();
              }}
            />
            <Button
              title="Cancelar aplicação"
              quiet
              onPress={() => setApplying(null)}
            />
          </Card>
        ) : (
          <PresetManager

            onApply={(preset) => {
              if (data) setApplying(preset);
            }}
          />
        )}
      </Editor>
    </>
  );
}


