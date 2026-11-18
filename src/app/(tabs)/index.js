import { AttributeSeal, QuickRollCard, ResourcePips, ThemeDivider } from "../../components/DeckVisuals";
import { useAuth } from "../../state/AuthProvider";
import { UserProfile } from "../../components/UserProfile";
import { DashboardBlocks } from "../../components/DashboardBlocks";
import { SystemPresets } from "../../components/SystemPresets";
import { useTheme } from "../../state/ThemeProvider";
import React, { useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { router } from "expo-router";
import { Button, Card, Editor, Field, Page } from "../../components/ui";
import { useDeck } from "../../state/DeckProvider";
import { clamp, uid } from "../../lib/game";
import { abilityModifier, abilityNames } from "../../lib/characters";
import { storePortrait } from "../../lib/portraits";
import { Portrait } from "../../components/Portrait";
import { PortraitEditor } from "../../components/PortraitEditor";
import { CropEditor } from "../../components/CropEditor";

export default function DashboardRoute() {
  const { data, account } = useDeck();
  return <Dashboard key={`${account?.id || "guest"}:${data?.id || "empty"}`} />;
}
function Dashboard() {
  const { colors, s } = useTheme();
  const { data, update } = useDeck();
  const auth = useAuth();
  const displayName = auth.account ? auth.account.displayName || "Jogador" : auth.guestDisplayName || "Jogador";
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cropPhoto, setCropPhoto] = useState(null);
  const open = (value) => {
    setError("");
    setDraft(value);
  };
  const field = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  async function save() {
    if (busy) return;
    if (draft.kind === "character") {
      if (!draft.name.trim()) return setError("Dê um nome ao seu personagem.");
      let photoKey = draft.photoKey;
      if (draft.portrait) {
        setBusy(true);
        try {
          photoKey = await storePortrait(draft.portrait);
        } catch {
          setError(
            "Não foi possível salvar o retrato. Tente novamente ou escolha outra imagem.",
          );
          setBusy(false);
          return;
        }
        setBusy(false);
      }
      update((d) => ({
        ...d,
        character: {
          ...d.character,
          name: draft.name.trim(),
          playerName: draft.playerName.trim(),
          photoKey,
          subtitle: draft.subtitle.trim(),
          system: draft.system.trim() || "Sistema livre",
        },
      }));
    } else {
      const value = Number(draft.value),
        max = Number(draft.max),
        current = Number(draft.current);
      if (!draft.name.trim()) return setError("Informe um nome.");
      if (
        draft.kind === "attributes" &&
        (!draft.value.trim() ||
          !Number.isSafeInteger(value) ||
          Math.abs(value) > 99999)
      )
        return setError("Use um valor inteiro entre -99999 e 99999.");
      if (
        draft.kind === "resources" &&
        (!draft.current.trim() ||
          !draft.max.trim() ||
          !Number.isSafeInteger(max) ||
          max < 1 ||
          max > 99999 ||
          !Number.isSafeInteger(current) ||
          current < 0 ||
          current > max)
      )
        return setError(
          "O máximo deve ser de 1 a 99999 e o valor atual deve estar entre 0 e o máximo.",
        );
      const item =
        draft.kind === "attributes"
          ? { id: draft.id || uid(), name: draft.name.trim(), value }
          : { id: draft.id || uid(), name: draft.name.trim(), current, max };
      update((d) => ({
        ...d,
        [draft.kind]: draft.id
          ? d[draft.kind].map((x) => (x.id === draft.id ? item : x))
          : [...d[draft.kind], item],
      }));
    }
    setDraft(null);
  }
  function move(kind, id, direction) {
    update((d) => {
      const list = [...d[kind]],
        index = list.findIndex((x) => x.id === id),
        next = index + direction;
      if (next < 0 || next >= list.length) return d;
      [list[index], list[next]] = [list[next], list[index]];
      return { ...d, [kind]: list };
    });
  }
  if (!data)
    return (
      <Page
      pullToRefresh
      headerRight={<UserProfile />}
        title={`Saudações, ${displayName}!`}
        subtitle="Onde suas escolhas nos levarão hoje?"
        showSaveStatus={false}
        afterCharacters={<SystemPresets />}
      />
    );
  return (
    <Page
      pullToRefresh
      headerRight={<UserProfile />}
      afterCharacters={<SystemPresets />}
      title={`Saudações, ${displayName}!`}
      subtitle="Onde suas escolhas nos levarão hoje?"
      showSaveStatus={false}
    >
      <Card variant="hero">
        <View style={s.row}>
          <Text
            style={[s.label, { color: colors.accent }]}
          >
            {data.character.system.toUpperCase()}
          </Text>
          <Button
            title="Editar perfil"
            quiet
            onPress={() => open({ ...data.character, kind: "character" })}
          />
        </View>
        <View style={s.row}>
          <Portrait
            photoKey={data.character.photoKey}
            name={data.character.name}
            size={88}
          />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[s.heading, { fontSize: 29, lineHeight: 36 }]}>
              {data.character.name}
            </Text>
            <Text style={s.muted}>
              {data.character.playerName
                ? `Jogador: ${data.character.playerName}`
                : "Adicione o nome do jogador no perfil"}
            </Text>
          </View>
        </View>
        <Text style={s.muted}>{data.character.subtitle}</Text>
        <Button
          title="Rolar dados"
          icon="dice-outline"
          onPress={() => router.push("/dice")}
        />
      </Card>
      <ThemeDivider />
      <View style={s.row}>
        <Text style={s.heading}>Recursos</Text>
        <Button
          title="+ Recurso"
          quiet
          onPress={() =>
            open({ kind: "resources", name: "", current: "10", max: "10" })
          }
        />
      </View>
      {data.resources.length === 0 && (
        <Text style={s.muted}>
          Adicione vida, sanidade, munição ou qualquer recurso da sua mesa.
        </Text>
      )}
      {data.resources.length > 0 && <Card>
        {data.resources.map((resource, index) => (
          <View key={resource.id} style={{ gap: 4, paddingBottom: index < data.resources.length - 1 ? 14 : 0, borderBottomWidth: index < data.resources.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
            <View style={s.row}>
              <Text style={[s.label, { flex: 1 }]}>{resource.name}</Text>
              <Text style={[s.number, { fontSize: 25, lineHeight: 34, color: colors.text }]}>{resource.current}<Text style={s.muted}> / {resource.max}</Text></Text>
              <Button title="Editar" accessibilityLabel={`Editar ${resource.name}`} quiet style={{ minHeight: 44, paddingHorizontal: 10 }} onPress={() => open({ ...resource, current: String(resource.current), max: String(resource.max), kind: "resources" })} />
            </View>
            <View style={s.row}>
              <ResourcePips current={resource.current} max={resource.max} name={resource.name} color={index % 2 ? colors.secondary : colors.accent} />
              {[-1,1].map((delta) => <Button key={delta} title={delta > 0 ? "+1" : "−1"} accessibilityLabel={`${delta > 0 ? "Aumentar" : "Diminuir"} ${resource.name}`} quiet disabled={delta < 0 ? resource.current === 0 : resource.current === resource.max} style={{ paddingHorizontal: 12 }} onPress={() => update((d) => ({ ...d, resources: d.resources.map((x) => x.id === resource.id ? { ...x, current: clamp(x.current + delta, x.max) } : x) }))} />)}
            </View>
          </View>
        ))}
      </Card>}
      <ThemeDivider />
      <View style={s.row}>
        <Text style={s.heading}>Atributos</Text>
        <Button
          title="+ Atributo"
          quiet
          onPress={() => open({ kind: "attributes", name: "", value: "0" })}
        />
      </View>
      <View style={s.wrap}>
        {data.attributes.map((attribute) => <AttributeSeal key={attribute.id} name={attribute.name} value={attribute.value} modifier={data.presetId === "dnd5e" && abilityNames.includes(attribute.name) ? abilityModifier(attribute.value) : undefined} onPress={() => open({ ...attribute, value: String(attribute.value), kind: "attributes" })} />)}
      </View>
      {data.attributes.length === 0 && (
        <Text style={s.muted}>
          Crie atributos sem fórmulas ou regras fixas.
        </Text>
      )}
      <QuickRollCard />
      <DashboardBlocks />
      <Editor
        title={
          draft?.kind === "character"
            ? "Seu personagem"
            : draft?.id
              ? "Editar campo"
              : "Novo campo"
        }
        visible={!!draft}
        onClose={() => {
          if (!busy) {
            if (cropPhoto) setCropPhoto(null);
            else setDraft(null);
          }
        }}
        overlay={
          cropPhoto ? (
            <CropEditor
              photo={cropPhoto}
              onBusy={setBusy}
              onConfirm={(portrait) => {
                setDraft((d) => ({ ...d, portrait }));
                setCropPhoto(null);
              }}
            />
          ) : null
        }
      >
        {draft && (
          <>
            <Field
              label="Nome"
              maxLength={60}
              value={draft.name}
              onChangeText={(v) => field("name", v)}
            />
            {draft.kind === "character" ? (
              <>
                <Field
                  label="Nome do jogador"
                  maxLength={60}
                  value={draft.playerName}
                  onChangeText={(v) => field("playerName", v)}
                />
                <PortraitEditor
                  draft={draft}
                  onBusy={setBusy}
                  onCropRequest={(photo) => {
                    Keyboard.dismiss();
                    setCropPhoto(photo);
                  }}
                  onChange={(portrait) =>
                    setDraft((d) => ({
                      ...d,
                      portrait,
                      photoKey: portrait ? d.photoKey : null,
                    }))
                  }
                />
                <Field
                  label="Sistema de RPG"
                  maxLength={60}
                  value={draft.system}
                  onChangeText={(v) => field("system", v)}
                />
                <Field
                  label="Descrição / campanha"
                  maxLength={180}
                  value={draft.subtitle}
                  onChangeText={(v) => field("subtitle", v)}
                />
              </>
            ) : draft.kind === "attributes" ? (
              <Field
                label="Valor"
                keyboardType="numbers-and-punctuation"
                value={draft.value}
                onChangeText={(v) => field("value", v)}
              />
            ) : (
              <>
                <Field
                  label="Valor atual"
                  keyboardType="number-pad"
                  value={draft.current}
                  onChangeText={(v) => field("current", v)}
                />
                <Field
                  label="Máximo"
                  keyboardType="number-pad"
                  value={draft.max}
                  onChangeText={(v) => field("max", v)}
                />
              </>
            )}
            {error ? (
              <Text accessibilityRole="alert" style={{ color: colors.red }}>
                {error}
              </Text>
            ) : null}
            <Button
              title={busy ? "Salvando retrato…" : "Salvar alterações"}
              disabled={busy}
              onPress={save}
            />
            {draft.id && (
              <>
                <View style={s.wrap}>
                  <Button
                    title="Mover para cima"
                    quiet
                    disabled={data[draft.kind][0]?.id === draft.id}
                    onPress={() => move(draft.kind, draft.id, -1)}
                  />
                  <Button
                    title="Mover para baixo"
                    quiet
                    disabled={data[draft.kind].at(-1)?.id === draft.id}
                    onPress={() => move(draft.kind, draft.id, 1)}
                  />
                </View>
                <Button
                  title="Remover campo"
                  danger
                  quiet
                  onPress={() => {
                    update((d) => ({
                      ...d,
                      [draft.kind]: d[draft.kind].filter(
                        (x) => x.id !== draft.id,
                      ),
                    }));
                    setDraft(null);
                  }}
                />
              </>
            )}
          </>
        )}
      </Editor>
    </Page>
  );
}





