import React, { useRef, useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Text } from "react-native";
import { Button } from "./ui";
import { useTheme } from "../state/ThemeProvider";

export function InviteScanner({ onCancel, onCode }) {
  const { s } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [requesting, setRequesting] = useState(false);
  const [message, setMessage] = useState("");
  const [cameraFailed, setCameraFailed] = useState(false);
  const finished = useRef(false);

  async function allowCamera() {
    setRequesting(true);
    try {
      await requestPermission();
    } catch {
      setMessage("Não foi possível solicitar acesso à câmera.");
    } finally {
      setRequesting(false);
    }
  }

  /** @param {import("expo-camera").BarcodeScanningResult} result */
  function scan({ data }) {
    if (finished.current) return;
    const code = data.trim().toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(code)) {
      setMessage("QR Code inválido. Aponte para um convite do RPG Deck.");
      return;
    }
    finished.current = true;
    onCode(code);
  }

  return <>
    {permission?.granted && !cameraFailed && <>
      <Text style={s.muted}>Aponte a câmera para o QR Code do convite.</Text>
      <CameraView
        style={{ height: 200 }}
        mute
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={scan}
        onMountError={() => {
          setCameraFailed(true);
          setMessage("Não foi possível abrir a câmera. Digite o código do convite.");
        }}
      />
    </>}
    {permission && !permission.granted && (permission.canAskAgain
      ? <Button title="Permitir acesso à câmera" disabled={requesting} onPress={allowCamera} />
      : <Text style={s.muted}>Permita o acesso à câmera nas configurações ou digite o código do convite.</Text>)}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>}
    <Button title="Voltar ao código" quiet onPress={onCancel} />
  </>;
}

