import { jpegBytes, blobDataURL } from "./mediaBytes";

export function profileName(value) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 60) throw Error("Informe um nome de exibição com até 60 caracteres.");
  return name;
}
export function profileAvatar(value) {
  if (!value || typeof value.token !== "string" || !/^[a-z0-9-]{8,80}$/.test(value.token || "")) return null;
  if (![value.width, value.height].every((n) => Number.isInteger(n) && n > 0 && n <= 1024)) return null;
  const { zoom, x, y } = value.crop || {};
  if (![zoom, x, y].every(Number.isFinite) || zoom < 1 || zoom > 4 || x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { token: value.token, width: value.width, height: value.height, crop: { zoom, x, y } };
}
export const guestProfileKey = "@rpg-deck/user-profile/guest/v1";
export const profileCacheKey = (project, owner, token) => `@rpg-deck/user-profile/${project}/${owner}/${token}`;
function photoJSON(photo) {
  if (!photo) return "null";
  jpegBytes(photo.source); jpegBytes(photo.uri);
  if (!profileAvatar({ ...photo, token: "validate-photo" })) throw Error("Imagem inválida. Escolha outra foto.");
  const value = JSON.stringify(photo);
  if (value.length > 1500000) throw Error("Esta imagem é muito grande. Escolha outra foto.");
  return value;
}
async function requireOwner(client, owner) {
  const result = await client.auth.getSession();
  if (result.error) throw result.error;
  if (!owner || result.data.session?.user?.id !== owner) throw Error("Entre novamente nesta conta para atualizar o perfil.");
}
function folder(owner, token) {
  if (!/^[0-9a-f-]{36}$/i.test(owner)) throw Error("Conta inválida.");
  return `${owner}/profile/${token}`;
}
export async function saveGuestProfile(storage, displayName, photo) {
  const profile = { displayName: profileName(displayName), portrait: JSON.parse(photoJSON(photo)) };
  await storage.setItem(guestProfileKey, JSON.stringify(profile));
  return profile;
}
export async function saveAccountProfile({ client, storage, project, owner, displayName, photoChanged, photo, token }) {
  const data = { display_name: profileName(displayName) };
  await requireOwner(client, owner);
  if (photoChanged) {
    data["rpg_deck_avatar"] = null;
    if (photo) {
      const value = photoJSON(photo);
      const avatar = profileAvatar({ ...photo, token });
      if (!avatar) throw Error("Imagem inválida.");
      const path = folder(owner, token);
      const bucket = client.storage.from("character-portraits");
      for (const [file, uri] of [["source.jpg", photo.source], ["thumbnail.jpg", photo.uri]]) {
        await requireOwner(client, owner);
        const result = await bucket.upload(`${path}/${file}`, jpegBytes(uri), { contentType: "image/jpeg", upsert: false });
        if (result.error) throw result.error;
      }
      await storage.setItem(profileCacheKey(project, owner, token), value);
      data["rpg_deck_avatar"] = avatar;
    }
  }
  await requireOwner(client, owner);
  const result = await client.auth.updateUser({ data });
  if (result.error) throw result.error;
  return result.data.user;
}
const profileLoads = new Map();
export function loadAccountPhoto(args) {
  const metadata = profileAvatar(args.avatar);
  if (!metadata) return Promise.resolve(null);
  const key = profileCacheKey(args.project, args.owner, metadata.token);
  if (profileLoads.has(key)) return profileLoads.get(key);
  const task = readAccountPhoto({ ...args, avatar: metadata }).finally(() => { profileLoads.delete(key); });
  profileLoads.set(key, task);
  return task;
}
async function readAccountPhoto({ client, storage, project, owner, avatar }) {
  const metadata = profileAvatar(avatar);
  if (!metadata) return null;
  const key = profileCacheKey(project, owner, metadata.token);
  const cached = await storage.getItem(key);
  if (cached) {
    try { const photo = JSON.parse(cached); photoJSON(photo); return photo; } catch { /* Redownload a damaged cache. */ }
  }
  await requireOwner(client, owner);
  const path = folder(owner, metadata.token);
  const bucket = client.storage.from("character-portraits");
  const images = [];
  for (const file of ["source.jpg", "thumbnail.jpg"]) {
    await requireOwner(client, owner);
    const result = await bucket.download(`${path}/${file}`);
    if (result.error) throw result.error;
    images.push(await blobDataURL(result.data));
  }
  const photo = { ...metadata, source: images[0], uri: images[1] };
  await storage.setItem(key, photoJSON(photo));
  return photo;
}


