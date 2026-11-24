import { DiceButton } from "../../components/DeckVisuals";
import { Icon } from "../../components/Icon";
import { useTheme } from "../../state/ThemeProvider";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, Editor, Field, Page } from "../../components/ui";
import { useDeck } from "../../state/DeckProvider";
import { rollDice, rollRecipe } from "../../lib/game";
import { DiceRecipes } from "../../components/DiceRecipes";
export default function DiceRoute() {
  const { data, account } = useDeck();
  return <Dice key={`${account?.id || "guest"}:${data?.id || "empty"}`} />;
}
function Dice() {
  const { colors, s } = useTheme();
  const { data, update } = useDeck();
  const [expression, setExpression] = useState("1d20");
  const [error, setError] = useState("");
  const [clearingHistory, setClearingHistory] = useState(false);
  function record(result) {
    update((d) => ({ ...d, history: [result, ...d.history].slice(0, 50) }));
    setError("");
  }
  function roll(formula = expression) {
    try {
      const result = rollDice(formula);
      update((d) => ({ ...d, history: [result, ...d.history].slice(0, 50) }));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  if (!data)
    return (
      <Page
      showSaveStatus={false}
        title="Deixe o destino decidir."
        subtitle="Crie um personagem para começar a rolar."
      />
    );
  const latest = data.history[0];
  return (
    <Page
      showSaveStatus={false}
      title="Deixe o destino decidir."
      subtitle="Dos testes simples aos grandes momentos."
    >
      <Card>
        <Text style={s.label}>ROLAGEM RÁPIDA</Text>
        <View style={s.wrap}>
          {[4,6,8,10,12,20,100].map((d) => <DiceButton key={d} sides={d} selected={expression === `1d${d}`} onPress={() => { setExpression(`1d${d}`); roll(`1d${d}`); }} />)}
        </View>
        <Field
          label="Fórmula de dados"
          value={expression}
          onChangeText={setExpression}
          maxLength={32}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="2d6+3"
          onSubmitEditing={() => roll()}
        />
        <Text style={s.muted}>
          Combine quantidade, faces e modificador: 2d6+3 ou 1d20-2.
        </Text>
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: colors.red }}>
            {error}
          </Text>
        )}
        <Button
          icon="dice-outline"
          title="Rolar dados"
          onPress={() => roll()}
        />
      </Card>
      <Card variant="hero"
        style={{
          alignItems: "center",
          borderColor: colors.heroBorder,
          paddingVertical: 32,
        }}
      >
        <Text style={s.label}>
          {latest ? (latest.recipeName || latest.expression).toUpperCase() : "O DESTINO AGUARDA"}
        </Text>
        <Text
          accessibilityLiveRegion="polite"
          accessibilityLabel={
            latest ? `Resultado: ${latest.total}` : "Nenhuma rolagem"
          }
          style={[s.number, { fontSize: 82, lineHeight: 100 }]}
        >
          {latest ? latest.total : <Icon name="dice-outline" size={80} />}
        </Text>
        <Text style={[s.muted, { textAlign: "center" }]}>
          {latest
            ? latest.details || `${latest.rolls.join(" + ")}${latest.modifier ? ` ${latest.modifier > 0 ? "+" : "−"} ${Math.abs(latest.modifier)}` : ""}`
            : "Escolha um dado para começar."}
        </Text>
        {latest?.successCount && <Text style={s.label}>SUCESSOS</Text>}
        {!!latest?.outcome && <Text style={s.text}>{latest.outcome}</Text>}
      </Card>
      <DiceRecipes data={data} update={update} onRoll={record} />
      <View style={s.row}>
        <Text style={s.heading}>Últimas rolagens</Text>
        <Text style={s.muted}>{data.history.length} / 50</Text>
      </View>
      {!!data.history.length && (
        <Button
          title="Limpar histórico"
          icon="trash-outline"
          quiet
          danger
          onPress={() => setClearingHistory(true)}
        />
      )}
      {!data.history.length && (
        <Text style={s.muted}>
          Seu histórico aparecerá aqui e continuará salvo entre sessões.
        </Text>
      )}
      {data.history.map((item) => (
        <Card key={item.id}>
          <View style={s.row}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.text}>
                {item.recipeName || item.expression}{" "}
                <Text style={{ color: colors.accent, fontWeight: "800" }}>
                  → {item.total}
                </Text>
              </Text>
              <Text style={s.muted}>
                {new Date(item.date).toLocaleString("pt-BR")}
              </Text>
              <Text style={s.muted}>
                {item.details || `Dados: ${item.rolls.join(", ")}`}
                {!item.details && item.modifier ? ` · Modificador: ${item.modifier}` : ""}{item.outcome ? ` · ${item.outcome}` : ""}
              </Text>
            </View>
            <Button
              title="Repetir"
              quiet
              onPress={() => {
                try {
                  if (item.recipeSnapshot) record(rollRecipe(item.recipeSnapshot, data.attributes));
                  else { setExpression(item.expression); roll(item.expression); }
                } catch (e) { setError(e.message); }
              }}
            />
          </View>
        </Card>
      ))}
      {clearingHistory && (
        <Editor title="Limpar histórico de rolagens?" visible onClose={() => setClearingHistory(false)}>
          <Text style={s.text}>Isso apaga todas as rolagens salvas deste personagem.</Text>
          <Button
            title="Apagar rolagens"
            danger
            onPress={() => {
              update((sheet) => ({ ...sheet, history: [] }));
              setClearingHistory(false);
            }}
          />
          <Button title="Cancelar" quiet onPress={() => setClearingHistory(false)} />
        </Editor>
      )}
    </Page>
  );
}



