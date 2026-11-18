import React, { useEffect } from "react";
import { Keyboard, Text } from "react-native";
import { Button, Editor } from "./controls";
import { useAuth } from "../state/AuthProvider";
import { useTheme } from "../state/ThemeProvider";
export function AuthFeedback() {
  const { feedback, setFeedback } = useAuth();
  const { s } = useTheme();
  useEffect(() => { if (feedback) Keyboard.dismiss(); }, [feedback]);
  return <Editor title={feedback?.title || "Sua conta"} visible={!!feedback} onClose={() => setFeedback(null)}>
    <Text accessibilityLiveRegion="polite" style={s.text}>{feedback?.message}</Text>
    <Button title="Entendi" onPress={() => setFeedback(null)} />
  </Editor>;
}

