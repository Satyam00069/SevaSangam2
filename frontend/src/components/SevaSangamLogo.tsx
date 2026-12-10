import { cn } from '../utils/cn';

interface SevaSangamLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  inverted?: boolean;
  className?: string;
}

export function SevaSangamLogo({
  size = 'md',
  showTagline = false,
  inverted = false,
  className,
}: SevaSangamLogoProps) {
  const iconDims =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const titleSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className={cn('inline-flex items-center gap-3', className)}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconDims, 'shrink-0')}
        aria-hidden="true"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          fill={inverted ? '#FFFFFF' : '#0F766E'}
        />
        {/* Connected community nodes */}
        <circle
          cx="32"
          cy="17"
          r="5"
          fill={inverted ? '#0F766E' : '#CCFBF1'}
        />
        <circle
          cx="18"
          cy="26"
          r="4"
          fill={inverted ? '#134E4A' : '#5EEAD4'}
        />
        <circle
          cx="46"
          cy="26"
          r="4"
          fill={inverted ? '#134E4A' : '#5EEAD4'}
        />
        <path
          d="M21.5 24.5L28 19.5M42.5 24.5L36 19.5"
          stroke={inverted ? '#0F766E' : '#99F6E4'}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Helping hands cradling community */}
        <path
          d="M14 35C14 35 19.5 42 29 45.5C30.8 46.2 33.2 46.2 35 45.5C44.5 42 50 35 50 35"
          stroke={inverted ? '#134E4A' : '#FFFFFF'}
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19 44.5C22.5 49 27 51.5 32 51.5C37 51.5 41.5 49 45 44.5"
          stroke={inverted ? '#0F766E' : '#F59E0B'}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
      <div className="flex flex-col">
        <span
          className={cn(
            'font-heading font-bold tracking-tight leading-none',
            titleSize,
            inverted ? 'text-white' : 'text-[#134E4A]'
          )}
        >
          Seva Sangam
        </span>
        {showTagline && (
          <span
            className={cn(
              'mt-1 text-xs font-medium',
              inverted ? 'text-teal-100' : 'text-slate-500'
            )}
          >
            Connecting People in Need with People Who Can Help
          </span>
        )}
      </div>
    </div>
  );
}
