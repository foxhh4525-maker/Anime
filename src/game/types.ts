export type CharacterId = 'girl' | 'boy';

export type GameState = 'title' | 'playing' | 'paused';

export interface CharacterProfile {
  id: CharacterId;
  nameAr: string;
  titleAr: string;
  traitAr: string;
  accentHex: string;
  accentSoftRgba: string;
  portraitSrc: string;
  moveSpeed: number;
  jumpVelocity: number;
}

export interface PlatformBox {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  topY: number;
  bottomY: number;
  kind: 'stone' | 'wood' | 'shrine' | 'bridge';
}

export interface SolidCylinder {
  id: string;
  x: number;
  z: number;
  radius: number;
  topY: number;
}

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHeldPrev: boolean;
  walkDistance: number;
  squashY: number;
  squashXZ: number;
}

export interface GameHudSnapshot {
  playerX: number;
  playerY: number;
  playerZ: number;
  grounded: boolean;
}
