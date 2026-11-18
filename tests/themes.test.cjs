const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(
  path.join(__dirname, "../src/lib/themes.js"),
  "utf8",
);
const modulePromise = import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);
const luminance = (hex) => {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((value) => parseInt(value, 16) / 255)
    .map((value) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
};
const contrast = (a, b) => {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
};
test("saved theme ids round-trip and unavailable themes fall back to Default", async () => {
  const { themes, resolveTheme } = await modulePromise;
  assert.equal(new Set(themes.map((t) => t.id)).size, themes.length);
  for (const theme of themes)
    assert.equal(resolveTheme(JSON.parse(JSON.stringify(theme.id))), theme);
  for (const invalid of [null, undefined, "", "removed-theme", "{}"])
    assert.equal(resolveTheme(invalid).id, "default");
  for (const id of [
    "default",
    "infernal",
    "blood",
    "divine",
    "ocean",
    "woods",
    "vacum",
    "frost",
    "parchment",
  ])
    assert.equal(resolveTheme(id).id, id);
});
test("theme text and primary buttons retain readable contrast on their surfaces", async () => {
  const { themes } = await modulePromise;
  for (const { name, colors } of themes) {
    for (const foreground of ["text", "muted", "accent"])
      for (const background of ["bg", "panel", "hero"]) {
        assert.ok(
          contrast(colors[foreground], colors[background]) >= 4.5,
          `${name}: ${foreground} on ${background} needs readable contrast`,
        );
      }
    assert.ok(
      contrast(colors.onAccent, colors.accent) >= 4.5,
      `${name}: primary button text`,
    );
    assert.ok(
      contrast(colors.red, colors.panel) >= 4.5,
      `${name}: error messages`,
    );
  }
});
