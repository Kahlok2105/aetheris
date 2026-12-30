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
    displayScale: 2.5,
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
    // Sheet art is exported at 4x (frame 256x192); 1.25 keeps the 5x size.
    displayScale: 1.25,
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
  // New mob sheets. No spawns yet; add them to a map's spawns list when the
  // new area is ready. Sheet ids match the def ids.
  dew_slime: {
    id: 'dew_slime',
    name: 'Dew Slime',
    level: 2,
    maxHp: 48,
    attack: 8,
    defense: 2,
    moveSpeed: 60,
    xpReward: 16,
    goldReward: 6,
    colorHex: '#67e8f9',
    width: 24,
    height: 20,
    dropTable: [
      { itemId: 'mat_slime_gel', chance: 0.5 },
      { itemId: 'eq_sweaty_headband', chance: 0.08 },
      { itemId: 'eq_copper_ring', chance: 0.05 },
      { itemId: 'wpn_rusty_sword', chance: 0.05 },
    ],
  },
  dandy_puff: {
    id: 'dandy_puff',
    name: 'Dandy Puff',
    level: 4,
    maxHp: 66,
    attack: 10,
    defense: 3,
    moveSpeed: 70,
    xpReward: 23,
    goldReward: 8,
    colorHex: '#fde68a',
    width: 28,
    height: 32,
    dropTable: [
      { itemId: 'mat_sunleaf_herb', chance: 0.4 },
      { itemId: 'eq_linen_tunic', chance: 0.06 },
      { itemId: 'eq_work_gloves', chance: 0.05 },
      { itemId: 'eq_copper_ring', chance: 0.04 },
    ],
  },
  pebble_beetle: {
    id: 'pebble_beetle',
    name: 'Pebble Beetle',
    level: 6,
    maxHp: 105,
    attack: 14,
    defense: 8,
    moveSpeed: 58,
    xpReward: 36,
    goldReward: 12,
    colorHex: '#8d7b68',
    width: 32,
    height: 22,
    dropTable: [
      { itemId: 'mat_iron_ore', chance: 0.25 },
      { itemId: 'eq_leather_guards', chance: 0.07 },
      { itemId: 'eq_oak_buckler', chance: 0.06 },
      { itemId: 'eq_swift_boots', chance: 0.04 },
    ],
  },
};
