import { teamStyle } from '../ui.tsx';
import type { TeamId } from '../../../shared/types.ts';
export function Jersey({ id }: { id: TeamId }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 60" className="kit" style={teamStyle(id)}>
      <path
        fill="var(--team)"
        stroke="#101820"
        strokeOpacity=".25"
        d="M22 3 10 8 1 24l12 6 4-6-1 32h32l-1-32 4 6 12-6L54 8 42 3Q32 9 22 3Z"
      />
      <path
        fill="var(--team-ink)"
        opacity=".83"
        d="M22 3Q32 9 42 3l-3 6-7 6-7-6ZM3 20l12 6-2 4-12-6Zm58 0-12 6 2 4 12-6Z"
      />
      <path fill="#000" opacity=".12" d="m17 23 5 22 20 3 5-25 1 33H16Z" />
      <path
        stroke="var(--team-ink)"
        strokeWidth="2"
        opacity=".6"
        d="M23 9 12 13l-4 7m33-11 11 4 4 7M16 51h32"
        fill="none"
      />
      <text
        x="32"
        y="35"
        textAnchor="middle"
        fill="var(--team-ink)"
        fontWeight="800"
        fontSize={id.length > 3 ? 9 : 12}
      >
        {id}
      </text>
    </svg>
  );
}
