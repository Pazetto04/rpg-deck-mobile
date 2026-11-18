import React, { useRef, useState } from "react";
import {
  Image,
  PanResponder,
  Platform,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useTheme } from "../state/ThemeProvider";
import { cropRect } from "../lib/characters";
import { cropGesture } from "../lib/cropGestures";
import { renderPortrait } from "../lib/portraits";
import { Button } from "./controls";

export function CropEditor({ photo, onConfirm, onBusy }) {
  const { colors, s } = useTheme();
  const { height } = useWindowDimensions();
  const [crop, setCrop] = useState(photo.crop || { zoom: 1, x: 0.5, y: 0.5 });
  const [size, setSize] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = useRef({
    photo,
    crop: photo.crop || { zoom: 1, x: 0.5, y: 0.5 },
    size: 0,
    busy: false,
  });
  const session = useRef(null);
  const alive = useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  function change(patch) {
    if (live.current.busy) return;
    session.current = null;
    const next = { ...live.current.crop, ...patch };
    live.current.crop = next;
    setCrop(next);
  }
  // These refs are read only by responder callbacks, never by initialization.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    /** @param {import('react-native').GestureResponderEvent} event */
    const handle = (event) => {
      if (live.current.busy) return;
      const native = event.nativeEvent;
      const raw = native.touches?.length ? native.touches : [native];
      const points = Array.from(raw).map((p, i) => ({
        id: p.identifier ?? i,
        x: p.pageX,
        y: p.pageY,
        localX: p.locationX,
        localY: p.locationY,
      }));
      const result = cropGesture(
        live.current.photo,
        live.current.crop,
        session.current,
        points,
        live.current.size,
      );
      session.current = result.session;
      live.current.crop = result.crop;
      setCrop(result.crop);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.busy,
      onStartShouldSetPanResponderCapture: () => !live.current.busy,
      onMoveShouldSetPanResponder: () => !live.current.busy,
      onMoveShouldSetPanResponderCapture: () => !live.current.busy,
      onPanResponderGrant: (event) => {
        session.current = null;
        handle(event);
      },
      onPanResponderStart: handle,
      onPanResponderMove: handle,
      onPanResponderEnd: (event) => {
        session.current = null;
        if (event.nativeEvent.touches?.length) handle(event);
      },
      onPanResponderRelease: () => {
        session.current = null;
      },
      onPanResponderTerminate: () => {
        session.current = null;
      },
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    });
  });
  const rect = cropRect(photo.width, photo.height, crop.zoom, crop.x, crop.y);
  // Use continuous geometry while interacting; round only the exported crop.
  const side = Math.min(photo.width, photo.height) / crop.zoom;
  const scale = size / side;
  async function confirm() {
    if (live.current.busy) return;
    live.current.busy = true;
    session.current = null;
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      const uri = await renderPortrait(photo.source, rect);
      if (alive.current) {
        onBusy(false);
        onConfirm({ ...photo, crop, uri });
      }
    } catch {
      if (alive.current)
        setError("Não foi possível gerar o recorte. Tente novamente.");
    } finally {
      live.current.busy = false;
      if (alive.current) {
        setBusy(false);
        onBusy(false);
      }
    }
  }
  const compact = height < 620;
  return (
    <View style={{ flex: 1, gap: compact ? 8 : 12 }}>
      {!compact && (
        <Text style={s.muted}>
          Arraste com um dedo para mover. Use dois dedos para aproximar ou
          afastar a foto.
        </Text>
      )}
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          minHeight: 1,
        }}
        onLayout={(e) => {
          const next = Math.max(
            1,
            Math.floor(
              Math.min(
                e.nativeEvent.layout.width,
                e.nativeEvent.layout.height,
                440,
              ),
            ),
          );
          if (next !== live.current.size) {
            live.current.size = next;
            session.current = null;
            setSize(next);
          }
        }}
      >
        <View
          {...responder.panHandlers}
          accessibilityLabel="Área de recorte da foto"
          style={{
            width: size,
            height: size,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: colors.accent,
            borderRadius: 16,
            backgroundColor: colors.bg,
            ...(Platform.OS === "web"
              ? {
                  touchAction: "none",
                  userSelect: "none",
                  overscrollBehavior: "contain",
                }
              : {}),
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: -(photo.width - side) * crop.x * scale,
              top: -(photo.height - side) * crop.y * scale,
              width: photo.width * scale,
              height: photo.height * scale,
            }}
          >
            <Image
              source={{ uri: photo.source }}
              style={{ width: "100%", height: "100%" }}
            />
          </View>
          <View pointerEvents="none" style={{ position: "absolute", inset: 0 }}>
            {[1, 2].map((line) => (
              <React.Fragment key={line}>
                <View
                  style={{
                    position: "absolute",
                    left: `${(line * 100) / 3}%`,
                    top: 0,
                    bottom: 0,
                    width: 1,
                    backgroundColor: "#ffffff40",
                  }}
                />
                <View
                  style={{
                    position: "absolute",
                    top: `${(line * 100) / 3}%`,
                    left: 0,
                    right: 0,
                    height: 1,
                    backgroundColor: "#ffffff40",
                  }}
                />
              </React.Fragment>
            ))}
          </View>
        </View>
      </View>
      <View style={s.row}>
        <Button
          title="− Zoom"
          quiet
          disabled={busy || crop.zoom <= 1}
          onPress={() => change({ zoom: Math.max(1, crop.zoom - 0.25) })}
        />
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {crop.zoom.toFixed(2)}×
        </Text>
        <Button
          title="+ Zoom"
          quiet
          disabled={busy || crop.zoom >= 4}
          onPress={() => change({ zoom: Math.min(4, crop.zoom + 0.25) })}
        />
      </View>
      {!compact && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 8,
          }}
        >
          {[
            { title: "←", x: -0.05 },
            { title: "→", x: 0.05 },
            { title: "↑", y: -0.05 },
            { title: "↓", y: 0.05 },
          ].map((step, i) => (
            <Button
              key={i}
              title={step.title}
              accessibilityLabel={
                [
                  "Recorte à esquerda",
                  "Recorte à direita",
                  "Recorte para cima",
                  "Recorte para baixo",
                ][i]
              }
              quiet
              disabled={busy}
              onPress={() =>
                change({
                  x: Math.max(0, Math.min(1, crop.x + (step.x || 0))),
                  y: Math.max(0, Math.min(1, crop.y + (step.y || 0))),
                })
              }
            />
          ))}
          <Button
            title="Redefinir"
            accessibilityLabel="Centralizar e redefinir zoom"
            quiet
            disabled={busy}
            onPress={() => change({ zoom: 1, x: 0.5, y: 0.5 })}
          />
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: colors.red }}>
          {error}
        </Text>
      )}
      <Button
        title={busy ? "Gerando recorte…" : "Usar este recorte"}
        icon="checkmark"
        disabled={busy || size === 0}
        onPress={confirm}
      />
    </View>
  );
}
