import {
  sanitizeRoomId,
  type ChatMessage,
  type RemotePlayerState,
  type ServerMessage,
} from './multiplayerProtocol';
import type { CharacterId } from './types';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export interface MultiplayerSnapshot {
  status: ConnectionStatus;
  roomId: string;
  localPlayerId: string | null;
  players: RemotePlayerState[];
  chat: ChatMessage[];
}

export type MultiplayerEventListener = (msg: ServerMessage) => void;
export type MultiplayerSnapshotListener = (snapshot: MultiplayerSnapshot) => void;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'connecting';
  private roomId: string;
  private characterId: CharacterId;
  private nickname: string;
  private localPlayerId: string | null = null;
  private players = new Map<string, RemotePlayerState>();
  private chat: ChatMessage[] = [];

  private eventListeners = new Set<MultiplayerEventListener>();
  private snapshotListeners = new Set<MultiplayerSnapshotListener>();

  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private disposed = false;

  private lastMoveSentAt = 0;
  private lastSentGrounded: boolean | null = null;

  constructor(roomId: string, characterId: CharacterId, nickname = '') {
    this.roomId = sanitizeRoomId(roomId);
    this.characterId = characterId;
    this.nickname = nickname;
    this.connect();
  }

  public getRoomId(): string {
    return this.roomId;
  }

  public getLocalPlayerId(): string | null {
    return this.localPlayerId;
  }

  public getSnapshot(): MultiplayerSnapshot {
    return {
      status: this.status,
      roomId: this.roomId,
      localPlayerId: this.localPlayerId,
      players: Array.from(this.players.values()),
      chat: [...this.chat],
    };
  }

  public subscribeSnapshot(listener: MultiplayerSnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  public subscribeEvents(listener: MultiplayerEventListener): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  private emitSnapshot() {
    const snap = this.getSnapshot();
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }

  private emitEvent(msg: ServerMessage) {
    for (const listener of this.eventListeners) {
      listener(msg);
    }
  }

  private connect() {
    if (this.disposed || typeof window === 'undefined') return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        if (this.disposed || this.ws !== ws) return;
        this.reconnectAttempt = 0;
        this.status = 'connected';
        this.sendRaw({
          type: 'join',
          roomId: this.roomId,
          characterId: this.characterId,
          name: this.nickname,
        });
        this.emitSnapshot();
      });

      ws.addEventListener('message', (event) => {
        if (this.disposed || this.ws !== ws) return;
        let parsed: ServerMessage;
        try {
          parsed = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        this.handleServerMessage(parsed);
      });

      ws.addEventListener('close', () => {
        if (this.disposed || this.ws !== ws) return;
        this.ws = null;
        this.status = 'reconnecting';
        this.emitSnapshot();
        this.scheduleReconnect();
      });

      ws.addEventListener('error', () => {
        if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      });
    } catch {
      this.status = 'reconnecting';
      this.emitSnapshot();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delay = Math.min(8000, 600 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private sendRaw(payload: unknown): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  private handleServerMessage(msg: ServerMessage) {
    let shouldEmitSnapshot = true;

    switch (msg.type) {
      case 'welcome': {
        this.localPlayerId = msg.playerId;
        this.roomId = msg.roomId;
        this.players.clear();
        for (const p of msg.players) {
          this.players.set(p.id, p);
        }
        this.chat = msg.chat.slice(-20);
        break;
      }
      case 'player:joined': {
        this.players.set(msg.player.id, msg.player);
        break;
      }
      case 'player:moved': {
        const existing = this.players.get(msg.playerId);
        if (existing) {
          existing.x = msg.x;
          existing.y = msg.y;
          existing.z = msg.z;
          existing.yaw = msg.yaw;
          existing.speed = msg.speed;
          existing.vy = msg.vy;
          existing.grounded = msg.grounded;
          existing.walkDistance = msg.walkDistance;
        }
        shouldEmitSnapshot = false;
        break;
      }
      case 'player:updated': {
        const existing = this.players.get(msg.playerId);
        if (existing) {
          existing.characterId = msg.characterId;
          existing.name = msg.name;
        }
        break;
      }
      case 'player:left': {
        this.players.delete(msg.playerId);
        break;
      }
      case 'chat:message': {
        this.chat = [...this.chat.slice(-24), msg.message];
        break;
      }
    }

    this.emitEvent(msg);
    if (shouldEmitSnapshot) {
      this.emitSnapshot();
    }
  }

  public joinWithIdentity(roomId: string, characterId: CharacterId, nickname: string) {
    const cleanRoom = sanitizeRoomId(roomId);
    const roomChanged = cleanRoom !== this.roomId;
    const nameChanged = nickname.trim() !== this.nickname.trim();
    const charChanged = characterId !== this.characterId;

    this.roomId = cleanRoom;
    this.characterId = characterId;
    this.nickname = nickname;

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    if (roomChanged || nameChanged || !this.localPlayerId) {
      this.sendRaw({
        type: 'join',
        roomId: this.roomId,
        characterId: this.characterId,
        name: this.nickname,
      });
    } else if (charChanged) {
      this.sendRaw({
        type: 'character',
        characterId: this.characterId,
      });
    }
  }

  public sendMove(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    vy: number;
    grounded: boolean;
    walkDistance: number;
  }) {
    const now = performance.now();
    const groundedChanged = this.lastSentGrounded !== state.grounded;
    if (!groundedChanged && now - this.lastMoveSentAt < 50) {
      return;
    }
    this.lastMoveSentAt = now;
    this.lastSentGrounded = state.grounded;

    this.sendRaw({
      type: 'move',
      x: Number(state.x.toFixed(3)),
      y: Number(state.y.toFixed(3)),
      z: Number(state.z.toFixed(3)),
      yaw: Number(state.yaw.toFixed(3)),
      speed: Number(state.speed.toFixed(2)),
      vy: Number(state.vy.toFixed(2)),
      grounded: state.grounded,
      walkDistance: Number(state.walkDistance.toFixed(2)),
    });
  }

  public sendChat(text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed) return false;
    return this.sendRaw({ type: 'chat', text: trimmed });
  }

  public dispose() {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.eventListeners.clear();
    this.snapshotListeners.clear();
  }
}
