import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialPlayerState,
  parseStartParams,
  stepPlayerPhysics,
} from './physics';
import { WORLD_PLAYABLE_RADIUS } from './worldData';

test('parseStartParams detects autostart and valid character param', () => {
  assert.deepEqual(parseStartParams('?autostart=1&char=boy'), {
    autostart: true,
    character: 'boy',
  });
  assert.deepEqual(parseStartParams('?char=invalid'), {
    autostart: false,
    character: null,
  });
});

test('player moves forward along camera direction and updates walkDistance', () => {
  const state = createInitialPlayerState();
  const startZ = state.z;

  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(
      state,
      {
        moveX: 0,
        moveZ: -1, // Forward (-Z when cameraYaw === 0)
        cameraYaw: 0,
        jumpHeld: false,
        jumpJustPressed: false,
      },
      'girl',
      0.016,
    );
  }

  assert.ok(state.z < startZ - 1.0, 'expected player to move forward (-Z)');
  assert.ok(state.walkDistance > 1.0, 'expected walkDistance to accumulate');
  assert.equal(state.grounded, true);
});

test('jump rises above ground, applies gravity, and lands cleanly', () => {
  const state = createInitialPlayerState();
  const groundY = state.y;

  const firstEvent = stepPlayerPhysics(
    state,
    {
      moveX: 0,
      moveZ: 0,
      cameraYaw: 0,
      jumpHeld: true,
      jumpJustPressed: true,
    },
    'boy',
    0.016,
  );

  assert.equal(firstEvent.jumped, true);
  assert.equal(state.grounded, false);
  assert.ok(state.y > groundY);

  let peakY = state.y;
  let landed = false;
  for (let i = 0; i < 120; i++) {
    const ev = stepPlayerPhysics(
      state,
      {
        moveX: 0,
        moveZ: 0,
        cameraYaw: 0,
        jumpHeld: true,
        jumpJustPressed: false,
      },
      'boy',
      0.016,
    );
    if (state.y > peakY) peakY = state.y;
    if (ev.landed) {
      landed = true;
      break;
    }
  }

  assert.ok(peakY > groundY + 1.8, 'expected meaningful jump arc height');
  assert.equal(landed, true, 'expected player to land back on the ground');
  assert.equal(state.grounded, true);
});

test('player cannot leave island playable radius', () => {
  const state = createInitialPlayerState();
  state.x = WORLD_PLAYABLE_RADIUS + 10;
  state.z = 0;

  stepPlayerPhysics(
    state,
    {
      moveX: 1,
      moveZ: 0,
      cameraYaw: 0,
      jumpHeld: false,
      jumpJustPressed: false,
    },
    'girl',
    0.016,
  );

  assert.ok(Math.hypot(state.x, state.z) <= WORLD_PLAYABLE_RADIUS + 0.001);
});
