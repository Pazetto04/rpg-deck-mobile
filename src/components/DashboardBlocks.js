import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, Editor, Field } from "./controls";
import { Icon } from "./Icon";
import { useTheme } from "../state/ThemeProvider";
import { useDeck } from "../state/DeckProvider";
import { uid } from "../lib/game";
import { adjustBlock, blockTypes, graphRows, moveBlock, newBlock, validBlock } from "../lib/dashboardBlocks";

function draftBlock(block) {
  const draft = { ...block };
  for (const key of ["value", "min", "max", "step", "current"]) {
    if (key in draft) draft[key] = String(draft[key]);
  }
  if (block.items) draft.items = block.items.map((item) => ({ ...item }));
  if (block.points) draft.points = block.points.map((point) => ({ ...point, value: String(point.value) }));
  return draft;
}
function readBlock(draft) {
  const result = { ...draft, name: draft.name.trim() };
  const number = (value) => /^-?\d+$/.test(value.trim()) ? Number(value) : NaN;
  for (const key of ["value", "min", "max", "step", "current"]) {
    if (key in result) result[key] = number(result[key]);
  }
  if (draft.items) result.items = draft.items.map((item) => ({ ...item, label: item.label.trim() }));
  if (draft.points) result.points = draft.source === "attributes" ? [] : draft.points.map((point) => ({ ...point, label: point.label.trim(), value: number(point.value) }));
  return result;
}

function BlockForm({ block, onSave }) {
  const { colors, s } = useTheme();
  const [draft, setDraft] = useState(() => draftBlock(block));
  const [limits, setLimits] = useState(false);
  const [error, setError] = useState("");
  const change = (key, value) => { setDraft((d) => ({ ...d, [key]: value })); setError(""); };
  const numberField = (key, label) => (
    <Field label={label} value={draft[key]} keyboardType="numbers-and-punctuation" maxLength={6} onChangeText={(value) => change(key, value)} />
  );
  function row(key, id, field, value) {
    change(key, draft[key].map((item) => item.id === id ? { ...item, [field]: value } : item));
  }
  function save() {
    const parsed = readBlock(draft);
    if (!parsed.name) return setError("Dê um nome ao bloco.");
    if (!validBlock(parsed)) {
      const messages = {
        counter: "Use números inteiros de −99999 a 99999. O valor deve estar entre mínimo e máximo; o incremento precisa ser positivo.",
        progress: "Use um máximo de 1 a 99999 e um valor atual entre zero e o máximo.",
        clock: "O progresso deve estar entre zero e o número de segmentos.",
        checklist: "Preencha o texto de cada caixa de seleção.",
        graph: "Nomeie cada valor e use números inteiros de −99999 a 99999.",
        text: "Use até 5000 caracteres no texto.",
      };
      return setError(messages[draft.type] || "Revise os campos do bloco.");
    }
    onSave(parsed);
  }
  return (
    <>
      <Field label="Nome do bloco" placeholder="Ex.: Objetivo da sessão" maxLength={60} value={draft.name} onChangeText={(v) => change("name", v)} />
      {draft.type === "counter" && <>
        {numberField("value", "Valor atual")}
        <Button title={limits ? "Ocultar limites" : "Limites e incremento"} quiet onPress={() => setLimits(!limits)} />
        {limits && <>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}>{numberField("min", "Mínimo")}</View>
            <View style={{ flex: 1 }}>{numberField("max", "Máximo")}</View>
          </View>
          {numberField("step", "Incremento por toque")}
        </>}
      </>}
      {draft.type === "text" && <Field label="Texto" multiline placeholder="Anote algo importante para a sua ficha…" maxLength={5000} value={draft.body} onChangeText={(v) => change("body", v)} />}
      {(draft.type === "clock" || draft.type === "progress") && <>
        {draft.type === "clock" ? <>
          <Text style={s.label}>SEGMENTOS</Text>
          <View style={s.wrap}>{[4, 6, 8, 10, 12].map((count) => (
            <Button key={count} title={String(count)} quiet={draft.max !== String(count)} onPress={() => {
              setDraft((d) => ({ ...d, max: String(count), current: String(Math.min(Number(d.current) || 0, count)) }));
              setError("");
            }} />
          ))}</View>
        </> : numberField("max", "Meta / máximo")}
        {numberField("current", "Progresso atual")}
      </>}
      {draft.type === "checklist" && <>
        {draft.items.map((item, index) => <View key={item.id} style={{ gap: 8 }}>
          <Field label={`Item ${index + 1}`} maxLength={100} value={item.label} onChangeText={(v) => row("items", item.id, "label", v)} placeholder="Ex.: Preparar equipamento" />
          <Button title="Remover item" accessibilityLabel={`Remover item ${index + 1}`} quiet disabled={draft.items.length === 1} onPress={() => change("items", draft.items.filter((i) => i.id !== item.id))} />
        </View>)}
        <Button title="Adicionar caixa de seleção" icon="add-outline" quiet disabled={draft.items.length >= 30} onPress={() => change("items", [...draft.items, { id: uid(), label: "", checked: false }])} />
      </>}
      {draft.type === "graph" && <>
        <Text style={s.label}>DADOS DO GRÁFICO</Text>
        <View style={s.wrap}>
          <Button title="Meus valores" quiet={draft.source !== "manual"} onPress={() => change("source", "manual")} />
          <Button title="Atributos da ficha" quiet={draft.source !== "attributes"} onPress={() => change("source", "attributes")} />
        </View>
        {draft.source === "attributes" ? <Text style={s.muted}>O gráfico acompanha os valores atuais dos atributos desta ficha.</Text> : <>
          {draft.points.map((point, index) => <View key={point.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 2 }}><Field label={`Nome ${index + 1}`} maxLength={60} value={point.label} placeholder="Ex.: Sessão 1" onChangeText={(v) => row("points", point.id, "label", v)} /></View>
              <View style={{ flex: 1 }}><Field label="Valor" accessibilityLabel={`Valor ${index + 1}`} maxLength={6} value={point.value} keyboardType="numbers-and-punctuation" onChangeText={(v) => row("points", point.id, "value", v)} /></View>
            </View>
            <Button title="Remover valor" accessibilityLabel={`Remover valor ${index + 1}`} quiet disabled={draft.points.length === 1} onPress={() => change("points", draft.points.filter((p) => p.id !== point.id))} />
          </View>)}
          <Button title="Adicionar valor" icon="add-outline" quiet disabled={draft.points.length >= 12} onPress={() => change("points", [...draft.points, { id: uid(), label: "", value: "0" }])} />
        </>}
      </>}
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text>}
      <Button title="Salvar bloco" onPress={save} />
    </>
  );
}

function ProgressClock({ block }) {
  const { colors, s } = useTheme();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={block.name}
      accessibilityValue={{ min: 0, max: block.max, now: block.current, text: `${block.current} de ${block.max} segmentos` }}
      style={{ width: 180, height: 180, alignSelf: "center", alignItems: "center", justifyContent: "center" }}>
      {Array.from({ length: block.max }, (_, i) => {
        const angle = i * 2 * Math.PI / block.max;
        return <View key={i} style={{ position: "absolute", width: 18, height: 26, borderRadius: 5,
          left: 81 + Math.sin(angle) * 72, top: 77 - Math.cos(angle) * 72,
          transform: [{ rotate: `${i * 360 / block.max}deg` }],
          backgroundColor: i < block.current ? colors.accent : colors.border }} />;
      })}
      <Text style={[s.number, { fontSize: 32, lineHeight: 42 }]}>{block.current}/{block.max}</Text>
      <Text style={s.muted}>{block.current === block.max ? "Completo" : "Progresso"}</Text>
    </View>
  );
}

function BarGraph({ block, attributes }) {
  const { colors, s } = useTheme();
  const points = graphRows(block, attributes);
  if (!points.length) return <Text style={s.muted}>{block.source === "attributes" ? "Adicione atributos à ficha para preencher o gráfico." : "Adicione valores nas opções do bloco."}</Text>;
  return <View style={{ gap: 14 }}>
    {points.map((point) => <View key={point.id} accessible accessibilityLabel={`${point.label}: ${point.value}`} style={{ gap: 5 }}>
      <View style={s.row}><Text style={[s.muted, { flex: 1 }]}>{point.label}</Text><Text style={s.text}>{point.value}</Text></View>
      <View style={{ flexDirection: "row", height: 14, backgroundColor: colors.bg, borderRadius: 4, overflow: "hidden" }}>
        <View style={{ flex: 1, alignItems: "flex-end", borderRightWidth: 1, borderColor: colors.muted }}>
          {point.value < 0 && <View style={{ height: 14, width: `${point.percent}%`, backgroundColor: colors.secondary }} />}
        </View>
        <View style={{ flex: 1 }}>{point.value > 0 && <View style={{ height: 14, width: `${point.percent}%`, backgroundColor: colors.accent }} />}</View>
      </View>
    </View>)}
    <Text style={s.label}>← NEGATIVOS · ZERO · POSITIVOS →</Text>
  </View>;
}

function BlockCard({ block, attributes, onChange, onEdit, onDelete, onMove, first, last }) {
  const { colors, s } = useTheme();
  const [menu, setMenu] = useState(false);
  const [fullText, setFullText] = useState(false);
  const [allItems, setAllItems] = useState(false);
  const meta = blockTypes.find((type) => type.type === block.type);
  const counter = block.type === "counter";
  const tracking = counter || block.type === "clock" || block.type === "progress";
  return <Card>
    <View style={s.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${block.collapsed ? "Expandir" : "Recolher"} ${block.name}`}
        accessibilityState={{ expanded: !block.collapsed }} onPress={() => onChange((b) => ({ ...b, collapsed: !b.collapsed }))}
        style={{ flex: 1, flexDirection: "row", gap: 10, alignItems: "center", minHeight: 44 }}>
        <Icon name={meta.icon} size={20} />
        <Text style={[s.heading, { flex: 1 }]}>{block.name}</Text>
        <Icon name={block.collapsed ? "chevron-down-outline" : "chevron-up-outline"} size={16} color={colors.muted} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Opções de ${block.name}`} accessibilityState={{ expanded: menu }}
        onPress={() => setMenu(!menu)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Icon name="ellipsis-horizontal" color={colors.muted} />
      </Pressable>
    </View>
    {!block.collapsed && <>
      {counter && <Text accessibilityLiveRegion="polite" style={[s.number, { fontSize: 44, lineHeight: 54 }]}>{block.value}</Text>}
      {block.type === "clock" && <ProgressClock block={block} />}
      {block.type === "progress" && <>
        <Text style={s.heading}>{block.current} / {block.max} · {Math.floor(block.current / block.max * 100)}%</Text>
        <View accessibilityRole="progressbar" accessibilityLabel={block.name} accessibilityValue={{ min: 0, max: block.max, now: block.current }}
          style={{ height: 12, borderRadius: 6, overflow: "hidden", backgroundColor: colors.border }}>
          <View style={{ height: 12, width: `${block.current / block.max * 100}%`, backgroundColor: colors.accent }} />
        </View>
      </>}
      {tracking && <View style={s.wrap}>
        <Button title={counter ? `−${block.step}` : "−1"} accessibilityLabel={`Diminuir ${block.name}`} quiet
          disabled={counter ? block.value <= block.min : block.current <= 0} onPress={() => onChange((b) => adjustBlock(b, -1))} />
        <Button title={counter ? `+${block.step}` : "+1"} accessibilityLabel={`Aumentar ${block.name}`} quiet
          disabled={counter ? block.value >= block.max : block.current >= block.max} onPress={() => onChange((b) => adjustBlock(b, 1))} />
      </View>}
      {block.type === "text" && <>
        <Text style={block.body ? s.text : s.muted} numberOfLines={fullText ? undefined : 4}>{block.body || "Adicione um texto nas opções deste bloco."}</Text>
        {!!block.body && <Button title={fullText ? "Recolher texto" : "Ler texto completo"} quiet onPress={() => setFullText(!fullText)} />}
      </>}
      {block.type === "checklist" && <>
        <Text style={s.muted}>{block.items.filter((i) => i.checked).length} / {block.items.length} marcados</Text>
        {(allItems ? block.items : block.items.slice(0, 5)).map((item) => <Pressable key={item.id}
          accessibilityRole="checkbox" accessibilityLabel={item.label} accessibilityState={{ checked: item.checked }}
          onPress={() => onChange((b) => ({ ...b, items: b.items.map((i) => i.id === item.id ? { ...i, checked: !i.checked } : i) }))}
          style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Icon name={item.checked ? "checkbox" : "square-outline"} size={24} color={item.checked ? colors.accent : colors.muted} />
          <Text style={[s.text, { flex: 1 }, item.checked && { color: colors.muted, textDecorationLine: "line-through" }]}>{item.label}</Text>
        </Pressable>)}
        {block.items.length > 5 && <Button title={allItems ? "Mostrar menos" : `Ver todos (${block.items.length})`} quiet onPress={() => setAllItems(!allItems)} />}
      </>}
      {block.type === "graph" && <BarGraph block={block} attributes={attributes} />}
    </>}
    {menu && <View style={s.wrap}>
      <Button title="Editar" quiet onPress={onEdit} />
      <Button title="Subir" icon="arrow-up-outline" quiet disabled={first} onPress={() => onMove(-1)} />
      <Button title="Descer" icon="arrow-down-outline" quiet disabled={last} onPress={() => onMove(1)} />
      <Button title="Excluir" quiet danger onPress={onDelete} />
    </View>}
  </Card>;
}

export function DashboardBlocks() {
  const { data, update } = useDeck();
  const { s } = useTheme();
  const [screen, setScreen] = useState(null);
  const [draft, setDraft] = useState(null);
  const blocks = data.blocks || [];
  const close = () => { setScreen(null); setDraft(null); };
  const edit = (block) => { setDraft(block); setScreen("edit"); };
  const change = (id, updater) => update((sheet) => ({ ...sheet, blocks: (sheet.blocks || []).map((block) => block.id === id ? updater(block) : block) }));
  return <>
    <View style={s.row}><Text style={s.heading}>Meus blocos</Text><Button title="Adicionar" icon="add-outline" quiet disabled={blocks.length >= 50} onPress={() => setScreen("choose")} /></View>
    {!blocks.length && <Text style={s.muted}>Monte sua ficha com contadores, textos, relógios e outros blocos.</Text>}
    {blocks.map((block, index) => <BlockCard key={block.id} block={block} attributes={data.attributes} first={index === 0} last={index === blocks.length - 1}
      onChange={(updater) => change(block.id, updater)} onEdit={() => edit(block)}
      onDelete={() => { setDraft(block); setScreen("delete"); }}
      onMove={(direction) => update((sheet) => ({ ...sheet, blocks: moveBlock(sheet.blocks || [], block.id, direction) }))} />)}
    <Editor title={screen === "choose" ? "Adicionar bloco" : screen === "delete" ? "Excluir bloco?" : "Seu bloco"} visible={!!screen} onClose={close}>
      {screen === "choose" && blockTypes.map((type) => <View key={type.type} style={{ gap: 6 }}>
        <Button title={type.name} icon={type.icon} quiet onPress={() => edit(newBlock(type.type, uid))} />
        <Text style={s.muted}>{type.hint}</Text>
      </View>)}
      {screen === "edit" && draft && <BlockForm key={draft.id} block={draft} onSave={(block) => {
        update((sheet) => ({ ...sheet, blocks: (sheet.blocks || []).some((b) => b.id === block.id)
          ? sheet.blocks.map((b) => b.id === block.id ? block : b) : [...(sheet.blocks || []), block] }));
        close();
      }} />}
      {screen === "delete" && draft && <>
        <Text style={s.text}>Excluir o bloco “{draft.name}” e seus valores? Os outros campos da ficha serão mantidos.</Text>
        <Button title="Excluir bloco" danger quiet onPress={() => { update((sheet) => ({ ...sheet, blocks: (sheet.blocks || []).filter((b) => b.id !== draft.id) })); close(); }} />
        <Button title="Cancelar" quiet onPress={close} />
      </>}
    </Editor>
  </>;
}

