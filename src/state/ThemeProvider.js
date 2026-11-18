import { useFonts } from "expo-font";
import { themeFonts } from "../lib/themeFonts";
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { resolveTheme, themes } from "../lib/themes";
import { createStyles } from "../components/themeStyles";

const KEY = "@rpg-deck/theme/v1";
const Context = createContext(null);
const styles = Object.fromEntries(
  themes.map((theme) => [theme.id, createStyles(theme.colors, theme)]),
);
export function ThemeProvider({ children }) {
  const [fontsLoaded, fontError] = useFonts(themeFonts);
  const [themeId, setThemeId] = useState("default");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const queue = useRef(Promise.resolve());
  const revision = useRef(0);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then((id) => {
        if (alive) setThemeId(resolveTheme(id).id);
      })
      .catch(() => {
        if (alive)
          setError(
            "Não foi possível ler o tema salvo. Escolha um tema para salvar sua preferência novamente.",
          );
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  function selectTheme(id) {
    const next = resolveTheme(id).id;
    const current = ++revision.current;
    setThemeId(next);
    setSaving(true);
    setError("");
    queue.current = queue.current
      .catch(() => {})
      .then(() => AsyncStorage.setItem(KEY, next))
      .then(() => {
        if (current === revision.current) setSaving(false);
      })
      .catch(() => {
        if (current === revision.current) {
          setSaving(false);
          setError(
            "O tema foi aplicado, mas não foi salvo neste aparelho. Tente novamente.",
          );
        }
      });
  }
  const theme = resolveTheme(themeId);
  if (!ready || (!fontsLoaded && !fontError))
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator
          accessibilityLabel="Abrindo aparência do Deck"
          color={theme.colors.accent}
        />
      </View>
    );
  return (
    <Context.Provider
      value={{
        theme,
        colors: theme.colors,
        s: fontsLoaded ? styles[theme.id] : createStyles(theme.colors, theme, false),
        selectTheme,
        saving,
        error,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useTheme() {
  const value = useContext(Context);
  if (!value) throw new Error("useTheme requires ThemeProvider");
  return value;
}

