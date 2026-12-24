import { ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from '@/hooks/use-media-query';

/** Id of the slot in AppShell's top bar, left of the BM/EN switch. */
export const TOP_BAR_SLOT_ID = 'app-top-bar-slot';

/** Laptop and wider: controls that sit in the top bar instead of above the page (MPC, 2026-12). */
export const LAPTOP_QUERY = '(min-width: 1024px)';

/**
 * Puts page controls (e.g. the dashboard year) into the top bar on laptop screens.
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
