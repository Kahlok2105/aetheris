import type { IdleActivityType } from '../models/types';

export interface PlatformDef {
  x: number;
  y: number;
  width: number;
  oneWay: boolean;
}

export interface LadderDef {
  x: number;
  topY: number;
  bottomY: number;
}

export interface PortalDef {
  x: number;
  y: number;
  targetMapId: string;
  targetX: number;
  targetY: number;
  label: string;
}

export interface MonsterDef {
  id: string;
  name: string;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  moveSpeed: number;
  xpReward: number;
  goldReward: number;
  isBoss?: boolean;
  /** Elite miniboss variant (for example the Elite Spore Mushroom). */
  isMiniboss?: boolean;
  elite?: boolean;
  /** Atlas spec id to reuse when this mob shares another mob's sheet. */
  sheetId?: string;
  /** Extra visual scale on top of the sheet meta scale (keeps bottom-center pivot). */
  displayScale?: number;
  colorHex: string;
  width: number;
  height: number;
  dropTable: Array<{ itemId: string; chance: number }>;
}

export interface MapSpawnDef {
  monsterId: string;
  x: number;
  y: number;
  patrolRadius: number;
}

export interface ResourceNodeDef {
  id: string;
  type: 'mining' | 'herbalism';
  label: string;
  x: number;
  y: number;
  materialId: string;
}

export interface TutorialHintDef {
  x: number;
  y: number;
  title: string;
  body: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  dialogue: string;
}

export interface MapDefinition {
  id: string;
  name: string;
  isSafeZone: boolean;
  disableRewards?: boolean;
  recommendedLevel: number;
  width: number;
  height: number;
  skyTopHex: string;
  skyBottomHex: string;
  defaultSpawn: { x: number; y: number };
  platforms: PlatformDef[];
  ladders: LadderDef[];
  portals: PortalDef[];
  spawns: MapSpawnDef[];
  resourceNodes: ResourceNodeDef[];
  tutorialHints?: TutorialHintDef[];
  npcs?: NpcDef[];
}

export interface IdleZoneConfig {
  id: string;
  name: string;
  activity: IdleActivityType;
  recommendedLevel: number;
  targetDefense: number;
  targetDps: number;
  xpPerMinute: number;
  goldPerMinute: number;
  materialRewards: Array<{ itemId: string; perMinute: number }>;
  itemDropTable: Array<{ itemId: string; chancePerMinute: number }>;
}

export const MONSTER_DEFINITIONS: Record<string, MonsterDef> = {
  moss_slime: {
    id: 'moss_slime',
    name: 'Moss Slime',
    level: 1,
    maxHp: 38,
    attack: 6,
    defense: 2,
    moveSpeed: 55,
    xpReward: 14,
    goldReward: 5,
    colorHex: '#63c74d',
    width: 30,
    height: 26,
    displayScale: 2,
    dropTable: [
      { itemId: 'mat_slime_gel', chance: 0.45 },
      { itemId: 'eq_sweaty_headband', chance: 0.08 },
      { itemId: 'wpn_rusty_sword', chance: 0.06 },
      { itemId: 'eq_leather_cap', chance: 0.06 },
      { itemId: 'eq_oak_buckler', chance: 0.06 },
      { itemId: 'eq_copper_ring', chance: 0.04 },
    ],
  },
  forest_rabbit: {
    id: 'forest_rabbit',
    name: 'Forest Rabbit',
    level: 3,
    maxHp: 58,
    attack: 9,
    defense: 3,
    moveSpeed: 78,
    xpReward: 20,
    goldReward: 7,
    colorHex: '#c8a97e',
    width: 30,
    height: 28,
    dropTable: [
      { itemId: 'eq_leather_guards', chance: 0.07 },
      { itemId: 'eq_linen_tunic', chance: 0.06 },
      { itemId: 'eq_work_gloves', chance: 0.05 },
      { itemId: 'eq_swift_boots', chance: 0.04 },
    ],
  },
  spore_mushroom: {
    id: 'spore_mushroom',
    name: 'Spore Mushroom',
    level: 5,
    maxHp: 72,
    attack: 11,
    defense: 4,
    moveSpeed: 46,
    xpReward: 26,
    goldReward: 9,
    colorHex: '#8a9a5b',
    width: 30,
    height: 30,
    dropTable: [
      { itemId: 'eq_leather_cap', chance: 0.08 },
      { itemId: 'eq_linen_tunic', chance: 0.05 },
      { itemId: 'eq_copper_ring', chance: 0.04 },
    ],
  },
  spore_mushroom_elite: {
    id: 'spore_mushroom_elite',
    name: 'Elite Spore Mushroom',
    level: 6,
    maxHp: 220,
    attack: 14,
    defense: 6,
    moveSpeed: 42,
    xpReward: 120,
    goldReward: 45,
    isMiniboss: true,
    elite: true,
    sheetId: 'spore_mushroom',
    displayScale: 1.6,
    colorHex: '#84cc16',
    width: 48,
    height: 50,
    dropTable: [
      { itemId: 'eq_leather_cap', chance: 0.15 },
      { itemId: 'eq_oak_buckler', chance: 0.1 },
      { itemId: 'eq_work_gloves', chance: 0.1 },
      { itemId: 'eq_copper_ring', chance: 0.08 },
    ],
  },
  stone_boar: {
    id: 'stone_boar',
    name: 'Crag Boar',
    level: 7,
    maxHp: 125,
    attack: 15,
    defense: 8,
    moveSpeed: 85,
    xpReward: 42,
    goldReward: 14,
    colorHex: '#7d8597',
    width: 46,
    height: 36,
    dropTable: [
      { itemId: 'mat_iron_ore', chance: 0.35 },
      { itemId: 'eq_maple_cape', chance: 0.05 },
      { itemId: 'wpn_gale_recurve', chance: 0.03 },
    ],
  },
  moss_golem: {
    id: 'moss_golem',
    name: 'Ancient Moss Golem',
    level: 10,
    maxHp: 460,
    attack: 24,
    defense: 14,
    moveSpeed: 52,
    xpReward: 180,
    goldReward: 65,
    isBoss: true,
    colorHex: '#386641',
    width: 68,
    height: 76,
    dropTable: [
      { itemId: 'mat_golem_core', chance: 0.8 },
      { itemId: 'wpn_moss_greatsword', chance: 0.25 },
      { itemId: 'eq_stone_necklace', chance: 0.25 },
    ],
  },
  hollow_sentinel: {
    id: 'hollow_sentinel',
    name: 'Hollow Sentinel',
    level: 10,
    maxHp: 210,
    attack: 19,
    defense: 11,
    moveSpeed: 72,
    xpReward: 68,
    goldReward: 22,
    colorHex: '#64748b',
    width: 44,
    height: 46,
    dropTable: [
      // Placeholder drops: customize later
    ],
  },
  moss_slime_king: {
    id: 'moss_slime_king',
    name: 'Moss Slime King',
    level: 11,
    maxHp: 520,
    attack: 26,
    defense: 13,
    moveSpeed: 60,
    xpReward: 220,
    goldReward: 80,
    isBoss: true,
    colorHex: '#2f9e44',
    width: 64,
    height: 48,
    dropTable: [
      { itemId: 'mat_slime_gel', chance: 1 },
      { itemId: 'eq_oak_buckler', chance: 0.12 },
    ],
  },
};

export const MAP_DEFINITIONS: Record<string, MapDefinition> = {
  m1_training_meadow: {
    id: 'm1_training_meadow',
    name: 'Tutorial Meadow (Sandbox)',
    isSafeZone: false,
    disableRewards: true,
    recommendedLevel: 1,
    width: 1400,
    height: 720,
    skyTopHex: '#1b2845',
    skyBottomHex: '#3a6073',
    defaultSpawn: { x: 140, y: 580 },
    platforms: [
      { x: 0, y: 640, width: 1400, oneWay: false },
      { x: 220, y: 510, width: 320, oneWay: true },
      { x: 640, y: 450, width: 360, oneWay: true },
      { x: 960, y: 540, width: 300, oneWay: true },
    ],
    ladders: [{ x: 380, topY: 510, bottomY: 640 }],
    portals: [
      {
        x: 1320,
        y: 600,
        targetMapId: 'town_maple_grove',
        targetX: 140,
        targetY: 580,
        label: 'To Maple Grove Town',
      },
    ],
    spawns: [
      { monsterId: 'moss_slime', x: 520, y: 600, patrolRadius: 150 },
      { monsterId: 'forest_rabbit', x: 360, y: 470, patrolRadius: 110 },
      { monsterId: 'spore_mushroom', x: 820, y: 410, patrolRadius: 130 },
      { monsterId: 'stone_boar', x: 920, y: 600, patrolRadius: 180 },
      { monsterId: 'stone_boar', x: 1120, y: 500, patrolRadius: 110 },
    ],
    resourceNodes: [],
    tutorialHints: [
      {
        x: 150,
        y: 550,
        title: '1. Walk & Jump',
        body: 'A/D or Arrows to walk · Space/Up to jump',
      },
      {
        x: 380,
        y: 445,
        title: '2. Ladders & Down Jump',
        body: 'W/S on ladder · S+Space to drop through',
      },
      {
        x: 720,
        y: 550,
        title: '3. Combat & World Ender',
        body: 'Auto-attack near mobs · Press 1, 2, or 3 (World Ender!)',
      },
      {
        x: 1250,
        y: 520,
        title: '4. Enter Town',
        body: 'Press E or Up at portal to start at Lv.1',
      },
    ],
  },
  town_maple_grove: {
    id: 'town_maple_grove',
    name: 'Maple Grove Town',
    isSafeZone: true,
    recommendedLevel: 1,
    width: 1280,
    height: 720,
    skyTopHex: '#1b2845',
    skyBottomHex: '#3a6073',
    defaultSpawn: { x: 240, y: 580 },
    platforms: [
      { x: 0, y: 640, width: 1280, oneWay: false },
      { x: 180, y: 500, width: 280, oneWay: true },
      { x: 560, y: 430, width: 300, oneWay: true },
      { x: 860, y: 520, width: 260, oneWay: true },
    ],
    ladders: [{ x: 420, topY: 500, bottomY: 640 }],
    portals: [
      {
        x: 1180,
        y: 600,
        targetMapId: 'field_green_meadow',
        targetX: 120,
        targetY: 580,
        label: 'To Green Meadow',
      },
    ],
    spawns: [],
    resourceNodes: [
      {
        id: 'town_herb_1',
        type: 'herbalism',
        label: 'Sunleaf Patch',
        x: 680,
        y: 410,
        materialId: 'mat_sunleaf_herb',
      },
    ],
    npcs: [
      {
        id: 'npc_elder_rowan',
        name: 'Elder Rowan',
        role: 'Town Guide',
        x: 320,
        y: 605,
        dialogue: 'Welcome to Maple Grove! Talk to me for guidance and quests.',
      },
      {
        id: 'npc_merchant_lyra',
        name: 'Merchant Lyra',
        role: 'Consumables',
        x: 480,
        y: 605,
        dialogue: 'Potions and enhancement scrolls! I also buy back unused consumables.',
      },
      {
        id: 'npc_blacksmith_kael',
        name: 'Blacksmith Kael',
        role: 'Blacksmith',
        x: 680,
        y: 605,
        dialogue: 'Need sturdy gear or want to sell old equipment? Step right up.',
      },
      {
        id: 'npc_keeper_mira',
        name: 'Keeper Mira',
        role: 'Storage',
        x: 920,
        y: 605,
        dialogue: 'Shared account bank vaults open in the next milestone.',
      },
    ],
  },
  field_green_meadow: {
    id: 'field_green_meadow',
    name: 'Green Meadow (Lv 1–6)',
    isSafeZone: false,
    recommendedLevel: 1,
    width: 1600,
    height: 760,
    skyTopHex: '#1d3557',
    skyBottomHex: '#457b9d',
    defaultSpawn: { x: 120, y: 580 },
    platforms: [
      { x: 0, y: 680, width: 1600, oneWay: false },
      { x: 220, y: 550, width: 320, oneWay: true },
      { x: 640, y: 480, width: 360, oneWay: true },
      { x: 1080, y: 540, width: 340, oneWay: true },
      { x: 420, y: 360, width: 300, oneWay: true },
    ],
    ladders: [
      { x: 350, topY: 550, bottomY: 680 },
      { x: 680, topY: 360, bottomY: 480 },
    ],
    portals: [
      {
        x: 70,
        y: 640,
        targetMapId: 'town_maple_grove',
        targetX: 1120,
        targetY: 580,
        label: 'To Maple Grove',
      },
      {
        x: 1520,
        y: 640,
        targetMapId: 'field_mossy_cliff',
        targetX: 110,
        targetY: 620,
        label: 'To Mossy Cliff',
      },
      {
        x: 1120,
        y: 640,
        targetMapId: 'field_slime_grotto',
        targetX: 120,
        targetY: 580,
        label: "To Moss Slime King's Grotto",
      },
    ],
    spawns: [
      { monsterId: 'moss_slime', x: 420, y: 640, patrolRadius: 150 },
      { monsterId: 'moss_slime', x: 820, y: 640, patrolRadius: 180 },
      { monsterId: 'forest_rabbit', x: 380, y: 510, patrolRadius: 110 },
      { monsterId: 'spore_mushroom', x: 820, y: 440, patrolRadius: 130 },
      { monsterId: 'forest_rabbit', x: 1240, y: 500, patrolRadius: 120 },
      { monsterId: 'spore_mushroom_elite', x: 1320, y: 620, patrolRadius: 110 },
    ],
    resourceNodes: [
      {
        id: 'meadow_ore_1',
        type: 'mining',
        label: 'Copper Vein',
        x: 560,
        y: 340,
        materialId: 'mat_copper_ore',
      },
    ],
  },
  field_mossy_cliff: {
    id: 'field_mossy_cliff',
    name: 'Mossy Cliff & Golem Hollow (Lv 7–12)',
    isSafeZone: false,
    recommendedLevel: 7,
    width: 1600,
    height: 800,
    skyTopHex: '#14213d',
    skyBottomHex: '#2a4d69',
    defaultSpawn: { x: 110, y: 640 },
    platforms: [
      { x: 0, y: 720, width: 1600, oneWay: false },
      { x: 240, y: 580, width: 320, oneWay: true },
      { x: 640, y: 520, width: 420, oneWay: true },
      { x: 1120, y: 580, width: 340, oneWay: true },
      { x: 740, y: 370, width: 300, oneWay: true },
    ],
    ladders: [
      { x: 480, topY: 580, bottomY: 720 },
      { x: 800, topY: 370, bottomY: 520 },
    ],
    portals: [
      {
        x: 70,
        y: 680,
        targetMapId: 'field_green_meadow',
        targetX: 1450,
        targetY: 620,
        label: 'To Green Meadow',
      },
      {
        x: 1520,
        y: 680,
        targetMapId: 'field_shattered_hollow',
        targetX: 120,
        targetY: 640,
        label: 'To Shattered Hollow',
      },
    ],
    spawns: [
      { monsterId: 'stone_boar', x: 460, y: 680, patrolRadius: 160 },
      { monsterId: 'stone_boar', x: 840, y: 480, patrolRadius: 150 },
      { monsterId: 'moss_golem', x: 1220, y: 660, patrolRadius: 190 },
    ],
    resourceNodes: [
      {
        id: 'cliff_ore_1',
        type: 'mining',
        label: 'Iron Vein',
        x: 880,
        y: 350,
        materialId: 'mat_iron_ore',
      },
    ],
  },
  field_slime_grotto: {
    id: 'field_slime_grotto',
    name: "Moss Slime King's Grotto (Lv 10 Trial)",
    isSafeZone: false,
    recommendedLevel: 10,
    width: 1200,
    height: 700,
    skyTopHex: '#0b2b26',
    skyBottomHex: '#1f6f5c',
    defaultSpawn: { x: 110, y: 580 },
    platforms: [
      { x: 0, y: 640, width: 1200, oneWay: false },
      { x: 180, y: 510, width: 280, oneWay: true },
      { x: 560, y: 450, width: 320, oneWay: true },
      { x: 860, y: 520, width: 260, oneWay: true },
    ],
    ladders: [
      { x: 320, topY: 510, bottomY: 640 },
      { x: 700, topY: 450, bottomY: 510 },
    ],
    portals: [
      {
        x: 60,
        y: 600,
        targetMapId: 'field_green_meadow',
        targetX: 1180,
        targetY: 620,
        label: 'To Green Meadow',
      },
    ],
    spawns: [
      { monsterId: 'moss_slime_king', x: 900, y: 580, patrolRadius: 180 },
    ],
    resourceNodes: [],
  },
  field_shattered_hollow: {
    id: 'field_shattered_hollow',
    name: 'Shattered Hollow (Lv 10)',
    isSafeZone: false,
    recommendedLevel: 10,
    width: 1600,
    height: 780,
    skyTopHex: '#1b1b2f',
    skyBottomHex: '#3c2a4d',
    defaultSpawn: { x: 120, y: 640 },
    platforms: [
      { x: 0, y: 700, width: 1600, oneWay: false },
      { x: 240, y: 560, width: 320, oneWay: true },
      { x: 680, y: 490, width: 380, oneWay: true },
      { x: 1140, y: 560, width: 320, oneWay: true },
      { x: 500, y: 360, width: 320, oneWay: true },
    ],
    ladders: [
      { x: 380, topY: 560, bottomY: 700 },
      { x: 740, topY: 360, bottomY: 490 },
    ],
    portals: [
      {
        x: 70,
        y: 660,
        targetMapId: 'field_mossy_cliff',
        targetX: 1450,
        targetY: 640,
        label: 'To Mossy Cliff',
      },
    ],
    spawns: [
      { monsterId: 'hollow_sentinel', x: 480, y: 660, patrolRadius: 170 },
      { monsterId: 'hollow_sentinel', x: 960, y: 660, patrolRadius: 190 },
      { monsterId: 'hollow_sentinel', x: 400, y: 520, patrolRadius: 120 },
      { monsterId: 'hollow_sentinel', x: 860, y: 450, patrolRadius: 140 },
      { monsterId: 'hollow_sentinel', x: 1280, y: 520, patrolRadius: 120 },
    ],
    resourceNodes: [],
  },
};

export const IDLE_ZONES: IdleZoneConfig[] = [
  {
    id: 'idle_copper_mine',
    name: 'Copper Ridge Mine',
    activity: 'mining',
    recommendedLevel: 1,
    targetDefense: 4,
    targetDps: 12,
    xpPerMinute: 18,
    goldPerMinute: 6,
    materialRewards: [{ itemId: 'mat_copper_ore', perMinute: 1.4 }],
    itemDropTable: [],
  },
  {
    id: 'idle_sunleaf_grove',
    name: 'Sunleaf Herb Grove',
    activity: 'herbalism',
    recommendedLevel: 1,
    targetDefense: 4,
    targetDps: 12,
    xpPerMinute: 18,
    goldPerMinute: 6,
    materialRewards: [
      { itemId: 'mat_sunleaf_herb', perMinute: 1.4 },
      { itemId: 'mat_moonpetal', perMinute: 0.35 },
    ],
    itemDropTable: [],
  },
  {
    id: 'idle_merchant_road',
    name: 'Caravan Patrol (Gold)',
    activity: 'currency',
    recommendedLevel: 3,
    targetDefense: 8,
    targetDps: 20,
    xpPerMinute: 22,
    goldPerMinute: 24,
    materialRewards: [],
    itemDropTable: [],
  },
  {
    id: 'idle_meadow_hunt',
    name: 'Green Meadow Hunt (Drops)',
    activity: 'monster_drops',
    recommendedLevel: 2,
    targetDefense: 6,
    targetDps: 16,
    xpPerMinute: 28,
    goldPerMinute: 10,
    materialRewards: [{ itemId: 'mat_slime_gel', perMinute: 0.9 }],
    itemDropTable: [
      { itemId: 'eq_leather_cap', chancePerMinute: 0.04 },
      { itemId: 'eq_oak_buckler', chancePerMinute: 0.03 },
      { itemId: 'eq_work_gloves', chancePerMinute: 0.03 },
      { itemId: 'eq_amber_ring', chancePerMinute: 0.02 },
    ],
  },
];
