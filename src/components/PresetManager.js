import { useTheme } from "../state/ThemeProvider";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { useDeck } from "../state/DeckProvider";
import { uid } from "../lib/game";
import { validPreset } from "../lib/characters";
import { Button, Card, Field } from "./controls";

export function PresetManager({ onApply }) {
  const { colors, s } = useTheme();
  const { presets, data, updateDeck } = useDeck();
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(null);
  const edit = (p, copy = false) => {
    setDraft({
      ...p,
      id: copy ? uid() : p.id,
      name: copy ? `${p.name} (cópia)`.slice(0, 60) : p.name,
      builtin: false,
      attributes: p.attributes.map((a) => ({ ...a, value: String(a.value) })),
      resources: p.resources.map((r) => ({
        ...r,
        current: String(r.current),
        max: String(r.max),
      })),
    });
    setError("");
  };
  function row(kind, id, key, value) {
    setDraft((p) => ({
      ...p,
      [kind]: p[kind].map((r) => (r.id === id ? { ...r, [key]: value } : r)),
    }));
  }
  function save() {
    const preset = {
      id: draft.id,
      name: draft.name.trim(),
      description: draft.description.trim(),
      recipes: draft.recipes || [],
      blocks: draft.blocks || [],
      builtin: false,
      attributes: draft.attributes.map((a) => ({
        id: a.id,
        name: a.name.trim(),
        value: Number(a.value),
      })),
      resources: draft.resources.map((r) => ({
        id: r.id,
        name: r.name.trim(),
        current: Number(r.current),
        max: Number(r.max),
      })),
    };
    if (
      !validPreset(preset) ||
      draft.attributes.some((a) => !a.name.trim() || !a.value.trim()) ||
      draft.resources.some(
        (r) => !r.name.trim() || !r.current.trim() || !r.max.trim(),
      )
    )
      return setError(
        "Preencha os nomes e valores. Use inteiros de −99999 a 99999; recursos precisam de máximo positivo e valor atual entre 0 e o máximo.",
      );
    if (
      presets.some(
        (p) =>
          p.id !== preset.id &&
          p.name.toLocaleLowerCase() === preset.name.toLocaleLowerCase(),
      )
    )
      return setError("Já existe um sistema com este nome.");
    updateDeck((d) => ({
      ...d,
      presets: d.presets.some((p) => p.id === preset.id)
        ? d.presets.map((p) => (p.id === preset.id ? preset : p))
        : [...d.presets, preset],
    }));
    setDraft(null);
  }
  if (draft)
    return (
      <>
        <Text style={s.muted}>
          Presets são modelos independentes. Alterações aqui não modificam
          personagens já criados. Receitas e blocos da ficha são incluídos ao salvar como preset.
        </Text>
        <Field
          label="Nome do sistema"
          value={draft.name}
          maxLength={60}
          onChangeText={(name) => setDraft((p) => ({ ...p, name }))}
        />
        <Field
          label="Descrição do sistema"
          value={draft.description}
          maxLength={240}
          onChangeText={(description) =>
            setDraft((p) => ({ ...p, description }))
          }
        />
        <Text style={s.heading}>Atributos iniciais</Text>
        {draft.attributes.map((a, i) => (
          <Card key={a.id}>
            <Field
              label={`Atributo ${i + 1}`}
              value={a.name}
              maxLength={60}
              onChangeText={(v) => row("attributes", a.id, "name", v)}
            />
            <Field
              label={`Valor do atributo ${i + 1}`}
              value={a.value}
              keyboardType="numbers-and-punctuation"
              onChangeText={(v) => row("attributes", a.id, "value", v)}
            />
            <Button
              title={`Remover atributo ${i + 1}`}
              quiet
              onPress={() =>
                setDraft((p) => ({
                  ...p,
                  attributes: p.attributes.filter((x) => x.id !== a.id),
                }))
              }
            />
          </Card>
        ))}
        <Button
          title="+ Atributo no preset"
          quiet
          onPress={() =>
            setDraft((p) => ({
              ...p,
              attributes: [
                ...p.attributes,
                { id: uid(), name: "", value: "0" },
              ],
            }))
          }
        />
        <Text style={s.heading}>Recursos iniciais</Text>
        {draft.resources.map((r, i) => (
          <Card key={r.id}>
            <Field
              label={`Recurso ${i + 1}`}
              value={r.name}
              maxLength={60}
              onChangeText={(v) => row("resources", r.id, "name", v)}
            />
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Field
                  label={`Atual do recurso ${i + 1}`}
                  value={r.current}
                  keyboardType="number-pad"
                  onChangeText={(v) => row("resources", r.id, "current", v)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label={`Máximo do recurso ${i + 1}`}
                  value={r.max}
                  keyboardType="number-pad"
                  onChangeText={(v) => row("resources", r.id, "max", v)}
                />
              </View>
            </View>
            <Button
              title={`Remover recurso ${i + 1}`}
              quiet
              onPress={() =>
                setDraft((p) => ({
                  ...p,
                  resources: p.resources.filter((x) => x.id !== r.id),
                }))
              }
            />
          </Card>
        ))}
        <Button
          title="+ Recurso no preset"
          quiet
          onPress={() =>
            setDraft((p) => ({
              ...p,
              resources: [
                ...p.resources,
                { id: uid(), name: "", current: "10", max: "10" },
              ],
            }))
          }
        />
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: colors.red }}>
            {error}
          </Text>
        )}
        <Button title="Salvar sistema" onPress={save} />
        <Button
          title="Cancelar edição do sistema"
          quiet
          onPress={() => setDraft(null)}
        />
      </>
    );
  return (
    <>
      <Button
        title="+ Criar sistema"
        onPress={() =>
          edit({
            id: uid(),
            name: "",
            description: "",
            attributes: [],
            resources: [],
          })
        }
      />
      <Button
        title="Salvar ficha atual como preset"
        disabled={!data}
        quiet
        onPress={() =>
          edit({
            id: uid(),
            name: `Meu ${data.character.system}`.slice(0, 60),
            description: "",
            attributes: data.attributes,
            resources: data.resources,
            recipes: data.recipes || [],
            blocks: data.blocks || [],
          })
        }
      />
      {!data && (
        <Text style={s.muted}>
          Crie um personagem para aplicar um preset à ficha. Você já pode criar
          e editar seus sistemas.
        </Text>
      )}
      {presets.map((p) => (
        <Card key={p.id}>
          <Text style={s.heading}>{p.name}</Text>
          <Text style={s.muted}>
            {p.builtin ? "INCLUÍDO NO APP" : "SEU SISTEMA"} ·{" "}
            {p.attributes.length} atributos · {p.resources.length} recursos · {p.recipes?.length || 0} receitas · {p.blocks?.length || 0} blocos
          </Text>
          <Text style={s.muted}>
            {p.description || "Um sistema criado por você."}
          </Text>
          <Button
            title={`Aplicar ${p.name} à ficha`}
            disabled={!data}
            quiet
            onPress={() => onApply(p)}
          />
          <Button
            title={
              p.builtin
                ? `Copiar ${p.name} e editar`
                : `Editar sistema ${p.name}`
            }
            quiet
            onPress={() => edit(p, p.builtin)}
          />
          {!p.builtin && (
            <Button
              title={`Excluir sistema ${p.name}`}
              danger
              quiet
              onPress={() => setDeleting(p)}
            />
          )}
        </Card>
      ))}
      {deleting && (
        <Card>
          <Text style={s.text}>
            Excluir o preset {deleting.name}? Personagens existentes manterão
            suas fichas.
          </Text>
          <Button
            title="Confirmar exclusão do sistema"
            danger
            quiet
            onPress={() => {
              updateDeck((d) => ({
                ...d,
                presets: d.presets.filter((p) => p.id !== deleting.id),
              }));
              setDeleting(null);
            }}
          />
          <Button
            title="Manter sistema"
            quiet
            onPress={() => setDeleting(null)}
          />
        </Card>
      )}
      
    </>
  );
}



