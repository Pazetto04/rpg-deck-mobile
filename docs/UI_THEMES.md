# UI dos nove temas

Implementação baseada no protótipo visual fornecido pelo usuário, preservando a ficha universal, personagens, sistemas, receitas de dados, cadernos, blocos personalizados, conta e persistência existentes.

## Identidade de cada tema

- Default: Cormorant, cantos suaves e moldura simples.
- Infernal: Cinzel, cortes em lâmina, moldura dupla e brilho de brasa.
- Blood: Cinzel, cantos retos e moldura dupla escarlate.
- Divine: Cinzel, curvas amplas, moldura dourada e fundo azul.
- Ocean: Cormorant, cantos assimétricos de maré e brilho azul.
- Woods: IM Fell DW Pica, cantos de folha e tons orgânicos.
- Vacum: Space Grotesk, curvas orbitais e brilho roxo/rosa.
- Frost: Space Grotesk, cantos realmente chanfrados em SVG e moldura de gelo.
- Parchment: IM Fell DW Pica, papel claro, cantos discretos e moldura sépia.

As fontes de exibição se aplicam a títulos, nomes e números. Space Grotesk regular mantém a legibilidade de formulários e textos pequenos. TTFs estão incluídos em `assets/fonts`, carregados por `expo-font`; os temas não dependem de Google Fonts ou de outra rede em tempo de execução. Arquivos vieram do repositório oficial `expo/google-fonts`; as quatro licenças SIL OFL estão em `assets/fonts/licenses` e devem acompanhar a distribuição.

## Componentes e comportamento

`src/lib/themes.js` reúne cor, fonte, cantos e moldura. `themeGeometry.js` contém os contornos compartilhados; `SurfaceBackdrop` desenha as molduras com `react-native-svg` 15.16.0, compatível com Expo SDK 58 e incluído no Expo Go. Eventos de layout idênticos reaproveitam o estado para evitar ciclos de renderização.

A Ficha tem retrato/carta com a moldura do tema, divisores ornamentais, recursos em losangos e atributos em selos de três colunas que continuam editáveis ao tocar. Até 20 unidades são representadas individualmente; recursos maiores usam até 20 marcadores proporcionais, com o valor exato sempre escrito e anunciado para acessibilidade. Os botões +1/−1 e a edição de limites continuam disponíveis.

A rolagem rápida na Ficha usa silhuetas d4/d6/d8/d12/d20 e grava no mesmo histórico do personagem. Dados mantém também d10/d100, fórmulas e receitas avançadas. O resultado inicial é um traço, sem inventar uma rolagem. O histórico mantém seu limite de 50 entradas. Os blocos personalizados continuam disponíveis abaixo dos campos principais.

Opções → Temas mostra prévias de fonte, cantos, moldura e paleta dos nove temas. Os IDs salvos não mudaram; trocar de tema não remonta a navegação nem altera fichas. A saudação personalizada e a ocultação das linhas de salvamento em Ficha/Dados/Cadernos foram mantidas.

## Verificação visual e manual

Os nove temas foram selecionados e conferidos em uma sessão web isolada na porta 8084, com viewport de celular de 390 × 844. Foram conferidas as quatro famílias de fonte pelo estilo efetivamente renderizado. Houve teste de troca/criação de personagem, edição de Força e seu modificador, ajuste de recurso, rolagens d20/d100, histórico e tema após recarregar. A página não apresentou overflow horizontal em 320 px ou 1280 px; o console não registrou erros. Nenhuma conta real ou ficha existente do usuário foi modificada.

Capturas reais estão em `.expo/theme-preview`, incluindo `nine-themes.jpg` e `frost-details.jpg`. A inspeção visual em Android/iOS físicos ainda deve conferir o teclado, o recorte de imagens, texto ampliado e a aparência de sombras, que pode variar por plataforma.

Para rodar: `npm ci`, depois `npm start`. Escolha **Opções → Temas** para aplicar as atmosferas. Não há mudança de banco ou de backend neste trabalho.

Validação final: 108 testes passaram, incluindo geometria dos cantos, pips para recursos grandes, fontes locais/licenças, eventos de layout repetidos, rolagem rápida e troca de tema sem remontar o app. Lint e typecheck passaram. Exports Android/iOS/web concluídos em `.expo/theme-prototype-export`, com os sete arquivos de fonte incluídos nos bundles. A prévia web ficou disponível em `http://localhost:8084`; use uma origem/porta isolada para repetir os testes sem alterar o cache real do usuário. A validação visual em aparelhos físicos continua como etapa manual.
