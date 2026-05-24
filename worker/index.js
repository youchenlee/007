import { DurableObject } from "cloudflare:workers";

import { createRoomState, getPublicRoomState, joinRoom, startRoomNextDuel, submitRoomMove } from "../src/multiplayer.js";

const ROOM_CODE_LENGTH = 6;
const ROOM_STORAGE_KEY = "room";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/api/rooms") {
      return createRoomResponse(request, env);
    }

    if (request.method === "GET" && url.pathname.startsWith("/ws/")) {
      return connectRoomWebSocket(request, env, url);
    }

    return env.ASSETS.fetch(request);
  },
};

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return jsonResponse({ error: "Expected WebSocket upgrade" }, 426);
    }

    const url = new URL(request.url);
    const code = normalizeRoomCode(url.pathname.split("/").at(-1));
    const clientId = url.searchParams.get("clientId");
    if (!clientId) return jsonResponse({ error: "Missing clientId" }, 400);

    const room = await this.getRoom(code);
    let joined;
    try {
      joined = joinRoom(room, clientId);
    } catch (error) {
      return jsonResponse({ error: error.message }, 409);
    }

    await this.saveRoom(joined.room);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      clientId,
      playerKey: joined.playerKey,
    });

    this.sendState(server, joined.room, joined.playerKey);
    this.broadcastState(joined.room);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  async webSocketMessage(ws, message) {
    const attachment = ws.deserializeAttachment();
    if (!attachment?.playerKey) {
      ws.close(1008, "Unknown player");
      return;
    }

    const parsed = parseMessage(message);
    if (!parsed.ok) {
      this.sendError(ws, parsed.error);
      return;
    }

    const room = await this.getRoom();
    try {
      const nextRoom = handleRoomMessage(room, attachment.playerKey, parsed.message);
      await this.saveRoom(nextRoom);
      this.broadcastState(nextRoom);
    } catch (error) {
      this.sendError(ws, error.message);
    }
  }

  async webSocketClose(ws, code, reason) {
    ws.close(code, reason);
  }

  async getRoom(code = null) {
    const stored = await this.ctx.storage.get(ROOM_STORAGE_KEY);
    if (stored) return stored;
    return createRoomState(code ?? "ROOM");
  }

  async saveRoom(room) {
    await this.ctx.storage.put(ROOM_STORAGE_KEY, room);
  }

  broadcastState(room) {
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment();
      if (!attachment?.playerKey) continue;
      this.sendState(ws, room, attachment.playerKey);
    }
  }

  sendState(ws, room, playerKey) {
    ws.send(
      JSON.stringify({
        type: "state",
        state: getPublicRoomState(room, playerKey),
      }),
    );
  }

  sendError(ws, message) {
    ws.send(
      JSON.stringify({
        type: "error",
        message,
      }),
    );
  }
}

function createRoomResponse(request, env) {
  const code = createRoomCode();
  const url = new URL(request.url);
  url.pathname = "/";
  url.search = "";
  url.hash = "";
  url.searchParams.set("room", code);

  return jsonResponse({
    code,
    joinUrl: url.toString(),
    websocketPath: `/ws/${code}`,
  });
}

function connectRoomWebSocket(request, env, url) {
  if (request.headers.get("Upgrade") !== "websocket") {
    return jsonResponse({ error: "Expected WebSocket upgrade" }, 426);
  }

  const code = normalizeRoomCode(url.pathname.split("/").at(-1));
  if (!code) return jsonResponse({ error: "Missing room code" }, 400);

  const id = env.GAME_ROOMS.idFromName(code);
  const room = env.GAME_ROOMS.get(id);
  return room.fetch(request);
}

function handleRoomMessage(room, playerKey, message) {
  if (message.type === "play") {
    return submitRoomMove(room, playerKey, message.abilityId).room;
  }

  if (message.type === "next-duel") {
    if (room.game.phase !== "ended") throw new Error("本局尚未結束");
    return startRoomNextDuel(room);
  }

  if (message.type === "reset") {
    return {
      ...createRoomState(room.code),
      players: room.players,
    };
  }

  throw new Error("未知的房間訊息");
}

function parseMessage(message) {
  if (typeof message !== "string") return { ok: false, error: "只接受文字訊息" };

  try {
    return { ok: true, message: JSON.parse(message) };
  } catch {
    return { ok: false, error: "訊息格式錯誤" };
  }
}

function createRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function normalizeRoomCode(code) {
  return code?.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") ?? "";
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
    },
  });
}
