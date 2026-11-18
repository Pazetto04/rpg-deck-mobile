import React, { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Icon } from "./Icon";
import { useTheme } from "../state/ThemeProvider";

/** @param {import("react-native").TextInputProps & { label: string }} props */
export function PasswordField({ label, autoComplete = "current-password", ...props }) {
  const { colors, s } = useTheme();
  const [visible, setVisible] = useState(false);
  return <View style={{ gap: 7 }}>
    <Text style={s.label}>{label}</Text>
    <View style={{ justifyContent: "center" }}>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted}
        autoCapitalize="none" autoCorrect={false} spellCheck={false}
        autoComplete={autoComplete} textContentType={autoComplete === "new-password" ? "newPassword" : "password"}
        maxLength={200} {...props} secureTextEntry={!visible}
        style={[s.input, { paddingRight: 58 }, props.style]} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${visible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`}
        accessibilityState={{ checked: visible }} hitSlop={2} onPress={() => setVisible((value) => !value)}
        style={({ pressed }) => ({ position: "absolute", right: 4, width: 46, minHeight: 46,
          alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
        <Icon name={visible ? "eye-off-outline" : "eye-outline"} color={colors.muted} size={22} />
      </Pressable>
    </View>
  </View>;
}

