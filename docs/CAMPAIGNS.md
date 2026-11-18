# Campanhas — configuração e teste

O app agora tem uma quinta aba, Campanhas. É uma área online: fichas, dados e cadernos continuam funcionando offline como antes.

## Ativar no Supabase

1. No mesmo projeto Supabase já usado pelo app, abra **SQL Editor → New query**.
2. Cole TODO o conteúdo de `supabase/migrations/20261116160937_campaigns.sql` e execute uma vez. O arquivo usa uma transação: se houver erro, nenhuma alteração parcial é confirmada. Não repita uma migração já aplicada com sucesso.
3. Em **Edge Functions → delete-account → Code**, substitua pelo arquivo atualizado `supabase/functions/delete-account/index.ts` e publique novamente. Mantenha a configuração de verificação JWT já usada pelo seu projeto. As variáveis privilegiadas continuam somente na função, nunca no app.
4. Reinicie o Expo após a instalação das novas dependências: `npx expo start --clear`.
5. Faça login em duas contas diferentes para testar mestre e jogador.

Não é necessário criar tabelas ou políticas manualmente além de executar o SQL. A migração cria seis tabelas, o RPC autenticado, as políticas RLS e o bucket privado `campaign-documents`. Não torne esse bucket público. Não precisa habilitar Realtime: o app consulta novidades a cada 30 segundos quando está ativo e ao voltar para o primeiro plano.

A função delete-account precisa ser republicada ANTES de testar exclusão de uma conta que enviou documentos. Ela remove arquivos dos dois buckets pelo prefixo do usuário e depois exclui a conta. As campanhas criadas pelo usuário são apagadas em cascata; suas participações nas demais mesas são removidas e documentos que estavam associados a ele ficam sem dono.

## Fluxo

- Cada conta pode participar de até cinco campanhas, incluindo aquelas em que é mestre. O limite é validado no banco, com lock por conta para evitar entradas simultâneas excedendo cinco.
- Criar campanha torna o criador seu mestre e primeiro membro.
- O mestre abre **Mesa → Código de convite** para compartilhar o código. Gerar outro invalida o anterior. O código não expira automaticamente.
- Um jogador usa **Entrar com convite**. Entrar novamente na mesma campanha não consome outra vaga.
- **Mesa** lista os nomes de exibição atuais após a migração de cards (sem expor e-mails). O mestre pode remover jogadores. Um jogador pode sair. O mestre encerra sua própria campanha; ainda não há transferência de mestre.
- **Avisos** permite ao mestre publicar mensagem e data da próxima sessão. O horário é inserido no fuso do aparelho e salvo em UTC. Cada jogador vê o horário no próprio fuso. O botão de marcar como lido altera somente a leitura daquela conta, sincronizada entre seus aparelhos.
- O badge na aba mostra a quantidade de avisos não lidos. São notificações DENTRO do app; esta versão NÃO envia push para a tela bloqueada nem e-mail. Avisos publicados com o app fechado aparecem ao abri-lo.
- **Documentos → Temporada → Episódio** organiza os arquivos. O mestre cria, renomeia e exclui temporadas/episódios. Para excluir uma temporada ou episódio, remova primeiro o conteúdo.
- O mestre envia MP3, PNG ou PDF de até 25 MB, informa um título e escolhe um participante como dono dentro do jogo, ou **Sem dono**. Atribuir dono não esconde o arquivo: toda a mesa pode visualizar.
- O mestre pode editar título/dono, substituir o arquivo, ou excluir documento e arquivo. A substituição publica primeiro o novo arquivo e só depois remove o anterior. Se a remoção falhar, as duas entradas podem aparecer; atualize e remova a cópia anterior.
- Envios incompletos ficam visíveis apenas ao mestre. **Publicar envio** conclui um upload cujo arquivo chegou mas cuja confirmação falhou. Se o arquivo não chegou, exclua a entrada pendente e envie novamente.
- PNG abre no app. MP3/PDF abrem no visualizador nativo do aparelho; no web, em uma nova aba. É preciso ter um aplicativo compatível no Android e permitir novas abas no navegador.
- Puxe para atualizar Campanhas; no web, use o ícone de atualizar.

## Segurança e limites

As permissões são verificadas no servidor, não pelos botões. Usuários autenticados só têm SELECT nas tabelas e acesso às suas mesas via RLS. Todas as alterações passam pelo RPC que usa auth.uid(); funções privilegiadas internas ficam em schema não exposto com EXECUTE revogado de PUBLIC/anon. Não há papel de mestre vindo de metadados editáveis.

Arquivos exigem um manifesto da mesma campanha para upload/leitura/exclusão. O bucket é privado; links temporários duram 60 segundos. Ao remover um jogador, novos pedidos são bloqueados imediatamente; um link já emitido pode continuar válido pelo tempo restante, e arquivos já baixados não podem ser revogados.

Não há upload offline nem cache de biblioteca de campanha entre reinícios. Se a rede falhar com o app aberto, a última lista permanece até a próxima consulta. Alterações de campanha não entram na fila offline das fichas. A biblioteca usa os limites padrão de resposta do Data API (normalmente 1.000 linhas por consulta); paginação para grandes arquivos de campanha ainda não está implementada. Todos os arquivos consomem as cotas de Storage e banda do projeto Supabase.

## Verificação local

```powershell
npm test
npm run typecheck
npm run lint
# Ferramenta de teste isolada, não é dependência do aplicativo:
npm install --prefix .expo/campaign-tools --no-audit --no-fund @electric-sql/pglite@0.5.16
node --test supabase/tests/campaigns.cjs
npx expo export --platform all --output-dir .expo/campaign-export
```

O teste SQL usa PostgreSQL embarcado com stubs dos schemas auth/storage; valida SQL real, grants, RLS, RPCs, limite de participação, atribuição e cascata de exclusão. Não substitui o teste da API de Storage e Auth no projeto hospedado.

Checklist com duas contas:
1. Mestre cria campanha e compartilha código. Jogador entra em outro aparelho.
2. Jogador confirma que não vê botões de editar/enviar; pedidos de escrita diretos são rejeitados.
3. Mestre publica sessão; jogador recebe badge em até 30 segundos ou ao atualizar. Marcar lido em um aparelho limpa o badge no outro após atualizar.
4. Mestre cria temporada/episódio e envia um arquivo de cada formato. Jogador abre os três, inclusive um atribuído a outro membro.
5. Mestre muda título/dono e substitui arquivo. Jogador atualiza e confirma a mudança.
6. Mestre remove jogador. A biblioteca deve desaparecer para esse jogador após atualizar; novos pedidos de arquivos devem ser bloqueados.
7. Preencha cinco participações em uma conta e tente criar/entrar na sexta.
8. Teste exclusão somente com conta e documentos descartáveis após republicar delete-account.


Verificação concluída nesta implementação: 125 testes do app e 9 verificações SQL aprovadas; typecheck e lint aprovados; exports Android/iOS/web gerados com sucesso. O fluxo de entrada foi verificado no navegador a 390 px, sem erros de console. Ainda é necessário executar o checklist em duas contas no Supabase hospedado e confirmar visualização nativa dos arquivos no telefone.

## Cards dos participantes

Depois da migração original de Campanhas, execute também o arquivo inteiro `supabase/migrations/20261116170117_campaign_player_cards.sql` no SQL Editor, uma vez. Não precisa republicar nenhuma Edge Function para esta alteração.

Em Campanhas → Mesa, cada participante aparece em um card retangular compacto com a foto atual, nome de exibição e indicação Mestre/Você. As fotos ausentes ou indisponíveis usam o avatar padrão do app. Os cards seguem as cores do tema; personalização de fundos e bordas fica para uma etapa futura.

O novo RPC retorna somente os campos de perfil necessários aos membros da mesma mesa. A política adicional permite ler apenas o thumbnail atual do perfil, sem compartilhar a foto original, retratos de personagens, e-mails ou outras informações de Auth. Nome/foto atualizados aparecem após a próxima atualização da campanha. Sem esta segunda migração, os cards ainda exibem o nome salvo ao entrar e o avatar padrão.

Verificação desta alteração: 126 testes do app e 10 verificações SQL aprovadas, além de lint e typecheck.
