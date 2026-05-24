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
const sound = createSoundController();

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
const soundToggle = document.querySelector("#sound-toggle");

abilityGrid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-ability]");
  if (!button) return;
  playRound(button.dataset.ability);
});

resetButton.addEventListener("click", () => {
  state = createInitialGame();
  render();
  sound.play("reset");
});

soundToggle.addEventListener("click", () => {
  sound.setEnabled(!sound.isEnabled());
  renderSoundToggle();
  sound.play("toggle");
});

function playRound(humanAbilityId) {
  if (!isAbilityUsable(state, "human", humanAbilityId)) return;

  const cpuAbilityId = chooseCpuAbility(state);
  state = resolveRound(state, humanAbilityId, cpuAbilityId);
  render();
  sound.playAbility(humanAbilityId);
  sound.playRound(state, humanAbilityId, cpuAbilityId);
}

function render() {
  renderScores();
  renderSoundToggle();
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

function renderSoundToggle() {
  soundToggle.textContent = sound.isEnabled() ? "音效 開" : "音效 關";
  soundToggle.setAttribute("aria-pressed", String(sound.isEnabled()));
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
      sound.play("start");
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

function createSoundController() {
  const storageKey = "007-card-duel-sound";
  let enabled = getStoredSoundPreference(storageKey);
  let context = null;

  function getContext() {
    if (!context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }

    if (context.state === "suspended") {
      context.resume();
    }

    return context;
  }

  function tone(frequency, delay, duration, type = "sine", volume = 0.08) {
    const audio = getContext();
    if (!audio) return;

    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function sweep(from, to, delay, duration, type = "sine", volume = 0.08) {
    const audio = getContext();
    if (!audio) return;

    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function play(name) {
    if (!enabled) return;

    const patterns = {
      start: () => chord([523, 659, 784], 0.13, "triangle", 0.045),
      reset: () => sweep(420, 260, 0, 0.12, "triangle", 0.055),
      toggle: () => chord([659, 880], 0.08, "sine", 0.035),
      reload: () => sequence([294, 370, 494], "triangle", 0.05),
      shoot: () => {
        sweep(900, 190, 0, 0.12, "sawtooth", 0.07);
        tone(120, 0.03, 0.08, "square", 0.03);
      },
      shield: () => chord([392, 523], 0.16, "triangle", 0.045),
      reflect: () => {
        sweep(330, 760, 0, 0.12, "sine", 0.06);
        sweep(760, 330, 0.1, 0.12, "sine", 0.05);
      },
      machinegun: () => {
        for (let index = 0; index < 4; index += 1) tone(150 + index * 18, index * 0.045, 0.045, "square", 0.04);
      },
      blackhole: () => {
        sweep(520, 95, 0, 0.22, "sine", 0.065);
        tone(180, 0.04, 0.16, "triangle", 0.035);
      },
      heaven: () => sequence([523, 659, 784, 1046], "sine", 0.05),
      elf: () => sequence([880, 740, 988], "triangle", 0.045),
      win: () => sequence([523, 659, 784, 1046], "triangle", 0.065),
      lose: () => sequence([392, 330, 262], "triangle", 0.055),
      draw: () => chord([392, 523, 659], 0.18, "sine", 0.04),
      block: () => chord([220, 330], 0.11, "triangle", 0.045),
    };

    patterns[name]?.();
  }

  function sequence(frequencies, type, volume) {
    frequencies.forEach((frequency, index) => tone(frequency, index * 0.055, 0.08, type, volume));
  }

  function chord(frequencies, duration, type, volume) {
    frequencies.forEach((frequency) => tone(frequency, 0, duration, type, volume));
  }

  function playAbility(abilityId) {
    play(abilityId);
  }

  function playRound(nextState, humanAbilityId, cpuAbilityId) {
    window.setTimeout(() => {
      if (nextState.winner === "human") {
        play("win");
        return;
      }

      if (nextState.winner === "cpu") {
        play("lose");
        return;
      }

      if (nextState.winner === "draw") {
        play("draw");
        return;
      }

      if (humanAbilityId === "blackhole" || cpuAbilityId === "blackhole") {
        play("blackhole");
        return;
      }

      if (humanAbilityId === "reflect" || cpuAbilityId === "reflect" || humanAbilityId === "shield" || cpuAbilityId === "shield") {
        play("block");
        return;
      }

      if (humanAbilityId === "heaven" || cpuAbilityId === "heaven") {
        play("heaven");
        return;
      }

      if (humanAbilityId === "elf" || cpuAbilityId === "elf") {
        play("elf");
      }
    }, 130);
  }

  function setEnabled(nextEnabled) {
    enabled = nextEnabled;
    try {
      window.localStorage.setItem(storageKey, enabled ? "on" : "off");
    } catch {
      // localStorage can be unavailable in restrictive browser contexts.
    }
  }

  return {
    isEnabled: () => enabled,
    play,
    playAbility,
    playRound,
    setEnabled,
  };
}

function getStoredSoundPreference(storageKey) {
  try {
    return window.localStorage.getItem(storageKey) !== "off";
  } catch {
    return true;
  }
}

render();
