import test from 'node:test';
import assert from 'node:assert/strict';
import { parseClientMessage, sanitizeChatText, sanitizeNickname } from './multiplayerProtocol.ts';
import { MultiplayerRoomManager } from './multiplayerRoom.ts';
import { WORLD_PLAYABLE_RADIUS } from './worldData.ts';

test('parseClientMessage validates and rejects malformed messages safely', () => {
  assert.equal(parseClientMessage('not json'), null);
  assert.equal(parseClientMessage(JSON.stringify({ type: 'unknown' })), null);
  assert.equal(
    parseClientMessage(JSON.stringify({ type: 'move', x: 'bad', y: 0, z: 0 })),
    null,
  );

  const validJoin = parseClientMessage(
    JSON.stringify({ type: 'join', roomId: 'My Room!', characterId: 'boy', name: '<b>Ali</b>' }),
  );
  assert.deepEqual(validJoin, {
    type: 'join',
    roomId: 'myroom',
    characterId: 'boy',
    name: '<b>Ali</b>',
  });
  assert.equal(sanitizeNickname('<b>Ali</b>', 'fallback'), 'bAli/b');
  assert.equal(sanitizeChatText('  مرحباً <script>  '), 'مرحباً script');
});

test('MultiplayerRoomManager handles multi-user join, position clamping, chat, and cleanup', () => {
  const mgr = new MultiplayerRoomManager();

  const p1 = mgr.joinPlayer('s1', 'main', 'girl', 'ساكورا');
  const p2 = mgr.joinPlayer('s2', 'main', 'boy', 'رين');

  assert.equal(p1.roomId, 'main');
  assert.equal(p2.players.length, 2);

  // Out-of-bounds movement gets clamped to playable island radius
  const moved = mgr.updatePlayerMove('s1', {
    x: WORLD_PLAYABLE_RADIUS + 50,
    y: 1,
    z: 0,
    yaw: 0,
    speed: 9,
    vy: 0,
    grounded: true,
    walkDistance: 5,
  });
  assert.ok(moved);
  assert.ok(Math.hypot(moved.player.x, moved.player.z) <= WORLD_PLAYABLE_RADIUS + 0.001);

  const chat = mgr.addChatMessage('s1', 'أهلاً!', 1000);
  assert.ok(chat);
  assert.equal(chat.message.text, 'أهلاً!');
  assert.equal(mgr.addChatMessage('s1', 'بسرعة', 1100), null);

  // Cleanup when players leave
  mgr.removePlayer('s1');
  mgr.removePlayer('s2');
  assert.deepEqual(mgr.getStats(), { rooms: 0, players: 0 });
});
