import { cornerStyle } from "../lib/themeGeometry";
import { useTheme } from "../state/ThemeProvider";
import React, { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";
import { loadPortrait } from "../lib/portraits";

export function Portrait({ photoKey, name, size = 64, uri = undefined }) {
  const { colors, theme } = useTheme();
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    let alive = true;
    if (photoKey)
      loadPortrait(photoKey)
        .then((photo) => {
          if (alive) setLoaded({ key: photoKey, uri: photo.uri });
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [photoKey]);
  const source = uri || (loaded?.key === photoKey ? loaded.uri : null);
  return (
    <View
      style={{
        width: size,
        height: size,
        ...cornerStyle((theme.corners || [12,12,12,12]).map((r) => Math.min(r, size * 0.24))),
        backgroundColor: colors.avatar,
        borderWidth: 1,
        borderColor: colors.heroBorder,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {source ? (
        <Image
          accessibilityLabel={`Retrato de ${name}`}
          source={{ uri: source }}
          style={{ width: size, height: size }}
        />
      ) : (
        <Text
          style={{
            color: colors.accent,
            fontSize: size * 0.36,
            fontFamily: theme.font,
          }}
        >
          {name.trim().slice(0, 1).toUpperCase() || "◇"}
        </Text>
      )}
    </View>
  );
}

