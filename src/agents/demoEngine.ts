import type {
  AuditIssue,
  BudgetItem,
  ChecklistItem,
  EventInput,
  EventType,
  MastermindPlan,
  MastermindStep,
  ScheduleItem,
  WorkhorseStepOutput,
} from '../types/event';
import { formatINR, minutesToTime, timeToMinutes } from '../lib/format';
import { reconcileBudget, runDeterministicAuditChecks } from '../lib/planChecks';

interface StepTemplate {
  id: string;
  order: number;
  title: string;
  category: string;
  description: string;
  sharePct: number;
  offsetStartMin: number;
  durationMin: number;
  canRunInParallel: boolean;
  dependsOn: string[];
  owner: string;
  activityTitle: string;
  location: string;
  tasks: Array<{ task: string; daysBefore: number; priority: 'high' | 'medium' | 'low' }>;
}

const EVENT_TEMPLATES: Record<EventType, StepTemplate[]> = {
  'College Fest': [
    {
      id: 'step-1',
      order: 1,
      title: 'Venue Setup & Permissions',
      category: 'Venue & Permits',
      description:
        'Lock auditorium/campus grounds, campus NOC, fire/sound clearances, and stage layout.',
      sharePct: 22,
      offsetStartMin: -60,
      durationMin: 60,
      canRunInParallel: false,
      dependsOn: [],
      owner: 'Core Operations Lead',
      activityTitle: 'Venue Handover, Stage Rigging & Gate Readiness',
      location: 'Main Campus Ground',
      tasks: [
        {
          task: 'Secure campus administration NOC, municipal sound permit, and fire clearance',
          daysBefore: 21,
          priority: 'high',
        },
        {
          task: 'Finalize stage blueprint, barricade map, and seating layout',
          daysBefore: 10,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Catering & Hydration Stations',
      category: 'Catering & Refreshments',
      description:
        'Arrange student/guest meal boxes, hydration counters, and vendor hygiene checks.',
      sharePct: 26,
      offsetStartMin: 180,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Hospitality Coordinator',
      activityTitle: 'Lunch & Hydration Counter Service',
      location: 'Food Court Zone',
      tasks: [
        {
          task: 'Confirm caterer headcount buffer (+10%) and food-grade packaging',
          daysBefore: 7,
          priority: 'high',
        },
        {
          task: 'Set up 4 drinking water dispensers and volunteer serving rota',
          daysBefore: 2,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-3',
      order: 3,
      title: 'AV, Lighting & Tech Booth',
      category: 'Audio-Visual & Tech',
      description: 'Sound system, wireless mics, LED backdrop, and stage cue console.',
      sharePct: 16,
      offsetStartMin: 0,
      durationMin: 45,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Tech & Sound Lead',
      activityTitle: 'Registration Desk Open & AV Soundcheck',
      location: 'Main Auditorium / Stage',
      tasks: [
        {
          task: 'Test mixer, 4 wireless microphones, projector/LED wall, and spare cables',
          daysBefore: 1,
          priority: 'high',
        },
        {
          task: 'Collect performer backing tracks and slide decks onto master show laptop',
          daysBefore: 2,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Keynote, Competitions & Pro-Show',
      category: 'Program & Entertainment',
      description: 'Inauguration ceremony, flagship tech/cultural competitions, and headline act.',
      sharePct: 18,
      offsetStartMin: 45,
      durationMin: 135,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Program & Stage Director',
      activityTitle: 'Inaugural Keynote & Flagship Fest Events',
      location: 'Main Stage',
      tasks: [
        {
          task: 'Confirm emcee script, judge scorecards, and prize certificates',
          daysBefore: 5,
          priority: 'high',
        },
        {
          task: 'Schedule artist green-room hospitality and stage changeover cues',
          daysBefore: 3,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-5',
      order: 5,
      title: 'Decor, Signage & Registration',
      category: 'Decor & Marketing',
      description: 'Entrance arch, directional standees, QR check-in desks, and ID wristbands.',
      sharePct: 10,
      offsetStartMin: 240,
      durationMin: 90,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Design & PR Lead',
      activityTitle: 'Cultural Showcase, Finals & Awards Ceremony',
      location: 'Main Stage',
      tasks: [
        {
          task: 'Print directional wayfinding banners, stage backdrop, and QR badges',
          daysBefore: 6,
          priority: 'medium',
        },
        {
          task: 'Launch social media countdown and send SMS/email venue map to attendees',
          daysBefore: 4,
          priority: 'low',
        },
      ],
    },
    {
      id: 'step-6',
      order: 6,
      title: 'Safety, Backup & Contingency Reserve',
      category: 'Safety & Contingency',
      description: 'Medical desk, power backup, weather contingency, and emergency cash buffer.',
      sharePct: 8,
      offsetStartMin: 330,
      durationMin: 45,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Safety & Logistics Officer',
      activityTitle: 'Closing Note, Crowd Dispersal & Venue Wrap-up',
      location: 'Entire Venue',
      tasks: [
        {
          task: 'Brief 10 volunteer marshals on crowd flow and emergency exit routes',
          daysBefore: 2,
          priority: 'high',
        },
      ],
    },
  ],
  Workshop: [
    {
      id: 'step-1',
      order: 1,
      title: 'Venue, Seating & Wi-Fi Infrastructure',
      category: 'Venue & Permits',
      description:
        'Book workshop hall, cluster seating, high-density Wi-Fi, and campus/venue approvals.',
      sharePct: 24,
      offsetStartMin: -45,
      durationMin: 45,
      canRunInParallel: false,
      dependsOn: [],
      owner: 'Workshop Host',
      activityTitle: 'Room Setup, Power Strips & Network Check',
      location: 'Seminar Hall',
      tasks: [
        {
          task: 'Obtain venue booking permission and verify power strips for every table',
          daysBefore: 14,
          priority: 'high',
        },
        {
          task: 'Test dedicated Wi-Fi bandwidth for simultaneous attendee downloads',
          daysBefore: 3,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Catering & Coffee Breaks',
      category: 'Catering & Refreshments',
      description: 'Welcome tea/coffee, working lunch or snack boxes, and hydration.',
      sharePct: 28,
      offsetStartMin: 150,
      durationMin: 45,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Hospitality Coordinator',
      activityTitle: 'Networking Lunch & Refreshment Break',
      location: 'Foyer Dining Area',
      tasks: [
        {
          task: 'Order tea/coffee urns, snack boxes, and reusable water cups',
          daysBefore: 5,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-3',
      order: 3,
      title: 'Hands-On Curriculum & Kits',
      category: 'Materials & Kits',
      description: 'Printed workbooks, badges, starter repo links, and mentor cheat-sheets.',
      sharePct: 18,
      offsetStartMin: 0,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Curriculum Lead',
      activityTitle: 'Participant Check-In & Workshop Kit Distribution',
      location: 'Registration Desk',
      tasks: [
        {
          task: 'Send pre-work setup guide and verify sample repository links',
          daysBefore: 4,
          priority: 'high',
        },
        {
          task: 'Print participant badges, feedback QR cards, and certificates',
          daysBefore: 3,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Instructor Sessions & Live Labs',
      category: 'Program & Instruction',
      description: 'Core teaching modules, live coding/exercise sprints, and Q&A.',
      sharePct: 16,
      offsetStartMin: 30,
      durationMin: 120,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Lead Instructor',
      activityTitle: 'Module 1-2: Core Concepts & Guided Hands-On Lab',
      location: 'Seminar Hall',
      tasks: [
        {
          task: 'Run full slide + live demo rehearsal with mentor TAs',
          daysBefore: 2,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-5',
      order: 5,
      title: 'AV Recording & Outreach',
      category: 'Audio-Visual & Marketing',
      description: 'Projector, collar mics, event photography, and post-event follow-up.',
      sharePct: 7,
      offsetStartMin: 195,
      durationMin: 90,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'AV & Media Lead',
      activityTitle: 'Capstone Sprint, Demos & Certificate Handover',
      location: 'Seminar Hall',
      tasks: [
        {
          task: 'Test HDMI/USB-C adapters, lapel mic batteries, and screen recording',
          daysBefore: 1,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-6',
      order: 6,
      title: 'Safety, Backup & Contingency',
      category: 'Safety & Contingency',
      description: 'Emergency kit, power backup for laptops/projector, and schedule buffer.',
      sharePct: 7,
      offsetStartMin: 285,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Operations Lead',
      activityTitle: 'Feedback Collection & Hall Wrap-Up',
      location: 'Seminar Hall',
      tasks: [
        {
          task: 'Verify backup hotspot router and spare projector bulb/adapter',
          daysBefore: 2,
          priority: 'medium',
        },
      ],
    },
  ],
  'Birthday Party': [
    {
      id: 'step-1',
      order: 1,
      title: 'Venue & Guest Access',
      category: 'Venue & Permits',
      description: 'Reserve party space, parking/society permissions, and seating zones.',
      sharePct: 22,
      offsetStartMin: -45,
      durationMin: 45,
      canRunInParallel: false,
      dependsOn: [],
      owner: 'Party Host',
      activityTitle: 'Venue Prep, Gift Table & Sound Check',
      location: 'Party Hall / Lawn',
      tasks: [
        {
          task: 'Confirm venue booking and residential/club sound permission',
          daysBefore: 14,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Food, Cake & Beverages',
      category: 'Catering & Cake',
      description: 'Custom birthday cake, starters, main meal/finger food, and cold drinks.',
      sharePct: 35,
      offsetStartMin: 90,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Food Coordinator',
      activityTitle: 'Cake Cutting Ceremony & Dinner Buffet',
      location: 'Dining Zone',
      tasks: [
        {
          task: 'Order birthday cake, serving knives, candles, and plates',
          daysBefore: 5,
          priority: 'high',
        },
        { task: 'Confirm final guest RSVP count with caterer', daysBefore: 2, priority: 'high' },
      ],
    },
    {
      id: 'step-3',
      order: 3,
      title: 'Theme Decor & Photo Booth',
      category: 'Decor & Ambience',
      description: 'Balloon arch, fairy lights, table centerpieces, and themed backdrop.',
      sharePct: 16,
      offsetStartMin: 0,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Decor Lead',
      activityTitle: 'Guest Welcome, Polaroid Corner & Drinks',
      location: 'Entrance & Photo Booth',
      tasks: [
        {
          task: 'Source balloons, backdrop banner, and biodegradable tableware',
          daysBefore: 6,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Games, Music & Return Gifts',
      category: 'Entertainment & Gifts',
      description: 'Curated playlist, interactive party games, and guest return-gift hampers.',
      sharePct: 15,
      offsetStartMin: 30,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Entertainment Host',
      activityTitle: 'Party Games, Trivia & Music Session',
      location: 'Activity Zone',
      tasks: [
        {
          task: 'Assemble return-gift bags and game prize vouchers',
          daysBefore: 4,
          priority: 'medium',
        },
        {
          task: 'Prepare offline backup playlist and Bluetooth/PA speaker',
          daysBefore: 1,
          priority: 'low',
        },
      ],
    },
    {
      id: 'step-5',
      order: 5,
      title: 'Invites & Photography',
      category: 'Invites & Media',
      description: 'Digital invitations, RSVP tracking, and candid photos.',
      sharePct: 5,
      offsetStartMin: 150,
      durationMin: 45,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Media Coordinator',
      activityTitle: 'Group Photos, Return Gifts & Goodbyes',
      location: 'Photo Booth',
      tasks: [
        {
          task: 'Send digital invites with Google Maps pin and parking note',
          daysBefore: 10,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-6',
      order: 6,
      title: 'Safety, Backup & Contingency',
      category: 'Safety & Contingency',
      description: 'First aid, spare power/extension cords, weather cover, and buffer.',
      sharePct: 7,
      offsetStartMin: 195,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Host Support',
      activityTitle: 'Cleanup & Venue Handover',
      location: 'Party Hall / Lawn',
      tasks: [
        {
          task: 'Pack waste bags, spare tissues, and emergency taxi numbers',
          daysBefore: 1,
          priority: 'low',
        },
      ],
    },
  ],
  Wedding: [
    {
      id: 'step-1',
      order: 1,
      title: 'Venue, Mandap & Permits',
      category: 'Venue & Permits',
      description:
        'Banquet/lawn booking, bridal rooms, valet coordination, and municipal permissions.',
      sharePct: 26,
      offsetStartMin: -90,
      durationMin: 90,
      canRunInParallel: false,
      dependsOn: [],
      owner: 'Wedding Planner',
      activityTitle: 'Vendor Load-In, Mandap Inspection & Hospitality Desk Setup',
      location: 'Main Lawn & Banquet',
      tasks: [
        {
          task: 'Lock venue contract, sound NOC, and valet parking permits',
          daysBefore: 30,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Catering & Live Counters',
      category: 'Catering & Hospitality',
      description: 'Welcome drinks, chaat/live counters, main banquet, and dessert bar.',
      sharePct: 32,
      offsetStartMin: 150,
      durationMin: 90,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'F&B Manager',
      activityTitle: 'Grand Banquet Dinner & Dessert Service',
      location: 'Dining Pavilion',
      tasks: [
        {
          task: 'Conduct menu tasting and confirm buffet line layout for smooth flow',
          daysBefore: 14,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-3',
      order: 3,
      title: 'Floral Decor & Lighting',
      category: 'Decor & Ambience',
      description: 'Stage/mandap florals, walkway lighting, table settings, and welcome signage.',
      sharePct: 18,
      offsetStartMin: 0,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Decor Director',
      activityTitle: 'Baraat Welcome, High Tea & Family Portraits',
      location: 'Entrance Courtyard',
      tasks: [
        {
          task: 'Approve floral palette, lighting mood board, and ceremony seating',
          daysBefore: 12,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Ceremony Rituals & Music',
      category: 'Ceremony & Entertainment',
      description: 'Ceremony timeline, DJ/shehnai audio cues, and family performances.',
      sharePct: 10,
      offsetStartMin: 60,
      durationMin: 90,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Ritual & Stage Coordinator',
      activityTitle: 'Main Ceremony Rituals & Varmala',
      location: 'Mandap Stage',
      tasks: [
        {
          task: 'Share minute-by-minute ritual cue sheet with priest, DJ, and photographers',
          daysBefore: 5,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-5',
      order: 5,
      title: 'Guest Logistics & Photography',
      category: 'Logistics & Media',
      description: 'Outstation guest shuttles, elder assistance, and photo/video coverage.',
      sharePct: 7,
      offsetStartMin: 240,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Guest Relations Lead',
      activityTitle: 'Reception Dance, Farewell & Guest Shuttles',
      location: 'Banquet Hall',
      tasks: [
        {
          task: 'Assign dedicated wheelchairs/ushers for elderly family members',
          daysBefore: 3,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-6',
      order: 6,
      title: 'Safety, Backup & Contingency',
      category: 'Safety & Contingency',
      description: 'Generator backup, medical attendant, fire safety, and rain canopy reserve.',
      sharePct: 7,
      offsetStartMin: 300,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Operations Lead',
      activityTitle: 'Gift Vaulting & Vendor Settlement',
      location: 'Admin Office',
      tasks: [
        {
          task: 'Confirm silent DG set fuel reserve and waterproof hanger option',
          daysBefore: 7,
          priority: 'high',
        },
      ],
    },
  ],
  'Corporate Meetup': [
    {
      id: 'step-1',
      order: 1,
      title: 'Venue, Security & Access',
      category: 'Venue & Permits',
      description: 'Conference venue booking, visitor passes, and building/fire compliance.',
      sharePct: 24,
      offsetStartMin: -45,
      durationMin: 45,
      canRunInParallel: false,
      dependsOn: [],
      owner: 'Workplace Ops Lead',
      activityTitle: 'Venue Check, Badge Printing & Stage Briefing',
      location: 'Conference Center',
      tasks: [
        {
          task: 'Confirm building security clearance and corporate venue approval',
          daysBefore: 14,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Catering & Networking Refreshments',
      category: 'Catering & Refreshments',
      description: 'Artisanal coffee/tea breaks, executive lunch, and evening mixers.',
      sharePct: 28,
      offsetStartMin: 150,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Hospitality Manager',
      activityTitle: 'Networking Lunch & Partner Booth Visits',
      location: 'Atrium Lounge',
      tasks: [
        {
          task: 'Finalize vegetarian/vegan/gluten-free menu split with caterer',
          daysBefore: 5,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-3',
      order: 3,
      title: 'AV, Livestream & Speaker Tech',
      category: 'Audio-Visual & Tech',
      description: 'Dual projection, confidence monitors, wireless mics, and recording.',
      sharePct: 18,
      offsetStartMin: 0,
      durationMin: 45,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'AV Engineer',
      activityTitle: 'Badge Check-In, Espresso & Speaker Mic Check',
      location: 'Lobby & Main Hall',
      tasks: [
        {
          task: 'Collect and test all speaker presentations on primary and backup laptops',
          daysBefore: 2,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Keynotes, Panel & Q&A',
      category: 'Program & Speakers',
      description: 'Opening remarks, lightning talks, moderated panel, and audience Q&A.',
      sharePct: 14,
      offsetStartMin: 45,
      durationMin: 105,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Program Chair',
      activityTitle: 'Keynote Address & Executive Panel Discussion',
      location: 'Main Auditorium',
      tasks: [
        {
          task: 'Send panel moderator prep questions and stage timing cards',
          daysBefore: 4,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-5',
      order: 5,
      title: 'Branding, Swag & Check-In',
      category: 'Branding & Comms',
      description: 'Digital check-in, lanyard badges, stage branding, and follow-up survey.',
      sharePct: 8,
      offsetStartMin: 210,
      durationMin: 75,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Community Manager',
      activityTitle: 'Breakout Roundtables & Lightning Demos',
      location: 'Breakout Rooms A & B',
      tasks: [
        {
          task: 'Prepare QR check-in tablets and branded welcome standees',
          daysBefore: 5,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-6',
      order: 6,
      title: 'Safety, Backup & Contingency',
      category: 'Safety & Contingency',
      description: 'Medical kit, UPS/backup power, inclement weather transit buffer, and reserve.',
      sharePct: 8,
      offsetStartMin: 285,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Ops Lead',
      activityTitle: 'Closing Takeaways & Networking Reception',
      location: 'Atrium Lounge',
      tasks: [
        {
          task: 'Verify UPS backup for AV rack and emergency evacuation briefing',
          daysBefore: 2,
          priority: 'high',
        },
      ],
    },
  ],
  Other: [
    {
      id: 'step-1',
      order: 1,
      title: 'Venue Setup & Permissions',
      category: 'Venue & Permits',
      description: 'Confirm venue booking, permits/NOC, and accessible seating plan.',
      sharePct: 24,
      offsetStartMin: -45,
      durationMin: 45,
      canRunInParallel: false,
      dependsOn: [],
      owner: 'Event Coordinator',
      activityTitle: 'Venue Preparation & Volunteer Briefing',
      location: 'Main Venue',
      tasks: [
        {
          task: 'Secure written venue permission and noise/safety clearances',
          daysBefore: 14,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Catering & Refreshments',
      category: 'Catering & Refreshments',
      description: 'Meals/snacks, drinking water, and service counters scaled to guest count.',
      sharePct: 28,
      offsetStartMin: 120,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Catering Lead',
      activityTitle: 'Refreshments & Community Meal Break',
      location: 'Dining Area',
      tasks: [
        {
          task: 'Finalize catering headcount and eco-friendly servingware',
          daysBefore: 5,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-3',
      order: 3,
      title: 'Decor & Ambience',
      category: 'Decor & Ambience',
      description: 'Welcome signage, lighting, and seating arrangement.',
      sharePct: 12,
      offsetStartMin: 0,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Design Lead',
      activityTitle: 'Guest Arrival & Check-In',
      location: 'Entrance Lobby',
      tasks: [
        { task: 'Print welcome board and directional signs', daysBefore: 4, priority: 'medium' },
      ],
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Main Program & Activities',
      category: 'Program & Activities',
      description: 'Core agenda sessions, interactive segments, and guest engagement.',
      sharePct: 18,
      offsetStartMin: 30,
      durationMin: 90,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Program Lead',
      activityTitle: 'Main Session & Interactive Activities',
      location: 'Main Hall',
      tasks: [
        {
          task: 'Confirm run-of-show cue sheet with speakers and hosts',
          daysBefore: 3,
          priority: 'high',
        },
      ],
    },
    {
      id: 'step-5',
      order: 5,
      title: 'AV, Outreach & Logistics',
      category: 'Audio-Visual & Logistics',
      description: 'Sound check, registration tracking, and guest communications.',
      sharePct: 10,
      offsetStartMin: 180,
      durationMin: 60,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Tech & Comms Lead',
      activityTitle: 'Closing Session & Group Feedback',
      location: 'Main Hall',
      tasks: [
        {
          task: 'Send reminder message with venue pin and schedule to attendees',
          daysBefore: 2,
          priority: 'medium',
        },
      ],
    },
    {
      id: 'step-6',
      order: 6,
      title: 'Safety & Contingency Reserve',
      category: 'Safety & Contingency',
      description: 'Emergency medical kit, power backup, weather plan, and reserve fund.',
      sharePct: 8,
      offsetStartMin: 240,
      durationMin: 30,
      canRunInParallel: true,
      dependsOn: ['step-1'],
      owner: 'Safety Lead',
      activityTitle: 'Dispersal & Venue Closeout',
      location: 'Main Venue',
      tasks: [
        {
          task: 'Assign safety marshal and verify emergency exit access',
          daysBefore: 2,
          priority: 'high',
        },
      ],
    },
  ],
};

function getDaysUntilEvent(eventDate: string, referenceDate?: string): number {
  const todayStr = referenceDate ?? new Date().toISOString().slice(0, 10);
  const diff =
    new Date(`${eventDate}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime();
  return Math.max(0, Math.round(diff / (1000 * 60 * 60 * 24)));
}

/**
 * Generates Mastermind step breakdown deterministically for Demo/Fallback mode.
 */
export function buildDemoMastermindPlan(input: EventInput): MastermindPlan {
  const templates = EVENT_TEMPLATES[input.eventType];
  const baseStart = timeToMinutes(input.startTime || '09:00');
  const venueLabel = input.venueType || 'Selected Venue';

  const steps: MastermindStep[] = templates.map((tpl) => {
    const startStr = minutesToTime(baseStart + tpl.offsetStartMin);
    const endStr = minutesToTime(baseStart + tpl.offsetStartMin + tpl.durationMin);
    const maxBudgetAmount = Math.round((input.budget * tpl.sharePct) / 100);
    return {
      id: tpl.id,
      order: tpl.order,
      title: tpl.title,
      category: tpl.category,
      description: `${tpl.description} Tailored for ${input.guests} guests at ${venueLabel}.`,
      maxBudgetSharePct: tpl.sharePct,
      maxBudgetAmount,
      timeWindow: `${startStr} - ${endStr}`,
      canRunInParallel: tpl.canRunInParallel,
      dependsOn: tpl.dependsOn,
    };
  });

  return {
    summary: `6-step execution plan for ${input.eventType} (${input.guests} guests, ${formatINR(input.budget)}) at ${venueLabel}, starting ${input.startTime || '09:00'}.`,
    steps,
  };
}

/**
 * Generates Workhorse step output in Demo/Fallback mode.
 * On round 1 without feedback, introduces realistic intentional flaws in step-2, step-4, and step-6
 * so Devil's Advocate catches them and triggers targeted Round 2 fixes.
 */
export function buildDemoWorkhorseStep(
  input: EventInput,
  step: MastermindStep,
  feedbackIssues: AuditIssue[] = [],
  round: number = 1,
  referenceDate?: string,
): WorkhorseStepOutput {
  const templates = EVENT_TEMPLATES[input.eventType];
  const tpl = templates.find((t) => t.id === step.id) ?? templates[0];
  if (!tpl) {
    throw new Error(`Missing demo template for step ${step.id}`);
  }

  const baseStart = timeToMinutes(input.startTime || '09:00');
  const daysLeft = getDaysUntilEvent(input.date, referenceDate);
  const clampDays = (d: number) => Math.min(d, daysLeft);

  // Round 1 intentionally creates a realistic 15-min overlap on step-4 and omits some essentials
  // so Devil's Advocate visibly catches and routes fixes back to Workhorse.
  const isRevision = round > 1 || feedbackIssues.length > 0;
  const overlapOffset = !isRevision && step.id === 'step-4' ? -15 : 0;

  const startMin = Math.max(0, baseStart + tpl.offsetStartMin + overlapOffset);
  const endMin = Math.min(23 * 60 + 50, startMin + tpl.durationMin);

  const scheduleItems: ScheduleItem[] = [
    {
      id: `sch-${step.id}`,
      stepId: step.id,
      startTime: minutesToTime(startMin),
      endTime: minutesToTime(endMin),
      activity: tpl.activityTitle,
      owner: tpl.owner,
      location: input.venueType ? `${tpl.location} (${input.venueType})` : tpl.location,
    },
  ];

  // On round 1, step-6 holds back 5% unallocated to demonstrate Devil's Advocate budget audit.
  const amountMultiplier = !isRevision && step.id === 'step-6' ? 0.85 : 1;
  const rawAmount = Math.round(step.maxBudgetAmount * amountMultiplier);
  const perGuest = Math.round(rawAmount / input.guests);

  const budgetItems: BudgetItem[] = [
    {
      stepId: step.id,
      category: step.category,
      amount: rawAmount,
      percentage: step.maxBudgetSharePct,
      notes: `${formatINR(rawAmount)} allocated (~${formatINR(perGuest)}/guest for ${input.guests} guests).`,
    },
  ];

  const checklistItems: ChecklistItem[] = tpl.tasks.map((t, idx) => ({
    id: `chk-${step.id}-${idx + 1}`,
    stepId: step.id,
    task: t.task,
    deadlineDaysBefore: isRevision ? clampDays(t.daysBefore) : t.daysBefore,
    priority: t.priority,
    owner: tpl.owner,
    completed: false,
  }));

  // When Devil's Advocate sends feedback (Round 2+), Workhorse adds the exact missing safeguards
  if (isRevision) {
    if (step.id === 'step-1') {
      checklistItems.push({
        id: `chk-${step.id}-perm`,
        stepId: step.id,
        task: 'Verify written venue permissions, municipal/campus NOC, and fire safety sign-off',
        deadlineDaysBefore: clampDays(14),
        priority: 'high',
        owner: tpl.owner,
        completed: false,
      });
    }
    if (step.id === 'step-2') {
      checklistItems.push({
        id: `chk-${step.id}-allergy`,
        stepId: step.id,
        task: 'Collect guest food allergy notes via RSVP and place clear dietary/allergen labels at all counters',
        deadlineDaysBefore: clampDays(3),
        priority: 'high',
        owner: tpl.owner,
        completed: false,
      });
    }
    if (step.id === 'step-6') {
      checklistItems.push(
        {
          id: `chk-${step.id}-firstaid`,
          stepId: step.id,
          task: 'Stock First Aid medical station, assign trained volunteer, and post ambulance/hospital contacts',
          deadlineDaysBefore: clampDays(1),
          priority: 'high',
          owner: tpl.owner,
          completed: false,
        },
        {
          id: `chk-${step.id}-power`,
          stepId: step.id,
          task: 'Verify backup power generator / UPS load for stage, AV, and registration desks',
          deadlineDaysBefore: clampDays(2),
          priority: 'high',
          owner: tpl.owner,
          completed: false,
        },
        {
          id: `chk-${step.id}-rain`,
          stepId: step.id,
          task: 'Confirm rain & weather contingency (indoor backup hall / waterproof canopy & equipment tarps)',
          deadlineDaysBefore: clampDays(3),
          priority: 'high',
          owner: tpl.owner,
          completed: false,
        },
      );
    }
  }

  return {
    stepId: step.id,
    scheduleItems,
    budgetItems,
    checklistItems,
  };
}

/**
 * Runs Devil's Advocate deterministic audit + reconciliation check in Demo mode.
 */
export function buildDemoDevilsAdvocateAudit(
  input: EventInput,
  mastermind: MastermindPlan,
  schedule: ScheduleItem[],
  budgetSplit: BudgetItem[],
  checklist: ChecklistItem[],
  referenceDate?: string,
) {
  const issues = runDeterministicAuditChecks(
    input,
    mastermind,
    schedule,
    budgetSplit,
    checklist,
    referenceDate,
  );
  const hasBlocking = issues.some((i) => i.severity === 'critical' || i.severity === 'major');
  const riskScore = Math.min(100, issues.length * 14 + (hasBlocking ? 20 : 0));

  return {
    approved: !hasBlocking,
    overallRiskScore: riskScore,
    summary: hasBlocking
      ? `Devil's Advocate flagged ${issues.length} issue(s) requiring Workhorse revision before sign-off.`
      : `All critical and major checks passed (${issues.length} minor advisory item(s)). Plan verified.`,
    issues,
  };
}

export function finalizeDemoBudget(budgetSplit: BudgetItem[], totalBudget: number): BudgetItem[] {
  return reconcileBudget(budgetSplit, totalBudget);
}
