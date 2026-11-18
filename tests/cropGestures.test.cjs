const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(
  path.join(__dirname, "../src/lib/cropGestures.js"),
  "utf8",
);
const gestures = import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);
const image = { width: 1200, height: 800 };
const initial = { zoom: 1, x: 0.5, y: 0.5 };
const touch = (id, x, y) => ({
  id,
  x: x + 30,
  y: y + 100,
  localX: x,
  localY: y,
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≈ ${b}`);

test("one-finger dragging uses viewport scale and stays inside the image", async () => {
  const { cropGesture } = await gestures;
  const start = cropGesture(image, initial, null, [touch(1, 100, 100)], 200);
  const moved = cropGesture(
    image,
    initial,
    start.session,
    [touch(1, 80, 100)],
    200,
  );
  near(moved.crop.x, 0.7);
  near(moved.crop.y, 0.5);
  assert.equal(moved.crop.zoom, 1);
  const edge = cropGesture(
    image,
    moved.crop,
    start.session,
    [touch(1, -1000, 100)],
    200,
  );
  assert.equal(edge.crop.x, 1);
});
test("pinching doubles zoom around the fingers rather than the image center", async () => {
  const { cropGesture } = await gestures;
  const start = cropGesture(
    image,
    initial,
    null,
    [touch(1, 60, 80), touch(2, 100, 80)],
    200,
  );
  const moved = cropGesture(
    image,
    initial,
    start.session,
    [touch(1, 40, 80), touch(2, 120, 80)],
    200,
  );
  near(moved.crop.zoom, 2);
  const side = 800 / moved.crop.zoom;
  near((1200 - side) * moved.crop.x + (80 * side) / 200, 520);
  near((800 - side) * moved.crop.y + (80 * side) / 200, 320);
});
test("two-finger panning and zooming can happen simultaneously", async () => {
  const { cropGesture } = await gestures;
  const start = cropGesture(
    image,
    initial,
    null,
    [touch(1, 60, 80), touch(2, 100, 80)],
    200,
  );
  const moved = cropGesture(
    image,
    initial,
    start.session,
    [touch(1, 60, 100), touch(2, 140, 100)],
    200,
  );
  near(moved.crop.zoom, 2);
  near(moved.crop.x, 0.4);
  near(moved.crop.y, 0.3);
});
test("adding, lifting or replacing a finger rebases without jumping", async () => {
  const { cropGesture } = await gestures;
  const one = cropGesture(image, initial, null, [touch(1, 100, 100)], 200);
  const two = cropGesture(
    image,
    initial,
    one.session,
    [touch(1, 100, 100), touch(2, 150, 100)],
    200,
  );
  assert.equal(two.crop, initial);
  const zoomed = cropGesture(
    image,
    initial,
    two.session,
    [touch(1, 75, 100), touch(2, 175, 100)],
    200,
  );
  near(zoomed.crop.zoom, 2);
  const lifted = cropGesture(
    image,
    zoomed.crop,
    zoomed.session,
    [touch(2, 175, 100)],
    200,
  );
  assert.equal(lifted.crop, zoomed.crop);
  const replaced = cropGesture(
    image,
    lifted.crop,
    lifted.session,
    [touch(3, 170, 100)],
    200,
  );
  assert.equal(replaced.crop, lifted.crop);
  assert.equal(
    cropGesture(image, replaced.crop, replaced.session, [], 200).session,
    null,
  );
});
test("pinch zoom is clamped and touch order does not change the gesture", async () => {
  const { cropGesture } = await gestures;
  const start = cropGesture(
    image,
    initial,
    null,
    [touch(2, 110, 100), touch(1, 90, 100)],
    200,
  );
  const max = cropGesture(
    image,
    initial,
    start.session,
    [touch(1, -100, 100), touch(2, 300, 100)],
    200,
  );
  assert.equal(max.crop.zoom, 4);
  const min = cropGesture(
    image,
    initial,
    start.session,
    [touch(2, 101, 100), touch(1, 99, 100)],
    200,
  );
  assert.equal(min.crop.zoom, 1);
  const rotated = cropGesture(
    image,
    initial,
    start.session,
    [touch(2, 100, 110), touch(1, 100, 90)],
    200,
  );
  near(rotated.crop.zoom, 1);
});
test("rotation or resize during a gesture starts a new viewport baseline", async () => {
  const { cropGesture } = await gestures;
  const start = cropGesture(image, initial, null, [touch(1, 100, 100)], 200);
  const resized = cropGesture(
    image,
    initial,
    start.session,
    [touch(1, 100, 100)],
    150,
  );
  assert.equal(resized.crop, initial);
  assert.equal(resized.session.size, 150);
});
