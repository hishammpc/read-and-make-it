import { ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from '@/hooks/use-media-query';

/** Id of the slot in AppShell's top bar, left of the BM/EN switch. */
export const TOP_BAR_SLOT_ID = 'app-top-bar-slot';

/** Laptop and wider, or a phone (upright or sideways): controls that sit in the top bar instead of above
 *  the page (MPC, 2026-12). Matches the Tailwind `lg`, `phone-ls` and `phone-pt` screens. */
export const LAPTOP_QUERY =
  '(min-width: 1024px), (orientation: landscape) and (max-height: 500px), (max-width: 767px) and (orientation: portrait)';

/**
 * Puts page controls (e.g. the dashboard year) into the top bar on laptop screens and phones held sideways.
 * Renders nothing on smaller screens: the page shows its own copy there.
 */
export function TopBarActions({ children }: { children: ReactNode }) {
  const isLaptop = useMediaQuery(LAPTOP_QUERY);
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setSlot(document.getElementById(TOP_BAR_SLOT_ID));
  }, []);

  if (!isLaptop || !slot) return null;
  return createPortal(children, slot);
}
