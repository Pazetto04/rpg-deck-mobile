// Deterministic JSON is important: Postgres JSONB may return object keys in a different order.
export function stableJSON(value) {
  if (Array.isArray(value)) return `[${value.map(stableJSON).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${stableJSON(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
export function cloudData(kind, item) {
  if (kind === "characters") return { ...item, character: { ...item.character, photoKey: null } };
  return { ...item, builtin: false };
}
export function localPhotoToken(key, tokens = {}) {
  return key ? tokens[key] || key.replace("@rpg-deck/photo/", "") : null;
}
export function localFingerprint(kind, item, tokens = {}) {
  return stableJSON({ data: cloudData(kind, item), photo: kind === "characters" ? localPhotoToken(item.character.photoKey, tokens) : null });
}
export function remotePhotoToken(row) {
  return row.portrait_source_path ? row.portrait_metadata?.token || row.portrait_source_path : null;
}
export function remoteFingerprint(kind, row) {
  return stableJSON({ data: row.data, photo: kind === "characters" ? remotePhotoToken(row) : null });
}
export function pendingRecords(state) {
  const pending = [];
  for (const kind of ["characters", "presets"]) {
    const bases = state.bases[kind];
    const items = new Map(state.deck[kind].map((item) => [item.id, item]));
    for (const id of new Set([...items.keys(), ...Object.keys(bases)])) {
      const item = items.get(id), base = bases[id];
      if (item ? !base || base.deleted || localFingerprint(kind, item, state.photoTokens) !== base.fingerprint : base && !base.deleted) pending.push({ kind, id });
    }
  }
  return pending;
}
export function emptyDeck() {
  return { version: 2, activeCharacterId: null, characters: [], presets: [] };
}
export function repairSelection(deck) {
  return { ...deck, activeCharacterId: deck.characters.some((c) => c.id === deck.activeCharacterId) ? deck.activeCharacterId : deck.characters[0]?.id || null };
}
