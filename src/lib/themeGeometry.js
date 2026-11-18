// Geometry stays independent of React Native so every native/web surface uses the same outline.
export function cornerStyle(radii) {
  const [tl, tr, br, bl] = radii;
  return { borderTopLeftRadius: tl, borderTopRightRadius: tr, borderBottomRightRadius: br, borderBottomLeftRadius: bl };
}
export function surfacePath(width, height, theme, inset = 1, kind = "card") {
  const w = Math.max(1, width), h = Math.max(1, height);
  inset = Math.max(0, Math.min(inset, w / 2, h / 2));
  const left = inset, top = inset, right = w - inset, bottom = h - inset;
  const small = kind === "button";
  const radii = small ? theme.buttonCorners : theme.corners;
  const limit = Math.max(0, Math.min((right - left) / 2, (bottom - top) / 2));
  const [tl, tr, br, bl] = (radii || [12, 12, 12, 12]).map((r) => Math.max(0, Math.min(limit, r - inset)));
  if (theme.shape === "blade" || theme.shape === "bevel") {
    return `M ${left + tl} ${top} H ${right - tr} L ${right} ${top + tr} V ${bottom - br} L ${right - br} ${bottom} H ${left + bl} L ${left} ${bottom - bl} V ${top + tl} Z`;
  }
  return `M ${left + tl} ${top} H ${right - tr} Q ${right} ${top} ${right} ${top + tr} V ${bottom - br} Q ${right} ${bottom} ${right - br} ${bottom} H ${left + bl} Q ${left} ${bottom} ${left} ${bottom - bl} V ${top + tl} Q ${left} ${top} ${left + tl} ${top} Z`;
}
export function resourcePipState(current, max) {
  const count = Math.max(0, Math.min(20, max));
  const filled = max > 0 ? Math.floor(Math.max(0, Math.min(max, current)) / max * count) : 0;
  return { count, filled };
}
export const diceSilhouettes = {
  4: "M24 4 L46 44 H2 Z",
  6: "M8 8 H40 V40 H8 Z",
  8: "M24 2 L45 24 L24 46 L3 24 Z",
  10: "M24 2 L44 19 L35 43 L13 43 L4 19 Z",
  12: "M24 3 L45 19 L37 44 H11 L3 19 Z",
  20: "M12 4 H36 L47 24 L36 44 H12 L1 24 Z",
  100: "M24 2 L44 19 L35 43 L13 43 L4 19 Z",
};

