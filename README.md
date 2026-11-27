# 🎲 RPG Deck

**Sua mesa, suas regras.** Um companheiro de RPG de mesa com fichas personalizáveis, dados e anotações — feito para diferentes sistemas.

📱 Projeto de portfólio desenvolvido em **JavaScript · React Native · Expo SDK 58**. Interface em português, com suporte a Android, iOS e web.

## ✨ Recursos

- 🧙 **Personagens:** múltiplas fichas, retratos e recorte com arraste e zoom.
- 🧩 **Ficha universal:** atributos, recursos, contadores, gráficos, checklists e relógios de progresso.
- 📚 **Sistemas próprios:** crie presets reutilizáveis ou comece com o modelo de D&D 5e.
- 🎲 **Dados:** fórmulas, receitas, vantagem/desvantagem, pools de sucessos e histórico.
- 📝 **Cadernos:** organize e pesquise suas anotações por personagem.
- 🎨 **Nove temas:** paletas, fontes locais e detalhes visuais próprios.
- 💾 **Modo offline:** fichas, dados e notas funcionam sem conta no app instalado.
- ☁️ **Supabase opcional:** login, perfil e sincronização entre aparelhos.
- 🏰 **Campanhas online:** até cinco mesas, convites por QR Code, avisos e documentos organizados em temporadas e episódios.

## 🚀 Executar

Use uma versão do Node.js compatível com o Expo SDK 58 e npm.

```bash
git clone https://github.com/Pazetto04/rpg-deck-mobile.git
cd rpg-deck-mobile
npm ci
npm start
```

No terminal do Expo, pressione **w** para web ou **a** para um emulador Android configurado. Em um aparelho, use uma instalação do Expo Go compatível com o SDK ou uma development build.

## 🔐 Seu próprio backend

O repositório inclui apenas **placeholders**. Sem configurar o Supabase, escolha **Continuar sem conta** para usar o modo local.

Para ativar recursos online, crie seu próprio projeto Supabase, copie `.env.example` para `.env.local` e siga o [guia de configuração](docs/SUPABASE_SETUP.md). Nunca coloque senhas de banco ou chaves privilegiadas no aplicativo.

## 🛠️ Verificações

```bash
npm run lint
npm run typecheck
npm test
```

## 📖 Saiba mais

[📦 APK Android](docs/ANDROID_APK.md) · [🏰 Campanhas](docs/CAMPAIGNS.md) · [🎨 Temas](docs/UI_THEMES.md) · [🗑️ Exclusão de conta](docs/DELETE_ACCOUNT_SETUP.md)

> O RPG Deck é um companheiro de mesa, sem automação completa das regras de cada sistema. Dados locais não substituem um backup. A versão web precisa carregar seus arquivos pelo navegador; não inclui PWA offline.
