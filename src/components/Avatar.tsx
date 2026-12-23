import { useState } from 'react';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export function Avatar({ src, name, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'R';

  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-xs'
      : size === 'lg'
        ? 'w-10 h-10 text-sm'
        : 'w-8 h-8 text-xs';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${name} avatar`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-lg object-cover shrink-0 bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-700`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} rounded-lg shrink-0 flex items-center justify-center font-semibold bg-blue-600/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border border-blue-600/15 dark:border-blue-400/20`}
    >
      {initials}
    </div>
  );
}
