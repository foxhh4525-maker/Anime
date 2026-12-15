import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { parseClientMessage, type ServerMessage } from './src/game/multiplayerProtocol.ts';
import { MultiplayerRoomManager } from './src/game/multiplayerRoom.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const roomManager = new MultiplayerRoomManager();

  // Map roomId -> Set<WebSocket> and socket -> playerId
  const roomSockets = new Map<string, Set<WebSocket>>();
  const socketToPlayer = new Map<WebSocket, { playerId: string; roomId: string }>();

  const sendJson = (ws: WebSocket, payload: ServerMessage) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastToRoom = (
    roomId: string,
    payload: ServerMessage,
    excludeSocket?: WebSocket,
  ) => {
    const set = roomSockets.get(roomId);
    if (!set) return;
    const text = JSON.stringify(payload);
    for (const client of set) {
      if (client !== excludeSocket && client.readyState === WebSocket.OPEN) {
        client.send(text);
      }
    }
  };

  const detachSocket = (ws: WebSocket) => {
    const meta = socketToPlayer.get(ws);
    if (!meta) return;
    socketToPlayer.delete(ws);

    const set = roomSockets.get(meta.roomId);
    if (set) {
      set.delete(ws);
      if (set.size === 0) roomSockets.delete(meta.roomId);
    }

    roomManager.removePlayer(meta.playerId);
    broadcastToRoom(meta.roomId, {
      type: 'player:left',
      playerId: meta.playerId,
    });
  };

  // Health endpoint for diagnostics
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ...roomManager.getStats() });
  });

  // WebSocket server mounted on /ws alongside Express on port 3000
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws',
    maxPayload: 4096,
  });

  let nextConnId = 1;

  wss.on('connection', (ws) => {
    const connPlayerId = `p-${Date.now().toString(36)}-${nextConnId++}`;
    let alive = true;

    ws.on('pong', () => {
      alive = true;
    });

    ws.on('message', (raw) => {
      const msg = parseClientMessage(raw.toString('utf8'));
      if (!msg) return;

      if (msg.type === 'join') {
        // If re-joining from another room, detach old room first
        if (socketToPlayer.has(ws)) {
          detachSocket(ws);
        }
        const joined = roomManager.joinPlayer(
          connPlayerId,
          msg.roomId,
          msg.characterId,
          msg.name,
        );
        socketToPlayer.set(ws, { playerId: joined.player.id, roomId: joined.roomId });
        let set = roomSockets.get(joined.roomId);
        if (!set) {
          set = new Set();
          roomSockets.set(joined.roomId, set);
        }
        set.add(ws);

        sendJson(ws, {
          type: 'welcome',
          playerId: joined.player.id,
          roomId: joined.roomId,
          players: joined.players,
          chat: joined.chat,
        });

        broadcastToRoom(
          joined.roomId,
          { type: 'player:joined', player: joined.player },
          ws,
        );
        return;
      }

      const meta = socketToPlayer.get(ws);
      if (!meta) return;

      if (msg.type === 'move') {
        const updated = roomManager.updatePlayerMove(meta.playerId, msg);
        if (!updated) return;
        broadcastToRoom(
          updated.roomId,
          {
            type: 'player:moved',
            playerId: updated.player.id,
            x: updated.player.x,
            y: updated.player.y,
            z: updated.player.z,
            yaw: updated.player.yaw,
            speed: updated.player.speed,
            vy: updated.player.vy,
            grounded: updated.player.grounded,
            walkDistance: updated.player.walkDistance,
          },
          ws,
        );
      } else if (msg.type === 'character') {
        const updated = roomManager.updatePlayerCharacter(meta.playerId, msg.characterId);
        if (!updated) return;
        broadcastToRoom(
          updated.roomId,
          {
            type: 'player:updated',
            playerId: updated.player.id,
            characterId: updated.player.characterId,
            name: updated.player.name,
          },
          ws,
        );
      } else if (msg.type === 'chat') {
        const result = roomManager.addChatMessage(meta.playerId, msg.text);
        if (!result) return;
        broadcastToRoom(result.roomId, {
          type: 'chat:message',
          message: result.message,
        });
      }
    });

    ws.on('close', () => {
      detachSocket(ws);
    });

    ws.on('error', () => {
      detachSocket(ws);
    });

    const heartbeat = setInterval(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        clearInterval(heartbeat);
        return;
      }
      if (!alive) {
        clearInterval(heartbeat);
        ws.terminate();
        detachSocket(ws);
        return;
      }
      alive = false;
      ws.ping();
    }, 25000);

    ws.on('close', () => clearInterval(heartbeat));
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not built');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Breeze Island Online Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
