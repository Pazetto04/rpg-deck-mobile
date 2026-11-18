import { useTheme } from "../state/ThemeProvider";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { useDeck } from "../state/DeckProvider";
import { createCharacter } from "../lib/characters";
import { Button, Card, Editor, Field } from "./controls";
import { Portrait } from "./Portrait";

export function CharacterSelector() {
  const { colors, s } = useTheme();
  const { data, deck, presets, updateDeck } = useDeck();
  const [mode, setMode] = useState(null);
  const [name, setName] = useState("");
  const [player, setPlayer] = useState("");
  const [presetId, setPresetId] = useState("free");
  const [error, setError] = useState("");
  const close = () => {
    setMode(null);
    setError("");
  };
  return (
    <>
      <Card style={{ padding: 14 }}>
        <View style={s.row}>
          {data ? (
            <>
              <Portrait
                photoKey={data.character.photoKey}
                name={data.character.name}
                size={42}
              />
              <View style={{ flex: 1 }}>
                <Text style={s.text} numberOfLines={1}>
                  {data.character.name}
                </Text>
                <Text style={s.muted}>
                  {deck.characters.length}{" "}
                  {deck.characters.length === 1 ? "personagem" : "personagens"}
                </Text>
              </View>
            </>
          ) : (
            <View style={{ flex: 1 }}>
              <Text style={s.heading}>Nenhum personagem</Text>
              <Text style={s.muted}>Crie seu próximo aventureiro.</Text>
            </View>
          )}
          <Button
            title={data ? "Trocar" : "+ Criar"}
            quiet
            accessibilityLabel={
              data ? "Selecionar personagem" : "Criar personagem"
            }
            onPress={() => setMode(data ? "select" : "new")}
          />
        </View>
      </Card>
      <Editor
        title={mode === "new" ? "Novo personagem" : "Seu elenco"}
        visible={!!mode}
        onClose={close}
        onBack={mode === "new" && deck.characters.length > 0 ? () => { setMode("select"); setError(""); } : undefined}
      >
        {mode === "select" && (
          <>
            <Text style={s.muted}>
              Cada personagem tem sua própria ficha, notas e histórico de dados.
            </Text>
            {deck.characters.map((c) => (
              <Card key={c.id}>
                <View style={s.row}>
                  <Portrait
                    photoKey={c.character.photoKey}
                    name={c.character.name}
                    size={52}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={s.heading}>{c.character.name}</Text>
                    <Text style={s.muted}>
                      {c.character.playerName || "Jogador não informado"} ·{" "}
                      {c.character.system}
                    </Text>
                  </View>
                </View>
                <Button
                  title={
                    c.id === data.id
                      ? "Em jogo"
                      : `Jogar com ${c.character.name}`
                  }
                  disabled={c.id === data.id}
                  quiet={c.id !== data.id}
                  onPress={() => {
                    updateDeck((d) => ({ ...d, activeCharacterId: c.id }));
                    close();
                  }}
                />
              </Card>
            ))}
            <Button
              title="+ Criar personagem"
              onPress={() => {
                setName("");
                setPlayer("");
                setMode("new");
              }}
            />
          </>
        )}
        {mode === "new" && (
          <>
            <Field
              label="Nome do personagem"
              value={name}
              maxLength={60}
              onChangeText={setName}
            />
            <Field
              label="Nome do jogador"
              value={player}
              maxLength={60}
              onChangeText={setPlayer}
            />
            <Text style={s.label}>ESCOLHA UM SISTEMA</Text>
            {presets.map((p) => (
              <Card key={p.id}>
                <Text style={s.heading}>{p.name}</Text>
                <Text style={s.muted}>{p.description}</Text>
                <Button
                  title={
                    presetId === p.id
                      ? `Selecionado: ${p.name}`
                      : `Escolher ${p.name}`
                  }
                  quiet={presetId !== p.id}
                  onPress={() => setPresetId(p.id)}
                />
              </Card>
            ))}
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: colors.red }}>
                {error}
              </Text>
            )}
            <Button
              title="Criar e jogar"
              onPress={() => {
                if (!name.trim())
                  return setError("Informe o nome do personagem.");
                const preset =
                  presets.find((p) => p.id === presetId) || presets[0];
                const character = createCharacter(
                  name.trim(),
                  player.trim(),
                  preset,
                );
                updateDeck((d) => ({
                  ...d,
                  characters: [...d.characters, character],
                  activeCharacterId: character.id,
                }));
                close();
              }}
            />
            <Button
              title="Voltar ao elenco"
              quiet
              onPress={() => setMode("select")}
            />
          </>
        )}
      </Editor>
    </>
  );
}
