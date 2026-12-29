import { useEffect, useState } from 'preact/hooks';
import {
  CLASS_TREE,
  getClassPath,
  type ClassNodeId,
  type ClassTreeNode,
} from '../../core/data/classes';
import {
  getActiveSkillsForNode,
  getPassivesForNode,
  type ClassSkillDef,
  type PassiveSkillDef,
} from '../../core/data/skills';
import type { ActionResult } from '../../core/models/types';
import { canAllocateSkill } from '../../core/systems/progression';
import { getEffectiveCooldown } from '../../core/systems/stats';
import type { UiBridge, UiSnapshot } from '../bridge/gameBridge';
import { GameButton } from './GameButton';
import { renderSkillIcon } from './SkillSlot';

interface SkillsModalProps {
  bridge: UiBridge;
  snapshot: UiSnapshot;
  onFeedback: (result: ActionResult, successMessage?: string) => void;
}

const JOB_TAB_ORDER: ClassNodeId[] = [
  'novice',
  'warrior',
  'templar',
  'seraph',
  'berserker',
  'juggernaut',
  'scout',
  'ranger',
  'marksman',
  'assassin',
  'phantom',
  'mage',
  'sorcerer',
  'archmage',
  'naturalist',
  'druid',
];

function getDefaultJobTab(snapshot: UiSnapshot): ClassNodeId {
  return snapshot.character.classNodeId;
}

function isTabUnlockedForCharacter(
  nodeId: ClassNodeId,
  snapshot: UiSnapshot
): boolean {
  const node = CLASS_TREE[nodeId];
  if (!node.implemented) return false;
  return getClassPath(snapshot.character.classNodeId).includes(nodeId);
}

export function SkillsModal({ bridge, snapshot, onFeedback }: SkillsModalProps) {
  const { character: char, stats, className, hotbarEntries } = snapshot;
  const [selectedJob, setSelectedJob] = useState<ClassNodeId>(() =>
    getDefaultJobTab(snapshot)
  );
  const [pendingAssignSkillId, setPendingAssignSkillId] = useState<string | null>(
    null
  );

  const visibleJobTabs = JOB_TAB_ORDER.filter((nodeId) =>
    isTabUnlockedForCharacter(nodeId, snapshot)
  );

  useEffect(() => {
    setSelectedJob(getDefaultJobTab(snapshot));
    setPendingAssignSkillId(null);
  }, [char.id, char.classNodeId]);

  const effectiveJob: ClassNodeId = visibleJobTabs.includes(selectedJob)
    ? selectedJob
    : getDefaultJobTab(snapshot);
  const activeNode: ClassTreeNode = CLASS_TREE[effectiveJob];
  const activeSkills: ClassSkillDef[] = getActiveSkillsForNode(effectiveJob);
  const passiveSkills: PassiveSkillDef[] = getPassivesForNode(effectiveJob);

  // Offhand shield is not yet an active EquipSlot in M1/M2 core, so check if any
  // equipped item carries a shield visual/slot (always false until M2+ offhand unlocks).
  const hasShieldEquipped = false;

  const getBoundHotbarNumbers = (skillId: string): number[] => {
    if (!hotbarEntries) return [];
    const bound: number[] = [];
    hotbarEntries.forEach((entry, idx) => {
      if (entry?.kind === 'skill' && entry.skill.id === skillId) {
        bound.push(idx + 1);
      }
    });
    return bound;
  };

  const pendingAssignSkill = pendingAssignSkillId
    ? activeSkills.find((s) => s.id === pendingAssignSkillId)
    : undefined;

  return (
    <div class="skills-modal">
      <div class="skills-header">
        <div class="skills-header__left">
          <strong>{className}</strong>
          <span class="text-muted text-small tabular-nums">
            Tier {activeNode.tier} · CDR {(stats.cooldownReduction * 100).toFixed(1)}%
          </span>
        </div>
        <span class="skills-sp-pill tabular-nums">
          SP: {char.unspentSkillPoints}
        </span>
      </div>

      <div class="skills-job-tabs" role="tablist" aria-label="Class job tree">
        {visibleJobTabs.map((nodeId) => {
          const node = CLASS_TREE[nodeId];
          const isSelected = effectiveJob === nodeId;
          return (
            <button
              key={nodeId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              class={`skills-job-tab${
                isSelected ? ' skills-job-tab--active' : ''
              }`}
              onClick={() => {
                setSelectedJob(nodeId);
                setPendingAssignSkillId(null);
              }}
            >
              <span>{node.name}</span>
            </button>
          );
        })}
      </div>

      <div class="card skills-node-summary">
        <div class="row-between">
          <strong>{activeNode.name}</strong>
        </div>
        <div class="text-muted text-small">
          Primary: {activeNode.primaryStats.join(', ')} · Weapons:{' '}
          {activeNode.allowedWeaponTags.join(', ')}
          {activeNode.allowedOffhandTags.length > 0
            ? ` · Offhand: ${activeNode.allowedOffhandTags.join(', ')}`
            : ''}
        </div>
      </div>

      {pendingAssignSkill && (
        <div
          class="confirm-bar hotbar-picker"
          role="dialog"
          aria-label="Assign skill to hotbar"
        >
          <div>
            <strong>Assign {pendingAssignSkill.name} to Hotbar</strong>
            <div class="text-muted text-small">
              Select slot [1]–[8] to bind (silently replaces any existing slot).
            </div>
            <div class="hotbar-picker__grid">
              {Array.from({ length: 8 }, (_, idx) => {
                const entry = hotbarEntries?.[idx];
                const slotLabel =
                  entry?.kind === 'skill'
                    ? entry.skill.name
                    : entry?.kind === 'consumable'
                      ? `${entry.def.name} (${entry.count})`
                      : 'Empty';
                return (
                  <GameButton
                    key={`skill-pick-${idx}`}
                    size="sm"
                    variant={entry ? 'default' : 'primary'}
                    onClick={() => {
                      const res = bridge.equipSkillToHotbar?.(
                        pendingAssignSkill.id,
                        idx
                      ) ?? { ok: false, reason: 'Hotbar assign unavailable.' };
                      setPendingAssignSkillId(null);
                      onFeedback(
                        res,
                        `Assigned ${pendingAssignSkill.name} to slot [${idx + 1}].`
                      );
                    }}
                  >
                    [{idx + 1}] {slotLabel}
                  </GameButton>
                );
              })}
            </div>
          </div>
          <GameButton size="sm" onClick={() => setPendingAssignSkillId(null)}>
            Cancel
          </GameButton>
        </div>
      )}

      <div class="skills-list">
        {activeSkills.length === 0 && passiveSkills.length === 0 && (
          <div class="card">
            <span class="dialog-empty">
              No skills available for {activeNode.name} yet.
            </span>
          </div>
        )}

        {activeSkills.map((sk) => {
          const rank = char.skillRanks[sk.id] ?? 0;
          const allocCheck = canAllocateSkill(char, sk.id);
          const effectiveCd = getEffectiveCooldown(
            sk.cooldownSec,
            stats.cooldownReduction
          );
          const boundSlots = getBoundHotbarNumbers(sk.id);
          const needsShield =
            sk.requiresOffhandTag === 'shield' && !hasShieldEquipped;

          return (
            <div
              key={sk.id}
              class={`card skill-card${
                !activeNode.implemented ? ' skill-card--upcoming' : ''
              }`}
            >
              <div class="skill-card__top">
                <div class="skill-card__icon">
                  {renderSkillIcon(sk.id, sk.name)}
                </div>
                <div class="skill-card__title">
                  <strong>{sk.name}</strong>
                  <span class="tag tag-ready">{sk.kind}</span>
                  {boundSlots.map((slotNum) => (
                    <span
                      key={slotNum}
                      class="skill-card__bound tabular-nums"
                      title={`Bound to hotbar slot [${slotNum}]`}
                    >
                      [{slotNum}]
                    </span>
                  ))}
                </div>
                <span class="skill-card__rank tabular-nums">
                  Rank {rank}/{sk.maxRank}
                </span>
              </div>

              <div class="skill-card__meta tabular-nums">
                MP: {sk.mpCost} · CD: {effectiveCd}s
                {effectiveCd < sk.cooldownSec ? ` (base ${sk.cooldownSec}s)` : ''}
                {sk.rangePx > 0 ? ` · Range: ${sk.rangePx}px` : ''}
              </div>

              <div class="skill-card__desc">{sk.description}</div>

              {needsShield && (
                <div class="skill-card__warn">
                  Requires Shield in Offhand (equip Oak Buckler when Offhand unlocks).
                </div>
              )}

              <div class="skill-card__actions">
                <GameButton
                  variant="primary"
                  size="sm"
                  disabled={!activeNode.implemented || !allocCheck.ok}
                  disabledReason={
                    !activeNode.implemented
                      ? `Unlocks with ${activeNode.name}`
                      : allocCheck.reason
                  }
                  aria-label={`Increase ${sk.name} rank`}
                  onClick={() => {
                    const res = bridge.allocateSkillPoint?.(sk.id) ?? {
                      ok: false,
                      reason: 'Skill allocation unavailable.',
                    };
                    onFeedback(res, `${sk.name} increased to Rank ${rank + 1}.`);
                  }}
                >
                  +1 SP
                </GameButton>

                {rank > 0 && activeNode.implemented && (
                  <GameButton
                    size="sm"
                    onClick={() => setPendingAssignSkillId(sk.id)}
                  >
                    Assign
                  </GameButton>
                )}
              </div>
            </div>
          );
        })}

        {passiveSkills.map((pk) => {
          const rank = char.skillRanks[pk.id] ?? 0;
          const allocCheck = canAllocateSkill(char, pk.id);

          return (
            <div
              key={pk.id}
              class={`card skill-card skill-card--passive${
                !activeNode.implemented ? ' skill-card--upcoming' : ''
              }`}
            >
              <div class="skill-card__top">
                <div class="skill-card__icon">
                  {renderSkillIcon(pk.id, pk.name)}
                </div>
                <div class="skill-card__title">
                  <strong>{pk.name}</strong>
                  <span class="tag tag-muted">Passive</span>
                </div>
                <span class="skill-card__rank tabular-nums">
                  Rank {rank}/{pk.maxRank}
                </span>
              </div>

              <div class="skill-card__desc">{pk.description}</div>

              <div class="skill-card__actions">
                <GameButton
                  variant="primary"
                  size="sm"
                  disabled={!activeNode.implemented || !allocCheck.ok}
                  disabledReason={
                    !activeNode.implemented
                      ? `Unlocks with ${activeNode.name}`
                      : allocCheck.reason
                  }
                  aria-label={`Increase ${pk.name} rank`}
                  onClick={() => {
                    const res = bridge.allocateSkillPoint?.(pk.id) ?? {
                      ok: false,
                      reason: 'Skill allocation unavailable.',
                    };
                    onFeedback(res, `${pk.name} increased to Rank ${rank + 1}.`);
                  }}
                >
                  +1 SP
                </GameButton>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
