const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const url = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const read = (name) => fs.readFileSync(path.join(__dirname, `../src/lib/${name}.js`), "utf8");
const blocksUrl = url(read("dashboardBlocks"));
const gameUrl = url(read("game"));
const blocks = import(blocksUrl);
const characters = import(url(read("characters").replace(/(['"])\.\/game\1/, JSON.stringify(gameUrl)).replace(/(['"])\.\/dashboardBlocks\1/, JSON.stringify(blocksUrl))));
let nextId = 0;
const id = () => `block-test-${++nextId}`;
async function example(type) {
  const { newBlock } = await blocks;
  const block = { ...newBlock(type, id), name: `My ${type}` };
  if (type === "checklist") block.items[0].label = "Ready";
  if (type === "graph") block.points[0].label = "Session 1";
  return block;
}

test("all six block types survive deck persistence and keep independent characters", async () => {
  const { blockTypes, validBlock } = await blocks;
  const { initialState, createCharacter, builtinPresets, validState, migrateState, updateCharacter } = await characters;
  const deck = initialState();
  deck.characters[0].blocks = await Promise.all(blockTypes.map((type) => example(type.type)));
  const second = createCharacter("Second", "Player", builtinPresets()[0]);
  deck.characters.push(second);
  const original = JSON.stringify(deck);
  const changed = updateCharacter(deck, deck.activeCharacterId, (sheet) => ({ ...sheet, blocks: sheet.blocks.map((block) => block.type === "text" ? { ...block, body: "My personal notes" } : block) }));
  assert.equal(JSON.stringify(deck), original);
  assert.deepEqual(changed.characters[1].blocks, []);
  const restored = JSON.parse(JSON.stringify(changed));
  assert.equal(validState(restored), true);
  assert.equal(migrateState(restored), restored);
  assert.equal(restored.characters[0].blocks.every(validBlock), true);
  assert.equal(restored.characters[0].blocks.find((block) => block.type === "text").body, "My personal notes");
});

test("counters respect signed bounds and custom increments without mutating input", async () => {
  const { adjustBlock } = await blocks;
  const counter = { ...await example("counter"), min: -3, max: 4, value: 3, step: 2 };
  assert.equal(adjustBlock(counter, 1).value, 4);
  assert.equal(adjustBlock({ ...counter, value: -2 }, -1).value, -3);
  assert.equal(adjustBlock(counter, -1).value, 1);
  assert.equal(counter.value, 3);
});

test("clock segments and progress values cannot exceed their bounds", async () => {
  const { adjustBlock, validBlock } = await blocks;
  for (const type of ["clock", "progress"]) {
    const block = await example(type);
    assert.equal(adjustBlock(block, -1).current, 0);
    assert.equal(adjustBlock({ ...block, current: block.max }, 1).current, block.max);
    assert.equal(adjustBlock(block, 1).current, 1);
    assert.equal(validBlock({ ...block, current: block.max + 1 }), false);
    assert.equal(validBlock({ ...block, max: 0 }), false);
  }
  assert.equal(validBlock({ ...await example("clock"), max: 7 }), false);
});

test("reordering keeps adjacent values and nested data intact, with safe boundaries", async () => {
  const { moveBlock } = await blocks;
  const list = [await example("counter"), await example("checklist"), await example("text")];
  const reordered = moveBlock(list, list[1].id, -1);
  assert.equal(reordered[0], list[1]);
  assert.equal(reordered[1], list[0]);
  assert.equal(list[1].type, "checklist");
  assert.equal(moveBlock(list, list[0].id, -1), list);
  assert.equal(moveBlock(list, list.at(-1).id, 1), list);
  assert.equal(moveBlock(list, "missing", -1), list);
});

test("preset copies deeply isolate checkbox values, graph points, collapse state and ids", async () => {
  const { builtinPresets, createCharacter, applyPreset, validPreset } = await characters;
  const preset = { ...builtinPresets()[0], blocks: [await example("checklist"), await example("graph")] };
  preset.blocks[0].collapsed = true;
  const snapshot = JSON.stringify(preset);
  const first = createCharacter("A", "", preset);
  const second = createCharacter("B", "", preset);
  first.blocks[0].items[0].checked = true;
  first.blocks[1].points[0].value = 9;
  assert.equal(JSON.stringify(preset), snapshot);
  assert.equal(second.blocks[0].items[0].checked, false);
  assert.equal(second.blocks[1].points[0].value, 0);
  assert.equal(second.blocks[0].collapsed, true);
  assert.notEqual(first.blocks[0].id, second.blocks[0].id);
  assert.notEqual(first.blocks[0].items[0].id, second.blocks[0].items[0].id);
  assert.notEqual(first.blocks[1].points[0].id, second.blocks[1].points[0].id);
  const applied = applyPreset(first, preset);
  assert.equal(applied.blocks[0].items[0].checked, false);
  assert.equal(applied.notes, first.notes);
  assert.equal(applied.history, first.history);
  assert.equal(validPreset(preset), true);
});

test("bar graphs normalize signed values and update directly from attributes", async () => {
  const { graphRows } = await blocks;
  const graph = { ...await example("graph"), points: [{ id: "a", label: "A", value: -10 }, { id: "b", label: "B", value: 5 }, { id: "z", label: "Zero", value: 0 }] };
  assert.deepEqual(graphRows(graph, []).map((point) => point.percent), [100, 50, 0]);
  const auto = { ...graph, source: "attributes" };
  assert.deepEqual(graphRows(auto, []), []);
  assert.equal(graphRows(auto, [{ id: "x", name: "Strength", value: 0 }])[0].percent, 0);
  const attrs = [{ id: "x", name: "Strength", value: 2 }, { id: "y", name: "Mind", value: 4 }];
  assert.equal(graphRows(auto, attrs)[0].percent, 50);
  attrs[0].value = 8;
  assert.equal(graphRows(auto, attrs)[1].percent, 50);
});

test("older decks keep loading while corrupt or excessive blocks are rejected", async () => {
  const { validBlocks, validBlock } = await blocks;
  const { initialState, migrateState, validState } = await characters;
  const old = initialState();
  delete old.characters[0].blocks;
  assert.equal(migrateState(old), old);
  assert.equal(validBlocks(undefined), true);
  assert.equal(validBlocks(null), false);
  const base = await example("counter");
  for (const change of [{ value: NaN }, { step: 0 }, { min: 5, max: 2 }, { type: "script" }, { name: " " }, { collapsed: "yes" }]) assert.equal(validBlock({ ...base, ...change }), false);
  assert.equal(validBlocks([base, base]), false);
  assert.equal(validBlocks(Array.from({ length: 51 }, () => ({ ...base, id: id() }))), false);
  const checklist = await example("checklist");
  assert.equal(validBlock({ ...checklist, items: [...checklist.items, checklist.items[0]] }), false);
  assert.equal(validBlock({ ...await example("text"), body: "a".repeat(5001) }), false);
  old.characters[0].blocks = [{ ...base, value: "oops" }];
  assert.equal(!!validState(old), false);
  assert.throws(() => migrateState(old));
});
