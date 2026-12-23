import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'person' | 'org';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

function getInitials(name: string): string {
  const parts = name
    .replace(/^Dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'H';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({
  src,
  name,
  size = 'md',
  variant = 'person',
  className = '',
}: AvatarProps) {
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [src]);

  const shape = variant === 'org' ? 'rounded-lg' : 'rounded-full';
  const showImage = Boolean(src) && !errored;

  if (showImage) {
    return (
      <img
        src={src}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setErrored(true)}
        className={`${SIZE_CLASSES[size]} ${shape} object-cover shrink-0 bg-[#EEF3F8] border border-[#DCE4EE] ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${SIZE_CLASSES[size]} ${shape} shrink-0 flex items-center justify-center font-semibold tracking-tight ${
        variant === 'org'
          ? 'bg-[#EBF3FE] text-[#0B5ED7] border border-[#C7DCF9]'
          : 'bg-[#E2EBF6] text-[#1E3A5F] border border-[#DCE4EE]'
      } ${className}`}
    >
      {variant === 'org' ? (
        <Building2 className={size === 'xl' ? 'w-10 h-10' : size === 'lg' ? 'w-7 h-7' : 'w-4 h-4'} aria-hidden="true" />
      ) : (
        getInitials(name)
      )}
    </div>
  );
}
