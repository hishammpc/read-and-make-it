-- Keep a completed annual evaluation when the person who evaluated it is deleted:
-- the evaluation, scores and answers stay; only supervisor_id becomes NULL.
-- Applied to production on 2026-12-18 (MPC request, so old placeholder accounts can be deleted).
alter table public.annual_evaluations
  drop constraint annual_evaluations_supervisor_id_fkey,
  add constraint annual_evaluations_supervisor_id_fkey
    foreign key (supervisor_id) references public.profiles(id) on delete set null;
