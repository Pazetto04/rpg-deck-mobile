import React from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "../state/ThemeProvider";
import { Icon } from "./Icon";

export function SettingsAction({
  title,
  description,
  icon,
  onPress,
  danger = false,
  disabled = false,
}) {
  const { colors, s } = useTheme();
  const tint = danger ? colors.red : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={description}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        ...s.nativeSurface,
        backgroundColor: colors.panel,
        borderWidth: 1,
        borderColor: pressed ? tint : colors.border,

        padding: 18,
        minHeight: 112,
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View
          aria-hidden={true}
          style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            backgroundColor: `${tint}18`,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} color={tint} size={24} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text
            style={[
              s.heading,
              { fontSize: 17, color: danger ? colors.red : colors.text },
            ]}
          >
            {title}
          </Text>
          <Text style={s.muted}>{description}</Text>
        </View>
        <Icon name="chevron-forward" size={18} color={colors.muted} />
      </View>
    </Pressable>
  );
}

