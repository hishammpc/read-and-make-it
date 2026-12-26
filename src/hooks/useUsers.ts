import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/contexts/LanguageContext';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { getMonthRangeBounds } from '@/lib/dateUtils';
import { countsTowardTarget, hasAdminRole } from '@/lib/trainingTarget';

export interface Profile {
  id: string;
  name: string;
  email: string;
  department: string | null;
  grade: string | null;
  position: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface CreateUserInput {
  email: string;
  password: string;
  name: string;
  department?: string;
  grade?: string;
  position?: string;
  role?: 'admin' | 'employee';
}

export interface UpdateUserInput {
  name?: string;
  email?: string;
  department?: string;
  grade?: string;
  position?: string;
  status?: string;
}

/** Postgres unique violation (here: an email already on another profile) */
const isDuplicateKey = (error: unknown) => (error as { code?: string } | null)?.code === '23505';

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: () =>
      // Paged: PostgREST returns at most 1,000 rows per request
      fetchAllRows((from, to) =>
        supabase
          .from('profiles')
          .select(`
            *,
            user_roles(role)
          `)
          .order('created_at', { ascending: false })
          .order('id', { ascending: true })
          .range(from, to)
      ),
  });
}

export interface UserWithTrainingHours extends Profile {
  supervisor_id: string | null;
  training_hours: number;
  /** Trainings (program assignments) in the same period as training_hours */
  training_count: number;
  supervisor_name: string | null;
  is_admin: boolean;
}

/**
 * Every profile with its training hours for a year (or a month range in it) and its
 * supervisor's name. Shared by the Users list and the hours summary report so both
 * always show the same numbers. Hours count every assignment (D1) in the year the
 * program starts.
 */
export async function fetchUsersWithTrainingHours(
  year: number,
  fromMonth?: string,
  toMonth?: string
): Promise<UserWithTrainingHours[]> {
  // Paged reads need a unique tiebreaker in the order, or rows can repeat or go
  // missing between pages
  const startMonth = (fromMonth && fromMonth !== 'all') ? parseInt(fromMonth) : 1;
  const endMonth = (toMonth && toMonth !== 'all') ? parseInt(toMonth) : 12;
  const { start: startDate, end: endDate } = getMonthRangeBounds(year, startMonth, year, endMonth);

  // Both reads at once (they used to run one after the other)
  const [users, assignments] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from('profiles')
        .select(`
          *,
          user_roles(role)
        `)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    ),
    // `!inner` makes the date filter drop assignments outside the period instead of
    // returning them with an empty program
    fetchAllRows((from, to) =>
      supabase
        .from('program_assignments')
        .select(`
          id,
          user_id,
          programs!inner(hours, start_date_time)
        `)
        .gte('programs.start_date_time', startDate)
        .lt('programs.start_date_time', endDate)
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);

  const userMap: Record<string, string> = {};
  users.forEach((user: any) => {
    userMap[user.id] = user.name;
  });

  const hoursMap: Record<string, number> = {};
  const countMap: Record<string, number> = {};
  assignments.forEach((assignment: any) => {
    countMap[assignment.user_id] = (countMap[assignment.user_id] || 0) + 1;
    if (assignment.programs?.hours) {
      hoursMap[assignment.user_id] = (hoursMap[assignment.user_id] || 0) + assignment.programs.hours;
    }
  });

  return users.map((user: any) => ({
    ...user,
    training_hours: hoursMap[user.id] || 0,
    training_count: countMap[user.id] || 0,
    supervisor_name: user.supervisor_id ? userMap[user.supervisor_id] || null : null,
    is_admin: hasAdminRole(user.user_roles),
  }));
}

// Under 'users' so every user mutation's ['users'] invalidation refreshes it
export const usersWithTrainingHoursKey = (year: number, fromMonth?: string, toMonth?: string) =>
  ['users', 'with-training-hours', year, fromMonth, toMonth] as const;

export function useUsersWithTrainingHours(
  year: number = new Date().getFullYear(),
  fromMonth?: string,
  toMonth?: string
) {
  return useQuery({
    queryKey: usersWithTrainingHoursKey(year, fromMonth, toMonth),
    queryFn: () => fetchUsersWithTrainingHours(year, fromMonth, toMonth),
  });
}

export interface TargetStaffMember {
  id: string;
  name: string;
  email: string;
  position: string | null;
  department: string | null;
  supervisor_id: string | null;
}

/** Active staff without the admin role — the people the 40-hour target and yearly proposals apply to. */
export function useTargetStaff() {
  return useQuery({
    queryKey: ['users', 'target-staff'],
    queryFn: async (): Promise<TargetStaffMember[]> => {
      const rows = await fetchAllRows((from, to) =>
        supabase
          .from('profiles')
          .select('id, name, email, position, department, supervisor_id, status, user_roles(role)')
          .eq('status', 'active')
          .order('name', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
      );
      return rows
        .filter((row) => countsTowardTarget({ status: row.status, is_admin: hasAdminRole(row.user_roles) }))
        .map(({ id, name, email, position, department, supervisor_id }) => ({
          id, name, email, position, department, supervisor_id,
        }));
    },
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: ['users', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          *,
          user_roles(role)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async (input: Omit<CreateUserInput, 'password'>) => {
      // For MVP: Just create the profile directly without Supabase auth
      // Generate a temporary UUID for the user
      const userId = crypto.randomUUID();

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .insert({
          id: userId,
          name: input.name,
          email: input.email.toLowerCase().trim(),
          department: input.department || null,
          grade: input.grade || null,
          position: input.position || null,
          status: 'active',
        })
        .select()
        .single();

      if (profileError) throw profileError;

      // Assign role
      const { error: roleError } = await supabase
        .from('user_roles')
        .insert({
          user_id: userId,
          role: input.role || 'employee',
        });

      if (roleError) throw roleError;

      return profile;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast({
        title: t.common.success,
        description: t.toasts.userCreated,
      });
    },
    onError: (error: Error) => {
      toast({
        title: t.common.errorTitle,
        description: isDuplicateKey(error) ? t.toasts.emailExists : error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: UpdateUserInput }) => {
      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['users', variables.id] });
      toast({
        title: t.common.success,
        description: t.toasts.userUpdated,
      });
    },
    onError: (error: Error) => {
      toast({
        title: t.common.errorTitle,
        description: isDuplicateKey(error) ? t.toasts.emailExists : error.message,
        variant: 'destructive',
      });
    },
  });
}

/** Mark a leaver inactive (or bring them back). Inactive staff can't sign in and drop out of the 40-hour figures. */
export function useSetUserStatus() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'active' | 'inactive' }) => {
      const { data, error } = await supabase
        .from('profiles')
        .update({ status })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, { status }) => {
      // Status decides who counts for the target, leaderboards, teams and supervisor lists
      for (const key of ['users', 'enhanced-admin-dashboard', 'leaderboard', 'team-training-hours', 'has-team', 'staff-with-supervisors', 'potential-supervisors']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast({
        title: t.common.success,
        description: status === 'active' ? t.toasts.userReactivated : t.toasts.userDeactivated,
      });
    },
    onError: (error: Error) => {
      toast({
        title: t.common.errorTitle,
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

/** What deleting a user takes with them (their own records cascade away) and whether anything blocks it. */
export interface UserDeletionImpact {
  trainings: number;
  trainingHours: number;
  certificates: number;
  evaluations: number;
  annualEvaluations: number;
  proposals: number;
  /** Staff who still have this user as their supervisor; the database refuses the delete while any remain. */
  supervisees: number;
}

export function useUserDeletionImpact(id: string | null) {
  return useQuery({
    queryKey: ['user-deletion-impact', id],
    enabled: !!id,
    staleTime: 0,
    queryFn: async (): Promise<UserDeletionImpact> => {
      const userId = id as string;
      const countOf = async (table: 'certificates' | 'evaluations' | 'annual_evaluations' | 'proposed_trainings') => {
        const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true }).eq('user_id', userId);
        if (error) throw error;
        return count ?? 0;
      };
      const [assignments, certificates, evaluations, annualEvaluations, proposals, supervisees] = await Promise.all([
        fetchAllRows((from, to) =>
          supabase.from('program_assignments').select('id, programs(hours)').eq('user_id', userId).order('id').range(from, to)
        ),
        countOf('certificates'),
        countOf('evaluations'),
        countOf('annual_evaluations'),
        countOf('proposed_trainings'),
        supabase
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .eq('supervisor_id', userId)
          .then(({ count, error }) => {
            if (error) throw error;
            return count ?? 0;
          }),
      ]);
      const trainingHours = (assignments as { programs: { hours: number | null } | null }[]).reduce(
        (sum, row) => sum + (Number(row.programs?.hours) || 0),
        0
      );
      return {
        trainings: assignments.length,
        trainingHours,
        certificates,
        evaluations,
        annualEvaluations,
        proposals,
        supervisees,
      };
    },
  });
}

/** Postgres foreign-key violation: the user is still referenced elsewhere (e.g. as a supervisor or evaluator) */
const isForeignKeyViolation = (error: unknown) => (error as { code?: string } | null)?.code === '23503';

/**
 * Permanently delete a user. Their training records, certificates, evaluations, annual evaluations,
 * proposals and role go with them (ON DELETE CASCADE), so program participant counts drop too.
 */
export function useDeleteUser() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async ({ id }: { id: string; name: string }) => {
      const { error } = await supabase.from('profiles').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_, { name }) => {
      // Hours, participant counts, dashboards and reports all change
      queryClient.invalidateQueries();
      toast({
        title: t.common.success,
        description: t.adminStaff.users.deleted(name),
      });
    },
    onError: (error: Error) => {
      toast({
        title: t.common.errorTitle,
        description: isForeignKeyViolation(error) ? t.adminStaff.users.deleteBlockedOther : error.message,
        variant: 'destructive',
      });
    },
  });
}
