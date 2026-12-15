import type {
  CharacterId,
  PlatformBox,
  PlayerPhysicsState,
  SolidCylinder,
} from './types';
import {
  CHARACTER_PROFILES,
  WORLD_OBSTACLES,
  WORLD_PLATFORMS,
  WORLD_PLAYABLE_RADIUS,
  groundHeightAt,
} from './worldData';

export const GRAVITY = 28.0;
export const PLAYER_RADIUS = 0.42;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;

export interface StepInput {
  /** Local horizontal intent: -1 (left) to +1 (right) */
  moveX: number;
  /** Local forward/back intent: -1 (forward) to +1 (backward) */
  moveZ: number;
  /** Camera azimuth yaw in radians */
  cameraYaw: number;
  /** True while jump button or Space is held */
  jumpHeld: boolean;
  /** True on the frame jump was pressed (or buffered) */
  jumpJustPressed: boolean;
}

export interface StepEvents {
  jumped: boolean;
  landed: boolean;
  impactSpeed: number;
}

export function createInitialPlayerState(): PlayerPhysicsState {
  const spawnX = 0;
  const spawnZ = 8;
  const spawnY = groundHeightAt(spawnX, spawnZ);
  return {
    x: spawnX,
    y: spawnY,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI, // Facing north (-Z) toward the Sakura Shrine vista
    grounded: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    jumpHeldPrev: false,
    walkDistance: 0,
    squashY: 1,
    squashXZ: 1,
  };
}

export function parseStartParams(search: string): {
  autostart: boolean;
  character: CharacterId | null;
} {
  const params = new URLSearchParams(search);
  const autostart = params.get('autostart') === '1';
  const charParam = params.get('char');
  const character: CharacterId | null =
    charParam === 'girl' || charParam === 'boy' ? charParam : null;
  return { autostart, character };
}

/**
 * Computes shortest signed angle difference in [-PI, PI].
 */
export function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

/**
 * Finds highest walkable surface under (x, z) that the player can stand on
 * given their current foot Y and vertical velocity.
 */
export function getSupportSurfaceY(
  x: number,
  z: number,
  prevY: number,
  platforms: readonly PlatformBox[] = WORLD_PLATFORMS,
  terrainFn: (px: number, pz: number) => number = groundHeightAt,
): number {
  let supportY = terrainFn(x, z);
  const footMargin = 0.34;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (
      Math.abs(x - p.x) <= p.halfW + PLAYER_RADIUS * 0.65 &&
      Math.abs(z - p.z) <= p.halfD + PLAYER_RADIUS * 0.65
    ) {
      if (prevY >= p.topY - footMargin && p.topY > supportY) {
        supportY = p.topY;
      }
    }
  }
  return supportY;
}

/**
 * Advances player movement, jumping, platform landings, and obstacle collisions.
 */
export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: StepInput,
  characterId: CharacterId,
  rawDt: number,
  platforms: readonly PlatformBox[] = WORLD_PLATFORMS,
  obstacles: readonly SolidCylinder[] = WORLD_OBSTACLES,
  terrainFn: (px: number, pz: number) => number = groundHeightAt,
): StepEvents {
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
  const profile = CHARACTER_PROFILES[characterId];
  const events: StepEvents = { jumped: false, landed: false, impactSpeed: 0 };

  // 1. Camera-relative movement vector on XZ plane
  let ix = input.moveX;
  let iz = input.moveZ;
  const mag = Math.hypot(ix, iz);
  if (mag > 1) {
    ix /= mag;
    iz /= mag;
  }

  // Camera forward on XZ is (-sin(yaw), -cos(yaw)); right is (cos(yaw), -sin(yaw))
  const cosY = Math.cos(input.cameraYaw);
  const sinY = Math.sin(input.cameraYaw);
  const worldDirX = ix * cosY + iz * sinY;
  const worldDirZ = -ix * sinY + iz * cosY;

  const targetVx = worldDirX * profile.moveSpeed;
  const targetVz = worldDirZ * profile.moveSpeed;

  const accelRate = state.grounded ? 18 : 10;
  const blend = 1 - Math.exp(-accelRate * dt);
  state.vx += (targetVx - state.vx) * blend;
  state.vz += (targetVz - state.vz) * blend;

  // Smoothly turn character toward movement direction
  const speedSq = state.vx * state.vx + state.vz * state.vz;
  if (mag > 0.08 && speedSq > 0.05) {
    const targetYaw = Math.atan2(state.vx, state.vz);
    const diff = shortestAngleDiff(state.yaw, targetYaw);
    state.yaw += diff * (1 - Math.exp(-15 * dt));
  }

  // 2. Coyote time & Jump buffer
  if (state.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  if (input.jumpJustPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  // Trigger jump when buffered + within coyote window
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = profile.jumpVelocity;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.squashY = 1.2;
    state.squashXZ = 0.86;
    events.jumped = true;
  }

  // Variable jump cut if released early while rising
  if (!input.jumpHeld && state.jumpHeldPrev && state.vy > 3.0) {
    state.vy *= 0.52;
  }
  state.jumpHeldPrev = input.jumpHeld;

  // 3. Apply gravity & integrate position
  const prevY = state.y;
  state.vy -= GRAVITY * dt;
  state.x += state.vx * dt;
  state.z += state.vz * dt;
  state.y += state.vy * dt;

  // 4. Horizontal platform wall push-out (if player is below platform top)
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (state.y < p.topY - 0.35 && state.y + 1.5 > p.bottomY) {
      const dx = state.x - p.x;
      const dz = state.z - p.z;
      const overlapX = p.halfW + PLAYER_RADIUS - Math.abs(dx);
      const overlapZ = p.halfD + PLAYER_RADIUS - Math.abs(dz);
      if (overlapX > 0 && overlapZ > 0) {
        if (overlapX < overlapZ) {
          state.x += dx >= 0 ? overlapX : -overlapX;
          state.vx = 0;
        } else {
          state.z += dz >= 0 ? overlapZ : -overlapZ;
          state.vz = 0;
        }
      }
    }
  }

  // 5. Solid cylinder push-out (tree trunks, shrine pillars)
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (state.y < obs.topY) {
      const dx = state.x - obs.x;
      const dz = state.z - obs.z;
      const minDist = obs.radius + PLAYER_RADIUS;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        state.x = obs.x + nx * minDist;
        state.z = obs.z + nz * minDist;
      }
    }
  }

  // 6. Island coastline boundary clamp
  const radialDist = Math.hypot(state.x, state.z);
  if (radialDist > WORLD_PLAYABLE_RADIUS) {
    const scale = WORLD_PLAYABLE_RADIUS / radialDist;
    state.x *= scale;
    state.z *= scale;
  }

  // 7. Ground / platform vertical landing resolution
  const supportY = getSupportSurfaceY(state.x, state.z, prevY, platforms, terrainFn);
  const wasGrounded = state.grounded;

  if (state.y <= supportY) {
    const impact = Math.abs(state.vy);
    state.y = supportY;
    if (!wasGrounded && state.vy < -2.2) {
      events.landed = true;
      events.impactSpeed = impact;
      const squashAmt = Math.min(0.24, impact * 0.016);
      state.squashY = 1 - squashAmt;
      state.squashXZ = 1 + squashAmt * 0.75;
    }
    state.vy = 0;
    state.grounded = true;
  } else {
    // Allow staying grounded when walking smoothly down gentle slopes
    if (wasGrounded && state.vy <= 0 && state.y - supportY < 0.16) {
      state.y = supportY;
      state.vy = 0;
      state.grounded = true;
    } else {
      state.grounded = false;
    }
  }

  // 8. Accumulate gait distance & relax squash/stretch
  if (state.grounded) {
    state.walkDistance += Math.hypot(state.vx, state.vz) * dt;
  }
  const squashRelax = 1 - Math.exp(-14 * dt);
  state.squashY += (1 - state.squashY) * squashRelax;
  state.squashXZ += (1 - state.squashXZ) * squashRelax;

  return events;
}
