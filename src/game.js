export const MAX_AMMO = 5;
export const HEAVEN_DEADLINE_ROUND = 10;

export const ABILITIES = [
  {
    id: "reload",
    name: "裝子彈",
    shortName: "裝",
    image: "./assets/cards/reload.svg",
    cost: 0,
    type: "resource",
    description: "補 1 顆子彈。正在裝子彈時會被射子彈命中。",
  },
  {
    id: "shoot",
    name: "射子彈",
    shortName: "射",
    image: "./assets/cards/shoot.svg",
    cost: 1,
    type: "attack",
    description: "消耗 1 顆子彈。命中正在裝子彈的對手；會被保護網擋下。",
  },
  {
    id: "shield",
    name: "保護網",
    shortName: "防",
    image: "./assets/cards/shield.svg",
    cost: 0,
    type: "defense",
    description: "擋下普通射子彈。不能擋機關槍。",
  },
  {
    id: "reflect",
    name: "反彈罩",
    shortName: "反",
    image: "./assets/cards/reflect.svg",
    cost: 2,
    type: "counter",
    description: "消耗 2 顆子彈。反彈射子彈與機關槍，讓攻擊者中彈。",
  },
  {
    id: "machinegun",
    name: "機關槍",
    shortName: "機",
    image: "./assets/cards/machinegun.svg",
    cost: 3,
    type: "attack",
    description: "消耗 3 顆子彈。可穿透保護網，但仍會被反彈罩反彈。",
  },
  {
    id: "blackhole",
    name: "黑洞",
    shortName: "洞",
    image: "./assets/cards/blackhole.svg",
    cost: 1,
    type: "absorb",
    description: "消耗 1 顆子彈。吸收對手射來的子彈，轉成自己的子彈。",
  },
  {
    id: "heaven",
    name: "上天堂",
    shortName: "天",
    image: "./assets/cards/heaven.svg",
    cost: 0,
    type: "heaven",
    description: "每局必須用一次。若同回合遇到小精靈，對方會立刻獲勝。",
  },
  {
    id: "elf",
    name: "小精靈",
    shortName: "靈",
    image: "./assets/cards/elf.svg",
    cost: 0,
    type: "heaven-counter",
    description: "專門反制上天堂。猜對就贏；猜錯遇到射擊會中彈。",
  },
];

const ABILITY_BY_ID = Object.fromEntries(ABILITIES.map((ability) => [ability.id, ability]));

export function createInitialGame() {
  return {
    round: 1,
    phase: "playing",
    winner: null,
    players: {
      human: createPlayer(),
      cpu: createPlayer(),
    },
    log: [],
  };
}

export function startNextDuel(state) {
  return {
    ...createInitialGame(),
    players: {
      human: { ...createPlayer(), score: state.players.human.score },
      cpu: { ...createPlayer(), score: state.players.cpu.score },
    },
  };
}

export function isAbilityUsable(state, actor, abilityId) {
  const ability = getAbility(abilityId);
  const player = state.players[actor];

  if (state.phase !== "playing") return false;
  if (mustUseHeavenNow(state, actor)) return ability.id === "heaven";
  if (ability.id === "heaven") return !player.hasUsedHeaven;
  if (ability.id === "reload") return player.ammo < MAX_AMMO;
  return player.ammo >= ability.cost;
}

export function getUsableAbilities(state, actor) {
  return ABILITIES.filter((ability) => isAbilityUsable(state, actor, ability.id));
}

export function chooseCpuAbility(state, random = Math.random) {
  if (mustUseHeavenNow(state, "cpu")) return "heaven";
  if (getHeavenStatus(state, "human") === "forced" && isAbilityUsable(state, "cpu", "elf")) return "elf";

  const legalAbilities = getUsableAbilities(state, "cpu");
  const weighted = legalAbilities.flatMap((ability) => Array.from({ length: getCpuWeight(state, ability.id) }, () => ability.id));
  return weighted[Math.floor(random() * weighted.length)];
}

const DEFAULT_RESULT_LABELS = {
  human: "你",
  cpu: "電腦",
};

export function resolveRound(state, humanAbilityId, cpuAbilityId, resultLabels = DEFAULT_RESULT_LABELS) {
  assertUsable(state, "human", humanAbilityId);
  assertUsable(state, "cpu", cpuAbilityId);

  const humanAbility = getAbility(humanAbilityId);
  const cpuAbility = getAbility(cpuAbilityId);
  const afterCost = spendCosts(state, humanAbility, cpuAbility);
  const hitCpu = doesTargetGetHit(humanAbility, cpuAbility) || doesAttackGetReflected(cpuAbility, humanAbility);
  const hitHuman = doesTargetGetHit(cpuAbility, humanAbility) || doesAttackGetReflected(humanAbility, cpuAbility);
  const winner = getHeavenWinner(humanAbility, cpuAbility) ?? getWinner(hitHuman, hitCpu);
  const afterAction = winner ? afterCost : applyActionGains(afterCost, humanAbility, cpuAbility);
  const nextPlayers = applyWinner(afterAction.players, winner);
  const result = buildResult(humanAbility, cpuAbility, hitHuman, hitCpu, winner, resultLabels);

  return {
    ...afterAction,
    round: winner ? afterAction.round : afterAction.round + 1,
    phase: winner ? "ended" : "playing",
    winner,
    players: {
      human: {
        ...nextPlayers.human,
        lastAction: humanAbility.id,
      },
      cpu: {
        ...nextPlayers.cpu,
        lastAction: cpuAbility.id,
      },
    },
    log: [result, ...afterAction.log].slice(0, 8),
    result,
  };
}

export function getAbility(abilityId) {
  const ability = ABILITY_BY_ID[abilityId];
  if (!ability) {
    throw new Error(`未知能力：${abilityId}`);
  }
  return ability;
}

function createPlayer() {
  return {
    ammo: 0,
    score: 0,
    hasUsedHeaven: false,
    lastAction: null,
  };
}

function assertUsable(state, actor, abilityId) {
  if (!isAbilityUsable(state, actor, abilityId)) {
    const ability = getAbility(abilityId);
    throw new Error(`${actor} 目前不能使用「${ability.name}」`);
  }
}

function getCpuWeight(state, abilityId) {
  const cpuAmmo = state.players.cpu.ammo;
  const humanAmmo = state.players.human.ammo;
  const roundsLeft = getRoundsLeft(state);
  const humanNeedsHeaven = !state.players.human.hasUsedHeaven;
  const cpuNeedsHeaven = !state.players.cpu.hasUsedHeaven;
  const humanIsForcedToHeaven = getHeavenStatus(state, "human") === "forced";

  if (mustUseHeavenNow(state, "cpu")) return abilityId === "heaven" ? 80 : 0;
  if (humanIsForcedToHeaven) return abilityId === "elf" ? 80 : 1;

  if (abilityId === "heaven") {
    if (!cpuNeedsHeaven) return 0;
    if (humanNeedsHeaven && roundsLeft > 2) return 1;
    return Math.max(3, 12 - roundsLeft);
  }

  if (abilityId === "elf") {
    if (!humanNeedsHeaven) return 1;
    return roundsLeft <= 3 ? 16 : 3;
  }

  if (abilityId === "shoot") {
    if (humanAmmo === 0) return 14;
    if (humanAmmo >= 3) return 2;
    return 7;
  }

  if (abilityId === "machinegun") {
    if (cpuAmmo < 3) return 0;
    return humanAmmo > 0 ? 12 : 5;
  }

  if (abilityId === "blackhole") {
    if (cpuAmmo < 1) return 0;
    return humanAmmo > 0 ? 14 : 2;
  }

  if (abilityId === "reflect") {
    if (cpuAmmo < 2) return 0;
    return humanAmmo >= 3 ? 12 : 4;
  }

  if (abilityId === "shield") return humanAmmo > 0 ? 7 : 2;
  if (abilityId === "reload") return cpuAmmo === 0 ? 16 : Math.max(2, 7 - cpuAmmo);
  return 1;
}

function spendCosts(state, humanAbility, cpuAbility) {
  return {
    ...state,
    players: {
      human: {
        ...state.players.human,
        ammo: state.players.human.ammo - humanAbility.cost,
        hasUsedHeaven: state.players.human.hasUsedHeaven || humanAbility.id === "heaven",
      },
      cpu: {
        ...state.players.cpu,
        ammo: state.players.cpu.ammo - cpuAbility.cost,
        hasUsedHeaven: state.players.cpu.hasUsedHeaven || cpuAbility.id === "heaven",
      },
    },
  };
}

function applyActionGains(state, humanAbility, cpuAbility) {
  return {
    ...state,
    players: {
      human: {
        ...state.players.human,
        ammo: addActionAmmo(state.players.human.ammo, humanAbility, cpuAbility),
      },
      cpu: {
        ...state.players.cpu,
        ammo: addActionAmmo(state.players.cpu.ammo, cpuAbility, humanAbility),
      },
    },
  };
}

function addActionAmmo(ammo, ownAbility, opponentAbility) {
  if (ownAbility.id === "reload") return Math.min(MAX_AMMO, ammo + 1);
  if (ownAbility.id === "blackhole" && opponentAbility.type === "attack") return Math.min(MAX_AMMO, ammo + 1);
  return ammo;
}

function doesTargetGetHit(attackerAbility, defenderAbility) {
  if (attackerAbility.type !== "attack") return false;
  if (defenderAbility.id === "reflect") return false;
  if (defenderAbility.id === "blackhole") return false;
  if (defenderAbility.type === "attack") return false;
  if (defenderAbility.id === "shield") return attackerAbility.id === "machinegun";
  if (defenderAbility.id === "elf") return true;
  return defenderAbility.id === "reload";
}

function doesAttackGetReflected(attackerAbility, defenderAbility) {
  return attackerAbility.type === "attack" && defenderAbility.id === "reflect";
}

function getWinner(hitHuman, hitCpu) {
  if (hitHuman && hitCpu) return "draw";
  if (hitCpu) return "human";
  if (hitHuman) return "cpu";
  return null;
}

function getHeavenWinner(humanAbility, cpuAbility) {
  if (humanAbility.id !== "heaven" && cpuAbility.id !== "heaven") return null;
  if (humanAbility.id === "heaven" && cpuAbility.id === "elf") return "cpu";
  if (cpuAbility.id === "heaven" && humanAbility.id === "elf") return "human";
  return null;
}

function applyWinner(players, winner) {
  if (winner === "human") {
    return {
      ...players,
      human: { ...players.human, score: players.human.score + 1 },
    };
  }

  if (winner === "cpu") {
    return {
      ...players,
      cpu: { ...players.cpu, score: players.cpu.score + 1 },
    };
  }

  return players;
}

function buildResult(humanAbility, cpuAbility, hitHuman, hitCpu, winner, labels) {
  const base = `${labels.human}使用「${humanAbility.name}」，${labels.cpu}使用「${cpuAbility.name}」。`;

  if (humanAbility.id === "heaven" || cpuAbility.id === "heaven") return buildHeavenResult(base, humanAbility, cpuAbility, winner, labels);
  if (winner === "human") return `${base} ${labels.human}命中${labels.cpu}，拿下這局。`;
  if (winner === "cpu") return `${base} ${labels.cpu}命中${labels.human}，拿下這局。`;
  if (winner === "draw") return `${base} 雙方同時中彈，這局平手。`;
  if (humanAbility.id === "blackhole" || cpuAbility.id === "blackhole") return buildBlackholeResult(base, humanAbility, cpuAbility, labels);
  if (humanAbility.id === "elf" || cpuAbility.id === "elf") return `${base} 小精靈沒有等到上天堂，場面繼續僵持。`;
  if (humanAbility.id === "reflect" && cpuAbility.type !== "attack") return `${base} 反彈罩沒有等到攻擊。`;
  if (cpuAbility.id === "reflect" && humanAbility.type !== "attack") return `${base} ${labels.cpu}的反彈罩沒有等到攻擊。`;
  if (humanAbility.type === "attack" || cpuAbility.type === "attack") return `${base} 攻擊被擋下或互相抵銷，繼續下一回合。`;
  if (!hitHuman && !hitCpu) return `${base} 沒有人中彈，繼續下一回合。`;
  return base;
}

function buildBlackholeResult(base, humanAbility, cpuAbility, labels) {
  if (humanAbility.id === "blackhole" && cpuAbility.type === "attack") return `${base} 黑洞吸收${labels.cpu}射來的子彈，轉成${labels.human}的子彈。`;
  if (cpuAbility.id === "blackhole" && humanAbility.type === "attack") return `${base} ${labels.cpu}的黑洞吸收${labels.human}射出的子彈。`;
  if (humanAbility.id === "blackhole") return `${base} 黑洞沒有等到子彈，白白消耗 1 顆子彈。`;
  return `${base} ${labels.cpu}的黑洞沒有等到子彈。`;
}

function buildHeavenResult(base, humanAbility, cpuAbility, winner, labels) {
  if (humanAbility.id === "elf" || cpuAbility.id === "elf") {
    return `${base} 小精靈抓到上天堂，${winner === "human" ? labels.human : labels.cpu}反制成功並拿下這局。`;
  }
  if (humanAbility.id === "heaven" && cpuAbility.id === "heaven") return `${base} 雙方都完成上天堂任務，繼續下一回合。`;
  return `${base} 上天堂任務完成，繼續下一回合。`;
}

export function getHeavenStatus(state, actor) {
  return state.players[actor].hasUsedHeaven ? "done" : mustUseHeavenNow(state, actor) ? "forced" : "pending";
}

export function getRoundsLeft(state) {
  return Math.max(0, HEAVEN_DEADLINE_ROUND - state.round + 1);
}

export function getDisabledReason(state, actor, abilityId) {
  const ability = getAbility(abilityId);
  const player = state.players[actor];

  if (state.phase !== "playing") return "本局結束";
  if (mustUseHeavenNow(state, actor) && ability.id !== "heaven") return "第 10 回合必須上天堂";
  if (ability.id === "heaven" && player.hasUsedHeaven) return "本局已用過";
  if (ability.id === "reload" && player.ammo >= MAX_AMMO) return "子彈已滿";
  if (player.ammo < ability.cost) return `需要 ${ability.cost} 顆子彈`;
  return "";
}

function mustUseHeavenNow(state, actor) {
  return state.round >= HEAVEN_DEADLINE_ROUND && !state.players[actor].hasUsedHeaven;
}
