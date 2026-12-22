# VÔLEIZIM — pacote de continuidade

## Estado real do projeto

Esta é a versão de trabalho após a implementação da etapa 4. Distinguir os recursos implementados dos próximos itens planejados.

### Implementado nos arquivos atuais
- Cadastro, edição, exclusão, busca e filtro de atletas.
- Limite de 80 atletas.
- Persistência local em `localStorage`, chave `voleizim.v1`.
- Criação/configuração básica de rachão.
- Formatos 2x2, 3x3 e 4x4.
- Seleção manual de até 28 participantes.
- Quantidade de equipes configurável (2 a 7), pontuação-alvo configurável (5 a 50).
- Avisos de vagas faltantes e participantes excedentes; os excedentes são registrados como `excludedIds`.
- PWA com manifesto e Service Worker; cache sem dependência de `logo.png`.
- Validação defensiva básica ao carregar/salvar dados.

### Correção de armazenamento — versão 10
- Snapshots do histórico de desfazer não incluem outros snapshots, evitando crescimento recursivo.
- Ao carregar dados antigos, os snapshots são normalizados e a migração é gravada imediatamente na chave `voleizim.v1`.
- Se a gravação da migração falhar, os dados originais permanecem intactos e a versão normalizada continua disponível em memória.
- Service Worker atualizado para `voleizim-shell-v10`.

### Implementado nos arquivos atuais — etapa 3 e etapa 4
- Sorteio inteligente, prévia visual, refazer sorteio e trocas manuais.
- Confirmação das equipes e consulta de rachões salvos.
- Rodízio Rei da Quadra, placar, saque automático por ponto e desfazer último ponto.
- Histórico básico de partidas concluídas em `db.matches`.
- Regra: vencedor permanece; perdedor vai ao fim da fila; ao vencer 3 seguidas, equipe descansa uma partida completa e retorna ao fim da fila.
- Com apenas duas equipes ativas, a pausa por 3 vitórias seguidas não se aplica, pois não há terceira equipe para ocupar a quadra.

### Ainda NÃO implementado
- Ranking/histórico detalhado e estatísticas por atleta.
- Bloqueio por senha para revelar níveis.
- Backup manual exportar/restaurar.
- Configuração avançada de regras (ex.: sets múltiplos, partidas por tempo).
- Bloqueio por senha para revelar níveis.
- Backup criptografado/restauração.

A sintaxe de `app.js` foi verificada com `node --check` em uma etapa anterior. Isso não equivale a teste funcional ou visual em Android.

## Requisitos fixos do sorteio inteligente

O sorteio precisa equilibrar simultaneamente:
1. **Nível técnico:** níveis de 1 a 5; procurar somas e médias próximas entre equipes.
2. **Sexo:** distribuir proporcionalmente atletas masculinos e femininos, respeitando a composição disponível.
3. **Posição:** distribuir `levantador`, `ponta` e `fundo` de modo equilibrado; `flex` (Qualquer posição) é coringa e não deve contar como posição especializada.

Regras adicionais:
- Não duplicar nem perder participantes.
- Considerar somente `participantIds` da sessão.
- Se houver vagas não preenchidas ou composição impossível, formar equipes com o que existe e explicar as limitações; não inventar atletas.
- Avaliar os três critérios em conjunto, sem zerar a importância de nenhum.
- Gerar várias distribuições candidatas, pontuar cada uma e selecionar uma das melhores com aleatoriedade controlada, para evitar sempre o mesmo resultado.
- Permitir refazer o sorteio.
- Permitir troca manual entre atletas de equipes diferentes e recalcular/indicar o equilíbrio após a troca.
- Mostrar uma prévia antes de confirmar/iniciar o rachão.
- Exemplo de referência, não regra rígida: em 4 equipes de 4, tentar aproximar 1 levantador, 1 ponta, 1 fundo e 1 flexível por equipe, e 2 mulheres/2 homens quando a lista permitir.

## Implementação do sorteio inteligente (recurso já presente no código)

### Estrutura esperada
Cada atleta já cadastrado possui aproximadamente:
`{ id, name, sex, position, level }`

A sessão possui:
`{ id, format, teamCount, teamSize, participantIds, excludedIds, vacancies, target }`

### Estratégia utilizada e critérios de manutenção
1. Buscar atletas por `participantIds` na coleção `db.athletes`, mantendo a ordem/IDs e validando que todos existem.
2. Criar `teamCount` equipes vazias.
3. Gerar várias ordens embaralhadas dos atletas (com semente opcional para reproduzir um sorteio).
4. Distribuir atleta por atleta para a equipe que produza o menor custo incremental, considerando nível, sexo e posições. Para reduzir viés, testar também várias distribuições completas por tentativa e guardar a de menor custo.
5. Para cada distribuição, calcular um custo total normalizado:
   - **Nível:** variância/desvio entre somas ou médias de nível das equipes.
   - **Sexo:** diferenças entre contagens de cada sexo por equipe em relação à distribuição proporcional global.
   - **Posição:** penalizar diferenças entre contagens de cada posição especializada por equipe; penalizar mais quando uma posição presente no grupo fica ausente em uma equipe enquanto concentrada em outras. `flex` preenche vagas, mas não soma como especialidade.
6. Usar pesos iniciais iguais ou próximos para os três critérios, normalizar cada parcela para escalas comparáveis e calibrar com listas reais. Não escolher pesos finais sem testes.
7. Guardar as melhores soluções (por exemplo, top 5) e sortear uma delas, para equilibrar qualidade e variedade.
8. Mostrar na prévia, por equipe: atletas, média/soma de nível, contagem por sexo e posições. Exibir aviso quando não houver distribuição perfeita possível.

### Cuidados para futuras alterações
- Não modificar `db` definitivamente durante a prévia.
- Guardar a distribuição em estado temporário (por exemplo, `draftTeams`) até o usuário confirmar.
- Em troca manual, validar que os dois atletas pertencem a equipes diferentes; trocar IDs, nunca duplicar.
- Após cada troca, recalcular métricas e mostrar se o equilíbrio melhorou/piorou.
- Ao confirmar, salvar os IDs das equipes na sessão (definir formato de dados consistente antes de implementar partidas).
- Testar casos: quantidade exata; participantes insuficientes; sexo único; ausência de uma posição; muitos atletas `flex`; uma equipe; várias equipes; formatos 2x2/3x3/4x4; atletas excluídos.

## Restrições do produto
- App pessoal, Android, offline-first, sem login multiusuário e sem backend pago.
- PWA em HTML/CSS/JavaScript, instalável pelo Chrome; dados locais no aparelho.
- Hospedagem gratuita pode ser GitHub Pages; o código publicado será público, mas os dados ficam no armazenamento local do navegador.
- Não usar OnSpace Cloud nem consumir créditos sem autorização explícita.
- Não prometer sincronização automática com Google Drive. Backup futuro deve ser manual, exportado pelo usuário.
- Não inventar logo oficial: usar marca tipográfica temporária “V”.

## Identidade visual
- Nome: VÔLEIZIM
- Slogan: “SEU JOGO. SUA GALERA.”
- Preto `#111111`, dourado `#C28A42`, areia `#F4E8D5`, branco `#FFFFFF`.
- Preservar a interface esportiva escura já existente.

## Regras atuais da etapa 4
- O placar encerra a partida quando uma equipe alcança a pontuação-alvo configurada na sessão e abre pelo menos 2 pontos de vantagem. Exemplo: com alvo de 12, 12×10 encerra; 12×11 continua; 13×11 encerra. Em caso de empate em 11×11, a partida segue até uma equipe abrir 2 pontos.
- Quem vence o rally recebe o ponto e passa a sacar.
- A pontuação-alvo é o mínimo para poder vencer; também é obrigatória uma diferença de pelo menos 2 pontos.
- O último ponto pode ser desfeito, inclusive quando esse ponto encerra a partida; desfazer restaura a fila, o placar e a sequência de vitórias.
- Após 3 vitórias seguidas, a equipe vencedora descansa exatamente uma partida completa e volta ao final da fila.
- Com apenas 2 equipes ativas, a regra de descanso é desativada por impossibilidade operacional.

## Próximo passo recomendado
Testar a etapa 4 no navegador e Android: pontuação, saque, término de partida, fila, pausa após 3 vitórias, retorno ao final da fila, desfazer ponto decisivo e persistência após fechar/reabrir. Só depois avançar para ranking e histórico detalhado.
\n\n## Correção de salvamento — versão v9\n- Corrigido crescimento recursivo do histórico de desfazer: snapshots não carregam outro undoStack.\n- Histórico de desfazer limitado aos últimos 50 pontos.\n- Migração automática do histórico antigo ao carregar os dados, preservando atletas, rachões e partidas.\n- Mantida a chave localStorage `voleizim.v1` e a regra de vitória por 2 pontos de diferença.\n

## Versão 11 — confirmação entre partidas
- Ao terminar uma partida, o placar final permanece visível.
- Um card informa a equipe vencedora e as duas equipes previstas para a próxima partida.
- O rodízio só zera o placar e inicia a próxima partida após confirmação em “INICIAR PRÓXIMA PARTIDA”.
- “AGORA NÃO” fecha a tela mantendo o resultado pendente para continuar depois.
- O último ponto ainda pode ser desfeito antes de confirmar a próxima partida.
- Service Worker atualizado para `voleizim-shell-v11`.


## Versão 12 — correção funcional da confirmação entre partidas
- `normalizeRotationSnapshot` agora inclui `pendingNext`, com cópia independente da lista `court`; a migração não perde o resultado pendente ao normalizar o histórico de desfazer.
- `ensureRotation` completa campos ausentes em rotações antigas sem zerar o estado existente, incluindo fila, descanso, sequência, placar, `pendingNext` e `undoStack`.
- `undoMatchPoint` guarda o estado e o histórico originais antes de desfazer. Se a persistência falhar, restaura a rotação, a pilha de desfazer e a coleção de partidas em memória.
- `sw.js` usa `voleizim-shell-v12` para forçar a atualização dos arquivos publicados.
- Validar manualmente no navegador: encerrar partida; usar “AGORA NÃO”; reabrir o rachão e confirmar que o card continua; desfazer o ponto decisivo; confirmar a próxima partida; testar recarregamento da página com resultado pendente.
