import * as THREE from 'three';
import type { CharacterId } from './types';

export interface AnimeCharacterRig {
  root: THREE.Group;
  bodyScaleGroup: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  dynamicAccentPivots: THREE.Group[];
  shadowDisc: THREE.Mesh;
  dispose: () => void;
}

export function createToonGradientTexture(): THREE.DataTexture {
  // Crisp anime cel-shading ramp: warm shadow -> bright midtone -> highlight
  const colors = new Uint8Array([172, 172, 232, 255]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a tapered, gently curved anime hair lock (root at origin, tip at -Y, curving along +Z/-Z).
 */
function createHairLockGeometry(
  length: number,
  width: number,
  thickness: number,
  curveZ: number,
): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(width, length, 6, 4);
  // Shift so root is at y=0 and tip points down to -length
  geo.rotateX(Math.PI);
  geo.translate(0, -length * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(-y / length, 0, 1); // 0 at root, 1 at tip
    const z = pos.getZ(i) * (thickness / width) + Math.sin(t * Math.PI * 0.85) * curveZ;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createAnimeFaceTexture(characterId: CharacterId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm porcelain anime skin base
  ctx.fillStyle = '#ffe7d9';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle forehead shadow beneath bangs
  const foreheadGrad = ctx.createLinearGradient(0, 90, 0, 245);
  foreheadGrad.addColorStop(0, 'rgba(229, 165, 146, 0.55)');
  foreheadGrad.addColorStop(1, 'rgba(255, 231, 217, 0)');
  ctx.fillStyle = foreheadGrad;
  ctx.fillRect(0, 0, 512, 250);

  const cx = 256;
  const eyeY = 276;
  const eyeOffset = 48;

  // Soft anime blush + diagonal blush strokes
  for (const side of [-1, 1]) {
    const bx = cx + side * (eyeOffset + 8);
    const by = eyeY + 34;
    const blushGrad = ctx.createRadialGradient(bx, by, 2, bx, by, 26);
    blushGrad.addColorStop(
      0,
      characterId === 'girl' ? 'rgba(244, 114, 134, 0.55)' : 'rgba(244, 138, 128, 0.34)',
    );
    blushGrad.addColorStop(1, 'rgba(244, 114, 134, 0)');
    ctx.fillStyle = blushGrad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle anime blush hash marks
    ctx.strokeStyle =
      characterId === 'girl' ? 'rgba(225, 83, 112, 0.45)' : 'rgba(217, 108, 98, 0.32)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(bx + k * 7 - 2, by + 5);
      ctx.lineTo(bx + k * 7 + 3, by - 4);
      ctx.stroke();
    }
  }

  // Expressive anime eyes
  const irisTop = characterId === 'girl' ? '#92400e' : '#115e59';
  const irisMid = characterId === 'girl' ? '#f59e0b' : '#06b6d4';
  const irisBot = characterId === 'girl' ? '#fef08a' : '#a5f3fc';

  for (const side of [-1, 1]) {
    const ex = cx + side * eyeOffset;
    const eyeW = 24;
    const eyeH = characterId === 'girl' ? 31 : 26;

    // Sclera with soft upper eyelid shadow
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY - eyeH * 0.48, eyeW * 0.94, eyeH * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Multi-tone iris
    const irisGrad = ctx.createLinearGradient(ex, eyeY - 19, ex, eyeY + 21);
    irisGrad.addColorStop(0, irisTop);
    irisGrad.addColorStop(0.55, irisMid);
    irisGrad.addColorStop(1, irisBot);
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ex - side * 1.5, eyeY + 2, 16, characterId === 'girl' ? 21.5 : 18.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris dark outer ring
    ctx.strokeStyle = characterId === 'girl' ? '#78350f' : '#134e4a';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Glowing lower iris crescent
    ctx.fillStyle = irisBot;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(ex - side * 1.5, eyeY + 12, 10.5, 5.2, 0, 0, Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Deep pupil
    ctx.fillStyle = '#1a152b';
    ctx.beginPath();
    ctx.ellipse(ex - side * 1.5, eyeY + 1.5, 7.6, 10.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Primary & secondary bright anime catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex - 6.2, eyeY - 9, 6.2, 5.4, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 6.5, eyeY + 9, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 6.5, eyeY - 10, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Winged anime upper lash
    ctx.strokeStyle = '#1f1633';
    ctx.lineWidth = characterId === 'girl' ? 7.5 : 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - side * (eyeW + 3), eyeY - 3);
    ctx.quadraticCurveTo(ex, eyeY - eyeH - 9, ex + side * (eyeW + 6), eyeY - 7);
    ctx.stroke();

    // Delicate corner lash flick for Sakura
    if (characterId === 'girl') {
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ex + side * (eyeW + 2), eyeY - 6);
      ctx.lineTo(ex + side * (eyeW + 9), eyeY - 14);
      ctx.stroke();
    }

    // Subtle lower eyelid rim
    ctx.strokeStyle = 'rgba(71, 45, 70, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(ex, eyeY + 3, eyeW * 0.72, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();

    // Expressive eyebrows
    ctx.strokeStyle = characterId === 'girl' ? '#b84a6e' : '#1e293b';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(ex - 18, eyeY - 34);
    ctx.quadraticCurveTo(ex, eyeY - 42, ex + 18, eyeY - 34);
    ctx.stroke();
  }

  // Tiny anime nose dot + shadow
  ctx.fillStyle = 'rgba(195, 118, 98, 0.7)';
  ctx.beginPath();
  ctx.arc(cx - 1.5, eyeY + 30, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Cheerful anime mouth
  if (characterId === 'girl') {
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(cx, eyeY + 48, 12.5, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    // Cute tongue highlight
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.ellipse(cx, eyeY + 56, 7.5, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(cx, eyeY + 48, 12.5, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#6b322b';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 15, eyeY + 52);
    ctx.quadraticCurveTo(cx + 1, eyeY + 60, cx + 17, eyeY + 48);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function createShadowDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.5)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNameTagSprite(
  name: string,
  characterId: CharacterId,
): { sprite: THREE.Sprite; dispose: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 320, 84);

  const label = (name || (characterId === 'girl' ? 'ساكورا' : 'رين')).slice(0, 16);
  ctx.font = '700 30px "Cairo", "Tajawal", sans-serif';
  const textWidth = Math.min(276, Math.max(88, ctx.measureText(label).width));
  const boxW = textWidth + 36;
  const boxH = 54;
  const boxX = (320 - boxW) / 2;
  const boxY = (84 - boxH) / 2;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 16);
  ctx.fill();

  ctx.strokeStyle = characterId === 'girl' ? '#fb7185' : '#38bdf8';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 160, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(mat);
  sprite.position.set(0, 2.18, 0);
  sprite.scale.set(1.65, 0.43, 1);

  return {
    sprite,
    dispose: () => {
      mat.dispose();
      tex.dispose();
    },
  };
}

export function createAnimeCharacter(
  characterId: CharacterId,
  toonGradient: THREE.DataTexture,
): AnimeCharacterRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const bodyScaleGroup = new THREE.Group();
  root.add(bodyScaleGroup);

  const hips = new THREE.Group();
  hips.position.y = 0.62;
  bodyScaleGroup.add(hips);

  const torso = new THREE.Group();
  hips.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.56;
  torso.add(headGroup);

  const dynamicAccentPivots: THREE.Group[] = [];

  const toon = (color: number, extra: Partial<THREE.MeshToonMaterialParameters> = {}) =>
    track(
      new THREE.MeshToonMaterial({
        color,
        gradientMap: toonGradient,
        ...extra,
      }),
    );

  // Clean dark-plum anime cel outline material (shared across entire character)
  const outlineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x261b3a,
      side: THREE.BackSide,
    }),
  );

  // Helper that creates a mesh plus an exact-geometry scaled BackSide anime ink outline
  const addOutlined = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    opts: {
      pos?: [number, number, number];
      rot?: [number, number, number];
      scale?: [number, number, number];
      outlineScale?: number;
      castShadow?: boolean;
    } = {},
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    if (opts.pos) m.position.set(...opts.pos);
    if (opts.rot) m.rotation.set(...opts.rot);
    if (opts.scale) m.scale.set(...opts.scale);
    if (opts.castShadow) m.castShadow = true;
    parent.add(m);

    const os = opts.outlineScale ?? 1.055;
    const o = new THREE.Mesh(geo, outlineMat);
    o.position.copy(m.position);
    o.rotation.copy(m.rotation);
    o.scale.set(m.scale.x * os, m.scale.y * os, m.scale.z * os);
    parent.add(o);
    return m;
  };

  const skinMat = toon(0xffe7d9);
  const faceTex = track(createAnimeFaceTexture(characterId));
  const faceMat = track(
    new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: faceTex,
      emissive: 0xffffff,
      emissiveMap: faceTex,
      emissiveIntensity: 0.34,
      gradientMap: toonGradient,
    }),
  );

  // --- Ground Contact Shadow ---
  const shadowGeo = track(new THREE.CircleGeometry(0.54, 20));
  const shadowTex = track(createShadowDiscTexture());
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    }),
  );
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // --- Sculpted Anime Head (slightly fuller cheeks, UV aligned to +Z) + Cute Ears ---
  const headGeo = track(new THREE.SphereGeometry(0.285, 24, 18, -Math.PI / 2, Math.PI * 2));
  // Subtle anime jawline taper on lower hemisphere
  const hPos = headGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const y = hPos.getY(i);
    if (y < 0) {
      const t = Math.min(1, -y / 0.285);
      hPos.setX(i, hPos.getX(i) * (1 - t * 0.18));
      hPos.setZ(i, hPos.getZ(i) * (1 - t * 0.14));
    }
  }
  headGeo.computeVertexNormals();

  addOutlined(headGroup, headGeo, faceMat, {
    pos: [0, 0.22, 0],
    scale: [1.03, 0.98, 0.96],
    outlineScale: 1.045,
    castShadow: true,
  });

  // Small anime ears
  const earGeo = track(new THREE.SphereGeometry(0.052, 8, 8));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.28, 0.19, -0.01);
    ear.scale.set(0.55, 1.0, 0.72);
    headGroup.add(ear);
  }

  // Slender neck
  const neckGeo = track(new THREE.CylinderGeometry(0.068, 0.078, 0.1, 10));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.y = 0.0;
  headGroup.add(neckMesh);

  if (characterId === 'girl') {
    // ================= GIRL ("ساكورا") =================
    const hairMat = toon(0xff84a7);
    const hairShadowMat = toon(0xeb5d88);
    const hairShineMat = toon(0xffc9da);
    const whiteClothMat = toon(0xf8fafc);
    const navyMat = toon(0x1e3a6e);
    const scarfMat = toon(0xfb7185);
    const goldMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.26, metalness: 0.65 }),
    );
    const bootMat = toon(0x7c4a34);

    // Sculpted Hair Crown Cap (tilted back behind bangs so no horizontal seam crosses forehead)
    const hairCapGeo = track(
      new THREE.SphereGeometry(0.305, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    );
    addOutlined(headGroup, hairCapGeo, hairMat, {
      pos: [0, 0.24, -0.04],
      rot: [-0.56, 0, 0],
      outlineScale: 1.045,
      castShadow: true,
    });

    // Anime glossy hair highlight halo crescent across crown
    const shineGeo = track(new THREE.TorusGeometry(0.215, 0.014, 6, 20, Math.PI * 0.65));
    const shine = new THREE.Mesh(shineGeo, hairShineMat);
    shine.position.set(0, 0.405, -0.02);
    shine.rotation.x = Math.PI * 0.46;
    shine.rotation.z = Math.PI * 0.175;
    headGroup.add(shine);

    // Layered Front Anime Bangs (parted around eyes so anime face stays expressive!)
    const bangCenterGeo = track(createHairLockGeometry(0.165, 0.062, 0.036, 0.05));
    const bangSideGeo = track(createHairLockGeometry(0.30, 0.058, 0.042, 0.045));

    const frontSpecs: Array<[number, number, number, number, number, number]> = [
      [0, 0.46, 0.21, -0.36, 0, 0.04],
      [-0.085, 0.45, 0.195, -0.32, 0.12, 0.22],
      [0.085, 0.45, 0.195, -0.32, -0.12, -0.22],
      [-0.18, 0.415, 0.165, -0.18, 0.25, 0.32],
      [0.18, 0.415, 0.165, -0.18, -0.25, -0.32],
    ];
    frontSpecs.forEach(([x, y, z, rx, ry, rz], idx) => {
      addOutlined(headGroup, bangCenterGeo, idx % 2 === 0 ? hairMat : hairShadowMat, {
        pos: [x, y, z],
        rot: [rx, ry, rz],
        outlineScale: 1.07,
      });
    });

    // Cheek-framing side locks
    for (const side of [-1, 1]) {
      addOutlined(headGroup, bangSideGeo, hairMat, {
        pos: [side * 0.24, 0.34, 0.12],
        rot: [0.05, 0, side * 0.1],
        outlineScale: 1.06,
      });
    }

    // Layered Back Hair Locks (fans across back of head so rear camera sees sculpted anime hair!)
    const backLockGeo = track(createHairLockGeometry(0.36, 0.095, 0.05, -0.055));
    for (let i = -2; i <= 2; i++) {
      addOutlined(headGroup, backLockGeo, i % 2 === 0 ? hairMat : hairShadowMat, {
        pos: [i * 0.095, 0.30, -0.23 + Math.abs(i) * 0.025],
        rot: [0.16, 0, -i * 0.16],
        outlineScale: 1.055,
        castShadow: true,
      });
    }

    // Expressive curved Ahoge on top
    const ahogeGeo = track(createHairLockGeometry(0.16, 0.028, 0.02, 0.04));
    addOutlined(headGroup, ahogeGeo, hairMat, {
      pos: [0.02, 0.53, 0.02],
      rot: [Math.PI - 0.35, 0, -0.45],
      outlineScale: 1.08,
    });

    // Multi-strand Articulated Twin-Tails + Navy Ribbon Bows
    const mainTailGeo = track(createHairLockGeometry(0.52, 0.105, 0.075, -0.06));
    const subTailGeo = track(createHairLockGeometry(0.42, 0.072, 0.055, -0.04));
    const ribbonWingGeo = track(new THREE.BoxGeometry(0.12, 0.06, 0.032));
    const ribbonKnotGeo = track(new THREE.SphereGeometry(0.035, 8, 8));

    for (const side of [-1, 1]) {
      const tailPivot = new THREE.Group();
      tailPivot.position.set(side * 0.28, 0.29, -0.08);
      headGroup.add(tailPivot);

      addOutlined(tailPivot, mainTailGeo, hairMat, {
        pos: [side * 0.04, 0, 0],
        rot: [0.22, 0, side * 0.24],
        outlineScale: 1.06,
        castShadow: true,
      });
      addOutlined(tailPivot, subTailGeo, hairShadowMat, {
        pos: [side * 0.09, -0.03, -0.04],
        rot: [0.3, 0, side * 0.38],
        outlineScale: 1.06,
      });

      // Detailed navy ribbon bow
      const bowCenter = new THREE.Mesh(ribbonKnotGeo, navyMat);
      bowCenter.position.set(0, 0, 0.02);
      tailPivot.add(bowCenter);

      addOutlined(tailPivot, ribbonWingGeo, navyMat, {
        pos: [side * 0.04, 0.035, 0.02],
        rot: [0, 0, side * 0.36],
        outlineScale: 1.07,
      });
      addOutlined(tailPivot, ribbonWingGeo, navyMat, {
        pos: [side * 0.04, -0.035, 0.02],
        rot: [0, 0, -side * 0.36],
        outlineScale: 1.07,
      });

      dynamicAccentPivots.push(tailPivot);
    }

    // Torso: Sailor Adventure Tunic with Outlines & Gold Buttons
    const chestGeo = track(new THREE.CylinderGeometry(0.135, 0.165, 0.42, 14));
    addOutlined(torso, chestGeo, whiteClothMat, {
      pos: [0, 0.30, 0],
      scale: [1.1, 1, 0.8],
      outlineScale: 1.05,
      castShadow: true,
    });

    const collarGeo = track(new THREE.CylinderGeometry(0.16, 0.175, 0.11, 14));
    addOutlined(torso, collarGeo, navyMat, {
      pos: [0, 0.46, 0],
      scale: [1.12, 1, 0.86],
      outlineScale: 1.05,
    });

    // Gold buttons
    const btnGeo = track(new THREE.SphereGeometry(0.019, 8, 8));
    for (const bx of [-0.045, 0.045]) {
      for (const by of [0.22, 0.32]) {
        const btn = new THREE.Mesh(btnGeo, goldMat);
        btn.position.set(bx, by, 0.135);
        torso.add(btn);
      }
    }

    // Coral-pink Sailor Scarf (front knot + fluttering back tail)
    const scarfNeckGeo = track(new THREE.TorusGeometry(0.142, 0.042, 8, 16));
    addOutlined(torso, scarfNeckGeo, scarfMat, {
      pos: [0, 0.49, 0],
      rot: [Math.PI / 2, 0, 0],
      outlineScale: 1.06,
    });

    const scarfFrontGeo = track(createHairLockGeometry(0.22, 0.055, 0.025, 0.025));
    addOutlined(torso, scarfFrontGeo, scarfMat, {
      pos: [0.02, 0.47, 0.15],
      rot: [-0.15, 0, 0.12],
      outlineScale: 1.07,
    });

    const scarfTailPivot = new THREE.Group();
    scarfTailPivot.position.set(-0.07, 0.47, -0.14);
    torso.add(scarfTailPivot);
    const scarfTailGeo = track(createHairLockGeometry(0.36, 0.068, 0.025, -0.04));
    addOutlined(scarfTailPivot, scarfTailGeo, scarfMat, {
      pos: [0, 0, -0.02],
      rot: [0.35, 0, -0.1],
      outlineScale: 1.06,
    });
    dynamicAccentPivots.push(scarfTailPivot);

    // Cute explorer backpack with flap & gold clasp
    const packGeo = track(new THREE.BoxGeometry(0.24, 0.27, 0.14));
    addOutlined(torso, packGeo, bootMat, {
      pos: [0, 0.28, -0.18],
      outlineScale: 1.06,
      castShadow: true,
    });
    const clasp = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.04, 0.03)), goldMat);
    clasp.position.set(0, 0.28, -0.255);
    torso.add(clasp);

    // Pleated Anime Skirt (12 sculpted radial pleat panels + white trim band!)
    const skirtCoreGeo = track(new THREE.CylinderGeometry(0.16, 0.30, 0.28, 16));
    addOutlined(hips, skirtCoreGeo, navyMat, {
      pos: [0, 0.06, 0],
      scale: [1.05, 1, 0.92],
      outlineScale: 1.05,
      castShadow: true,
    });

    const pleatGeo = track(new THREE.BoxGeometry(0.065, 0.27, 0.035));
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const pleat = new THREE.Mesh(pleatGeo, navyMat);
      pleat.position.set(Math.sin(ang) * 0.23, 0.055, Math.cos(ang) * 0.20);
      pleat.rotation.y = ang;
      pleat.rotation.x = -0.38;
      hips.add(pleat);
    }

    const skirtTrimGeo = track(new THREE.CylinderGeometry(0.29, 0.31, 0.036, 18));
    const skirtTrim = new THREE.Mesh(skirtTrimGeo, whiteClothMat);
    skirtTrim.position.y = -0.065;
    skirtTrim.scale.set(1.05, 1, 0.92);
    hips.add(skirtTrim);

    // Tapered Anime Arms & Hands
    const armGeo = track(new THREE.CylinderGeometry(0.042, 0.048, 0.34, 10));
    const cuffGeo = track(new THREE.CylinderGeometry(0.052, 0.056, 0.06, 10));
    const handGeo = track(new THREE.SphereGeometry(0.048, 10, 10));
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(0.20, 0.45, 0);
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(-0.20, 0.45, 0);
    torso.add(leftArmPivot, rightArmPivot);

    for (const pivot of [leftArmPivot, rightArmPivot]) {
      addOutlined(pivot, armGeo, whiteClothMat, {
        pos: [0, -0.16, 0],
        outlineScale: 1.07,
        castShadow: true,
      });
      const cuff = new THREE.Mesh(cuffGeo, navyMat);
      cuff.position.y = -0.31;
      pivot.add(cuff);
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.y = -0.37;
      pivot.add(hand);
    }

    // Slender Anime Legs, Knee Socks & Ankle Boots
    const thighGeo = track(new THREE.CylinderGeometry(0.056, 0.048, 0.26, 10));
    const sockGeo = track(new THREE.CylinderGeometry(0.05, 0.044, 0.23, 10));
    const bootGeo = track(new THREE.BoxGeometry(0.105, 0.13, 0.19));
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(0.09, 0, 0);
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(-0.09, 0, 0);
    hips.add(leftLegPivot, rightLegPivot);

    for (const pivot of [leftLegPivot, rightLegPivot]) {
      addOutlined(pivot, thighGeo, skinMat, {
        pos: [0, -0.13, 0],
        outlineScale: 1.06,
      });
      addOutlined(pivot, sockGeo, whiteClothMat, {
        pos: [0, -0.37, 0],
        outlineScale: 1.06,
        castShadow: true,
      });
      addOutlined(pivot, bootGeo, bootMat, {
        pos: [0, -0.555, 0.03],
        outlineScale: 1.06,
        castShadow: true,
      });
    }

    return {
      root,
      bodyScaleGroup,
      hips,
      torso,
      headGroup,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      dynamicAccentPivots,
      shadowDisc,
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  } else {
    // ================= BOY ("رين") =================
    const hairMat = toon(0x2d3c78);
    const hairHighlightMat = toon(0x475bb0);
    const hairShadowMat = toon(0x1d2752);
    const jacketMat = toon(0x0d9488);
    const creamMat = toon(0xfef3c7);
    const darkSlateMat = toon(0x1e293b);
    const goldMat = track(
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.7 }),
    );
    const gloveMat = toon(0x334155);
    const strapMat = toon(0x7c4a34);

    // Sculpted Hair Crown Cap (tilted back behind spiky bangs)
    const hairCapGeo = track(
      new THREE.SphereGeometry(0.302, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.64),
    );
    addOutlined(headGroup, hairCapGeo, hairMat, {
      pos: [0, 0.235, -0.04],
      rot: [-0.56, 0, 0],
      outlineScale: 1.045,
      castShadow: true,
    });

    // Tousled Multi-Layered Anime Hair Spikes (Front bangs, sideburns, crown, and rear spikes!)
    const frontBangGeo = track(createHairLockGeometry(0.16, 0.064, 0.038, 0.05));
    const sideSpikeGeo = track(createHairLockGeometry(0.27, 0.078, 0.048, 0.03));
    const backSpikeGeo = track(createHairLockGeometry(0.32, 0.09, 0.055, -0.05));

    // Front tousled bangs (parted cleanly above eyes)
    const frontSpecs: Array<[number, number, number, number, number, number]> = [
      [0.02, 0.46, 0.205, -0.36, 0, -0.18],
      [-0.095, 0.45, 0.19, -0.32, 0.14, 0.26],
      [0.125, 0.45, 0.185, -0.32, -0.16, -0.30],
      [-0.20, 0.41, 0.15, -0.16, 0.28, 0.38],
      [0.205, 0.41, 0.15, -0.16, -0.28, -0.38],
    ];
    frontSpecs.forEach(([x, y, z, rx, ry, rz], idx) => {
      addOutlined(headGroup, frontBangGeo, idx % 2 === 0 ? hairMat : hairHighlightMat, {
        pos: [x, y, z],
        rot: [rx, ry, rz],
        outlineScale: 1.07,
      });
    });

    // Side windswept tufts + sideburns
    for (const side of [-1, 1]) {
      addOutlined(headGroup, sideSpikeGeo, hairMat, {
        pos: [side * 0.25, 0.36, 0.05],
        rot: [0.05, 0, side * 0.52],
        outlineScale: 1.06,
      });
      addOutlined(headGroup, sideSpikeGeo, hairHighlightMat, {
        pos: [side * 0.26, 0.43, -0.04],
        rot: [-0.15, 0, side * 0.72],
        outlineScale: 1.06,
      });
    }

    // Crown & Rear dynamic spiky anime hair locks (clearly visible from 3rd-person camera!)
    const rearSpecs: Array<[number, number, number, number, number, number]> = [
      [0, 0.34, -0.25, 0.28, 0, 0.05],
      [-0.11, 0.33, -0.23, 0.24, 0, 0.35],
      [0.11, 0.33, -0.23, 0.24, 0, -0.35],
      [-0.20, 0.30, -0.18, 0.18, 0, 0.56],
      [0.20, 0.30, -0.18, 0.18, 0, -0.56],
      [0.04, 0.52, -0.06, 1.85, 0, -0.28],
      [-0.13, 0.49, -0.11, 1.7, 0, 0.42],
      [0.15, 0.48, -0.12, 1.65, 0, -0.45],
    ];
    rearSpecs.forEach(([x, y, z, rx, ry, rz], idx) => {
      addOutlined(
        headGroup,
        backSpikeGeo,
        idx % 3 === 0 ? hairMat : idx % 3 === 1 ? hairShadowMat : hairHighlightMat,
        {
          pos: [x, y, z],
          rot: [rx, ry, rz],
          outlineScale: 1.06,
          castShadow: true,
        },
      );
    });

    // Torso: Teal & Cream Anime Windbreaker Jacket + Dark Inner Tee + Hood
    const jacketGeo = track(new THREE.CylinderGeometry(0.155, 0.168, 0.46, 14));
    addOutlined(torso, jacketGeo, jacketMat, {
      pos: [0, 0.27, 0],
      scale: [1.14, 1, 0.82],
      outlineScale: 1.05,
      castShadow: true,
    });

    // Dark inner shirt front placket + cream collar trim
    const placketGeo = track(new THREE.BoxGeometry(0.095, 0.44, 0.04));
    const placket = new THREE.Mesh(placketGeo, darkSlateMat);
    placket.position.set(0, 0.27, 0.132);
    torso.add(placket);

    // Cream windbreaker chest accent stripe
    const stripeGeo = track(new THREE.BoxGeometry(0.36, 0.055, 0.27));
    const stripe = new THREE.Mesh(stripeGeo, creamMat);
    stripe.position.set(0, 0.14, 0);
    torso.add(stripe);

    // Gold compass/star emblem pin
    const starPinGeo = track(new THREE.OctahedronGeometry(0.038, 0));
    const starPin = new THREE.Mesh(starPinGeo, goldMat);
    starPin.position.set(0.098, 0.36, 0.142);
    starPin.scale.set(1, 1, 0.4);
    torso.add(starPin);

    // Folded jacket hood + drawstrings behind shoulders (dynamic bounce!)
    const hoodPivot = new THREE.Group();
    hoodPivot.position.set(0, 0.46, -0.10);
    torso.add(hoodPivot);
    const hoodGeo = track(new THREE.TorusGeometry(0.155, 0.06, 8, 14, Math.PI * 1.25));
    addOutlined(hoodPivot, hoodGeo, darkSlateMat, {
      rot: [Math.PI * 0.44, 0, -Math.PI * 0.12],
      outlineScale: 1.06,
    });
    const hoodBackGeo = track(new THREE.BoxGeometry(0.24, 0.16, 0.10));
    addOutlined(hoodPivot, hoodBackGeo, jacketMat, {
      pos: [0, -0.05, -0.08],
      rot: [0.35, 0, 0],
      outlineScale: 1.06,
    });
    dynamicAccentPivots.push(hoodPivot);

    // Crossbody explorer strap + side pouch
    const strapGeo = track(new THREE.TorusGeometry(0.195, 0.019, 6, 18));
    const strap = new THREE.Mesh(strapGeo, strapMat);
    strap.position.y = 0.26;
    strap.rotation.y = Math.PI / 2;
    strap.rotation.x = 0.62;
    strap.scale.set(0.86, 1.18, 1);
    torso.add(strap);

    const pouchGeo = track(new THREE.BoxGeometry(0.11, 0.12, 0.07));
    addOutlined(torso, pouchGeo, strapMat, {
      pos: [-0.16, 0.08, -0.06],
      outlineScale: 1.07,
    });

    // Arms (cream upper sleeves + teal cuffs + fingerless gloves)
    const upperArmGeo = track(new THREE.CylinderGeometry(0.05, 0.052, 0.22, 10));
    const lowerArmGeo = track(new THREE.CylinderGeometry(0.054, 0.044, 0.15, 10));
    const handGeo = track(new THREE.SphereGeometry(0.05, 10, 10));
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(0.215, 0.46, 0);
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(-0.215, 0.46, 0);
    torso.add(leftArmPivot, rightArmPivot);

    for (const pivot of [leftArmPivot, rightArmPivot]) {
      addOutlined(pivot, upperArmGeo, creamMat, {
        pos: [0, -0.11, 0],
        outlineScale: 1.06,
        castShadow: true,
      });
      addOutlined(pivot, lowerArmGeo, jacketMat, {
        pos: [0, -0.27, 0],
        outlineScale: 1.06,
      });
      const glove = new THREE.Mesh(handGeo, gloveMat);
      glove.position.y = -0.37;
      pivot.add(glove);
    }

    // Belt, Cargo Trousers & Sporty Anime Sneakers
    const beltGeo = track(new THREE.CylinderGeometry(0.175, 0.18, 0.09, 14));
    addOutlined(hips, beltGeo, darkSlateMat, {
      pos: [0, 0.03, 0],
      scale: [1.08, 1, 0.84],
      outlineScale: 1.05,
    });

    const legGeo = track(new THREE.CylinderGeometry(0.068, 0.052, 0.44, 10));
    const shoeBaseGeo = track(new THREE.BoxGeometry(0.115, 0.10, 0.21));
    const shoeSoleGeo = track(new THREE.BoxGeometry(0.124, 0.042, 0.225));
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(0.095, 0, 0);
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(-0.095, 0, 0);
    hips.add(leftLegPivot, rightLegPivot);

    for (const pivot of [leftLegPivot, rightLegPivot]) {
      addOutlined(pivot, legGeo, darkSlateMat, {
        pos: [0, -0.24, 0],
        outlineScale: 1.06,
        castShadow: true,
      });
      addOutlined(pivot, shoeBaseGeo, jacketMat, {
        pos: [0, -0.535, 0.035],
        outlineScale: 1.06,
        castShadow: true,
      });
      const sole = new THREE.Mesh(shoeSoleGeo, creamMat);
      sole.position.set(0, -0.60, 0.035);
      pivot.add(sole);
    }

    return {
      root,
      bodyScaleGroup,
      hips,
      torso,
      headGroup,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      dynamicAccentPivots,
      shadowDisc,
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  }
}

export function animateAnimeCharacter(
  rig: AnimeCharacterRig,
  params: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    vy: number;
    grounded: boolean;
    walkDistance: number;
    squashY: number;
    squashXZ: number;
    time: number;
    groundUnderPlayer: number;
  },
) {
  rig.root.position.set(params.x, params.y, params.z);
  rig.root.rotation.y = params.yaw;
  rig.bodyScaleGroup.scale.set(params.squashXZ, params.squashY, params.squashXZ);

  const airHeight = Math.max(0, params.y - params.groundUnderPlayer);
  rig.shadowDisc.position.y = -airHeight + 0.025;
  const shadowScale = Math.max(0.45, 1 - airHeight * 0.14);
  rig.shadowDisc.scale.set(shadowScale, shadowScale, 1);
  (rig.shadowDisc.material as THREE.MeshBasicMaterial).opacity = Math.max(
    0.22,
    0.9 - airHeight * 0.18,
  );

  const runFactor = Math.min(1, params.speed / 6.5);
  const phase = params.walkDistance * 2.9;

  if (params.grounded) {
    const stride = Math.sin(phase) * 0.78 * runFactor;
    const armSwing = Math.sin(phase) * 0.72 * runFactor;
    const bounce = Math.abs(Math.cos(phase)) * 0.055 * runFactor;
    const idleBreath = Math.sin(params.time * 2.6) * 0.014 * (1 - runFactor);

    rig.hips.position.y = 0.62 + bounce + idleBreath;
    rig.torso.rotation.x = 0.18 * runFactor;
    rig.headGroup.rotation.x = -0.1 * runFactor + Math.sin(params.time * 1.8) * 0.025;

    rig.leftLegPivot.rotation.x = stride;
    rig.rightLegPivot.rotation.x = -stride;

    rig.leftArmPivot.rotation.x = -armSwing;
    rig.rightArmPivot.rotation.x = armSwing;
    rig.leftArmPivot.rotation.z = 0.14 + 0.08 * runFactor;
    rig.rightArmPivot.rotation.z = -(0.14 + 0.08 * runFactor);
  } else {
    const riseBlend = THREE.MathUtils.clamp(params.vy / 10, -1, 1);
    rig.hips.position.y = 0.64;
    rig.torso.rotation.x = 0.12 - riseBlend * 0.1;
    rig.headGroup.rotation.x = -0.06;

    rig.leftLegPivot.rotation.x = -0.45 + riseBlend * 0.2;
    rig.rightLegPivot.rotation.x = 0.35 - riseBlend * 0.15;

    rig.leftArmPivot.rotation.x = -0.55;
    rig.rightArmPivot.rotation.x = -0.35;
    rig.leftArmPivot.rotation.z = 0.58;
    rig.rightArmPivot.rotation.z = -0.58;
  }

  for (let i = 0; i < rig.dynamicAccentPivots.length; i++) {
    const p = rig.dynamicAccentPivots[i];
    const breeze = Math.sin(params.time * 3.4 + i * 1.1) * 0.09;
    p.rotation.x = 0.25 * runFactor + (!params.grounded ? 0.32 : 0) + breeze;
  }
}
