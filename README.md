# VÔLEIZIM

Aplicativo PWA offline-first para organizar rachões de vôlei.

## Funcionalidades implementadas
- Cadastro, edição, exclusão, busca e filtro de atletas.
- Criação de rachões, seleção de participantes e sorteio inteligente.
- Prévia, novo sorteio, troca manual e consulta de equipes salvas.
- Rodízio Rei da Quadra: vencedor permanece; perdedor vai ao fim da fila.
- Três vitórias consecutivas: a equipe descansa uma partida e retorna ao fim da fila.
- Placar por pontos, troca automática do saque para quem vence o rally e desfazer último ponto.
- Persistência local em `localStorage` (`voleizim.v1`) e cache PWA.

## Regras do rodízio
- A partida termina quando uma equipe alcança a pontuação-alvo configurada no rachão e mantém pelo menos 2 pontos de vantagem.
- A equipe vencedora permanece em quadra; a perdedora vai ao fim da fila.
- Ao vencer três partidas seguidas, a equipe sai por uma partida completa; após essa partida, retorna ao fim da fila.
- Com apenas duas equipes ativas, a regra de descanso após três vitórias não é aplicada, pois não existe uma terceira equipe para ocupar a quadra.
- O saque passa para a equipe que vence cada ponto.
- O último ponto, inclusive o ponto que encerra uma partida, pode ser desfeito.

## Dados e hospedagem
- Dados ficam localmente no navegador, na chave `voleizim.v1`.
- Sem backend pago, sem OnSpace Cloud e sem créditos OnSpace.
- GitHub Pages pode hospedar os arquivos estáticos via HTTPS.


### Regra de pontuação
A partida só termina quando uma equipe alcança a pontuação configurada e mantém pelo menos 2 pontos de vantagem. Exemplo: com alvo de 12, 12×11 não encerra; 13×11 encerra.


## Correção de armazenamento — versão 10
- O histórico de desfazer mantém snapshots independentes, sem copiar o próprio histórico.
- Na abertura, históricos antigos são normalizados e a migração é gravada automaticamente em `voleizim.v1`.
- Se a gravação da migração falhar, os dados originais não são apagados.
- Service Worker atualizado para `voleizim-shell-v10`.


## Versão 11 — confirmação entre partidas
- Ao terminar uma partida, o placar final permanece visível.
- Um card informa a equipe vencedora e as duas equipes previstas para a próxima partida.
- O rodízio só zera o placar e inicia a próxima partida após confirmação em “INICIAR PRÓXIMA PARTIDA”.
- “AGORA NÃO” fecha a tela mantendo o resultado pendente para continuar depois.
- O último ponto ainda pode ser desfeito antes de confirmar a próxima partida.
- Service Worker atualizado para `voleizim-shell-v11`.


## Versão 12 — robustez da confirmação e desfazer
- Snapshots antigos e novos preservam o estado `pendingNext`, inclusive quando há uma partida concluída aguardando confirmação.
- Rotações salvas em versões anteriores recebem os campos ausentes sem reiniciar placar, fila ou sequência de vitórias.
- Desfazer restaura também o estado pendente e o histórico de partidas; se o salvamento falhar, o estado anterior é recuperado na memória.
- Service Worker atualizado para `voleizim-shell-v12` para invalidar o cache anterior.
