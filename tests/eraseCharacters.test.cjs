const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const moduleUrl = (text) =>
  `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`;
const read = (name) =>
  fs.readFileSync(path.join(__dirname, `../src/lib/${name}.js`), "utf8");
const gameUrl = moduleUrl(read("game"));
const charactersUrl = moduleUrl(
  read("characters").replace(/(['"])\.\/game\1/, JSON.stringify(gameUrl)).replace(/(['"])\.\/dashboardBlocks\1/, JSON.stringify(`data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../src/lib/dashboardBlocks.js'), 'utf8')).toString('base64')}`)),
);
const eraseUrl = moduleUrl(
  read("eraseCharacters").replace(
    /(['"])\.\/characters\1/,
    JSON.stringify(charactersUrl),
  ),
);
const modules = Promise.all([import(charactersUrl), import(eraseUrl)]);

function fakeStorage(values) {
  const entries = new Map(Object.entries(values));
  const calls = [];
  return {
    entries,
    calls,
    setItem: async (key, value) => {
      calls.push(["write", key]);
      entries.set(key, value);
    },
    getAllKeys: async () => [...entries.keys()],
    multiRemove: async (keys) => {
      calls.push(["remove", ...keys]);
      keys.forEach((key) => entries.delete(key));
    },
  };
}
test("erasure persists a genuinely empty roster, retains presets and survives hydration", async () => {
  const [
    { initialState, builtinPresets, validState, migrateState },
    { DECK_KEY, eraseCharacterData },
  ] = await modules;
  const deck = initialState();
  deck.presets = [
    {
      ...builtinPresets()[0],
      id: "custom",
      name: "Meu sistema",
      builtin: false,
    },
  ];
  const before = JSON.stringify(deck);
  const storage = fakeStorage({
    [DECK_KEY]: before,
    "@rpg-deck/theme/v1": "ocean",
    unrelated: "keep",
  });
  let committed;
  await eraseCharacterData(storage, deck, (empty) => {
    committed = empty;
    storage.calls.push(["commit"]);
  });
  const saved = JSON.parse(storage.entries.get(DECK_KEY));
  assert.deepEqual(saved.characters, []);
  assert.equal(saved.activeCharacterId, null);
  assert.deepEqual(saved.presets, deck.presets);
  assert.equal(validState(saved), true);
  assert.equal(migrateState(saved), saved);
  assert.deepEqual(committed, saved);
  assert.equal(storage.entries.get("@rpg-deck/theme/v1"), "ocean");
  assert.equal(storage.entries.get("unrelated"), "keep");
  assert.equal(JSON.stringify(deck), before);
});
test("portrait and legacy-backup cleanup occurs only after committing the empty deck", async () => {
  const [{ initialState }, { DECK_KEY, eraseCharacterData }] = await modules;
  const storage = fakeStorage({
    "@rpg-deck/photo/used": "photo",
    "@rpg-deck/photo/orphan": "old photo",
    "@rpg-deck/v1-backup": "legacy character",
    "@rpg-deck/theme/v1": "woods",
    "other/photo/keep": "untouched",
  });
  await eraseCharacterData(storage, initialState(), () =>
    storage.calls.push(["commit"]),
  );
  assert.equal(storage.calls[0][0], "write");
  assert.equal(storage.calls[1][0], "commit");
  assert.equal(storage.calls[2][0], "remove");
  assert.deepEqual(
    [...storage.entries.keys()].sort(),
    [DECK_KEY, "@rpg-deck/theme/v1", "other/photo/keep"].sort(),
  );
});
test("a failed deck write never commits the UI or deletes media", async () => {
  const [{ initialState }, { DECK_KEY, eraseCharacterData }] = await modules;
  const deck = initialState();
  const storage = fakeStorage({
    [DECK_KEY]: JSON.stringify(deck),
    "@rpg-deck/photo/original": "keep",
  });
  storage.setItem = async () => {
    throw new Error("Disk full");
  };
  let committed = false;
  await assert.rejects(
    eraseCharacterData(storage, deck, () => {
      committed = true;
    }),
  );
  assert.equal(committed, false);
  assert.deepEqual(JSON.parse(storage.entries.get(DECK_KEY)), deck);
  assert.equal(storage.entries.get("@rpg-deck/photo/original"), "keep");
  assert.equal(storage.calls.length, 0);
});
test("cleanup failure never resurrects characters and can be retried", async () => {
  const [{ initialState, validState }, { DECK_KEY, eraseCharacterData }] =
    await modules;
  const storage = fakeStorage({
    "@rpg-deck/photo/old": "photo",
    "@rpg-deck/v1-backup": "legacy",
  });
  const remove = storage.multiRemove;
  storage.multiRemove = async () => {
    throw new Error("Storage unavailable");
  };
  const result = await eraseCharacterData(storage, initialState());
  assert.equal(result.cleanupFailed, true);
  const saved = JSON.parse(storage.entries.get(DECK_KEY));
  assert.equal(validState(saved), true);
  assert.equal(saved.characters.length, 0);
  storage.multiRemove = remove;
  assert.equal((await eraseCharacterData(storage, saved)).cleanupFailed, false);
  assert.equal(storage.entries.has("@rpg-deck/photo/old"), false);
  assert.equal(storage.entries.has("@rpg-deck/v1-backup"), false);
});

test("clearing custom systems preserves instantiated characters, portraits, notes and theme", async () => {
  const [
    { initialState, builtinPresets, createCharacter, validState },
    { DECK_KEY, clearPresetData },
  ] = await modules;
  const deck = initialState();
  const preset = {
    ...builtinPresets()[0],
    id: "custom-system",
    name: "Meu RPG",
    builtin: false,
  };
  deck.presets.push(preset);
  const character = createCharacter("Aria", "Alex", preset);
  character.character.photoKey = "@rpg-deck/photo/hero";
  character.notes.push({
    id: "note",
    title: "Keep",
    body: "Campaign",
    notebookId: character.notebooks[0].id,
    updatedAt: new Date().toISOString(),
  });
  deck.characters.push(character);
  deck.activeCharacterId = character.id;
  const before = JSON.stringify(deck);
  const storage = fakeStorage({
    [DECK_KEY]: before,
    "@rpg-deck/photo/hero": "photo",
    "@rpg-deck/theme/v1": "divine",
    "@rpg-deck/v1-backup": "legacy",
  });
  const cleared = await clearPresetData(storage, deck);
  assert.deepEqual(cleared.presets, []);
  assert.equal(cleared.characters, deck.characters);
  assert.equal(cleared.activeCharacterId, character.id);
  assert.equal(cleared.characters[1].character.system, "Meu RPG");
  assert.equal(cleared.characters[1].presetId, "custom-system");
  const saved = JSON.parse(storage.entries.get(DECK_KEY));
  assert.equal(validState(saved), true);
  assert.deepEqual(saved.characters, deck.characters);
  assert.equal(storage.entries.get("@rpg-deck/photo/hero"), "photo");
  assert.equal(storage.entries.get("@rpg-deck/theme/v1"), "divine");
  assert.equal(storage.entries.get("@rpg-deck/v1-backup"), "legacy");
  assert.deepEqual(storage.calls, [["write", DECK_KEY]]);
  assert.equal(JSON.stringify(deck), before);
  assert.deepEqual(
    builtinPresets().map((p) => p.id),
    ["free", "dnd5e"],
  );
});

test("custom-system cleanup also works with an empty character roster", async () => {
  const [
    { initialState, emptyCharacters, builtinPresets, migrateState },
    { DECK_KEY, clearPresetData },
  ] = await modules;
  const deck = emptyCharacters(initialState());
  deck.presets.push({ ...builtinPresets()[0], id: "mine", name: "Mine" });
  const storage = fakeStorage({});
  await clearPresetData(storage, deck);
  const saved = JSON.parse(storage.entries.get(DECK_KEY));
  assert.deepEqual(saved.presets, []);
  assert.deepEqual(migrateState(saved).characters, []);
  assert.equal(saved.activeCharacterId, null);
});

test("failed custom-system cleanup keeps the saved presets and characters", async () => {
  const [{ initialState, builtinPresets }, { DECK_KEY, clearPresetData }] =
    await modules;
  const deck = initialState();
  deck.presets.push({ ...builtinPresets()[0], id: "mine", name: "Mine" });
  const before = JSON.stringify(deck);
  const storage = fakeStorage({ [DECK_KEY]: before });
  storage.setItem = async () => {
    throw new Error("Disk full");
  };
  await assert.rejects(clearPresetData(storage, deck));
  assert.equal(storage.entries.get(DECK_KEY), before);
  assert.equal(JSON.stringify(deck), before);
});
