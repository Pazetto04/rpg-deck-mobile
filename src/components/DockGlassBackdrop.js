import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";
import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { useTheme } from "../state/ThemeProvider";

export function glassTint(color, opacity) {
 const match = /^#([0-9a-f]{6})$/i.exec(color || "");
 if (!match) return color;
 const number = parseInt(match[1], 16);
 return `rgba(${(number >> 16) & 255},${(number >> 8) & 255},${number & 255},${opacity})`;
}
export function DockGlassBackdrop({ target = undefined }) {
 const { colors, theme } = useTheme();
 const [reduceTransparency, setReduceTransparency] = useState(Platform.OS === "ios");
 useEffect(() => {
  if (Platform.OS !== "ios") return;
  let current = true, changed = false;
  const listener = AccessibilityInfo.addEventListener("reduceTransparencyChanged", value => { changed = true; if (current) setReduceTransparency(value); });
  void AccessibilityInfo.isReduceTransparencyEnabled().then(value => { if (current && !changed) setReduceTransparency(value); }).catch(() => {});
  return () => { current = false; listener.remove(); };
 }, []);
 const light = theme.statusBar === "dark";
 const nativeGlass = Platform.OS === "ios" && !reduceTransparency && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
  {reduceTransparency ? <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.panel }]} /> :
   nativeGlass ? <GlassView glassEffectStyle="regular" colorScheme={light ? "light" : "dark"} tintColor={glassTint(colors.panel, 0.18)} style={StyleSheet.absoluteFill} /> :
    <><BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" intensity={80} tint={light ? "light" : "dark"} style={StyleSheet.absoluteFill} /><View style={[StyleSheet.absoluteFill, { backgroundColor: glassTint(colors.panel, 0.38) }]} /></>}
  <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1, backgroundColor: glassTint(colors.accent, 0.22) }} />
 </View>;
}

