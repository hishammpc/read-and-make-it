import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/contexts/LanguageContext';
import { fetchAllRows } from '@/lib/fetchAllRows';

export interface Program {
  id: string;
  title: string;
  description: string | null;
  category: string;
  start_date_time: string;
  end_date_time: string;
  location: string | null;
  organizer: string | null;
  trainer: string | null;
  hours: number;
  status: string;
  notify_for_evaluation: boolean;
  training_type: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateProgramInput {
  title: string;
  description?: string;
  category: string;
  start_date_time: string;
  end_date_time: string;
  location?: string;
  organizer?: string;
  trainer?: string;
  hours: number;
  status?: string;
  notify_for_evaluation?: boolean;
  training_type?: string;
}

export function usePrograms() {
  return useQuery({
    queryKey: ['programs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('programs')
        .select('*')
        .order('start_date_time', { ascending: false });

      if (error) throw error;
      return data as Program[];
    },
  });
}

export function useProgram(id: string) {
  return useQuery({
    queryKey: ['programs', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('programs')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as Program;
    },
    enabled: !!id,
  });
}

export function useCreateProgram() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async (program: CreateProgramInput) => {
      const { data, error } = await supabase
        .from('programs')
        .insert(program)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      toast({
        title: t.common.success,
        description: t.toasts.programCreated,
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

export function useUpdateProgram() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: Partial<CreateProgramInput> }) => {
      const { data, error } = await supabase
        .from('programs')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      queryClient.invalidateQueries({ queryKey: ['programs', variables.id] });
      toast({
        title: t.common.success,
        description: t.toasts.programUpdated,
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

export function useDeleteProgram() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('programs')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      queryClient.invalidateQueries({ queryKey: ['programs-with-stats'] });
      toast({
        title: t.common.success,
        description: t.toasts.programDeleted,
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

// Programs with participant counts (also prefetched in the background, see usePrefetchAdminPages)
export const programsWithStatsKey = ['programs-with-stats'] as const;

export async function fetchProgramsWithStats() {
  // Paginated to bypass the 1000-row cap (each program's participant count
  // rides along via the aggregate embed).
  return await fetchAllRows((from, to) =>
    supabase
      .from('programs')
      .select(`
        *,
        program_assignments(count)
      `)
      .order('start_date_time', { ascending: false })
      .order('id')
      .range(from, to)
  );
}

export function useProgramsWithStats() {
  return useQuery({
    queryKey: programsWithStatsKey,
    queryFn: fetchProgramsWithStats,
  });
}
