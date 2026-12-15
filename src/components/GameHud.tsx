import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Gamepad2,
  Globe,
  Pause,
  Play,
  RefreshCw,
  Send,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MultiplayerSnapshot } from '../game/multiplayerClient';
import type { CharacterId, GameState } from '../game/types';
import { CHARACTER_PROFILES } from '../game/worldData';

interface GameHudProps {
  gameState: GameState;
  characterId: CharacterId;
  multiplayer: MultiplayerSnapshot;
  liveToast: string | null;
  muted: boolean;
  showTouchControls: boolean;
  showCameraDragHint: boolean;
  onToggleTouchControls: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnToSelect: () => void;
  onSendChat: (text: string) => void;
}

export function GameHud({
  gameState,
  characterId,
  multiplayer,
  liveToast,
  muted,
  showTouchControls,
  showCameraDragHint,
  onToggleTouchControls,
  onToggleMute,
  onTogglePause,
  onRestart,
  onReturnToSelect,
  onSendChat,
}: GameHudProps) {
  const [onlinePanelOpen, setOnlinePanelOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);

  if (gameState === 'title') return null;

  const profile = CHARACTER_PROFILES[characterId];
  const onlineCount = Math.max(1, multiplayer.players.length);

  const handleCopyInvite = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', multiplayer.roomId);
      url.searchParams.delete('autostart');
      await navigator.clipboard.writeText(url.toString());
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setCopiedInvite(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatText('');
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Perimeter Bar: Active Character & Utility Actions */}
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-1.5 sm:gap-2">
          {/* Right side in RTL: Active Character Badge (without timer or crystals) */}
          <div
            data-testid="character-badge"
            className="pointer-events-auto flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl border border-white/75 shadow-md min-w-0"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.92)' }}
          >
            <img
              src={profile.portraitSrc}
              alt={profile.nameAr}
              referrerPolicy="no-referrer"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl object-cover object-top border border-slate-200 shrink-0"
            />
            <div className="flex flex-col leading-tight min-w-0">
              <span className="font-display font-bold text-xs sm:text-sm text-slate-900 whitespace-nowrap truncate">
                {profile.nameAr}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-600 whitespace-nowrap truncate">
                {profile.titleAr}
              </span>
            </div>
          </div>

          {/* Left side in RTL: Compact Action Buttons (>= 44px touch targets) */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              data-testid="online-panel-toggle"
              aria-label="اللاعبون والدردشة"
              aria-expanded={onlinePanelOpen}
              onClick={(e) => {
                e.currentTarget.blur();
                setOnlinePanelOpen((v) => !v);
              }}
              className={`min-h-[44px] min-w-[44px] px-1.5 sm:px-3 rounded-xl border border-white/75 shadow-md flex items-center justify-center gap-1 sm:gap-1.5 font-display font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlinePanelOpen ? 'text-emerald-700' : 'text-slate-800 hover:bg-white'
              }`}
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.92)' }}
            >
              <Globe className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span className="tabular-nums" data-testid="hud-online-count">
                {onlineCount}
              </span>
              <span className="hidden sm:inline">أونلاين</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="تبديل الشخصية"
              onClick={(e) => {
                e.currentTarget.blur();
                onReturnToSelect();
              }}
              className="min-h-[44px] min-w-[44px] px-1.5 sm:px-3 rounded-xl border border-white/75 shadow-md flex items-center justify-center gap-1.5 text-slate-800 font-display font-bold text-xs sm:text-sm hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.92)' }}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">تبديل الشخصية</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={showTouchControls ? 'إخفاء أزرار اللمس' : 'إظهار أزرار اللمس'}
              aria-pressed={showTouchControls}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouchControls();
              }}
              className={`hidden sm:flex min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-white/75 shadow-md items-center justify-center transition-colors cursor-pointer ${
                showTouchControls ? 'text-sky-700' : 'text-slate-700'
              }`}
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.92)' }}
            >
              <Gamepad2 className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-white/75 shadow-md flex items-center justify-center text-slate-800 hover:bg-white transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.92)' }}
            >
              {muted ? <VolumeX className="w-5 h-5" aria-hidden="true" /> : <Volume2 className="w-5 h-5" aria-hidden="true" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="إيقاف مؤقت"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-white/75 shadow-md flex items-center justify-center text-slate-800 hover:bg-white transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.92)' }}
            >
              <Pause className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Live Toast for Room Activity (joins / chat) */}
        {liveToast && !onlinePanelOpen && (
          <div className="flex justify-center pointer-events-none">
            <div
              data-testid="live-toast"
              className="px-3 py-1 rounded-xl text-xs font-bold text-white shadow-md game-hud-text-shadow"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.72)' }}
            >
              {liveToast}
            </div>
          </div>
        )}

        {/* Collapsible Online Players & Quick Chat Drawer */}
        {onlinePanelOpen && (
          <section
            data-testid="online-panel"
            aria-label="اللاعبون والدردشة"
            className="pointer-events-auto self-end w-full max-w-xs rounded-2xl bg-white border border-slate-200 shadow-xl p-3 flex flex-col gap-2.5 text-slate-800"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm text-slate-900 truncate">
                  غرفة: {multiplayer.roomId}
                </div>
                <div className="text-[11px] text-slate-500">
                  {multiplayer.status === 'connected'
                    ? `متصل · ${onlineCount} في الجزيرة`
                    : 'جاري إعادة الاتصال...'}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-display font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedInvite ? 'تم النسخ' : 'دعوة'}</span>
                </button>
                <button
                  type="button"
                  aria-label="إغلاق القائمة"
                  onClick={() => setOnlinePanelOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Players Roster */}
            <div className="max-h-28 overflow-y-auto flex flex-col gap-1">
              {multiplayer.players.map((p) => {
                const isSelf = p.id === multiplayer.localPlayerId;
                const charInfo = CHARACTER_PROFILES[p.characterId];
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-slate-50 text-xs"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: charInfo.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="font-bold text-slate-800 truncate">{p.name}</span>
                      {isSelf && <span className="text-[10px] text-sky-600 font-bold">(أنت)</span>}
                    </div>
                    <span className="text-[11px] text-slate-500 font-medium shrink-0">
                      {charInfo.nameAr}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Chat Messages */}
            <div
              data-testid="chat-messages"
              className="h-28 overflow-y-auto rounded-xl bg-slate-50 border border-slate-100 p-2 flex flex-col gap-1 text-xs"
            >
              {multiplayer.chat.length === 0 ? (
                <p className="text-slate-400 text-center my-auto text-[11px]">
                  لا توجد رسائل بعد — ابدأ المحادثة!
                </p>
              ) : (
                multiplayer.chat.slice(-12).map((m) => (
                  <div key={m.id} className="leading-snug break-words">
                    <span className="font-bold text-slate-900">{m.playerName}: </span>
                    <span className="text-slate-700">{m.text}</span>
                  </div>
                ))
              )}
            </div>

            {/* Chat Form */}
            <form onSubmit={handleChatSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="chat-input"
                maxLength={80}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.currentTarget.blur();
                    setOnlinePanelOpen(false);
                  }
                }}
                placeholder="اكتب رسالة..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-2 focus:outline-sky-500"
              />
              <button
                type="submit"
                data-testid="chat-submit"
                aria-label="إرسال"
                className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white flex items-center justify-center cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </section>
        )}
      </div>

      {/* Subtle Bottom Hint (hidden when mobile touch controls are active so center/bottom stays clean) */}
      {gameState === 'playing' && (
        <div className="flex justify-center pointer-events-none">
          {!showTouchControls ? (
            <p
              className="px-3 py-1 rounded-lg text-xs text-white/95 game-hud-text-shadow"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.42)' }}
            >
              التحرك: WASD / الأسهم · القفز: Space · الكاميرا: اسحب بالماوس · إيقاف: Esc
            </p>
          ) : showCameraDragHint ? (
            <p
              className="px-3 py-1 rounded-lg text-[11px] text-white/95 game-hud-text-shadow mb-24"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.42)' }}
            >
              اسحب الشاشة لتدوير الكاميرا
            </p>
          ) : null}
        </div>
      )}

      {/* Pause Modal */}
      {gameState === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اللعبة متوقفة"
          className="fixed inset-0 z-30 pointer-events-auto flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.48)' }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 text-center">
            <h2 className="font-display text-2xl font-extrabold text-slate-900">استراحة قصيرة</h2>
            <p className="mt-1 text-sm text-slate-600">
              {profile.nameAr} · {profile.titleAr}
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>استئناف اللعب</span>
              </button>
              <button
                type="button"
                onClick={onReturnToSelect}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>تبديل الشخصية</span>
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>العودة لنقطة البداية</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
