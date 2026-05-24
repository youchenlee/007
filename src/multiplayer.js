import { createInitialGame, isAbilityUsable, resolveRound, startNextDuel } from "./game.js";

export const ROOM_PLAYER_KEYS = ["human", "cpu"];

export function createRoomState(code) {
  return {
    code,
    players: {
      human: null,
      cpu: null,
    },
    pendingMoves: {},
    game: createInitialGame(),
  };
}

export function joinRoom(room, clientId) {
  const existingKey = getPlayerKeyForClient(room, clientId);
  if (existingKey) return { room, playerKey: existingKey };

  const playerKey = ROOM_PLAYER_KEYS.find((key) => room.players[key] === null);
  if (!playerKey) throw new Error("房間已滿，這個房間只能兩個人對戰");

  return {
    room: {
      ...room,
      players: {
        ...room.players,
        [playerKey]: {
          clientId,
          joinedAt: Date.now(),
        },
      },
    },
    playerKey,
  };
}

export function submitRoomMove(room, playerKey, abilityId) {
  assertRoomPlayer(room, playerKey);

  if (!isAbilityUsable(room.game, playerKey, abilityId)) {
    throw new Error(`${getPlayerLabel(playerKey)} 目前不能使用這張牌`);
  }

  const pendingMoves = {
    ...room.pendingMoves,
    [playerKey]: abilityId,
  };

  if (!pendingMoves.human || !pendingMoves.cpu) {
    return {
      resolved: false,
      room: {
        ...room,
        pendingMoves,
      },
    };
  }

  return {
    resolved: true,
    room: {
      ...room,
      pendingMoves: {},
      game: resolveRound(room.game, pendingMoves.human, pendingMoves.cpu, {
        human: "玩家一",
        cpu: "玩家二",
      }),
    },
  };
}

export function startRoomNextDuel(room) {
  return {
    ...room,
    pendingMoves: {},
    game: startNextDuel(room.game),
  };
}

export function getPublicRoomState(room, viewerKey) {
  assertKnownPlayerKey(viewerKey);

  const opponentKey = getOpponentKey(viewerKey);
  return {
    code: room.code,
    playerKey: viewerKey,
    opponentKey,
    players: {
      human: getPublicPlayer(room, "human"),
      cpu: getPublicPlayer(room, "cpu"),
    },
    pending: {
      self: Boolean(room.pendingMoves[viewerKey]),
      opponent: Boolean(room.pendingMoves[opponentKey]),
    },
    game: room.game,
    roomPhase: getRoomPhase(room),
  };
}

export function getPlayerKeyForClient(room, clientId) {
  return ROOM_PLAYER_KEYS.find((key) => room.players[key]?.clientId === clientId) ?? null;
}

export function getOpponentKey(playerKey) {
  assertKnownPlayerKey(playerKey);
  return playerKey === "human" ? "cpu" : "human";
}

export function getPlayerLabel(playerKey) {
  return playerKey === "human" ? "玩家一" : "玩家二";
}

function getRoomPhase(room) {
  if (!room.players.human || !room.players.cpu) return "waiting";
  if (room.game.phase === "ended") return "ended";
  if (room.pendingMoves.human || room.pendingMoves.cpu) return "choosing";
  return "ready";
}

function getPublicPlayer(room, playerKey) {
  return {
    connected: Boolean(room.players[playerKey]),
    label: getPlayerLabel(playerKey),
  };
}

function assertRoomPlayer(room, playerKey) {
  assertKnownPlayerKey(playerKey);
  if (!room.players[playerKey]) {
    throw new Error(`${getPlayerLabel(playerKey)} 尚未加入房間`);
  }
}

function assertKnownPlayerKey(playerKey) {
  if (!ROOM_PLAYER_KEYS.includes(playerKey)) {
    throw new Error(`未知玩家：${playerKey}`);
  }
}
