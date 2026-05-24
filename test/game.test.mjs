import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  HEAVEN_DEADLINE_ROUND,
  chooseCpuAbility,
  createInitialGame,
  getDisabledReason,
  getHeavenStatus,
  isAbilityUsable,
  resolveRound,
} from "../src/game.js";

function gameWithAmmo(humanAmmo, cpuAmmo) {
  const state = createInitialGame();
  return {
    ...state,
    players: {
      human: { ...state.players.human, ammo: humanAmmo },
      cpu: { ...state.players.cpu, ammo: cpuAmmo },
    },
  };
}

function gameAtRound(round, humanUsedHeaven = false, cpuUsedHeaven = false) {
  const state = gameWithAmmo(2, 2);
  return {
    ...state,
    round,
    players: {
      human: { ...state.players.human, hasUsedHeaven: humanUsedHeaven },
      cpu: { ...state.players.cpu, hasUsedHeaven: cpuUsedHeaven },
    },
  };
}

describe("007 game rules", () => {
  it("一開始不能射子彈或使用反彈罩", () => {
    const state = createInitialGame();

    assert.equal(isAbilityUsable(state, "human", "reload"), true);
    assert.equal(isAbilityUsable(state, "human", "shoot"), false);
    assert.equal(isAbilityUsable(state, "human", "reflect"), false);
    assert.equal(isAbilityUsable(state, "human", "machinegun"), false);
  });

  it("雙方裝子彈時各自增加一顆子彈", () => {
    const state = resolveRound(createInitialGame(), "reload", "reload");

    assert.equal(state.phase, "playing");
    assert.equal(state.players.human.ammo, 1);
    assert.equal(state.players.cpu.ammo, 1);
    assert.equal(state.round, 2);
  });

  it("射子彈會命中正在裝子彈的對手", () => {
    const state = resolveRound(gameWithAmmo(1, 0), "shoot", "reload");

    assert.equal(state.phase, "ended");
    assert.equal(state.winner, "human");
    assert.equal(state.players.human.score, 1);
  });

  it("保護網會擋下普通射子彈", () => {
    const state = resolveRound(gameWithAmmo(1, 0), "shoot", "shield");

    assert.equal(state.phase, "playing");
    assert.equal(state.players.human.ammo, 0);
    assert.equal(state.players.cpu.ammo, 0);
  });

  it("雙方射子彈時互相抵銷並消耗子彈", () => {
    const state = resolveRound(gameWithAmmo(1, 1), "shoot", "shoot");

    assert.equal(state.phase, "playing");
    assert.equal(state.players.human.ammo, 0);
    assert.equal(state.players.cpu.ammo, 0);
  });

  it("反彈罩會反彈機關槍", () => {
    const state = resolveRound(gameWithAmmo(2, 3), "reflect", "machinegun");

    assert.equal(state.phase, "ended");
    assert.equal(state.winner, "human");
  });

  it("機關槍會穿透保護網", () => {
    const state = resolveRound(gameWithAmmo(3, 0), "machinegun", "shield");

    assert.equal(state.phase, "ended");
    assert.equal(state.winner, "human");
  });

  it("黑洞會吸收對手射出的子彈並轉成自己的子彈", () => {
    const state = resolveRound(gameWithAmmo(1, 1), "blackhole", "shoot");

    assert.equal(state.phase, "playing");
    assert.equal(state.players.human.ammo, 1);
    assert.equal(state.players.cpu.ammo, 0);
  });

  it("電腦使用黑洞吸收射擊時不會增加淨子彈數", () => {
    const state = resolveRound(gameWithAmmo(1, 1), "shoot", "blackhole");

    assert.equal(state.phase, "playing");
    assert.equal(state.players.human.ammo, 0);
    assert.equal(state.players.cpu.ammo, 1);
  });

  it("黑洞沒有等到射擊時仍會消耗一顆子彈", () => {
    const state = resolveRound(gameWithAmmo(1, 0), "blackhole", "shield");

    assert.equal(state.phase, "playing");
    assert.equal(state.players.human.ammo, 0);
  });

  it("上天堂本身不會獲勝但會記錄已使用", () => {
    const state = resolveRound(createInitialGame(), "heaven", "shield");

    assert.equal(state.phase, "playing");
    assert.equal(state.winner, null);
    assert.equal(state.players.human.hasUsedHeaven, true);
  });

  it("小精靈會反制對手的上天堂", () => {
    const state = resolveRound(createInitialGame(), "heaven", "elf");

    assert.equal(state.phase, "ended");
    assert.equal(state.winner, "cpu");
    assert.equal(state.players.human.hasUsedHeaven, true);
  });

  it("小精靈猜錯遇到射子彈會輸", () => {
    const state = resolveRound(gameWithAmmo(0, 1), "elf", "shoot");

    assert.equal(state.phase, "ended");
    assert.equal(state.winner, "cpu");
  });

  it("上天堂每局只能用一次", () => {
    const state = gameAtRound(2, true, false);

    assert.equal(isAbilityUsable(state, "human", "heaven"), false);
    assert.equal(getDisabledReason(state, "human", "heaven"), "本局已用過");
  });

  it("第十回合還沒上天堂時只能使用上天堂", () => {
    const state = gameAtRound(HEAVEN_DEADLINE_ROUND, false, true);

    assert.equal(getHeavenStatus(state, "human"), "forced");
    assert.equal(isAbilityUsable(state, "human", "heaven"), true);
    assert.equal(isAbilityUsable(state, "human", "shoot"), false);
    assert.equal(getDisabledReason(state, "human", "shoot"), "第 10 回合必須上天堂");
  });

  it("電腦知道玩家第十回合必須上天堂時會出小精靈", () => {
    const state = gameAtRound(HEAVEN_DEADLINE_ROUND, false, true);

    assert.equal(chooseCpuAbility(state), "elf");
  });

  it("電腦第十回合還沒上天堂時會自己上天堂", () => {
    const state = gameAtRound(HEAVEN_DEADLINE_ROUND, true, false);

    assert.equal(chooseCpuAbility(state), "heaven");
  });
});
