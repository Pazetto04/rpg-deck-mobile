import { useMotion } from "../../state/MotionProvider";
import { DockGlassProvider, renderGlassScene } from "../../state/DockGlassProvider";
import { renderDeckNavigation } from "../../components/DeckNavigation";
import { useCampaigns } from "../../state/CampaignProvider";
import React, { useMemo } from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { Icon } from "../../components/Icon";
import { useAuth } from "../../state/AuthProvider";
import { useTheme } from "../../state/ThemeProvider";

export default function GameTabs() {
  const { colors } = useTheme();
  const auth = useAuth();
  const { reduceMotion } = useMotion();
  const { unread } = useCampaigns();
  const options = useMemo(() => ({
    headerShown: false,
    animation: /** @type {"none" | "fade"} */ (reduceMotion ? "none" : "fade"),
    transitionSpec: { animation: /** @type {"timing"} */ ("timing"), config: { duration: reduceMotion ? 0 : 180 } },
    tabBarActiveTintColor: colors.accent,
    tabBarInactiveTintColor: colors.muted,
    // The custom D20 dock handles safe-area padding without layout state feedback.
    tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
    tabBarLabelStyle: /** @type {import("react-native").TextStyle} */ ({ fontFamily: "DeckSans", fontSize: 11, fontWeight: "normal", letterSpacing: 0.4 }),
    sceneStyle: { backgroundColor: colors.bg },
  }), [colors, reduceMotion]);
  // The root Stack is mounted while local session/welcome state loads.
  // Do not create a hidden tab bar underneath the first-launch auth screen.
  if (!auth.ready || !auth.welcomeReady || auth.needsWelcome) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return <DockGlassProvider><Tabs id={undefined} tabBar={renderDeckNavigation} screenLayout={renderGlassScene} screenOptions={options}>
    <Tabs.Screen name="index" options={{ title: "Ficha", tabBarIcon: ({ color }) => <Icon name="person-circle-outline" color={color} size={23} /> }} />
    <Tabs.Screen name="dice" options={{ title: "Dados", tabBarIcon: ({ color }) => <Icon name="dice-outline" color={color} size={23} /> }} />
    <Tabs.Screen name="notes" options={{ title: "Cadernos", tabBarIcon: ({ color }) => <Icon name="book-outline" color={color} size={23} /> }} />
    <Tabs.Screen name="campaigns" options={{ title: "Campanhas", tabBarBadge: unread.length || undefined, tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent }, tabBarIcon: ({ color }) => <Icon name="people-outline" color={color} size={23} /> }} />
    <Tabs.Screen name="options" options={{ title: "Opções", tabBarIcon: ({ color }) => <Icon name="settings-outline" color={color} size={23} /> }} />
  </Tabs></DockGlassProvider>;
}


