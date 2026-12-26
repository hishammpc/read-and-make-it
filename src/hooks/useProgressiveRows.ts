import { startTransition, useEffect, useState } from 'react';

/**
 * Shows the first `first` rows straight away and the rest just after the page has painted.
 * A year's table can hold 300-450 rows (each with buttons, badges and dates), and drawing
 * them all before anything appeared took 1-2 s on a phone. Totals and exports should keep
 * using the full list; only the rendered rows are cut.
 */
export function useProgressiveRows<T>(rows: T[], first = 50): T[] {
  const [showAll, setShowAll] = useState(false);
  const needsMore = !showAll && rows.length > first;

  useEffect(() => {
    if (!needsMore) return;
    let timer = 0;
    // After the next paint, then at low priority so taps and scrolling stay responsive
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => startTransition(() => setShowAll(true)), 0);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [needsMore]);

  return needsMore ? rows.slice(0, first) : rows;
}
