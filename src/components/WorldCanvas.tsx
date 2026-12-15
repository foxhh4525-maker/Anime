import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  animateAnimeCharacter,
  createAnimeCharacter,
  createNameTagSprite,
  createToonGradientTexture,
  type AnimeCharacterRig,
} from '../game/animeCharacters';
import { soundEngine } from '../game/audio';
import type { MultiplayerClient } from '../game/multiplayerClient';
import type { RemotePlayerState } from '../game/multiplayerProtocol';
import {
  createInitialPlayerState,
  getSupportSurfaceY,
  shortestAngleDiff,
  stepPlayerPhysics,
} from '../game/physics';
import type { CharacterId, GameHudSnapshot, GameState } from '../game/types';
import { buildAnimeWorld } from '../game/worldBuilder';
import { groundHeightAt } from '../game/worldData';

export interface MobileInputState {
  moveX: number;
  moveZ: number;
  jumpHeld: boolean;
  jumpQueued: boolean;
}

interface WorldCanvasProps {
  gameState: GameState;
  selectedCharacter: CharacterId;
  runNonce: number;
  multiplayerClient: MultiplayerClient;
  mobileInputRef: React.MutableRefObject<MobileInputState>;
  onHudUpdate: (snapshot: GameHudSnapshot) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onCameraDragged?: () => void;
}

interface RemoteActor {
  id: string;
  name: string;
  characterId: CharacterId;
  rig: AnimeCharacterRig;
  nameTag: { sprite: THREE.Sprite; dispose: () => void };
  currX: number;
  currY: number;
  currZ: number;
  currYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  speed: number;
  vy: number;
  grounded: boolean;
  walkDistance: number;
}

const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

export function WorldCanvas({
  gameState,
  selectedCharacter,
  runNonce,
  multiplayerClient,
  mobileInputRef,
  onHudUpdate,
  onTogglePause,
  onToggleMute,
  onCameraDragged,
}: WorldCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const gameStateRef = useRef<GameState>(gameState);
  const selectedCharRef = useRef<CharacterId>(selectedCharacter);
  const runNonceRef = useRef<number>(runNonce);
  const callbacksRef = useRef({
    onHudUpdate,
    onTogglePause,
    onToggleMute,
    onCameraDragged,
  });

  gameStateRef.current = gameState;
  selectedCharRef.current = selectedCharacter;
  runNonceRef.current = runNonce;
  callbacksRef.current = {
    onHudUpdate,
    onTogglePause,
    onToggleMute,
    onCameraDragged,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software-WebGL probe (GPU renderer string only)
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer & Scene Setup
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight),
      0.15,
      260,
    );

    // 3. Procedural Studio Environment Reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // 4. Warm / Cool Daylight Lighting Rig (<= 1 shadow caster)
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x65a35c, 0.95);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.55);
    sunLight.position.set(18, 28, 16);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 90;
      sunLight.shadow.camera.left = -36;
      sunLight.shadow.camera.right = 36;
      sunLight.shadow.camera.top = 36;
      sunLight.shadow.camera.bottom = -36;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rimLight.position.set(-16, 10, -18);
    scene.add(rimLight);

    // 5. Build Small Anime World & Both Local Character Rigs
    const toonGradient = createToonGradientTexture();
    const world = buildAnimeWorld(scene, renderer, toonGradient, isSoftwareGl);

    const characterRigs: Record<CharacterId, AnimeCharacterRig> = {
      girl: createAnimeCharacter('girl', toonGradient),
      boy: createAnimeCharacter('boy', toonGradient),
    };
    characterRigs.girl.root.visible = selectedCharRef.current === 'girl';
    characterRigs.boy.root.visible = selectedCharRef.current === 'boy';
    scene.add(characterRigs.girl.root);
    scene.add(characterRigs.boy.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 6. Mutable Simulation & Multiplayer State
    let player = createInitialPlayerState();
    let lastRunNonce = runNonceRef.current;
    let lastCharacter: CharacterId = selectedCharRef.current;
    let lastStepDustDist = 0;
    let lastHudPushTime = 0;

    // Remote online players registry
    const remoteActors = new Map<string, RemoteActor>();

    const removeRemoteActor = (id: string) => {
      const existing = remoteActors.get(id);
      if (!existing) return;
      scene.remove(existing.rig.root);
      existing.rig.dispose();
      existing.nameTag.dispose();
      remoteActors.delete(id);
    };

    const upsertRemoteActor = (p: RemotePlayerState) => {
      const localId = multiplayerClient.getLocalPlayerId();
      if (localId && p.id === localId) return;

      const existing = remoteActors.get(p.id);
      if (existing) {
        if (existing.characterId !== p.characterId || existing.name !== p.name) {
          scene.remove(existing.rig.root);
          existing.rig.dispose();
          existing.nameTag.dispose();

          const rig = createAnimeCharacter(p.characterId, toonGradient);
          const nameTag = createNameTagSprite(p.name, p.characterId);
          rig.root.add(nameTag.sprite);
          scene.add(rig.root);

          existing.rig = rig;
          existing.nameTag = nameTag;
          existing.characterId = p.characterId;
          existing.name = p.name;
        }
        existing.targetX = p.x;
        existing.targetY = p.y;
        existing.targetZ = p.z;
        existing.targetYaw = p.yaw;
        existing.speed = p.speed;
        existing.vy = p.vy;
        existing.grounded = p.grounded;
        existing.walkDistance = p.walkDistance;
        return;
      }

      const rig = createAnimeCharacter(p.characterId, toonGradient);
      const nameTag = createNameTagSprite(p.name, p.characterId);
      rig.root.add(nameTag.sprite);
      scene.add(rig.root);

      remoteActors.set(p.id, {
        id: p.id,
        name: p.name,
        characterId: p.characterId,
        rig,
        nameTag,
        currX: p.x,
        currY: p.y,
        currZ: p.z,
        currYaw: p.yaw,
        targetX: p.x,
        targetY: p.y,
        targetZ: p.z,
        targetYaw: p.yaw,
        speed: p.speed,
        vy: p.vy,
        grounded: p.grounded,
        walkDistance: p.walkDistance,
      });
    };

    // Hydrate from any already-received welcome snapshot
    const initialSnap = multiplayerClient.getSnapshot();
    for (const p of initialSnap.players) {
      upsertRemoteActor(p);
    }

    const unsubscribeEvents = multiplayerClient.subscribeEvents((msg) => {
      if (disposed) return;

      switch (msg.type) {
        case 'welcome': {
          const keepIds = new Set(msg.players.map((p) => p.id));
          for (const existingId of Array.from(remoteActors.keys())) {
            if (!keepIds.has(existingId) || existingId === msg.playerId) {
              removeRemoteActor(existingId);
            }
          }
          for (const p of msg.players) {
            if (p.id !== msg.playerId) {
              upsertRemoteActor(p);
            }
          }
          break;
        }
        case 'player:joined': {
          upsertRemoteActor(msg.player);
          break;
        }
        case 'player:moved': {
          const actor = remoteActors.get(msg.playerId);
          if (actor) {
            actor.targetX = msg.x;
            actor.targetY = msg.y;
            actor.targetZ = msg.z;
            actor.targetYaw = msg.yaw;
            actor.speed = msg.speed;
            actor.vy = msg.vy;
            actor.grounded = msg.grounded;
            actor.walkDistance = msg.walkDistance;
          }
          break;
        }
        case 'player:updated': {
          const actor = remoteActors.get(msg.playerId);
          if (actor) {
            upsertRemoteActor({
              id: msg.playerId,
              name: msg.name,
              characterId: msg.characterId,
              x: actor.targetX,
              y: actor.targetY,
              z: actor.targetZ,
              yaw: actor.targetYaw,
              speed: actor.speed,
              vy: actor.vy,
              grounded: actor.grounded,
              walkDistance: actor.walkDistance,
            });
          }
          break;
        }
        case 'player:left': {
          removeRemoteActor(msg.playerId);
          break;
        }
      }
    });

    // Camera orbit angles (relative to world)
    let cameraYaw = 0;
    let cameraPitch = 0.22;
    const camPos = new THREE.Vector3(0, 3.6, 15.0);
    const camLook = new THREE.Vector3(0, 1.2, 6);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    // 7. Input Listeners (Keyboard + Pointer Drag Camera Orbit)
    const keysDown = new Set<string>();
    let jumpJustPressedKb = false;

    const isTextInputFocused = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputFocused(e.target)) return;
      const code = e.code;
      if (code === 'Escape' || code === 'KeyP') {
        if (gameStateRef.current === 'playing' || gameStateRef.current === 'paused') {
          e.preventDefault();
          callbacksRef.current.onTogglePause();
        }
        return;
      }
      if (code === 'KeyM') {
        callbacksRef.current.onToggleMute();
        return;
      }

      if (gameStateRef.current !== 'playing') return;

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      if ((code === 'Space' || code === 'KeyK') && !keysDown.has(code)) {
        jumpJustPressedKb = true;
      }
      keysDown.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const clearAllInputs = () => {
      keysDown.clear();
      mobileInputRef.current.jumpHeld = false;
      mobileInputRef.current.jumpQueued = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAllInputs);
    document.addEventListener('visibilitychange', clearAllInputs);

    // Touch / Mouse drag camera orbit on canvas
    let dragPointerId: number | null = null;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let notifiedDrag = false;

    const onPointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'playing') return;
      if (dragPointerId !== null) return;
      dragPointerId = e.pointerId;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragPointerId !== e.pointerId || gameStateRef.current !== 'playing') return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      if (Math.abs(dx) + Math.abs(dy) > 1.5 && !notifiedDrag) {
        notifiedDrag = true;
        callbacksRef.current.onCameraDragged?.();
      }

      cameraYaw -= dx * 0.0065;
      cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.005, 0.02, 0.85);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragPointerId === e.pointerId) {
        dragPointerId = null;
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    // 8. Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    // Helper: reset local spawn & camera when runNonce changes
    const resetLocalPosition = () => {
      player = createInitialPlayerState();
      lastStepDustDist = 0;
      cameraYaw = 0;
      cameraPitch = 0.34;
      keysDown.clear();
      jumpJustPressedKb = false;
      mobileInputRef.current.jumpQueued = false;
      mobileInputRef.current.jumpHeld = false;

      callbacksRef.current.onHudUpdate({
        playerX: player.x,
        playerY: player.y,
        playerZ: player.z,
        grounded: player.grounded,
      });
    };

    // 9. Simulation + Render Loop (with Software-WebGL afterDraw pacing)
    let frameId = 0;
    let disposed = false;
    let lastTimestamp = performance.now();
    let totalTime = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const rawDt = (now - lastTimestamp) / 1000;
      lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
      totalTime += dt;

      // Sync run reset & active character switch
      if (runNonceRef.current !== lastRunNonce) {
        lastRunNonce = runNonceRef.current;
        resetLocalPosition();
      }
      if (selectedCharRef.current !== lastCharacter) {
        lastCharacter = selectedCharRef.current;
        characterRigs.girl.root.visible = lastCharacter === 'girl';
        characterRigs.boy.root.visible = lastCharacter === 'boy';
      }

      const activeState = gameStateRef.current;
      const activeRig = characterRigs[lastCharacter];

      // Interpolate and animate all remote players in the room
      const remoteAlpha = 1 - Math.exp(-12 * dt);
      for (const actor of remoteActors.values()) {
        actor.currX += (actor.targetX - actor.currX) * remoteAlpha;
        actor.currY += (actor.targetY - actor.currY) * remoteAlpha;
        actor.currZ += (actor.targetZ - actor.currZ) * remoteAlpha;
        actor.currYaw += shortestAngleDiff(actor.currYaw, actor.targetYaw) * remoteAlpha;

        const remoteGround = getSupportSurfaceY(actor.currX, actor.currZ, actor.currY + 0.1);
        animateAnimeCharacter(actor.rig, {
          x: actor.currX,
          y: actor.currY,
          z: actor.currZ,
          yaw: actor.currYaw,
          speed: actor.speed,
          vy: actor.vy,
          grounded: actor.grounded,
          walkDistance: actor.walkDistance,
          squashY: 1,
          squashXZ: 1,
          time: totalTime,
          groundUnderPlayer: remoteGround,
        });
      }

      document.body.dataset.onlineCount = String(1 + remoteActors.size);
      document.body.dataset.roomId = multiplayerClient.getRoomId();

      if (activeState === 'title') {
        // Gentle scenic island flyover during Character Selection screen
        world.updateWorld(totalTime, dt);
        const angle = totalTime * 0.22;
        _camDesired.set(
          Math.sin(angle) * 20,
          7.5 + Math.sin(totalTime * 0.4) * 0.8,
          Math.cos(angle) * 20 - 4,
        );
        _camTarget.set(1.0, 2.2, -9.0);
        camPos.lerp(_camDesired, 1 - Math.exp(-3 * dt));
        camLook.lerp(_camTarget, 1 - Math.exp(-3 * dt));
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        animateAnimeCharacter(activeRig, {
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: Math.PI,
          speed: 0,
          vy: 0,
          grounded: true,
          walkDistance: 0,
          squashY: 1,
          squashXZ: 1,
          time: totalTime,
          groundUnderPlayer: groundHeightAt(player.x, player.z),
        });
      } else if (activeState === 'playing') {
        world.updateWorld(totalTime, dt);

        // Combine keyboard + mobile virtual joystick
        let moveX = mobileInputRef.current.moveX;
        let moveZ = mobileInputRef.current.moveZ;

        if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) moveX += 1;
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) moveX -= 1;
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) moveZ += 1;
        if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) moveZ -= 1;

        const jumpHeld =
          keysDown.has('Space') || keysDown.has('KeyK') || mobileInputRef.current.jumpHeld;
        const jumpJustPressed = jumpJustPressedKb || mobileInputRef.current.jumpQueued;
        jumpJustPressedKb = false;
        mobileInputRef.current.jumpQueued = false;

        const events = stepPlayerPhysics(
          player,
          {
            moveX,
            moveZ,
            cameraYaw,
            jumpHeld,
            jumpJustPressed,
          },
          lastCharacter,
          dt,
        );

        if (events.jumped) {
          soundEngine.playJump();
          world.spawnDust(player.x, player.y, player.z, 5);
        }
        if (events.landed) {
          soundEngine.playLand();
          world.spawnDust(player.x, player.y, player.z, 6);
        }

        const speed = Math.hypot(player.vx, player.vz);
        if (player.grounded && speed > 2.2 && player.walkDistance - lastStepDustDist > 2.4) {
          lastStepDustDist = player.walkDistance;
          soundEngine.playStep();
          world.spawnDust(player.x, player.y, player.z, 2);
        }

        // Broadcast local movement state to online room (throttled ~20Hz inside client)
        multiplayerClient.sendMove({
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          speed,
          vy: player.vy,
          grounded: player.grounded,
          walkDistance: player.walkDistance,
        });

        if (totalTime - lastHudPushTime > 0.25) {
          lastHudPushTime = totalTime;
          callbacksRef.current.onHudUpdate({
            playerX: player.x,
            playerY: player.y,
            playerZ: player.z,
            grounded: player.grounded,
          });
        }

        document.body.dataset.playerPos = `${player.x.toFixed(1)},${player.y.toFixed(1)},${player.z.toFixed(1)}`;

        // Animate active anime character
        const groundBelow = getSupportSurfaceY(player.x, player.z, player.y + 0.1);
        animateAnimeCharacter(activeRig, {
          x: player.x,
          y: player.y,
          z: player.z,
          yaw: player.yaw,
          speed,
          vy: player.vy,
          grounded: player.grounded,
          walkDistance: player.walkDistance,
          squashY: player.squashY,
          squashXZ: player.squashXZ,
          time: totalTime,
          groundUnderPlayer: groundBelow,
        });

        // Smooth third-person follow camera with ground clearance
        const camDist = camera.aspect < 0.85 ? 6.9 : 5.7;
        const horizDist = Math.cos(cameraPitch) * camDist;
        const vertOffset = Math.sin(cameraPitch) * camDist + 0.85;

        const targetCamX = player.x + Math.sin(cameraYaw) * horizDist;
        const targetCamZ = player.z + Math.cos(cameraYaw) * horizDist;
        const groundAtCam = groundHeightAt(targetCamX, targetCamZ);
        const targetCamY = Math.max(player.y + vertOffset, groundAtCam + 0.95);

        _camDesired.set(targetCamX, targetCamY, targetCamZ);
        _camTarget.set(player.x, player.y + 1.15, player.z);

        const camSmooth = 1 - Math.exp(-10 * dt);
        camPos.lerp(_camDesired, camSmooth);
        camLook.lerp(_camTarget, 1 - Math.exp(-14 * dt));

        camera.position.copy(camPos);
        camera.lookAt(camLook);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      unsubscribeEvents();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAllInputs);
      document.removeEventListener('visibilitychange', clearAllInputs);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);

      for (const actor of remoteActors.values()) {
        scene.remove(actor.rig.root);
        actor.rig.dispose();
        actor.nameTag.dispose();
      }
      remoteActors.clear();

      characterRigs.girl.dispose();
      characterRigs.boy.dispose();
      world.dispose();
      toonGradient.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [mobileInputRef, multiplayerClient]);

  return (
    <div
      ref={mountRef}
      data-testid="world-canvas"
      className="fixed inset-0 w-full h-full overflow-hidden bg-sky-200"
    />
  );
}
