import IoniconsFont from "@react-native-vector-icons/ionicons/fonts/Ionicons.ttf";
import React, { createContext, useContext } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { useFonts } from "expo-font";
import { useTheme } from "../state/ThemeProvider";

// A static asset import includes the local icon font in native and web exports.
const iconFonts = {
  Ionicons: IoniconsFont,
};
const FontReady = createContext(false);
export function IconAssets({ children }) {
  const { colors } = useTheme();
  const [loaded, error] = useFonts(iconFonts);
  if (!loaded && !error)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator
          accessibilityLabel="Carregando ícones locais"
          color={colors.accent}
        />
      </View>
    );
  return (
    <FontReady.Provider value={loaded}>
      {error ? (
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <Text
            accessibilityRole="alert"
            style={{ color: colors.red, padding: 16 }}
          >
            Não foi possível carregar os ícones locais. Reabra o aplicativo para
            tentar novamente.
          </Text>
          {children}
        </View>
      ) : (
        children
      )}
    </FontReady.Provider>
  );
}
export function Icon({ name, size = 22, color = undefined }) {
  const ready = useContext(FontReady);
  const { colors } = useTheme();
  if (!ready) return null;
  return (
    <Ionicons
      name={name}
      size={size}
      color={color || colors.accent}
      accessible={false}
      aria-hidden={true}
      importantForAccessibility="no"
    />
  );
}
