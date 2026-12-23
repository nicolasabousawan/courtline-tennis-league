import type { Player } from '../types/league';

interface PlayerAvatarProps {
  player: Player;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const SIZE_MAP = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
};

export function PlayerAvatar({ player, size = 'sm' }: PlayerAvatarProps) {
  return (
    <div
      className={`${SIZE_MAP[size]} inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white shadow-xs ring-2 ring-white`}
      style={{ backgroundColor: player.avatarColor }}
      aria-hidden="true"
    >
      {getInitials(player.name)}
    </div>
  );
}
