import React, { useState } from "react";
import { Image } from "react-native";
import { useTheme } from "../state/ThemeProvider";
import defaultAvatar from "../../assets/default-user-avatar.jpg";
export function UserAvatar({ uri = null, size = 48 }) {
  const { colors } = useTheme();
  const [failedURI, setFailedURI] = useState(null);
  return <Image source={uri && failedURI !== uri ? { uri } : defaultAvatar} onError={() => setFailedURI(uri)} accessibilityLabel="Foto do usuário" style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.bg }} />;
}


