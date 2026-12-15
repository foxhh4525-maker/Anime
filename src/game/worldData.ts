import type { CharacterProfile, PlatformBox, SolidCylinder } from './types';

export const WORLD_PLAYABLE_RADIUS = 33.5;

export const CHARACTER_PROFILES: Record<'girl' | 'boy', CharacterProfile> = {
  girl: {
    id: 'girl',
    nameAr: 'ساكورا',
    titleAr: 'عدّاءة النسيم',
    traitAr: 'حركة رشيقة وخفيفة',
    accentHex: '#e11d48',
    accentSoftRgba: 'rgba(225, 29, 72, 0.14)',
    portraitSrc: '/src/assets/images/anime_girl_card_1797337729924.jpg',
    moveSpeed: 9.4,
    jumpVelocity: 11.4,
  },
  boy: {
    id: 'boy',
    nameAr: 'رين',
    titleAr: 'حارس السماء',
    traitAr: 'قفزة عالية وثابتة',
    accentHex: '#0284c7',
    accentSoftRgba: 'rgba(2, 132, 199, 0.14)',
    portraitSrc: '/src/assets/images/anime_boy_card_1797337731091.jpg',
    moveSpeed: 8.9,
    jumpVelocity: 12.1,
  },
};

/**
 * Smooth deterministic terrain height for the small anime island world.
 * Spawn at (0, 8) sits on a flat central meadow overlooking the Sakura Shrine.
 */
export function groundHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Central flat meadow & path zone
  const centralFlat = Math.max(0, 1 - Math.max(0, distFromCenter - 8) / 14);

  // North-East Shrine Hill (+X = -4..8, -Z = -22..-10)
  const hillDx = x - 2;
  const hillDz = z + 15;
  const hillDistSq = hillDx * hillDx + hillDz * hillDz;
  const shrineHill = 2.4 * Math.exp(-hillDistSq / 75);

  // South-West Breeze Knoll
  const knollDx = x + 16;
  const knollDz = z - 12;
  const knollDistSq = knollDx * knollDx + knollDz * knollDz;
  const knoll = 1.6 * Math.exp(-knollDistSq / 65);

  // West Pond depression around (-13, -3)
  const pondDx = x + 13;
  const pondDz = z + 3;
  const pondDistSq = (pondDx * pondDx) / 36 + (pondDz * pondDz) / 24;
  const pondDip = -1.15 * Math.exp(-pondDistSq * 1.4);

  // Gentle meadow undulation outside central path
  const gentleWave =
    (Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.45) * (1 - centralFlat * 0.85);

  // Coastal slope near edge of island
  const edgeSlope =
    distFromCenter > 29 ? -Math.min(2.2, (distFromCenter - 29) * 0.35) : 0;

  return Math.max(-0.9, shrineHill + knoll + pondDip + gentleWave + edgeSlope);
}

/**
 * Walkable and jumpable 3D platforms (shrine terrace, stepping stones, bridge deck, lookout tower pads).
 */
export const WORLD_PLATFORMS: PlatformBox[] = [
  // Shrine stone terrace at North-East hill
  {
    id: 'shrine-terrace',
    x: 2,
    z: -15,
    halfW: 4.5,
    halfD: 4.5,
    topY: 2.75,
    bottomY: 0.5,
    kind: 'shrine',
  },
  // Stepping stone stairs up to Shrine Terrace (from south side)
  {
    id: 'shrine-step-1',
    x: 2,
    z: -8.3,
    halfW: 1.8,
    halfD: 1.0,
    topY: 1.35,
    bottomY: 0,
    kind: 'stone',
  },
  {
    id: 'shrine-step-2',
    x: 2,
    z: -10.1,
    halfW: 1.8,
    halfD: 1.0,
    topY: 2.05,
    bottomY: 0,
    kind: 'stone',
  },
  // Arched wooden bridge across West Pond (-13, -3)
  {
    id: 'pond-bridge-west',
    x: -16.2,
    z: -3,
    halfW: 1.7,
    halfD: 1.4,
    topY: 0.65,
    bottomY: -0.6,
    kind: 'bridge',
  },
  {
    id: 'pond-bridge-center',
    x: -13,
    z: -3,
    halfW: 1.8,
    halfD: 1.4,
    topY: 1.05,
    bottomY: -0.6,
    kind: 'bridge',
  },
  {
    id: 'pond-bridge-east',
    x: -9.8,
    z: -3,
    halfW: 1.7,
    halfD: 1.4,
    topY: 0.65,
    bottomY: -0.6,
    kind: 'bridge',
  },
  // South-East Parkour Stepping Pillars (fun jumping challenge!)
  {
    id: 'parkour-1',
    x: 13.5,
    z: 7.5,
    halfW: 1.45,
    halfD: 1.45,
    topY: 1.15,
    bottomY: -0.5,
    kind: 'wood',
  },
  {
    id: 'parkour-2',
    x: 16.5,
    z: 4.0,
    halfW: 1.4,
    halfD: 1.4,
    topY: 2.15,
    bottomY: -0.5,
    kind: 'wood',
  },
  {
    id: 'parkour-3',
    x: 16.0,
    z: -0.5,
    halfW: 1.45,
    halfD: 1.45,
    topY: 3.15,
    bottomY: -0.5,
    kind: 'stone',
  },
  {
    id: 'parkour-top',
    x: 12.2,
    z: -2.2,
    halfW: 2.1,
    halfD: 2.1,
    topY: 4.05,
    bottomY: -0.5,
    kind: 'shrine',
  },
  // North-West Meadow Pergola Deck
  {
    id: 'pergola-deck',
    x: -15.5,
    z: -16.0,
    halfW: 2.6,
    halfD: 2.6,
    topY: 1.25,
    bottomY: -0.5,
    kind: 'wood',
  },
];

/**
 * Solid tree trunks / shrine pillars for smooth horizontal circle push-out.
 */
export const WORLD_OBSTACLES: SolidCylinder[] = [
  // Torii gate pillars on shrine terrace
  { id: 'torii-left', x: -0.4, z: -12.6, radius: 0.42, topY: 6.5 },
  { id: 'torii-right', x: 4.4, z: -12.6, radius: 0.42, topY: 6.5 },
  // Hero Sakura tree trunks
  { id: 'sakura-hero-1', x: -5.5, z: -14.5, radius: 0.65, topY: 5 },
  { id: 'sakura-hero-2', x: 9.2, z: -13.0, radius: 0.65, topY: 5 },
  { id: 'sakura-west', x: -19.5, z: 5.5, radius: 0.6, topY: 5 },
  { id: 'sakura-south', x: 7.5, z: 16.5, radius: 0.6, topY: 5 },
  { id: 'sakura-east', x: 21.5, z: 10.5, radius: 0.6, topY: 5 },
  { id: 'sakura-nw', x: -19.5, z: -15.5, radius: 0.6, topY: 5 },
];
