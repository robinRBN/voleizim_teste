const DB_KEY = "voleizim.v1";
const initial = { athletes: [], sessions: [], matches: [] };
const $ = (s) => document.querySelector(s);

function normalizeRotationSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return null;
  return {
    court: Array.isArray(snapshot.court) ? snapshot.court.slice() : [],
    queue: Array.isArray(snapshot.queue) ? snapshot.queue.slice() : [],
    resting: Array.isArray(snapshot.resting) ? snapshot.resting.map(item => ({...item})) : [],
    streaks: snapshot.streaks && typeof snapshot.streaks === "object" ? {...snapshot.streaks} : {},
    completedCount: Number(snapshot.completedCount) || 0,
    current: snapshot.current && typeof snapshot.current === "object"
      ? {...snapshot.current}
      : {scoreA:0, scoreB:0, servingTeam:0, number:1},
    pendingNext: snapshot.pendingNext && typeof snapshot.pendingNext === "object"
      ? {...snapshot.pendingNext, court: Array.isArray(snapshot.pendingNext.court) ? snapshot.pendingNext.court.slice() : []}
      : null
    // O snapshot não deve conter undoStack: isso criava cópias recursivas
    // e fazia o armazenamento crescer exponencialmente a cada ponto.
  };
}

function loadDB() {
  try {
    const stored = localStorage.getItem(DB_KEY);
    if (!stored) return structuredClone(initial);

    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Formato de dados inválido");
    }

    // Migra o histórico antigo de desfazer, removendo snapshots aninhados.
    const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
    sessions.forEach(session => {
      const rotation = session?.rotation;
      if (!rotation || typeof rotation !== "object") return;
      const oldStack = Array.isArray(rotation.undoStack) ? rotation.undoStack : [];
      rotation.undoStack = oldStack
        .slice(-50)
        .map(normalizeRotationSnapshot)
        .filter(Boolean);
    });

    // Mantém os dados existentes e completa somente coleções ausentes ou inválidas.
    const normalizedDB = {
      athletes: Array.isArray(parsed.athletes) ? parsed.athletes : [],
      sessions,
      matches: Array.isArray(parsed.matches) ? parsed.matches : []
    };

    // Persistir a migração para que snapshots antigos não voltem a ocupar espaço.
    const normalizedJSON = JSON.stringify(normalizedDB);
    if (normalizedJSON !== stored) {
      try {
        localStorage.setItem(DB_KEY, normalizedJSON);
        console.info("VÔLEIZIM: migração do histórico de desfazer salva com sucesso.");
      } catch (migrationError) {
        // Não apagar nem sobrescrever os dados originais se a migração falhar.
        console.warn("VÔLEIZIM: não foi possível persistir a migração automática. Os dados originais foram preservados.", migrationError);
      }
    }

    return normalizedDB;
  } catch (error) {
    console.error("Não foi possível carregar os dados do VÔLEIZIM:", error);
    return structuredClone(initial);
  }
}

// Inicializa o banco local antes de registrar e executar as ações da interface.
let db = loadDB();

function saveDB() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    render();
    return true;
  } catch (error) {
    console.error("Não foi possível salvar os dados do VÔLEIZIM:", error);
    toast("Não foi possível salvar. Verifique o espaço disponível no navegador.");
    return false;
  }
}
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2200)}
function openDialog(id){$("#"+id).showModal()}
function closeDialog(id){$("#"+id).close()}
function positionName(p){return ({levantador:"Levantador/Rede",ponta:"Ponta/Ataque",fundo:"Fundo-Meio/Recepção",flex:"Qualquer posição"})[p]||p}
function escapeHTML(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function render(){
  $("#athleteCount").textContent=db.athletes.length;
  $("#sessionCount").textContent=db.sessions.length;
  $("#matchCount").textContent=db.matches.length;
  const q=($("#athleteSearch")?.value||"").trim().toLocaleLowerCase("pt-BR");
  const sex=$("#athleteFilter")?.value||"todos";
  const filtered=db.athletes.filter(a=>a.name.toLocaleLowerCase("pt-BR").includes(q)&&(sex==="todos"||a.sex===sex));
  const preview=$("#athletePreview");
  if(!db.athletes.length){preview.innerHTML='<div class="empty-state"><span>🏐</span><strong>Sua galera começa aqui</strong><p>Cadastre os atletas para montar os primeiros times.</p></div>'}
  else if(!filtered.length){preview.innerHTML='<div class="empty-state"><strong>Nenhum atleta encontrado</strong><p>Tente outro nome ou filtro.</p></div>'}
  else {preview.innerHTML=filtered.map(a=>`<article class="athlete-card"><strong>${escapeHTML(a.name)}</strong><small>${a.sex==="M"?"Masculino":"Feminino"} · ${positionName(a.position)}</small><div class="stars">${"★".repeat(a.level)}${"☆".repeat(5-a.level)}</div><div class="athlete-actions"><button data-edit="${a.id}">EDITAR</button><button class="delete" data-delete="${a.id}">EXCLUIR</button></div></article>`).join("")}
  const sessions=$("#sessionPreview");
  sessions.innerHTML=db.sessions.length?db.sessions.slice(-3).reverse().map(s=>`<button type="button" class="session-card session-open" data-open-session="${escapeHTML(s.id)}"><span class="session-card-copy"><strong>${escapeHTML(s.name)}</strong><small>${escapeHTML(s.format || "Formato não informado")} · ${s.teamCount || "—"} equipes · ${s.participantIds?.length || 0} atletas · ${s.target || "—"} pontos · ${Array.isArray(s.teams) ? "equipes confirmadas" : "configuração salva"} · ${s.createdAt ? new Date(s.createdAt).toLocaleDateString("pt-BR") : "data não informada"}</small><small class="session-open-hint">TOQUE PARA VER O RACHÃO E AS EQUIPES →</small></span><span aria-hidden="true">🏐</span></button>`).join(""):'<p class="muted">Nenhum rachão registrado ainda.</p>';
}

function openSavedSession(sessionId) {
  const session = db.sessions.find(item => item.id === sessionId);
  if (!session) { toast("Não foi possível encontrar esse rachão."); return; }

  $("#sessionDetailTitle").textContent = session.name || "Rachão";
  activeSessionId = session.id;
  const participantCount = Array.isArray(session.participantIds) ? session.participantIds.length : 0;
  const savedTeams = Array.isArray(session.teams) ? session.teams : null;
  const playedMatches = db.matches.filter(match => match.sessionId === session.id).length;
  $("#sessionDetailSummary").innerHTML = `
    <div class="draw-metric"><span>FORMATO</span><strong>${escapeHTML(session.format || "—")}</strong></div>
    <div class="draw-metric"><span>EQUIPES</span><strong>${session.teamCount || savedTeams?.length || "—"}</strong></div>
    <div class="draw-metric"><span>ATLETAS</span><strong>${participantCount}</strong></div>
    <div class="draw-metric"><span>PARTIDAS</span><strong>${playedMatches}</strong></div>`;

  const warnings = [];
  if (!savedTeams) warnings.push("Este rachão foi salvo sem uma distribuição de equipes confirmada. Abra um novo sorteio para formar as equipes.");
  const teamIds = savedTeams ? savedTeams.flat() : [];
  const missingIds = teamIds.filter(id => !db.athletes.some(a => a.id === id));
  if (missingIds.length) warnings.push(`${missingIds.length} atleta(s) não estão mais no cadastro atual. Os registros do rachão foram preservados, mas os dados desses atletas não estão disponíveis.`);
  $("#sessionDetailWarnings").innerHTML = warnings.length ? `<strong>Observações:</strong><ul>${warnings.map(w => `<li>${escapeHTML(w)}</li>`).join("")}</ul>` : "";

  if (!savedTeams) {
    $("#sessionDetailTeams").innerHTML = '<p class="muted">Nenhuma equipe confirmada foi encontrada neste rachão.</p>';
  } else {
    $("#sessionDetailTeams").innerHTML = savedTeams.map((team, index) => {
      const stats = teamStats(team, db.athletes);
      const unavailable = team.filter(id => !db.athletes.some(a => a.id === id)).length;
      const players = stats.members.map(a => `<div class="draw-player"><strong>${escapeHTML(a.name)}</strong><small>${a.sex === "M" ? "M" : "F"} · ${positionName(a.position)} · ${a.level}★</small></div>`).join("");
      const missingPlayers = unavailable ? `<div class="draw-player"><strong>${unavailable} atleta(s) sem cadastro</strong><small>Dados indisponíveis</small></div>` : "";
      return `<article class="draw-team"><h3>Equipe ${index + 1}</h3>${players}${missingPlayers || (!players ? '<div class="team-empty">Nenhum atleta nesta equipe.</div>' : '')}<div class="team-stats"><strong>Nível:</strong> ${stats.sum} pontos · média ${stats.mean.toFixed(2)}<br><strong>Sexo:</strong> ${stats.m} masculino(s) / ${stats.f} feminino(s)<br><strong>Posições:</strong> ${stats.pos.join(" · ")} · Flex ${stats.flex}</div></article>`;
    }).join("");
  }
  $("#openRotationBtn").disabled = !savedTeams || savedTeams.filter(team => team.length).length < 2;
  $("#openRotationBtn").textContent = session.rotation ? "CONTINUAR RODÍZIO" : "INICIAR RODÍZIO";
  openDialog("sessionDetailDialog");
}

const MAX_UNDO_HISTORY = 50;

function cloneRotationState(rotation) {
  return {
    court: rotation.court.slice(),
    queue: rotation.queue.slice(),
    resting: rotation.resting.map(item => ({...item})),
    streaks: {...rotation.streaks},
    completedCount: rotation.completedCount,
    current: {...rotation.current},
    pendingNext: rotation.pendingNext ? {
      ...rotation.pendingNext,
      court: rotation.pendingNext.court.slice()
    } : null
    // O histórico de desfazer fica somente no estado principal da rotação.
  };
}

function ensureRotation(session) {
  if (!Array.isArray(session.teams) || session.teams.length < 2) return false;
  const active = session.teams
    .map((team, index) => ({team, index}))
    .filter(item => Array.isArray(item.team) && item.team.length > 0)
    .map(item => item.index);
  if (active.length < 2) return false;

  if (!session.rotation || typeof session.rotation !== "object") {
    session.rotation = {
      court: active.slice(0,2), queue: active.slice(2), resting: [],
      streaks: Object.fromEntries(active.map(index => [index, 0])),
      completedCount: 0,
      current: {scoreA:0, scoreB:0, servingTeam:active[0], number:1},
      pendingNext: null, undoStack: []
    };
    session.status = "em_andamento";
  } else {
    // Completa campos ausentes de rotações salvas em versões anteriores sem
    // reiniciar placar, fila, sequência de vitórias ou partida pendente.
    const rotation = session.rotation;
    if (!Array.isArray(rotation.court) || rotation.court.length !== 2) rotation.court = active.slice(0,2);
    if (!Array.isArray(rotation.queue)) rotation.queue = active.filter(index => !rotation.court.includes(index));
    if (!Array.isArray(rotation.resting)) rotation.resting = [];
    if (!rotation.streaks || typeof rotation.streaks !== "object") rotation.streaks = {};
    active.forEach(index => { if (!Number.isFinite(Number(rotation.streaks[index]))) rotation.streaks[index] = 0; });
    rotation.completedCount = Math.max(0, Number(rotation.completedCount) || 0);
    if (!rotation.current || typeof rotation.current !== "object") {
      rotation.current = {scoreA:0, scoreB:0, servingTeam:rotation.court[0], number:rotation.completedCount + 1};
    } else {
      rotation.current.scoreA = Math.max(0, Number(rotation.current.scoreA) || 0);
      rotation.current.scoreB = Math.max(0, Number(rotation.current.scoreB) || 0);
      if (!Number.isInteger(rotation.current.servingTeam)) rotation.current.servingTeam = rotation.court[0];
      if (!Number.isInteger(rotation.current.number)) rotation.current.number = rotation.completedCount + 1;
    }
    if (!Array.isArray(rotation.undoStack)) rotation.undoStack = [];
    rotation.undoStack = rotation.undoStack.slice(-MAX_UNDO_HISTORY).map(normalizeRotationSnapshot).filter(Boolean);
    if (!rotation.pendingNext || typeof rotation.pendingNext !== "object") rotation.pendingNext = null;
    else if (!Array.isArray(rotation.pendingNext.court) || rotation.pendingNext.court.length !== 2) rotation.pendingNext = null;
  }
  return true;
}

function teamName(session, index) {
  return `Equipe ${Number(index) + 1}`;
}

function teamRosterHTML(session, index) {
  const ids = session.teams[index] || [];
  const names = ids.map(id => db.athletes.find(a => a.id === id)?.name || "Atleta sem cadastro");
  return names.length ? names.map(name => `<span>${escapeHTML(name)}</span>`).join("") : '<span class="muted">Sem atletas cadastrados</span>';
}

function renderMatchDialog() {
  const session = db.sessions.find(item => item.id === activeSessionId);
  if (!session || !ensureRotation(session)) return;
  const rotation = session.rotation;
  const [teamA, teamB] = rotation.court;
  const current = rotation.current;
  $("#matchSessionName").textContent = session.name || "Rachão";
  $("#matchNumber").textContent = `PARTIDA ${String(current.number).padStart(2,"0")}`;
  $("#matchTarget").textContent = `Alvo: ${session.target} pontos · 2 de diferença`;
  $("#matchTeamAName").textContent = teamName(session, teamA);
  $("#matchTeamBName").textContent = teamName(session, teamB);
  $("#matchTeamARoster").innerHTML = teamRosterHTML(session, teamA);
  $("#matchTeamBRoster").innerHTML = teamRosterHTML(session, teamB);
  $("#matchScoreA").textContent = current.scoreA;
  $("#matchScoreB").textContent = current.scoreB;
  $("#matchServe").textContent = teamName(session, current.servingTeam);
  $("#matchTeamABox").classList.toggle("serving", current.servingTeam === teamA);
  $("#matchTeamBBox").classList.toggle("serving", current.servingTeam === teamB);
  $("#matchQueue").innerHTML = rotation.queue.length ? rotation.queue.map((index, position) => `<div class="rotation-row"><span class="queue-position">${position+1}</span><strong>${teamName(session,index)}</strong><small>aguardando</small></div>`).join("") : '<p class="muted">Nenhuma equipe aguardando.</p>';
  $("#matchResting").innerHTML = rotation.resting.length ? rotation.resting.map(item => `<div class="rotation-row resting-row"><strong>${teamName(session,item.team)}</strong><small>descanso de 1 partida</small></div>`).join("") : '<p class="muted">Nenhuma equipe em descanso obrigatório.</p>';
  const streakA = rotation.streaks[teamA] || 0;
  const streakB = rotation.streaks[teamB] || 0;
  $("#matchStreaks").textContent = `${teamName(session,teamA)}: ${streakA} vitória(s) seguida(s) · ${teamName(session,teamB)}: ${streakB} vitória(s) seguida(s)`;
  $("#matchRuleNote").textContent = session.teams.filter(team => team.length).length < 3
    ? "Com apenas 2 equipes ativas, não há fila para aplicar o descanso após 3 vitórias; elas se enfrentam alternadamente."
    : "Quem vence permanece. Ao completar 3 vitórias seguidas, a equipe descansa uma partida e retorna ao final da fila.";

  const pending = rotation.pendingNext;
  const resultCard = $("#matchResultCard");
  resultCard.hidden = !pending;
  if (pending) {
    $("#matchResultWinner").textContent = `${teamName(session, pending.winner)} venceu!`;
    $("#matchResultScore").textContent = `${pending.scoreA} × ${pending.scoreB}`;
    $("#matchNextTeamA").textContent = teamName(session, pending.court[0]);
    $("#matchNextTeamB").textContent = teamName(session, pending.court[1]);
    $("#matchNextNote").textContent = pending.winnerResting
      ? `${teamName(session, pending.winner)} completou 3 vitórias consecutivas e ficará uma partida descansando.`
      : `${teamName(session, pending.winner)} permanece na quadra. ${teamName(session, pending.court[1])} entra para a próxima partida.`;
  }
  document.querySelectorAll("[data-add-point]").forEach(button => {
    button.disabled = Boolean(pending);
  });
  $("#undoPointBtn").disabled = !rotation.undoStack.length;
}

function openRotation(sessionId) {
  const session = db.sessions.find(item => item.id === sessionId);
  if (!session || !ensureRotation(session)) { toast("Este rachão precisa ter pelo menos duas equipes com atletas."); return; }
  activeSessionId = sessionId;
  if (!saveDB()) return;
  closeDialog("sessionDetailDialog");
  renderMatchDialog();
  openDialog("matchDialog");
}

function saveRotationAction() {
  const session = db.sessions.find(item => item.id === activeSessionId);
  if (!session) return false;
  if (!saveDB()) return false;
  renderMatchDialog();
  return true;
}

function finishCurrentMatch(session) {
  const rotation = session.rotation;
  const [teamA, teamB] = rotation.court;
  const current = rotation.current;
  const winner = current.scoreA > current.scoreB ? teamA : teamB;
  const loser = winner === teamA ? teamB : teamA;
  const finalScore = {scoreA: current.scoreA, scoreB: current.scoreB};

  rotation.completedCount += 1;
  const matchRecord = {
    id: crypto.randomUUID(), sessionId: session.id, number: current.number,
    teamA, teamB, scoreA: current.scoreA, scoreB: current.scoreB,
    winner, loser, completedAt: new Date().toISOString()
  };
  db.matches.push(matchRecord);
  rotation.streaks[winner] = (rotation.streaks[winner] || 0) + 1;
  rotation.streaks[loser] = 0;

  const activeCount = session.teams.filter(team => team.length > 0).length;
  rotation.queue.push(loser);
  // Libera quem já cumpriu uma partida completa de descanso.
  const released = rotation.resting.filter(item => item.releaseAfter <= rotation.completedCount);
  rotation.resting = rotation.resting.filter(item => item.releaseAfter > rotation.completedCount);
  released.forEach(item => rotation.queue.push(item.team));

  const forcedRest = activeCount >= 3 && rotation.streaks[winner] >= 3 && rotation.queue.length >= 2;
  let nextCourt;
  if (forcedRest) {
    rotation.resting.push({team:winner, releaseAfter:rotation.completedCount + 1});
    rotation.streaks[winner] = 0;
    nextCourt = [rotation.queue.shift(), rotation.queue.shift()];
  } else {
    const next = rotation.queue.shift();
    nextCourt = [winner, next === undefined ? loser : next];
  }

  // Mantém o placar final visível e aguarda a confirmação antes de zerar a próxima partida.
  rotation.pendingNext = {
    court: nextCourt,
    winner,
    loser,
    scoreA: finalScore.scoreA,
    scoreB: finalScore.scoreB,
    winnerResting: forcedRest,
    number: rotation.completedCount + 1
  };
}

function startNextMatch() {
  const session = db.sessions.find(item => item.id === activeSessionId);
  const rotation = session?.rotation;
  if (!session || !rotation?.pendingNext) return;

  const previous = cloneRotationState(rotation);
  const pending = rotation.pendingNext;
  rotation.court = pending.court.slice();
  rotation.current = {
    scoreA: 0,
    scoreB: 0,
    servingTeam: rotation.court[0],
    number: pending.number
  };
  rotation.pendingNext = null;

  if (!saveRotationAction()) {
    Object.assign(rotation, previous);
    renderMatchDialog();
    return;
  }
}

function addMatchPoint(teamSide) {
  const session = db.sessions.find(item => item.id === activeSessionId);
  if (!session || !ensureRotation(session)) return;
  const rotation = session.rotation;
  const snapshot = cloneRotationState(rotation);
  rotation.undoStack.push(snapshot);
  if (rotation.undoStack.length > MAX_UNDO_HISTORY) rotation.undoStack.shift();
  const teamIndex = rotation.court[teamSide];
  if (teamSide === 0) rotation.current.scoreA += 1;
  else rotation.current.scoreB += 1;
  rotation.current.servingTeam = teamIndex;
  const target = Number(session.target) || 21;
  const scoreDifference = Math.abs(rotation.current.scoreA - rotation.current.scoreB);
  const reachedTarget = Math.max(rotation.current.scoreA, rotation.current.scoreB) >= target;
  // A partida só termina ao atingir o alvo com pelo menos 2 pontos de vantagem.
  if (reachedTarget && scoreDifference >= 2) finishCurrentMatch(session);
  if (!saveRotationAction()) {
    // Reverte placar, fila e eventual partida concluída se o armazenamento falhar.
    const prior = rotation.undoStack.pop();
    Object.assign(rotation, prior);
    db.matches = db.matches.filter(match => match.sessionId !== session.id || match.number <= prior.completedCount);
    renderMatchDialog();
  }
}

function undoMatchPoint() {
  const session = db.sessions.find(item => item.id === activeSessionId);
  if (!session?.rotation?.undoStack?.length) { toast("Não há ponto para desfazer."); return; }
  const rotation = session.rotation;
  const beforeUndo = cloneRotationState(rotation);
  const previousUndoStack = rotation.undoStack.slice();
  const previousMatches = db.matches.slice();
  const history = rotation.undoStack.slice(0, -1);
  const previous = normalizeRotationSnapshot(rotation.undoStack[rotation.undoStack.length - 1]);
  if (!previous) { toast("Não foi possível restaurar o ponto anterior."); return; }

  Object.assign(rotation, previous);
  rotation.undoStack = history;
  db.matches = db.matches.filter(match => match.sessionId !== session.id || match.number <= previous.completedCount);
  if (!saveRotationAction()) {
    Object.assign(rotation, beforeUndo);
    rotation.undoStack = previousUndoStack;
    db.matches = previousMatches;
    renderMatchDialog();
    return;
  }
  // Atualiza imediatamente placar, card de resultado e controles após o undo.
  renderMatchDialog();
  toast("Último ponto desfeito.");
}

$("#openRotationBtn").addEventListener("click", () => {
  if (activeSessionId) openRotation(activeSessionId);
});
$("#matchDialog").addEventListener("click", event => {
  const point = event.target.closest("[data-add-point]");
  if (point) addMatchPoint(Number(point.dataset.addPoint));
});
$("#undoPointBtn").addEventListener("click", undoMatchPoint);
$("#confirmNextMatchBtn").addEventListener("click", startNextMatch);
$("#laterNextMatchBtn").addEventListener("click", () => closeDialog("matchDialog"));

$("#sessionPreview").addEventListener("click", event => {
  const button = event.target.closest("[data-open-session]");
  if (button) openSavedSession(button.dataset.openSession);
});
$("#addAthleteBtn").addEventListener("click",()=>{
 $("#athleteForm").reset();$("#athleteForm [name=id]").value="";$("#athleteDialog h2").textContent="Adicionar atleta";$("#saveAthleteBtn").textContent="SALVAR ATLETA";openDialog("athleteDialog");
});
const selectedAthleteIds = new Set();
function getSessionCapacity() {
  const format = $("#sessionForm").elements.format.value;
  const teamCount = Number($("#sessionForm").elements.teamCount.value);
  const teamSize = Number(format.split("x")[0]);
  return { teamCount, teamSize, capacity: teamCount * teamSize };
}
function renderParticipantPicker() {
  const list = $("#participantList");
  if (!db.athletes.length) {
    list.innerHTML = '<p class="hint">Cadastre atletas antes de criar um rachão.</p>';
  } else {
    list.innerHTML = db.athletes.map(a => `<label class="participant-option"><input type="checkbox" value="${escapeHTML(a.id)}" ${selectedAthleteIds.has(a.id) ? "checked" : ""}><span>${escapeHTML(a.name)}</span><small>${a.sex === "M" ? "Masculino" : "Feminino"} · ${positionName(a.position)}</small></label>`).join("");
  }
  updateSessionCapacity();
}
function updateSessionCapacity() {
  const selected = [...selectedAthleteIds];
  const { teamCount, teamSize, capacity } = getSessionCapacity();
  const included = selected.slice(0, capacity);
  const excluded = selected.slice(capacity).map(id => db.athletes.find(a => a.id === id)?.name).filter(Boolean);
  const missing = Math.max(0, capacity - selected.length);
  $("#selectedCount").textContent = `${selected.length} selecionado(s)`;
  const note = $("#sessionCapacity");
  note.className = "capacity-note";
  if (!selected.length) {
    note.textContent = `Serão ${teamCount} equipes de ${teamSize} atletas (${capacity} vagas). Selecione os participantes.`;
  } else if (excluded.length) {
    note.classList.add("warning");
    note.innerHTML = `<strong>${included.length} participante(s) considerados; ${excluded.length} ficarão de fora por falta de vagas.</strong><br>Fora da seleção efetiva: ${excluded.map(escapeHTML).join(", ")}. Total de vagas: ${capacity}.`;
  } else if (missing) {
    note.classList.add("warning");
    note.innerHTML = `<strong>Faltam ${missing} participante(s)</strong> para preencher as ${capacity} vagas (${teamCount} equipes de ${teamSize}). O rachão poderá ser salvo incompleto; o sorteio deverá respeitar essa limitação.`;
  } else {
    note.classList.add("good");
    note.textContent = `Vagas preenchidas: ${selected.length}/${capacity}. ${teamCount} equipes de ${teamSize} atletas.`;
  }
}
$("#newSessionBtn").addEventListener("click",()=>{
  $("#sessionForm").reset();
  $("#sessionForm").elements.teamCount.value = "3";
  selectedAthleteIds.clear();
  renderParticipantPicker();
  openDialog("sessionDialog");
});
$("#participantList").addEventListener("change", e => {
  const checkbox = e.target.closest('input[type="checkbox"]');
  if (!checkbox) return;
  if (checkbox.checked) {
    if (selectedAthleteIds.size >= 28) {
      checkbox.checked = false;
      toast("O limite é de 28 participantes por rachão.");
      return;
    }
    selectedAthleteIds.add(checkbox.value);
  } else selectedAthleteIds.delete(checkbox.value);
  updateSessionCapacity();
});
$("#selectAllAthletes").addEventListener("click", () => {
  selectedAthleteIds.clear();
  db.athletes.slice(0, 28).forEach(a => selectedAthleteIds.add(a.id));
  renderParticipantPicker();
  if (db.athletes.length > 28) toast("Foram selecionados os primeiros 28 atletas.");
});
$("#clearAthletes").addEventListener("click", () => {
  selectedAthleteIds.clear();
  renderParticipantPicker();
});
$("#sessionForm").elements.format.addEventListener("change", updateSessionCapacity);
$("#sessionForm").elements.teamCount.addEventListener("change", updateSessionCapacity);
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>closeDialog(b.dataset.close)));
$("#athleteForm").addEventListener("submit",e=>{
 e.preventDefault();const f=new FormData(e.currentTarget);const name=String(f.get("name")).trim();const id=f.get("id");
 if(!name)return;
 if(!id&&db.athletes.length>=80){toast("Limite de 80 atletas atingido.");return}
 const athlete={id:id||crypto.randomUUID(),name,sex:f.get("sex"),position:f.get("position"),level:Number(f.get("level"))};
 if(id){const idx=db.athletes.findIndex(a=>a.id===id);if(idx>=0)db.athletes[idx]={...db.athletes[idx],...athlete}}
 else db.athletes.push({...athlete,createdAt:new Date().toISOString()});
 saveDB();closeDialog("athleteDialog");toast(id?"Cadastro atualizado!":"Atleta cadastrado!");
});
$("#athletePreview").addEventListener("click",e=>{
 const edit=e.target.closest("[data-edit]")?.dataset.edit;
 const del=e.target.closest("[data-delete]")?.dataset.delete;
 if(edit){const a=db.athletes.find(x=>x.id===edit);if(!a)return;const f=$("#athleteForm");f.elements.name.value=a.name;f.elements.sex.value=a.sex;f.elements.position.value=a.position;f.elements.level.value=a.level;f.elements.id.value=a.id;$("#athleteDialog h2").textContent="Editar atleta";$("#saveAthleteBtn").textContent="SALVAR ALTERAÇÕES";openDialog("athleteDialog")}
 if(del){const a=db.athletes.find(x=>x.id===del);if(!a)return;if(confirm(`Excluir ${a.name}? Essa ação não pode ser desfeita.`)){const previous=db.athletes;db.athletes=db.athletes.filter(x=>x.id!==del);if(saveDB())toast("Atleta excluído.");else db.athletes=previous}}
});
$("#athleteSearch").addEventListener("input",render);
$("#athleteFilter").addEventListener("change",render);

let draftSession = null;
let draftTeams = [];
let activeSessionId = null;

function shuffleCopy(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function getDraftAthletes() {
  const byId = new Map(db.athletes.map(a => [a.id, a]));
  return (draftSession?.participantIds || []).map(id => byId.get(id)).filter(Boolean);
}
function distributionMetrics(teams, athletes) {
  const all = athletes.length || 1;
  const nonEmpty = teams.filter(t => t.length);
  const means = nonEmpty.map(team => team.reduce((sum,id) => sum + (Number(athletes.find(a=>a.id===id)?.level)||0),0) / team.length);
  const avgMean = means.length ? means.reduce((a,b)=>a+b,0)/means.length : 0;
  const levelCost = means.length ? means.reduce((sum,v)=>sum+Math.pow((v-avgMean)/4,2),0)/means.length : 0;
  const sexes = ["M","F"];
  let sexCost = 0;
  sexes.forEach(sex => {
    const globalCount = athletes.filter(a=>a.sex===sex).length;
    teams.forEach(team => {
      const expected = globalCount * team.length / all;
      const actual = team.filter(id=>athletes.find(a=>a.id===id)?.sex===sex).length;
      sexCost += Math.pow(actual-expected,2) / Math.max(1, team.length*team.length);
    });
  });
  sexCost /= Math.max(1, teams.length * sexes.length);
  const positions = ["levantador","ponta","fundo"];
  let positionCost = 0;
  positions.forEach(position => {
    const globalCount = athletes.filter(a=>a.position===position).length;
    teams.forEach(team => {
      const expected = globalCount * team.length / all;
      const actual = team.filter(id=>athletes.find(a=>a.id===id)?.position===position).length;
      positionCost += Math.pow(actual-expected,2) / Math.max(1, team.length*team.length);
      if (globalCount >= teams.length && team.length && actual===0) positionCost += 0.7;
    });
  });
  positionCost /= Math.max(1, teams.length * positions.length);
  return { score:(levelCost+sexCost+positionCost)/3, levelCost, sexCost, positionCost };
}
function createCandidate(athletes, teamCount) {
  const teams = Array.from({length:teamCount},()=>[]);
  shuffleCopy(athletes).forEach((athlete,index)=>teams[index % teamCount].push(athlete.id));
  return teams;
}
function generateBalancedDraw() {
  const athletes=getDraftAthletes(), count=draftSession.teamCount;
  if(!athletes.length)return Array.from({length:count},()=>[]);
  const candidates=[];
  for(let i=0;i<700;i++){
    const teams=createCandidate(athletes,count);
    candidates.push({teams,metrics:distributionMetrics(teams,athletes)});
  }
  candidates.sort((a,b)=>a.metrics.score-b.metrics.score);
  const best=candidates.slice(0,Math.min(5,candidates.length));
  return best[Math.floor(Math.random()*best.length)].teams;
}
function teamStats(team,athletes){
  const members=team.map(id=>athletes.find(a=>a.id===id)).filter(Boolean);
  const sum=members.reduce((v,a)=>v+(Number(a.level)||0),0);
  const m=members.filter(a=>a.sex==="M").length,f=members.filter(a=>a.sex==="F").length;
  const pos=["levantador","ponta","fundo"].map(p=>`${p} ${members.filter(a=>a.position===p).length}`);
  const flex=members.filter(a=>a.position==="flex").length;
  return {members,sum,mean:members.length?sum/members.length:0,m,f,pos,flex};
}
function renderSwapSelectors(){
  const a=$("#swapTeamA"),b=$("#swapTeamB");
  const oldA=a.value===""?0:Number(a.value),oldB=b.value===""?Math.min(1,draftTeams.length-1):Number(b.value);
  const opts=draftTeams.map((t,i)=>`<option value="${i}">Equipe ${i+1}</option>`).join("");
  a.innerHTML=opts;b.innerHTML=opts;
  a.value=String(Math.min(oldA,draftTeams.length-1));
  b.value=String(Math.min(oldB,draftTeams.length-1));
  if(draftTeams.length>1&&a.value===b.value)b.value=String((Number(a.value)+1)%draftTeams.length);
  updateSwapAthletes();
}
function updateSwapAthletes(){
  const athletes=getDraftAthletes();
  [["#swapTeamA","#swapAthleteA"],["#swapTeamB","#swapAthleteB"]].forEach(([teamSel,athleteSel])=>{
    const team=draftTeams[Number($(teamSel).value)]||[];
    $(athleteSel).innerHTML=team.map(id=>{
      const athlete=athletes.find(a=>a.id===id);
      return athlete?`<option value="${escapeHTML(id)}">${escapeHTML(athlete.name)}</option>`:"";
    }).join("");
  });
}
function renderDrawPreview(){
  const athletes=getDraftAthletes(),metrics=distributionMetrics(draftTeams,athletes);
  const missing=Math.max(0,draftSession.teamCount*draftSession.teamSize-athletes.length);
  $("#drawSummary").innerHTML=`
    <div class="draw-metric"><span>ATLETAS</span><strong>${athletes.length}</strong></div>
    <div class="draw-metric"><span>MÉDIA GERAL</span><strong>${(athletes.reduce((s,a)=>s+Number(a.level||0),0)/(athletes.length||1)).toFixed(1)}</strong></div>
    <div class="draw-metric"><span>ÍNDICE ESTIMADO</span><strong>${(100/(1+metrics.score*8)).toFixed(0)}%</strong></div>
    <div class="draw-metric"><span>VAGAS VAZIAS</span><strong>${missing}</strong></div>`;
  const warnings=[];
  if(missing)warnings.push(`Há ${missing} vaga(s) sem preenchimento; nenhuma pessoa foi criada para completar as equipes.`);
  if(draftSession.excludedIds?.length)warnings.push(`${draftSession.excludedIds.length} participante(s) selecionado(s) ficaram fora por exceder a capacidade configurada.`);
  if(athletes.length<draftSession.teamCount)warnings.push("Há menos participantes do que equipes; algumas equipes ficarão vazias.");
  const male=athletes.filter(a=>a.sex==="M").length,female=athletes.filter(a=>a.sex==="F").length;
  if(!male||!female)warnings.push("A lista contém participantes de apenas um sexo; não é possível distribuir homens e mulheres entre as equipes.");
  ["levantador","ponta","fundo"].forEach(position=>{
    const count=athletes.filter(a=>a.position===position).length;
    if(count>0&&count<draftSession.teamCount)warnings.push(`Existem apenas ${count} atleta(s) na posição ${position}; não é possível colocar essa posição em todas as equipes.`);
  });
  if(!athletes.some(a=>["levantador","ponta","fundo"].includes(a.position)))warnings.push("Não há posições especializadas cadastradas; todos os participantes são flexíveis.");
  $("#drawWarnings").innerHTML=warnings.length?`<strong>Atenção à composição:</strong><ul>${warnings.map(w=>`<li>${escapeHTML(w)}</li>`).join("")}</ul>`:"";
  $("#drawTeams").innerHTML=draftTeams.map((team,i)=>{
    const st=teamStats(team,athletes);
    return `<article class="draw-team"><h3>Equipe ${i+1}</h3>${st.members.length?st.members.map(a=>`<div class="draw-player"><strong>${escapeHTML(a.name)}</strong><small>${a.sex==="M"?"M":"F"} · ${positionName(a.position)} · ${a.level}★</small></div>`).join(""):'<div class="team-empty">Aguardando participante</div>'}
      <div class="team-stats"><strong>Nível:</strong> ${st.sum} pontos · média ${st.mean.toFixed(2)}<br><strong>Sexo:</strong> ${st.m} masculino(s) / ${st.f} feminino(s)<br><strong>Posições:</strong> ${st.pos.join(" · ")} · Flex ${st.flex}</div></article>`;
  }).join("");
  renderSwapSelectors();
}
function openDrawPreview(session){
  draftSession=session;draftTeams=generateBalancedDraw();
  $("#swapFeedback").textContent="As métricas serão recalculadas após cada troca.";
  renderDrawPreview();closeDialog("sessionDialog");openDialog("drawDialog");
}
$("#sessionForm").addEventListener("submit",e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget),target=Number(f.get("target"));
  if(target<5||target>50){toast("Defina uma pontuação entre 5 e 50.");return}
  const {teamCount,teamSize,capacity}=getSessionCapacity(),selected=[...selectedAthleteIds];
  if(!selected.length){toast("Selecione pelo menos um atleta.");return}
  const participantIds=selected.slice(0,capacity),excludedIds=selected.slice(capacity);
  const session={id:crypto.randomUUID(),name:String(f.get("name")).trim()||"Rachão",format:f.get("format"),teamCount,teamSize,target,participantIds,excludedIds,vacancies:Math.max(0,capacity-selected.length),createdAt:new Date().toISOString(),status:"planejado"};
  if(participantIds.some(id=>!db.athletes.some(a=>a.id===id))){toast("Um participante não foi encontrado. Atualize a seleção.");return}
  openDrawPreview(session);
});
$("#rerollBtn").addEventListener("click",()=>{
  if(!draftSession)return;
  draftTeams=generateBalancedDraw();
  $("#swapFeedback").textContent="Novo sorteio gerado. Você pode continuar ajustando as equipes.";
  renderDrawPreview();toast("Sorteio refeito!");
});
$("#swapTeamA").addEventListener("change",updateSwapAthletes);
$("#swapTeamB").addEventListener("change",updateSwapAthletes);
$("#swapPlayersBtn").addEventListener("click",()=>{
  const a=Number($("#swapTeamA").value),b=Number($("#swapTeamB").value),idA=$("#swapAthleteA").value,idB=$("#swapAthleteB").value;
  if(a===b){toast("Escolha duas equipes diferentes.");return}
  if(!idA||!idB||!draftTeams[a]?.includes(idA)||!draftTeams[b]?.includes(idB)){toast("Selecione atletas válidos de equipes diferentes.");return}
  const before=distributionMetrics(draftTeams,getDraftAthletes()).score;
  const ia=draftTeams[a].indexOf(idA),ib=draftTeams[b].indexOf(idB);
  [draftTeams[a][ia],draftTeams[b][ib]]=[draftTeams[b][ib],draftTeams[a][ia]];
  const after=distributionMetrics(draftTeams,getDraftAthletes()).score,diff=after-before;
  $("#swapFeedback").textContent=Math.abs(diff)<0.00001?"Troca realizada. O equilíbrio permaneceu praticamente igual.":diff<0?`Troca realizada. O equilíbrio melhorou (custo ${Math.abs(diff).toFixed(4)} menor).`:`Troca realizada. O equilíbrio piorou (custo ${Math.abs(diff).toFixed(4)} maior).`;
  renderDrawPreview();
});
$("#confirmTeamsBtn").addEventListener("click",()=>{
  if(!draftSession)return;
  const athletes=getDraftAthletes(),flat=draftTeams.flat(),unique=new Set(flat);
  if(flat.length!==draftSession.participantIds.length||flat.length!==athletes.length||unique.size!==athletes.length||athletes.some(a=>!unique.has(a.id))){toast("Não foi possível confirmar: confira os participantes.");return}
  const session={...draftSession,teams:draftTeams.map(team=>team.slice()),status:"equipes_confirmadas",confirmedAt:new Date().toISOString()};
  db.sessions.push(session);
  if(!saveDB()){db.sessions.pop();return}
  draftSession=null;draftTeams=[];closeDialog("drawDialog");selectedAthleteIds.clear();$("#sessionForm").reset();
  toast("Equipes confirmadas e rachão salvo!");
});
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>{
 document.querySelectorAll(".nav-item").forEach(x=>x.classList.remove("active"));b.classList.add("active");
 const tab=b.dataset.tab;
 if(tab==="atletas"){window.scrollTo({top:document.querySelector(".section-head").offsetTop-10,behavior:"smooth"})}
 else if(tab==="rachao"){openDialog("sessionDialog")}
 else if(tab==="ranking"){toast("Ranking entra em uma próxima etapa.")}
 else {window.scrollTo({top:0,behavior:"smooth"})}
}));
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
render();
