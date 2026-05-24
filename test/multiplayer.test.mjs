import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createRoomState,
  getPublicRoomState,
  joinRoom,
  startRoomNextDuel,
  submitRoomMove,
} from "../src/multiplayer.js";

describe("multiplayer room contract", () => {
  it("assigns the first two clients to player slots and rejects a third client", () => {
    let room = createRoomState("ABC123");

    let joined = joinRoom(room, "client-a");
    room = joined.room;
    assert.equal(joined.playerKey, "human");

    joined = joinRoom(room, "client-b");
    room = joined.room;
    assert.equal(joined.playerKey, "cpu");

    assert.throws(() => joinRoom(room, "client-c"), /房間已滿/);
  });

  it("lets the same client reconnect to the same player slot", () => {
    let room = createRoomState("ABC123");
    room = joinRoom(room, "client-a").room;

    const joined = joinRoom(room, "client-a");

    assert.equal(joined.playerKey, "human");
    assert.equal(joined.room.players.human.clientId, "client-a");
  });

  it("waits for both players before resolving a round", () => {
    let room = createRoomState("ABC123");
    room = joinRoom(room, "client-a").room;
    room = joinRoom(room, "client-b").room;

    let submitted = submitRoomMove(room, "human", "reload");
    room = submitted.room;

    assert.equal(submitted.resolved, false);
    assert.equal(room.game.round, 1);
    assert.equal(getPublicRoomState(room, "human").pending.self, true);
    assert.equal(getPublicRoomState(room, "cpu").pending.opponent, true);

    submitted = submitRoomMove(room, "cpu", "reload");
    room = submitted.room;

    assert.equal(submitted.resolved, true);
    assert.equal(room.game.round, 2);
    assert.equal(room.game.players.human.ammo, 1);
    assert.equal(room.game.players.cpu.ammo, 1);
    assert.equal(getPublicRoomState(room, "human").pending.self, false);
  });

  it("rejects illegal moves before saving them as pending moves", () => {
    let room = createRoomState("ABC123");
    room = joinRoom(room, "client-a").room;
    room = joinRoom(room, "client-b").room;

    assert.throws(() => submitRoomMove(room, "human", "shoot"), /目前不能使用/);
    assert.deepEqual(room.pendingMoves, {});
  });

  it("starts the next duel while keeping room players and score", () => {
    let room = createRoomState("ABC123");
    room = joinRoom(room, "client-a").room;
    room = joinRoom(room, "client-b").room;
    room = submitRoomMove(room, "human", "heaven").room;
    room = submitRoomMove(room, "cpu", "elf").room;

    assert.equal(room.game.phase, "ended");
    assert.equal(room.game.players.cpu.score, 1);

    room = startRoomNextDuel(room);

    assert.equal(room.game.phase, "playing");
    assert.equal(room.game.players.cpu.score, 1);
    assert.equal(room.players.human.clientId, "client-a");
    assert.equal(room.players.cpu.clientId, "client-b");
  });
});
