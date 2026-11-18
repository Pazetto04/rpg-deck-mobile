import AsyncStorage from "@react-native-async-storage/async-storage";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { uid } from "./game";

export async function preparePortrait(uri, width, height) {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > 1024)
    context.resize(width >= height ? { width: 1024 } : { height: 1024 });
  let image;
  try {
    image = await context.renderAsync();
    const result = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.65,
      base64: true,
    });
    if (!result.base64) throw new Error("No image");
    return {
      source: `data:image/jpeg;base64,${result.base64}`,
      width: result.width,
      height: result.height,
      crop: { zoom: 1, x: 0.5, y: 0.5 },
    };
  } finally {
    image?.release();
    context.release();
  }
}
export async function renderPortrait(source, rect) {
  const context = ImageManipulator.manipulate(source);
  let image;
  try {
    context.crop(rect).resize({ width: 384, height: 384 });
    image = await context.renderAsync();
    const result = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.75,
      base64: true,
    });
    if (!result.base64) throw new Error("No cropped image");
    return `data:image/jpeg;base64,${result.base64}`;
  } finally {
    image?.release();
    context.release();
  }
}
export async function storePortrait(portrait) {
  const value = JSON.stringify(portrait);
  if (value.length > 1500000)
    throw new Error("Esta imagem é muito grande. Escolha outra imagem.");
  const key = `@rpg-deck/photo/${uid()}`;
  await AsyncStorage.setItem(key, value);
  return key;
}
export async function loadPortrait(key) {
  if (!key) return null;
  const raw = await AsyncStorage.getItem(key);
  if (!raw) throw new Error("Imagem não encontrada neste aparelho.");
  const photo = JSON.parse(raw);
  if (
    typeof photo.source !== "string" ||
    typeof photo.uri !== "string" ||
    !Number.isFinite(photo.width) ||
    !Number.isFinite(photo.height)
  )
    throw new Error("Imagem inválida.");
  return photo;
}
