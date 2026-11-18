# Navegação D20

A barra inferior usa um único botão D20 com desenho SVG local. Ao tocar, abre um menu com Ficha, Dados, Cadernos, Campanhas e Opções. O menu destaca a página atual; avisos não lidos de Campanhas aparecem no D20 e na entrada correspondente.

O componente src/components/DeckNavigation.js usa o contrato instalado no Expo Router SDK 58: emitter.emit e navigateToTab(route.key). Não trocar por exemplos antigos que recebem navigation. Os destinos continuam no mesmo navegador de abas para preservar o estado das páginas. O dock respeita os insets de segurança e não usa callbacks de layout que alteram estado.

Janelas principais usam X. Subetapas usam seta para voltar, como novo personagem, confirmação de aplicação de preset, alteração de senha e recorte. Os botões mantêm rótulos de acessibilidade e área de toque de 44 px.

Verificação: 128 testes aprovados, lint/typecheck e exports Android/iOS/web aprovados. Navegação nas cinco páginas, preservação da fórmula em Dados e controles X/seta verificados no navegador a 390 px, sem erros de console. A interação em um aparelho físico ainda requer teste manual.

## Dock de vidro por plataforma

O fundo da seção inferior agora fica sobre a página, com o D20 nítido acima dele. O conteúdo pode passar atrás do vidro durante a rolagem, e recebe espaço inferior suficiente para que o último controle possa ser alcançado.

- iOS 26 ou superior: Liquid Glass nativo quando isGlassEffectAPIAvailable e isLiquidGlassAvailable confirmam suporte no aparelho e no binário. O efeito acompanha a aparência clara/escura do tema. Reduce Transparency usa fundo opaco.
- iOS anterior: blur fosco.
- Android 12 (SDK 31) ou superior, incluindo Samsung: expo-blur com BlurTargetView por cena e dimezisBlurViewSdk31Plus. Cada aba tem seu próprio alvo; o dock nunca captura a si mesmo. Em versões anteriores, a biblioteca usa um fundo translúcido de menor custo.
- Web: blur via backdrop-filter e tonalidade do tema; navegadores sem suporte mantêm a tonalidade de fundo.

Dependências instaladas com expo install: expo-glass-effect e expo-blur. São módulos incluídos no Expo Go compatível com SDK 58. Reinicie o Expo após atualizar dependências. Se estiver usando um development build próprio, gere um novo binário para incluir os módulos nativos adicionados.

Verificação: 130 testes aprovados, typecheck e lint aprovados. No navegador a 390 px, confirmou-se saturate(1.8) blur(16px), menu funcionando, ícone nítido e nenhum erro de console. Os efeitos nativos ainda precisam ser conferidos em iPhone e Android físicos.

Referências: https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/ e https://docs.expo.dev/versions/v58.0.0/sdk/blur-view/.

## Animações

A interface usa a instalação existente de react-native-reanimated 4.7.1, sem novas dependências. O MotionProvider acompanha Reduce Motion do sistema (inclusive mudanças em tempo real) e ignora respostas iniciais atrasadas para preservar uma preferência recém-alterada.

- Abas: fade de 180 ms configurado no navegador; o estado das telas é preservado.
- Janelas e menu: entrada com FadeInUp de 240 ms, mantendo o fade nativo no fechamento. As opções do menu entram com pequenos intervalos limitados a 120 ms.
- Cards e participantes: fade de entrada de 180 ms ao montar, sem reanimar a cada mudança de atributo ou recurso.
- Botões e ícones: escala 0,97 no toque (80 ms) e retorno (140 ms), preservando os callbacks, o tamanho de layout e o comportamento dos botões desativados.
- Reduce Motion: desativa entradas, fades do navegador/modal e movimento no toque; preferências alteradas não remontam navegação ou formulários.
- Dock: distância superior do D20 aumentou de 8 para 16 px; o espaço de rolagem inferior acompanha a nova altura e continua respeitando a área segura.

A curva cubic-bezier(0.22, 1, 0.36, 1) funciona em native e web. Os valores compartilhados usam get/set, compatíveis com o React Compiler. Não há timers que bloqueiem ações nem callbacks de layout para atualizar frames de animação.

Verificação: 132 testes aprovados, lint/typecheck aprovados. No navegador a 390 px, confirmou-se FadeInUp de 0,24 s, navegação e janelas funcionando, padding superior de 16 px e nenhum erro/aviso novo após recarregar. A fluidez em iPhone e Android físicos ainda requer verificação manual.

## Menu ancorado ao divisor do dock

O menu D20 usa SlideInDown de 260 ms: começa abaixo do painel e sobe até a posição final. As opções também entram de baixo para cima. O painel fica recortado acima do divisor e sua base coincide com o topo do dock, usando a mesma altura calculada com os insets. A área do D20 permanece visível; tocar fora do painel, inclusive sobre o D20, fecha o menu.

O menu não soma novamente o inset inferior à sua própria superfície. O Modal utiliza statusBarTranslucent e navigationBarTranslucent para manter a mesma referência de tela em Android com edge-to-edge. Reduce Motion continua removendo a animação.

Verificação: 132 testes, lint e typecheck aprovados. No web a 390 × 844, a base do menu e o topo do dock foram ambos medidos em y=758,21; SlideInDown 0,26 s confirmado; fechamento pelo backdrop verificado, sem novos erros/avisos.

## Fechamento para baixo

O menu agora usa uma transição controlada: sobe em 260 ms e desce em 220 ms, passando por baixo do divisor. O backdrop perde opacidade separadamente. O Modal fica montado até o callback de término da animação, enviado ao runtime React por scheduleOnRN; assim, a saída não é interrompida ao tocar no X, no backdrop, no Back do aparelho ou ao selecionar uma página.

Novas escolhas são ignoradas enquanto o fechamento está em andamento. Navegar para outra página não desmonta o menu antes de terminar a saída. Mudanças externas de rota invalidam pedidos antigos de abertura, impedindo que o menu reapareça ao voltar. Reduce Motion fecha imediatamente.

Verificação: 133 testes aprovados, incluindo término/cancelamento da animação, deslocamento positivo em Y, taps repetidos e preferências de movimento; lint/typecheck e exports Android/iOS/web aprovados. Fechamento por X e seleção de página verificado no navegador a 390 px, sem novos erros/avisos. Interação nativa em telefone ainda requer teste manual.
