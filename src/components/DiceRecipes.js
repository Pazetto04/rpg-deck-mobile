import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, Editor, Field } from "./controls";
import { Icon } from "./Icon";
import { useTheme } from "../state/ThemeProvider";
import { newRecipe, describeRecipe, rollRecipe } from "../lib/game";

const modes = [
  ["sum", "Somar os dados"],
  ["highest", "Manter os maiores"],
  ["lowest", "Manter os menores"],
  ["successes", "Contar sucessos"],
];

function Disclosure({ title, summary = "", open, onToggle, children }) {
  const { colors, s } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => ({
          flexDirection: "row", alignItems: "center", gap: 12,
          minHeight: 48, paddingVertical: 8, opacity: pressed ? 0.65 : 1,
        })}
      >
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.text}>{title}</Text>
          {!!summary && <Text style={s.muted}>{summary}</Text>}
        </View>
        <Icon name={open ? "chevron-up-outline" : "chevron-down-outline"} size={18} color={colors.muted} />
      </Pressable>
      {open && children}
    </View>
  );
}

function toDraft(recipe) {
  return {
    ...recipe,
    count: String(recipe.count), sides: String(recipe.sides),
    modifier: String(recipe.modifier), keep: String(recipe.keep),
    threshold: String(recipe.threshold),
    target: recipe.target === null ? "" : String(recipe.target),
  };
}

function AttributeLinks({ label, selected, attributes, onChange }) {
  const [open, setOpen] = useState(false);
  const { s } = useTheme();
  const summary = selected.map((id) => attributes.find((a) => a.id === id)?.name || "Atributo removido").join(" + ");
  return (
    <Disclosure title={label} summary={summary || "Nenhum"} open={open} onToggle={() => setOpen(!open)}>
      <Text style={s.muted}>Escolha até 2 atributos. Usamos seus valores atuais.</Text>
      <View style={s.wrap}>
        {attributes.map((a) => (
          <Button key={a.id} quiet={!selected.includes(a.id)}
            disabled={selected.length >= 2 && !selected.includes(a.id)}
            title={`${selected.includes(a.id) ? "✓ " : ""}${a.name} (${a.value})`}
            onPress={() => onChange(selected.includes(a.id) ? selected.filter((id) => id !== a.id) : [...selected, a.id])}
          />
        ))}
        {selected.filter((id) => !attributes.some((a) => a.id === id)).map((id) => (
          <Button key={id} quiet danger title="Remover referência ausente" onPress={() => onChange(selected.filter((item) => item !== id))} />
        ))}
      </View>
      {!attributes.length && <Text style={s.muted}>Adicione atributos na Ficha para vinculá-los.</Text>}
    </Disclosure>
  );
}

export function RecipeBuilder({ recipe, attributes, onSave, onClose }) {
  const { colors, s } = useTheme();
  const [draft, setDraft] = useState(() => toDraft(recipe));
  const [error, setError] = useState("");
  const [test, setTest] = useState(null);
  const [showModes, setShowModes] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [showTarget, setShowTarget] = useState(false);
  const change = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setTest(null);
    setError("");
  };
  function parsed() {
    const integer = (value) => /^-?\d+$/.test(value.trim()) ? Number(value) : NaN;
    return {
      ...draft, name: draft.name.trim(), count: integer(draft.count), sides: integer(draft.sides),
      modifier: draft.mode === "successes" ? 0 : integer(draft.modifier),
      modifierAttributes: draft.mode === "successes" ? [] : draft.modifierAttributes,
      keep: ["highest", "lowest"].includes(draft.mode) ? integer(draft.keep) : 1,
      threshold: draft.mode === "successes" ? integer(draft.threshold) : 1,
      target: draft.target.trim() ? integer(draft.target) : null,
    };
  }
  let preview;
  try {
    preview = describeRecipe({ ...parsed(), name: draft.name.trim() || "Nova receita" }, attributes);
  } catch (e) { preview = e.message; }
  function submit(save) {
    try {
      const value = parsed();
      describeRecipe(value, attributes);
      if (save) onSave(value);
      else setTest(rollRecipe(value, attributes));
      setError("");
    } catch (e) { setError(e.message); }
  }
  function template(values) {
    setDraft(toDraft({ ...newRecipe(), ...values, id: recipe.id }));
    setShowTemplates(false);
    setTest(null);
    setError("");
  }
  const links = draft.countAttributes.length + (draft.mode === "successes" ? 0 : draft.modifierAttributes.length);
  const settingsSummary = [
    draft.mode !== "successes" && draft.modifier !== "0" ? `Bônus ${draft.modifier}` : "",
    links ? `${links} atributo(s)` : "",
    draft.target.trim() ? `Dificuldade ${draft.comparison === "gte" ? "≥" : "≤"} ${draft.target}` : "",
  ].filter(Boolean).join(" · ");

  return (
    <Editor title={recipe.name ? "Editar receita" : "Nova receita"} visible onClose={onClose}>
      <Field label="Nome" maxLength={60} value={draft.name} onChangeText={(v) => change("name", v)} placeholder="Ex.: Percepção" />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Field label="Quantidade" value={draft.count} keyboardType="number-pad" onChangeText={(v) => change("count", v)} maxLength={3} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Field label="Faces" value={draft.sides} keyboardType="number-pad" onChangeText={(v) => change("sides", v)} maxLength={4} />
        </View>
      </View>
      <Disclosure title="Resultado" summary={modes.find(([key]) => key === draft.mode)?.[1]} open={showModes} onToggle={() => setShowModes(!showModes)}>
        {modes.map(([key, label]) => (
          <Button key={key} title={`${draft.mode === key ? "✓ " : ""}${label}`} quiet={draft.mode !== key}
            onPress={() => { change("mode", key); setShowModes(false); }} />
        ))}
      </Disclosure>
      {["highest", "lowest"].includes(draft.mode) && (
        <Field label="Quantos manter?" value={draft.keep} keyboardType="number-pad" onChangeText={(v) => change("keep", v)} maxLength={3} />
      )}
      {draft.mode === "successes" && (
        <Field label="Sucesso em cada dado ≥" value={draft.threshold} keyboardType="number-pad" onChangeText={(v) => change("threshold", v)} maxLength={4} />
      )}
      <View style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: 4 }}>
        <Disclosure title="Ajustes opcionais" summary={settingsSummary || "Bônus, atributos e dificuldade"} open={showOptions} onToggle={() => setShowOptions(!showOptions)}>
      {!recipe.name && (
        <Disclosure title="Começar com modelo" open={showTemplates} onToggle={() => setShowTemplates(!showTemplates)}>
          <Button title="Vantagem · 2d20" quiet onPress={() => template({ name: "Vantagem", count: 2, mode: "highest" })} />
          <Button title="Desvantagem · 2d20" quiet onPress={() => template({ name: "Desvantagem", count: 2, mode: "lowest" })} />
          <Button title="Pool de sucessos · 5d6" quiet onPress={() => template({ name: "Pool de sucessos", count: 5, sides: 6, mode: "successes" })} />
        </Disclosure>
      )}

          {draft.mode !== "successes" && (
            <Field label="Bônus fixo (+ ou −)" value={draft.modifier} keyboardType="numbers-and-punctuation" onChangeText={(v) => change("modifier", v)} maxLength={6} />
          )}
          <AttributeLinks label="Atributos na quantidade" selected={draft.countAttributes} attributes={attributes} onChange={(v) => change("countAttributes", v)} />
          {draft.mode !== "successes" && (
            <AttributeLinks label="Atributos no bônus" selected={draft.modifierAttributes} attributes={attributes} onChange={(v) => change("modifierAttributes", v)} />
          )}
          <Disclosure title="Dificuldade do Teste" summary={draft.target.trim() ? `${draft.comparison === "gte" ? "≥" : "≤"} ${draft.target}` : "Sem dificuldade definida"} open={showTarget} onToggle={() => setShowTarget(!showTarget)}>
            <Text style={s.muted}>Digite um número inteiro. Deixe vazio para não definir dificuldade.</Text>
            <Field label={draft.mode === "successes" ? "Número de sucessos necessários" : "Número da dificuldade"} placeholder="Ex.: 15" value={draft.target} keyboardType="numbers-and-punctuation" onChangeText={(v) => change("target", v)} maxLength={6} />
            {!!draft.target.trim() && (
              <View style={s.wrap}>
                <Button title="Igual ou maior" quiet={draft.comparison !== "gte"} onPress={() => change("comparison", "gte")} />
                <Button title="Igual ou menor" quiet={draft.comparison !== "lte"} onPress={() => change("comparison", "lte")} />
                <Button title="Remover dificuldade" quiet onPress={() => change("target", "")} />
              </View>
            )}
          </Disclosure>
        </Disclosure>
      </View>
      <View style={[s.nativeSurface, { backgroundColor: colors.bg, padding: 12, gap: 4 }]}>
        <Text style={s.label}>PRÉVIA</Text>
        <Text style={s.muted}>{preview}</Text>
      </View>
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text>}
      <View style={s.wrap}>
        <Button title="Salvar receita" style={{ flexGrow: 1 }} onPress={() => submit(true)} />
        <Button title="Testar" quiet icon="dice-outline" onPress={() => submit(false)} />
      </View>
      {test && (
        <Card>
          <Text accessibilityLiveRegion="polite" style={s.heading}>Teste: {test.total}{test.successCount ? " sucesso(s)" : ""}</Text>
          <Text style={s.muted}>{test.details}</Text>
          {!!test.outcome && <Text style={s.text}>{test.outcome}</Text>}
          <Text style={s.muted}>Não entra no histórico.</Text>
        </Card>
      )}
    </Editor>
  );
}

function RecipeCard({ recipe, attributes, onRoll, onEdit, onDelete, onError }) {
  const { colors, s } = useTheme();
  const [menu, setMenu] = useState(false);
  let description, invalid = false;
  try { description = describeRecipe(recipe, attributes); }
  catch (e) { description = e.message; invalid = true; }
  return (
    <Card>
      <View style={s.row}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.heading}>{recipe.name}</Text>
          <Text style={invalid ? { color: colors.red } : s.muted}>{description}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Opções de ${recipe.name}`}
          accessibilityState={{ expanded: menu }} onPress={() => setMenu(!menu)}
          style={{ width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}>
          <Icon name="ellipsis-horizontal" size={22} color={colors.muted} />
        </Pressable>
      </View>
      <Button title="Rolar" accessibilityLabel={`Rolar ${recipe.name}`} icon="dice-outline" disabled={invalid}
        onPress={() => {
          try { onRoll(rollRecipe(recipe, attributes)); onError(""); }
          catch (e) { onError(e.message); }
        }} />
      {menu && (
        <View style={s.wrap}>
          <Button title="Editar" accessibilityLabel={`Editar receita ${recipe.name}`} quiet onPress={onEdit} />
          <Button title="Excluir" accessibilityLabel={`Excluir receita ${recipe.name}`} danger quiet onPress={onDelete} />
        </View>
      )}
    </Card>
  );
}

export function DiceRecipes({ data, update, onRoll }) {
  const { colors, s } = useTheme();
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState("");
  const recipes = data.recipes || [];
  return (
    <>
      <View style={s.row}>
        <Text style={s.heading}>Minhas receitas</Text>
        <Button title="Criar" accessibilityLabel="Criar receita" icon="add-outline" quiet onPress={() => setEditing(newRecipe())} />
      </View>
      {!recipes.length && <Text style={s.muted}>Salve suas rolagens favoritas para usar com um toque.</Text>}
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text>}
      {recipes.map((recipe) => (
        <RecipeCard key={recipe.id} recipe={recipe} attributes={data.attributes} onRoll={onRoll}
          onError={setError} onEdit={() => setEditing(recipe)} onDelete={() => setDeleting(recipe)} />
      ))}
      {editing && (
        <RecipeBuilder key={editing.id} recipe={editing} attributes={data.attributes} onClose={() => setEditing(null)}
          onSave={(recipe) => {
            update((sheet) => ({
              ...sheet,
              recipes: (sheet.recipes || []).some((r) => r.id === recipe.id)
                ? sheet.recipes.map((r) => r.id === recipe.id ? recipe : r)
                : [...(sheet.recipes || []), recipe],
            }));
            setEditing(null);
          }} />
      )}
      {deleting && (
        <Editor title="Excluir receita?" visible onClose={() => setDeleting(null)}>
          <Text style={s.text}>Excluir {deleting.name}? As rolagens no histórico serão mantidas.</Text>
          <Button title="Confirmar exclusão" danger quiet onPress={() => {
            update((sheet) => ({ ...sheet, recipes: (sheet.recipes || []).filter((r) => r.id !== deleting.id) }));
            setDeleting(null);
          }} />
          <Button title="Manter receita" quiet onPress={() => setDeleting(null)} />
        </Editor>
      )}
    </>
  );
}



