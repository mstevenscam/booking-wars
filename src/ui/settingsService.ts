/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Client Settings & Preferences Service
 * 
 * Provides unified, reactive settings persistence for client UI, audio, and visual pacing.
 * Persists to localStorage when available with safe in-memory fallback.
 */

export type CombatSpeed = 'extra_slow' | 'slow' | 'normal' | 'fast' | 'instant';

const VALID_COMBAT_SPEEDS: ReadonlySet<CombatSpeed> = new Set([
  'extra_slow',
  'slow',
  'normal',
  'fast',
  'instant',
]);

export interface BookingWarsSettings {
  sfxEnabled: boolean;
  ambientAudio: boolean;
  masterMuted: boolean;
  musicVolume: number;
  sfxVolume: number;
  screenShake: boolean;
  combatSpeed: CombatSpeed;
  handoffCurtain: boolean;
  foilShimmer: 'subtle' | 'vibrant' | 'off';
  storyVoiceVolume?: number;
  storyCaptions?: boolean;
  hasCompletedHowToPlay?: boolean;
}

export const DEFAULT_SETTINGS: BookingWarsSettings = {
  sfxEnabled: true,
  ambientAudio: false,
  masterMuted: false,
  musicVolume: 0.45,
  sfxVolume: 0.65,
  screenShake: true,
  combatSpeed: 'slow',
  handoffCurtain: true,
  foilShimmer: 'vibrant',
  storyVoiceVolume: 0.9,
  storyCaptions: true,
  hasCompletedHowToPlay: false,
};

/**
 * Normalizes any persisted or caller-supplied combatSpeed value safely,
 * preserving legacy values ('normal', 'fast', 'instant') and alias 'off'.
 */
export function normalizeCombatSpeed(
  raw: unknown,
  fallback: CombatSpeed = DEFAULT_SETTINGS.combatSpeed
): CombatSpeed {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (VALID_COMBAT_SPEEDS.has(trimmed as CombatSpeed)) {
    return trimmed as CombatSpeed;
  }
  if (trimmed === 'off') {
    return 'instant';
  }
  if (trimmed === 'extra-slow' || trimmed === 'extraslow' || trimmed === 'extra slow') {
    return 'extra_slow';
  }
  return fallback;
}

function clampUnitVolume(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

const SETTINGS_STORAGE_KEY = 'booking_wars_client_settings_v1';

class SettingsService {
  private settings: BookingWarsSettings;
  private listeners: ((settings: BookingWarsSettings) => void)[] = [];
  private isPersistent = false;

  constructor() {
    this.settings = { ...DEFAULT_SETTINGS };
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        this.isPersistent = true;
        const raw = globalThis.localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            this.settings = {
              ...DEFAULT_SETTINGS,
              ...parsed,
              combatSpeed: normalizeCombatSpeed(parsed.combatSpeed, DEFAULT_SETTINGS.combatSpeed),
              masterMuted: typeof parsed.masterMuted === 'boolean' ? parsed.masterMuted : DEFAULT_SETTINGS.masterMuted,
              musicVolume: clampUnitVolume(parsed.musicVolume, DEFAULT_SETTINGS.musicVolume),
              sfxVolume: clampUnitVolume(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
              storyVoiceVolume: clampUnitVolume(parsed.storyVoiceVolume, 0.9),
              storyCaptions: typeof parsed.storyCaptions === 'boolean' ? parsed.storyCaptions : true,
              hasCompletedHowToPlay:
                typeof parsed.hasCompletedHowToPlay === 'boolean'
                  ? parsed.hasCompletedHowToPlay
                  : DEFAULT_SETTINGS.hasCompletedHowToPlay,
            };
          }
        }
      }
    } catch {
      this.isPersistent = false;
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  private saveToStorage(): void {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        globalThis.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // Ignore quota or disabled localStorage errors gracefully
    }
  }

  public getSettings(): BookingWarsSettings {
    return { ...this.settings };
  }

  public updateSettings(partial: Partial<BookingWarsSettings>): BookingWarsSettings {
    const merged: BookingWarsSettings = {
      ...this.settings,
      ...partial,
    };
    merged.combatSpeed = normalizeCombatSpeed(merged.combatSpeed, this.settings.combatSpeed);
    merged.musicVolume = clampUnitVolume(merged.musicVolume, this.settings.musicVolume);
    merged.sfxVolume = clampUnitVolume(merged.sfxVolume, this.settings.sfxVolume);
    merged.storyVoiceVolume = clampUnitVolume(merged.storyVoiceVolume, 0.9);
    merged.storyCaptions = typeof merged.storyCaptions === 'boolean' ? merged.storyCaptions : true;
    merged.hasCompletedHowToPlay =
      typeof merged.hasCompletedHowToPlay === 'boolean'
        ? merged.hasCompletedHowToPlay
        : Boolean(this.settings.hasCompletedHowToPlay);
    this.settings = merged;
    this.saveToStorage();
    this.notify();
    return this.getSettings();
  }

  public resetToDefaults(): BookingWarsSettings {
    this.settings = { ...DEFAULT_SETTINGS };
    this.saveToStorage();
    this.notify();
    return this.getSettings();
  }

  public subscribe(listener: (settings: BookingWarsSettings) => void): () => void {
    this.listeners.push(listener);
    listener(this.getSettings());
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify(): void {
    const snapshot = this.getSettings();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  public isStoragePersistent(): boolean {
    return this.isPersistent;
  }
}

export const settingsService = new SettingsService();
