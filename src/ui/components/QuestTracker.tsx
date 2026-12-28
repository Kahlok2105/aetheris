import { useState } from 'preact/hooks';
import type { CharacterState } from '../../core/models/types';
import { getActiveQuests, isQuestComplete } from '../../core/systems/quests';
import { GameButton } from './GameButton';

interface QuestTrackerProps {
  character: CharacterState;
}

export function QuestTracker({ character }: QuestTrackerProps) {
  const [collapsed, setCollapsed] = useState(false);
  const active = getActiveQuests(character);
  if (active.length === 0) return null;

  return (
    <aside class="quest-tracker hud-interactive" aria-label="Active quests">
      <div class="quest-tracker__header">
        <strong>Quests ({active.length})</strong>
        <GameButton
          size="sm"
          variant="ghost"
          aria-label={collapsed ? 'Expand quest tracker' : 'Collapse quest tracker'}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? '+' : '−'}
        </GameButton>
      </div>
      {!collapsed && (
        <div class="quest-tracker__list">
          {active.map((q) => {
            const ready = isQuestComplete(character, q.id);
            const prog = character.questProgress?.[q.id];
            return (
              <div class="quest-tracker__item" key={q.id}>
                <div class="quest-tracker__title">
                  {q.title} {ready ? <span class="text-accent">(Ready!)</span> : null}
                </div>
                {q.objectives.map((obj) => (
                  <div class="quest-tracker__obj tabular-nums" key={obj.id}>
                    {obj.label}: {prog?.counts[obj.id] ?? 0}/{obj.requiredCount}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
