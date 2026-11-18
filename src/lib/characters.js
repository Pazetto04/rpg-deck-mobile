import { validBlocks, cloneBlocks } from "./dashboardBlocks";
import { uid, legacyState, validLegacyState, validRecipes, cloneRecipes } from "./game";

const attributes = (names) =>
  names.map((name) => ({ id: uid(), name, value: 10 }));
export function builtinPresets() {
  const free = legacyState();
  return [
    {
      id: "free",
      name: "Sistema livre",
      builtin: true,
      description: "Um ponto de partida para qualquer mesa.",
      attributes: free.attributes,
      resources: free.resources,
    },
    {
      id: "dnd5e",
      name: "D&D 5e",
      builtin: true,
      description:
        "Seis habilidades, modificadores e os principais recursos. Ajuste vida e dados de vida à sua classe e nível.",
      attributes: [
        ...attributes([
          "Força",
          "Destreza",
          "Constituição",
          "Inteligência",
          "Sabedoria",
          "Carisma",
        ]),
        { id: uid(), name: "Classe de Armadura", value: 10 },
        { id: uid(), name: "Iniciativa", value: 0 },
        { id: uid(), name: "Proficiência", value: 2 },
        { id: uid(), name: "Deslocamento (m)", value: 9 },
      ],
      resources: [
        { id: uid(), name: "Pontos de Vida", current: 10, max: 10 },
        { id: uid(), name: "Dados de Vida", current: 1, max: 1 },
        { id: uid(), name: "Inspiração", current: 0, max: 1 },
      ],
    },
  ];
}
export function cloneFields(fields) {
  return fields.map((field) => ({ ...field, id: uid() }));
}
export function createCharacter(name, playerName, preset) {
  const sheet = legacyState();
  delete sheet.version;
  const nextAttributes = cloneFields(preset.attributes);
  return {
    ...sheet,
    id: uid(),
    character: {
      name,
      playerName,
      subtitle: "",
      system: preset.name,
      photoKey: null,
    },
    presetId: preset.id,
    attributes: nextAttributes,
    recipes: cloneRecipes(preset.recipes, preset.attributes, nextAttributes),
    blocks: cloneBlocks(preset.blocks, uid),
    resources: cloneFields(preset.resources),
    notebooks: [{ id: uid(), name: "Minha campanha" }],
  };
}
export function initialState() {
  const presets = builtinPresets();
  const character = createCharacter("Seu aventureiro", "", presets[0]);
  character.character.subtitle = "Uma nova história começa aqui";
  return {
    version: 2,
    activeCharacterId: character.id,
    characters: [character],
    presets: [],
  };
}
const rows = (items, check) =>
  Array.isArray(items) &&
  new Set(items.map((x) => x?.id)).size === items.length &&
  items.every((x) => x && typeof x.id === "string" && check(x));
export function validPreset(p) {
  return (
    p &&
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    p.name.trim().length > 0 &&
    typeof p.description === "string" &&
    validRecipes(p.recipes) &&
    validBlocks(p.blocks) &&
    rows(
      p.attributes,
      (x) =>
        typeof x.name === "string" &&
        Number.isSafeInteger(x.value) &&
        Math.abs(x.value) <= 99999,
    ) &&
    rows(
      p.resources,
      (x) =>
        typeof x.name === "string" &&
        Number.isSafeInteger(x.max) &&
        x.max > 0 &&
        x.max <= 99999 &&
        Number.isSafeInteger(x.current) &&
        x.current >= 0 &&
        x.current <= x.max,
    )
  );
}
export function validState(s) {
  return (
    s?.version === 2 &&
    rows(
      s.characters,
      (sheet) =>
        validLegacyState({ ...sheet, version: 1 }) &&
        validBlocks(sheet.blocks) &&
        typeof sheet.character.playerName === "string" &&
        (sheet.character.photoKey === null ||
          (typeof sheet.character.photoKey === "string" &&
            sheet.character.photoKey.startsWith("@rpg-deck/photo/"))) &&
        typeof sheet.presetId === "string",
    ) &&
    (s.characters.length === 0
      ? s.activeCharacterId === null
      : s.characters.some((c) => c.id === s.activeCharacterId)) &&
    rows(s.presets, validPreset)
  );
}
export function migrateState(saved) {
  if (validState(saved)) return saved;
  if (!validLegacyState(saved) || !validBlocks(saved.blocks)) throw new Error("Invalid saved deck");
  const { version, ...sheet } = saved;
  const id = uid();
  return {
    version: 2,
    activeCharacterId: id,
    presets: [],
    characters: [
      {
        ...sheet,
        id,
        presetId: "free",
        character: { ...sheet.character, playerName: "", photoKey: null },
      },
    ],
  };
}
export function updateCharacter(deck, id, update) {
  return {
    ...deck,
    characters: deck.characters.map((c) => (c.id === id ? update(c) : c)),
  };
}
export function emptyCharacters(deck) {
  return { ...deck, characters: [], activeCharacterId: null };
}
export function clearCustomPresets(deck) {
  return { ...deck, presets: [] };
}
export function applyPreset(sheet, preset) {
  const nextAttributes = cloneFields(preset.attributes);
  return {
    ...sheet,
    presetId: preset.id,
    character: { ...sheet.character, system: preset.name },
    attributes: nextAttributes,
    recipes: cloneRecipes(preset.recipes, preset.attributes, nextAttributes),
    blocks: cloneBlocks(preset.blocks, uid),
    resources: cloneFields(preset.resources),
  };
}
export function retiredPortraitKeys(previous, next) {
  const retained = new Set(
    next.characters.map((c) => c.character.photoKey).filter(Boolean),
  );
  return [
    ...new Set(
      previous?.characters.map((c) => c.character.photoKey).filter(Boolean) ||
        [],
    ),
  ].filter((key) => !retained.has(key));
}
export const abilityNames = [
  "Força",
  "Destreza",
  "Constituição",
  "Inteligência",
  "Sabedoria",
  "Carisma",
];
export const abilityModifier = (score) => Math.floor((score - 10) / 2);

// x/y are source-image positions (0…1), independent of preview size.
export function cropRect(width, height, zoom, x, y) {
  if (
    ![width, height, zoom, x, y].every(Number.isFinite) ||
    width < 1 ||
    height < 1
  )
    throw new Error("Invalid crop");
  const size = Math.max(
    1,
    Math.floor(Math.min(width, height) / Math.max(1, Math.min(4, zoom))),
  );
  return {
    originX: Math.round((width - size) * Math.max(0, Math.min(1, x))),
    originY: Math.round((height - size) * Math.max(0, Math.min(1, y))),
    width: size,
    height: size,
  };
}


