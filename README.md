# RPG Deck

Companheiro individual de RPG de mesa em **JavaScript, React Native e Expo SDK 58**. A interface está em português, com tema escuro e navegação por abas usando Expo Router.

## Ícones locais

O projeto usa **Ionicons**, via `@react-native-vector-icons/ionicons`, com a fonte carregada por `expo-font`. O componente compartilhado está em `src/components/Icon.js`: use `<Icon name="dice-outline" size={22} />` ou a propriedade `icon="dice-outline"` de `Button`.

O arquivo TTF vem do pacote instalado e é incluído por um import estático local. Os exports Android, iOS e web incluem a fonte como asset; não há CDN, Google Fonts ou busca de ícones em uma API. A instalação inicial das dependências exige acesso ao registro de pacotes; depois disso os ícones funcionam sem internet no app instalado. Na versão web, os arquivos são servidos junto do próprio app: abrir o site sem qualquer servidor exige um cache offline/PWA, que não faz parte deste MVP.

O carregamento inicial aguarda a fonte para evitar símbolos ausentes. Ícones decorativos ficam ocultos dos leitores de tela; nomes e rótulos dos controles são preservados. As cores acompanham o tema ativo. Uma development build anterior deve ser reconstruída para incorporar as novas dependências e configurações nativas.

Referência: [guia oficial da biblioteca para Expo](https://github.com/oblador/react-native-vector-icons/blob/master/docs/SETUP-EXPO.md). Verificado nesta atualização: 26 testes, lint, verificação dos arquivos JavaScript, compatibilidade de dependências e exports Android/iOS/web; fonte TTF presente nos assets exportados e renderização conferida no navegador.

## Aparência e temas

Em **Opções → Temas**, você pode mudar a aparência de todo o aplicativo. Toque em uma paleta para aplicar e salvar imediatamente. O tema é compartilhado entre seus personagens neste aparelho e volta ao reabrir o app; é salvo separadamente das fichas, sem alterar personagens, fotos, notas ou sistemas.

Temas incluídos: **Default** (aparência original), **Infernal** (vermelho escuro e laranja), **Blood** (vermelho escuro e escarlate), **Divine** (prata, ouro e azul), **Ocean** (azuis), **Woods** (verdes), **Vacum** (roxo e rosa), **Frost** (grafite e gelo ciano) e **Parchment** (papel claro e sépia).

As paletas cobrem páginas, ficha, retratos, formulários, modais, recursos, botões, navegação e barra de status. A seleção mostra uma marca e um estado acessível, além da cor. Se o salvamento falhar, a aba permite tentar novamente. Um identificador de tema indisponível abre o tema Default. Não há novas dependências nativas nesta atualização.

Para verificar: alterne temas em **Opções**, navegue pelas outras abas, abra **Editar perfil** e confira os campos; recarregue o app e alterne personagens para confirmar que a preferência foi mantida. Teste também o tema claro Parchment. Os testes verificam a recuperação dos identificadores e contraste mínimo de 4,5:1 para textos e botões nas superfícies usadas pelas paletas.

## Personagens, retratos e sistemas

- Use **Trocar → + Criar personagem** para criar uma ficha independente. Escolha um sistema, informe personagem e jogador e comece a jogar. O seletor aparece em todas as abas; cada personagem possui seus próprios atributos, recursos, cadernos, notas e histórico de dados. A seleção ativa é salva.
- Em **Editar perfil**, informe o jogador e escolha uma foto. O botão **Ajustar recorte** abre um diálogo dedicado, sem a área de rolagem do perfil. Arraste com um dedo para mover e use dois dedos para ampliar/reduzir de 1× a 4×, mantendo o ponto entre os dedos como referência. Os botões de zoom continuam disponíveis, com setas e redefinição nas telas maiores. Confirme **Usar este recorte** e depois **Salvar alterações**. **Ajustar recorte** reabre a versão original normalizada, sem acumular cortes; cancelar mantém a foto anterior.
- Fotos são processadas e armazenadas apenas no aparelho. A origem é reduzida a até 1024 px no maior lado; o retrato final tem 384×384 px. As imagens ficam em chaves separadas do deck, com limite de 1,5 milhão de caracteres por imagem armazenada. Falhas de permissão, formato ou armazenamento aparecem na interface. Retratos substituídos são removidos somente depois de salvar a ficha que referencia a nova foto.
- Use **Ficha → Meus sistemas e presets** para criar um sistema, copiar os modelos incluídos ou salvar a ficha atual como modelo. Edite atributos e recursos iniciais e reutilize o preset em novos personagens. A edição de um preset não altera fichas existentes. Aplicar um preset à ficha atual exige confirmação e substitui seus atributos e recursos; preserva perfil, foto, notas e rolagens.
- O modelo **D&D 5e** inclui as seis habilidades (inicialmente 10), modificadores calculados, CA, iniciativa, proficiência, deslocamento, pontos de vida, dados de vida e inspiração. São valores de partida ajustáveis, não um gerador de personagens: ajuste classe, nível e recursos à mesa. Não automatiza magias, perícias, salvaguardas, inventário ou progressão. Modificadores das seis habilidades aparecem no preset D&D incluído. Referência: [regras gratuitas de D&D — habilidades e modificadores](https://www.dndbeyond.com/sources/dnd/br-2024/playing-the-game).
- Dados da versão anterior são migrados automaticamente para o primeiro personagem, mantendo a ficha, cadernos, notas e rolagens. Antes da primeira gravação do novo formato, a cópia anterior é preservada em `@rpg-deck/v1-backup`. Um formato inválido bloqueia a gravação, sem redefinir seu deck.

Após instalar estas mudanças, reinicie o servidor do Expo. Se estiver usando uma development build anterior, reconstrua-a para incluir `expo-image-picker` e `expo-image-manipulator`. O app só solicita acesso à biblioteca para selecionar uma foto; não usa câmera ou microfone.

## MVP

- **Ficha universal:** nome, descrição e sistema livres; crie, edite, remova e reordene atributos e recursos. Os atributos aceitam inteiros positivos e negativos, sem impor regras de um sistema. Os recursos possuem valor atual, máximo e controles de +1/−1.
- **Dados:** d4, d6, d8, d10, d12, d20 e d100; fórmulas como `2d6+3` e `1d20-2`; resultados individuais, total e histórico das últimas 50 rolagens, com repetição. Limite de 100 dados por rolagem e 1000 faces por dado. Os resultados usam `Math.random`, sem pretensão de aleatoriedade criptográfica.
- **Cadernos:** organize campanhas, crie e edite notas, busque por título/conteúdo e mova notas entre cadernos. Exclusões de notas e cadernos exigem confirmação; excluir um caderno também exclui suas notas.
- **Persistência:** AsyncStorage local, sem conta ou servidor. Escritas são serializadas para preservar a ordem das alterações. O indicador só confirma o salvamento após a escrita; falhas permitem tentar novamente. Dados incompatíveis ou ilegíveis são preservados, e a edição é bloqueada até conseguir lê-los.

O projeto original continha somente o starter do Expo. Os assets, a licença e os arquivos originais `App.js` e `index.js` foram preservados. A entrada ativa agora é `expo-router/entry`, com as telas em `src/app/`.

## Executar

Requer Node.js LTS compatível com o SDK 58 e npm.

```powershell
cd H:\0Projects\RPGDeck\rpg-deck
npm install
npm start
```

No terminal do Expo, pressione `w` para web ou `a` para um emulador Android configurado. Para abrir diretamente no navegador:

```powershell
npm run web
```

Para um aparelho físico, use um Expo Go que suporte o SDK 58, ou uma development build compatível. Durante a transição de SDKs, a versão pública do Expo Go pode ainda não suportar o SDK 58; consulte a documentação oficial antes de trocar o SDK. Não foram criadas pastas nativas manualmente. Builds de iOS locais exigem macOS; uma build em nuvem pode ser produzida com EAS.

Documentação: [SDK 58](https://docs.expo.dev/versions/v58.0.0/), [Expo Router](https://docs.expo.dev/router/introduction/), [development builds](https://docs.expo.dev/develop/development-builds/introduction/).

## Verificações

```powershell
npm test
npm run lint
npm run typecheck
npx expo install --check
npx expo export --platform web
```

`typecheck` verifica os arquivos JavaScript usando `checkJs`; o app permanece em JavaScript. Os testes usam o runner nativo do Node e cobrem fórmulas inválidas, limites das rolagens, modificadores, limites dos recursos e validação do formato persistido.

Verificado nesta implementação (10/11/2026): 26 testes passaram, lint e typecheck passaram, as dependências passaram em `expo install --check` e os bundles Android, iOS e web foram exportados. No navegador foram verificados perfil, ajuste de recurso, fórmula com modificador, erro de fórmula inválida, criação e busca de nota e persistência após recarregar, além do layout em largura de 390 px. Também foram verificados no navegador criação e troca de personagens, nome do jogador, upload, zoom/posição/recorte e persistência do retrato, criação de preset personalizado e criação de personagem a partir dele, cancelamento de aplicação de preset e preservação das notas anteriores. Os bundles nativos foram compilados; o app ainda precisa ser exercitado em um aparelho físico ou emulador.

O `npm audit` registrou 12 avisos moderados na cadeia das ferramentas Expo/ESLint, sem avisos altos ou críticos. Não foi aplicado `npm audit fix --force`, pois a correção sugerida troca as versões principais do SDK/configuração. Revise os avisos ao atualizar o SDK.

### Roteiro manual

1. Edite o perfil, adicione um atributo negativo e um recurso; reordene os campos. Teste +1/−1 nos limites zero e máximo.
2. Role `2d6+3` e `1d20-2`, repita uma rolagem e tente `0d20` e `101d6`; as duas últimas devem mostrar erro sem criar resultado.
3. Crie dois cadernos, escreva uma nota longa, edite e mova a nota para o outro caderno; teste a busca. Confira cancelar e confirmar exclusão.
4. Confira o status “Salvo neste aparelho” em Dados, Notas ou Opções, feche e reabra o app. Confira perfil, campos, recursos, cadernos, notas e histórico.
5. Crie um segundo personagem com D&D 5e; altere vida e jogador, escolha uma imagem, ajuste zoom/posição e salve. Recarregue e confira retrato e seleção ativa. Abra novamente o recorte e teste cancelar.
6. Crie um preset com atributos e recursos próprios e use-o em outro personagem. Edite o preset e confirme que as fichas existentes continuam iguais. Teste cancelar a aplicação de um preset.
7. Alterne personagens a partir das três abas: confira que recursos, notas, histórico e rascunhos não aparecem em outra ficha.
8. Confira teclado, arrastar o recorte, pinçar com dois dedos, alternar entre um e dois dedos, girar o aparelho durante o recorte, permissões negadas, rolagem da tela e modais em um aparelho Android/iOS e em largura pequena no navegador.

## Estrutura e limites

`src/app/` contém as três telas e o navegador; `src/components/controls.js` concentra controles; `src/components/themeStyles.js` cria os estilos para cada paleta; `src/state/ThemeProvider.js` salva e distribui o tema; `src/lib/themes.js` define as paletas; `src/components/ui.js` compõe as páginas e o seletor; `src/state/DeckProvider.js` gerencia hidratação e persistência; `src/lib/game.js` contém dados e validação legada; `src/lib/characters.js` gerencia migração, presets e geometria do recorte; `src/lib/portraits.js` processa e armazena fotos.

Este MVP gerencia **vários personagens**, sistemas reutilizáveis e cadernos independentes. Inclui conta e sincronização opcional com Supabase, preservando o modo offline. Exportação/importação de arquivos, um motor completo de regras e integração multiplayer não estão implementados. O armazenamento local não é criptografado nem serve como backup: limpar os dados do app/navegador ou desinstalar o app pode apagar seu deck. Notas em edição só são persistidas ao tocar em **Salvar**; **Fechar** descarta o rascunho.


## Recorte em diálogo dedicado

O recorte usa a mesma janela nativa do editor, trocando o conteúdo visível para um diálogo dedicado. Isso evita empilhar janelas nativas no iOS. A ficha permanece montada e oculta, sem rolagem ou foco acessível durante o recorte; os campos ainda não salvos são preservados. Cancelar ou usar o botão Voltar retorna ao perfil sem aplicar o rascunho do recorte. **Usar este recorte** gera a prévia e retorna ao perfil; **Salvar alterações** continua sendo necessário para persistir a foto. O teclado é dispensado ao abrir o recorte.

A área da imagem captura o gesto completo. Pinça e movimento com dois dedos podem ocorrer juntos; adicionar ou levantar um dedo redefine a referência para evitar saltos. A geometria permanece dentro dos limites da imagem, e o zoom é limitado a 1×–4×. A janela adapta o tamanho da imagem e mantém os controles visíveis em modo retrato e paisagem. Não foram adicionadas dependências.

Verificações: 26 testes, incluindo movimento, pinça fora do centro, pan com dois dedos, limites, troca de dedos e redimensionamento; lint e typecheck passaram. No navegador foram conferidos diálogo independente, movimento da imagem, zoom por botões, aplicação, cancelamento e preservação do rascunho do perfil, em largura de telefone e em modo paisagem. Os bundles Android, iOS e web foram exportados. O gesto real com dois dedos ainda precisa ser exercitado num aparelho físico.


## Sistemas na Ficha e exclusão de personagens

**Meus sistemas e presets** fica diretamente na aba **Ficha**, abaixo do seletor de personagens. A janela do elenco contém somente seleção e criação de personagens. Os modelos continuam disponíveis ao criar um novo personagem.

Em **Opções → Apagar todos os personagens**, a confirmação mostra quantos personagens serão removidos e exige digitar **APAGAR** antes de habilitar a exclusão final. Esta ação remove fichas, cadernos, notas, histórico de dados, retratos persistidos (inclusive referências antigas) e a cópia de migração de personagens. Presets personalizados e o tema são mantidos. Não apaga a biblioteca de fotos do aparelho.

A exclusão é serializada com os salvamentos pendentes, e o app primeiro salva uma lista de personagens vazia. Se essa gravação falhar, os personagens e retratos são mantidos. A limpeza dos retratos e da cópia antiga ocorre depois; se ela falhar, o app continua vazio e permite tentar novamente, sem restaurar os personagens. Nenhum personagem inicial é recriado no próximo início. Ficha, Dados e Cadernos exibem um estado vazio com opção para criar personagem; os sistemas continuam acessíveis pela Ficha.

Verificação desta atualização: 26 testes passaram, incluindo exclusão com armazenamento isolado, preservação de presets/tema, recarregamento de elenco vazio e falhas de gravação/limpeza. No navegador foram conferidos a nova posição do botão, o gerenciador separado, confirmação bloqueada sem o texto exato e cancelamento. Os personagens salvos do usuário não foram apagados durante os testes.


## Menu de opções e limpeza dos sistemas personalizados

A aba **Opções** agora apresenta três ações: **Temas**, **Apagar todos os personagens** e **Limpar meus sistemas de RPG**. Cada opção usa um botão com ícone, descrição e indicação do estado atual.

**Temas** abre a página `/options/themes`, dentro da navegação de Opções, com as mesmas nove paletas e um botão para voltar. O caminho `/options` continua sendo a entrada do menu.

**Limpar meus sistemas de RPG** mostra a quantidade de presets personalizados e exige digitar **LIMPAR** antes da confirmação final. Apenas os templates criados pelo usuário são removidos. D&D 5e, Sistema livre, a preferência de tema, todos os personagens, suas fichas, retratos, cadernos, notas e rolagens são preservados. Personagens criados a partir de um preset removido mantêm os valores já copiados e o nome do sistema. A ação fica indisponível quando não há sistemas personalizados.

A limpeza é salva na mesma fila usada pelos demais dados, sem competir com a exclusão de personagens. Se a gravação falhar, os presets permanecem salvos e a interface permite tentar novamente. As duas ações destrutivas não podem executar ao mesmo tempo.

Verificação desta atualização: 26 testes passaram, incluindo a preservação dos personagens e das demais chaves de armazenamento ao limpar presets, limpeza com elenco vazio e falha de gravação. Lint e typecheck passaram; os bundles Android, iOS e web foram exportados. Arquivos temporários de build e cache da prévia foram direcionados para `.expo/settings-build-temp` e `.expo/settings-preview-temp` no disco H:, sem modificar as variáveis globais do Windows. A inspeção visual automática desta atualização ficou pendente porque a ferramenta de controle do navegador não conseguiu iniciar. Nenhuma exclusão foi executada nos dados reais do usuário.

### Receitas de dados (offline)

Em **Dados → Minhas receitas → Criar receita**, escolha o nome, quantidade e faces. Some até dois atributos à quantidade e até dois ao modificador; os valores são recalculados ao rolar. Valores são usados diretamente, sem modificadores automáticos de D&D. Operações: somar, manter N maiores/menores ou contar sucessos por dado ≥ limite. Um alvo opcional compara o resultado com ≥ ou ≤ (inclusive).

Atalhos abrem modelos editáveis de vantagem, desvantagem e pool de sucessos. **Testar receita** não adiciona ao histórico. Salve para obter um botão de rolagem; edição e exclusão são por personagem. O histórico mostra dados, dados mantidos, modificador e alvo. **Repetir** usa as regras registradas com os atributos atuais; referências removidas pedem correção em vez de assumir zero.

**Salvar ficha atual como preset** inclui suas receitas. Criar um personagem ou aplicar o preset copia as receitas com novas referências aos atributos. Aplicar um preset substitui atributos, recursos e receitas após confirmação. Dados antigos continuam válidos sem receitas. Rerrolagens e dados explosivos ficam para uma próxima etapa.

Verificação manual: crie `4d6`, mantenha os 3 maiores, teste e salve; role e repita no histórico. Crie um pool com quantidade base zero e dois atributos; altere um atributo na Ficha e role novamente. Troque de personagem e reabra o app para conferir isolamento e persistência. Salve a ficha como preset e crie outro personagem com ele; confirme que referências funcionam independentemente.

Verificação das receitas (11/11/2026): 33 testes passaram, lint sem avisos e typecheck passaram. Exports Android/iOS/web concluídos em `.expo/recipe-export`, com temporários em `.expo/recipe-build-temp` no H:. Sem novas dependências. A ferramenta de navegador não conseguiu iniciar; verificação visual e interação em aparelho continuam pendentes. Nenhum dado real foi apagado nos testes.

### Editor de receitas simplificado

O formulário começa por nome, quantidade/faces lado a lado e o tipo de resultado. Toque em **Resultado** para escolher a operação; apenas os campos exigidos por ela aparecem. **Ajustes opcionais** reúne modelos iniciais, bônus, vínculos de atributos e alvo, com resumo das configurações ativas mesmo fechado. Os seletores de atributos também abrem sob demanda. Fechar uma seção mantém seus valores.

Na lista de receitas, **Rolar** é a ação principal; **⋯** revela editar/excluir. Modelos ficam em **Criar → Ajustes opcionais → Começar com modelo**. A prévia e as ações de salvar/testar continuam disponíveis no formulário. Para revisar no celular, crie uma receita simples; abra e feche os ajustes de uma receita existente com atributos/alvo e confira que nada muda ao salvar.

### Blocos personalizáveis na Ficha

Abra **Ficha → Meus blocos → Adicionar** e escolha:

- **Contador:** valor com botões de incremento; mínimo, máximo e passo configuráveis em uma seção opcional.
- **Texto:** até 5000 caracteres, com prévia de quatro linhas e opção de ler tudo.
- **Checklist:** até 30 caixas de seleção; marcações rápidas e lista compacta de cinco itens.
- **Relógio:** progresso com 4, 6, 8, 10 ou 12 segmentos e controles de avanço/retorno.
- **Barra de progresso:** valor atual e meta, porcentagem e controles rápidos.
- **Gráfico:** barras com até 12 valores próprios, ou os atributos atuais da ficha automaticamente. Valores negativos aparecem à esquerda do zero e positivos à direita; as barras compartilham a mesma escala.

Toque no título de um bloco para recolher/expandir. O menu **⋯** permite editar, subir/descer e excluir com confirmação. A posição, os valores, o texto e o estado recolhido ficam salvos por personagem, sem conexão. Há limite de 50 blocos por personagem.

**Salvar ficha atual como preset** inclui os blocos com seus valores atuais. Novos personagens recebem cópias independentes, inclusive das caixas e pontos do gráfico. Aplicar um preset substitui os blocos junto com os atributos, recursos e receitas, após confirmação. Presets sem blocos aplicam uma lista vazia. Fichas antigas continuam válidas sem alterações manuais.

Para testar no celular: crie um bloco de cada tipo; confira limites do contador, conclusão e retorno de um relógio, marcação de caixas e gráfico com valores positivos/negativos/zero. Recolha e reordene blocos, troque de personagem e reabra o app para verificar persistência. Salve como preset e crie outro personagem; alterar uma caixa ou valor nele não deve mudar o original. Em gráfico de atributos, altere um atributo da Ficha e confira o gráfico. Os testes automatizados usam dados isolados.

Verificação dos blocos: 40 testes, lint e typecheck passaram; exports Android/iOS/web concluídos em `.expo/blocks-export`, com temporários em `.expo/blocks-build-temp`, no H:. Sem novas dependências. A ferramenta do navegador não conseguiu iniciar; inspeção visual e interação em aparelho ainda precisam ser realizadas. Nenhum personagem real foi apagado durante os testes.

## Preparação para Supabase

A configuração do banco está em `supabase/migrations/20261111000100_initial_cloud.sql`. O passo a passo de Auth, bucket privado, chaves públicas e contrato de sincronização está em [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). Há um modelo `.env.example` e um teste opcional de isolamento de contas em `supabase/tests/ownership.sql`, que requer dois usuários de teste e desfaz suas gravações.

A integração de login, callbacks, importação e cache por conta está descrita na seção seguinte. A migração inicial deve ser aplicada uma única vez; o teste SQL de isolamento requer duas contas de desenvolvimento. Os dados locais antigos são preservados.

## Login e sincronização com uso offline

Abra **Opções → Conta e sincronização** para entrar/criar conta, reenviar confirmação, recuperar senha, importar explicitamente fichas do modo local e acompanhar envios. Cada projeto/conta tem um cache independente; sair retorna ao modo local e mantém os envios pendentes na conta original. Dados antigos são preservados no modo local e não são enviados automaticamente ao fazer login.

Alterações são salvas no aparelho antes de serem enviadas. A sincronização usa revisões e preserva uma cópia local em conflitos; inclui personagens completos, presets personalizados, retratos e cortes. A exclusão em uma conta é sincronizada com os outros aparelhos e tem aviso na confirmação. Exclusão no modo local preserva contas. Imagens antigas/em cache são retidas nesta primeira integração para proteger referências e envios pendentes.

Veja [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) para configuração e testes manuais. Nenhuma migração nova é necessária além da configuração inicial. A chave já usada em `EXPO_PUBLIC_SUPABASE_KEY` também é aceita. Não foi criado usuário real nem enviado e-mail durante os testes automatizados. Use um único tab web por aparelho para edições offline; coordenação entre tabs simultâneos ainda não está implementada.


Verificação desta integração: 59 testes passaram; lint e typecheck passaram; exports Android/iOS/web concluídos em `.expo/sync-export`, com temporários em `.expo/sync-build-temp` no disco H:. A rota `/options/account` respondeu HTTP 200. As tabelas configuradas recusaram SELECT anônimo com código 42501. A ferramenta de navegador não iniciou; cadastro, entrega de e-mails, recuperação, Storage autenticado e sincronização real entre dois aparelhos continuam no roteiro de verificação manual.

## Primeiro acesso e cadastro

O primeiro acesso abre a tela de login, com a opção **Continuar sem conta** para uso offline. O cadastro pede nome de exibição, e-mail, senha e confirmação. As senhas precisam coincidir; um popup após o cadastro aceito orienta a confirmação por e-mail. Todos os campos de senha têm mostrar/ocultar. O nome é salvo nos metadados do Supabase Auth, sem alteração do esquema do banco. Veja o roteiro de teste em `docs/SUPABASE_SETUP.md`.

## Perfil do jogador

Na **Ficha**, toque no avatar circular no canto superior direito para alterar foto/nome ou sair. A borda segue o tema e a imagem padrão está incluída no app. O editor oferece recorte com arraste e pinça. Contas usam o bucket privado existente e metadados do Supabase Auth; não há nova migração. Fotos carregadas ficam disponíveis offline; salvar alterações no perfil da conta requer conexão. No modo sem conta, o perfil é salvo localmente. Veja os detalhes e o roteiro manual em `docs/SUPABASE_SETUP.md`.

## Alterar senha

Abra **Ficha → avatar → Alterar senha**, informe a senha atual, a nova senha e a confirmação. Todos os campos oferecem mostrar/ocultar. A atualização usa o Supabase Auth e precisa de conexão; não exige SMTP, template de e-mail ou alteração SQL. O roteiro de testes está em `docs/SUPABASE_SETUP.md`.

## Exclusão da conta e saudação da Ficha

A Ficha mostra **Saudações, {nome de exibição}!** e **Onde suas escolhas nos levarão hoje?**, sem as linhas de status de salvamento/conta. Erros de persistência continuam visíveis. O nome usa a conta conectada ou o perfil do modo local.

**Opções → Excluir conta** solicita a senha atual e a confirmação `EXCLUIR`. Requer publicar a Edge Function `delete-account`, conforme `docs/DELETE_ACCOUNT_SETUP.md`. Sem essa publicação, o app mostra que o backend não está disponível e preserva os dados locais. A função valida a identidade, limpa fotos privadas e exclui a conta; as tabelas existentes removem seus dados por cascade. O modo local e outras contas são preservados. Nenhuma exclusão real foi executada nos testes.


## UI do protótipo dos nove temas

Os nove temas agora têm as fontes e os cantos do protótipo, além das paletas: Cormorant, Cinzel, IM Fell e Space Grotesk incluídas localmente, molduras temáticas, recursos em losangos, selos editáveis de atributo e dados com silhueta. Opções → Temas apresenta as novas prévias. Ficha e Dados compartilham o histórico de rolagens. Veja `docs/UI_THEMES.md` para os detalhes, licenças e verificações.

## Atualizar a conta puxando a tela

No topo de **Ficha**, **Cadernos** ou **Opções**, puxe para baixo para sincronizar alterações de outros aparelhos, incluindo nome e foto do perfil. Na web, use o ícone de atualizar no cabeçalho. Falhas mantêm os dados locais e permitem tentar novamente. Não há alteração de banco ou backend. Veja `docs/PULL_TO_REFRESH.md` para comportamento e testes em dois aparelhos.

Campanhas: veja docs/CAMPAIGNS.md para ativar tabelas, armazenamento privado e avisos de sessão no Supabase. A função delete-account também deve ser republicada com a versão atualizada.
