import { initialState, migrateState, validState, validPreset } from "./characters";
import { uid } from "./game";
import { cloudData, emptyDeck, localFingerprint, pendingRecords, remoteFingerprint, remotePhotoToken, repairSelection } from "./syncModel";

export const CACHE_PREFIX = "@rpg-deck/sync/v1/";
export const guestKey = `${CACHE_PREFIX}guest`;
export const accountKey = (project, userId) => `${CACHE_PREFIX}${encodeURIComponent(project)}/${userId}`;
const fresh = (owner, deck) => ({ version: 1, owner, deck, bases: { characters: {}, presets: {} }, photoTokens: {}, mediaCache: {}, imports: { characters: {}, presets: {} }, conflicts: [] });
const copy = (value) => JSON.parse(JSON.stringify(value));

export class CloudStore {
  constructor(storage, key, owner = null) {
    this.storage = storage; this.key = key; this.owner = owner;
    this.state = fresh(owner, emptyDeck());
    this.ready = false; this.writable = false; this.error = ""; this.saved = false;
    this.syncTask = null;
    this.syncing = false; this.syncError = ""; this.lastSync = null;
    this.listeners = new Set(); this.queue = Promise.resolve(); this.generation = 0;
  }
  subscribe(listener) { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  emit() { this.listeners.forEach((listener) => listener()); }
  load() {
    if (!this.loading) this.loading = this.loadOnce();
    return this.loading;
  }
  async loadOnce() {
    try {
      const raw = await this.storage.getItem(this.key);
      if (raw) {
        const value = JSON.parse(raw);
        if (value.version !== 1 || value.owner !== this.owner || !validState(value.deck) || !value.bases?.characters || !value.bases?.presets || !value.photoTokens || !value.mediaCache || !value.imports?.characters || !value.imports?.presets || !Array.isArray(value.conflicts)) throw Error("Invalid cache");
        for (const kind of ["characters", "presets"]) for (const base of Object.values(value.bases[kind])) {
          if (!Number.isSafeInteger(base.revision) || base.revision < 1 || typeof base.deleted !== "boolean" || typeof base.fingerprint !== "string") throw Error("Invalid sync metadata");
        }
        this.state = value;
      } else if (!this.owner) {
        const legacy = await this.storage.getItem("@rpg-deck/v1");
        this.state = fresh(null, legacy ? migrateState(JSON.parse(legacy)) : initialState());
        // The old deck remains intact until explicit guest erasure.
      }
      this.writable = true; this.ready = true;
      await this.persist();
    } catch {
      this.ready = true;
      this.error = "Não foi possível abrir ou salvar este deck. Os dados originais foram preservados. Reabra o app para tentar novamente.";
    }
    this.emit();
  }
  persist() {
    const version = ++this.generation;
    const serialized = JSON.stringify(this.state);
    this.saved = false;
    const task = this.queue.catch(() => {}).then(() => this.storage.setItem(this.key, serialized));
    this.queue = task;
    task.then(() => {
      if (version === this.generation) { this.saved = true; this.error = ""; this.emit(); }
    }, () => {
      if (version === this.generation) { this.error = "Falha ao salvar neste aparelho. Mantenha o app aberto e tente novamente."; this.emit(); }
    });
    return task;
  }
  change(updater) {
    if (!this.writable) return;
    const next = updater(this.state);
    if (!validState(next.deck)) throw Error("A alteração contém dados inválidos e não foi salva.");
    this.state = next;
    void this.persist().catch(() => {});
    this.emit();
  }
  edit(updater) { this.change((state) => ({ ...state, deck: repairSelection(updater(state.deck)) })); }
  async commitDeck(updater) {
    await this.flush();
    const next = { ...this.state, deck: repairSelection(updater(this.state.deck)) };
    if (!validState(next.deck)) throw Error("Dados inválidos.");
    const task = this.queue.then(() => this.storage.setItem(this.key, JSON.stringify(next)));
    this.queue = task;
    await task;
    this.state = next; this.saved = true; this.emit();
  }
  async flush() { if (!this.writable) throw Error(this.error || "Deck indisponível."); await this.persist(); }
  get pending() { return this.owner ? pendingRecords(this.state).length : 0; }
  async importGuest() {
    if (!this.owner) throw Error("Entre em uma conta para importar.");
    const guest = new CloudStore(this.storage, guestKey);
    await guest.load();
    if (!guest.writable || guest.error) throw Error(guest.error);
    // Keep a durable original backup before copying anything into this account.
    await this.storage.setItem(`${CACHE_PREFIX}import-backup/${encodeURIComponent(this.key)}`, JSON.stringify(guest.state.deck));
    let count = 0;
    this.change((state) => {
      const next = copy(state), presetIds = {};
      for (const preset of guest.state.deck.presets) {
        const previous = next.imports.presets[preset.id];
        presetIds[preset.id] = previous || uid();
        if (!previous) {
          next.deck.presets.push({ ...copy(preset), id: presetIds[preset.id], builtin: false });
          next.imports.presets[preset.id] = presetIds[preset.id]; count++;
        }
      }
      for (const character of guest.state.deck.characters) if (!next.imports.characters[character.id]) {
        const id = uid();
        next.deck.characters.push({ ...copy(character), id, presetId: presetIds[character.presetId] || character.presetId });
        next.imports.characters[character.id] = id; count++;
      }
      next.deck = repairSelection(next.deck);
      return next;
    });
    await this.flush();
    return count;
  }
  validateRemote(kind, row) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(row.id) || ["__proto__", "constructor", "prototype"].includes(row.id) || row.user_id !== this.owner || row.schema_version !== 2 || !Number.isSafeInteger(row.revision) || row.revision < 1 || row.data?.id !== row.id || (row.deleted_at !== null && typeof row.deleted_at !== "string")) throw Error("Resposta inválida da nuvem. Nenhum dado foi importado.");
    const valid = kind === "characters" ? validState({ ...emptyDeck(), activeCharacterId: row.id, characters: [row.data] }) : validPreset(row.data);
    if (!valid || (kind === "characters" && row.data.character.photoKey !== null)) throw Error("Ficha da nuvem incompatível. Atualize o app antes de sincronizar.");
  }
  base(row, kind) { return { revision: row.revision, deleted: !!row.deleted_at, fingerprint: remoteFingerprint(kind, row) }; }
  async receive(kind, row, transport) {
    this.validateRemote(kind, row);
    let state = this.state, base = state.bases[kind][row.id];
    if (base && row.revision < base.revision) return;
    if (base && row.revision === base.revision && base.deleted === !!row.deleted_at && !(base.deleted && state.deck[kind].some((item) => item.id === row.id))) return;
    let downloaded = null;
    if (!row.deleted_at && kind === "characters" && row.portrait_source_path) downloaded = await transport.downloadPortrait(row, state.mediaCache);
    this.change((current) => {
      const next = copy(current);
      const local = next.deck[kind].find((item) => item.id === row.id);
      const previous = next.bases[kind][row.id];
      const fingerprint = local ? localFingerprint(kind, local, next.photoTokens) : null;
      const same = local && !row.deleted_at && fingerprint === remoteFingerprint(kind, row);
      const dirty = local ? !previous || previous.deleted || fingerprint !== previous.fingerprint : previous && !previous.deleted;
      if (dirty && !same && !(row.deleted_at && !local)) {
        if (local) {
          const preserved = { ...copy(local), id: uid() };
          if (kind === "characters") preserved.character.name = `${preserved.character.name.slice(0, 45)} (cópia local)`;
          else preserved.name = `${preserved.name.slice(0, 45)} (cópia local)`;
          next.deck[kind].push(preserved);
          if (next.deck.activeCharacterId === row.id && kind === "characters") next.deck.activeCharacterId = preserved.id;
        }
        next.conflicts.unshift({ id: uid(), date: new Date().toISOString(), message: local ? "Edições diferentes: sua versão foi preservada como cópia local." : "Exclusão cancelada: o registro foi alterado em outro aparelho." });
        next.conflicts = next.conflicts.slice(0, 20);
      }
      next.deck[kind] = next.deck[kind].filter((item) => item.id !== row.id);
      if (!row.deleted_at) {
        const item = copy(row.data);
        if (kind === "characters") {
          item.character.photoKey = downloaded?.key || (same ? local.character.photoKey : null);
          if (downloaded) {
            next.photoTokens[downloaded.key] = remotePhotoToken(row);
            next.mediaCache[downloaded.cacheId] = downloaded.key;
          }
        }
        next.deck[kind].push(item);
      }
      next.deck = repairSelection(next.deck);
      next.bases[kind][row.id] = this.base(row, kind);
      return next;
    });
    await this.flush();
  }
  sync(transport) {
    if (this.syncTask) return this.syncTask;
    this.syncTask = this.performSync(transport).finally(() => { this.syncTask = null; });
    return this.syncTask;
  }
  async performSync(transport) {
    if (this.syncing || !this.owner || !this.writable) return;
    this.syncing = true; this.syncError = ""; this.emit();
    try {
      await this.flush();
      for (const kind of ["presets", "characters"]) {
        const rows = await transport.list(kind);
        const ids = new Set(rows.map((row) => row.id));
        for (const row of rows) await this.receive(kind, row, transport);
        for (const [id, base] of Object.entries(this.state.bases[kind])) if (!base.deleted && !ids.has(id)) throw Error("Um registro conhecido não foi encontrado na nuvem. A cópia local foi mantida; verifique as permissões do banco.");
      }
      for (const { kind, id } of pendingRecords(this.state)) {
        const item = this.state.deck[kind].find((entry) => entry.id === id);
        const base = this.state.bases[kind][id];
        const payload = item ? { data: cloudData(kind, item), ...(kind === "characters" ? await transport.uploadPortrait(item, this.state.photoTokens) : {}) } : { deleted_at: new Date().toISOString() };
        let row;
        try { row = await transport.write(kind, id, base?.revision ?? null, payload); }
        catch (error) { if (error.code !== "23505") throw error; row = null; }
        if (!row) {
          const remote = await transport.get(kind, id);
          if (!remote) throw Error("Registro não encontrado ou sem permissão. Alterações locais mantidas.");
          if (base && remote.revision === base.revision && !remote.deleted_at) throw Error("A nuvem recusou a alteração. Confira as políticas de atualização do banco.");
          await this.receive(kind, remote, transport);
          continue;
        }
        this.validateRemote(kind, row);
        this.change((state) => {
          const next = { ...state, bases: { ...state.bases, [kind]: { ...state.bases[kind], [id]: this.base(row, kind) } } };
          // Do not replace the local sheet: edits made during the request must stay queued.
          return next;
        });
        await this.flush();
      }
      this.lastSync = new Date().toISOString();
    } catch (error) { this.syncError = error.message || "Sem conexão. Suas alterações continuam salvas neste aparelho."; }
    finally { this.syncing = false; this.emit(); }
  }
}




