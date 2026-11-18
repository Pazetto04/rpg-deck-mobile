# Instalar RPG Deck no Android

O perfil preview de eas.json gera um APK release com JavaScript incorporado, sem Expo Go nem servidor Metro. O identificador Android inicial é com.rpgdeck.app. O EAS gerencia a versão interna automaticamente para permitir futuras atualizações.

## 1. Conta e vinculação ao Expo

Crie uma conta em https://expo.dev/signup se ainda não tiver. No PowerShell:

```powershell
Set-Location 'H:\0Projects\RPGDeck\rpg-deck'
$env:npm_config_cache = 'H:\0Projects\RPGDeck\rpg-deck\.expo\npm-cache'
npx eas-cli@latest login
npx eas-cli@latest init
```

Use sua conta Expo e aceite criar/vincular o projeto RPG Deck. A vinculação adiciona o projectId ao app.json. Não há credencial de Expo ou de assinatura neste repositório.

## 2. Configuração pública do Supabase no EAS

No projeto em expo.dev, abra Project settings → Environment variables → Add Variables.

Adicione as duas variáveis ao ambiente **preview**, com visibilidade **Plain text**:
- EXPO_PUBLIC_SUPABASE_URL — o mesmo URL do Supabase usado em .env.local.
- EXPO_PUBLIC_SUPABASE_KEY — a mesma chave pública sb_publishable_... usada em .env.local. O nome EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY também é aceito pelo app.

Não defina os dois nomes de chave com valores diferentes: o nome PUBLISHABLE_KEY tem precedência. Use somente a chave pública/publishable. service_role, secret keys e senhas de banco não pertencem ao aplicativo.

O .easignore exclui os arquivos .env locais, dependências, arquivos de build, ferramentas e código de servidor do upload. As variáveis EXPO_PUBLIC_ ficam incorporadas ao APK e são públicas. Configurá-las como secret não transforma um valor público do cliente em um segredo.

No Supabase, mantenha rpgdeck://auth/callback na lista Authentication → URL Configuration → Redirect URLs para links de autenticação. O esquema já está definido no aplicativo.

## 3. Gerar APK

```powershell
npx eas-cli@latest build --platform android --profile preview
```

Se perguntado se deseja gerar uma nova Android Keystore, aceite para este primeiro build. Deixe o EAS gerenciar a assinatura. Para atualizações futuras, preserve o package name e reutilize a mesma assinatura.

Aguarde o build concluir. A saída do terminal mostra o link do build no Expo. Abra esse link no telefone e baixe o arquivo .apk. Um .aab não pode ser instalado diretamente: este perfil está configurado para gerar APK.

## 4. Instalar no telefone

Abra o APK no Android. Se o sistema pedir, permita instalar aplicativos dessa origem (o navegador ou o gerenciador de arquivos usado) e confirme Instalar.

Abra RPG Deck como qualquer outro aplicativo. Entre na mesma conta Supabase para recuperar os dados sincronizados. Dados do modo convidado salvos dentro do Expo Go não migram automaticamente para o aplicativo instalado: antes de mudar, importe-os para sua conta usando a opção existente no app e termine a sincronização.

Não precisa de conta Google Play para instalar esse APK diretamente. Não precisa manter Expo Go ou o computador aberto. Recursos compartilhados e sincronização continuam exigindo internet; as fichas locais continuam disponíveis offline.

## Atualizar depois de novas alterações

Execute novamente o comando de build preview. Baixe o novo APK e instale por cima da versão anterior, sem desinstalar. O mesmo identificador e a mesma keystore permitem preservar o armazenamento do app; autoIncrement aumenta a versão interna automaticamente.

## Referências
- https://docs.expo.dev/build-reference/apk/
- https://docs.expo.dev/build/setup/
- https://docs.expo.dev/eas/environment-variables/manage/

Este preparo cria a configuração local. O APK só existirá depois de vincular sua conta Expo e concluir o build na nuvem.


Preparação verificada: EAS CLI 27.10.0 disponível, schema de eas.json validado, inclusões/exclusões de upload verificadas, dependências Expo SDK 58 atualizadas para patches compatíveis, Expo Doctor 20/20 e 133 testes aprovados. A conexão com sua conta Expo e o build APK na nuvem ainda precisam ser feitos pelos comandos acima.
Validação final: typecheck, lint e export Android aprovados após a atualização do SDK. O import do arquivo TTF de ícones usa referência estática compatível com os tipos atuais do expo-font.
