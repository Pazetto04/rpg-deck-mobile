import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";

import Svg, { Path } from "react-native-svg";
import { useTheme } from "../state/ThemeProvider";
import { Icon } from "./Icon";
import { IconButton } from "./controls";

import { MotionPressable, DockMotionSheet, MotionBackdrop, MotionView } from "./Motion";
import { useMotion } from "../state/MotionProvider";
import { useDockGlass } from "../state/DockGlassProvider";
import { DockGlassBackdrop, glassTint } from "./DockGlassBackdrop";

function D20Logo({ color }) {
 return <Svg width={36} height={40} viewBox="0 0 48 52" aria-hidden>
  <Path d="M24 2 L45 14 L45 38 L24 50 L3 38 L3 14 Z M24 2 L13 19 L3 14 M24 2 L35 19 L45 14 M13 19 L35 19 L24 38 Z M3 38 L13 19 M45 38 L35 19 M3 38 L24 38 L45 38 M24 38 L24 50" fill="none" stroke={color} strokeWidth={1.7} strokeLinejoin="round" />
 </Svg>;
}

// SDK 58 uses emitter/navigateToTab rather than a navigation prop.
export function DeckNavigation({ state, descriptors, emitter, navigateToTab, insets }) {
 const { colors, s } = useTheme();
 const { targets, setPadding } = useDockGlass();
 const { reduceMotion } = useMotion();
 const padding = 76 + Math.max(insets.bottom, 10);
 useEffect(() => { setPadding(padding); }, [padding, setPadding]);
 const [open, setOpen] = useState(false);
 const [closing, setClosing] = useState(false);
 const closingRef = useRef(false), alive = useRef(true);
 useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
 const finishDismiss = useCallback(() => {
  if (!alive.current) return;
  closingRef.current = false;
  setClosing(false);
  setOpen(false);
 }, []);
 function dismiss() {
  if (closingRef.current) return;
  if (reduceMotion) { finishDismiss(); return; }
  closingRef.current = true;
  setClosing(true);
  setOpen(false);
 }
 const [openedRoute, setOpenedRoute] = useState(null);
 const active = state.routes[state.index];
 const visible = open && openedRoute === active.key;
 // An external route change invalidates the old open request, including on return.
 if (open && openedRoute !== active.key) setOpen(false);
 const badges = state.routes.reduce((total, route) => total + (Number(descriptors[route.key].options.tabBarBadge) || 0), 0);
 const currentTitle = descriptors[active.key].options.title || active.name;
 function select(route, focused) {
  if (closingRef.current) return;
  const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
  dismiss();
  if (!focused && !event.defaultPrevented) navigateToTab(route.key);
 }
 return <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "center", paddingTop: 16, paddingBottom: Math.max(insets.bottom, 10), paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: "transparent" }}>
  <DockGlassBackdrop target={targets[active.key]} />
  <MotionPressable accessibilityRole="button" accessibilityLabel={`Abrir navegação. Página atual: ${currentTitle}${badges ? `. ${badges} avisos não lidos` : ""}`} accessibilityState={{ expanded: visible }} onPress={() => { setOpenedRoute(active.key); setOpen(true); }} style={({ pressed }) => ({ zIndex: 1, width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: glassTint(colors.accent, 0.7), backgroundColor: glassTint(colors.panel, 0.25), opacity: pressed ? 0.7 : 1 })}>
   <D20Logo color={colors.accent} />
   {badges > 0 && <View pointerEvents="none" style={{ position: "absolute", top: -2, right: -5, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}><Text style={{ color: colors.onAccent, fontFamily: "DeckSans", fontSize: 10 }}>{badges > 99 ? "99+" : badges}</Text></View>}
  </MotionPressable>
  <Modal visible={visible || closing} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={dismiss}>
   <View style={{ flex: 1 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Fechar navegação" disabled={closing} onPress={dismiss} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
     <MotionBackdrop open={visible && !closing} style={{ position: "absolute", top: 0, right: 0, bottom: padding, left: 0, backgroundColor: "#00000099" }} />
    </Pressable>
    <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end", marginBottom: padding, overflow: "hidden" }}>
    <DockMotionSheet open={visible && !closing} onHidden={finishDismiss} pointerEvents={closing ? "none" : "auto"} edges={["left", "right"]} accessibilityViewIsModal style={{ maxHeight: "85%", backgroundColor: colors.panel, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border }}>
     <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingLeft: 24, paddingRight: 12, paddingTop: 12 }}>
      <View style={{ flex: 1 }}><Text style={s.heading}>Seu Deck</Text><Text style={s.muted}>Escolha seu próximo destino.</Text></View>
      <IconButton label="Fechar menu" disabled={closing} onPress={dismiss} />
     </View>
     <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 8 }}>
      {state.routes.map((route, index) => {
       const focused = index === state.index;
       const options = descriptors[route.key].options;
       const color = focused ? colors.accent : colors.text;
       return <MotionView key={route.key} preset="menu" delay={index * 24}><MotionPressable accessibilityRole="button" accessibilityLabel={`Ir para ${options.title || route.name}`} accessibilityState={{ selected: focused }} onPress={() => select(route, focused)} onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })} style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: focused ? colors.accent : colors.border, backgroundColor: focused ? colors.bg : colors.panel, opacity: pressed ? 0.65 : 1 })}>
        {options.tabBarIcon?.({ focused, color, size: 23 })}
        <Text style={[s.text, { flex: 1, color }]}>{options.title || route.name}</Text>
        {!!options.tabBarBadge && <Text style={[s.muted, { color: colors.accent }]}>{options.tabBarBadge} novos</Text>}
        {focused && <Icon name="checkmark-outline" color={colors.accent} size={20} />}
       </MotionPressable></MotionView>;
      })}
     </ScrollView>
    </DockMotionSheet>
    </View>
   </View>
  </Modal>
 </View>;
}
export const renderDeckNavigation = props => <DeckNavigation {...props} />;

