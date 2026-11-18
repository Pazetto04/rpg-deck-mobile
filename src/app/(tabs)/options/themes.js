import { router } from "expo-router";
import { Icon } from "../../../components/Icon";
import React from "react";
import { Pressable, Text, View } from "react-native";
import { Button, Card, Page } from "../../../components/ui";
import { SurfaceBackdrop } from "../../../components/SurfaceBackdrop";
import { themes } from "../../../lib/themes";
import { cornerStyle } from "../../../lib/themeGeometry";
import { useTheme } from "../../../state/ThemeProvider";

export default function Themes() {
  const { theme, colors, s, selectTheme, saving, error } = useTheme();
  return <Page title="Nove atmosferas" subtitle="A mesma história, uma nova identidade." showCharacterSelector={false} showSaveStatus={false}>
    <Button title="Voltar para Opções" icon="arrow-back-outline" quiet onPress={() => router.navigate("/options")} />
    <Card>
      <View style={s.row}>
        <Text style={s.heading}>{theme.name}</Text>
        <Text accessibilityLiveRegion="polite" style={s.save}>{saving ? "Salvando tema…" : error ? "Tema não salvo" : "Preferência salva"}</Text>
      </View>
      <Text style={s.muted}>Cada atmosfera tem sua própria fonte, moldura e cantos. A preferência vale para todos os personagens neste aparelho, inclusive offline.</Text>
      {!!error && <><Text accessibilityRole="alert" style={{ color: colors.red }}>{error}</Text><Button title="Tentar salvar tema novamente" quiet onPress={() => selectTheme(theme.id)} /></>}
    </Card>
    <View accessibilityRole="radiogroup" accessibilityLabel="Temas do aplicativo" style={[s.wrap, { gap: 12 }]}>
      {themes.map((option) => {
        const selected = theme.id === option.id, p = option.colors;
        return <Pressable key={option.id} accessibilityRole="radio" aria-checked={selected} accessibilityLabel={`Tema ${option.name}`} accessibilityHint={`${option.fontName}, cantos ${option.cornerName}. Aplica e salva a aparência.`} onPress={() => selectTheme(option.id)} style={({ pressed }) => ({ ...cornerStyle(option.corners), width: "47%", minWidth: 145, flexGrow: 1, padding: 10, gap: 10, borderWidth: 1.5, borderColor: selected ? p.accent : colors.border, backgroundColor: p.bg, opacity: pressed ? 0.75 : 1 })}>
          <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 8 }}>
            <View style={{ padding: 12, minHeight: 106, gap: 8 }}>
              <SurfaceBackdrop variant="hero" theme={option} />
              <Text style={{ color: p.accent, fontFamily: "DeckSans", fontSize: 8, letterSpacing: 1.4 }}>RPG DECK</Text>
              <Text style={{ color: p.text, fontFamily: option.font, fontSize: 20, lineHeight: 28 }} numberOfLines={1}>Aventura</Text>
              <View style={{ flexDirection: "row", gap: 4 }}>
                {[0,1,2,3,4,5,6].map((i) => <View key={i} style={{ width: 6, height: 6, transform: [{ rotate: "45deg" }], margin: 2, backgroundColor: i < 5 ? p.accent : "transparent", borderWidth: 0.6, borderColor: p.accent }} />)}
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 5 }}>
              {[p.accent,p.secondary,p.hero,p.panel,p.muted].map((color,i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: option.shape === "orbit" ? 9 : 1, backgroundColor: color }} />)}
            </View>
          </View>
          <Text style={{ color: p.text, fontFamily: option.font, fontSize: 21 }}>{option.name}</Text>
          <Text style={{ color: p.muted, fontFamily: "DeckSans", fontSize: 10, lineHeight: 16 }}>{option.fontName}{"\n"}Cantos {option.cornerName}</Text>
          <View style={{ flexDirection: "row", gap: 4, alignItems: "center", minHeight: 24 }}>
            <Icon name={selected ? "checkmark-circle" : option.icon} size={15} color={p.accent} />
            <Text style={{ color: p.accent, fontFamily: "DeckSans", fontSize: 11 }}>{selected ? "Em uso" : "Usar tema"}</Text>
          </View>
        </Pressable>;
      })}
    </View>
  </Page>;
}

