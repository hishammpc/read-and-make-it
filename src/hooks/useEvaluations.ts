import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/contexts/LanguageContext';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { getMonthRangeBounds } from '@/lib/dateUtils';
import {
  getEvaluationComment,
  getEvaluationFormVersion,
  summarizeSkillChange,
  type EvaluationFormVersion,
  type SkillChangeSummary,
} from '@/lib/evaluationForms';

export interface EvaluationTemplate {
  id: string;
  program_id: string | null;
  title: string;
  questions: any;
  created_at: string;
  updated_at: string;
}

export interface Evaluation {
  id: string;
  user_id: string;
  program_id: string;
  template_id: string | null;
  answers: any;
  submitted_at: string;
}

export interface CreateEvaluationTemplateInput {
  program_id?: string;
  title: string;
  questions: any[];
}

export interface SubmitEvaluationInput {
  program_id: string;
  template_id?: string;
  answers: any;
}

export function useEvaluationTemplates() {
  return useQuery({
    queryKey: ['evaluation-templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('evaluation_templates')
        .select(`
          *,
          programs:program_id(id, title)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data;
    },
  });
}

export function useEvaluationTemplate(id: string) {
  return useQuery({
    queryKey: ['evaluation-templates', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('evaluation_templates')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as EvaluationTemplate;
    },
    enabled: !!id,
  });
}

export function useProgramEvaluationTemplate(programId: string) {
  return useQuery({
    queryKey: ['evaluation-templates', 'program', programId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('evaluation_templates')
        .select('*')
        .eq('program_id', programId)
        .maybeSingle();

      if (error) throw error;
      return data as EvaluationTemplate | null;
    },
    enabled: !!programId,
  });
}

export function useCreateEvaluationTemplate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async (template: CreateEvaluationTemplateInput) => {
      const { data, error } = await supabase
        .from('evaluation_templates')
        .insert(template)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluation-templates'] });
      toast({
        title: t.common.success,
        description: t.toasts.templateCreated,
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

export function useUpdateEvaluationTemplate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async ({
      id,
      updates,
    }: {
      id: string;
      updates: Partial<CreateEvaluationTemplateInput>;
    }) => {
      const { data, error } = await supabase
        .from('evaluation_templates')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['evaluation-templates'] });
      queryClient.invalidateQueries({ queryKey: ['evaluation-templates', variables.id] });
      toast({
        title: t.common.success,
        description: t.toasts.templateUpdated,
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

export function useDeleteEvaluationTemplate() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('evaluation_templates')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluation-templates'] });
      toast({
        title: t.common.success,
        description: t.toasts.templateDeleted,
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

// Evaluation submissions
export function useEvaluations() {
  return useQuery({
    queryKey: ['evaluations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('evaluations')
        .select(`
          *,
          profiles:user_id(id, name, email),
          programs:program_id(id, title)
        `)
        .order('submitted_at', { ascending: false });

      if (error) throw error;
      return data;
    },
  });
}

export function useUserEvaluations(userId: string) {
  return useQuery({
    queryKey: ['evaluations', 'user', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('evaluations')
        .select(`
          *,
          programs:program_id(id, title, category, start_date_time, end_date_time)
        `)
        .eq('user_id', userId)
        .order('submitted_at', { ascending: false });

      if (error) throw error;
      return data;
    },
    enabled: !!userId,
  });
}

export function useSubmitEvaluation() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t } = useLanguage();

  return useMutation({
    mutationFn: async ({ userId, evaluation }: { userId: string; evaluation: SubmitEvaluationInput }) => {
      const { data, error } = await supabase
        .from('evaluations')
        .insert({
          user_id: userId,
          ...evaluation,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluations'] });
      toast({
        title: t.common.success,
        description: t.toasts.evaluationSubmitted,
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

// Get evaluations grouped by program with aggregated stats
export interface ProgramEvaluationSummary {
  programId: string;
  programTitle: string;
  totalAssigned: number;
  totalResponses: number;
  /** 1 = BAGUS/SEDERHANA/LEMAH form; 2 = before/after improvement form (programs from 2027) */
  formVersion: EvaluationFormVersion;
  /** v1 only */
  averageRating: string;
  averageScore: number;
  /** v2 only: question-2 outcome counts; null when there are no usable responses yet */
  improvement: SkillChangeSummary | null;
  comments: string[];
  startDate: string;
  endDate: string;
  notifyForEvaluation: boolean;
}

export const evaluationsByProgramKey = (year?: number, fromMonth?: string, toMonth?: string) =>
  ['evaluations-by-program', year, fromMonth, toMonth] as const;

export function useEvaluationsByProgram(year?: number, fromMonth?: string, toMonth?: string) {
  return useQuery({
    queryKey: evaluationsByProgramKey(year, fromMonth, toMonth),
    queryFn: () => fetchEvaluationsByProgram(year, fromMonth, toMonth),
  });
}

/** Training Evaluations page data (also prefetched in the background, see usePrefetchAdminPages) */
export async function fetchEvaluationsByProgram(
  year?: number,
  fromMonth?: string,
  toMonth?: string
): Promise<ProgramEvaluationSummary[]> {
      const currentYear = year || new Date().getFullYear();
      const startMonth = (fromMonth && fromMonth !== 'all') ? parseInt(fromMonth) : 1;
      const endMonth = (toMonth && toMonth !== 'all') ? parseInt(toMonth) : 12;

      const { start: startDate, end: endDate } = getMonthRangeBounds(currentYear, startMonth, currentYear, endMonth);

      // Programs in the period and their evaluations, fetched together. Evaluations are
      // matched by their program's start date (same period) instead of listing every
      // program id in the URL: with ~450 programs that list made a 17 KB request, sent
      // twice (preflight + read) for every page.
      const [programsResult, evaluations] = await Promise.all([
        supabase
          .from('programs')
          .select(`
            id,
            title,
            start_date_time,
            end_date_time,
            notify_for_evaluation,
            program_assignments(count)
          `)
          .gte('start_date_time', startDate)
          .lt('start_date_time', endDate)
          .order('start_date_time', { ascending: false }),
        // Paginated: a year's evaluations can exceed the 1000-row cap.
        fetchAllRows((from, to) =>
          supabase
            .from('evaluations')
            .select('*, programs!inner(start_date_time)')
            .gte('programs.start_date_time', startDate)
            .lt('programs.start_date_time', endDate)
            .order('id')
            .range(from, to)
        ),
      ]);

      const { data: programs, error: programsError } = programsResult;
      if (programsError) throw programsError;

      if (!programs || programs.length === 0) {
        return [];
      }

      // Group evaluations by program once (filtering the whole list for each program was
      // ~500k comparisons for a year), then calculate stats
      const evalsByProgram = new Map<string, any[]>();
      for (const e of evaluations || []) {
        const list = evalsByProgram.get(e.program_id);
        if (list) list.push(e);
        else evalsByProgram.set(e.program_id, [e]);
      }

      const result: ProgramEvaluationSummary[] = programs?.map(program => {
        const programEvals = evalsByProgram.get(program.id) || [];
        const totalAssigned = (program.program_assignments as any)?.[0]?.count || 0;

        // Calculate average rating from all q1-q5 answers
        const allScores: number[] = [];
        programEvals.forEach(e => {
          const answers = e.answers as any;
          ['q1', 'q2', 'q3', 'q4', 'q5'].forEach(q => {
            const rating = answers?.[q];
            if (rating === 'BAGUS') allScores.push(3);
            else if (rating === 'SEDERHANA') allScores.push(2);
            else if (rating === 'LEMAH') allScores.push(1);
          });
        });

        const avgScore = allScores.length > 0
          ? allScores.reduce((a, b) => a + b, 0) / allScores.length
          : 0;

        // Determine average rating label
        let avgRating = '-';
        if (avgScore >= 2.5) avgRating = 'BAGUS';
        else if (avgScore >= 1.5) avgRating = 'SEDERHANA';
        else if (avgScore > 0) avgRating = 'LEMAH';

        // Comments from either form (v1 q6, v2 comment)
        const comments = programEvals.map((e) => getEvaluationComment(e.answers)).filter(Boolean);
        const formVersion = getEvaluationFormVersion(program.start_date_time);

        return {
          programId: program.id,
          programTitle: program.title,
          totalAssigned,
          totalResponses: programEvals.length,
          formVersion,
          averageRating: avgRating,
          averageScore: avgScore,
          improvement: formVersion === 2 ? summarizeSkillChange(programEvals) : null,
          comments,
          startDate: program.start_date_time,
          endDate: program.end_date_time,
          notifyForEvaluation: program.notify_for_evaluation ?? true,
        };
      }) || [];

      return result;
}

// Get evaluation summary for a specific program with question-level breakdown
export interface ProgramEvaluationDetails {
  totalAssigned: number;
  totalResponses: number;
  averageRating: string;
  averageScore: number;
  questionScores: {
    question: string;
    shortLabel: string;
    avgScore: number;
    bagusCount: number;
    sederhanaCount: number;
    lemahCount: number;
  }[];
  /** Before/after form (programs from 2027): question-2 outcome counts; null for the old form or no responses */
  improvement: SkillChangeSummary | null;
  comments: string[];
}

const QUESTION_LABELS = [
  { id: 'q1', text: 'Program ini mencapai objektif', short: 'Objektif' },
  { id: 'q2', text: 'Tenaga pengajar yang berpengalaman', short: 'Pengajar' },
  { id: 'q3', text: 'Bahan (Material) yang digunakan adalah maklumat terkini', short: 'Bahan' },
  { id: 'q4', text: 'Program ini bermanfaat', short: 'Bermanfaat' },
  { id: 'q5', text: 'Program ini wajar diteruskan di masa akan datang', short: 'Diteruskan' },
];

export function useProgramEvaluationDetails(programId: string) {
  return useQuery({
    queryKey: ['program-evaluation-details', programId],
    queryFn: async () => {
      // Get total assigned
      const { data: assignments, error: assignError } = await supabase
        .from('program_assignments')
        .select('id')
        .eq('program_id', programId);

      if (assignError) throw assignError;

      // Get all evaluations for this program
      const { data: evaluations, error: evalError } = await supabase
        .from('evaluations')
        .select('*')
        .eq('program_id', programId);

      if (evalError) throw evalError;

      const totalAssigned = assignments?.length || 0;
      const totalResponses = evaluations?.length || 0;

      // Calculate per-question scores
      const questionScores = QUESTION_LABELS.map(q => {
        let bagusCount = 0;
        let sederhanaCount = 0;
        let lemahCount = 0;

        evaluations?.forEach(e => {
          const answer = (e.answers as any)?.[q.id];
          if (answer === 'BAGUS') bagusCount++;
          else if (answer === 'SEDERHANA') sederhanaCount++;
          else if (answer === 'LEMAH') lemahCount++;
        });

        const total = bagusCount + sederhanaCount + lemahCount;
        const avgScore = total > 0
          ? (bagusCount * 3 + sederhanaCount * 2 + lemahCount * 1) / total
          : 0;

        return {
          question: q.text,
          shortLabel: q.short,
          avgScore,
          bagusCount,
          sederhanaCount,
          lemahCount,
        };
      });

      // Calculate overall average
      const allScores = questionScores.filter(q => q.avgScore > 0).map(q => q.avgScore);
      const avgScore = allScores.length > 0
        ? allScores.reduce((a, b) => a + b, 0) / allScores.length
        : 0;

      let avgRating = '-';
      if (avgScore >= 2.5) avgRating = 'BAGUS';
      else if (avgScore >= 1.5) avgRating = 'SEDERHANA';
      else if (avgScore > 0) avgRating = 'LEMAH';

      // Comments from either form (v1 q6, v2 comment)
      const comments = (evaluations || []).map((e) => getEvaluationComment(e.answers)).filter(Boolean);

      return {
        totalAssigned,
        totalResponses,
        averageRating: avgRating,
        averageScore: avgScore,
        questionScores,
        // Before/after form (programs from 2027); null for the old form
        improvement: summarizeSkillChange(evaluations || []),
        comments,
      } as ProgramEvaluationDetails;
    },
    enabled: !!programId,
  });
}
