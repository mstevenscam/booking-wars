/**
 * BOOKING WARS — Story Mode Framework Barrel (Stage 1 Foundation)
 */

import { OFFICIAL_SET_1_CARDS } from '../officialSet1';
import { campaignRegistry } from './campaignRegistry';
import { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from './campaigns/fall-of-the-booking-centre/campaign';

export * from './schema';
export * from './validator';
export * from './storyProgressService';
export * from './storyAssetResolver';
export * from './storyUx2Assets';
export * from './campaignRegistry';
export * from './storyProgression';
export * from './storyRandomProgression';
export * from './storyCardAvailability';
export * from './storyDeckResolver';
export * from './storyMatchLauncher';
export * from './storySessionOrchestrator';
export { BLANK_CAMPAIGN_TEMPLATE } from './campaigns/_template/campaign.template';
export { FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN } from './campaigns/fall-of-the-booking-centre/campaign';

export function registerBuiltInCampaigns(): void {
  if (!campaignRegistry.getById(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id)) {
    campaignRegistry.register(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN, {
      cardCatalog: OFFICIAL_SET_1_CARDS,
    });
  }
}

registerBuiltInCampaigns();
