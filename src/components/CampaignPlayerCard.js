import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "../state/ThemeProvider";
import { MotionView } from "./Motion";
import { UserAvatar } from "./UserAvatar";
import { Icon } from "./Icon";

export function CampaignPlayerCard({ member, isGM = false, isSelf = false, canRemove = false, disabled = false, onRemove = undefined, api }) {
 const { colors, s } = useTheme();
 const path = member.avatar_path || null;
 const [photo, setPhoto] = useState({ path: null, uri: null });
 useEffect(() => {
  let current = true;
  if (path) void api.memberPhoto(path)
   .then(uri => { if (current) setPhoto({ path, uri }); })
   .catch(() => { if (current) setPhoto({ path, uri: null }); });
  return () => { current = false; };
 }, [path, api]);
 const name = member.display_name || "Jogador";
 const label = [isGM ? "Mestre" : "Jogador", isSelf ? "Você" : ""].filter(Boolean).join(" · ");
 return <MotionView style={{ minHeight: 76, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.panel }}>
  <UserAvatar uri={path && photo.path === path ? photo.uri : null} size={48} />
  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
   <Text numberOfLines={2} style={[s.text, { fontSize: 15, lineHeight: 20 }]}>{name}</Text>
   <Text style={[s.muted, { fontSize: 11 }]}>{label}</Text>
  </View>
  {canRemove && <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${name}`} disabled={disabled} onPress={onRemove} style={({ pressed }) => ({ minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center", opacity: disabled || pressed ? 0.4 : 1 })}>
   <Icon name="person-remove-outline" size={19} color={colors.red} />
  </Pressable>}
 </MotionView>;
}

