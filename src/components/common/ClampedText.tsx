import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const CLAMP_CLASS = { 1: 'line-clamp-1', 2: 'line-clamp-2', 3: 'line-clamp-3' } as const;

/**
 * Text cut to a few lines, with a "show more" toggle that appears only when the text
 * is actually cut. Measured on screen rather than guessed from the character count,
 * so short text in a narrow column still gets the toggle.
 */
export function ClampedText({
  text,
  lines = 2,
  moreLabel,
  lessLabel,
  className,
}: {
  text: string;
  lines?: keyof typeof CLAMP_CLASS;
  moreLabel: string;
  lessLabel: string;
  className?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    // While expanded nothing is cut, so keep the last measurement (the toggle stays to collapse it)
    if (!el || expanded) return;
    const measure = () => setClipped(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, lines, expanded]);

  return (
    <>
      <p ref={ref} className={cn('whitespace-pre-line', !expanded && CLAMP_CLASS[lines], className)}>
        {text}
      </p>
      {(clipped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 rounded text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={expanded}
        >
          {expanded ? lessLabel : moreLabel}
        </button>
      )}
    </>
  );
}
