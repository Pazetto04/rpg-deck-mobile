// Portable, system-agnostic dashboard data. Missing blocks remain valid for older decks.
export const blockTypes = [
  { type: "counter", name: "Contador", icon: "add-circle-outline", hint: "Moedas, cargas ou pontos" },
  { type: "text", name: "Texto", icon: "document-text-outline", hint: "Descrição, lembretes ou regras" },
  { type: "checklist", name: "Checklist", icon: "checkbox-outline", hint: "Tarefas e caixas de seleção" },
  { type: "clock", name: "Relógio", icon: "time-outline", hint: "Progresso em segmentos" },
  { type: "progress", name: "Barra de progresso", icon: "stats-chart-outline", hint: "Experiência, objetivos ou projetos" },
  { type: "graph", name: "Gráfico", icon: "bar-chart-outline", hint: "Atributos ou valores personalizados" },
];
export function newBlock(type, makeId) {
  const base = { id: makeId(), type, name: "", collapsed: false };
  switch (type) {
    case "counter": return { ...base, value: 0, min: 0, max: 99999, step: 1 };
    case "text": return { ...base, body: "" };
    case "checklist": return { ...base, items: [{ id: makeId(), label: "", checked: false }] };
    case "clock": return { ...base, current: 0, max: 6 };
    case "progress": return { ...base, current: 0, max: 100 };
    case "graph": return { ...base, source: "manual", points: [{ id: makeId(), label: "", value: 0 }] };
    default: throw new Error("Tipo de bloco inválido.");
  }
}
const integer = (value, min = -99999, max = 99999) => Number.isSafeInteger(value) && value >= min && value <= max;
const text = (value, max, required = false) => typeof value === "string" && value.length <= max && (!required || !!value.trim());
const rows = (items, max, valid) => Array.isArray(items) && items.length <= max && new Set(items.map((item) => item?.id)).size === items.length && items.every((item) => item && text(item.id, 100, true) && valid(item));
export function validBlock(block) {
  if (!block || !text(block.id, 100, true) || !text(block.name, 60, true) || typeof block.collapsed !== "boolean") return false;
  switch (block.type) {
    case "counter": return integer(block.min) && integer(block.max) && block.min <= block.max && integer(block.value, block.min, block.max) && integer(block.step, 1);
    case "text": return text(block.body, 5000);
    case "checklist": return rows(block.items, 30, (item) => text(item.label, 100, true) && typeof item.checked === "boolean");
    case "clock": return [4, 6, 8, 10, 12].includes(block.max) && integer(block.current, 0, block.max);
    case "progress": return integer(block.max, 1) && integer(block.current, 0, block.max);
    case "graph": return ["manual", "attributes"].includes(block.source) && rows(block.points, 12, (point) => text(point.label, 60, true) && integer(point.value));
    default: return false;
  }
}
export function validBlocks(blocks) {
  return blocks === undefined || rows(blocks, 50, validBlock);
}
export function cloneBlocks(blocks = [], makeId) {
  return blocks.map((block) => {
    const copy = { ...block, id: makeId() };
    if (block.type === "checklist") copy.items = block.items.map((item) => ({ ...item, id: makeId() }));
    if (block.type === "graph") copy.points = block.points.map((point) => ({ ...point, id: makeId() }));
    return copy;
  });
}
export function adjustBlock(block, direction) {
  if (block.type === "counter") return { ...block, value: Math.max(block.min, Math.min(block.max, block.value + direction * block.step)) };
  if (block.type === "clock" || block.type === "progress") return { ...block, current: Math.max(0, Math.min(block.max, block.current + direction)) };
  return block;
}
export function moveBlock(blocks, id, direction) {
  const index = blocks.findIndex((block) => block.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= blocks.length) return blocks;
  const result = [...blocks];
  [result[index], result[next]] = [result[next], result[index]];
  return result;
}
export function graphRows(block, attributes) {
  const values = block.source === "attributes" ? attributes.map((a) => ({ id: a.id, label: a.name, value: a.value })) : block.points;
  const scale = Math.max(1, ...values.map((point) => Math.abs(point.value)));
  return values.map((point) => ({ ...point, percent: Math.abs(point.value) / scale * 100 }));
}
