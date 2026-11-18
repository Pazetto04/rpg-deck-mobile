import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../state/ThemeProvider";
import { surfacePath } from "../lib/themeGeometry";

export function SurfaceBackdrop({ variant = "card", fill = undefined, stroke = undefined, theme: override = undefined }) {
  const context = useTheme();
  const theme = override || context.theme;
  const colors = theme.colors;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const hero = variant === "hero";
  const kind = variant === "button" ? "button" : "card";
  return <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onLayout={({ nativeEvent: { layout } }) => {
    const width = Math.round(layout.width * 10) / 10, height = Math.round(layout.height * 10) / 10;
    setSize((old) => old.width === width && old.height === height ? old : { width, height });
  }}>
    {size.width > 0 && size.height > 0 && <Svg width="100%" height="100%" viewBox={`0 0 ${size.width} ${size.height}`}>
      <Path d={surfacePath(size.width, size.height, theme, 0.75, kind)} fill={fill || (hero ? colors.hero : colors.panel)} stroke={stroke || (hero ? colors.heroBorder : colors.border)} strokeWidth={hero ? 1.5 : 1} />
      {hero && theme.doubleFrame && <Path d={surfacePath(size.width, size.height, theme, 5, kind)} fill="none" stroke={colors.accent} strokeOpacity={0.4} strokeWidth={0.7} />}
    </Svg>}
  </View>;
}
