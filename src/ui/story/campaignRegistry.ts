/**
 * BOOKING WARS — Reusable Story Campaign Registry (Stage 1 Foundation)
 */

import type { CampaignDefinition } from './schema';
import {
  CampaignValidationOptions,
  CampaignValidationResult,
  validateCampaignDefinition,
} from './validator';

export interface CampaignRegistrationResult {
  registered: boolean;
  validation: CampaignValidationResult;
}

export class CampaignRegistry {
  private campaigns = new Map<string, CampaignDefinition>();

  public register(
    campaign: CampaignDefinition,
    options: CampaignValidationOptions = {}
  ): CampaignRegistrationResult {
    const validation = validateCampaignDefinition(campaign, options);
    if (!validation.valid) {
      return { registered: false, validation };
    }
    if (this.campaigns.has(campaign.id)) {
      return {
        registered: false,
        validation: {
          valid: false,
          catalogVerified: validation.catalogVerified,
          completeness: validation.completeness,
          errors: [`Campaign with id "${campaign.id}" is already registered.`],
          warnings: validation.warnings,
        },
      };
    }
    this.campaigns.set(campaign.id, campaign);
    return { registered: true, validation };
  }

  public getById(campaignId: string): CampaignDefinition | undefined {
    return this.campaigns.get(campaignId);
  }

  public listAll(): CampaignDefinition[] {
    return Array.from(this.campaigns.values()).sort(
      (a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)
    );
  }

  public has(campaignId: string): boolean {
    return this.campaigns.has(campaignId);
  }

  public unregister(campaignId: string): boolean {
    return this.campaigns.delete(campaignId);
  }

  public clear(): void {
    this.campaigns.clear();
  }
}

export const campaignRegistry = new CampaignRegistry();
