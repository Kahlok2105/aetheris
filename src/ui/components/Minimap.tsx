import type { MinimapSnapshot } from '../bridge/gameBridge';

export interface MinimapProps {
  minimap: MinimapSnapshot | null;
}

const VIEW_W = 176;
const VIEW_H = 104;

export function Minimap({ minimap }: MinimapProps) {
  if (!minimap) return null;

  const safeW = Math.max(1, minimap.width);
  const safeH = Math.max(1, minimap.height);
  const sx = (x: number) => Math.max(0, Math.min(VIEW_W, (x / safeW) * VIEW_W));
  const sy = (y: number) => Math.max(0, Math.min(VIEW_H, (y / safeH) * VIEW_H));
  const sw = (w: number) => Math.max(1, (w / safeW) * VIEW_W);

  return (
    <section
      class="minimap hud-interactive"
      aria-label={`Minimap: ${minimap.mapName}`}
    >
      <div class="minimap__header">
        <span class="minimap__title" title={minimap.mapName}>
          {minimap.mapName}
        </span>
        {minimap.isSafeZone && <span class="minimap__safe-badge">Safe</span>}
      </div>

      <div class="minimap__canvas">
        <svg
          class="minimap__svg"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Map radar for ${minimap.mapName}`}
        >
          {minimap.platforms.map((p, i) => (
            <rect
              key={`plat-${i}`}
              x={sx(p.x)}
              y={sy(p.y)}
              width={sw(p.width)}
              height={p.oneWay ? 1.5 : 2.5}
              class={p.oneWay ? 'minimap__platform--oneway' : 'minimap__platform'}
            />
          ))}

          {minimap.ladders.map((l, i) => (
            <line
              key={`lad-${i}`}
              x1={sx(l.x)}
              y1={sy(l.topY)}
              x2={sx(l.x)}
              y2={sy(l.bottomY)}
              class="minimap__ladder"
            />
          ))}

          {minimap.portals.map((p, i) => (
            <rect
              key={`portal-${i}`}
              x={sx(p.x) - 2.5}
              y={sy(p.y) - 4}
              width={5}
              height={7}
              rx={1.5}
              class="minimap__portal"
            >
              <title>{p.label}</title>
            </rect>
          ))}

          {minimap.npcs.map((n, i) => (
            <circle
              key={`npc-${i}`}
              cx={sx(n.x)}
              cy={sy(n.y)}
              r={2.5}
              class="minimap__npc"
            >
              <title>{n.name}</title>
            </circle>
          ))}

          {minimap.monsters.map((m, i) => (
            <circle
              key={`mon-${i}`}
              cx={sx(m.x)}
              cy={sy(m.y)}
              r={m.isBoss ? 4 : 2.2}
              class={m.isBoss ? 'minimap__boss' : 'minimap__monster'}
            />
          ))}

          <circle
            cx={sx(minimap.player.x)}
            cy={sy(minimap.player.y)}
            r={3.5}
            class="minimap__player"
          />
        </svg>
      </div>
    </section>
  );
}
