const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync(
  require("node:path").join(__dirname, "../src/lib/game.js"),
  "utf8",
);
const game = import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);
test("dice obey bounds, add modifiers and normalize formulas", async () => {
  const { rollDice } = await game;
  assert.deepEqual(rollDice(" 2D6 + 3 ", () => 0).rolls, [1, 1]);
  assert.equal(rollDice("2d6+3", () => 0).total, 5);
  assert.equal(rollDice("2d6-2", () => 0.999999).total, 10);
  assert.equal(rollDice("100d1000", () => 0.999999).total, 100000);
  assert.equal(rollDice("1d20", () => 0.5).expression, "1d20");
});
test("invalid and excessive dice expressions are rejected", async () => {
  const { rollDice } = await game;
  for (const formula of [
    "0d20",
    "101d6",
    "1d1",
    "1d1001",
    "NaN",
    "1d6+2d4",
    "1d6;alert(1)",
    "1.5d6",
    "-1d20",
  ])
    assert.throws(() => rollDice(formula));
});
test("resource changes clamp to permitted bounds", async () => {
  const { clamp } = await game;
  assert.equal(clamp(-1, 20), 0);
  assert.equal(clamp(21, 20), 20);
  assert.equal(clamp(7, 20), 7);
});
test("saved state validates a JSON round trip and rejects corrupt data", async () => {
  const { legacyState: initialState, validLegacyState: validState } =
    await game;
  const original = initialState();
  assert.equal(validState(JSON.parse(JSON.stringify(original))), true);
  for (const state of [
    null,
    {},
    { ...original, version: 2 },
    { ...original, resources: [{ id: "a", name: "HP", current: 30, max: 20 }] },
    {
      ...original,
      notes: [
        {
          id: "a",
          title: "Lost",
          body: "",
          notebookId: "missing",
          updatedAt: "",
        },
      ],
    },
    {
      ...original,
      history: [
        {
          id: "a",
          expression: "1d20",
          date: "",
          total: 10,
          modifier: 0,
          rolls: ["bad"],
        },
      ],
    },
  ])
    assert.equal(!!validState(state), false);
});
