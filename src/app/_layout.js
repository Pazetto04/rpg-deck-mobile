import { MotionProvider } from "../state/MotionProvider";
import { CampaignProvider } from "../state/CampaignProvider";
import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { WelcomeNavigation } from "../components/WelcomeNavigation";
import { AuthFeedback } from "../components/AuthFeedback";
import { IconAssets } from "../components/Icon";
import { AuthProvider } from "../state/AuthProvider";
import { DeckProvider } from "../state/DeckProvider";
import { ThemeProvider, useTheme } from "../state/ThemeProvider";

export default function Layout() {
  return <MotionProvider><ThemeProvider><IconAssets><AuthProvider><DeckProvider>
    <CampaignProvider><RootNavigation /></CampaignProvider>
  </DeckProvider></AuthProvider></IconAssets></ThemeProvider></MotionProvider>;
}
function RootNavigation() {
  const { colors, theme } = useTheme();
  return <>
    <StatusBar style={theme.statusBar === "dark" ? "dark" : "light"} />
    <Stack id={undefined} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="auth" />
    </Stack>
    <WelcomeNavigation />
    <AuthFeedback />
  </>;
}
