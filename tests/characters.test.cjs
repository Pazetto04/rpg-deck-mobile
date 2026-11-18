const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const asModule = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const gameUrl = asModule(
  fs.readFileSync(path.join(__dirname, "../src/lib/game.js"), "utf8"),
);
const characters = import(
  asModule(
    fs
      .readFileSync(path.join(__dirname, "../src/lib/characters.js"), "utf8")
      .replace(/(['"])\.\/game\1/, JSON.stringify(gameUrl)).replace(/(['"])\.\/dashboardBlocks\1/, JSON.stringify(`data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../src/lib/dashboardBlocks.js'), 'utf8')).toString('base64')}`)),
  )
);

test("legacy data migrates without losing the existing dashboard, notebooks or history", async () => {
  const { migrateState, validState } = await characters;
  const { legacyState, rollDice } = await import(gameUrl);
  const original = legacyState();
  original.character.name = "Original hero";
  original.history = [rollDice("2d6+3")];
  original.notes = [
    {
      id: "n",
      notebookId: original.notebooks[0].id,
      title: "Keep me",
      body: "Campaign history",
      updatedAt: new Date().toISOString(),
    },
  ];
  const snapshot = JSON.stringify(original);
  const result = migrateState(original);
  assert.equal(validState(result), true);
  assert.equal(result.characters[0].character.name, "Original hero");
  for (const key of [
    "attributes",
    "resources",
    "notebooks",
    "notes",
    "history",
  ])
    assert.deepEqual(result.characters[0][key], original[key]);
  assert.equal(JSON.stringify(original), snapshot);
  assert.equal(migrateState(result), result);
});
test("characters and preset fields remain independent through edits and reloads", async () => {
  const {
    initialState,
    builtinPresets,
    createCharacter,
    updateCharacter,
    validState,
  } = await characters;
  const deck = initialState();
  const preset = builtinPresets()[1];
  const second = createCharacter("Second", "Player B", preset);
  deck.characters.push(second);
  const changed = updateCharacter(deck, second.id, (sheet) => ({
    ...sheet,
    resources: sheet.resources.map((r, i) => (i ? r : { ...r, current: 2 })),
  }));
  assert.equal(changed.characters[0], deck.characters[0]);
  assert.equal(changed.characters[1].resources[0].current, 2);
  assert.equal(deck.characters[1].resources[0].current, 10);
  assert.equal(preset.resources[0].current, 10);
  assert.notEqual(second.attributes[0].id, preset.attributes[0].id);
  assert.notEqual(second.attributes[0], preset.attributes[0]);
  changed.activeCharacterId = second.id;
  assert.equal(validState(JSON.parse(JSON.stringify(changed))), true);
});
test("preset application replaces only dashboard fields and retains profile, notes and rolls", async () => {
  const { initialState, applyPreset, builtinPresets, validPreset } =
    await characters;
  const original = initialState().characters[0];
  original.character.photoKey = "@rpg-deck/photo/test";
  const preset = builtinPresets()[1];
  const result = applyPreset(original, preset);
  assert.equal(validPreset(preset), true);
  assert.equal(result.character.name, original.character.name);
  assert.equal(result.character.photoKey, original.character.photoKey);
  assert.equal(result.notes, original.notes);
  assert.equal(result.history, original.history);
  assert.equal(result.attributes.length, 10);
  assert.equal(result.presetId, "dnd5e");
});
test("invalid decks and presets are rejected instead of silently resetting saved data", async () => {
  const {
    initialState,
    validState,
    migrateState,
    validPreset,
    builtinPresets,
  } = await characters;
  const state = initialState();
  assert.equal(!!validState({ ...state, activeCharacterId: "missing" }), false);
  assert.equal(!!validState({ ...state, characters: [] }), false);
  assert.equal(
    !!validState({
      ...state,
      characters: [state.characters[0], state.characters[0]],
    }),
    false,
  );
  assert.throws(() => migrateState({ version: 42 }));
  assert.equal(
    !!validPreset({
      ...builtinPresets()[0],
      resources: [{ id: "r", name: "HP", current: 12, max: 10 }],
    }),
    false,
  );
});
test("crop rectangles stay square and inside source bounds for portrait and landscape images", async () => {
  const { cropRect } = await characters;
  for (const [width, height] of [
    [1600, 900],
    [700, 1400],
    [512, 512],
    [1, 1],
  ]) {
    for (const zoom of [1, 1.25, 2, 4])
      for (const x of [-1, 0, 0.5, 1, 2])
        for (const y of [-1, 0, 0.5, 1, 2]) {
          const rect = cropRect(width, height, zoom, x, y);
          assert.equal(rect.width, rect.height);
          assert.ok(rect.originX >= 0 && rect.originY >= 0);
          assert.ok(
            rect.originX + rect.width <= width &&
              rect.originY + rect.height <= height,
          );
        }
  }
  assert.deepEqual(cropRect(1200, 800, 1, 0.5, 0.5), {
    originX: 200,
    originY: 0,
    width: 800,
    height: 800,
  });
  assert.throws(() => cropRect(NaN, 20, 1, 0.5, 0.5));
});
test("D&D ability modifiers follow score rounding", async () => {
  const { abilityModifier } = await characters;
  for (const [score, modifier] of [
    [1, -5],
    [8, -1],
    [10, 0],
    [11, 0],
    [16, 3],
    [20, 5],
  ])
    assert.equal(abilityModifier(score), modifier);
});
test("photo cleanup retires only previously saved images with no remaining character references", async () => {
  const { retiredPortraitKeys, initialState } = await characters;
  const before = initialState();
  before.characters[0].character.photoKey = "@rpg-deck/photo/old";
  const after = JSON.parse(JSON.stringify(before));
  after.characters[0].character.photoKey = "@rpg-deck/photo/new";
  assert.deepEqual(retiredPortraitKeys(before, after), ["@rpg-deck/photo/old"]);
  after.characters.push(before.characters[0]);
  assert.deepEqual(retiredPortraitKeys(before, after), []);
  assert.deepEqual(retiredPortraitKeys(null, after), []);
});
