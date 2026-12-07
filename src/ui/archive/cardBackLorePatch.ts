/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Reversible Card-Back Archive Lore Patch Utility
 *
 * Updates ONLY `PlayableCardDefinition.flavor` (Booking Centre Archive Lore)
 * on the 45 approved imported cards whose paired physical card backs were
 * transcribed and summarized. Snapshots every touched card's original
 * `flavor` and `updatedAt` in localStorage prior to mutation so all changes
 * can be cleanly undone at any time.
 *
 * Original card scans, artwork crops, stats, abilities, keywords, and
 * saved decks are NEVER modified.
 */

import { PlayableCardDefinition } from './types';
import { archiveStorage } from './storage';

export const CARD_BACK_LORE_UNDO_STORAGE_KEY = 'bw_card_back_lore_undo_v1';

export interface CardBackLoreEntry {
  playableCardId: string;
  archiveId: string;
  displayName: string;
  lore: string;
}

export interface CardBackLoreUndoEntry {
  playableCardId: string;
  displayName: string;
  previousFlavor: string;
  previousUpdatedAt: string;
}

export interface CardBackLoreUndoSnapshot {
  version: 1;
  appliedAt: string;
  entries: CardBackLoreUndoEntry[];
}

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PlayableCardStorageLike {
  getAllPlayableCards(): Promise<PlayableCardDefinition[]>;
  savePlayableCard(card: PlayableCardDefinition): Promise<void>;
}

export const CARD_BACK_LORE_ENTRIES: readonly CardBackLoreEntry[] = [
  {
    playableCardId: 'play-1795453453096-7bzjy',
    archiveId: 'arc-gabyy-front-286e8eeb9d3f5528',
    displayName: 'GABYY FRONT',
    lore: 'Equal parts musically inclined Workstudy and suspected exotic spider importer, Gabriella scores every shift with an unstoppable soundtrack. When paired with Carrara, their combined "Gift of the Gab" has been known to distract entire departments for days.',
  },
  {
    playableCardId: 'play-1795453534288-9vxpa',
    archiveId: 'arc-hockeycard-wyatt-1023d1d67ef2efef',
    displayName: 'hockeycard WYATT',
    lore: 'A Lakeshore admin veteran with an uncanny knack for curating—or mysteriously disappearing—every poster in the Booking Centre. Just be careful with awkward dad jokes nearby, or Father Wickmen might get summoned into the shift.',
  },
  {
    playableCardId: 'play-1795453557382-dw0tg',
    archiveId: 'arc-lucia-front-be94d22b931d1727',
    displayName: 'LUCIA FRONT',
    lore: 'Armed with a blinding projection glare that can stop rival staff in their tracks, Lucia rules the counter—at least after sunrise. Anything scheduled before 8:00 a.m. is strictly a snooze-button emergency.',
  },
  {
    playableCardId: 'play-1795453571646-41vms',
    archiveId: 'arc-nicole-front-1bbf1927cc0621c1',
    displayName: 'NICOLE FRONT',
    lore: 'Post-it notes, scrap paper, and access agreements—nothing is safe from Nicole’s pen. Her whispered sketches and inky daydreams drift across the counter, quietly lifting morale on both sides of the Booking Centre.',
  },
  {
    playableCardId: 'play-1795454548024-2ijq0',
    archiveId: 'arc-ryann-front-0524b609d9534b03',
    displayName: 'RYANN WITCH',
    lore: 'Known across HAMS as the Scarlet Witch of the Booking Centre, Ryann knits enchanted sweaters for her teammates while disarming rivals with razor-sharp sarcasm—and an enviable collection of anime gear.',
  },
  {
    playableCardId: 'play-1795454636563-wslj8',
    archiveId: 'arc-toby-front-653df932c4bb2f98',
    displayName: 'TOBY FRONT',
    lore: '"NO, NO, NO, OH GOD NO." Just his presence drags the whole shift into slow motion—because everyone agrees too many Tobys can ruin the game.',
  },
  {
    playableCardId: 'play-1795460874897-n13ue',
    archiveId: 'arc-brain-front-7442ee57a037d547',
    displayName: 'BRAIN',
    lore: 'Proud owner of 27 hipster hats and master of the mysterious "Brea" incantation. Nobody knows how he does it, only that by the end of his shift, half the roster is somehow renamed "BREA."',
  },
  {
    playableCardId: 'play-1795454235573-ozan7',
    archiveId: 'arc-dre-front-3e6a22e688195909',
    displayName: 'DRE FRONT',
    lore: 'Like a glitch in the matrix, Dre appeared just long enough to rig every Booking Centre workstation with a hidden metallic CLANG—then vanished without a trace. Coworkers still flinch at sudden echoes, wondering if he’ll ever return to finish the job.',
  },
  {
    playableCardId: 'play-1795453549496-8xsez',
    archiveId: 'arc-jenna-dodman-front-0db246050f09dcea',
    displayName: 'JENNA DODMAN FRONT',
    lore: 'The silent assassin of the Lakeshore counter, Jenna slips onto the shift unnoticed before unleashing her signature Deathly Giggle—an unstoppable crescendo of laughter that drains coworkers of energy with a smile.',
  },
  {
    playableCardId: 'play-1795454412728-nmrtl',
    archiveId: 'arc-jon-front-8802f20997ffae20',
    displayName: 'JON FRONT',
    lore: 'Bound by the strict "One Operator Policy," Jon and Vicky can never occupy the same shift—no hard feelings. A run-and-gun freelancer with serious mobility, though rumours say he’ll switch teams mid-shift for a better day rate.',
  },
  {
    playableCardId: 'play-1795454387772-gk001',
    archiveId: 'arc-griff-front-ca543011128d866a',
    displayName: 'GRIFF FRONT',
    lore: 'Belly rubs and pets: infinite. Armed with pure canine distraction, Griffin disarms rival staff simply by being the undisputed goodest boy in the Booking Centre.',
  },
  {
    playableCardId: 'play-1795454133130-wu0kd',
    archiveId: 'arc-darik-front-c5e6f8e31053bede',
    displayName: 'DARIK CHAOS',
    lore: 'Ready to storm the counter at any moment and claim every Marvel, DC, and collectible item in sight for his personal stash. Once Darik goes live, the stream clock starts ticking—ready or not, subscribers or none.',
  },
  {
    playableCardId: 'play-1795454172685-sn10l',
    archiveId: 'arc-distruption-front-aa4fe6eb768d563b',
    displayName: 'AUDIO DISTRUPTION',
    lore: 'Nothing ruins a shift faster than bad audio—boom slaps, crackle, static, and endless room hum. When this curse hits the soundstage, every audio setup goes straight to ADR and Foley.',
  },
  {
    playableCardId: 'play-1795454202018-1hm0y',
    archiveId: 'arc-doodle-front-64f0ebc725c9c50d',
    displayName: 'DOODLE FRONT',
    lore: 'A forgotten sketch left behind on the counter—a tiny burst of whimsy hiding in plain sight. Collect enough of them and the entire staff locks up the Booking Centre to celebrate over spicy wings.',
  },
  {
    playableCardId: 'play-1795453360381-7b6y6',
    archiveId: 'arc-aiden-front-b2cba425586de2b6',
    displayName: 'AIDEN FRONT',
    lore: 'A Lakeshore comic-book authority who stands firm with Marvel knowledge, strikes hard with Batman trivia, and shrugs off Spoiler Warnings without flinching.',
  },
  {
    playableCardId: 'play-1795453370133-9r0vr',
    archiveId: 'arc-alex-front-b2ae6279a6f1e6e0',
    displayName: 'ALEX FRONT',
    lore: 'Certified Limited-Edition Humber DJ Memorabilia—featuring a 100% authentic signature (signed by Matt O). When Oleksii drops beats on the counter, every prank and bad audio cue gets shut down on the spot.',
  },
  {
    playableCardId: 'play-1795453380094-b5222',
    archiveId: 'arc-ali-front-dde91be0e3d27354',
    displayName: 'ALI FRONT',
    lore: 'Four hours of sleep, six beef patties, and a trunk full of C-stands—just an average Tuesday for this high-energy Lakeshore legend. Mention John Marsonet at your own risk, unless you want Ali sprinting off mid-shift for more foam core.',
  },
  {
    playableCardId: 'play-1795453390260-v1zvf',
    archiveId: 'arc-andrew-front-dfd009671dbcb45c',
    displayName: 'ANDREW FRONT',
    lore: 'Fuel this special-edition Lakeshore Viking with a proper chili dog and his trusty horned helmet, and he’ll sweep the entire Booking Centre counter clear in the name of Odin.',
  },
  {
    playableCardId: 'play-1795453400570-50pbv',
    archiveId: 'arc-anthong-estridge-front-3667e9a7753ca615',
    displayName: 'ANTHONG ESTRIDGE FRONT',
    lore: 'An anime-inspired Workstudy who leaves coworkers thoroughly baffled while riffing endlessly on movies and cinema lore—especially when an Anime Light Meter is anywhere within reach of Matt or Vicky.',
  },
  {
    playableCardId: 'play-1795453408635-f4zzd',
    archiveId: 'arc-carrara-front-cf3b1ad494d936cf',
    displayName: 'CARRARA FRONT',
    lore: 'A true Booking Centre local who knows every inch of the counter—just don’t bring up U2 (Taylor Swift, on the other hand, is always welcome). Once her legendary "Gift of the Gab" gets rolling, rival staff forget which side they’re even working for.',
  },
  {
    playableCardId: 'play-1795453417060-eufj1',
    archiveId: 'arc-cebastian-roberts-front-cd98a5332998a281',
    displayName: 'Cebastian Roberts FRONT',
    lore: 'Strictly dormant until a Tims coffee makes it across the counter. Let the clock strike 11:00 a.m. without caffeine, and Cebastian awakens in full Vampire Queen Mode—no Workstudy is safe.',
  },
  {
    playableCardId: 'play-1795453442364-53vlq',
    archiveId: 'arc-dylan-front-5668874ebd729db4',
    displayName: 'DYLAN FRONT',
    lore: 'Officially a Workstudy, unofficially a time traveller from 1965 who has somehow watched every film ever made—all of them. Powered by vinyl records and good music, though starting a movie nearby puts him on indefinite hold until the credits roll.',
  },
  {
    playableCardId: 'play-1795453449369-omvrx',
    archiveId: 'arc-eliza-front-abe89b118c1294af',
    displayName: 'ELIZA FRONT',
    lore: 'Hailing from the North and completely unfazed by cold or camp, Eliza brings fearless energy to the desk—until something shiny steals her focus and sends her wandering off mid-shift or curling up for a quick nap.',
  },
  {
    playableCardId: 'play-1795453524839-egrvv',
    archiveId: 'arc-hockeycard-tess-a917d81610ef711d',
    displayName: 'hockeycard tess',
    lore: 'Powered strictly by a three-Tims-minimum threshold before her elite audio skills come online. Early morning shifts need not apply.',
  },
  {
    playableCardId: 'play-1795453538825-7ftia',
    archiveId: 'arc-izzy-front-9c02b9d911d835bc',
    displayName: 'IZZY FRONT',
    lore: 'A tireless bookworm who might turn up at the Booking Centre at any hour, on shift or off. Just never hand Izzy a Tim’s coffee—Energy Overload hits fast, gear goes flying back to everyone’s hands, and the questions never stop.',
  },
  {
    playableCardId: 'play-1795453565792-2mt69',
    archiveId: 'arc-matt-o-front-3b95102217642745',
    displayName: 'MATT O FRONT',
    lore: 'A dedicated Workstudy who flips straight into Jet Setter Mode whenever concerts or travel call—fuelled by an XL Tim’s double-double. Leave him idle at the counter too long and he’s already catching the next flight out.',
  },
  {
    playableCardId: 'play-1795453602885-lixuv',
    archiveId: 'arc-rob-front-ec5495221b2a2073',
    displayName: 'ROB FRONT',
    lore: 'A veteran scholar who has seemingly already completed every assignment in existence. Stack enough university degrees on Rob and he ascends into the legendary "superpower ninja turbo neo ultra hyper mega meta multi alpha metal uber" student.',
  },
  {
    playableCardId: 'play-1795453609953-4fyrc',
    archiveId: 'arc-robbie-cameron-front-4ad2ee8504b7e87b',
    displayName: 'ROBBIE CAMERON FRONT',
    lore: 'Year of study: redacted. Allegiance: decided by a roll of the dice. Rumour has it Robbie unlocks unstoppable power the day the Leafs win the Cup—meaning the Booking Centre is safe for the foreseeable future.',
  },
  {
    playableCardId: 'play-1795453618055-yktyw',
    archiveId: 'arc-spencer-front-b1d53f8d75ab3392',
    displayName: 'SPENCER FRONT',
    lore: 'The moment Spencer steps up to the counter, his British accent leaves coworkers charmingly bewildered—though his one documented weakness remains a well-timed sarcasm strike.',
  },
  {
    playableCardId: 'play-1795453630980-b3d1s',
    archiveId: 'arc-tristan-front-672a4e3b29c8f892',
    displayName: 'TRISTAN FRONT',
    lore: 'Always sharper with a Marvel relic in hand, Tristan holds the counter steady—just don’t let anything happen to his beloved Transformers collection, or his morale tanks on the spot.',
  },
  {
    playableCardId: 'play-1795453637667-r3m96',
    archiveId: 'arc-zoeline-bonnee-front-8ab943d6e5d4d13f',
    displayName: 'ZOELINE BONNEE FRONT',
    lore: 'Having survived an icy tundra unknown to most Workstudies, Zoeline shrugs off the cold and can chill a coworker’s coffee undrinkable at a glance. Her sole kryptonite: a full Michael Bublé song playing over the counter speakers.',
  },
  {
    playableCardId: 'play-1795454044682-revcf',
    archiveId: 'arc-brain-front-7442ee57a037d547',
    displayName: 'BRAIN',
    lore: 'Proud owner of 27 hipster hats and master of the mysterious "Brea" incantation. Nobody knows how he does it, only that by the end of his shift, half the roster is somehow renamed "BREA."',
  },
  {
    playableCardId: 'play-1795454096491-7uu91',
    archiveId: 'arc-broken-front-df59f78b09f459f3',
    displayName: 'BROKEN GEAR',
    lore: 'Every Booking Centre technician’s worst nightmare—putting damaged gear on Vicky’s counter guarantees an instant shift-wide meltdown, unless Griffin the Good Boy bounds in to save everyone with an emergency distraction.',
  },
  {
    playableCardId: 'play-1795454455811-eteiw',
    archiveId: 'arc-kylo-front-825d2220d5c4af59',
    displayName: 'KYLO FRONT',
    lore: '2017–2019 Career Naps: 2,575 and counting. On any given shift, there’s an equal chance Kylo attacks, naps, does nothing, or pointedly ignores you. "Cats, am I right?"',
  },
  {
    playableCardId: 'play-1795454581881-yprvp',
    archiveId: 'arc-stern-carrara-front-b8c79a09d5ebd936',
    displayName: 'STERN CARRARA',
    lore: 'The whole office falls dead silent when Stern Carrara walks in. Under her "Tactical Silence," anyone brave enough to speak immediately pretends to work and quietly reconsiders their life choices.',
  },
  {
    playableCardId: 'play-1795454613420-1l7en',
    archiveId: 'arc-tobias-front-e5990310de29ab88',
    displayName: 'TOBIAS FRONT',
    lore: 'Certified Limited-Edition Humber Memorabilia—100% genuine signature (signed by Nicole). Tobias makes running the Booking Centre look so effortless that half the crew heads home early while the rest just hang out.',
  },
  {
    playableCardId: 'play-1795454676291-29mt8',
    archiveId: 'arc-undead-spencer-front-122e9fd611816fed',
    displayName: 'UNDEAD SPENCER',
    lore: 'Across every timeline, all Spencers have fallen and risen again as youthful zombie bullies haunting the counter. "What were you scared of? Him beating both of us up?"',
  },
  {
    playableCardId: 'play-1795454717103-jk5gx',
    archiveId: 'arc-lev-front-dda4b3d31879711c',
    displayName: 'SPIDER LEV',
    lore: 'One part Peter Parker, two parts K-pop, and a 100% chance of giggling right through soundcheck. High energy by default—and practically unstoppable whenever musicals, Ariana Grande, Emergency Awesome, or Bob’s Burgers come up.',
  },
  {
    playableCardId: 'play-1795453349398-1bkbg',
    archiveId: 'arc-adam-bowman-front-c21d63e1b3666b07',
    displayName: 'ADAM BOWMAN FRONT',
    lore: 'A laid-back left-handed Lakeshore scanner happy to share any shift with the crew—until someone mentions a new Marvel or MCU release, at which point Adam immediately clocks out to catch a screening.',
  },
  {
    playableCardId: 'play-1795453516739-kgpcm',
    archiveId: 'arc-hockeycard-rob-0ab1113d280238ee',
    displayName: 'hockeycard ROB',
    lore: 'A seasoned Lakeshore Dungeon Master who channels mysterious Force powers whenever he gets his hands on the Ring—just watch his toes, or his shift speed drops in a hurry.',
  },
  {
    playableCardId: 'play-1795453462769-t7kc8',
    archiveId: 'arc-hockeycard-anthong-a64e80721344b7dd',
    displayName: 'hockeycard ANTHONG',
    lore: 'A proud Aries from Kitchener and Cameron Heights grad who logged hundreds of HAMS and L4005 checkouts—always ready to reunite with the rest of the Jackson 6 crew.',
  },
  {
    playableCardId: 'play-1795453470698-ccg1m',
    archiveId: 'arc-hockeycard-brad-e97461c42b6aa7df',
    displayName: 'hockeycard BRAD',
    lore: 'A legendary left-handed Lakeshore scanner of mysterious level and unstoppable focus—strictly as long as he keeps fewer than five Chrome tabs open. Open a sixth tab, and productivity flatlines.',
  },
  {
    playableCardId: 'play-1795453503009-c15hw',
    archiveId: 'arc-hockeycard-paige-f0b8b4d2aaa1e4a1',
    displayName: 'hockeycard PAIGE',
    lore: 'Always arrives at the shift already tapped out—and somehow attracts an endless parade of Tobys before the turn is over. Five Tobys at once is her official limit before she packs up and heads back to the deck.',
  },
  {
    playableCardId: 'play-1795453488312-xvt8e',
    archiveId: 'arc-hockeycard-marielle-b3fd1efdd873a81a',
    displayName: 'hockeycard  Marielle',
    lore: 'Never waits her turn to jump into the Booking Centre chaos, logging over a thousand L4005 checkouts along the way. Rumour has it combining Death Bed, Otters, and Tattoos summons the mythical Mega Marielle of Chaos.',
  },
  {
    playableCardId: 'play-1795453479944-hev7a',
    archiveId: 'arc-hockeycard-brynn-7448ce007cdcc3f3',
    displayName: 'hockeycard BRYNN',
    lore: 'A steady fourth-year Lakeshore veteran with hundreds of shifts under her belt—until a Brian card hits the opposing counter, triggering full Berserker Mode and clearing every Workstudy in sight (except Paige).',
  },
];

function getDefaultKvStorage(): KeyValueStorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function normalizeNameForMatch(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findMatchingLoreEntry(card: PlayableCardDefinition): CardBackLoreEntry | null {
  const byPlayableId = CARD_BACK_LORE_ENTRIES.find((e) => e.playableCardId === card.playableCardId);
  if (byPlayableId) return byPlayableId;

  if (card.archiveId) {
    const byArchiveId = CARD_BACK_LORE_ENTRIES.find((e) => e.archiveId === card.archiveId);
    if (byArchiveId) return byArchiveId;
  }

  const cardNorm = normalizeNameForMatch(card.displayName || '');
  if (!cardNorm) return null;

  return (
    CARD_BACK_LORE_ENTRIES.find((e) => normalizeNameForMatch(e.displayName) === cardNorm) ?? null
  );
}

export function loadCardBackLoreUndoSnapshot(
  kv: KeyValueStorageLike | null = getDefaultKvStorage()
): CardBackLoreUndoSnapshot | null {
  if (!kv) return null;
  try {
    const raw = kv.getItem(CARD_BACK_LORE_UNDO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CardBackLoreUndoSnapshot> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.entries) ||
      parsed.entries.length === 0
    ) {
      return null;
    }
    return parsed as CardBackLoreUndoSnapshot;
  } catch {
    return null;
  }
}

export async function applyCardBackLoreUpdates(
  storage: PlayableCardStorageLike = archiveStorage,
  kv: KeyValueStorageLike | null = getDefaultKvStorage()
): Promise<{
  updatedCount: number;
  skippedCount: number;
  snapshot: CardBackLoreUndoSnapshot | null;
}> {
  const existingCards = await storage.getAllPlayableCards();
  const previousSnapshot = loadCardBackLoreUndoSnapshot(kv);
  const undoByPlayableId = new Map<string, CardBackLoreUndoEntry>();

  // Preserve original pre-patch values if the user clicks Apply more than once.
  if (previousSnapshot) {
    for (const prev of previousSnapshot.entries) {
      undoByPlayableId.set(prev.playableCardId, prev);
    }
  }

  const cardsToUpdate: Array<{ card: PlayableCardDefinition; nextFlavor: string }> = [];
  let skippedCount = 0;

  for (const card of existingCards) {
    const match = findMatchingLoreEntry(card);
    if (!match) {
      skippedCount += 1;
      continue;
    }
    if (!undoByPlayableId.has(card.playableCardId)) {
      undoByPlayableId.set(card.playableCardId, {
        playableCardId: card.playableCardId,
        displayName: card.displayName,
        previousFlavor: card.flavor ?? '',
        previousUpdatedAt: card.updatedAt,
      });
    }
    cardsToUpdate.push({ card, nextFlavor: match.lore });
  }

  if (cardsToUpdate.length === 0) {
    return {
      updatedCount: 0,
      skippedCount,
      snapshot: previousSnapshot,
    };
  }

  const nextSnapshot: CardBackLoreUndoSnapshot = {
    version: 1,
    appliedAt: previousSnapshot?.appliedAt ?? new Date().toISOString(),
    entries: Array.from(undoByPlayableId.values()),
  };

  // Persist the undo snapshot BEFORE mutating any card record.
  if (kv) {
    kv.setItem(CARD_BACK_LORE_UNDO_STORAGE_KEY, JSON.stringify(nextSnapshot));
  }

  const now = new Date().toISOString();
  for (const { card, nextFlavor } of cardsToUpdate) {
    await storage.savePlayableCard({
      ...card,
      flavor: nextFlavor,
      updatedAt: now,
    });
  }

  return {
    updatedCount: cardsToUpdate.length,
    skippedCount,
    snapshot: nextSnapshot,
  };
}

export async function undoCardBackLoreUpdates(
  storage: PlayableCardStorageLike = archiveStorage,
  kv: KeyValueStorageLike | null = getDefaultKvStorage()
): Promise<{
  restoredCount: number;
  hadSnapshot: boolean;
}> {
  const snapshot = loadCardBackLoreUndoSnapshot(kv);
  if (!snapshot) {
    return { restoredCount: 0, hadSnapshot: false };
  }

  const existingCards = await storage.getAllPlayableCards();
  const cardById = new Map<string, PlayableCardDefinition>();
  for (const c of existingCards) {
    cardById.set(c.playableCardId, c);
  }

  let restoredCount = 0;
  for (const undoEntry of snapshot.entries) {
    const current = cardById.get(undoEntry.playableCardId);
    if (!current) continue;
    await storage.savePlayableCard({
      ...current,
      flavor: undoEntry.previousFlavor,
      updatedAt: undoEntry.previousUpdatedAt,
    });
    restoredCount += 1;
  }

  if (kv) {
    kv.removeItem(CARD_BACK_LORE_UNDO_STORAGE_KEY);
  }

  return {
    restoredCount,
    hadSnapshot: true,
  };
}
