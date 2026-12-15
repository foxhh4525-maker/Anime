import * as THREE from 'three';
import {
  WORLD_OBSTACLES,
  WORLD_PLATFORMS,
  WORLD_PLAYABLE_RADIUS,
  groundHeightAt,
} from './worldData';

export interface WorldHandles {
  spawnDust: (x: number, y: number, z: number, count?: number) => void;
  updateWorld: (time: number, dt: number) => void;
  dispose: () => void;
}

function createMeadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Lush anime meadow green base
  ctx.fillStyle = '#6ec25a';
  ctx.fillRect(0, 0, 512, 512);

  // Painterly grass patches
  for (let i = 0; i < 420; i++) {
    const x = ((i * 73) % 512);
    const y = ((i * 137) % 512);
    const r = 10 + (i % 18);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(134, 215, 96, 0.35)' : 'rgba(72, 165, 72, 0.26)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle clover/petal flecks
  for (let i = 0; i < 160; i++) {
    const x = (i * 97 + 19) % 512;
    const y = (i * 193 + 41) % 512;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(255, 228, 235, 0.55)' : 'rgba(254, 240, 138, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  return tex;
}

function createWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b97a4b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(110, 62, 30, 0.35)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(241, 245, 249, 0.45)' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect((i * 47) % 256, (i * 83) % 256, 22, 14);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function buildAnimeWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  toonGradient: THREE.DataTexture,
  isSoftwareGl: boolean,
): WorldHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1. Sky backdrop + Horizon fog
  const skyColor = new THREE.Color(0xbce3ff);
  scene.background = skyColor;
  scene.fog = new THREE.FogExp2(0xbce3ff, 0.0085);

  // 2. Sculpted Island Terrain Mesh
  const terrainGeo = track(new THREE.PlaneGeometry(80, 80, 72, 72));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const meadowTex = track(createMeadowTexture());
  meadowTex.anisotropy = maxAniso;
  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: meadowTex,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Sandy coastal rim skirt below island edge
  const coastRingGeo = track(new THREE.CylinderGeometry(35.5, 39.5, 2.2, 48));
  const sandMat = track(new THREE.MeshStandardMaterial({ color: 0xf4dcab, roughness: 0.9, metalness: 0 }));
  const coastMesh = new THREE.Mesh(coastRingGeo, sandMat);
  coastMesh.position.y = -1.65;
  coastMesh.receiveShadow = true;
  scene.add(coastMesh);

  // 3. Shimmering Anime Ocean Plane & West Crystal Pond
  const oceanGeo = track(new THREE.CircleGeometry(210, 48));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = -1.3;
  scene.add(oceanMesh);

  const pondGeo = track(new THREE.CircleGeometry(6.4, 28));
  pondGeo.rotateX(-Math.PI / 2);
  const pondMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x22d3ee,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.82,
      clearcoat: 0.85,
    }),
  );
  const pondMesh = new THREE.Mesh(pondGeo, pondMat);
  pondMesh.position.set(-13, -0.45, -3);
  pondMesh.scale.set(1.15, 1, 0.85);
  scene.add(pondMesh);

  // 4. Curved Warm Stone Trail connecting spawn to Shrine & Bridge
  const pathPoints: Array<[number, number, number]> = [
    [0, 10, 1.5],
    [0, 6.5, 1.4],
    [0.5, 3.0, 1.4],
    [1.2, -0.8, 1.4],
    [1.8, -4.5, 1.4],
    [-2.5, -2.0, 1.2],
    [-6.2, -2.5, 1.2],
  ];
  const pathGeo = track(new THREE.CylinderGeometry(1, 1, 0.08, 14));
  const pathMat = track(new THREE.MeshStandardMaterial({ color: 0xf0dcb8, roughness: 0.92, metalness: 0 }));
  pathPoints.forEach(([px, pz, pr]) => {
    const stone = new THREE.Mesh(pathGeo, pathMat);
    stone.position.set(px, groundHeightAt(px, pz) + 0.025, pz);
    stone.scale.set(pr, 1, pr * 0.9);
    stone.receiveShadow = true;
    scene.add(stone);
  });

  // 5. Walkable Platforms, Stepping Stones, Bridge & Shrine Terrace
  const woodTex = track(createWoodTexture());
  woodTex.anisotropy = maxAniso;
  const stoneTex = track(createStoneTexture());
  stoneTex.anisotropy = maxAniso;

  const woodMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTex, roughness: 0.72, metalness: 0.04 }),
  );
  const stoneMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: stoneTex, roughness: 0.82, metalness: 0.05 }),
  );
  const shrineStoneMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.08 }),
  );
  const vermilionMat = track(
    new THREE.MeshToonMaterial({ color: 0xe11d48, gradientMap: toonGradient }),
  );
  const darkRoofMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.15 }),
  );

  for (const plat of WORLD_PLATFORMS) {
    const mat =
      plat.kind === 'wood' || plat.kind === 'bridge'
        ? woodMat
        : plat.kind === 'shrine'
          ? shrineStoneMat
          : stoneMat;

    if (plat.id.startsWith('parkour-')) {
      // Sculpted pedestal deck + slim support column + vermilion trim cap
      const deckThick = 0.42;
      const deckGeo = track(new THREE.BoxGeometry(plat.halfW * 2, deckThick, plat.halfD * 2));
      const deckMesh = new THREE.Mesh(deckGeo, mat);
      deckMesh.position.set(plat.x, plat.topY - deckThick / 2, plat.z);
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      scene.add(deckMesh);

      const postH = Math.max(0.5, plat.topY - deckThick - plat.bottomY);
      const postGeo = track(
        new THREE.CylinderGeometry(
          Math.min(plat.halfW, 0.55),
          Math.min(plat.halfW * 1.15, 0.72),
          postH,
          10,
        ),
      );
      const postMesh = new THREE.Mesh(postGeo, woodMat);
      postMesh.position.set(plat.x, plat.bottomY + postH / 2, plat.z);
      postMesh.castShadow = true;
      postMesh.receiveShadow = true;
      scene.add(postMesh);

      if (plat.id === 'parkour-top') {
        const rimGeo = track(new THREE.BoxGeometry(plat.halfW * 2 + 0.14, 0.12, plat.halfD * 2 + 0.14));
        const rimMesh = new THREE.Mesh(rimGeo, vermilionMat);
        rimMesh.position.set(plat.x, plat.topY - deckThick - 0.04, plat.z);
        scene.add(rimMesh);
      }
      continue;
    }

    const h = plat.topY - plat.bottomY;
    const geo = track(new THREE.BoxGeometry(plat.halfW * 2, h, plat.halfD * 2));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(plat.x, plat.bottomY + h / 2, plat.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Bridge side rails for secondary architectural silhouette
    if (plat.kind === 'bridge') {
      const railGeo = track(new THREE.BoxGeometry(plat.halfW * 2, 0.14, 0.12));
      const postGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 8));
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, vermilionMat);
        rail.position.set(plat.x, plat.topY + 0.48, plat.z + side * (plat.halfD - 0.12));
        rail.castShadow = true;
        scene.add(rail);
        const post = new THREE.Mesh(postGeo, vermilionMat);
        post.position.set(plat.x, plat.topY + 0.27, plat.z + side * (plat.halfD - 0.12));
        scene.add(post);
      }
    }
  }

  // Pair of traditional stone lanterns flanking the Shrine stairs
  const lanternBaseGeo = track(new THREE.CylinderGeometry(0.24, 0.3, 0.85, 6));
  const lanternGlowGeo = track(new THREE.BoxGeometry(0.32, 0.34, 0.32));
  const lanternCapGeo = track(new THREE.ConeGeometry(0.42, 0.3, 6));
  const lanternGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.7,
      roughness: 0.3,
    }),
  );
  for (const lx of [-0.6, 4.6]) {
    const lz = -7.6;
    const ly = groundHeightAt(lx, lz);
    const lGroup = new THREE.Group();
    lGroup.position.set(lx, ly, lz);
    const ped = new THREE.Mesh(lanternBaseGeo, stoneMat);
    ped.position.y = 0.42;
    ped.castShadow = true;
    lGroup.add(ped);
    const glow = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
    glow.position.y = 1.02;
    lGroup.add(glow);
    const cap = new THREE.Mesh(lanternCapGeo, darkRoofMat);
    cap.position.y = 1.32;
    lGroup.add(cap);
    scene.add(lGroup);
  }

  // 6. Iconic Torii Gate & Shrine Lanterns at North-East Hill (Hero Vista!)
  const toriiGroup = new THREE.Group();
  toriiGroup.position.set(2, 2.75, -12.6);
  const pillarGeo = track(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 12));
  const pillarBaseGeo = track(new THREE.CylinderGeometry(0.34, 0.38, 0.4, 12));
  for (const sx of [-2.4, 2.4]) {
    const base = new THREE.Mesh(pillarBaseGeo, darkRoofMat);
    base.position.set(sx, 0.2, 0);
    toriiGroup.add(base);
    const pillar = new THREE.Mesh(pillarGeo, vermilionMat);
    pillar.position.set(sx, 2.2, 0);
    pillar.castShadow = true;
    toriiGroup.add(pillar);
  }
  const lowerBeamGeo = track(new THREE.BoxGeometry(6.2, 0.28, 0.34));
  const lowerBeam = new THREE.Mesh(lowerBeamGeo, vermilionMat);
  lowerBeam.position.set(0, 3.45, 0);
  lowerBeam.castShadow = true;
  toriiGroup.add(lowerBeam);

  const upperBeamGeo = track(new THREE.BoxGeometry(7.2, 0.36, 0.46));
  const upperBeam = new THREE.Mesh(upperBeamGeo, darkRoofMat);
  upperBeam.position.set(0, 4.35, 0);
  upperBeam.castShadow = true;
  toriiGroup.add(upperBeam);
  scene.add(toriiGroup);

  // Shrine Pavilion Roof behind Torii gate (at 2, 2.75, -17.5)
  const shrineBellGroup = new THREE.Group();
  shrineBellGroup.position.set(2, 2.75, -17.6);
  const shrinePostGeo = track(new THREE.CylinderGeometry(0.14, 0.16, 2.8, 10));
  for (const [px, pz] of [
    [-1.4, -1.2],
    [1.4, -1.2],
    [-1.4, 1.2],
    [1.4, 1.2],
  ]) {
    const p = new THREE.Mesh(shrinePostGeo, vermilionMat);
    p.position.set(px, 1.4, pz);
    p.castShadow = true;
    shrineBellGroup.add(p);
  }
  const roofGeo = track(new THREE.ConeGeometry(2.8, 1.35, 4));
  const roof = new THREE.Mesh(roofGeo, darkRoofMat);
  roof.position.y = 3.35;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  shrineBellGroup.add(roof);
  const finialGeo = track(new THREE.SphereGeometry(0.24, 12, 10));
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.75 }),
  );
  const finial = new THREE.Mesh(finialGeo, goldMat);
  finial.position.y = 4.15;
  shrineBellGroup.add(finial);
  scene.add(shrineBellGroup);

  // Pergola Arch on North-West Wood Deck
  const pergolaGroup = new THREE.Group();
  pergolaGroup.position.set(-15.5, 1.25, -16.0);
  const pergPostGeo = track(new THREE.CylinderGeometry(0.11, 0.13, 2.5, 8));
  for (const [px, pz] of [
    [-2.0, -2.0],
    [2.0, -2.0],
    [-2.0, 2.0],
    [2.0, 2.0],
  ]) {
    const p = new THREE.Mesh(pergPostGeo, woodMat);
    p.position.set(px, 1.25, pz);
    p.castShadow = true;
    pergolaGroup.add(p);
  }
  const beamGeo = track(new THREE.BoxGeometry(4.8, 0.16, 0.22));
  for (const bz of [-1.6, 0, 1.6]) {
    const b = new THREE.Mesh(beamGeo, woodMat);
    b.position.set(0, 2.55, bz);
    pergolaGroup.add(b);
  }
  scene.add(pergolaGroup);

  // 7. Composite Sakura Cherry Blossom Trees (3-6 parts each, grounded)
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6d4536, roughness: 0.88, metalness: 0 }));
  const blossomLightMat = track(new THREE.MeshToonMaterial({ color: 0xffb7cf, gradientMap: toonGradient }));
  const blossomDeepMat = track(new THREE.MeshToonMaterial({ color: 0xf472a2, gradientMap: toonGradient }));
  const trunkGeo = track(new THREE.CylinderGeometry(0.32, 0.56, 3.2, 9));
  const branchGeo = track(new THREE.CylinderGeometry(0.14, 0.24, 1.8, 7));
  const canopyGeo = track(new THREE.DodecahedronGeometry(1.45, 1));

  const sakuraTrees = WORLD_OBSTACLES.filter((o) => o.id.startsWith('sakura-'));
  sakuraTrees.forEach((tree, idx) => {
    const g = new THREE.Group();
    const gy = groundHeightAt(tree.x, tree.z);
    g.position.set(tree.x, gy - 0.15, tree.z);
    const scale = 0.92 + (idx % 3) * 0.12;
    g.scale.setScalar(scale);

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    g.add(trunk);

    const branch1 = new THREE.Mesh(branchGeo, trunkMat);
    branch1.position.set(0.6, 2.8, 0.2);
    branch1.rotation.z = -0.7;
    g.add(branch1);

    const branch2 = new THREE.Mesh(branchGeo, trunkMat);
    branch2.position.set(-0.55, 2.6, -0.25);
    branch2.rotation.z = 0.65;
    g.add(branch2);

    const crownMain = new THREE.Mesh(canopyGeo, blossomLightMat);
    crownMain.position.set(0, 4.1, 0);
    crownMain.scale.set(1.35, 0.95, 1.35);
    crownMain.castShadow = true;
    g.add(crownMain);

    const crownSide1 = new THREE.Mesh(canopyGeo, blossomDeepMat);
    crownSide1.position.set(1.25, 3.55, 0.45);
    crownSide1.scale.set(0.95, 0.78, 0.95);
    g.add(crownSide1);

    const crownSide2 = new THREE.Mesh(canopyGeo, blossomLightMat);
    crownSide2.position.set(-1.15, 3.45, -0.5);
    crownSide2.scale.set(0.9, 0.76, 0.9);
    g.add(crownSide2);

    scene.add(g);
  });

  // 8. Instanced Stylized Rocks, Grass Tufts & Distant Perimeter Islands
  const rockGeo = track(new THREE.DodecahedronGeometry(0.65, 0));
  const rockMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }));
  const rockCount = 26;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + 0.15;
    const rad = WORLD_PLAYABLE_RADIUS - 2.2 - (i % 3) * 1.4;
    const rx = Math.cos(angle) * rad;
    const rz = Math.sin(angle) * rad;
    const ry = groundHeightAt(rx, rz);
    dummy.position.set(rx, ry + 0.15, rz);
    dummy.rotation.set(i * 0.6, i * 1.1, 0);
    const s = 0.75 + (i % 4) * 0.28;
    dummy.scale.set(s * 1.2, s * 0.75, s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // Wildflower & Grass tufts (InstancedMesh)
  const tuftGeo = track(new THREE.ConeGeometry(0.14, 0.35, 5));
  const tuftMat = track(new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonGradient }));
  const tuftCount = 90;
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const tuftColor = new THREE.Color();
  const palette = [0x4ade80, 0x86efac, 0xfda4af, 0xfef08a];
  for (let i = 0; i < tuftCount; i++) {
    const angle = i * 2.39996; // golden angle
    const rad = 4.5 + Math.sqrt(i / tuftCount) * 26;
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    const ty = groundHeightAt(tx, tz);
    if (ty < -0.2) {
      dummy.scale.set(0, 0, 0);
    } else {
      dummy.position.set(tx, ty + 0.12, tz);
      dummy.rotation.set(0, angle, 0);
      const s = 0.75 + (i % 3) * 0.25;
      dummy.scale.set(s, s, s);
    }
    dummy.updateMatrix();
    tuftInst.setMatrixAt(i, dummy.matrix);
    tuftColor.setHex(palette[i % palette.length]);
    tuftInst.setColorAt(i, tuftColor);
  }
  tuftInst.computeBoundingSphere();
  scene.add(tuftInst);

  // Distant scenic silhouettes on the ocean horizon
  const distantIslandGeo = track(new THREE.ConeGeometry(16, 9, 7));
  const distantMat = track(new THREE.MeshStandardMaterial({ color: 0x7bc2a4, roughness: 0.9 }));
  for (const [ix, iz, sc] of [
    [-75, -65, 1.3],
    [82, -55, 1.1],
    [65, 78, 1.4],
    [-80, 60, 0.95],
  ]) {
    const isl = new THREE.Mesh(distantIslandGeo, distantMat);
    isl.position.set(ix, 1.5, iz);
    isl.scale.set(sc, sc * 0.8, sc);
    scene.add(isl);
  }

  // Drifting stylized clouds high in sky
  const cloudGroup = new THREE.Group();
  const cloudMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
  const cloudPuffGeo = track(new THREE.SphereGeometry(2.6, 10, 8));
  for (let c = 0; c < 6; c++) {
    const cl = new THREE.Group();
    const angle = (c / 6) * Math.PI * 2;
    cl.position.set(Math.cos(angle) * 58, 22 + (c % 2) * 4, Math.sin(angle) * 58);
    for (let p = -1; p <= 1; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set(p * 2.2, p === 0 ? 0.6 : 0, 0);
      puff.scale.set(1.2, 0.65, 0.9);
      cl.add(puff);
    }
    cloudGroup.add(cl);
  }
  scene.add(cloudGroup);

  // 9. Zero-GC Pooled Particle Ring Buffer (drifting petals + dust)
  const POOL_SIZE = 72;
  const particleGeo = track(new THREE.OctahedronGeometry(0.11, 0));
  const particleMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const particleInst = new THREE.InstancedMesh(particleGeo, particleMat, POOL_SIZE);
  particleInst.frustumCulled = false;

  interface ParticleSlot {
    active: boolean;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
    scale: number;
    kind: 'petal' | 'dust' | 'sparkle';
  }
  const pool: ParticleSlot[] = [];
  const pColor = new THREE.Color();
  let poolCursor = 0;

  for (let i = 0; i < POOL_SIZE; i++) {
    const isAmbientPetal = i < 24;
    pool.push({
      active: isAmbientPetal,
      x: (Math.random() - 0.5) * 34,
      y: 2 + Math.random() * 6,
      z: (Math.random() - 0.5) * 34,
      vx: 0.4 + Math.random() * 0.4,
      vy: -0.6 - Math.random() * 0.4,
      vz: 0.25 + Math.random() * 0.3,
      life: Math.random() * 8,
      maxLife: 8,
      scale: 0.75,
      kind: isAmbientPetal ? 'petal' : 'dust',
    });
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    particleInst.setMatrixAt(i, dummy.matrix);
    pColor.setHex(0xffb7cf);
    particleInst.setColorAt(i, pColor);
  }
  scene.add(particleInst);

  function spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    scale: number,
    kind: 'dust' | 'sparkle',
    colorHex: number,
  ) {
    // Reserve indices 0..23 for ambient petals, 24..71 for burst particles
    const idx = 24 + (poolCursor % (POOL_SIZE - 24));
    poolCursor++;
    const slot = pool[idx];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.scale = scale;
    slot.kind = kind;
    pColor.setHex(colorHex);
    particleInst.setColorAt(idx, pColor);
    if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
  }

  function spawnDust(x: number, y: number, z: number, count = 4) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 1.4;
      spawnParticle(
        x + (Math.random() - 0.5) * 0.3,
        y + 0.12,
        z + (Math.random() - 0.5) * 0.3,
        Math.cos(ang) * spd,
        0.9 + Math.random() * 0.9,
        Math.sin(ang) * spd,
        0.42,
        0.9,
        'dust',
        0xf1f5f9,
      );
    }
  }

  function updateWorld(time: number, dt: number) {
    cloudGroup.rotation.y = time * 0.015;

    for (let i = 0; i < POOL_SIZE; i++) {
      const s = pool[i];
      if (!s.active) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        particleInst.setMatrixAt(i, dummy.matrix);
        continue;
      }

      if (s.kind === 'petal') {
        s.x += (s.vx + Math.sin(time * 1.5 + i) * 0.35) * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        if (s.y < 0.2 || Math.abs(s.x) > 25 || Math.abs(s.z) > 25) {
          s.x = (Math.random() - 0.5) * 30;
          s.y = 6.5 + Math.random() * 3.5;
          s.z = (Math.random() - 0.5) * 30;
        }
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(time * 1.8 + i, time * 1.2, i);
        dummy.scale.set(0.95, 0.3, 0.7);
      } else {
        s.life -= dt;
        if (s.life <= 0) {
          s.active = false;
          dummy.scale.set(0, 0, 0);
        } else {
          s.vy -= 4.5 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.z += s.vz * dt;
          const t = s.life / s.maxLife;
          const sc = s.scale * t;
          dummy.position.set(s.x, s.y, s.z);
          dummy.rotation.set(time * 4, time * 3, 0);
          dummy.scale.set(sc, sc, sc);
        }
      }
      dummy.updateMatrix();
      particleInst.setMatrixAt(i, dummy.matrix);
    }
    particleInst.instanceMatrix.needsUpdate = true;
  }

  return {
    spawnDust,
    updateWorld,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
