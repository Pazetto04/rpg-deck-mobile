import { useTheme } from "../../state/ThemeProvider";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, Editor, Field, Page } from "../../components/ui";
import { useDeck } from "../../state/DeckProvider";
import { uid } from "../../lib/game";
export default function NotesRoute() {
  const { data, account } = useDeck();
  return <Notes key={`${account?.id || "guest"}:${data?.id || "empty"}`} />;
}
function Notes() {
  const { colors, s } = useTheme();
  const { data, update } = useDeck();
  const [selected, setSelected] = useState("first-notebook");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  if (!data)
    return (
      <Page
      pullToRefresh
      showSaveStatus={false}
        title="Toda história deixa pistas."
        subtitle="Crie um personagem para começar seu caderno."
      />
    );
  const notebook =
    data.notebooks.find((n) => n.id === selected) || data.notebooks[0];
  const open = (d) => {
    setDraft(d);
    setError("");
    setDeleting(false);
  };
  const field = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  function save() {
    if (draft.kind === "notebook") {
      if (!draft.name.trim())
        return setError("Informe um nome para o caderno.");
      const entry = { id: draft.id || uid(), name: draft.name.trim() };
      update((d) => ({
        ...d,
        notebooks: draft.id
          ? d.notebooks.map((n) => (n.id === draft.id ? entry : n))
          : [...d.notebooks, entry],
      }));
      setSelected(entry.id);
    } else {
      if (!draft.title.trim())
        return setError("Informe um título para a nota.");
      const entry = {
        id: draft.id || uid(),
        title: draft.title.trim(),
        body: draft.body,
        notebookId: draft.notebookId,
        updatedAt: new Date().toISOString(),
      };
      update((d) => ({
        ...d,
        notes: draft.id
          ? d.notes.map((n) => (n.id === draft.id ? entry : n))
          : [entry, ...d.notes],
      }));
    }
    setDraft(null);
  }
  function remove() {
    update((d) =>
      draft.kind === "notebook"
        ? {
            ...d,
            notebooks: d.notebooks.filter((n) => n.id !== draft.id),
            notes: d.notes.filter((n) => n.notebookId !== draft.id),
          }
        : { ...d, notes: d.notes.filter((n) => n.id !== draft.id) },
    );
    setDraft(null);
  }
  const notes = data.notes
    .filter(
      (n) =>
        n.notebookId === notebook?.id &&
        `${n.title} ${n.body}`
          .toLocaleLowerCase()
          .includes(query.toLocaleLowerCase()),
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <Page
      pullToRefresh
      showSaveStatus={false}
      title="Toda história deixa pistas."
      subtitle="Guarde encontros, ideias e segredos da campanha."
    >
      <View style={s.row}>
        <Text style={s.heading}>Seus cadernos</Text>
        <Button
          title="+ Caderno"
          quiet
          onPress={() => open({ kind: "notebook", name: "" })}
        />
      </View>
      <View style={s.wrap}>
        {data.notebooks.map((n) => (
          <Button
            key={n.id}
            title={n.name}
            quiet={n.id !== notebook?.id}
            onPress={() => setSelected(n.id)}
          />
        ))}
      </View>
      {notebook ? (
        <>
          <Card>
            <View style={s.row}>
              <Text style={s.heading}>{notebook.name}</Text>
              <Button
                title="Editar caderno"
                quiet
                onPress={() => open({ ...notebook, kind: "notebook" })}
              />
            </View>
            <Button
              title="+ Nova nota"
              onPress={() =>
                open({
                  kind: "note",
                  title: "",
                  body: "",
                  notebookId: notebook.id,
                })
              }
            />
          </Card>
          <Field
            label="Buscar neste caderno"
            value={query}
            onChangeText={setQuery}
            placeholder="Um nome, um lugar, uma pista…"
          />
          {!notes.length && (
            <Card>
              <Text style={s.heading}>
                {query
                  ? "Nenhuma pista encontrada."
                  : "O primeiro capítulo é seu."}
              </Text>
              <Text style={s.muted}>
                {query
                  ? "Tente buscar por outras palavras."
                  : "Crie uma nota para registrar sua próxima sessão."}
              </Text>
            </Card>
          )}
          {notes.map((n) => (
            <Card key={n.id}>
              <Text style={s.heading}>{n.title}</Text>
              <Text style={s.muted}>
                {new Date(n.updatedAt).toLocaleString("pt-BR")}
              </Text>
              <Text numberOfLines={4} style={s.text}>
                {n.body || "Sem conteúdo."}
              </Text>
              <Button
                title="Abrir nota"
                quiet
                onPress={() => open({ ...n, kind: "note" })}
              />
            </Card>
          ))}
        </>
      ) : (
        <Card>
          <Text style={s.heading}>Uma nova campanha?</Text>
          <Text style={s.muted}>Crie seu primeiro caderno para começar.</Text>
        </Card>
      )}
      <Editor
        title={
          draft?.kind === "notebook"
            ? "Caderno de campanha"
            : "Nota da campanha"
        }
        visible={!!draft}
        onClose={() => setDraft(null)}
      >
        {draft && (
          <>
            {draft.kind === "notebook" ? (
              <Field
                label="Nome do caderno"
                maxLength={60}
                value={draft.name}
                onChangeText={(v) => field("name", v)}
              />
            ) : (
              <>
                <Field
                  label="Título da nota"
                  maxLength={120}
                  value={draft.title}
                  onChangeText={(v) => field("title", v)}
                />
                <Field
                  label="Anotações"
                  multiline
                  value={draft.body}
                  onChangeText={(v) => field("body", v)}
                  placeholder="O que aconteceu na mesa?"
                />
                <Text style={s.label}>CADERNO</Text>
                <View style={s.wrap}>
                  {data.notebooks.map((n) => (
                    <Button
                      title={n.name}
                      key={n.id}
                      quiet={draft.notebookId !== n.id}
                      onPress={() => field("notebookId", n.id)}
                    />
                  ))}
                </View>
              </>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: colors.red }}>
                {error}
              </Text>
            )}
            <Button title="Salvar" onPress={save} />
            {draft.id &&
              (deleting ? (
                <Card>
                  <Text style={{ color: colors.red }}>
                    {draft.kind === "notebook"
                      ? "Excluir este caderno e todas as notas dele? Esta ação é permanente."
                      : "Excluir esta nota permanentemente?"}
                  </Text>
                  <Button
                    title="Confirmar exclusão"
                    danger
                    quiet
                    onPress={remove}
                  />
                  <Button
                    title="Cancelar exclusão"
                    quiet
                    onPress={() => setDeleting(false)}
                  />
                </Card>
              ) : (
                <Button
                  title={
                    draft.kind === "notebook"
                      ? "Excluir caderno"
                      : "Excluir nota"
                  }
                  danger
                  quiet
                  onPress={() => setDeleting(true)}
                />
              ))}
          </>
        )}
      </Editor>
    </Page>
  );
}


