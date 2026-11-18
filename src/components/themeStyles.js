import { StyleSheet } from "react-native";
import { cornerStyle } from "../lib/themeGeometry";
export function createStyles(colors, theme = {}, loaded = true) {
  const display = loaded ? theme.font || "DeckCormorant" : undefined;
  const body = loaded ? "DeckSans" : undefined;
  const number = loaded ? theme.numberFont || display : undefined;
  const corners = cornerStyle(theme.corners || [16,16,16,16]);
  const buttons = cornerStyle(theme.buttonCorners || [12,12,12,12]);
  return StyleSheet.create({
    page: { padding: 18, gap: 16, width: "100%", maxWidth: 720, alignSelf: "center", paddingBottom: 32 },
    brand: { color: colors.accent, fontFamily: display, fontSize: 17, letterSpacing: 2 },
    kicker: { color: colors.muted, fontFamily: body, fontSize: 10, letterSpacing: 1, flexShrink: 1, textAlign: "right" },
    title: { color: colors.text, fontFamily: display, fontSize: 34, lineHeight: 41, marginTop: 8, letterSpacing: 0 },
    description: { color: colors.muted, fontFamily: body, fontSize: 14, lineHeight: 22 },
    text: { color: colors.text, fontFamily: body, fontSize: 15, lineHeight: 23 },
    muted: { color: colors.muted, fontFamily: body, fontSize: 12, lineHeight: 19 },
    heading: { color: colors.text, fontFamily: display, fontSize: 23, lineHeight: 29, flexShrink: 1 },
    label: { color: colors.muted, fontFamily: body, fontSize: 10, lineHeight: 16, letterSpacing: 1.6, textTransform: "uppercase" },
    input: { ...buttons, borderWidth: 1, borderColor: colors.border, padding: 14, color: colors.text, fontFamily: body, fontSize: 16, backgroundColor: colors.bg },
    card: { ...corners, padding: 18, gap: 14, position: "relative", backgroundColor: "transparent" },
    nativeSurface: { ...corners, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border },
    hero: { shadowColor: colors.accent, shadowOffset: { width: 0, height: 3 }, shadowOpacity: theme.glow || 0, shadowRadius: 16 },
    row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
    wrap: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    button: { ...buttons, position: "relative", paddingHorizontal: 16, minHeight: 46, justifyContent: "center", alignItems: "center", backgroundColor: "transparent" },
    buttonText: { color: colors.onAccent, fontFamily: loaded ? "DeckSpace" : undefined, fontSize: 13, fontWeight: "normal", textAlign: "center" },
    quiet: {},
    number: { color: colors.accent, fontFamily: number, fontSize: 38, lineHeight: 46, fontVariant: ["tabular-nums"] },
    attribute: { flexBasis: "30%", flexGrow: 1, minWidth: 86, minHeight: 110, padding: 12, alignItems: "center", justifyContent: "center", gap: 2 },
    save: { color: colors.success, fontFamily: body, fontSize: 11 },
    footer: { color: colors.muted, fontFamily: body, fontSize: 9, letterSpacing: 2, textAlign: "center", marginTop: 22 },
    overlay: { flex: 1, backgroundColor: "#000b", justifyContent: "center", padding: 14 },
    sheet: { ...corners, width: "100%", maxWidth: 560, maxHeight: "92%", alignSelf: "center", backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.heroBorder },
  });
}

