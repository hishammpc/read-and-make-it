import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { adminDashboardKey, fetchAdminDashboard } from '@/hooks/useAdminDashboard';
import { fetchProgramsWithStats, programsWithStatsKey } from '@/hooks/usePrograms';
import { evaluationsByProgramKey, fetchEvaluationsByProgram } from '@/hooks/useEvaluations';
import { fetchUsersWithTrainingHours, usersWithTrainingHoursKey } from '@/hooks/useUsers';

/** Wait after a page opens so its own data loads first */
const DELAY_MS = 1500;

/**
 * Loads the heavier admin pages (dashboard, programs, training evaluations, users) in the
 * background with their default filters (this year, all months), so opening those menus
 * shows data at once instead of a loading skeleton. Pages already loaded within the last
 * minute are not fetched again (prefetchQuery respects staleTime).
 */
export function usePrefetchAdminPages(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => {
      const year = new Date().getFullYear();
      // Pages read month filters from the URL; the defaults are empty strings
      void queryClient.prefetchQuery({ queryKey: adminDashboardKey(year), queryFn: () => fetchAdminDashboard(year) });
      void queryClient.prefetchQuery({ queryKey: programsWithStatsKey, queryFn: fetchProgramsWithStats });
      void queryClient.prefetchQuery({
        queryKey: evaluationsByProgramKey(year, '', ''),
        queryFn: () => fetchEvaluationsByProgram(year, '', ''),
      });
      void queryClient.prefetchQuery({
        queryKey: usersWithTrainingHoursKey(year, '', ''),
        queryFn: () => fetchUsersWithTrainingHours(year, '', ''),
      });
    }, DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, queryClient]);
}
