import { useTheme } from "../state/ThemeProvider";
import React, { useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { loadPortrait, preparePortrait } from "../lib/portraits";
import { Button } from "./controls";
import { Portrait } from "./Portrait";

export function PortraitEditor({ draft, onChange, onBusy, onCropRequest, disabled = false, preview = null, label = "RETRATO DO PERSONAGEM", hint = "Confirme o recorte e salve para aplicar a foto." }) {
  const { colors, s } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const alive = useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function run(task) {
    if (busyRef.current || disabled) return;
    busyRef.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      if (alive.current)
        setError(
          e.message || "Não foi possível abrir a imagem. Tente outra foto.",
        );
    } finally {
      busyRef.current = false;
      if (alive.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  async function pick() {
    // Keep the web picker directly within the user gesture.
    await run(async () => {
      if (Platform.OS !== "web") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted)
          throw new Error(
            "Permita o acesso às fotos nas configurações do aparelho para escolher um retrato.",
          );
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset.width || !asset.height)
        throw new Error("Imagem inválida. Escolha uma foto estática.");
      const photo = await preparePortrait(asset.uri, asset.width, asset.height);
      if (alive.current) onCropRequest(photo);
    });
  }
  return (
    <View style={{ gap: 14 }}>
      <Text style={s.label}>{label}</Text>
      {preview || <Portrait
        photoKey={draft.photoKey}
        uri={draft.portrait?.uri}
        name={draft.name}
        size={96} />}
      <View style={s.wrap}>
        <Button
          title={busy ? "Processando…" : "Escolher foto"}
          quiet
          disabled={busy || disabled}
          onPress={pick}
        />
        {(draft.photoKey || draft.portrait) && (
          <Button
            title="Ajustar recorte"
            quiet
            disabled={busy || disabled}
            onPress={() =>
              run(async () => {
                const photo =
                  draft.portrait || (await loadPortrait(draft.photoKey));
                if (alive.current) onCropRequest(photo);
              })
            }
          />
        )}
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: colors.red }}>
          {error}
        </Text>
      )}
      {(draft.photoKey || draft.portrait) && (
        <Button
          title="Remover foto do perfil"
          quiet
          disabled={busy || disabled}
          onPress={() => {
            onChange(null);
          }}
        />
      )}
      <Text style={s.muted}>
        {hint}
      </Text>
    </View>
  );
}



