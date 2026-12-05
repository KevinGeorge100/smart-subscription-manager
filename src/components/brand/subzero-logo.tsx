import { cn } from '@/lib/utils';

type SubZeroLogoProps = {
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
};

/** SubZero's geometric shield mark, with an optional two-tone wordmark. */
export function SubZeroLogo({ className, showWordmark = false, wordmarkClassName }: SubZeroLogoProps) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5">
      <svg
        aria-hidden="true"
        focusable="false"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 32 32"
        fill="none"
        className={cn('shrink-0', className)}
      >
        <path d="M7 2.5h18L29 6.5v13.75L16 29.5 3 20.25V6.5l4-4Z" fill="#141414" />
        <path d="M25 2.5 29 6.5h-4V2.5Z" fill="#1EE3A8" />
        <path d="M22.25 8H11.5L8 11.5v3.25l3.5 3.5h9V20H10l-2 2 2.5 2.5h11l3.5-3.5v-3.5L21.5 14h-9v-2h9.25l2-2-1.5-2Z" fill="#F5F5F0" />
      </svg>
      {showWordmark && (
        <span className={cn('whitespace-nowrap text-[1em] font-semibold leading-none tracking-[-0.055em] text-[#F5F5F0]', wordmarkClassName)}>
          Sub<span className="text-[#8E8E93]">Zero</span>
        </span>
      )}
    </span>
  );
}
