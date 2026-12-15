import { useEffect, useState } from 'react';
import type { ConnectionStatus } from '../game/multiplayerClient';
import type { CharacterId } from '../game/types';
import { CHARACTER_PROFILES } from '../game/worldData';

interface CharacterSelectScreenProps {
  initialSelection: CharacterId;
  nickname: string;
  roomId: string;
  connectionStatus: ConnectionStatus;
  onlineCount: number;
  onNicknameChange: (value: string) => void;
  onSelectCharacter: (characterId: CharacterId) => void;
}

export function CharacterSelectScreen({
  initialSelection,
  nickname,
  roomId,
  connectionStatus,
  onlineCount,
  onNicknameChange,
  onSelectCharacter,
}: CharacterSelectScreenProps) {
  const [focusedChar, setFocusedChar] = useState<CharacterId>(initialSelection);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') {
        setFocusedChar((prev) => (prev === 'girl' ? 'boy' : 'girl'));
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onSelectCharacter(focusedChar);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedChar, onSelectCharacter]);

  const characters: CharacterId[] = ['girl', 'boy'];
  const statusLabel =
    connectionStatus === 'connected'
      ? onlineCount > 1
        ? `متصل أونلاين · الغرفة ${roomId} · ${onlineCount} لاعبين`
        : `متصل أونلاين · الغرفة ${roomId}`
      : 'جاري الاتصال بالسيرفر...';

  return (
    <main
      className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-3 sm:py-6 pointer-events-auto overflow-y-auto"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.24)' }}
    >
      {/* Top World Title Lockup with Custom Inline SVG Crest & Online Room Status */}
      <header className="flex flex-col items-center text-center mt-0.5 sm:mt-1">
        <div
          className="flex items-center gap-2.5 px-4 py-1.5 rounded-2xl shadow-md border border-white/60"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.94)' }}
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <circle cx="16" cy="16" r="14" fill="#fff1f2" stroke="#e11d48" strokeWidth="1.8" />
            <path
              d="M16 6C17.8 10 20.5 11.8 24 12.5C20.5 13.8 18.2 16 16 20C13.8 16 11.5 13.8 8 12.5C11.5 11.8 14.2 10 16 6Z"
              fill="#fb7185"
              stroke="#be123c"
              strokeWidth="1.2"
            />
            <path
              d="M10 23C13.5 21.5 18.5 21.5 22 23"
              stroke="#0284c7"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight whitespace-nowrap">
            جزيرة النسيم
          </h1>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
          <p
            className="px-3 py-1 rounded-lg text-[11px] sm:text-sm font-medium text-white game-hud-text-shadow"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.48)' }}
          >
            اختر بطاقتك للدخول إلى العالم الأونلاين
          </p>
          <span
            data-testid="online-status-badge"
            className="px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold text-emerald-100 game-hud-text-shadow"
            style={{ backgroundColor: 'rgba(6, 78, 59, 0.72)' }}
          >
            {statusLabel}
          </span>
        </div>

        {/* Optional Nickname Input */}
        <div className="mt-2 w-full max-w-xs">
          <label htmlFor="player-nickname" className="sr-only">
            اسم اللاعب
          </label>
          <input
            id="player-nickname"
            data-testid="nickname-input"
            type="text"
            maxLength={16}
            value={nickname}
            onChange={(e) => onNicknameChange(e.target.value)}
            placeholder="اكتب اسمك ليظهر للاعبين (اختياري)"
            className="w-full px-3 py-1.5 rounded-xl bg-white/95 border border-white/80 shadow-sm text-center text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-sky-500"
          />
        </div>
      </header>

      {/* Two Anime Character Selection Cards */}
      <section
        aria-label="اختيار الشخصية"
        className="w-full max-w-2xl my-auto py-2.5 grid grid-cols-2 gap-3 sm:gap-6 items-stretch"
      >
        {characters.map((id, index) => {
          const profile = CHARACTER_PROFILES[id];
          const isFocused = focusedChar === id;
          const isGirl = id === 'girl';
          const imgFailed = Boolean(failedImages[id]);

          return (
            <article
              key={id}
              data-testid={`character-card-${id}`}
              onMouseEnter={() => setFocusedChar(id)}
              className={`relative flex flex-col rounded-2xl overflow-hidden transition-transform duration-200 shadow-xl border-2 ${
                isFocused
                  ? isGirl
                    ? 'border-rose-500 -translate-y-1'
                    : 'border-sky-500 -translate-y-1'
                  : 'border-white/80'
              }`}
              style={{ backgroundColor: '#ffffff' }}
            >
              {/* Anime Character Portrait */}
              <div
                className={`relative w-full aspect-[3/4] max-h-[225px] sm:max-h-[320px] overflow-hidden ${
                  isGirl
                    ? 'bg-gradient-to-b from-rose-100 via-pink-50 to-amber-50'
                    : 'bg-gradient-to-b from-sky-100 via-cyan-50 to-slate-100'
                }`}
              >
                {!imgFailed ? (
                  <img
                    src={profile.portraitSrc}
                    alt={`${profile.nameAr} - ${profile.titleAr}`}
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, [id]: true }))}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                    <svg width="56" height="56" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                      <circle
                        cx="24"
                        cy="24"
                        r="20"
                        fill={isGirl ? '#fda4af' : '#7dd3fc'}
                        stroke={profile.accentHex}
                        strokeWidth="2.5"
                      />
                      <circle cx="18" cy="22" r="2.5" fill="#1e293b" />
                      <circle cx="30" cy="22" r="2.5" fill="#1e293b" />
                      <path
                        d="M19 30C21.5 32.5 26.5 32.5 29 30"
                        stroke="#1e293b"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="mt-2 font-display font-bold text-slate-800">
                      {profile.nameAr}
                    </span>
                  </div>
                )}

                {/* Subtle bottom contrast gradient scrim */}
                <div
                  className="absolute inset-x-0 bottom-0 h-16 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(15, 23, 42, 0.72), rgba(15, 23, 42, 0))',
                  }}
                />
                <div className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-baseline justify-between gap-2 text-white">
                  <span className="font-display text-lg sm:text-2xl font-extrabold leading-none">
                    {profile.nameAr}
                  </span>
                  <span className="text-[11px] sm:text-xs font-medium text-white/90 whitespace-nowrap">
                    {isGirl ? 'شخصية بنت' : 'شخصية ولد'}
                  </span>
                </div>
              </div>

              {/* Card Body & Single Primary CTA */}
              <div className="p-2.5 sm:p-4 flex flex-col justify-between gap-2 flex-1 bg-white">
                <div className="text-[11px] sm:text-sm text-slate-600 flex items-center gap-1 whitespace-nowrap overflow-hidden">
                  <span className="font-semibold text-slate-800 truncate">{profile.titleAr}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{isGirl ? 'سريعة وخفيفة' : 'قفزة عالية'}</span>
                </div>

                <button
                  type="button"
                  data-start={index === 0 ? 'true' : undefined}
                  data-character={id}
                  onClick={() => onSelectCharacter(id)}
                  className={`w-full min-h-[44px] py-2 px-2.5 sm:px-3 rounded-xl font-display font-bold text-xs sm:text-base text-white transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 whitespace-nowrap cursor-pointer ${
                    isGirl
                      ? 'bg-rose-600 hover:bg-rose-500 focus-visible:outline-rose-600'
                      : 'bg-sky-600 hover:bg-sky-500 focus-visible:outline-sky-600'
                  }`}
                >
                  {isGirl ? 'اختيار ساكورا' : 'اختيار رين'}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Clean Single-Line Control Hint */}
      <footer className="text-center pb-0.5">
        <p
          className="px-3 py-1 rounded-lg text-[11px] sm:text-xs text-white/95 game-hud-text-shadow"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
        >
          التحرك: WASD أو عصا اللمس · القفز: Space أو زر القفز · الكاميرا: اسحب الشاشة
        </p>
      </footer>
    </main>
  );
}
