// Supabase/PostgREST returns at most 1000 rows per request by default. Any query
// that aggregates across all users/programs (dashboards, leaderboard, reports)
// silently truncates past row 1000, producing undercounted hours/participants and
// dropping the most recent months. This helper pages through the full result set.
//
// Usage: pass a factory that builds a FRESH query for the given inclusive [from, to]
// window. `.range()` must be the last call in the chain, and the query must be ordered
// by something unique (end with `.order('id')`): without a stable order Postgres may
// return a row on two pages, or on none, and totals drift.
//
//   const rows = await fetchAllRows((from, to) =>
//     supabase.from('program_assignments').select('...').gte(...).order('id').range(from, to)
//   );

const PAGE_SIZE = 1000;
const MAX_PAGES = 200; // Runaway guard: up to 200k rows.
// After a full first page, later pages are requested this many at a time. Each request
// costs a network round trip (~0.5 s on a phone), so 5 pages one after another took
// 2-3 s where two rounds now do.
const PARALLEL_PAGES = 4;

export async function fetchAllRows<T = any>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>
): Promise<T[]> {
  const fetchPage = async (page: number): Promise<T[]> => {
    const from = page * PAGE_SIZE;
    const { data, error } = await buildQuery(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    return data || [];
  };

  const rows: T[] = await fetchPage(0);
  // A short page means we've reached the end.
  if (rows.length < PAGE_SIZE) return rows;

  for (let first = 1; first < MAX_PAGES; first += PARALLEL_PAGES) {
    const pages = Array.from({ length: Math.min(PARALLEL_PAGES, MAX_PAGES - first) }, (_, i) => first + i);
    const batches = await Promise.all(pages.map(fetchPage));
    for (const batch of batches) {
      rows.push(...batch);
      if (batch.length < PAGE_SIZE) return rows;
    }
  }

  return rows;
}
