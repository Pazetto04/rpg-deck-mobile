import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../state/ThemeProvider";
import { useDeck } from "../state/DeckProvider";
import { diceSilhouettes, resourcePipState } from "../lib/themeGeometry";
import { rollDice } from "../lib/game";
import { Card } from "./controls";

export function ThemeDivider() {
  const { colors } = useTheme();
  return <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 2 }}>
    <View style={{ flex: 1, height: 1, backgroundColor: colors.heroBorder }} />
    <View style={{ width: 6, height: 6, transform: [{ rotate: "45deg" }], backgroundColor: colors.accent }} />
    <View style={{ flex: 1, height: 1, backgroundColor: colors.heroBorder }} />
  </View>;
}
export function ResourcePips({ current, max, color, name }) {
  const { colors } = useTheme();
  const { count, filled } = resourcePipState(current, max);
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={name} accessibilityValue={{ min: 0, max, now: current }} aria-valuemin={0} aria-valuemax={max} aria-valuenow={current} style={{ flex: 1, minHeight: 24, justifyContent: "center" }}>
    <Svg width={count * 16 + 2} height={22} viewBox={`0 0 ${count * 16 + 2} 22`} style={{ maxWidth: "100%" }}>
      {Array.from({ length: count }, (_, i) => <Path key={i} d={`M${i * 16 + 7} 3 l6 7 -6 7 -6 -7 Z`} stroke={i < filled ? color : colors.muted} strokeWidth={0.75} fill={i < filled ? color : "none"} opacity={i < filled ? 1 : 0.65} />)}
    </Svg>
  </View>;
}
export function AttributeSeal({ name, value, modifier = undefined, onPress }) {
  const { s } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${name}, valor ${value}${modifier !== undefined ? `, modificador ${modifier >= 0 ? "+" : ""}${modifier}` : ""}`} onPress={onPress} style={({ pressed }) => ({ flexBasis: "30%", flexGrow: 1, minWidth: 86, opacity: pressed ? 0.7 : 1 })}>
    <Card style={{ minHeight: 110, padding: 12, gap: 2, alignItems: "center", justifyContent: "center", flex: 1 }}>
      <Text numberOfLines={2} style={[s.label, { textAlign: "center", letterSpacing: 1 }]}>{name}</Text>
      <Text style={s.number}>{value}</Text>
      {modifier !== undefined && <Text style={s.muted}>{modifier >= 0 ? "+" : ""}{modifier}</Text>}
    </Card>
  </Pressable>;
}
export function DiceButton({ sides, selected = false, onPress }) {
  const { colors, s } = useTheme();
  const ink = selected ? colors.onAccent : colors.accent;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Rolar d${sides}`} accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => ({ width: 48, minHeight: 52, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.65 : 1 })}>
    <Svg width={46} height={46} viewBox="0 0 48 48" style={{ position: "absolute" }} aria-hidden>
      <Path d={diceSilhouettes[sides] || diceSilhouettes[20]} fill={selected ? colors.accent : colors.bg} stroke={colors.accent} strokeWidth={1.25} />
      {!selected && <Path d={sides === 4 ? "M24 4 L24 44 M2 44 L24 28 L46 44" : "M12 4 L24 13 L36 4 M1 24 L24 13 L47 24 M12 44 L24 34 L36 44"} stroke={colors.accent} strokeOpacity={0.22} strokeWidth={0.7} fill="none" />}
    </Svg>
    <Text style={[s.muted, { color: ink, fontSize: 11, fontWeight: "600", textAlign: "center" }]}>{`d${sides}`}</Text>
  </Pressable>;
}
export function QuickRollCard() {
  const { data, update } = useDeck();
  const { colors, s } = useTheme();
  const [selected, setSelected] = useState(20);
  const latest = data?.history[0];
  return <Card variant="hero" style={{ alignItems: "center", gap: 8 }}>
    <Text style={s.label}>{latest ? (latest.recipeName || latest.expression).toUpperCase() : "O DESTINO AGUARDA"}</Text>
    <Text accessibilityLiveRegion="polite" accessibilityLabel={latest ? `Último resultado: ${latest.total}` : "Nenhuma rolagem"} style={[s.number, { fontSize: 58, lineHeight: 70 }]}>{latest ? latest.total : "—"}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
      {[4,6,8,12,20].map((sides) => <DiceButton key={sides} sides={sides} selected={selected === sides} onPress={() => {
        setSelected(sides);
        const result = rollDice(`1d${sides}`);
        update((sheet) => ({ ...sheet, history: [result, ...sheet.history].slice(0,50) }));
      }} />)}
    </View>
    <Text style={[s.muted, { color: colors.muted, textAlign: "center" }]}>Toque em um dado para rolar · mais opções em Dados</Text>
  </Card>;
}

