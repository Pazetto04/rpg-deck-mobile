import React from "react";
import { Stack } from "expo-router";
import { useTheme } from "../../../state/ThemeProvider";

export const unstable_settings = { initialRouteName: "index" };
export default function OptionsLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      id={undefined}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    />
  );
}
