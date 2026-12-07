/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Battlefield 3D Quality Manager
 *
 * Tiered performance scaling and automatic frame pacing governor:
 * - HIGH: Full antialiasing, high-resolution soft shadows (1024), full environments & interactive props.
 * - MEDIUM: Scaled shadow map (512), standard pixel ratio [1, 1], full environments.
 * - LOW: Shadows disabled, simplified lighting, props suspended to ensure stable 60 FPS on budget GPUs.
 */

export type QualityTier = 'HIGH' | 'MEDIUM' | 'LOW';

export interface QualityConfig {
  tier: QualityTier;
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  propsEnabled: boolean;
  fogDensity: number;
}

export const QUALITY_CONFIGS: Record<QualityTier, QualityConfig> = {
  HIGH: {
    tier: 'HIGH',
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 1024,
    propsEnabled: true,
    fogDensity: 1.0,
  },
  MEDIUM: {
    tier: 'MEDIUM',
    dpr: [1, 1],
    shadows: true,
    shadowMapSize: 512,
    propsEnabled: true,
    fogDensity: 0.8,
  },
  LOW: {
    tier: 'LOW',
    dpr: [1, 1],
    shadows: false,
    shadowMapSize: 256,
    propsEnabled: false,
    fogDensity: 0.5,
  },
};

export class QualityManager {
  private currentTier: QualityTier = 'HIGH';
  private consecutiveSlowFrames = 0;
  private consecutiveFastFrames = 0;
  private hasSteppedDown = false;
  private listeners: Array<(config: QualityConfig) => void> = [];

  constructor(initialTier: QualityTier = 'HIGH') {
    this.currentTier = initialTier;
  }

  public getConfig(): QualityConfig {
    return QUALITY_CONFIGS[this.currentTier];
  }

  public setTier(tier: QualityTier): void {
    if (this.currentTier !== tier) {
      this.currentTier = tier;
      this.notifyListeners();
    }
  }

  public reset(tier: QualityTier = 'HIGH'): void {
    this.hasSteppedDown = false;
    this.consecutiveSlowFrames = 0;
    this.consecutiveFastFrames = 0;
    this.setTier(tier);
  }

  public getTier(): QualityTier {
    return this.currentTier;
  }

  /**
   * Evaluates frame delta in milliseconds and adapts tier if necessary.
   * Frame budget for 60 FPS is 16.66ms. Delta > 25ms (< 40 FPS) indicates stutter.
   * Once a tier steps down during a match, auto-step-up is locked out to prevent
   * 3-second step-up/step-down thrashing unless explicitly reset via reset().
   */
  public reportFrameDelta(deltaMs: number): void {
    if (deltaMs > 25.0) {
      this.consecutiveSlowFrames++;
      this.consecutiveFastFrames = 0;

      // 8 consecutive slow frames triggers graceful one-way degradation per match
      if (this.consecutiveSlowFrames >= 8) {
        if (this.currentTier === 'HIGH') {
          this.hasSteppedDown = true;
          this.setTier('MEDIUM');
        } else if (this.currentTier === 'MEDIUM') {
          this.hasSteppedDown = true;
          this.setTier('LOW');
        }
        this.consecutiveSlowFrames = 0;
      }
    } else if (deltaMs < 17.5 && !this.hasSteppedDown) {
      this.consecutiveFastFrames++;
      this.consecutiveSlowFrames = 0;

      // 180 consecutive smooth frames (3 seconds at 60 FPS) allows stepping up only if no step-down occurred
      if (this.consecutiveFastFrames >= 180) {
        if (this.currentTier === 'LOW') {
          this.setTier('MEDIUM');
        } else if (this.currentTier === 'MEDIUM') {
          this.setTier('HIGH');
        }
        this.consecutiveFastFrames = 0;
      }
    }
  }

  public subscribe(listener: (config: QualityConfig) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    const config = this.getConfig();
    for (const listener of this.listeners) {
      listener(config);
    }
  }
}

export const defaultQualityManager = new QualityManager('HIGH');
