import { MotionPressable, MotionView, MotionSheet } from "./Motion";
import { useMotion } from "../state/MotionProvider";
import { SurfaceBackdrop } from "./SurfaceBackdrop";
import { Icon } from "./Icon";
import { useTheme } from "../state/ThemeProvider";
import React from "react";
import {
  Modal,
  ScrollView,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  Platform,
} from "react-native";


export function Button({
  title,
  icon = undefined,
  onPress,
  quiet = false,
  danger = false,
  disabled = false,
  style = undefined,
  accessibilityLabel = title,
}) {
  const { colors, s } = useTheme();
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        quiet && s.quiet,
        danger && { borderColor: colors.red },
        { opacity: disabled ? 0.35 : pressed ? 0.65 : 1 },
        style,
      ]}
    >
      <SurfaceBackdrop variant="button" fill={quiet ? colors.panel : colors.accent} stroke={danger ? colors.red : quiet ? colors.border : colors.accent} />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        {icon && (
          <Icon
            name={icon}
            size={19}
            color={danger ? colors.red : quiet ? colors.text : colors.onAccent}
          />
        )}
        <Text
          style={[
            s.buttonText,
            quiet && { color: colors.text },
            danger && { color: colors.red },
          ]}
        >
          {title}
        </Text>
      </View>
    </MotionPressable>
  );
}
export function Field({ label, ...props }) {
  const { colors, s } = useTheme();
  return (
    <View style={{ gap: 7 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[
          s.input,
          props.multiline && { minHeight: 160, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Card({ children, style = undefined, variant = "card" }) {
  const { s } = useTheme();
  return <MotionView style={[s.card, variant === "hero" && s.hero, style]}><SurfaceBackdrop variant={variant} />{children}</MotionView>;
}
export function IconButton({ label, onPress, back = false, disabled = false }) {
  const { colors } = useTheme();
  return <MotionPressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => ({
    width: 44, height: 44, borderRadius: 22, flexShrink: 0,
    alignItems: "center", justifyContent: "center",
    opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
  })}><Icon name={back ? "arrow-back-outline" : "close-outline"} size={25} color={colors.text} /></MotionPressable>;
}

export function Editor({ title, visible, onClose, onBack = undefined, closeDisabled = false, children, overlay = null }) {
  const { s } = useTheme();
  const { reduceMotion } = useMotion();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      onRequestClose={closeDisabled ? () => {} : onBack || onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={s.overlay}
      >
        <MotionSheet style={[s.sheet, overlay && { height: "92%" }]}>
          {overlay && (
            <View style={{ flex: 1, padding: 16, gap: 12 }}>
              <View style={s.row}>
                <IconButton label="Cancelar recorte" back disabled={closeDisabled} onPress={onClose} />
                <Text style={[s.heading, { flex: 1 }]}>Ajustar recorte</Text>
              </View>
              {overlay}
            </View>
          )}
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={overlay ? { display: "none" } : undefined}
            scrollEnabled={!overlay}
            aria-hidden={!!overlay}
            accessibilityElementsHidden={!!overlay}
            importantForAccessibility={overlay ? "no-hide-descendants" : "auto"}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 18, padding: 24 }}
          >
            <View style={s.row}>
              {onBack && <IconButton label="Voltar" back disabled={closeDisabled} onPress={onBack} />}
              <Text style={[s.heading, { flex: 1 }]}>{title}</Text>
              {!onBack && <IconButton label={`Fechar ${title}`} disabled={closeDisabled} onPress={onClose} />}
            </View>
            {children}
          </ScrollView>
        </MotionSheet>
      </KeyboardAvoidingView>
    </Modal>
  );
}


