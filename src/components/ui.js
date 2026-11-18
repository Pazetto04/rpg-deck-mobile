import { useDockGlass } from "../state/DockGlassProvider";
import { usePageRefresh } from "./usePageRefresh";
import { useAuth } from "../state/AuthProvider";
import { Icon } from "./Icon";
import { useTheme } from "../state/ThemeProvider";
import React from "react";
import { Text, View, ScrollView, RefreshControl, Platform, Pressable, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDeck } from "../state/DeckProvider";
import { CharacterSelector } from "./CharacterSelector";
import { Card, Button } from "./controls";
export { Card, Button, Field, Editor } from "./controls";
export function Page(props) {
  const auth = useAuth();
  return <PageContent key={auth.account?.id || "guest"} {...props} />;
}
function PageContent({
  pullToRefresh = false,
  refreshAction = undefined,
  headerRight = null,
  title,
  subtitle,
  children = undefined,
  afterCharacters = null,
  showCharacterSelector = true,
  allowUnavailable = false,
  allowWelcome = false,
  showSaveStatus = true,
}) {
  const { colors, s, theme } = useTheme();
  const auth = useAuth();
  const deck = useDeck();
  const { padding: dockPadding } = useDockGlass();
  const { data, ready, error, saved, writable, retry, account, pending, syncing } = deck;
  const { refreshing, notice, onRefresh } = usePageRefresh(() => refreshAction ? refreshAction() : deck.refreshNow());
  const refreshEnabled = pullToRefresh && ready && !auth.signingOut && !deck.deletingAccount;
  if (!auth.ready || !auth.welcomeReady) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" }}><Text style={s.muted}>Abrindo seu Deck…</Text></SafeAreaView>;
  if (auth.needsWelcome && !allowWelcome) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.bg }}
    >
      <ScrollView
        refreshControl={pullToRefresh && Platform.OS !== "web" ? <RefreshControl refreshing={refreshing} onRefresh={() => { if (refreshEnabled) void onRefresh(); }} enabled={refreshEnabled} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.panel} title={refreshing ? "Sincronizando…" : "Puxe para atualizar"} titleColor={colors.muted} /> : undefined}
        alwaysBounceVertical={pullToRefresh}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.page, dockPadding > 0 && { paddingBottom: dockPadding + 24 }]}
      >
        <View style={s.row}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="diamond-outline" size={18} />
            <Text style={s.brand}>RPG DECK</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 }}>
            {pullToRefresh && Platform.OS === "web" && <Pressable accessibilityRole="button" accessibilityLabel="Atualizar dados" disabled={!refreshEnabled || refreshing} onPress={() => { void onRefresh(); }} style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", opacity: !refreshEnabled || pressed ? 0.5 : 1 })}>
              {refreshing ? <ActivityIndicator color={colors.accent} accessibilityLabel="Sincronizando dados" /> : <Icon name="refresh-outline" size={22} />}
            </Pressable>}
            {headerRight || <Text style={s.kicker}>{theme.name.toUpperCase()} · RPG COMPANION</Text>}
          </View>
        </View>
        <Text style={s.title}>{title}</Text>
        <Text style={s.description}>{subtitle}</Text>
        {pullToRefresh && !!notice && <Text accessibilityRole={notice.kind === "error" ? "alert" : undefined} accessibilityLiveRegion="polite" style={[s.muted, { color: notice.kind === "error" ? colors.red : notice.kind === "success" ? colors.success : colors.muted }]}>{notice.message}</Text>}
        {error ? (
          <Card>
            <Text accessibilityRole="alert" style={{ color: colors.red }}>
              {error}
            </Text>
            {writable && (
              <Button title="Tentar salvar novamente" onPress={retry} quiet />
            )}
          </Card>
        ) : showSaveStatus ? (
          <Text accessibilityLiveRegion="polite" style={s.save}>
            {!ready
              ? "Abrindo seu deck…"
              : saved
                ? "● Salvo neste aparelho"
                : "Salvando…"}
          </Text>
        ) : null}
        {ready && showSaveStatus && account && <Text style={s.muted}>Conta: {account.email} · {syncing ? "Sincronizando…" : pending ? `${pending} alteração(ões) a enviar` : "Salvo neste aparelho"}</Text>}
        {ready && (writable || allowUnavailable) ? (
          <>
            {showCharacterSelector && <CharacterSelector />}
            {afterCharacters}
            {showCharacterSelector && !data ? (
              <Card>
                <Text style={s.heading}>
                  Uma nova aventura espera por você.
                </Text>
                <Text style={s.muted}>
                  Crie um personagem no seletor acima para usar ficha, dados e
                  cadernos.
                </Text>
              </Card>
            ) : (
              children
            )}
          </>
        ) : ready ? null : (
          <Text style={s.text}>Carregando…</Text>
        )}
        <Text style={s.footer}>SEUS DADOS. SEU SISTEMA. SUA HISTÓRIA.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}









