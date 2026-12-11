create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('candidate', 'employer')),
  full_name text not null default '',
  city text not null default '',
  headline text not null default '',
  bio text not null default '',
  education text not null default '',
  skills text[] not null default '{}',
  resume_path text,
  resume_filename text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null,
  website text not null default '',
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  title text not null,
  location text not null default '',
  employment_type text not null default 'Full-time',
  description text not null,
  challenge_title text not null,
  challenge_prompt text not null,
  challenge_rubric jsonb not null default '[
    {"name":"Customer empathy","weight":30},
    {"name":"Clear communication","weight":25},
    {"name":"Problem solving","weight":25},
    {"name":"Judgment","weight":20}
  ]'::jsonb,
  status text not null default 'published' check (status in ('draft', 'published', 'closed')),
  created_at timestamptz not null default now()
);

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('achievement', 'project', 'idea')),
  title text not null,
  description text not null default '',
  url text not null default '',
  file_path text,
  file_name text,
  created_at timestamptz not null default now()
);

create table public.challenge_submissions (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  blind_code text not null unique,
  response_text text not null,
  score integer check (score between 0 and 100),
  rubric_scores jsonb not null default '{}'::jsonb,
  review_note text not null default '',
  shortlisted boolean not null default false,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table public.submission_identities (
  submission_id uuid primary key references public.challenge_submissions(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (candidate_id, job_id)
);

create table public.revealed_submission_identities (
  submission_id uuid primary key references public.challenge_submissions(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  revealed_by uuid not null references public.profiles(id),
  revealed_at timestamptz not null default now()
);

create index jobs_status_created_at_idx on public.jobs (status, created_at desc);
create index jobs_organization_id_idx on public.jobs (organization_id);
create index portfolio_items_profile_id_idx on public.portfolio_items (profile_id);
create index challenge_submissions_job_id_idx on public.challenge_submissions (job_id);
create index submission_identities_candidate_id_idx on public.submission_identities (candidate_id);
create index submission_identities_job_id_idx on public.submission_identities (job_id);

create view public.candidate_directory
with (security_invoker = false, security_barrier = true)
as
select
  id,
  'K-' || upper(substr(replace(id::text, '-', ''), 1, 8)) as blind_code,
  city,
  headline,
  bio,
  skills
from public.profiles
where role = 'candidate' and is_public = true;

grant select on public.candidate_directory to authenticated;

create or replace function public.employer_can_discover_candidate(p_candidate_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_candidate_id
      and p.role = 'candidate'
      and p.is_public = true
  )
  and exists (
    select 1 from public.organizations o
    where o.owner_id = auth.uid()
      and o.verified_at is not null
  )
  and not exists (
    select 1
    from public.submission_identities si
    join public.challenge_submissions s on s.id = si.submission_id
    join public.jobs j on j.id = s.job_id
    join public.organizations o on o.id = j.organization_id
    where si.candidate_id = p_candidate_id
      and o.owner_id = auth.uid()
      and s.reviewed_at is null
  );
$$;

create or replace view public.candidate_directory
with (security_invoker = false, security_barrier = true)
as
select
  id,
  'K-' || upper(substr(replace(id::text, '-', ''), 1, 8)) as blind_code,
  city,
  headline,
  bio,
  skills
from public.profiles
where role = 'candidate'
  and is_public = true
  and public.employer_can_discover_candidate(id);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
  person_name text := coalesce(new.raw_user_meta_data ->> 'full_name', '');
begin
  if requested_role is null or requested_role not in ('candidate', 'employer') then
    raise exception 'Choose either a candidate or employer account.';
  end if;

  insert into public.profiles (id, role, full_name)
  values (new.id, requested_role, person_name);

  if requested_role = 'employer' then
    if nullif(trim(new.raw_user_meta_data ->> 'company_name'), '') is null then
      raise exception 'Company name is required for employer registration.';
    end if;

    insert into public.organizations (owner_id, name, website)
    values (
      new.id,
      trim(new.raw_user_meta_data ->> 'company_name'),
      coalesce(trim(new.raw_user_meta_data ->> 'company_website'), '')
    );
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create or replace function public.prevent_company_self_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' and new.verified_at is distinct from old.verified_at then
    raise exception 'Company verification can only be changed by an administrator.';
  end if;
  return new;
end;
$$;

create trigger prevent_company_self_verification
  before update on public.organizations
  for each row execute procedure public.prevent_company_self_verification();

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.jobs enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.challenge_submissions enable row level security;
alter table public.submission_identities enable row level security;
alter table public.revealed_submission_identities enable row level security;

create policy "Profiles are private to their owner"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "Candidates can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) and role = 'candidate')
  with check (id = (select auth.uid()) and role = 'candidate');

create policy "Owners can read their company"
  on public.organizations for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "Verified company names are visible to signed-in users"
  on public.organizations for select to authenticated
  using (verified_at is not null);

create policy "Candidates and verified companies can read published jobs"
  on public.jobs for select to authenticated
  using (
    (
      status = 'published'
      and exists (
        select 1 from public.organizations o
        where o.id = jobs.organization_id
          and o.verified_at is not null
      )
    )
    or exists (
      select 1 from public.organizations o
      where o.id = jobs.organization_id
        and o.owner_id = (select auth.uid())
    )
  );

create policy "Verified employers can create jobs for their company"
  on public.jobs for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.organizations o
      join public.profiles p on p.id = o.owner_id
      where o.id = jobs.organization_id
        and o.owner_id = (select auth.uid())
        and o.verified_at is not null
        and p.role = 'employer'
    )
  );

create policy "Verified employers can update their own jobs"
  on public.jobs for update to authenticated
  using (
    exists (
      select 1 from public.organizations o
      where o.id = jobs.organization_id
        and o.owner_id = (select auth.uid())
        and o.verified_at is not null
    )
  )
  with check (
    created_by = (select auth.uid())
    and
    exists (
      select 1 from public.organizations o
      where o.id = jobs.organization_id
        and o.owner_id = (select auth.uid())
        and o.verified_at is not null
    )
  );

create policy "Candidates manage their own portfolio"
  on public.portfolio_items for all to authenticated
  using (
    profile_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'candidate'
    )
  )
  with check (
    profile_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'candidate'
    )
  );

create policy "Verified employers can read public portfolios"
  on public.portfolio_items for select to authenticated
  using (public.employer_can_discover_candidate(portfolio_items.profile_id));

create policy "Employers can read portfolios after revealing identity"
  on public.portfolio_items for select to authenticated
  using (
    exists (
        select 1
        from public.revealed_submission_identities ri
        join public.challenge_submissions s on s.id = ri.submission_id
        join public.jobs j on j.id = s.job_id
        join public.organizations o on o.id = j.organization_id
        where ri.candidate_id = portfolio_items.profile_id
          and ri.revealed_by = (select auth.uid())
          and o.owner_id = (select auth.uid())
          and o.verified_at is not null
    )
  );

create policy "Candidates can read their own submissions"
  on public.challenge_submissions for select to authenticated
  using (
    exists (
      select 1 from public.submission_identities si
      where si.submission_id = challenge_submissions.id
        and si.candidate_id = (select auth.uid())
    )
  );

create policy "Employers can read blind submissions for their jobs"
  on public.challenge_submissions for select to authenticated
  using (
    exists (
      select 1 from public.jobs j
      join public.organizations o on o.id = j.organization_id
      where j.id = challenge_submissions.job_id
        and o.owner_id = (select auth.uid())
        and o.verified_at is not null
    )
  );

create policy "Candidates can read their submission identity mapping"
  on public.submission_identities for select to authenticated
  using (candidate_id = (select auth.uid()));

create policy "Candidates can read revealed submission mappings"
  on public.revealed_submission_identities for select to authenticated
  using (candidate_id = (select auth.uid()));

create policy "Employers can read identities they revealed"
  on public.revealed_submission_identities for select to authenticated
  using (revealed_by = (select auth.uid()));

create or replace function public.submit_challenge(
  p_job_id uuid,
  p_response_text text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_submission_id uuid;
  new_blind_code text;
begin
  if current_user_id is null then
    raise exception 'Sign in before submitting a challenge.';
  end if;

  if length(trim(coalesce(p_response_text, ''))) < 30 then
    raise exception 'Add a little more detail to your response before submitting.';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = current_user_id and p.role = 'candidate'
  ) then
    raise exception 'Only candidate accounts can submit a challenge.';
  end if;

  if not exists (
    select 1 from public.jobs j
    join public.organizations o on o.id = j.organization_id
    where j.id = p_job_id
      and j.status = 'published'
      and o.owner_id <> current_user_id
      and o.verified_at is not null
  ) then
    raise exception 'This job is no longer accepting submissions.';
  end if;

  if exists (
    select 1 from public.challenge_submissions s
    join public.submission_identities si on si.submission_id = s.id
    where s.job_id = p_job_id and si.candidate_id = current_user_id
  ) then
    raise exception 'You have already submitted work for this challenge.';
  end if;

  new_blind_code := 'K-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.challenge_submissions (job_id, blind_code, response_text)
  values (p_job_id, new_blind_code, trim(p_response_text))
  returning id into new_submission_id;

  begin
    insert into public.submission_identities (submission_id, candidate_id, job_id)
    values (new_submission_id, current_user_id, p_job_id);
  exception when unique_violation then
    raise exception 'You have already submitted work for this challenge.';
  end;

  return new_blind_code;
end;
$$;

create or replace function public.review_submission(
  p_submission_id uuid,
  p_score integer,
  p_rubric_scores jsonb,
  p_review_note text,
  p_shortlisted boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_job_id uuid;
  target_rubric jsonb;
  calculated_score integer;
begin
  if p_shortlisted is null then
    raise exception 'Choose whether to shortlist this candidate.';
  end if;

  if current_user_id is null then
    raise exception 'Sign in before reviewing submissions.';
  end if;

  if p_score is null or p_score not between 0 and 100 then
    raise exception 'Score must be between 0 and 100.';
  end if;

  select j.id, j.challenge_rubric
  into target_job_id, target_rubric
  from public.challenge_submissions s
  join public.jobs j on j.id = s.job_id
  join public.organizations o on o.id = j.organization_id
  where s.id = p_submission_id
    and o.owner_id = current_user_id
    and o.verified_at is not null;

  if target_job_id is null then
    raise exception 'Submission not found or you are not allowed to review it.';
  end if;

  if coalesce(jsonb_typeof(p_rubric_scores), 'null') <> 'object' then
    raise exception 'Provide a score for every rubric dimension.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(target_rubric) as dimensions(dimension)
    where not (p_rubric_scores ? (dimension ->> 'name'))
       or jsonb_typeof(p_rubric_scores -> (dimension ->> 'name')) <> 'number'
       or (p_rubric_scores ->> (dimension ->> 'name'))::numeric not between 0 and 100
  ) then
    raise exception 'Every rubric score must be between 0 and 100.';
  end if;

  select round(
    sum(
      (p_rubric_scores ->> (dimension ->> 'name'))::numeric
      * (dimension ->> 'weight')::numeric
    ) / sum((dimension ->> 'weight')::numeric)
  )::integer
  into calculated_score
  from jsonb_array_elements(target_rubric) as dimensions(dimension);

  if p_score <> calculated_score then
    raise exception 'Overall score must match the weighted rubric score.';
  end if;

  if length(trim(coalesce(p_review_note, ''))) < 10 then
    raise exception 'Add a clear reason for this review.';
  end if;

  update public.challenge_submissions s
  set score = p_score,
      rubric_scores = coalesce(p_rubric_scores, '{}'::jsonb),
      review_note = trim(p_review_note),
      shortlisted = p_shortlisted,
      reviewed_at = now()
  where s.id = p_submission_id
    and s.job_id = target_job_id;

  if not found then
    raise exception 'Submission not found or you are not allowed to review it.';
  end if;
end;
$$;

create or replace function public.reveal_submission_identity(p_submission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate_profile jsonb;
  candidate_profile_id uuid;
  portfolio jsonb;
begin
  select si.candidate_id
  into candidate_profile_id
  from public.challenge_submissions s
  join public.submission_identities si on si.submission_id = s.id
  where s.id = p_submission_id
    and s.score is not null
    and s.reviewed_at is not null
    and exists (
      select 1 from public.jobs j
      join public.organizations o on o.id = j.organization_id
      where j.id = s.job_id
        and o.owner_id = auth.uid()
        and o.verified_at is not null
    );

  if candidate_profile_id is null then
    raise exception 'Score this submission before revealing candidate identity.';
  end if;

  insert into public.revealed_submission_identities (submission_id, candidate_id, revealed_by)
  values (p_submission_id, candidate_profile_id, auth.uid())
  on conflict (submission_id) do update
    set revealed_by = excluded.revealed_by,
        revealed_at = now();

  select to_jsonb(p) - 'id' - 'role' - 'created_at' - 'updated_at'
  into candidate_profile
  from public.profiles p
  where p.id = candidate_profile_id;

  select coalesce(jsonb_agg(to_jsonb(pi) - 'profile_id'), '[]'::jsonb)
  into portfolio
  from public.portfolio_items pi
  where pi.profile_id = candidate_profile_id;

  return jsonb_build_object('profile', candidate_profile, 'portfolio', portfolio);
end;
$$;

revoke all on function public.submit_challenge(uuid, text) from public;
revoke all on function public.review_submission(uuid, integer, jsonb, text, boolean) from public;
revoke all on function public.reveal_submission_identity(uuid) from public;
grant execute on function public.submit_challenge(uuid, text) to authenticated;
grant execute on function public.review_submission(uuid, integer, jsonb, text, boolean) to authenticated;
grant execute on function public.reveal_submission_identity(uuid) to authenticated;
revoke all on function public.employer_can_discover_candidate(uuid) from public;
grant execute on function public.employer_can_discover_candidate(uuid) to authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.organizations to authenticated;
grant select, insert, update on public.jobs to authenticated;
grant select, insert, update, delete on public.portfolio_items to authenticated;
grant select on public.challenge_submissions to authenticated;
grant select on public.submission_identities to authenticated;
grant select on public.revealed_submission_identities to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf'];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-items',
  'portfolio-items',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'application/zip']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'application/zip'];

create policy "Candidates upload their own resume"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Candidates and revealed employers can read resumes"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resumes'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.revealed_submission_identities ri
        join public.jobs j on j.id = (
          select s.job_id from public.challenge_submissions s
          where s.id = ri.submission_id
        )
        join public.organizations o on o.id = j.organization_id
        where ri.candidate_id::text = (storage.foldername(name))[1]
          and ri.revealed_by = (select auth.uid())
          and o.owner_id = (select auth.uid())
          and o.verified_at is not null
      )
    )
  );

create policy "Candidates delete their own resume"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Candidates upload their own portfolio files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'portfolio-items'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Candidates and verified employers read public portfolio files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'portfolio-items'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.portfolio_items pi
        where pi.file_path = storage.objects.name
          and (
            (
              public.employer_can_discover_candidate(pi.profile_id)
            )
            or exists (
              select 1
              from public.revealed_submission_identities ri
              join public.challenge_submissions s on s.id = ri.submission_id
              join public.jobs j on j.id = s.job_id
              join public.organizations o on o.id = j.organization_id
              where ri.candidate_id = pi.profile_id
                and ri.revealed_by = (select auth.uid())
                and o.owner_id = (select auth.uid())
                and o.verified_at is not null
            )
          )
      )
    )
  );

create policy "Candidates delete their own portfolio files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'portfolio-items'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
