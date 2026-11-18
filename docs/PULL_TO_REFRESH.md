# Atualizar puxando a tela

Em **Ficha**, **Cadernos** e na página principal de **Opções**, volte ao topo e arraste para baixo para buscar alterações da conta. O indicador usa a cor do tema. Funciona também quando o conteúdo é curto ou a conta ainda não tem personagens. Na versão web, use o ícone de atualizar no cabeçalho; o gesto nativo depende de iOS/Android.

A atualização salva primeiro as edições já confirmadas no armazenamento local. Com uma conta conectada, usa a sincronização existente de personagens completos, cadernos/notas, atributos, recursos, blocos, receitas/histórico e sistemas personalizados. A seleção de personagem é mantida enquanto o personagem existir; exclusões e conflitos continuam seguindo as regras anteriores. Rascunhos em modais não são enviados antes de tocar em Salvar.

O perfil também é atualizado usando `auth.refreshSession()`: nome e referências de foto são lidos do Auth e o cache de sessão do SDK recebe os dados novos, evitando que eventos de foco restaurem informações antigas. A nova foto é armazenada em cache antes de encerrar a atualização. Requisições simultâneas da foto usam o mesmo carregamento. Não é necessário sair e entrar novamente para buscar esses dados.

O indicador aguarda o término real da operação, inclusive quando já há uma sincronização em andamento. Repetir o gesto não duplica a mesma atualização. Uma resposta tardia da conta anterior não altera a conta atual nem mostra feedback antigo. No modo local, a atualização salva o deck e informa que é preciso entrar para sincronizar entre dispositivos. Sem conexão, os dados locais são mantidos; a tela informa a falha e libera uma nova tentativa. Mensagens são breves e não reintroduzem as linhas permanentes de status removidas da Ficha e dos Cadernos.

Temas continuam sendo uma preferência deste aparelho. Não há migração SQL, nova Edge Function ou configuração adicional de Supabase para esta mudança.

## Teste manual em dois aparelhos

1. Entre na mesma conta nos aparelhos A e B.
2. Em A, altere e salve um recurso, atributo, nota e sistema personalizado. Aguarde o envio, ou atualize em A.
3. Em B, volte ao topo da Ficha, Cadernos ou Opções e puxe para baixo. Confira os valores e os cadernos do personagem correspondente.
4. Altere nome/foto do perfil em A, salve e atualize em B. Confira também depois de sair e voltar ao app, sem fazer logout.
5. Faça alterações diferentes nos dois aparelhos para conferir a preservação de cópias locais em conflitos.
6. Teste sem internet: o indicador deve parar com uma mensagem, sem descartar dados. Reconecte e tente novamente.
7. No modo sem conta, o gesto deve informar o modo local. Na web, confirme os mesmos resultados pelo ícone de atualizar.

Os testes automatizados usam clientes simulados. O gesto físico e a sincronização autenticada entre dois aparelhos continuam sendo verificações manuais.

Verificação final: 119 testes passaram, incluindo controle do indicador, falhas offline, deduplicação de pulls/sincronizações, atualização do perfil após eventos de foco e isolamento entre contas. Lint e typecheck passaram. Exports Android/iOS/web concluídos em `.expo/refresh-export`, com temporários no H:. O ícone web foi testado em Ficha, Cadernos e Opções; Dados manteve o comportamento anterior, e o console não apresentou erros. O gesto em aparelhos físicos e o teste autenticado entre dois dispositivos continuam no roteiro manual acima. Nenhuma conta real ou dado de nuvem foi modificado nos testes.
