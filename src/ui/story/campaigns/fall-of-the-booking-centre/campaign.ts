/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Story Mode Campaign Definition — "The Fall of the Booking Centre"
 *
 * Narrative Reboot Edition:
 * Workplace comedy at the Humber College HAMS Booking Centre following the Rookie's
 * first semester through Shorts Screening week and Final Clearance.
 *
 * 3 Acts | 8 Stages | 24 Encounters (16 Standard + 8 Bosses) | 19 Characters
 * Uses Official Set 1 cards exclusively and complies with Stage 1.1 schema.
 */

import {
  CampaignDefinition,
  STORY_CAMPAIGN_SCHEMA_VERSION,
  StoryDeckCardEntry,
  defineCampaign,
} from '../../schema';

function cardId(num: number): string {
  return `bw-s1-${String(num).padStart(3, '0')}`;
}

function buildRoster(
  supervisorNum: number,
  pairNums: readonly number[],
  singleNums: readonly number[],
): StoryDeckCardEntry[] {
  return [
    { cardId: cardId(supervisorNum), quantity: 1 },
    ...pairNums.map((n) => ({ cardId: cardId(n), quantity: 2 })),
    ...singleNums.map((n) => ({ cardId: cardId(n), quantity: 1 })),
  ];
}

export const FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN: CampaignDefinition = defineCampaign({
  schemaVersion: STORY_CAMPAIGN_SCHEMA_VERSION,
  id: 'fall-of-the-booking-centre',
  contentVersion: '1.0.0',
  order: 1,
  status: 'AVAILABLE',
  title: 'The Fall of the Booking Centre',
  subtitle: 'First Semester at the HAMS Booking Counter',
  synopsis:
    'Day one on the Humber HAMS Booking Centre counter begins mid-crisis: phones are ringing off the hook, first-year students forgot their access agreements, and every shift hurtles toward the end-of-semester Shorts Screening. Hold the booking rules together across eight escalating shifts to earn final clearance.',
  difficultyBand: 'STANDARD',
  estimatedMinutes: 120,
  presentation: {
    defaultBattlefieldTheme: 'RENTAL_CENTRE',
    accentTheme: 'BOOKING',
    hubMusicTrack: 'MAIN_MENU',
    victoryStinger: 'MATCH_VICTORY',
  },
  deckPolicy: {
    mode: 'HYBRID',
    allowArchiveImportedCards: true,
    starterCardPoolIds: [1, 6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20, 21, 24, 25].map(cardId),
    fullUnlockOnCompletion: true,
    storyDeckEditEnabled: true,
    providedDeck: {
      id: 'story_starter_fall_bc',
      name: 'Rookie Counter Shift Kit',
      cards: buildRoster(
        1,
        [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20, 21, 25],
        [24],
      ),
    },
  },
  guideCharacterId: 'matt-supervisor',
  playerTitle: 'Rookie',
  actTitles: {
    'ACT I': 'Act I — The Rookie',
    'ACT II': 'Act II — Under Pressure',
    'ACT III': 'Act III — The Final Push',
  },
  guideConfig: {
    setupTitle: 'First Shift Sign-In',
    setupWelcome:
      'Welcome to your first shift, Rookie! Phones are already blinking, two classes are queued without access agreements, and I need your legal counter signature on this badge before we touch the cage.',
    legacyWelcome:
      'Welcome back, Rookie! Counter sign-in check — enter your name once for the shift log. Your existing wins, unlocked cards, notes, and custom deck remain exactly where you left them.',
    completionCheckIn:
      'Solid semester, Rookie. Shorts Screening stayed on schedule, every kit came back intact, and Jeff Winch signed the clear sheet. Take five minutes before Monday.',
    defaultDefeatLine:
      'Reset the counter queue, Rookie. Check what stalled your hand, adjust the roster, and take the shift again.',
  },
  characters: {
    'recruit-protagonist': {
      id: 'recruit-protagonist',
      name: 'New Booking Centre Hire',
      title: 'Rookie Counter Attendant',
      department: 'BOOKING',
      role: 'PROTAGONIST',
      bio: 'Freshly hired desk attendant learning booking rules, stubborn equipment carts, and faculty triage on the fly.',
      portraits: {
        default: '/assets/story/recruit_default.svg',
      },
    },
    'matt-supervisor': {
      id: 'matt-supervisor',
      name: 'Matt',
      title: 'Booking Centre Supervisor',
      department: 'BOOKING',
      role: 'ALLY',
      bio: 'Operational, procedural Booking Centre supervisor who treats every counter rush like a disciplined field briefing until Shorts Screening week pushes his inbox past the limit.',
      portraits: {
        default: '/assets/story/matt_default.png',
      },
    },
    'first-year-student': {
      id: 'first-year-student',
      name: 'First-Year Student',
      title: 'Unbooked Walk-In',
      department: 'CHAOS',
      role: 'OPPONENT',
      bio: 'Arrives ten minutes after call time convinced a verbal promise equals a signed equipment reservation.',
      portraits: {
        default: '/assets/story/first_year_student_default.svg',
      },
    },
    'ignite-rep': {
      id: 'ignite-rep',
      name: 'Ignite',
      title: 'Student Union Pop-Up Crew',
      department: 'CHAOS',
      role: 'OPPONENT',
      bio: 'Cheers loudly through campus tabling with a novelty claw machine and walks away convinced everyone is having a great day.',
      portraits: {
        default: '/assets/story/ignite_rep_default.svg',
      },
    },
    'security-guard': {
      id: 'security-guard',
      name: 'Security Guard',
      title: 'Campus Lockup Officer',
      department: 'FACILITIES',
      role: 'BOSS',
      bio: 'Takes perimeter lockup seriously and has an ongoing, unspoken standoff with Matt over whether the hallway doors were ever actually locked.',
      portraits: {
        default: '/assets/story/security_guard_default.svg',
      },
    },
    'senior-work-study': {
      id: 'senior-work-study',
      name: 'Senior Work-Study',
      title: 'Senior Cage Attendant',
      department: 'ADMIN',
      role: 'OPPONENT',
      bio: 'Veteran student staffer fueled by cold coffee who spots a skipped barcode scan from across the counter.',
      portraits: {
        default: '/assets/story/senior_work_study_default.svg',
      },
    },
    'megan-naylor': {
      id: 'megan-naylor',
      name: 'Megan Naylor',
      title: 'Health & Safety Coordinator',
      department: 'FACILITIES',
      role: 'OPPONENT',
      bio: 'Warm, thorough safety coordinator who runs clear risk assessments and never lets an untaped cable slide.',
      portraits: {
        default: '/assets/story/megan_naylor_default.svg',
      },
    },
    'michael-gilman': {
      id: 'michael-gilman',
      name: 'Michael Gilman',
      title: 'Media Archivist & Instructor',
      department: 'TECH',
      role: 'BOSS',
      bio: 'Deadpan cinephile who tests counter staff with deep cuts from Death Bed: The Bed That Eats, Troll 2, and peak 1980s rock without cracking a smile.',
      portraits: {
        default: '/assets/story/michael_gilman_default.svg',
      },
    },
    'cage-technologist': {
      id: 'cage-technologist',
      name: 'Cage Technologist',
      title: 'Senior Gear Bench Tech',
      department: 'TECH',
      role: 'OPPONENT',
      bio: 'Defends the repair bench with red quarantine tags and a strict rule against improvised HDMI adapters.',
      portraits: {
        default: '/assets/story/cage_technologist_default.svg',
      },
    },
    'susan-murry': {
      id: 'susan-murry',
      name: 'Susan Murry',
      title: 'Documentary Faculty Lead',
      department: 'ADMIN',
      role: 'OPPONENT',
      bio: 'Good-natured, always-moving documentary instructor managing three shoots at once through an inbox four thousand messages deep.',
      portraits: {
        default: '/assets/story/susan_murry_default.svg',
      },
    },
    'garret-kerr': {
      id: 'garret-kerr',
      name: 'Garret Kerr',
      title: 'Audio Production Instructor',
      department: 'TECH',
      role: 'BOSS',
      bio: 'Last-minute audio professor who genuinely believes twenty boom mics, stands, and XLRs count as light carry-on to the Folly Room.',
      portraits: {
        default: '/assets/story/garret_kerr_default.svg',
      },
    },
    'vicky-kao': {
      id: 'vicky-kao',
      name: 'Vicky Kao',
      title: 'Booking Centre Manager',
      department: 'ADMIN',
      role: 'BOSS',
      bio: 'Runs the Booking Centre with quiet authority, sharp standards, and the rare ability to untangle Shorts Screening chaos in minutes.',
      portraits: {
        default: '/assets/story/vicky_kao_default.svg',
      },
    },
    'parking-enforcement': {
      id: 'parking-enforcement',
      name: 'Parking Enforcement',
      title: 'Loading Zone Patrol',
      department: 'FACILITIES',
      role: 'OPPONENT',
      bio: 'Polices the studio loading curb by the stopwatch even while students are sprinting dolly track into a cube van.',
      portraits: {
        default: '/assets/story/parking_enforcement_default.svg',
      },
    },
    's5-studio-clash': {
      id: 's5-studio-clash',
      name: 'Media Comm & Film Prod',
      title: 'Studio Overtime Crisis',
      department: 'CHAOS',
      role: 'BOSS',
      bio: 'Two legitimate crews sharing one booked studio slot: Media Communications needs overtime to wrap stills while Film Production waits outside with a full grip truck.',
      portraits: {
        default: '/assets/story/s5_studio_clash_default.svg',
      },
    },
    'media-comm-lead': {
      id: 'media-comm-lead',
      name: 'Media Comm Lead',
      title: 'Overtime Shoot Coordinator',
      department: 'TECH',
      role: 'OPPONENT',
      bio: 'Trying to pack fragile strobes and tether carts cleanly without shortchanging a final graded assignment.',
      portraits: {
        default: '/assets/story/media_comm_lead_default.svg',
      },
    },
    'film-prod-lead': {
      id: 'film-prod-lead',
      name: 'Film Prod Lead',
      title: 'Thesis Rigging Coordinator',
      department: 'CHAOS',
      role: 'OPPONENT',
      bio: 'Standing in the corridor with twelve flats, sandbags, and a clock ticking toward call time.',
      portraits: {
        default: '/assets/story/film_prod_lead_default.svg',
      },
    },
    'thesis-student': {
      id: 'thesis-student',
      name: 'Fourth-Year Thesis Student',
      title: 'Unbooked Production Director',
      department: 'CHAOS',
      role: 'BOSS',
      bio: 'Swears their capstone shoot is an artistic emergency that justifies stripping tripods off other students’ reserved orders.',
      portraits: {
        default: '/assets/story/thesis_student_default.svg',
      },
    },
    'eva-producer': {
      id: 'eva-producer',
      name: 'Eva',
      title: 'Showcase Producer',
      department: 'ADMIN',
      role: 'BOSS',
      bio: 'Warm, enthusiastic Shorts Screening producer firing back-to-back texts, room swaps, and mic updates faster than Matt’s inbox can sort them.',
      portraits: {
        default: '/assets/story/eva_producer_default.svg',
      },
    },
    'jeff-winch': {
      id: 'jeff-winch',
      name: 'Jeff Winch',
      title: 'Senior Faculty Examiner',
      department: 'ADMIN',
      role: 'BOSS',
      bio: 'Thorough, fair, and mercilessly prepared: long readings, tougher exams, and one famous rule — if you cannot beat him, you cannot graduate.',
      portraits: {
        default: '/assets/story/jeff_winch_default.svg',
      },
    },
  },
  stages: [
    // =========================================================================
    // ACT I — THE ROOKIE
    // =========================================================================
    {
      id: 'stage-01-first-shift',
      order: 1,
      actLabel: 'ACT I',
      title: 'Opening Shift',
      locationName: 'Front Booking Counter & Key Window',
      summary:
        'Step behind the counter mid-rush while phones ring nonstop, unbooked walk-ins argue policy, and campus hallways test your nerve.',
      guideCheckIn:
        'Welcome to your first shift, Rookie! Phones are live, nobody signed their access agreement, and we open in thirty seconds. Watch the counter line.',
      introSequence: {
        id: 'stage-01-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "Alright Rookie, clip on your lanyard and listen close. Two first-year classes never booked their kits, both phone lines are blinking, and half the cohort still hasn't signed an access agreement.",
          },
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "This counter runs on procedure, not favors. No agreement, no gear. Step up to Window One — your shift starts right now.",
          },
        ],
      },
      encounters: [
        {
          id: 's1-e1-unusual-welcome',
          order: 1,
          kind: 'STANDARD',
          title: 'The Equipment Emergency',
          subtitle: 'First-Year Walk-In Without a Signed Agreement',
          description:
            'Two unbooked first-year classes collide at the counter when an agitated student demands a full camera kit on the spot.',
          opponentCharacterId: 'first-year-student',
          difficulty: 'FIRST_YEAR',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Unbooked Walk-In Rush',
            cards: buildRoster(
              2,
              [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 21, 24, 25],
              [20],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s1-e1',
              title: 'Day-One Counter Slip',
              body: 'Unsigned access agreement left crookedly beside two lukewarm coffees and a sticky note reading "class starts at 9:00 lol."',
            },
          ],
          preMatchDialogue: {
            id: 's1-e1-pre',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Our prof literally said just go grab a camera pack! Both first-year sections are filming in twelve minutes — why are you asking about an access form?!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Unsigned agreement, zero reservation in the queue. Hold the policy line cleanly, Rookie.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's1-e1-win',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Fine! Give me the clipboard. If I sign this and take two lenses right now, does the rest of my section stop yelling at me?",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "One crisis logged, agreements filed, zero unverified gear out the door. Clean first rep, Rookie — check the lobby noise before the next caller drops.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's1-e1-loss',
            lines: [
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: 'Never rush an unsigned walk-in past check-in, Rookie — verify your queue order and clear the counter again.',
              },
            ],
          },
        },
        {
          id: 's1-e2-broken-reception',
          order: 2,
          kind: 'STANDARD',
          title: 'The Claw Machine Pop-Up',
          subtitle: 'Ignite Lobby Amplification Intrusion',
          description:
            'Ignite rolls a flashing prize claw machine straight across the Booking Centre double doors while you are trying to take kit returns over the phone.',
          opponentCharacterId: 'ignite-rep',
          difficulty: 'FIRST_YEAR',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Lobby Pop-Up Blitz',
            cards: buildRoster(
              2,
              [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20, 21, 24],
              [25],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s1-e2',
              title: 'Mystery Extension Cord Tag',
              body: 'Bright orange power strip daisy-chained from an unlocked hallway outlet straight into a whistling neon claw cabinet.',
            },
          ],
          preMatchDialogue: {
            id: 's1-e2-pre',
            lines: [
              {
                speakerId: 'ignite-rep',
                position: 'RIGHT',
                text: "HEY BOOKING CENTRE! Who wants a stress-relieving plushy from the IGNITE CLAW MACHINE?! Don't worry, we plugged it right into your corridor strip!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Rookie, three extension cords just crossed our return lane and I cannot hear the phone over that airhorn. Push them back past the pillar.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's1-e2-win',
            lines: [
              {
                speakerId: 'ignite-rep',
                position: 'RIGHT',
                text: "Sick vibes today, counter team! Catch you at Shorts Screening month — keep slaying those forms!!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Notice how they rolled the whole cabinet away without registering a single syllable we said? Keep moving, Rookie — hallway check next.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's1-e2-loss',
            lines: [
              {
                speakerId: 'ignite-rep',
                position: 'RIGHT',
                text: "Wait, did the music stop? Oh sick, round two!! Step right up, free keychain!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Do not try to out-shout the bullhorn, Rookie. Cut off their tempo and clear the lane cleanly.",
              },
            ],
          },
        },
        {
          id: 's1-e3-boss-gatekeeper',
          order: 3,
          kind: 'BOSS',
          title: 'The Unlocked Door',
          subtitle: 'Supervisor Stand-Off at Hallway B',
          description:
            'Matt catches Security checking the unlocked corridor latch yet again, sparking an immediate no-nonsense confrontation before closing time.',
          opponentCharacterId: 'security-guard',
          difficulty: 'WORK_STUDY',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Night Patrol Keyring',
            cards: buildRoster(
              2,
              [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20, 21, 25],
              [24],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s1-e3-marcus',
              cardIds: ['bw-s1-002'],
              unlockTier: 'BOSS_SPECIAL',
              label: 'Marcus Vance, Systems Architect',
              description: 'Unlocked ADMIN Supervisor Marcus Vance for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's1-e3-pre',
            lines: [
              {
                speakerId: 'security-guard',
                position: 'RIGHT',
                text: "Latch slipped open again on Door B. Either this lock gets signed off as secured or I seal the corridor now.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "I tested that strike plate at 0800. We still have gear carts returning, Officer — back us up, Rookie.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's1-e3-win',
            lines: [
              {
                speakerId: 'security-guard',
                position: 'RIGHT',
                text: "Deadbolt catches flush now. Keep your returns off the threshold after six and we have no issue.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "See? Properly seated latch. Good composure under pressure, Rookie — you survived Day One.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's1-e3-loss',
            lines: [
              {
                speakerId: 'security-guard',
                position: 'RIGHT',
                text: "Door stays locked until your paperwork matches my patrol sheet. Try again tomorrow shift.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Do not let Security freeze our return window, Rookie. Lock down the perimeter and rerun it.",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
    {
      id: 'stage-02-work-study-revolt',
      order: 2,
      actLabel: 'ACT I',
      title: 'Check-In Protocol',
      locationName: 'Gear Intake Window & Archive Cart',
      summary:
        'Week two raises the stakes: veteran work-studies test your speed, Health & Safety checks the aisles, and Michael Gilman arrives with a very unusual test.',
      guideCheckIn:
        'You made it to week two, Rookie. Check-in accuracy, aisle safety, and faculty quirks all count today — stay sharp.',
      unlockRule: {
        requiresCompletedStageIds: ['stage-01-first-shift'],
      },
      introSequence: {
        id: 'stage-02-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "First-day adrenaline fades fast around here, Rookie. Today the morning intake stack is double height, Megan is doing a floor safety audit, and Cinema Studies sent down an unusual booking list.",
          },
        ],
      },
      encounters: [
        {
          id: 's2-e1-walkout-dawn',
          order: 1,
          kind: 'STANDARD',
          title: 'The Opening Shift Handoff',
          subtitle: 'Morning Intake Speed Drill',
          description:
            'The senior work-study leaves a wall of returned Pelican cases and dares you to clear barcode verification before first lecture.',
          opponentCharacterId: 'senior-work-study',
          difficulty: 'WORK_STUDY',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Barcode Blitz Stack',
            cards: buildRoster(
              3,
              [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20, 21, 24],
              [25],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s2-e1',
              title: 'Sticky-Note Handoff Rule',
              body: '"Never trust a zipped tripod bag without shaking it for missing plates first." Scrawled beside the intake scanner.',
            },
          ],
          preMatchDialogue: {
            id: 's2-e1-pre',
            lines: [
              {
                speakerId: 'senior-work-study',
                position: 'RIGHT',
                text: "Fourteen camera returns in the chute and class starts in twelve minutes. Let's see if you actually inspect batteries or just wave the scanner over plastic.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Verify every serial tag, Rookie. Speed without accuracy creates missing-kit tickets by noon.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's2-e1-win',
            lines: [
              {
                speakerId: 'senior-work-study',
                position: 'RIGHT',
                text: "Wait — you caught the swapped quick-release plate under Case 9? Alright, respect. Might actually keep my coffee breaks this month.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Clean intake sweep, Rookie. Step aside from the cart lane — Health & Safety is walking the bay next.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's2-e1-loss',
            lines: [
              {
                speakerId: 'senior-work-study',
                position: 'RIGHT',
                text: "Three missing lens caps slipped straight into the green bin. Slow down enough to catch the details.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Tighten your board control and run the intake queue cleanly this time, Rookie.",
              },
            ],
          },
        },
        {
          id: 's2-e2-picket-line',
          order: 2,
          kind: 'STANDARD',
          title: 'The Risk Assessment Test',
          subtitle: 'Clear Aisles & Cable Discipline with Megan Naylor',
          description:
            'Megan Naylor drops by the intake bay with a friendly smile and an unforgiving checklist for stacked cases, fire exits, and trip hazards.',
          opponentCharacterId: 'megan-naylor',
          difficulty: 'WORK_STUDY',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Zero-Hazard Bay Check',
            cards: buildRoster(
              3,
              [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 21, 24, 25],
              [20],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s2-e2',
              title: 'Megan’s Bay Safety Sign-Off',
              body: 'Checklist item #4: "No tripod legs blocking the fire pull station, even temporarily while answering the phone."',
            },
          ],
          preMatchDialogue: {
            id: 's2-e2-pre',
            lines: [
              {
                speakerId: 'megan-naylor',
                position: 'RIGHT',
                text: "Morning! No stress at all — I just need to run a quick Health & Safety walk-through while you're mid-rush. Love the energy, hate that sandbag sitting in front of the fire exit.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "She's polite right up until she red-tags a walkway, Rookie. Clear the aisle safely under load.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's2-e2-win',
            lines: [
              {
                speakerId: 'megan-naylor',
                position: 'RIGHT',
                text: "Lanes clear, batteries logged cool, and the C-stands are stacked two-high max. Honestly one of the smoothest checks all term — see you before Shorts Screening!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Full compliance sign-off on the board, Rookie. Don't relax yet — Michael Gilman just came down from the screening archive.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's2-e2-loss',
            lines: [
              {
                speakerId: 'megan-naylor',
                position: 'RIGHT',
                text: "Still got two coiled power cables crossing the threshold, though! Let's square that away before I can sign.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Don't leave exposed lanes or overextended units hanging out there, Rookie. Run the safety sweep again.",
              },
            ],
          },
        },
        {
          id: 's2-e3-boss-kestrel',
          order: 3,
          kind: 'BOSS',
          title: 'The Unconventional Test',
          subtitle: 'Michael Gilman’s Deadpan Media Exam',
          description:
            'Michael Gilman arrives at the desk with complete solemnity to test whether the new counter hire truly belongs in a Humber media hall.',
          opponentCharacterId: 'michael-gilman',
          difficulty: 'WORK_STUDY',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Deadpan Archive Rotation',
            cards: buildRoster(
              3,
              [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20, 24, 25],
              [21],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s2-e3-evelyn',
              cardIds: ['bw-s1-003'],
              unlockTier: 'BOSS_SPECIAL',
              label: 'Evelyn Frost, Cage Marshal',
              description: 'Unlocked FACILITIES Supervisor Evelyn Frost for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's2-e3-pre',
            lines: [
              {
                speakerId: 'michael-gilman',
                position: 'RIGHT',
                text: "New counter hire. Standard media readiness check. Name the finest domestic furniture thriller of 1977, keep the 1980s rock tape queued flat, and let's see your hand.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "He's dead serious, Rookie. Answer with your board, not small talk — and watch out for the VHS wildcards.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's2-e3-win',
            lines: [
              {
                speakerId: 'michael-gilman',
                position: 'RIGHT',
                text: "Death Bed: The Bed That Eats. Clean timing, zero panic, and respectable 1980s synth discipline. You pass. For now.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Wait — did he actually smile for a tenth of a second? Count that as a landmark victory, Rookie.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's2-e3-loss',
            lines: [
              {
                speakerId: 'michael-gilman',
                position: 'RIGHT',
                text: "Unprepared. Even Troll 2 had tighter pacing than that opening turn. Rewatch the syllabus and try again.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Do not let the deadpan stare rattle your tempo, Rookie. Regroup and take the rematch.",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
    // =========================================================================
    // ACT II — UNDER PRESSURE
    // =========================================================================
    {
      id: 'stage-03-silent-systems',
      order: 3,
      actLabel: 'ACT II',
      title: 'Soundstage Overload',
      locationName: 'Studio Bench & Folly Room Corridor',
      summary:
        'Mid-semester production heats up: bench techs quarantine damaged rigs, Susan Murry tracks missing docs through an overflowing inbox, and Garret Kerr arrives late for Folly Room audio.',
      guideCheckIn:
        'Pressure is climbing now, Rookie. Broken gear on the bench, buried faculty emails, and a full studio schedule — hold every queue together.',
      unlockRule: {
        requiresCompletedStageIds: ['stage-02-work-study-revolt'],
      },
      introSequence: {
        id: 'stage-03-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "Midterm shoots hit the studio floor today, Rookie. Every broken SDI cable gets red-tagged before another crew walks out with it — and keep an ear out for Garret's class in the Folly Room.",
          },
        ],
      },
      encounters: [
        {
          id: 's3-e1-broken-network',
          order: 1,
          kind: 'STANDARD',
          title: 'The Red-Tagged Kit',
          subtitle: 'Quarantined Rig Dispute at the Repair Bench',
          description:
            'The Cage Technologist catches a crew sneaking a red-tagged monitor kit past inspection and demands a clean bench audit.',
          opponentCharacterId: 'cage-technologist',
          difficulty: 'WORK_STUDY',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Quarantine Bench Protocol',
            cards: buildRoster(
              1,
              [6, 7, 8, 10, 11, 12, 14, 16, 17, 18, 19, 20, 21, 25],
              [24],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s3-e1',
              title: 'Bench Repair Tag #408',
              body: 'Red tag reading: "Flickers if twisted left. Do NOT issue as Hero Monitor unless you want tears in Studio B."',
            },
          ],
          preMatchDialogue: {
            id: 's3-e1-pre',
            lines: [
              {
                speakerId: 'cage-technologist',
                position: 'RIGHT',
                text: "Hold up — who swapped the red quarantine tag off SDI Kit 4 for a green sticker?! Tell me that didn't clear your intake window.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Audit the rack before a shoot goes live with dead ports, Rookie. Isolate the faulty pieces fast.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's3-e1-win',
            lines: [
              {
                speakerId: 'cage-technologist',
                position: 'RIGHT',
                text: "Bad cable quarantined, clean backup swapped in on time. Glad someone up front actually reads the repair slips.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Bench is stabilized, Rookie. Heads up — Susan Murry just walked in looking for her afternoon documentary booking.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's3-e1-loss',
            lines: [
              {
                speakerId: 'cage-technologist',
                position: 'RIGHT',
                text: "Still seeing untested pins on the front shelf. Keep red-tagged gear off the floor and recheck your sequence.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Clean up your bench sequencing and lock the faulty kit out before advancing, Rookie.",
              },
            ],
          },
        },
        {
          id: 's3-e2-security-override',
          order: 2,
          kind: 'STANDARD',
          title: 'The Documentary Screening Test',
          subtitle: 'Susan Murry’s Unread Inbox Scramble',
          description:
            'Susan Murry arrives warm, rushed, and sure she emailed a full documentary screening cart request sometime last Tuesday.',
          opponentCharacterId: 'susan-murry',
          difficulty: 'TECHNOLOGIST',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Four-Thousand-Email Queue',
            cards: buildRoster(
              1,
              [6, 7, 8, 10, 12, 13, 14, 16, 17, 18, 19, 20, 21, 25],
              [11],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s3-e2-keycard',
              cardIds: ['bw-s1-013'],
              unlockTier: 'STANDARD',
              label: 'Master Override Keycard',
              description: 'Unlocked Master Override Keycard for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's3-e2-pre',
            lines: [
              {
                speakerId: 'susan-murry',
                position: 'RIGHT',
                text: "Hi there — so sorry to ambush the counter! I know I sent a reply-all thread about the documentary rough-cut cart, I just have three thousand unread emails and class starts upstairs!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Keep her moving smoothly without letting verbal promises skip the queue, Rookie. Sort what's verified right now.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's3-e2-win',
            lines: [
              {
                speakerId: 'susan-murry',
                position: 'RIGHT',
                text: "Oh thank goodness, there it is under Drafts! You're an absolute lifesaver — wait till Shorts Screening when all twelve docs need soundcheck too!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Helpful and back on schedule without breaking check-out rules. Wait... do you hear someone dragging shotgun mics down the hall?",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's3-e2-loss',
            lines: [
              {
                speakerId: 'susan-murry',
                position: 'RIGHT',
                text: "Oh dear, still lost in the inbox avalanche! Give me two minutes while I search 'FINAL FINAL screening' and let's try again.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Stay ahead of the priority queue, Rookie — slot your early stabilizers in and run it back.",
              },
            ],
          },
        },
        {
          id: 's3-e3-boss-hex',
          order: 3,
          kind: 'BOSS',
          title: 'The Folly Room Equipment Showdown',
          subtitle: 'Garret Kerr’s Last-Minute Audio Blitz',
          description:
            'Garret Kerr storms the counter late for class needing every shotgun mic, mic stand, and XLR cable hauled down to the Folly Room immediately.',
          opponentCharacterId: 'garret-kerr',
          difficulty: 'TECHNOLOGIST',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Folly Room Full Rig',
            cards: buildRoster(
              1,
              [6, 7, 8, 10, 12, 13, 14, 16, 17, 19, 20, 21, 23, 25],
              [18],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s3-e3-priority-queue',
              cardIds: ['bw-s1-023'],
              unlockTier: 'BOSS_SPECIAL',
              label: 'Priority Queue Override',
              description: 'Unlocked Priority Queue Override for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's3-e3-pre',
            lines: [
              {
                speakerId: 'garret-kerr',
                position: 'RIGHT',
                text: "Booking desk — Garret Kerr. Folly Room session started three minutes ago and I need every condenser mic, every stand, and forty XLR cables on wheels right now!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Hold firm on the counter line, Rookie. If you win this exchange cleanly, Garret hauls his own Folly Room crates — if not, we are pushing carts upstairs ourselves.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's3-e3-win',
            lines: [
              {
                speakerId: 'garret-kerr',
                position: 'RIGHT',
                text: "Alright, alright — fair counter discipline! Give me the flat cart, I'll haul the stands and XLRs to the Folly Room myself. Remember this favor when Shorts Screening hits!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Outstanding stand, Rookie. Garret is wheeling his own stands down the corridor and our backs live to fight another week.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's3-e3-loss',
            lines: [
              {
                speakerId: 'garret-kerr',
                position: 'RIGHT',
                text: "Clock won't wait, desk team — grab the stands and XLRs! Follow me down to the Folly Room and help plug the board in!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Looks like we're hauling every stand and setting up the Folly Room ourselves this time, Rookie. Shake out your arms and take the rematch.",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
    {
      id: 'stage-04-iron-decree',
      order: 4,
      actLabel: 'ACT II',
      title: "The Management Check-In",
      locationName: 'Main Booking Desk & Manager Office',
      summary:
        'Midterm volume surges as familiar walk-ins try to upgrade past their training tier and Booking Centre Manager Vicky Kao steps in to evaluate how the Rookie handles command.',
      guideCheckIn:
        'Word reached Vicky that you have been holding the desk down, Rookie. Expect a real counter stress-test today — no shortcuts.',
      unlockRule: {
        requiresCompletedStageIds: ['stage-03-silent-systems'],
      },
      introSequence: {
        id: 'stage-04-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "Midterm evaluations land today, Rookie. Stay strict on certification tiers — Vicky Kao is reviewing how well you hold the desk when the return shelf backs up.",
          },
        ],
      },
      encounters: [
        {
          id: 's4-e1-enforcement-wing',
          order: 1,
          kind: 'STANDARD',
          title: 'Certified Gear Only',
          subtitle: 'Signed Agreement vs. Cinema Workshop Tier',
          description:
            'Your Day-One First-Year Student returns triumphantly waving a signed access agreement — and immediately tries to book an uncertified cinema camera kit.',
          opponentCharacterId: 'first-year-student',
          difficulty: 'TECHNOLOGIST',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Tier-Bypass Attempt',
            cards: buildRoster(
              4,
              [6, 7, 8, 10, 11, 13, 14, 16, 17, 19, 20, 21, 23, 24],
              [25],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s4-e1',
              title: 'Workshop Sign-Off Matrix',
              body: 'Highlighted row on the counter binder: "Signed Access Form != Cinema Cage Certification. Nice try though."',
            },
          ],
          preMatchDialogue: {
            id: 's4-e1-pre',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Look! I brought the signed access agreement this time! Now slide over the cinema prime kit — our DP watched two tutorials on YouTube last night!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Progress on the form, still zero safety workshop certification for cinema bodies, Rookie. Defend the tier gate cleanly.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's4-e1-win',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Wait, so the mirrorless kit actually shoots 4K anyway? ...Okay, honestly that's way lighter to carry. I'll book the workshop Tuesday.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Tier rule held and nobody broke a cinema mount. Now pivot to the return cart — Vicky's looking right at the bottleneck.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's4-e1-loss',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Ha! You hesitated on the binder lookup — so do I get the matte box too?",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Never waver on certification tiers, Rookie. Shut the request down cleanly and try again.",
              },
            ],
          },
        },
        {
          id: 's4-e2-tribunal-shifts',
          order: 2,
          kind: 'STANDARD',
          title: 'The Midterm Return Bottleneck',
          subtitle: 'Exhausted Desk Staff vs. Rapid Check-Ins',
          description:
            'Thirty tripod bags land during period change and even the Senior Work-Study is tempted to waive inspection to clear the lobby before Vicky notices.',
          opponentCharacterId: 'senior-work-study',
          difficulty: 'TECHNOLOGIST',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Midterm Avalanche Cart',
            cards: buildRoster(
              4,
              [6, 7, 8, 10, 13, 14, 15, 16, 17, 19, 20, 21, 23, 24],
              [18],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s4-e2-flight-case',
              cardIds: ['bw-s1-015'],
              unlockTier: 'STANDARD',
              label: 'Shockproof Flight Case',
              description: 'Unlocked Shockproof Flight Case for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's4-e2-pre',
            lines: [
              {
                speakerId: 'senior-work-study',
                position: 'RIGHT',
                text: "Look at this pile. Nobody's gonna check thirty dead batteries before next period — just rubber-stamp 'Returned Clean' so the line moves!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Skip one inspection now and an innocent afternoon crew gets dead gear, Rookie. Carry the pace without cutting corners.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's4-e2-win',
            lines: [
              {
                speakerId: 'senior-work-study',
                position: 'RIGHT',
                text: "Okay, fair — two cracked ND filters and a missing charger brick caught in thirty seconds. Glad you called the stop, Rookie.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Queue cleared, standards intact. Clear the deck — Vicky Kao wants five minutes at the counter right now.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's4-e2-loss',
            lines: [
              {
                speakerId: 'senior-work-study',
                position: 'RIGHT',
                text: "See? Shortcuts win when the cart hits critical mass. Gotta move smarter if you want the line clean.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Keep your tempo disciplined under pressure, Rookie. Tighten the curve and clear the shelf.",
              },
            ],
          },
        },
        {
          id: 's4-e3-boss-voss',
          order: 3,
          kind: 'BOSS',
          title: "The Boss's Evaluation",
          subtitle: 'Vicky Kao’s Midterm Operational Audit',
          description:
            'Booking Centre Manager Vicky Kao steps across the counter to test whether the new hire can uphold clarity, fairness, and nerve against the house standard.',
          opponentCharacterId: 'vicky-kao',
          difficulty: 'TECHNOLOGIST',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Managerial Standard Deck',
            cards: buildRoster(
              4,
              [6, 7, 8, 12, 13, 14, 15, 16, 17, 19, 20, 21, 23, 25],
              [10],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s4-e3-sloane',
              cardIds: ['bw-s1-004'],
              unlockTier: 'BOSS_SPECIAL',
              label: 'Sloane Mercer, Lead Scheduler',
              description: 'Unlocked BOOKING Supervisor Sloane Mercer for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's4-e3-pre',
            lines: [
              {
                speakerId: 'vicky-kao',
                position: 'RIGHT',
                text: "Good afternoon. Matt tells me you hold your lane under walk-in chaos, and Megan approved your bay checks. Let's run a real check-in stress scenario — show me how you prioritize.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Give Vicky your sharpest play, Rookie. She spots sloppy policy logic a mile off — and remember this check-in when Shorts Screening rolls around.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's4-e3-win',
            lines: [
              {
                speakerId: 'vicky-kao',
                position: 'RIGHT',
                text: "Decisive, calm, and consistent from opening draw to close. You're cleared for studio coordination shifts — and we'll need that poise come Shorts Screening.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Full managerial sign-off, Rookie. Take a breath — studio loading bay shifts open tomorrow morning.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's4-e3-loss',
            lines: [
              {
                speakerId: 'vicky-kao',
                position: 'RIGHT',
                text: "Close, but you let priority slip in the middle turns. Review your policy timing and come back ready for floor lead duty.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "That's the gold-standard benchmark, Rookie. Refine your list and face Vicky again.",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
    {
      id: 'stage-05-chaos-division',
      order: 5,
      actLabel: 'ACT II',
      title: 'The Overtime Collision',
      locationName: 'Loading Dock & Soundstage A',
      summary:
        'Promoted to studio coordination, you walk straight into Ignite stress-ball handouts, a loading-curb standoff with Parking Enforcement, and two booked crews colliding over Studio A overtime.',
      guideCheckIn:
        'Welcome to studio floor duty, Rookie. Parking Enforcement is on the dock and two legitimate programs just overlapped in Studio A.',
      unlockRule: {
        requiresCompletedStageIds: ['stage-04-iron-decree'],
      },
      introSequence: {
        id: 'stage-05-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "Midterm production crunch is peak chaos outside the desk today, Rookie. Loading Dock 2 has a cube van bottleneck, and Soundstage A is booked back-to-back with zero buffer.",
          },
        ],
      },
      encounters: [
        {
          id: 's5-e1-unstable-wing',
          order: 1,
          kind: 'STANDARD',
          title: 'The Late Midterm Destress Pop-Up',
          subtitle: 'Ignite’s Studio Doorway Wellness Blitz',
          description:
            'Ignite sets up a ringing wellness table right across the studio double doors, blocking dolly pushers while enthusiastically offering you a foam stress ball.',
          opponentCharacterId: 'ignite-rep',
          difficulty: 'TECHNOLOGIST',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Wellness Table Roadblock',
            cards: buildRoster(
              5,
              [6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 25],
              [23],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s5-e1',
              title: 'Neon Foam Stress Lens',
              body: 'Squeezy promotional stress ball reading "HUGS NOT BUGS" left blocking the studio floor fire wedge.',
            },
          ],
          preMatchDialogue: {
            id: 's5-e1-pre',
            lines: [
              {
                speakerId: 'ignite-rep',
                position: 'RIGHT',
                text: "MIDTERM DESTRESS POP-UP!! Grab a stress ball, Rookie! No worries about the grip crew behind you — wellness takes zero scheduling!!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "There is a four-hundred-pound dolly waiting behind them, Rookie. Gently steer the Wellness Wagon out of the doorway.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's5-e1-win',
            lines: [
              {
                speakerId: 'ignite-rep',
                position: 'RIGHT',
                text: "OMG so grounded today!! Keep those stress balls handy — we're bringing a whole confetti cannon to help you at Shorts Screening!!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Confetti cannon... file that under problems for December, Rookie. Run outside — Parking Enforcement has our student cube van cornered!",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's5-e1-loss',
            lines: [
              {
                speakerId: 'ignite-rep',
                position: 'RIGHT',
                text: "Looks like someone STILL needs a five-minute guided stretch!! Free granola bars right here!!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Break through the pop-up tempo before the grip team loses half their studio window, Rookie.",
              },
            ],
          },
        },
        {
          id: 's5-e2-experimental-ops',
          order: 2,
          kind: 'STANDARD',
          title: 'The Cube Van Showdown',
          subtitle: 'Loading Zone Citation Standoff',
          description:
            'Parking Enforcement tries to ticket a student film cube van mid-load while the crew quietly finishes packing and drives off behind them.',
          opponentCharacterId: 'parking-enforcement',
          difficulty: 'COORDINATOR',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Loading Curb Citation Deck',
            cards: buildRoster(
              5,
              [6, 7, 8, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23],
              [25],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s5-e2-power-surge',
              cardIds: ['bw-s1-022'],
              unlockTier: 'STANDARD',
              label: 'Emergency Power Surge',
              description: 'Unlocked Emergency Power Surge for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's5-e2-pre',
            lines: [
              {
                speakerId: 'parking-enforcement',
                position: 'RIGHT',
                text: "Plate check. Five-minute active loading curb, you're at minute seven, and the driver stepped inside for sandbags. This pad is already warm — clear the bay or take the citation.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Keep him talking cleanly on active production dispatch policy while the film students slide the last dolly ramp aboard, Rookie!",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's5-e2-win',
            lines: [
              {
                speakerId: 'parking-enforcement',
                position: 'RIGHT',
                text: "Now listen to Subsection 4B — wait. Where did the cube van go? That loading bay was occupied four seconds ago! ...Zero vehicle, zero ticket. Moving on.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Empty bay, zero fine issued, full kit away safely. Next stop inside Studio A — Media Comm and Film Prod are locked in overtime.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's5-e2-loss',
            lines: [
              {
                speakerId: 'parking-enforcement',
                position: 'RIGHT',
                text: "Time expired on the curb timer — pen hits paper unless someone moves that tailgate right now.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Buy the crew thirty more seconds of tempo, Rookie! Stall that citation cleanly.",
              },
            ],
          },
        },
        {
          id: 's5-e3-boss-jester',
          order: 3,
          kind: 'BOSS',
          title: 'The Studio Overtime Crisis',
          subtitle: 'Media Communications vs. Film Production',
          description:
            'Media Communications runs over time wrapping fragile studio strobes while Film Production waits outside with a full set crew — two fair claims, one clock.',
          opponentCharacterId: 's5-studio-clash',
          difficulty: 'COORDINATOR',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Double-Booked Studio Floor',
            cards: buildRoster(
              5,
              [6, 7, 8, 12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23],
              [24],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s5-e3-zeke',
              cardIds: ['bw-s1-005'],
              unlockTier: 'BOSS_SPECIAL',
              label: 'Zeke Sterling, Chaos Director',
              description: 'Unlocked CHAOS Supervisor Zeke Sterling for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's5-e3-pre',
            lines: [
              {
                speakerId: 'media-comm-lead',
                position: 'RIGHT',
                text: "Wait — we still need twelve minutes to power down our portrait strobes and calibrate color cards safely! If we rush these cases into the hall, bulbs blow!",
              },
              {
                speakerId: 'film-prod-lead',
                position: 'RIGHT',
                text: "Our booked slot started at 14:00 sharp and twelve crew members are standing behind me holding wall flats! Nobody here is wrong, Rookie — call the turnover cleanly!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Two valid programs, zero villains, one shared soundstage. Balance the pack-out and stage handoff before both shoots stall out!",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's5-e3-win',
            lines: [
              {
                speakerId: 'media-comm-lead',
                position: 'RIGHT',
                text: "Strobes boxed cleanly into the side bay — we didn't drop a single modifier. Appreciate the breathing room, Rookie.",
              },
              {
                speakerId: 'film-prod-lead',
                position: 'RIGHT',
                text: "Flats are rolling straight onto the clear floor with a five-minute load-in corridor. Both shoots saved — nice call!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Textbook mediation, Rookie. You didn't take sides — you made the room work for both crews. Onward to finals week buildup.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's5-e3-loss',
            lines: [
              {
                speakerId: 'media-comm-lead',
                position: 'RIGHT',
                text: "Look, we had to pull strobe carts half-strapped into the alcove just to stay legal — nobody likes a messy handover.",
              },
              {
                speakerId: 'film-prod-lead',
                position: 'RIGHT',
                text: "Our lighting grid goes up fifteen minutes late anyway, and we still lose setup time on the back end.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Fair compromise fell apart mid-shift, Rookie. Rebalance the lane timing and mediate that turnover cleanly.",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
    // =========================================================================
    // ACT III — THE FINAL PUSH
    // =========================================================================
    {
      id: 'stage-06-war-of-departments',
      order: 6,
      actLabel: 'ACT III',
      title: 'Dead Week Crunch',
      locationName: 'East Wing Hall & Return Cage',
      summary:
        'Winter descends as Dead Week crushes every reservation shelf: Security locks up early in snowstorms, Susan Murry’s buried Shorts Screening doc turns up, and an unbooked thesis crew tries raiding reserved carts.',
      guideCheckIn:
        'Winter crunch is here, Rookie. Hold reservation fairness against thesis panic — every promised Shorts Screening reel depends on it.',
      unlockRule: {
        requiresCompletedStageIds: ['stage-05-chaos-division'],
      },
      introSequence: {
        id: 'stage-06-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "Dead Week just turned the return hall upside down, Rookie. Early snowstorms moved building lockup forward, faculty reservations are buried in email backlogs, and fourth-year crews are hunting spare gear anywhere they can see it.",
          },
        ],
      },
      encounters: [
        {
          id: 's6-e1-divided-front',
          order: 1,
          kind: 'STANDARD',
          title: 'The After-Hours Lockup',
          subtitle: 'Snowy Corridor Cutoff vs. Incoming Returns',
          description:
            'Winter lockup arrives right as two returning gear carts roll off the freight elevator, forcing you to mediate between Matt and Security.',
          opponentCharacterId: 'security-guard',
          difficulty: 'COORDINATOR',
          battlefieldTheme: 'CHRISTMAS_FANTASY',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Winter Lockup Protocol',
            cards: buildRoster(
              3,
              [6, 7, 8, 11, 12, 13, 14, 15, 16, 18, 19, 20, 22, 24],
              [23],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s6-e1',
              title: 'December Freight Door Pass',
              body: 'Five-minute grace allowance signed by Security under one condition: "Keep wet dolly tires off the freshly salted lobby tile."',
            },
          ],
          preMatchDialogue: {
            id: 's6-e1-pre',
            lines: [
              {
                speakerId: 'security-guard',
                position: 'RIGHT',
                text: "Weather alert moved east doors to early seal. Matt says one more kit cart is coming up the lift, but my logbook says cutoff was five minutes ago.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "If those cases lock outside overnight in freezing rain, batteries die before Shorts Screening check. Hold the handover window open cleanly, Rookie!",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's6-e1-win',
            lines: [
              {
                speakerId: 'security-guard',
                position: 'RIGHT',
                text: "Two carts rolled clear inside three minutes flat and the latch catches on click. Fair work — stay warm down here.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Saved forty battery packs from a snowdrift, Rookie. Check the mail slot — Susan Murry just ran back downstairs.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's6-e1-loss',
            lines: [
              {
                speakerId: 'security-guard',
                position: 'RIGHT',
                text: "Cutoff clock hit zero. After-hours drop form goes through overnight receiving now.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Do not let the lockup timer catch us flat-footed, Rookie. Tighten your opening turns and keep that shutter up.",
              },
            ],
          },
        },
        {
          id: 's6-e2-broken-alliance',
          order: 2,
          kind: 'STANDARD',
          title: 'The Buried Reservation',
          subtitle: 'Susan Murry’s 4,847-Email Treasure Hunt',
          description:
            'Fourteen documentary reels need transfer decks for the Shorts Screening, and Susan’s approval form sits buried somewhere inside inbox #4,847.',
          opponentCharacterId: 'susan-murry',
          difficulty: 'COORDINATOR',
          battlefieldTheme: 'CHRISTMAS_FANTASY',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Overdue Thread Avalanche',
            cards: buildRoster(
              2,
              [6, 7, 8, 10, 13, 14, 15, 16, 17, 19, 20, 22, 23, 26],
              [21],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s6-e2-weekend-overtime',
              cardIds: ['bw-s1-026'],
              unlockTier: 'STANDARD',
              label: 'Weekend Overtime Mandate',
              description: 'Unlocked Weekend Overtime Mandate for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's6-e2-pre',
            lines: [
              {
                speakerId: 'susan-murry',
                position: 'RIGHT',
                text: "Okay don't panic — I definitely booked the Shorts Screening documentary transfer rig back in October! Wait, or was it an archived CC chain under 'Urgent Maybe'?!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Find the legitimate timestamp cleanly before the weekend bay locks down, Rookie. Zero unverified gear, zero left-behind docs.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's6-e2-win',
            lines: [
              {
                speakerId: 'susan-murry',
                position: 'RIGHT',
                text: "Thread #4,847, October 19th, CC'd Vicky! Honestly you are better than a search bar. Every doc reel is officially locked in for Shorts Screening!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Verified by timestamp and backed on paper. Brace yourself, Rookie — an unbooked fourth-year crew is marching straight toward the reserved cage.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's6-e2-loss',
            lines: [
              {
                speakerId: 'susan-murry',
                position: 'RIGHT',
                text: "That one turned out to be a catering receipt from November! Give me one second while I check my sent folder again...",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Cut through the clutter faster this time, Rookie — lock board control and trace that thread clean.",
              },
            ],
          },
        },
        {
          id: 's6-e3-boss-marshal',
          order: 3,
          kind: 'BOSS',
          title: 'The Thesis Film Emergency',
          subtitle: 'Fourth-Year Production Director vs. Reservation Fairness',
          description:
            'An unbooked Fourth-Year Thesis Student tries to raid gear assigned to three first-year and second-year bookings ahead of final shoot cutoff.',
          opponentCharacterId: 'thesis-student',
          difficulty: 'DEPARTMENT_HEAD',
          battlefieldTheme: 'CHRISTMAS_FANTASY',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Unbooked Thesis Raid',
            cards: buildRoster(
              3,
              [6, 7, 8, 11, 13, 14, 15, 16, 18, 20, 21, 22, 23, 26],
              [24],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s6-e3',
              title: 'Counter Fairness Pledge',
              body: '"Reserved kits belong to the crew that booked on time — not the loudest call sheet in the hallway." Counter rule posted beside Cage 1.',
            },
          ],
          preMatchDialogue: {
            id: 's6-e3-pre',
            lines: [
              {
                speakerId: 'thesis-student',
                position: 'RIGHT',
                text: "Look, my thesis film premieres at the Shorts Screening! Our sound op cancelled, my truck is downstairs, and those three second-year carts look identical — just let me swap labels!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Do NOT let anyone strip another student's reserved equipment order, Rookie. If it's unbooked, build from spare shelf stock — hold the fairness line!",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's6-e3-win',
            lines: [
              {
                speakerId: 'thesis-student',
                position: 'RIGHT',
                text: "...Okay. You're right — breaking someone else's morning booking would tank their shoot too. Show me whatever unreserved backup stands are still legal.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Not one reserved tag broken, and you still got them moving with legal spares. Shorts Screening week opens tomorrow, Rookie — be ready.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's6-e3-loss',
            lines: [
              {
                speakerId: 'thesis-student',
                position: 'RIGHT',
                text: "A call sheet in production doesn't pause for paperwork! Wait till I call upstairs about spare tripods!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Hold firm on reservation fairness, Rookie. Defend the cage tags and shut down the shelf raid.",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
    {
      id: 'stage-07-final-audit',
      order: 7,
      actLabel: 'ACT III',
      title: 'Shorts Screening Crisis',
      locationName: 'Screening Room Booth & Dispatch Desk',
      summary:
        'Shorts Screening arrives in full chaos: Megan inspects every cable lane, Garret collides on live-feed audio, and friendly Showcase Producer Eva floods Matt into total bandwidth collapse until Vicky Kao and the Rookie rescue the schedule.',
      guideCheckIn:
        'Shorts Screening day, Rookie — safety check, audio check, and Eva is changing room specs by the text message. Keep your head up.',
      unlockRule: {
        requiresCompletedStageIds: ['stage-06-war-of-departments'],
      },
      introSequence: {
        id: 'stage-07-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "Alright Rookie — Shorts Screening goes live tonight. Projection booth needs clear power runs, live Q&A mics need gain staging, and my phone hasn't stopped buzzing from Eva since six in the morning.",
          },
        ],
      },
      encounters: [
        {
          id: 's7-e1-hall-records',
          order: 1,
          kind: 'STANDARD',
          title: 'Shorts Screening Safety Check',
          subtitle: 'Megan Naylor’s Pre-Show Theatre Walkthrough',
          description:
            'Megan Naylor runs a friendly, thorough final safety pass across projection carts, gaffer-taped power drops, and crowded screening-room exits.',
          opponentCharacterId: 'megan-naylor',
          difficulty: 'DEPARTMENT_HEAD',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Screening Fire-Lane Audit',
            cards: buildRoster(
              2,
              [6, 7, 8, 10, 12, 13, 14, 15, 17, 19, 20, 22, 24, 26],
              [23],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s7-e1',
              title: 'Screening Floor Gaffer Map',
              body: 'Two rolls of neon yellow gaffer tape and Megan’s neat margin note: "Audience aisles clear, power drops bridged. Have a great show!"',
            },
          ],
          preMatchDialogue: {
            id: 's7-e1-pre',
            lines: [
              {
                speakerId: 'megan-naylor',
                position: 'RIGHT',
                text: "Big night for the students! Quick friendly check before doors open — love the lighting tree, just need every projector cable taped down flat and both rear exits completely clear.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "No shortcuts before three hundred guests walk in, Rookie. Clear every hazard on the floor.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's7-e1-win',
            lines: [
              {
                speakerId: 'megan-naylor',
                position: 'RIGHT',
                text: "Fire lanes clear, mats taped, extinguisher pins intact. You're officially green for audience seating — break a leg tonight!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Safety sign-off complete. Heads up inside the booth — Garret's patching Q&A soundcheck right now.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's7-e1-loss',
            lines: [
              {
                speakerId: 'megan-naylor',
                position: 'RIGHT',
                text: "Oop, one projector power cord is still cutting across the side aisle! Let's fix that run before I sign off doors.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Lock down your lane discipline and finish Megan's checklist clean, Rookie.",
              },
            ],
          },
        },
        {
          id: 's7-e2-audit-tribunal',
          order: 2,
          kind: 'STANDARD',
          title: 'The Live-Feed Audio Scramble',
          subtitle: 'Garret Kerr’s Soundcheck Collision',
          description:
            'Garret Kerr arrives mid-soundcheck with wireless Q&A packs, panel feeds, and unfinished Folly Room banter testing your booth coordination under deadline.',
          opponentCharacterId: 'garret-kerr',
          difficulty: 'DEPARTMENT_HEAD',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Q&A Wireless Patch',
            cards: buildRoster(
              4,
              [6, 7, 8, 12, 13, 14, 15, 16, 19, 20, 21, 22, 23, 26],
              [25],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s7-e2',
              title: 'Booth Patch Legend',
              body: 'Masking tape strip along channels 1-8: "Panel Handhelds 1-3, Reel Stereo 4-5, DO NOT UNPLUG 6 BEFORE CREDITS."',
            },
          ],
          preMatchDialogue: {
            id: 's7-e2-pre',
            lines: [
              {
                speakerId: 'garret-kerr',
                position: 'RIGHT',
                text: "Look who survived Folly Room month! Two student directors swapped wireless receivers in the green room and doors open in twenty — let's see your booth routing!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Match frequency allocations clean and keep feedback off the house PA, Rookie. Prove the Booking Centre holds soundcheck too.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's7-e2-win',
            lines: [
              {
                speakerId: 'garret-kerr',
                position: 'RIGHT',
                text: "Crystal level on every mic, zero hum on the house rig, and nobody tripped an XLR. Okay Rookie — you run a sharper patch bay than half my seniors.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Audio is dialed. Brace yourself out in the foyer — Eva just called twice while texting three new Shorts Screening updates.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's7-e2-loss',
            lines: [
              {
                speakerId: 'garret-kerr',
                position: 'RIGHT',
                text: "Channel 3 just squawked feedback straight into the sub! Reset the gain bus and patch it cleanly!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Mute the overload and lock your board sequencing before the house lights drop, Rookie.",
              },
            ],
          },
        },
        {
          id: 's7-e3-boss-auditor',
          order: 3,
          kind: 'BOSS',
          title: 'Shorts Screening Communications Crash',
          subtitle: 'Eva’s Flood of Texts, Emails & Last-Minute Updates',
          description:
            'Warm, enthusiastic Showcase Producer Eva unleashes a friendly tornado of contradictory schedule updates that breaks Matt’s inbox until Vicky Kao steps in beside the Rookie to rally the show.',
          opponentCharacterId: 'eva-producer',
          difficulty: 'DEPARTMENT_HEAD',
          battlefieldTheme: 'FILM_STUDIO',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Showcase Dispatch Avalanche',
            cards: buildRoster(
              2,
              [6, 7, 8, 9, 10, 13, 14, 15, 17, 20, 22, 23, 24, 26],
              [16],
            ),
          },
          rewards: [
            {
              type: 'CARD_UNLOCK',
              id: 'unlock-s7-e3-helena',
              cardIds: ['bw-s1-009'],
              unlockTier: 'BOSS_SPECIAL',
              label: 'Prof Helena Thorne',
              description: 'Unlocked Faculty powerhouse Prof Helena Thorne for your Story campaign pool.',
            },
          ],
          preMatchDialogue: {
            id: 's7-e3-pre',
            lines: [
              {
                speakerId: 'eva-producer',
                position: 'RIGHT',
                text: "Hiiiii team!! So excited for Shorts Screening! Wait — did Matt get my email about swapping Reel 4, plus the two texts about adding a podium mic and moving green-room chairs?! Oh wait, someone's calling me back — hold on!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Forty-seven unread updates in six minutes... Rookie, my ticket board just froze and I am losing the thread order.",
              },
              {
                speakerId: 'vicky-kao',
                position: 'LEFT',
                text: "Breathe, Matt — step back and check the intake sheet. Rookie, take lead on the live dispatch board with me and lock one final Shorts Screening run-of-show!",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's7-e3-win',
            lines: [
              {
                speakerId: 'eva-producer',
                position: 'RIGHT',
                text: "WAIT — one single shared clipboard and ZERO missing mics?! Rookie, Vicky, you two are actual heroes! Lights are dimming, Shorts Screening is GO!!",
              },
              {
                speakerId: 'vicky-kao',
                position: 'LEFT',
                text: "Clean handoff, Matt's inbox is back online, and every film rolled cleanly. One more week left on the calendar, Rookie — finals week clearance.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's7-e3-loss',
            lines: [
              {
                speakerId: 'eva-producer',
                position: 'RIGHT',
                text: "Wait, sorry!! I just sent one tiny clarifying text to three group chats — let me read you the new reel order real fast!",
              },
              {
                speakerId: 'vicky-kao',
                position: 'LEFT',
                text: "Cut through the cross-channel noise, Rookie. Freeze one canonical checklist on the board and hold it steady.",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
    {
      id: 'stage-08-battle-for-booking-centre',
      order: 8,
      actLabel: 'ACT III',
      title: 'The Final Clearance',
      locationName: 'Examination Hall & Main Cage',
      summary:
        'Shorts Screening wraps in triumph, leaving only end-of-semester return clearance: final-bell walk-ins, Michael Gilman’s pre-finals gauntlet, and Jeff Winch’s ultimate academic challenge.',
      guideCheckIn:
        'Final push, Rookie. Last semester returns, Gilman on the cart check, and Jeff Winch waiting at the end of the hall.',
      unlockRule: {
        requiresCompletedStageIds: ['stage-07-final-audit'],
      },
      introSequence: {
        id: 'stage-08-intro',
        lines: [
          {
            speakerId: 'matt-supervisor',
            position: 'LEFT',
            text: "We pulled off Shorts Screening without losing a single projector, Rookie. One afternoon stands between us and winter break: clear the final equipment wave, survive Michael Gilman's cart review, and earn final clearance from Jeff Winch.",
          },
        ],
      },
      encounters: [
        {
          id: 's8-e1-last-defenders',
          order: 1,
          kind: 'STANDARD',
          title: 'The Final-Bell Return Rush',
          subtitle: 'First-Year Cohort Last-Minute Drop-Off',
          description:
            'Your recurring First-Year Student sprints back from their final shoot with an entire crew’s worth of kits, signed forms, and zero time before the return bell.',
          opponentCharacterId: 'first-year-student',
          difficulty: 'DEPARTMENT_HEAD',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Final-Bell Return Stampede',
            cards: buildRoster(
              3,
              [6, 7, 8, 9, 11, 13, 14, 15, 16, 18, 21, 22, 24, 26],
              [23],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s8-e1',
              title: 'Zero-Overdue Stamp',
              body: 'Clean ink mark across the final return sheet — signed agreements on file, batteries accounted for, zero panicked tears.',
            },
          ],
          preMatchDialogue: {
            id: 's8-e1-pre',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Look! Signed forms, workshop card, batteries charged, lens caps actually on the lenses!! Can I clear all four kits before the 5:00 cutoff?!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "How the cohort turns around in one semester, Rookie. Clear every barcoded tag cleanly and send them into winter break green.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's8-e1-win',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Wait — zero late fees?! Thanks for not yelling at us back in week one, Booking Desk!! See you next semester!!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Return shelves are spotless, Rookie. Only two hurdles remain down the hall — Michael Gilman's pre-finals sweep first.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's8-e1-loss',
            lines: [
              {
                speakerId: 'first-year-student',
                position: 'RIGHT',
                text: "Hold on, wait — I found three SD cards still inside Case B! Let me empty these out and retry the window!",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Do not miss a slot during the 5:00 rush, Rookie. Sweep the counter cleanly.",
              },
            ],
          },
        },
        {
          id: 's8-e2-original-order',
          order: 2,
          kind: 'STANDARD',
          title: "Gilman's Pre-Finals Gauntlet",
          subtitle: 'Archive Cart Verification Before Examination',
          description:
            'Michael Gilman intercepts the final archive return cart with one last deadpan endurance drill before clearing your path to Jeff Winch.',
          opponentCharacterId: 'michael-gilman',
          difficulty: 'DEPARTMENT_HEAD',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Finals Week Screening Rig',
            cards: buildRoster(
              4,
              [6, 7, 8, 9, 12, 13, 14, 15, 16, 19, 21, 22, 23, 26],
              [20],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s8-e2',
              title: 'Gilman’s Double-Feature Slip',
              body: 'Handwritten return note reading: "Troll 2 screening projector returned cool. Nilbog approves your turnaround speed."',
            },
          ],
          preMatchDialogue: {
            id: 's8-e2-pre',
            lines: [
              {
                speakerId: 'michael-gilman',
                position: 'RIGHT',
                text: "Last cart before exams. Everything rewound, clean heads, and if I spot one mislabeled Troll 2 tape box, neither of us goes home. Impress me.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Wait until he finishes checking the cassette tabs, Rookie. Beat him clean and Jeff Winch is right behind that door.",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's8-e2-win',
            lines: [
              {
                speakerId: 'michael-gilman',
                position: 'RIGHT',
                text: "Immaculate labeling. Sharp pacing. Even a 1980s rock montage could not slow that down. Jeff Winch is ready for you inside.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Michael Gilman's seal of approval in one shot. Steady breathing, Rookie — Jeff Winch is the final exam of the whole Booking Centre.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's8-e2-loss',
            lines: [
              {
                speakerId: 'michael-gilman',
                position: 'RIGHT',
                text: "Tape's unrewound. Unacceptable. Reset the counter and try that screening rig again.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Watch his mid-game traps, Rookie. Keep your card advantage intact and clear the cart.",
              },
            ],
          },
        },
        {
          id: 's8-e3-boss-first-registrar',
          order: 3,
          kind: 'BOSS',
          title: 'The Ultimate Academic Challenge',
          subtitle: 'Jeff Winch’s Comprehensive Booking Clearance',
          description:
            'Knowledgeable, fair, and relentlessly thorough, Senior Faculty Examiner Jeff Winch delivers the definitive test of Booking Centre mastery.',
          opponentCharacterId: 'jeff-winch',
          difficulty: 'THESIS_DEFENCE',
          battlefieldTheme: 'RENTAL_CENTRE',
          opponentDeck: {
            strategy: 'FIXED_ROSTER',
            deckName: 'Senior Academic Rubric',
            cards: buildRoster(
              5,
              [6, 7, 8, 9, 12, 13, 15, 16, 20, 21, 22, 23, 24, 26],
              [14],
            ),
          },
          rewards: [
            {
              type: 'LORE_ENTRY',
              id: 'lore-s8-e3',
              title: 'Jeff Winch Final Clearance Seal',
              body: 'Red academic stamp marked PASSED above one brief note: "Long readings respected. Booking Centre rules upheld under real semester load."',
            },
          ],
          preMatchDialogue: {
            id: 's8-e3-pre',
            lines: [
              {
                speakerId: 'jeff-winch',
                position: 'RIGHT',
                text: "First semester counter hire, correct? Matt and Vicky both noted how you handled Shorts Screening and studio triage. Good — I appreciate fairness and earned preparation.",
              },
              {
                speakerId: 'jeff-winch',
                position: 'RIGHT',
                text: "You know campus reputation: long readings, tough exams, zero free passes. Same standard applies to Booking Centre final clearance — if you can't beat me, you can't graduate. Let's begin.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "Everything you learned from Window One to Shorts Screening goes on this table, Rookie. Show Jeff Winch how the HAMS Booking Centre runs!",
              },
            ],
          },
          postVictoryDialogue: {
            id: 's8-e3-win',
            lines: [
              {
                speakerId: 'jeff-winch',
                position: 'RIGHT',
                text: "Clean math, zero wasted shifts, and you answered every policy edge case on the board. Fair victory — the HAMS Booking Centre is in capable hands.",
              },
              {
                speakerId: 'vicky-kao',
                position: 'LEFT',
                text: "Semester closed, shelves zeroed out, and every Shorts Screening kit accounted for. Earned every stamp on that clear sheet, Rookie.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "First semester officially cleared, Rookie. Take a breath — you just mastered the Booking Centre.",
              },
            ],
          },
          postDefeatDialogue: {
            id: 's8-e3-loss',
            lines: [
              {
                speakerId: 'jeff-winch',
                position: 'RIGHT',
                text: "Good fundamentals, but the final section tests every weak link in your syllabus. Review your deck synergy and take the exam again.",
              },
              {
                speakerId: 'matt-supervisor',
                position: 'LEFT',
                text: "You went toe-to-toe with the toughest exam in the building on your first semester, Rookie. Tweak your championship list and take final clearance!",
              },
            ],
          },
        },
      ],
      rewards: [],
    },
  ],
  completionRewards: [
    {
      type: 'STORY_DECK_UNLOCK',
      id: 'story_championship_fall_bc',
      deckName: 'Booking Centre Honours Championship Roster',
      cards: buildRoster(
        5,
        [6, 7, 8, 9, 12, 13, 15, 16, 19, 20, 21, 22, 23, 26],
        [24],
      ),
    },
    {
      type: 'LORE_ENTRY',
      id: 'lore-epilogue-master-ledger',
      title: 'Epilogue: End of First Semester',
      body: 'With Shorts Screening wrapped, Garret’s XLR stands returned intact, and Jeff Winch’s clearance stamped in red ink, the Rookie closes the cage gate on a chaotic, unforgettable first semester.',
    },
  ],
});
