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
import { getOpponentKey, getPlayerLabel } from "./multiplayer.js";

let state = createInitialGame();
let mode = "solo";
let lastOnlineResult = null;
const online = {
  clientId: getClientId(),
  socket: null,
  state: null,
  status: "目前是對電腦模式。",
  shareUrl: "",
};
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
const humanScoreName = document.querySelector("#human-score-name");
const cpuScoreName = document.querySelector("#cpu-score-name");
const humanAgentTitle = document.querySelector("#human-agent-title");
const cpuAgentTitle = document.querySelector("#cpu-agent-title");
const soloModeButton = document.querySelector("#solo-mode-button");
const createRoomButton = document.querySelector("#create-room-button");
const joinRoomForm = document.querySelector("#join-room-form");
const roomCodeInput = document.querySelector("#room-code-input");
const roomStatus = document.querySelector("#room-status");
const roomShare = document.querySelector("#room-share");
const roomLink = document.querySelector("#room-link");
const copyRoomLinkButton = document.querySelector("#copy-room-link-button");

abilityGrid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-ability]");
  if (!button) return;
  playRound(button.dataset.ability);
});

resetButton.addEventListener("click", () => {
  if (mode === "online") {
    sendRoomMessage({ type: "reset" });
    sound.play("reset");
    return;
  }

  state = createInitialGame();
  render();
  sound.play("reset");
});

soundToggle.addEventListener("click", () => {
  sound.setEnabled(!sound.isEnabled());
  renderSoundToggle();
  sound.play("toggle");
});

soloModeButton.addEventListener("click", () => {
  setSoloMode();
  sound.play("toggle");
});

createRoomButton.addEventListener("click", async () => {
  await createRoom();
});

joinRoomForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await joinRoom(roomCodeInput.value);
});

copyRoomLinkButton.addEventListener("click", async () => {
  if (!online.shareUrl) return;

  await copyText(online.shareUrl);
  online.status = "已複製房間連結。";
  renderRoomPanel();
});

function playRound(humanAbilityId) {
  const game = getGameState();
  const actor = getLocalActor();
  if (!isAbilityUsable(game, actor, humanAbilityId)) return;

  if (mode === "online") {
    if (!canPlayOnline()) return;
    sendRoomMessage({ type: "play", abilityId: humanAbilityId });
    sound.playAbility(humanAbilityId);
    online.status = "已出牌，等待對手。";
    render();
    return;
  }

  const cpuAbilityId = chooseCpuAbility(state);
  state = resolveRound(state, humanAbilityId, cpuAbilityId);
  render();
  sound.playAbility(humanAbilityId);
  sound.playRound(state, humanAbilityId, cpuAbilityId);
}

function render() {
  renderRoomPanel();
  renderScores();
  renderSoundToggle();
  renderMission();
  renderAgents();
  renderAbilities();
  renderLog();
  renderResult();
}

function renderScores() {
  const game = getGameState();
  humanScore.textContent = game.players.human.score;
  cpuScore.textContent = game.players.cpu.score;
  roundLabel.textContent = game.phase === "ended" ? "本局結束" : `第 ${game.round} 回合`;
  humanScoreName.textContent = getActorLabel("human");
  cpuScoreName.textContent = getActorLabel("cpu");
  humanAgentTitle.textContent = getActorPanelTitle("human");
  cpuAgentTitle.textContent = getActorPanelTitle("cpu");
}

function renderSoundToggle() {
  soundToggle.textContent = sound.isEnabled() ? "音效 開" : "音效 關";
  soundToggle.setAttribute("aria-pressed", String(sound.isEnabled()));
}

function renderMission() {
  const game = getGameState();
  roundTrack.innerHTML = "";

  for (let round = 1; round <= HEAVEN_DEADLINE_ROUND; round += 1) {
    const marker = document.createElement("span");
    marker.className = getRoundMarkerClass(round);
    marker.textContent = round;
    roundTrack.append(marker);
  }

  humanHeavenStatus.className = `status-pill ${getHeavenStatus(game, "human")}`;
  cpuHeavenStatus.className = `status-pill ${getHeavenStatus(game, "cpu")}`;
  humanHeavenStatus.textContent = `${getActorLabel("human")}：${getHeavenText("human")}`;
  cpuHeavenStatus.textContent = `${getActorLabel("cpu")}：${getHeavenText("cpu")}`;
}

function renderAgents() {
  const game = getGameState();
  renderAmmo(humanAmmo, game.players.human.ammo);
  renderAmmo(cpuAmmo, game.players.cpu.ammo);

  humanStatus.textContent = getStatusText("human");
  cpuStatus.textContent = getStatusText("cpu");
  humanPlayed.textContent = getLastActionText("human");
  cpuPlayed.textContent = getLastActionText("cpu");
  cpuPlayed.classList.toggle("is-hidden", shouldHidePlayedCard("cpu"));
  humanPlayed.classList.toggle("is-hidden", shouldHidePlayedCard("human"));
}

function renderAbilities() {
  const game = getGameState();
  const actor = getLocalActor();
  abilityGrid.innerHTML = "";

  for (const ability of ABILITIES) {
    const usable = canPlayOnline() && isAbilityUsable(game, actor, ability.id);
    const disabledReason = usable ? "" : getCardDisabledReason(actor, ability.id);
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

  if (game.phase === "ended") {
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
      if (mode === "online") {
        sendRoomMessage({ type: "next-duel" });
      } else {
        state = startNextDuel(state);
      }
      render();
      sound.play("start");
    });
    abilityGrid.append(nextButton);
  }
}

function renderLog() {
  const game = getGameState();
  battleLog.innerHTML = "";

  for (const entry of game.log) {
    const item = document.createElement("li");
    item.textContent = entry;
    battleLog.append(item);
  }
}

function renderResult() {
  const game = getGameState();
  if (mode === "online" && online.state?.pending.self) {
    resultText.textContent = "你已出牌，等對手出牌後會一起開牌。";
    return;
  }

  if (mode === "online" && online.state?.roomPhase === "waiting") {
    resultText.textContent = "房間已開好，等第二位玩家加入後就能開始。";
    return;
  }

  if (game.result) {
    resultText.textContent = game.result;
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
  const game = getGameState();

  if (mode === "online") {
    if (online.state?.roomPhase === "waiting") return actor === getLocalActor() ? "已加入，等待對手" : "等待加入";
    if (online.state?.pending[actor === getLocalActor() ? "self" : "opponent"]) return actor === getLocalActor() ? "已出牌" : "已出牌，等待開牌";
  }

  if (game.phase === "ended") {
    if (game.winner === actor) return "本局勝利";
    if (game.winner === "draw") return "本局平手";
    return "本局落敗";
  }

  const ammo = game.players[actor].ammo;
  const heaven = game.players[actor].hasUsedHeaven ? "已上天堂" : `剩 ${getRoundsLeft(game)} 回合`;
  return ammo === 0 ? `沒有子彈 · ${heaven}` : `${ammo} 顆子彈 · ${heaven}`;
}

function getLastActionText(actor) {
  const action = getGameState().players[actor].lastAction;
  if (action) return getAbility(action).name;
  if (mode === "online") return actor === getLocalActor() ? "尚未出招" : "?";
  return actor === "cpu" ? "?" : "尚未出招";
}

function getCostText(ability) {
  if (ability.id === "reload") return "補 1";
  if (ability.id === "heaven") return "每局一次";
  if (ability.id === "elf") return "反制";
  if (ability.cost === 0) return "免費";
  return `耗 ${ability.cost}`;
}

function getRoundMarkerClass(round) {
  const game = getGameState();
  if (game.phase === "ended" && round === Math.min(game.round, HEAVEN_DEADLINE_ROUND)) {
    return "round-marker is-finish";
  }

  if (round < game.round) return "round-marker is-past";
  if (round === game.round) return "round-marker is-current";
  return "round-marker";
}

function getHeavenText(actor) {
  const game = getGameState();
  const status = getHeavenStatus(game, actor);
  if (status === "done") return "已使用";
  if (status === "forced") return "本回合必須用";
  return `未使用，剩 ${getRoundsLeft(game)} 回合`;
}

function getGameState() {
  return mode === "online" && online.state ? online.state.game : state;
}

function getLocalActor() {
  return mode === "online" && online.state ? online.state.playerKey : "human";
}

function getActorLabel(actor) {
  if (mode !== "online") return actor === "human" ? "你" : "電腦";

  const label = getPlayerLabel(actor);
  return actor === getLocalActor() ? `${label}（你）` : label;
}

function getActorPanelTitle(actor) {
  if (mode !== "online") return actor === "human" ? "玩家" : "電腦";
  return getActorLabel(actor);
}

function shouldHidePlayedCard(actor) {
  const game = getGameState();
  if (mode === "online" && online.state?.pending.opponent && actor === getOpponentKey(getLocalActor())) return true;
  if (mode === "online" && online.state?.roomPhase === "waiting" && actor !== getLocalActor()) return true;
  return game.players[actor].lastAction === null && game.phase === "playing" && actor !== getLocalActor();
}

function getCardDisabledReason(actor, abilityId) {
  if (mode === "online") {
    if (!online.state) return "尚未連線";
    if (online.state.roomPhase === "waiting") return "等待對手";
    if (online.state.pending.self) return "已出牌";
  }

  return getDisabledReason(getGameState(), actor, abilityId);
}

function canPlayOnline() {
  if (mode !== "online") return true;
  return Boolean(online.state) && online.state.roomPhase !== "waiting" && !online.state.pending.self;
}

function renderRoomPanel() {
  soloModeButton.classList.toggle("is-active", mode === "solo");
  createRoomButton.classList.toggle("is-active", mode === "online");
  roomStatus.textContent = online.status;
  roomShare.classList.toggle("is-hidden", !online.shareUrl);
  roomLink.value = online.shareUrl;
}

function setSoloMode() {
  closeRoomSocket();
  mode = "solo";
  online.state = null;
  online.status = "目前是對電腦模式。";
  online.shareUrl = "";
  lastOnlineResult = null;
  render();
}

async function createRoom() {
  if (isStaticOnlyHost()) {
    showRoomConnectionError(new Error("多人對戰需要 Cloudflare Workers 部署"));
    return;
  }

  online.status = "正在開房間...";
  renderRoomPanel();

  try {
    const response = await fetch("./api/rooms", { method: "POST" });
    if (!response.ok) throw new Error("這個網址沒有啟用多人對戰服務");
    const room = await response.json();
    await connectRoom(room.code, room.joinUrl);
  } catch (error) {
    showRoomConnectionError(error);
  }
}

async function joinRoom(code) {
  const normalizedCode = normalizeRoomCode(code);
  if (!normalizedCode) {
    online.status = "請先輸入房間代碼。";
    renderRoomPanel();
    return;
  }

  const url = new URL(window.location.href);
  url.searchParams.set("room", normalizedCode);

  if (isStaticOnlyHost()) {
    online.shareUrl = url.toString();
    showRoomConnectionError(new Error("多人對戰需要 Cloudflare Workers 部署"));
    return;
  }

  await connectRoom(normalizedCode, url.toString());
}

async function connectRoom(code, shareUrl) {
  closeRoomSocket();
  mode = "online";
  online.state = null;
  online.shareUrl = shareUrl;
  online.status = `正在加入房間 ${code}...`;
  roomCodeInput.value = code;
  render();

  const socket = new WebSocket(getRoomSocketUrl(code));
  online.socket = socket;

  socket.addEventListener("open", () => {
    online.status = `已連上房間 ${code}，等待玩家。`;
    render();
  });

  socket.addEventListener("message", (event) => {
    handleRoomSocketMessage(event.data);
  });

  socket.addEventListener("close", () => {
    if (online.socket !== socket) return;
    online.status = "房間連線已中斷，可以重新加入。";
    online.socket = null;
    render();
  });

  socket.addEventListener("error", () => {
    if (online.socket !== socket) return;
    online.status = "連不上多人對戰服務。GitHub Pages 只能玩對電腦，多人版需要部署到 Cloudflare Workers。";
    render();
  });
}

function handleRoomSocketMessage(data) {
  let message;
  try {
    message = JSON.parse(data);
  } catch {
    online.status = "收到格式錯誤的房間訊息。";
    render();
    return;
  }

  if (message.type === "error") {
    online.status = message.message;
    render();
    return;
  }

  if (message.type !== "state") return;

  const previousResult = lastOnlineResult;
  online.state = message.state;
  mode = "online";
  online.status = getOnlineStatusText(message.state);

  const nextResult = message.state.game.result ?? null;
  if (nextResult && nextResult !== previousResult) {
    playOnlineRoundSound(message.state.game);
  }
  lastOnlineResult = nextResult;
  render();
}

function sendRoomMessage(message) {
  if (!online.socket || online.socket.readyState !== WebSocket.OPEN) {
    online.status = "尚未連上房間。";
    render();
    return;
  }

  online.socket.send(JSON.stringify(message));
}

function closeRoomSocket() {
  if (!online.socket) return;
  online.socket.close(1000, "Switch mode");
  online.socket = null;
}

function getRoomSocketUrl(code) {
  const url = new URL(window.location.origin);
  url.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = `/ws/${normalizeRoomCode(code)}`;
  url.searchParams.set("clientId", online.clientId);
  return url.toString();
}

function getOnlineStatusText(roomState) {
  if (roomState.roomPhase === "waiting") return `房間 ${roomState.code} 已開好，等待第二位玩家。`;
  if (roomState.game.phase === "ended") return "本局結束，可以開始下一局。";
  if (roomState.pending.self) return "你已出牌，等待對手。";
  if (roomState.pending.opponent) return "對手已出牌，輪到你出牌。";
  return `房間 ${roomState.code} 對戰中。`;
}

function playOnlineRoundSound(game) {
  if (game.winner === "draw") {
    sound.play("draw");
    return;
  }

  if (game.winner) {
    sound.play(game.winner === getLocalActor() ? "win" : "lose");
    return;
  }

  const actions = [game.players.human.lastAction, game.players.cpu.lastAction];
  if (actions.includes("blackhole")) sound.play("blackhole");
  else if (actions.includes("reflect") || actions.includes("shield")) sound.play("block");
  else if (actions.includes("heaven")) sound.play("heaven");
  else if (actions.includes("elf")) sound.play("elf");
}

function showRoomConnectionError(error) {
  mode = "solo";
  online.state = null;
  online.socket = null;
  online.shareUrl = "";
  online.status = `${error.message}。目前已切回對電腦模式。`;
  render();
}

function normalizeRoomCode(code) {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

function isStaticOnlyHost() {
  return window.location.protocol === "file:" || window.location.hostname.endsWith("github.io") || window.location.port === "4173";
}

function getClientId() {
  const storageKey = "007-card-duel-client-id";
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored) return stored;
    const next = window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    window.localStorage.setItem(storageKey, next);
    return next;
  } catch {
    return `${Date.now()}-${Math.random()}`;
  }
}

async function copyText(text) {
  if (window.navigator.clipboard) {
    await window.navigator.clipboard.writeText(text);
    return;
  }

  roomLink.select();
  document.execCommand("copy");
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

const initialRoomCode = new URLSearchParams(window.location.search).get("room");
if (initialRoomCode) {
  roomCodeInput.value = normalizeRoomCode(initialRoomCode);
  joinRoom(initialRoomCode);
} else {
  render();
}
