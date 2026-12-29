export interface EquipmentVisualEntry {
  key: string;
  assetPath: string;
}

export const EQUIPMENT_VISUALS: Record<string, EquipmentVisualEntry> = {
  'sweaty-headband': {
    key: 'eq_sweaty_headband',
    assetPath: 'assets/items/eq_sweaty_headband_64x64.png',
  },
  'rusty-sword': {
    key: 'wpn_rusty_sword',
    assetPath: 'assets/items/wpn_rusty_sword_64x64.png',
  },
  'leather-guards': {
    key: 'eq_leather_guards',
    assetPath: 'assets/items/eq_leather_guards_64x64.png',
  },
};
