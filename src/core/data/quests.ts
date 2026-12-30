import type { QuestDefinition } from '../models/types';

export const QUEST_DEFINITIONS: Record<string, QuestDefinition> = {
  q1_meet_town: {
    id: 'q1_meet_town',
    title: 'Town Introductions',
    description:
      'Meet Merchant Lyra and Blacksmith Kael in Maple Grove Town, then report back to Elder Rowan.',
    giverNpcId: 'npc_elder_rowan',
    turnInNpcId: 'npc_elder_rowan',
    nextQuestId: 'q2_stock_up',
    objectives: [
      {
        id: 'talk_lyra',
        type: 'talk_npc',
        targetId: 'npc_merchant_lyra',
        label: 'Speak with Merchant Lyra',
        requiredCount: 1,
      },
      {
        id: 'talk_kael',
        type: 'talk_npc',
        targetId: 'npc_blacksmith_kael',
        label: 'Speak with Blacksmith Kael',
        requiredCount: 1,
      },
    ],
    rewards: {
      xp: 30,
      gold: 50,
    },
  },
  q2_stock_up: {
    id: 'q2_stock_up',
    title: 'Prepared Adventurer',
    description:
      'Purchase a Minor HP Potion from Merchant Lyra so you are ready for the field.',
    giverNpcId: 'npc_elder_rowan',
    turnInNpcId: 'npc_elder_rowan',
    nextQuestId: 'q3_slime_cull',
    objectives: [
      {
        id: 'buy_hp_pot',
        type: 'buy_item',
        targetId: 'con_hp_potion_s',
        label: 'Buy Minor HP Potion',
        requiredCount: 1,
      },
    ],
    rewards: {
      xp: 40,
      gold: 40,
    },
  },
  q3_slime_cull: {
    id: 'q3_slime_cull',
    title: 'Meadow Cleanup',
    description:
      'Head east into Green Meadow and defeat 5 Moss Slimes.',
    giverNpcId: 'npc_elder_rowan',
    turnInNpcId: 'npc_elder_rowan',
    nextQuestId: 'q4_moss_golem',
    objectives: [
      {
        id: 'kill_slimes',
        type: 'kill_monster',
        targetId: 'moss_slime',
        label: 'Defeat Moss Slimes',
        requiredCount: 5,
      },
    ],
    rewards: {
      xp: 75,
      gold: 80,
      itemIds: ['con_scroll_weapon'],
    },
  },
  q4_moss_golem: {
    id: 'q4_moss_golem',
    title: "The Cliff's Guardian",
    description:
      'Venture into Mossy Cliff and defeat the Ancient Moss Golem. Jump when it winds up its Ground Slam!',
    giverNpcId: 'npc_elder_rowan',
    turnInNpcId: 'npc_elder_rowan',
    objectives: [
      {
        id: 'kill_golem',
        type: 'kill_monster',
        targetId: 'moss_golem',
        label: 'Defeat Ancient Moss Golem',
        requiredCount: 1,
      },
    ],
    rewards: {
      xp: 200,
      gold: 180,
    },
  },
  q5_job_advance: {
    id: 'q5_job_advance',
    title: 'Job Advancement',
    description:
      "You are ready to choose your path. Enter Moss Slime King's Grotto from Green Meadow, defeat the Moss Slime King, then return to Elder Rowan to choose Warrior, Scout, or Mage.",
    giverNpcId: 'npc_elder_rowan',
    turnInNpcId: 'npc_elder_rowan',
    prerequisiteQuestId: null,
    requiredLevel: 10,
    requiredClassNodeId: 'novice',
    advanceJobOnTurnIn: true,
    objectives: [
      {
        id: 'kill_slime_king',
        type: 'kill_monster',
        targetId: 'moss_slime_king',
        label: 'Defeat the Moss Slime King',
        requiredCount: 1,
      },
    ],
    rewards: {
      xp: 300,
      gold: 200,
    },
  },
};

export const QUEST_CHAIN_ORDER: string[] = [
  'q1_meet_town',
  'q2_stock_up',
  'q3_slime_cull',
  'q4_moss_golem',
  'q5_job_advance',
];
