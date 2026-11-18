import { supabase } from "./supabase";
import { loadPortrait, storePortrait } from "./portraits";
import { jpegBytes, blobDataURL } from "./mediaBytes";
import { localPhotoToken } from "./syncModel";

const table = (kind) => kind === "presets" ? "system_presets" : "characters";
export function createTransport(owner) {
  async function check() {
    if (!supabase) throw Error("Configure a URL e a chave pública do Supabase.");
    const { data, error } = await supabase.auth.getSession();
    if (error || data.session?.user.id !== owner) throw Error("Entre novamente nesta conta para sincronizar. Suas fichas continuam disponíveis offline.");
  }
  const fail = (error) => { if (error) throw error; };
  return {
    async list(kind) {
      const all = [];
      for (let offset = 0; ; offset += 200) {
        await check();
        const { data, error } = await supabase.from(table(kind)).select("*").eq("user_id", owner).order("id").range(offset, offset + 199);
        fail(error); all.push(...data);
        if (data.length < 200) return all;
      }
    },
    async get(kind, id) {
      await check();
      const { data, error } = await supabase.from(table(kind)).select("*").eq("user_id", owner).eq("id", id).maybeSingle();
      fail(error); return data;
    },
    async write(kind, id, revision, payload) {
      await check();
      const query = revision === null
        ? supabase.from(table(kind)).insert({ ...payload, id, user_id: owner })
        : supabase.from(table(kind)).update(payload).eq("user_id", owner).eq("id", id).eq("revision", revision);
      const { data, error } = await query.select().maybeSingle();
      fail(error); return data;
    },
    async uploadPortrait(sheet, tokens) {
      if (!sheet.character.photoKey) return { portrait_source_path: null, portrait_thumbnail_path: null, portrait_metadata: {} };
      const photo = await loadPortrait(sheet.character.photoKey);
      const token = localPhotoToken(sheet.character.photoKey, tokens);
      // Versioned paths are deterministic across retries after an interrupted request.
      const safeToken = String(token).replace(/[^A-Za-z0-9_-]/g, "_");
      const root = `${owner}/${sheet.id}/${safeToken}`;
      const source = `${root}/source.jpg`, thumbnail = `${root}/thumbnail.jpg`;
      for (const [path, uri] of [[source, photo.source], [thumbnail, photo.uri]]) {
        await check();
        const { error } = await supabase.storage.from("character-portraits").upload(path, jpegBytes(uri), { contentType: "image/jpeg", upsert: true });
        fail(error);
      }
      return { portrait_source_path: source, portrait_thumbnail_path: thumbnail, portrait_metadata: { width: photo.width, height: photo.height, crop: photo.crop, token } };
    },
    async downloadPortrait(row, cache) {
      const source = row.portrait_source_path, thumbnail = row.portrait_thumbnail_path;
      const prefix = `${owner}/${row.id}/`;
      if (!source?.startsWith(prefix) || !thumbnail?.startsWith(prefix)) throw Error("Caminho de retrato inválido na nuvem.");
      const cacheId = `${source}|${thumbnail}`;
      if (cache[cacheId]) {
        try { await loadPortrait(cache[cacheId]); return { key: cache[cacheId], cacheId }; } catch { /* Re-download a missing local image. */ }
      }
      const images = [];
      for (const path of [source, thumbnail]) {
        await check();
        const { data, error } = await supabase.storage.from("character-portraits").download(path);
        fail(error); images.push(await blobDataURL(data));
      }
      const meta = row.portrait_metadata;
      if (!Number.isFinite(meta?.width) || meta.width < 1 || !Number.isFinite(meta.height) || meta.height < 1 || !meta.crop || ![meta.crop.zoom, meta.crop.x, meta.crop.y].every(Number.isFinite)) throw Error("Metadados do retrato inválidos.");
      const key = await storePortrait({ source: images[0], uri: images[1], width: meta.width, height: meta.height, crop: meta.crop });
      return { key, cacheId };
    },
  };
}
