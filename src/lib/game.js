export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export const clamp = (value, max) => Math.max(0, Math.min(max, value));
export function rollDice(expression, random = Math.random) {
  const match = /^(\d{1,3})d(\d{1,4})([+-]\d{1,4})?$/i.exec(
    expression.replace(/\s/g, ""),
  );
  if (!match) throw new Error("Use uma fórmula como 1d20, 2d6+3 ou 4d8-2.");
  const [, countText, sidesText, modifierText] = match;
  const count = Number(countText),
    sides = Number(sidesText),
    modifier = Number(modifierText || 0);
  if (count < 1 || count > 100 || sides < 2 || sides > 1000)
    throw new Error("Use 1 a 100 dados, com 2 a 1000 faces.");
  const rolls = Array.from(
    { length: count },
    () => Math.floor(random() * sides) + 1,
  );
  return {
    id: uid(),
    expression: `${count}d${sides}${modifier ? `${modifier > 0 ? "+" : ""}${modifier}` : ""}`,
    rolls,
    modifier,
    total: rolls.reduce((a, b) => a + b, modifier),
    date: new Date().toISOString(),
  };
}
export function legacyState() {
  return {
    version: 1,
    character: {
      name: "Seu aventureiro",
      subtitle: "Uma nova história começa aqui",
      system: "Sistema livre",
    },
    attributes: [
      { id: uid(), name: "Corpo", value: 2 },
      { id: uid(), name: "Mente", value: 3 },
      { id: uid(), name: "Espírito", value: 1 },
    ],
    resources: [
      { id: uid(), name: "Vitalidade", current: 18, max: 20 },
      { id: uid(), name: "Energia", current: 6, max: 10 },
    ],
    notebooks: [{ id: "first-notebook", name: "Minha campanha" }],
    notes: [],
    history: [],
  };
}
export function validLegacyState(s) {
  const str = (v) => typeof v === "string";
  const rows = (v, check) =>
    Array.isArray(v) && v.every((x) => x && str(x.id) && check(x));
  return (
    s?.version === 1 &&
    validRecipes(s.recipes) &&
    s.character &&
    ["name", "subtitle", "system"].every((k) => str(s.character[k])) &&
    rows(s.attributes, (x) => str(x.name) && Number.isFinite(x.value)) &&
    rows(
      s.resources,
      (x) =>
        str(x.name) &&
        Number.isFinite(x.max) &&
        x.max > 0 &&
        Number.isFinite(x.current) &&
        x.current >= 0 &&
        x.current <= x.max,
    ) &&
    rows(s.notebooks, (x) => str(x.name)) &&
    rows(
      s.notes,
      (x) =>
        str(x.title) &&
        str(x.body) &&
        str(x.updatedAt) &&
        s.notebooks.some((n) => n.id === x.notebookId),
    ) &&
    rows(
      s.history,
      (x) =>
        str(x.expression) &&
        str(x.date) &&
        Number.isFinite(x.total) &&
        Number.isFinite(x.modifier) &&
        Array.isArray(x.rolls) &&
        x.rolls.every(Number.isFinite),
    )
  );
}

// Recipes are data, never executable expressions.
export function newRecipe() {
  return { id: uid(), name: "", count: 1, sides: 20, countAttributes: [], modifier: 0, modifierAttributes: [], mode: "sum", keep: 1, threshold: 5, target: null, comparison: "gte" };
}
export function validRecipe(r) {
  const integer = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
  const refs = (v) => Array.isArray(v) && v.length <= 2 && v.every((id) => typeof id === "string") && new Set(v).size === v.length;
  return !!r && typeof r.id === "string" && typeof r.name === "string" && !!r.name.trim() && r.name.length <= 60 && integer(r.count, 0, 100) && integer(r.sides, 2, 1000) && refs(r.countAttributes) && integer(r.modifier, -99999, 99999) && refs(r.modifierAttributes) && ["sum", "highest", "lowest", "successes"].includes(r.mode) && integer(r.keep, 1, 100) && integer(r.threshold, 1, r.sides) && (r.target === null || integer(r.target, -99999, 99999)) && ["gte", "lte"].includes(r.comparison);
}
export function validRecipes(recipes) {
  return recipes === undefined || (Array.isArray(recipes) && recipes.every(validRecipe) && new Set(recipes.map((r) => r.id)).size === recipes.length);
}
export function resolveRecipe(recipe, attributes) {
  if (!validRecipe(recipe)) throw new Error("Revise os valores da receita. Use números inteiros dentro dos limites indicados.");
  const sum = (ids) => ids.reduce((total, id) => {
    const attribute = attributes.find((a) => a.id === id);
    if (!attribute) throw new Error("Um atributo desta receita foi removido. Edite a receita para escolher outro.");
    if (!Number.isSafeInteger(attribute.value)) throw new Error("O atributo precisa ter um valor inteiro.");
    return total + attribute.value;
  }, 0);
  const count = recipe.count + sum(recipe.countAttributes);
  const modifier = recipe.mode === "successes" ? 0 : recipe.modifier + sum(recipe.modifierAttributes);
  if (!Number.isSafeInteger(count) || count < 1 || count > 100) throw new Error("A quantidade calculada precisa ficar entre 1 e 100 dados.");
  if (Math.abs(modifier) > 99999) throw new Error("O modificador calculado precisa ficar entre −99999 e 99999.");
  if (["highest", "lowest"].includes(recipe.mode) && recipe.keep > count) throw new Error("Não é possível manter mais dados do que a quantidade rolada.");
  return { count, modifier };
}
export function describeRecipe(recipe, attributes) {
  const { count, modifier } = resolveRecipe(recipe, attributes);
  const operation = recipe.mode === "highest" ? ` · manter ${recipe.keep} maior(es)` : recipe.mode === "lowest" ? ` · manter ${recipe.keep} menor(es)` : recipe.mode === "successes" ? ` · sucesso por dado ≥ ${recipe.threshold}` : " · somar";
  return `${count}d${recipe.sides}${modifier ? `${modifier > 0 ? "+" : ""}${modifier}` : ""}${operation}${recipe.target !== null ? ` · alvo ${recipe.comparison === "gte" ? "≥" : "≤"} ${recipe.target}` : ""}`;
}
export function rollRecipe(recipe, attributes, random = Math.random) {
  const { count, modifier } = resolveRecipe(recipe, attributes);
  const rolls = Array.from({ length: count }, () => Math.floor(random() * recipe.sides) + 1);
  let indices = rolls.map((_, i) => i);
  if (recipe.mode === "highest" || recipe.mode === "lowest") {
    indices.sort((a, b) => (recipe.mode === "highest" ? rolls[b] - rolls[a] : rolls[a] - rolls[b]) || a - b);
    indices = indices.slice(0, recipe.keep).sort((a, b) => a - b);
  }
  const kept = indices.map((i) => rolls[i]);
  const total = recipe.mode === "successes" ? rolls.filter((r) => r >= recipe.threshold).length : kept.reduce((a, b) => a + b, modifier);
  const outcome = recipe.target === null ? "" : (recipe.comparison === "gte" ? total >= recipe.target : total <= recipe.target) ? "Alvo atingido" : "Alvo não atingido";
  const details = recipe.mode === "successes" ? `Dados: ${rolls.join(", ")} → ${total} sucesso(s) (≥ ${recipe.threshold})` : `Dados: ${rolls.join(", ")}${indices.length < rolls.length ? ` → mantidos: ${kept.join(", ")}` : ""}${modifier ? ` · modificador: ${modifier}` : ""} → ${total}`;
  return { id: uid(), expression: `${count}d${recipe.sides}${modifier ? `${modifier > 0 ? "+" : ""}${modifier}` : ""}`, rolls, modifier, total, date: new Date().toISOString(), recipeId: recipe.id, recipeName: recipe.name, recipeSnapshot: JSON.parse(JSON.stringify(recipe)), details, outcome, successCount: recipe.mode === "successes" };
}
export function cloneRecipes(recipes = [], oldAttributes, nextAttributes) {
  const remap = (ids) => ids.map((id) => {
    const index = oldAttributes.findIndex((a) => a.id === id);
    return index < 0 ? id : nextAttributes[index].id;
  });
  return recipes.map((r) => ({ ...r, id: uid(), countAttributes: remap(r.countAttributes), modifierAttributes: remap(r.modifierAttributes) }));
}

