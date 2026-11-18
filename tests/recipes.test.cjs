const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const moduleUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const gameUrl = moduleUrl(fs.readFileSync(path.join(__dirname, "../src/lib/game.js"), "utf8"));
const game = import(gameUrl);
const characters = import(moduleUrl(fs.readFileSync(path.join(__dirname, "../src/lib/characters.js"), "utf8").replace(/(['"])\.\/game\1/, JSON.stringify(gameUrl)).replace(/(['"])\.\/dashboardBlocks\1/, JSON.stringify(`data:text/javascript;base64,${Buffer.from(fs.readFileSync(path.join(__dirname, '../src/lib/dashboardBlocks.js'), 'utf8')).toString('base64')}`))));
const randomValues = (values, sides) => { let i = 0; return () => (values[i++] - 0.5) / sides; };
async function recipe(overrides = {}) { const { newRecipe } = await game; return { ...newRecipe(), name: "Test", ...overrides }; }

test("keep highest/lowest handles ties without discarding extra dice", async () => {
  const { rollRecipe } = await game;
  const high = await recipe({ count: 4, sides: 6, mode: "highest", keep: 3 });
  const result = rollRecipe(high, [], randomValues([6, 1, 6, 4], 6));
  assert.equal(result.total, 16);
  assert.deepEqual(result.rolls, [6, 1, 6, 4]);
  assert.match(result.details, /mantidos: 6, 6, 4/);
  assert.equal(rollRecipe({ ...high, mode: "lowest", keep: 2, modifier: -2 }, [], randomValues([6, 1, 6, 4], 6)).total, 3);
});
test("success pools count individual dice inclusively, including zero successes", async () => {
  const { rollRecipe } = await game;
  const pool = await recipe({ count: 4, sides: 6, mode: "successes", threshold: 5, target: 2 });
  const result = rollRecipe(pool, [], randomValues([4, 5, 6, 1], 6));
  assert.equal(result.total, 2);
  assert.equal(result.outcome, "Alvo atingido");
  assert.equal(result.successCount, true);
  const zero = rollRecipe(pool, [], () => 0);
  assert.equal(zero.total, 0);
  assert.equal(zero.outcome, "Alvo não atingido");
});
test("attribute references recalculate quantity and modifiers on history replay", async () => {
  const { rollRecipe } = await game;
  const r = await recipe({ count: 0, sides: 6, countAttributes: ["int", "skill"], modifierAttributes: ["bonus"] });
  const attrs = [{ id: "int", value: 2 }, { id: "skill", value: 3 }, { id: "bonus", value: -1 }];
  const result = rollRecipe(r, attrs, () => 0);
  assert.equal(result.rolls.length, 5);
  assert.equal(result.total, 4);
  attrs[0].value = 4;
  const repeated = rollRecipe(result.recipeSnapshot, attrs, () => 0);
  assert.equal(repeated.rolls.length, 7);
  assert.equal(repeated.total, 6);
  assert.equal(result.total, 4);
});
test("roll under and roll over targets include equality", async () => {
  const { rollRecipe } = await game;
  const r = await recipe({ sides: 100, target: 50, comparison: "lte" });
  assert.equal(rollRecipe(r, [], randomValues([50], 100)).outcome, "Alvo atingido");
  assert.equal(rollRecipe(r, [], randomValues([51], 100)).outcome, "Alvo não atingido");
  assert.equal(rollRecipe({ ...r, comparison: "gte" }, [], randomValues([50], 100)).outcome, "Alvo atingido");
});
test("invalid recipes and removed attributes fail before rolling", async () => {
  const { rollRecipe, validRecipe } = await game;
  const base = await recipe();
  for (const override of [{ count: 101 }, { count: 1.5 }, { sides: 1 }, { sides: 1001 }, { mode: "execute" }, { name: " " }, { threshold: 21 }, { target: NaN }, { countAttributes: ["a", "a"] }]) {
    assert.equal(validRecipe({ ...base, ...override }), false);
    assert.throws(() => rollRecipe({ ...base, ...override }, [], () => { throw Error("Random should not run"); }));
  }
  for (const override of [{ count: 0 }, { mode: "highest", keep: 2 }, { modifierAttributes: ["missing"] }, { countAttributes: ["huge"] }])
    assert.throws(() => rollRecipe({ ...base, ...override }, [{ id: "huge", value: 100 }], () => { assert.fail("Random must not run"); }));
});
test("presets remap recipe references into independent character attributes", async () => {
  const { builtinPresets, createCharacter, applyPreset, validState, initialState } = await characters;
  const { rollRecipe } = await game;
  const preset = builtinPresets()[0];
  preset.recipes = [await recipe({ modifierAttributes: [preset.attributes[0].id] })];
  const a = createCharacter("A", "Player", preset);
  const b = createCharacter("B", "Player", preset);
  assert.notEqual(a.recipes[0].id, b.recipes[0].id);
  assert.deepEqual(a.recipes[0].modifierAttributes, [a.attributes[0].id]);
  a.attributes[0].value = 8;
  assert.equal(rollRecipe(a.recipes[0], a.attributes, () => 0).total, 9);
  assert.equal(b.attributes[0].value, 2);
  const applied = applyPreset(a, preset);
  assert.deepEqual(applied.recipes[0].modifierAttributes, [applied.attributes[0].id]);
  assert.equal(applied.history, a.history);
  const deck = initialState();
  deck.characters = [a, b]; deck.activeCharacterId = b.id; deck.presets = [preset];
  a.history = [rollRecipe(a.recipes[0], a.attributes, () => 0)];
  const restored = JSON.parse(JSON.stringify(deck));
  assert.equal(validState(restored), true);
  assert.equal(restored.characters[0].recipes[0].name, "Test");
  assert.equal(restored.characters[0].history[0].recipeSnapshot.mode, "sum");
});
test("existing decks hydrate without recipes and malformed recipe data is preserved by rejection", async () => {
  const { initialState, migrateState, validState } = await characters;
  const old = initialState(); delete old.characters[0].recipes;
  assert.equal(migrateState(old), old);
  const broken = JSON.parse(JSON.stringify(old)); broken.characters[0].recipes = [{}];
  assert.equal(!!validState(broken), false);
  assert.throws(() => migrateState(broken));
});
