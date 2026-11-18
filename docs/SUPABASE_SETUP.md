# Supabase integration for RPG Deck

The app now supports email/password login, signup, confirmation callbacks, password recovery, account-scoped offline caches, explicit guest imports and synchronization. Open **Opções → Conta e sincronização**. The existing offline deck is preserved as **modo local**.

## Project configuration

1. Create a Supabase development project close to your players.
2. Run `supabase/migrations/20261111000100_initial_cloud.sql` once in SQL Editor, on a fresh project. It creates `characters`, `system_presets`, ownership policies, server revisions/timestamps, deletion tombstones and a private `character-portraits` bucket. If already applied, do not run it again. This integration does not require another migration.
3. Enable email/password authentication and configure confirmation/recovery email delivery. Add exact redirect URLs `rpgdeck://auth/callback` and `http://localhost:8081/auth/callback` under Authentication → URL Configuration. Set Site URL to the actual web app URL (localhost during development). Add the deployed web callback before deploying.
4. Copy `.env.example` to `.env.local` and fill `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The existing `EXPO_PUBLIC_SUPABASE_KEY` name is also accepted. Use the project's publishable key, not a secret/service-role key or database password. Restart Expo after changing environment variables.
5. Start the app from H:. Native callback tests require an installed/development build with the existing `rpgdeck` scheme. Expo Go's URL is different. No additional native dependency was added for this integration.

Use the project's Connect dialog for its URL/publishable key. Auth sessions are stored separately from characters. On native, AsyncStorage and the SDK's process lock are used; on web, the SDK selects its browser lock implementation.

## Using an account

- Choose **Entrar** or **Não tenho conta**. If confirmation is enabled, follow the email link and then sign in. **Reenviar confirmação de e-mail** requests a fresh confirmation.
- **Esqueci minha senha** sends a recovery link. Opening it displays the new-password form. PKCE links should be opened on the same device/browser where the request started; an expired or invalid link asks for a new one.
- A new account starts with an empty roster. Login never automatically uploads the guest deck.
- **Importar fichas do modo local** explicitly copies guest characters and custom presets to the selected account. A backup is saved before import. Character/preset root IDs are renewed, nested attribute IDs remain stable for dice recipes, and repeated imports skip already imported source IDs. Original guest records stay unchanged.
- Create/edit characters normally. Saves commit locally; sync sends them when a session and connection are available. There is a short debounce after edits, a foreground refresh, a 30-second foreground retry and a **Sincronizar agora** button.
- The last account cache opens without waiting for a network refresh. If authentication expires, the cache remains playable offline; sign in again to upload pending changes.
- **Sair desta conta** flushes local writes, signs out this device, and returns to the guest deck. Pending edits remain in that account's cache and resume after login. They are not copied into the guest deck or another account.

## Offline persistence and isolation

`src/lib/cloudStore.js` owns the local deck, confirmed server baselines and pending work. One AsyncStorage envelope atomically contains sheet data and reconciliation metadata. Pending records are derived from differences against the baseline; removals of known server IDs become queued deletions. A failed local save prevents uploads. A late server acknowledgement updates the baseline without replacing edits made while the request was in flight.

Guest key: `@rpg-deck/sync/v1/guest`. Account keys include both project host and authenticated user ID. An old `@rpg-deck/v1` deck is migrated into the guest cache without overwriting the original. Guest erasure removes that legacy source and backup after committing an empty guest roster. Account erasure never removes guest data.

This MVP targets one active app instance per device. Simultaneous web tabs editing the same local account cache are not coordinated; use a single tab for offline edits. Cross-device conflicts are handled through server revisions.

## Cloud records and conflict behavior

The database stores one JSONB snapshot per character and one per custom preset. JSONB preserves system-agnostic attributes, resources, recipes, blocks, notebooks, notes and roll history. Built-in presets stay bundled. Active character and theme remain device preferences.

The primary key is `(user_id, id)`: auth IDs are UUIDs, existing sheet IDs are text. The client preserves IDs and maps custom preset IDs on explicit guest import. A character's playerName is a sheet field, not a credential. No separate password table is used.

Sync fetches paginated owner-filtered records including tombstones. Existing records are updated with user ID, record ID and base revision filters, then the returned revision is stored. There are no blind database upserts. An interrupted insert acknowledgement is reconciled by fetching the existing record.

When a server record changed and the local copy also changed, the local work is preserved under a new ID with `(cópia local)` in its name, and the original ID receives the cloud version. If a local deletion conflicts with a newer remote edit, the deletion is cancelled and the remote sheet is retained. Notices appear on the account page. Conflicts operate at the whole-character/preset level; independent changes to different notes on one character can still create a copy.

The account's erase/clear actions explicitly delete from that account everywhere on next sync. Guest actions affect only the guest deck. Server tombstones remain so offline devices learn about deletions; restoring the same ID preserves a new copy rather than resurrecting a deleted server row. No automatic tombstone expiration is performed.

## Portraits

The private bucket stores normalized JPEG source and cropped thumbnail under `<user UUID>/<character ID>/<photo version>/source.jpg` and `thumbnail.jpg`. Versioned upload paths are deterministic for retries. The database holds paths plus dimensions/crop/token metadata; cloud JSON always has `character.photoKey: null`. No image base64 or expiring signed URL is stored in sheet JSON.

Downloads use the authenticated Storage API and are cached under local photo keys. A cloud photo token maps the downloaded key back to its server image version so a download does not look like a new edit. Both source and thumbnail are preserved for cross-device cropping.

Image uploads and database updates are separate operations. Superseded/orphan images and shared local photo cache entries are conservatively retained in this first sync implementation to avoid deleting another cache's or pending request's source. Automatic media garbage collection is not implemented. Full account deletion is available after deploying the authenticated delete-account Edge Function; see docs/DELETE_ACCOUNT_SETUP.md. Deleting Auth users requires trusted backend handling and Storage cleanup through the Storage API; database cascades alone do not remove file bytes.

## Verification

- `npm test` covers existing app behavior plus offline queues across restart, guest imports, account isolation, late acknowledgements, insert retries, revision races, conflict copies, tombstones, portrait identity, callback URL validation, custom presets and failed local commits.
- `npm run typecheck` and `npm run lint -- --no-cache` are required.
- A live anonymous read-only probe confirmed both configured tables reject unauthenticated SELECT with PostgreSQL code 42501. No real account was created, no email was sent and no signed-in character data was changed during automated checks.
- Run `supabase/tests/ownership.sql` in the development project's SQL Editor after replacing the two UUID placeholders with two disposable Auth accounts. The script changes database roles for ownership checks and rolls back its test rows. If a query fails before the last statement, run `ROLLBACK;` manually. This authenticated database test has not been run here.

### Manual end-to-end checklist

1. Sign up with a disposable email, confirm the link and sign in. Import a guest character explicitly. Verify its attributes, recipes, blocks, notebooks and portrait.
2. Sign into the same account on another installed app or separate browser profile. Pull and verify the complete sheet and adjustable portrait.
3. Use airplane mode, edit resources/notes/blocks, restart the app and confirm the cache and pending count persist. Reconnect and sync.
4. Edit the same character offline on both devices; sync each. Verify the newer server original and preserved local copy.
5. Sign out with pending edits, sign into a different account, and verify none of the first account's characters/uploads appear. Return to the original account and sync its pending work.
6. Test recovery and confirmation links on the requesting device. Test native installed-build callbacks and the exact hosted web callback URL.
7. On disposable characters, test account-wide deletion versus guest-only deletion and offline reconnect. Test that user B cannot fetch/list/overwrite/delete user A's Storage objects, including by guessing paths. Check bucket MIME/size limits.

## Official references

- [React Native Auth](https://supabase.com/docs/guides/auth/quickstarts/react-native)
- [Mobile callbacks](https://supabase.com/docs/guides/auth/native-mobile-deep-linking)
- [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Storage policies](https://supabase.com/docs/guides/storage/security/access-control)
- [API keys](https://supabase.com/docs/guides/getting-started/api-keys)

Final local verification: 59 tests, lint and typecheck passed. Android/iOS/web exports succeeded in `.expo/sync-export` with temporary build files on H:. The local account route returned HTTP 200. Browser automation failed to initialize; actual signup/recovery email delivery, authenticated Storage isolation and two-device synchronization require the manual checklist above.

### Primeiro acesso e formulário de cadastro

No primeiro acesso, o app abre **Entrar**, sem as abas de jogo. **Não tenho conta** abre o cadastro com nome de exibição, e-mail, senha e confirmação. O nome é livre (até 60 caracteres, sem exigência de exclusividade) e fica em `user_metadata.display_name` do Supabase Auth; é usado apenas para personalização. Não é necessária migração adicional do banco.

Senhas e confirmação precisam coincidir antes do envio. Após o Supabase aceitar o cadastro, um popup pede para conferir o e-mail e o spam; quando a confirmação de e-mail está desativada e uma sessão é criada imediatamente, o popup informa **Conta criada**. Falhas de cadastro não exibem sucesso. Reenviar confirmação também tem feedback em popup. Todos os campos de senha (entrada, cadastro, confirmação e recuperação) têm controle de mostrar/ocultar, começando ocultos.

**Continuar sem conta** mantém o uso offline e grava a escolha para não repetir a apresentação. Fazer login também conclui o primeiro acesso; contas já salvas podem abrir seu cache offline. A escolha é guardada em `@rpg-deck/welcome/v1`, separada de personagens e contas. Para verificar o primeiro acesso, prefira uma instalação/perfil de navegador de teste limpo, sem apagar os dados reais.

Verificação manual: em um perfil de teste novo, confirme tela de entrada e ausência das abas; escolha continuar offline e reabra; abra Conta pelas opções e confira os campos do cadastro. Teste confirmações diferentes, alternância de visibilidade sem mudar o texto, sucesso/erro de cadastro, popup, link de confirmação e retorno ao login. Confira também os dois campos de redefinição de senha.

Verificação do primeiro acesso/cadastro: 65 testes passaram, incluindo validação do cadastro, metadados do nome, falhas sem feedback de sucesso, confirmação automática e decisões da tela inicial. Lint e typecheck passaram. Exports Android/iOS/web concluídos em `.expo/signup-export`, com temporários em `.expo/signup-build-temp`, no H:. A ferramenta do navegador não iniciou; inspeção visual em aparelho e entrega real do e-mail continuam no roteiro manual. Nenhum cadastro real foi enviado nos testes.

### Correção do ciclo de navegação no primeiro acesso

A decisão de abrir/fechar o login fica somente em `WelcomeNavigation`, ligada ao caminho atual e à prontidão do navegador. As páginas e a rota de login não emitem redirecionamentos concorrentes. A mesma solicitação pendente não é reenviada em re-renderizações. O navegador também permanece montado durante carregamento do cache e troca de personagem/conta; somente o conteúdo de cada ficha é reiniciado.

Verificação: 68 testes passaram, incluindo testes reais de ciclo de vida React com repetição de renderizações, redirecionamento pendente e contagem de montagens do navegador. Lint e typecheck passaram; exports Android/iOS/web concluídos em `.expo/render-fix-export`, com temporários em `.expo/render-fix-temp` no H:. Faça uma recarga completa do app após o erro para iniciar o navegador atualizado. Nenhum personagem ou dado de conta foi apagado.

### Correção do ciclo de layout da barra de abas no iOS

O stack informado pelo aparelho apontava `BottomTabBar.handleLayout`/`onHeightChange`. A autenticação agora fica em uma Stack raiz separada do grupo `(tabs)`. Durante a leitura inicial da sessão ou na apresentação do login, o navegador de abas nem é criado. A barra de jogo usa altura e espaçamento de área segura nativos; foram removidos `display: none`, altura e padding inferior calculados manualmente. Os caminhos públicos continuam `/`, `/dice`, `/notes`, `/options` e `/auth/callback`.

Verificação: 70 testes passaram, incluindo testes React que verificam ausência da barra durante login e estabilidade das opções ao re-renderizar. Lint e typecheck passaram; exports Android/iOS/web concluídos em `.expo/tab-fix-export`, com temporários no H:. Os dois processos Expo deste projeto foram substituídos por um único servidor de túnel na porta 8081, com cache limpo e temporários em `.expo/phone-preview-temp`. O bundle iOS foi verificado no novo túnel: HTTP 200. O novo QR está em `.expo/phone-preview-qr.png`. A confirmação visual do comportamento no iPhone ainda precisa ser feita ao reconectar pelo novo QR; dados de personagens e contas foram preservados.

### Perfil do jogador na Ficha

Toque no avatar circular no canto superior direito da **Ficha** para alterar o nome de exibição, escolher uma foto, ajustar o recorte com arraste/pinça ou sair da conta. A imagem padrão vem incluída no app e a borda acompanha o tema. O recorte usa a mesma janela do perfil, sem empilhar modais no iOS. Alterações só são aplicadas ao tocar em **Salvar perfil**.

Não é necessário alterar o banco: o nome usa `display_name` e a referência da foto usa `rpg_deck_avatar` nos metadados do Supabase Auth. As imagens JPEG ficam no bucket privado existente `character-portraits`, sob `<auth.uid()>/profile/<versão>/source.jpg` e `thumbnail.jpg`, usando as políticas já configuradas na migração inicial. Metadados não autorizam acesso. Nenhum base64 ou URL pública é salvo no Auth.

A foto é armazenada em cache por projeto, conta e versão para abrir offline. Alterar o perfil de uma conta requer conexão e sessão válida; falhas preservam o formulário e a referência anterior. No modo local, nome e foto são salvos apenas neste aparelho, sem envio automático ao entrar em uma conta. Sair preserva fichas e envios pendentes da conta. Fotos antigas continuam retidas, seguindo a política inicial de mídia do projeto.

Teste manual: abra o perfil na Ficha, troque tema e confira a borda; selecione uma foto, use arraste/pinça e confirme/salve; reabra o app offline; entre na mesma conta em outro aparelho para baixar foto/nome; edite somente o nome; remova a foto para restaurar o padrão; saia e confirme que outro usuário e o modo local não exibem a foto da conta anterior. Verifique também falha de upload e recorte cancelado sem alterar a foto salva.

Verificação do perfil: 81 testes passaram, incluindo o ciclo de abertura/recorte/salvamento do popup, isolamento de contas, falhas de upload e cache offline. Lint e typecheck passaram. Exports Android/iOS/web concluídos em `.expo/profile-export`, com temporários em `.expo/profile-build-temp` no H:. O servidor Expo respondeu HTTP 200 ao bundle iOS e à página web. Upload real autenticado e inspeção visual em aparelho ainda requerem o roteiro manual acima; os testes usaram clientes simulados e não alteraram perfis reais.

## Alterar senha com a senha atual

Na **Ficha → avatar → Alterar senha**, informe a senha atual, a nova senha e sua confirmação. Os campos oferecem mostrar/ocultar. A nova senha deve ter de 8 a 200 caracteres e ser diferente da atual. O app envia `current_password` e `password` juntos para o Supabase validar e atualizar de forma atômica, sem fazer um login temporário. A nova senha vale para os próximos acessos da conta em qualquer aparelho.

Esse formulário não envia códigos por e-mail e não exige SMTP, template de e-mail ou migração SQL. Senhas ficam apenas na memória do formulário e são descartadas ao sair ou concluir. Falhas mantêm o formulário para tentar novamente. A recuperação por link em **Esqueci minha senha**, na tela de login, continua sendo um fluxo separado sujeito à configuração de envio do Supabase.

Teste manual: entre em uma conta de teste, abra o avatar → Alterar senha e tente uma senha atual incorreta; ela deve ser recusada. Confira confirmação divergente, mostrar/ocultar e cancelamento. Altere com a senha correta e teste o próximo login em outro aparelho com a nova senha. Verifique que uma falha de conexão mantém o formulário sem mostrar sucesso. Os testes automatizados usam clientes simulados e não alteram senhas reais.

## Excluir conta

O fluxo de exclusão permanente em **Opções → Excluir conta** exige uma Edge Function; não coloque chaves administrativas no app. Veja `docs/DELETE_ACCOUNT_SETUP.md` para publicar o arquivo único `supabase/functions/delete-account/index.ts` e testar com uma conta descartável. Não é necessário alterar o SQL inicial nem configurar SMTP.


## Feedback de senhas no cadastro e login

O cadastro mostra a regra atual **8 a 200 caracteres** e exige confirmação idêntica. As mensagens ficam próximas dos campos e aparecem ao sair do campo ou tentar enviar: senha ausente, curta, longa e confirmação ausente/divergente. Cadastro, recuperação por link e alteração de senha usam a mesma validação compartilhada em `src/lib/passwordRules.js`. Não foram acrescentadas exigências locais de maiúsculas, números ou símbolos.

Falhas retornadas pelo Supabase recebem mensagens em português: credenciais incorretas, e-mail não confirmado, excesso de tentativas, conexão e senha recusada por segurança. Quando fornecidos pelo servidor, os motivos de senha fraca distinguem comprimento, caracteres exigidos e senha encontrada em vazamentos. O login mantém a resposta genérica para e-mail/senha incorretos e orienta conferir maiúsculas/minúsculas/espaços ou recuperar acesso. Senhas de contas existentes são verificadas pelo Auth, sem rejeição local por regras novas de cadastro; o app não remove espaços das senhas. Erros não limpam o formulário, e a confirmação de sucesso limpa os campos e os avisos. As senhas continuam com mostrar/ocultar.

Teste manual: no cadastro, tente senha vazia, 7 e 8 caracteres, confirmação vazia/divergente e cadastro válido. No login, tente senha ausente, credenciais erradas, e-mail ainda não confirmado e falha de conexão; corrija e tente novamente. Verifique o feedback próximo ao botão/campo e que a opção de mostrar senha continua funcionando. As verificações automatizadas usam clientes simulados, sem enviar cadastros/e-mails ou alterar contas reais.

Verificação do feedback de senhas: 102 testes passaram; lint e typecheck passaram; exports Android/iOS/web concluídos em `.expo/auth-feedback-export`, com temporários em `.expo/auth-feedback-build-temp` no H:. Foram verificados limites, confirmação, rejeições do servidor, tentativas após falha, limpeza após sucesso e login de contas antigas. Testes com clientes simulados; nenhum cadastro, e-mail ou senha real foi alterado. A inspeção visual em aparelho permanece no roteiro manual.
