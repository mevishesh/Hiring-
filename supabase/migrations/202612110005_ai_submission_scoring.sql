alter table public.challenge_submissions
  add column ai_score integer,
  add column ai_rubric_scores jsonb not null default '{}'::jsonb,
  add column ai_feedback text not null default '',
  add column ai_model text,
  add column ai_scored_at timestamptz;

alter table public.challenge_submissions
  add constraint challenge_submissions_ai_score_check
  check (ai_score is null or ai_score between 0 and 100);
