import {
  sanitizeNickname,
  sanitizeRoomId,
  type ChatMessage,
  type RemotePlayerState,
} from './multiplayerProtocol.ts';
import type { CharacterId } from './types.ts';
import { WORLD_PLAYABLE_RADIUS } from './worldData.ts';

interface RoomData {
  id: string;
  players: Map<string, RemotePlayerState>;
  chat: ChatMessage[];
  nextSeq: number;
  lastChatAt: Map<string, number>;
}

export class MultiplayerRoomManager {
  private rooms = new Map<string, RoomData>();
  private playerRoom = new Map<string, string>();
  private idCounter = 0;

  private getOrCreateRoom(roomId: string): RoomData {
    const id = sanitizeRoomId(roomId);
    let room = this.rooms.get(id);
    if (!room) {
      room = {
        id,
        players: new Map(),
        chat: [],
        nextSeq: 1,
        lastChatAt: new Map(),
      };
      this.rooms.set(id, room);
    }
    return room;
  }

  public joinPlayer(
    existingId: string | null,
    roomId: string,
    characterId: CharacterId,
    rawName: string,
  ): {
    roomId: string;
    player: RemotePlayerState;
    players: RemotePlayerState[];
    chat: ChatMessage[];
  } {
    if (existingId) {
      this.removePlayer(existingId);
    }

    const room = this.getOrCreateRoom(roomId);
    const id = existingId || `p${++this.idCounter}`;
    const seq = room.nextSeq++;
    const defaultName = `${characterId === 'girl' ? 'ساكورا' : 'رين'} ${seq}`;
    const name = sanitizeNickname(rawName, defaultName);

    const spawnAngle = ((seq - 1) % 6) * (Math.PI / 3);
    const spawnDist = seq === 1 ? 0 : 2.2;
    const spawnX = Number((Math.sin(spawnAngle) * spawnDist).toFixed(2));
    const spawnZ = Number((8 + Math.cos(spawnAngle) * spawnDist * 0.5).toFixed(2));

    const player: RemotePlayerState = {
      id,
      name,
      characterId,
      x: spawnX,
      y: 0,
      z: spawnZ,
      yaw: Math.PI,
      speed: 0,
      vy: 0,
      grounded: true,
      walkDistance: 0,
    };

    room.players.set(id, player);
    this.playerRoom.set(id, room.id);

    return {
      roomId: room.id,
      player,
      players: Array.from(room.players.values()),
      chat: room.chat.slice(-20),
    };
  }

  public updatePlayerMove(
    playerId: string,
    move: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      vy: number;
      grounded: boolean;
      walkDistance: number;
    },
  ): { roomId: string; player: RemotePlayerState } | null {
    const roomId = this.playerRoom.get(playerId);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    if (!room) return null;
    const player = room.players.get(playerId);
    if (!player) return null;

    let x = move.x;
    let z = move.z;
    const radial = Math.hypot(x, z);
    if (radial > WORLD_PLAYABLE_RADIUS) {
      const s = WORLD_PLAYABLE_RADIUS / radial;
      x *= s;
      z *= s;
    }
    const y = Math.min(20, Math.max(-2, move.y));
    const speed = Math.min(18, Math.max(0, move.speed));
    const vy = Math.min(25, Math.max(-40, move.vy));

    player.x = x;
    player.y = y;
    player.z = z;
    player.yaw = move.yaw;
    player.speed = speed;
    player.vy = vy;
    player.grounded = move.grounded;
    player.walkDistance = Math.max(0, move.walkDistance);

    return { roomId, player };
  }

  public updatePlayerCharacter(
    playerId: string,
    characterId: CharacterId,
  ): { roomId: string; player: RemotePlayerState } | null {
    const roomId = this.playerRoom.get(playerId);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    const player = room?.players.get(playerId);
    if (!room || !player) return null;

    player.characterId = characterId;
    return { roomId, player };
  }

  public addChatMessage(
    playerId: string,
    text: string,
    nowMs: number = Date.now(),
  ): { roomId: string; message: ChatMessage } | null {
    const roomId = this.playerRoom.get(playerId);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    const player = room?.players.get(playerId);
    if (!room || !player) return null;

    const last = room.lastChatAt.get(playerId) ?? 0;
    if (nowMs - last < 300) return null;
    room.lastChatAt.set(playerId, nowMs);

    const message: ChatMessage = {
      id: `m${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      playerId,
      playerName: player.name,
      text,
      timestamp: nowMs,
    };
    room.chat.push(message);
    if (room.chat.length > 30) {
      room.chat.shift();
    }
    return { roomId, message };
  }

  public removePlayer(playerId: string): string | null {
    const roomId = this.playerRoom.get(playerId);
    if (!roomId) return null;
    this.playerRoom.delete(playerId);
    const room = this.rooms.get(roomId);
    if (!room) return null;
    room.players.delete(playerId);
    room.lastChatAt.delete(playerId);
    if (room.players.size === 0) {
      this.rooms.delete(roomId);
    }
    return roomId;
  }

  public getRoomIdsForPlayer(playerId: string): string | null {
    return this.playerRoom.get(playerId) ?? null;
  }

  public getStats(): { rooms: number; players: number } {
    return {
      rooms: this.rooms.size,
      players: this.playerRoom.size,
    };
  }
}
