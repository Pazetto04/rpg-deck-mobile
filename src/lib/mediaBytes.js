// Avoid Blob/FormData uploads in React Native. Decode the existing JPEG data URI to bytes.
export function jpegBytes(uri) {
  if (!uri.startsWith("data:image/jpeg;base64,")) throw Error("Retrato inválido. Escolha novamente a imagem.");
  const input = uri.slice(uri.indexOf(",") + 1);
  if (!input || !/^[A-Za-z0-9+/]*={0,2}$/.test(input) || input.length % 4) throw Error("Imagem inválida.");
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const padding = input.endsWith("==") ? 2 : input.endsWith("=") ? 1 : 0;
  const bytes = new Uint8Array(input.length / 4 * 3 - padding);
  let offset = 0;
  for (let i = 0; i < input.length; i += 4) {
    const value = (chars.indexOf(input[i]) << 18) | (chars.indexOf(input[i + 1]) << 12) | (Math.max(0, chars.indexOf(input[i + 2])) << 6) | Math.max(0, chars.indexOf(input[i + 3]));
    if (offset < bytes.length) bytes[offset++] = (value >> 16) & 255;
    if (offset < bytes.length) bytes[offset++] = (value >> 8) & 255;
    if (offset < bytes.length) bytes[offset++] = value & 255;
  }
  return bytes.buffer;
}
export function blobDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string" || !reader.result.includes("base64,")) return reject(Error("Imagem baixada inválida."));
      resolve(`data:image/jpeg;base64,${reader.result.split("base64,")[1]}`);
    };
    reader.onerror = () => reject(Error("Não foi possível ler o retrato baixado."));
    reader.readAsDataURL(blob);
  });
}

