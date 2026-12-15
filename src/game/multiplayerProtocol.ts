import type { CharacterId } from './types.ts';

export interface RemotePlayerState {
  id: string;
  name: string;
  characterId: CharacterId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  vy: number;
  grounded: boolean;
  walkDistance: number;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  timestamp: number;
}

export type ClientMessage =
  | {
      type: 'join';
      roomId: string;
      characterId: CharacterId;
      name: string;
    }
  | {
      type: 'move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      vy: number;
      grounded: boolean;
      walkDistance: number;
    }
  | {
      type: 'character';
      characterId: CharacterId;
    }
  | {
      type: 'chat';
      text: string;
    };

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: string;
      roomId: string;
      players: RemotePlayerState[];
      chat: ChatMessage[];
    }
  | {
      type: 'player:joined';
      player: RemotePlayerState;
    }
  | {
      type: 'player:moved';
      playerId: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      vy: number;
      grounded: boolean;
      walkDistance: number;
    }
  | {
      type: 'player:updated';
      playerId: string;
      characterId: CharacterId;
      name: string;
    }
  | {
      type: 'player:left';
      playerId: string;
    }
  | {
      type: 'chat:message';
      message: ChatMessage;
    };

export function sanitizeRoomId(raw: unknown): string {
  if (typeof raw !== 'string') return 'island-1';
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  return cleaned || 'island-1';
}

export function sanitizeNickname(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 16);
  return cleaned || fallback;
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 80);
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function parseClientMessage(rawText: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch {
    return null;
  }

  if (!data || typeof data !== 'object') return null;
  const msg = data as Record<string, unknown>;

  switch (msg.type) {
    case 'join': {
      const charId: CharacterId = msg.characterId === 'boy' ? 'boy' : 'girl';
      return {
        type: 'join',
        roomId: sanitizeRoomId(msg.roomId),
        characterId: charId,
        name: typeof msg.name === 'string' ? msg.name : '',
      };
    }
    case 'move': {
      if (
        !isFiniteNum(msg.x) ||
        !isFiniteNum(msg.y) ||
        !isFiniteNum(msg.z) ||
        !isFiniteNum(msg.yaw) ||
        !isFiniteNum(msg.speed) ||
        !isFiniteNum(msg.vy) ||
        !isFiniteNum(msg.walkDistance) ||
        typeof msg.grounded !== 'boolean'
      ) {
        return null;
      }
      return {
        type: 'move',
        x: msg.x,
        y: msg.y,
        z: msg.z,
        yaw: msg.yaw,
        speed: msg.speed,
        vy: msg.vy,
        grounded: msg.grounded,
        walkDistance: msg.walkDistance,
      };
    }
    case 'character': {
      if (msg.characterId !== 'girl' && msg.characterId !== 'boy') return null;
      return { type: 'character', characterId: msg.characterId };
    }
    case 'chat': {
      const text = sanitizeChatText(msg.text);
      if (!text) return null;
      return { type: 'chat', text };
    }
    default:
      return null;
  }
}
