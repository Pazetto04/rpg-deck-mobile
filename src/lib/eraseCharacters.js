import { emptyCharacters, clearCustomPresets } from "./characters";

export const DECK_KEY = "@rpg-deck/v1";
export async function clearPresetData(storage, deck) {
  const cleared = clearCustomPresets(deck);
  await storage.setItem(DECK_KEY, JSON.stringify(cleared));
  return cleared;
}
/** @param {(deck: ReturnType<typeof emptyCharacters>) => void} [onCommitted] */
export async function eraseCharacterData(
  storage,
  deck,
  onCommitted = () => {},
) {
  const empty = emptyCharacters(deck);
  // Persist the empty roster before deleting media. If this fails, retain everything.
  await storage.setItem(DECK_KEY, JSON.stringify(empty));
  onCommitted(empty);
  try {
    const keys = await storage.getAllKeys();
    const characterKeys = keys.filter(
      (key) =>
        key.startsWith("@rpg-deck/photo/") || key === "@rpg-deck/v1-backup",
    );
    if (characterKeys.length) await storage.multiRemove(characterKeys);
    return { cleanupFailed: false };
  } catch {
    // The roster is already empty; let the user retry cleanup without resurrecting it.
    return { cleanupFailed: true };
  }
}
