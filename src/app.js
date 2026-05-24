import {
  ABILITIES,
  HEAVEN_DEADLINE_ROUND,
  MAX_AMMO,
  chooseCpuAbility,
  createInitialGame,
  getAbility,
  getDisabledReason,
  getHeavenStatus,
  getRoundsLeft,
  isAbilityUsable,
  resolveRound,
  startNextDuel,
} from "./game.js";

let state = createInitialGame();

const abilityGrid = document.querySelector("#ability-grid");
const resultText = document.querySelector("#result-text");
const battleLog = document.querySelector("#battle-log");
const resetButton = document.querySelector("#reset-button");
const roundLabel = document.querySelector("#round-label");
const humanScore = document.querySelector("#human-score");
const cpuScore = document.querySelector("#cpu-score");
const humanStatus = document.querySelector("#human-status");
const cpuStatus = document.querySelector("#cpu-status");
const humanAmmo = document.querySelector("#human-ammo");
const cpuAmmo = document.querySelector("#cpu-ammo");
const humanPlayed = document.querySelector("#human-played");
const cpuPlayed = document.querySelector("#cpu-played");
const roundTrack = document.querySelector("#round-track");
const humanHeavenStatus = document.querySelector("#human-heaven-status");
const cpuHeavenStatus = document.querySelector("#cpu-heaven-status");

abilityGrid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-ability]");
  if (!button) return;
  playRound(button.dataset.ability);
});

resetButton.addEventListener("click", () => {
  state = createInitialGame();
  render();
});

function playRound(humanAbilityId) {
  if (!isAbilityUsable(state, "human", humanAbilityId)) return;

  const cpuAbilityId = chooseCpuAbility(state);
  state = resolveRound(state, humanAbilityId, cpuAbilityId);
  render();
}

function render() {
  renderScores();
  renderMission();
  renderAgents();
  renderAbilities();
  renderLog();
  renderResult();
}

function renderScores() {
  humanScore.textContent = state.players.human.score;
  cpuScore.textContent = state.players.cpu.score;
  roundLabel.textContent = state.phase === "ended" ? "本局結束" : `第 ${state.round} 回合`;
}

function renderMission() {
  roundTrack.innerHTML = "";

  for (let round = 1; round <= HEAVEN_DEADLINE_ROUND; round += 1) {
    const marker = document.createElement("span");
    marker.className = getRoundMarkerClass(round);
    marker.textContent = round;
    roundTrack.append(marker);
  }

  humanHeavenStatus.className = `status-pill ${getHeavenStatus(state, "human")}`;
  cpuHeavenStatus.className = `status-pill ${getHeavenStatus(state, "cpu")}`;
  humanHeavenStatus.textContent = `你：${getHeavenText("human")}`;
  cpuHeavenStatus.textContent = `電腦：${getHeavenText("cpu")}`;
}

function renderAgents() {
  renderAmmo(humanAmmo, state.players.human.ammo);
  renderAmmo(cpuAmmo, state.players.cpu.ammo);

  humanStatus.textContent = getStatusText("human");
  cpuStatus.textContent = getStatusText("cpu");
  humanPlayed.textContent = getLastActionText("human");
  cpuPlayed.textContent = getLastActionText("cpu");
  cpuPlayed.classList.toggle("is-hidden", state.players.cpu.lastAction === null && state.phase === "playing");
}

function renderAbilities() {
  abilityGrid.innerHTML = "";

  for (const ability of ABILITIES) {
    const usable = isAbilityUsable(state, "human", ability.id);
    const disabledReason = usable ? "" : getDisabledReason(state, "human", ability.id);
    const button = document.createElement("button");
    button.className = `ability-card ability-${ability.id} ${usable ? "is-usable" : "is-disabled"}`;
    button.type = "button";
    button.disabled = !usable;
    button.dataset.ability = ability.id;
    button.innerHTML = `
      <span class="ability-visual">
        <img class="ability-art" src="${ability.image}" width="120" height="90" alt="" aria-hidden="true" />
        <strong class="ability-title">${ability.name}</strong>
      </span>
      <span class="ability-copy">
        <small>${ability.description}</small>
      </span>
      <span class="ability-meta">
        <span class="ability-cost">${getCostText(ability)}</span>
        ${disabledReason ? `<span class="disabled-reason">${disabledReason}</span>` : ""}
      </span>
    `;
    abilityGrid.append(button);
  }

  if (state.phase === "ended") {
    const nextButton = document.createElement("button");
    nextButton.className = "ability-card next-duel is-usable";
    nextButton.type = "button";
    nextButton.innerHTML = `
      <span class="ability-mark">↻</span>
      <span class="ability-copy">
        <strong>下一局</strong>
        <small>保留比分，重開一局 007 對決。</small>
      </span>
      <span class="ability-cost">開始</span>
    `;
    nextButton.addEventListener("click", () => {
      state = startNextDuel(state);
      render();
    });
    abilityGrid.append(nextButton);
  }
}

function renderLog() {
  battleLog.innerHTML = "";

  for (const entry of state.log) {
    const item = document.createElement("li");
    item.textContent = entry;
    battleLog.append(item);
  }
}

function renderResult() {
  if (state.result) {
    resultText.textContent = state.result;
    return;
  }

  resultText.textContent = "雙方同時出牌。十回合內每個人都要用一次上天堂；小精靈可以反制上天堂。";
}

function renderAmmo(container, ammo) {
  container.innerHTML = "";

  for (let index = 0; index < MAX_AMMO; index += 1) {
    const bullet = document.createElement("span");
    bullet.className = index < ammo ? "bullet is-loaded" : "bullet";
    container.append(bullet);
  }
}

function getStatusText(actor) {
  if (state.phase === "ended") {
    if (state.winner === actor) return "本局勝利";
    if (state.winner === "draw") return "本局平手";
    return "本局落敗";
  }

  const ammo = state.players[actor].ammo;
  const heaven = state.players[actor].hasUsedHeaven ? "已上天堂" : `剩 ${getRoundsLeft(state)} 回合`;
  return ammo === 0 ? `沒有子彈 · ${heaven}` : `${ammo} 顆子彈 · ${heaven}`;
}

function getLastActionText(actor) {
  const action = state.players[actor].lastAction;
  return action ? getAbility(action).name : actor === "cpu" ? "?" : "尚未出招";
}

function getCostText(ability) {
  if (ability.id === "reload") return "補 1";
  if (ability.id === "heaven") return "每局一次";
  if (ability.id === "elf") return "反制";
  if (ability.cost === 0) return "免費";
  return `耗 ${ability.cost}`;
}

function getRoundMarkerClass(round) {
  if (state.phase === "ended" && round === Math.min(state.round, HEAVEN_DEADLINE_ROUND)) {
    return "round-marker is-finish";
  }

  if (round < state.round) return "round-marker is-past";
  if (round === state.round) return "round-marker is-current";
  return "round-marker";
}

function getHeavenText(actor) {
  const status = getHeavenStatus(state, actor);
  if (status === "done") return "已使用";
  if (status === "forced") return "本回合必須用";
  return `未使用，剩 ${getRoundsLeft(state)} 回合`;
}

render();
