import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { ComicPlayer, ComicSnapshot, ComicAudioLike } from './comicPlayer';
import type { ComicScene } from './comicSchema';
import { settingsService, BookingWarsSettings } from '../../settingsService';
import { audioManager } from '../../audio/audioManager';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';

export interface ComicStoryModalPlayerProps {
  scene: ComicScene;
  /** Begin playback on mount (use only when opened by direct user gesture). */
  autoStart?: boolean;
  /** Called when the user continues / skips to the encounter roster. */
  onFinish: () => void;
  /** Optional handler to jump straight to Deck Builder after the story animation ends. */
  onOpenDeckBuilder?: () => void;
  createAudio?: ((src: string) => ComicAudioLike) | null;
}

function usePlayer(props: ComicStoryModalPlayerProps): ComicPlayer {
  const { scene, createAudio } = props;
  const settings = settingsService.getSettings();
  const ref = useRef<ComicPlayer | null>(null);
  if (!ref.current) {
    ref.current = new ComicPlayer({
      scene,
      speed: settings.combatSpeed,
      volume: settings.storyVoiceVolume ?? 0.9,
      captions: settings.storyCaptions ?? true,
      muted: settings.masterMuted,
      createAudio,
      onVoiceDuck: (active) => audioManager.setVoiceDucking(active),
    });
  }
  return ref.current;
}

export const ComicStoryModalPlayer: React.FC<ComicStoryModalPlayerProps> = (props) => {
  const { scene, autoStart = false, onFinish, onOpenDeckBuilder } = props;
  const player = usePlayer(props);
  const [snap, setSnap] = useState<ComicSnapshot>(() => player.getSnapshot());

  useEffect(() => {
    const unsub = player.subscribe(() => setSnap(player.getSnapshot()));
    const unsubSettings = settingsService.subscribe((s: BookingWarsSettings) => {
      player.setSpeed(s.combatSpeed);
      player.setVolume(s.storyVoiceVolume ?? 0.9);
      player.setCaptions(s.storyCaptions ?? true);
    });
    let mq: MediaQueryList | null = null;
    const onMq = () => player.setReducedMotion(Boolean(mq?.matches));
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      player.setReducedMotion(mq.matches);
      mq.addEventListener?.('change', onMq);
    }
    if (autoStart) player.play();
    return () => {
      unsub();
      unsubSettings();
      mq?.removeEventListener?.('change', onMq);
      player.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  const panel = scene.panels[snap.panelIndex];
  const panelMotionMs = useMemo(() => {
    const factorMs = scene.beats
      .filter((b) => b.panelId === panel.id)
      .reduce((m, b) => Math.max(m, b.motionMs), 0);
    return factorMs;
  }, [scene, panel.id]);
  const speedScale = snap.beat.motionMs > 0 ? snap.motionMs / snap.beat.motionMs : 1;
  const durMs = snap.staticMotion ? 0 : Math.round(panelMotionMs * speedScale);
  const cam = panel.camera;
  const beat = snap.beat;
  const isBalloon = beat.kind === 'BALLOON';
  const side = beat.side ?? 'CENTER';
  const anchorSide =
    beat.anchor ?? (side === 'LEFT' ? 'TOP_LEFT' : side === 'RIGHT' ? 'TOP_RIGHT' : 'TOP_CENTER');
  const speaker = beat.speakerName ?? (isBalloon ? '' : 'Narrator');
  const audioUnavailable = !beat.audioSrc || snap.audioStatus === 'failed';
  const showWrittenText = snap.captionsEnabled || audioUnavailable;
  const playing = snap.status === 'playing';
  const complete = snap.status === 'complete';

  const camStyle = {
    '--cam-fs': String(cam.fromScale),
    '--cam-ts': String(cam.toScale),
    '--cam-fx': `${cam.fromX}%`,
    '--cam-tx': `${cam.toX}%`,
    '--cam-fy': `${cam.fromY}%`,
    '--cam-ty': `${cam.toY}%`,
    '--cam-dur': `${durMs}ms`,
    ...(snap.staticMotion
      ? { transform: `translate(${cam.toX}%, ${cam.toY}%) scale(${cam.toScale})` }
      : {}),
  } as React.CSSProperties;

  const btn =
    'px-2 py-0.5 rounded-md border border-slate-600 bg-slate-900/85 text-[11px] font-bold text-slate-100 hover:border-amber-400/70 cursor-pointer';

  return (
    <div
      className="comic-player space-y-1.5"
      data-testid="comic-story-player"
      data-scene-id={scene.id}
      data-status={snap.status}
      data-beat-id={beat.id}
      data-panel-id={panel.id}
      data-static-motion={snap.staticMotion ? 'true' : 'false'}
      data-audio-status={snap.audioStatus}
    >
      <div className="comic-stage relative overflow-hidden rounded-xl border border-[#d4af37]/50 bg-[#080c14] aspect-[16/9] w-full max-h-[42vh] shadow-lg">
        <div
          key={`${panel.id}-${snap.replayNonce}`}
          className={`comic-panel-layer absolute inset-0 comic-entrance-${panel.entrance.toLowerCase()}${
            snap.staticMotion ? ' comic-static' : ''
          }`}
          data-testid="comic-panel"
        >
          <div
            className={snap.staticMotion ? 'absolute inset-0' : 'absolute inset-0 comic-camera'}
            style={camStyle}
          >
            <div className={snap.staticMotion ? 'absolute inset-0' : 'absolute inset-0 comic-breathe'}>
              {panel.imageSrc ? (
                <img
                  src={resolvePublicAssetUrl(panel.imageSrc)}
                  alt={panel.alt}
                  draggable={false}
                  className={`w-full h-full object-cover select-none${
                    panel.objectPosition ? '' : ' object-center'
                  }`}
                  style={panel.objectPosition ? { objectPosition: panel.objectPosition } : undefined}
                />
              ) : (
                <div
                  role="img"
                  aria-label={panel.alt}
                  className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-[#1c160c]"
                />
              )}
            </div>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 to-transparent pointer-events-none"
        />

        {panel.characterInset && (
          <div
            key={`inset-${panel.id}-${snap.replayNonce}`}
            data-testid="comic-character-inset"
            data-inset-side={panel.characterInset.side}
            className={`absolute bottom-3 ${
              panel.characterInset.side === 'LEFT' ? 'left-3' : 'right-3'
            } z-10 w-[26%] max-w-[168px] aspect-[3/4] rounded-lg border-2 border-[#d4af37]/85 bg-[#14100a]/95 shadow-[0_10px_26px_rgba(0,0,0,0.78)] ring-1 ring-black/80 overflow-hidden pointer-events-none ${
              snap.staticMotion
                ? ''
                : panel.characterInset.side === 'LEFT'
                  ? 'comic-inset-enter-left'
                  : 'comic-inset-enter-right'
            }`}
          >
            <div className={snap.staticMotion ? 'w-full h-full' : 'w-full h-full comic-inset-breathe'}>
              <img
                src={resolvePublicAssetUrl(panel.characterInset.src)}
                alt={panel.characterInset.alt}
                draggable={false}
                className="w-full h-full object-cover select-none"
                style={{ objectPosition: panel.characterInset.objectPosition ?? '50% 20%' }}
              />
            </div>
            {panel.characterInset.label && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#120e08]/95 via-[#1c160c]/85 to-transparent px-2 pt-3 pb-1 text-center">
                <span className="block truncate text-[10px] font-black uppercase tracking-wider text-[#f3d678]">
                  {panel.characterInset.label}
                </span>
              </div>
            )}
          </div>
        )}

        {isBalloon && showWrittenText && (
          <div
            key={`${beat.id}-${snap.replayNonce}`}
            data-testid="comic-balloon"
            data-side={side}
            data-anchor={anchorSide}
            data-speaker-id={beat.speakerId ?? ''}
            className={`comic-balloon absolute top-3 z-20 ${
              anchorSide === 'TOP_LEFT' ? 'left-3' : anchorSide === 'TOP_RIGHT' ? 'right-3' : 'left-1/2 -translate-x-1/2'
            } max-w-[52%] ${snap.staticMotion ? '' : 'comic-balloon-pop'}`}
          >
            <div className="relative rounded-2xl border-2 border-slate-900 bg-[#fffaf0] px-3.5 py-2.5 shadow-xl text-slate-900">
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-800 mb-0.5">
                {speaker}
              </div>
              <p className="text-xs sm:text-[13px] leading-snug font-semibold">{beat.text}</p>
              <svg
                data-testid="comic-balloon-tail"
                data-tail={side}
                aria-hidden="true"
                width="34"
                height="22"
                viewBox="0 0 34 22"
                className={`absolute -bottom-[20px] ${side === 'LEFT' ? 'left-6' : side === 'RIGHT' ? 'right-6' : 'left-1/2 -translate-x-1/2'}`}
                style={side === 'RIGHT' ? { transform: 'scaleX(-1)' } : undefined}
              >
                <path d="M2 0 L30 0 L6 21 Z" fill="#fffaf0" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
                <path d="M4 0 L28 0" stroke="#fffaf0" strokeWidth="3.5" />
              </svg>
            </div>
          </div>
        )}

        {!isBalloon && showWrittenText && (
          <div
            key={`${beat.id}-${snap.replayNonce}`}
            data-testid="comic-caption"
            className={`absolute ${
              panel.characterInset
                ? panel.characterInset.side === 'LEFT'
                  ? 'left-[30%] right-3'
                  : 'left-3 right-[30%]'
                : 'left-3 right-3'
            } bottom-3 z-20 rounded-md border border-[#d4af37]/70 bg-[#1c160c]/90 px-3.5 py-2 text-slate-100 ${
              snap.staticMotion ? '' : 'comic-caption-in'
            } ${beat.kind === 'REACTION' ? 'italic' : ''}`}
          >
            <div className="text-[10px] font-black uppercase tracking-wider text-[#f3d678] mb-0.5">
              {speaker}
            </div>
            <p className="text-xs sm:text-[13px] leading-snug">{beat.text}</p>
          </div>
        )}

        <div className="sr-only" role="status" aria-live="polite" data-testid="comic-sr-text">
          {speaker ? `${speaker}: ` : ''}
          {beat.text}
        </div>

        <div className="absolute top-2 right-2 z-30 flex items-center gap-1.5 pointer-events-none">
          {!beat.audioSrc && beat.kind !== 'REACTION' && (
            <span
              data-testid="comic-text-only-badge"
              className="text-[9px] font-bold uppercase tracking-wider text-amber-200/90 bg-slate-950/75 border border-amber-500/40 rounded px-1.5 py-0.5"
            >
              Audio Pending
            </span>
          )}
          <span className="text-[10px] font-mono text-slate-300/80 bg-black/50 rounded px-1.5 py-0.5">
            {snap.beatIndex + 1}/{scene.beats.length}
          </span>
        </div>
        {snap.audioStatus === 'blocked' && (
          <div
            data-testid="comic-audio-blocked"
            className="absolute top-2 left-2 text-[10px] bg-amber-950/90 border border-amber-500/60 text-amber-200 rounded px-1.5 py-0.5"
          >
            Audio blocked — press Play for sound
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5" data-testid="comic-controls">
        {!complete && (
          <button
            type="button"
            className={btn}
            data-testid="comic-play-pause-btn"
            onClick={() => (playing ? player.pause() : player.play())}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
        )}
        <button type="button" className={btn} data-testid="comic-prev-btn" disabled={snap.beatIndex === 0 && !complete} onClick={() => player.previous()}>
          Back
        </button>
        {!complete && (
          <button type="button" className={btn} data-testid="comic-skip-dialogue-btn" onClick={() => player.next()}>
            {snap.isLastBeat ? 'Finish' : 'Skip Dialogue'}
          </button>
        )}
        <button type="button" className={btn} data-testid="comic-replay-btn" onClick={() => player.replay(true)}>
          Replay Scene
        </button>
        <button
          type="button"
          className={btn}
          data-testid="comic-mute-btn"
          aria-pressed={snap.muted}
          onClick={() => player.toggleMute()}
        >
          {snap.muted ? 'Unmute' : 'Mute'}
        </button>
        <button
          type="button"
          className={btn}
          data-testid="comic-captions-btn"
          aria-pressed={snap.captionsEnabled}
          onClick={() => settingsService.updateSettings({ storyCaptions: !snap.captionsEnabled })}
        >
          Captions {snap.captionsEnabled ? 'On' : 'Off'}
        </button>
        <span className="flex-1" />
        {!complete && (
          <button
            type="button"
            className={btn}
            data-testid="comic-skip-cinematic-btn"
            onClick={() => {
              player.skipCinematic();
              onFinish();
            }}
          >
            Skip Cinematic
          </button>
        )}
        {complete && onOpenDeckBuilder && (
          <button
            type="button"
            data-testid="comic-deck-builder-btn"
            className={`${btn} inline-flex items-center gap-1 border-[#d4af37]/60 bg-[#1c160c]/90 text-amber-100 hover:border-amber-300`}
            onClick={() => {
              player.dispose();
              onOpenDeckBuilder();
            }}
          >
            <Layers className="w-3 h-3 text-[#d4af37]" aria-hidden="true" />
            <span>Deck Builder</span>
          </button>
        )}
        <button
          type="button"
          data-testid="comic-continue-btn"
          className={`${btn} ${complete ? 'border-amber-400 bg-amber-500/20 text-amber-100' : ''}`}
          onClick={() => {
            player.continueToEncounter();
            onFinish();
          }}
        >
          Continue to Encounter
        </button>
      </div>
    </div>
  );
};
