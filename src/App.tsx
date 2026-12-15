import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { WorldCanvas, type MobileInputState } from './components/WorldCanvas';
import { soundEngine } from './game/audio';
import { MultiplayerClient, type MultiplayerSnapshot } from './game/multiplayerClient';
import { sanitizeRoomId } from './game/multiplayerProtocol';
import { parseStartParams } from './game/physics';
import type { CharacterId, GameHudSnapshot, GameState } from './game/types';
import { CHARACTER_PROFILES } from './game/worldData';

const INITIAL_HUD: GameHudSnapshot = {
  playerX: 0,
  playerY: 0,
  playerZ: 8,
  grounded: true,
};

function detectTouchViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    window.innerWidth < 1024
  );
}

function parseRoomFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  return sanitizeRoomId(params.get('room'));
}

export default function App() {
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const startParams = parseStartParams(search);
  const initialRoomId = useMemo(() => parseRoomFromSearch(search), [search]);

  const [gameState, setGameState] = useState<GameState>(() =>
    startParams.autostart ? 'playing' : 'title',
  );
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>(
    () => startParams.character ?? 'girl',
  );
  const [nickname, setNickname] = useState('');
  const [runNonce, setRunNonce] = useState(0);
  const [, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => detectTouchViewport());
  const [showCameraDragHint, setShowCameraDragHint] = useState(true);
  const [liveToast, setLiveToast] = useState<string | null>(null);

  const mobileInputRef = useRef<MobileInputState>({
    moveX: 0,
    moveZ: 0,
    jumpHeld: false,
    jumpQueued: false,
  });

  // Persistent room WebSocket client for online multiplayer
  const multiplayerClient = useMemo(
    () => new MultiplayerClient(initialRoomId, startParams.character ?? 'girl', ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [multiplayerSnapshot, setMultiplayerSnapshot] = useState<MultiplayerSnapshot>(() =>
    multiplayerClient.getSnapshot(),
  );

  useEffect(() => {
    let toastTimer: number | null = null;
    const showToast = (msg: string) => {
      setLiveToast(msg);
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => setLiveToast(null), 3200);
    };

    const unsubSnap = multiplayerClient.subscribeSnapshot(setMultiplayerSnapshot);
    const unsubEvents = multiplayerClient.subscribeEvents((ev) => {
      const localId = multiplayerClient.getLocalPlayerId();
      if (ev.type === 'player:joined' && ev.player.id !== localId) {
        showToast(`انضم ${ev.player.name} إلى الجزيرة!`);
      } else if (ev.type === 'chat:message' && ev.message.playerId !== localId) {
        showToast(`${ev.message.playerName}: ${ev.message.text}`);
      }
    });

    return () => {
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      unsubSnap();
      unsubEvents();
      multiplayerClient.dispose();
    };
  }, [multiplayerClient]);

  // Sync body dataset attributes immediately for deterministic state inspection
  useEffect(() => {
    document.body.dataset.state = gameState;
    document.body.dataset.character = selectedCharacter;
  }, [gameState, selectedCharacter]);

  // Auto-enable touch controls when viewport crosses mobile breakpoint
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1024) {
        setShowTouchControls(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleSelectCharacter = useCallback(
    (characterId: CharacterId) => {
      soundEngine.playSelect(characterId);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      multiplayerClient.joinWithIdentity(initialRoomId, characterId, nickname);
      document.body.dataset.state = 'playing';
      document.body.dataset.character = characterId;
      setSelectedCharacter(characterId);
      setRunNonce((n) => n + 1);
      setGameState('playing');
    },
    [initialRoomId, multiplayerClient, nickname],
  );

  const handleReturnToSelect = useCallback(() => {
    document.body.dataset.state = 'title';
    setGameState('title');
  }, []);

  const handleRestart = useCallback(() => {
    document.body.dataset.state = 'playing';
    setRunNonce((n) => n + 1);
    setGameState('playing');
  }, []);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      const next = prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev;
      document.body.dataset.state = next;
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleSendChat = useCallback(
    (text: string) => {
      multiplayerClient.sendChat(text);
    },
    [multiplayerClient],
  );

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <WorldCanvas
        gameState={gameState}
        selectedCharacter={selectedCharacter}
        runNonce={runNonce}
        multiplayerClient={multiplayerClient}
        mobileInputRef={mobileInputRef}
        onHudUpdate={setHud}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        onCameraDragged={() => setShowCameraDragHint(false)}
      />

      {gameState === 'title' && (
        <CharacterSelectScreen
          initialSelection={selectedCharacter}
          nickname={nickname}
          roomId={multiplayerSnapshot.roomId}
          connectionStatus={multiplayerSnapshot.status}
          onlineCount={Math.max(1, multiplayerSnapshot.players.length)}
          onNicknameChange={setNickname}
          onSelectCharacter={handleSelectCharacter}
        />
      )}

      <GameHud
        gameState={gameState}
        characterId={selectedCharacter}
        multiplayer={multiplayerSnapshot}
        liveToast={liveToast}
        muted={muted}
        showTouchControls={showTouchControls}
        showCameraDragHint={showCameraDragHint}
        onToggleTouchControls={() => setShowTouchControls((v) => !v)}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onRestart={handleRestart}
        onReturnToSelect={handleReturnToSelect}
        onSendChat={handleSendChat}
      />

      <MobileControls
        visible={gameState === 'playing' && showTouchControls}
        mobileInputRef={mobileInputRef}
        accentHex={CHARACTER_PROFILES[selectedCharacter].accentHex}
      />
    </div>
  );
}
