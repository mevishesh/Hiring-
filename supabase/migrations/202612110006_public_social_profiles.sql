create or replace function public.employer_can_discover_candidate(p_candidate_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_candidate_id
      and p.role = 'candidate'
      and p.is_public = true
  )
  and exists (
    select 1
    from public.organizations o
    where o.owner_id = auth.uid()
      and o.verified_at is not null
  );
$$;

create or replace function public.can_view_social_post_author(p_author_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles author
    where author.id = p_author_id
      and author.role = 'candidate'
      and (
        author.is_public = true
        or exists (
          select 1
          from public.profiles viewer
          where viewer.id = auth.uid()
            and viewer.role = 'candidate'
        )
      )
  )
  and (
    exists (
      select 1
      from public.profiles viewer
      where viewer.id = auth.uid()
        and viewer.role = 'candidate'
    )
    or exists (
      select 1
      from public.organizations employer
      where employer.owner_id = auth.uid()
        and employer.verified_at is not null
    )
  );
$$;

create or replace view public.candidate_directory
with (security_invoker = false, security_barrier = true)
as
select
  p.id,
  'K-' || upper(substr(replace(p.id::text, '-', ''), 1, 8)) as blind_code,
  p.city,
  p.headline,
  p.bio,
  p.skills,
  p.full_name,
  p.education,
  p.resume_path,
  p.resume_filename
from public.profiles p
where p.role = 'candidate'
  and p.is_public = true
  and public.employer_can_discover_candidate(p.id);

create or replace view public.public_candidate_directory
with (security_invoker = false, security_barrier = true)
as
select
  candidate.id,
  candidate.full_name,
  candidate.city,
  candidate.headline,
  candidate.bio,
  candidate.skills,
  candidate.education
from public.profiles candidate
where candidate.role = 'candidate'
  and candidate.is_public = true
  and exists (
    select 1
    from public.profiles viewer
    where viewer.id = auth.uid()
      and viewer.role = 'candidate'
  );

create policy "Candidates can read public candidate portfolios"
  on public.portfolio_items for select to authenticated
  using (
    exists (
      select 1
      from public.profiles viewer
      where viewer.id = (select auth.uid())
        and viewer.role = 'candidate'
    )
    and exists (
      select 1
      from public.profiles candidate
      where candidate.id = portfolio_items.profile_id
        and candidate.role = 'candidate'
        and candidate.is_public = true
    )
  );

create policy "Candidates can read public candidate portfolio files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'portfolio-items'
    and exists (
      select 1
      from public.portfolio_items item
      join public.profiles candidate on candidate.id = item.profile_id
      join public.profiles viewer on viewer.id = (select auth.uid())
      where item.file_path = storage.objects.name
        and candidate.role = 'candidate'
        and candidate.is_public = true
        and viewer.role = 'candidate'
    )
  );

create policy "Verified employers can read public candidate resumes"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resumes'
    and exists (
      select 1
      from public.profiles candidate
      join public.organizations employer on employer.owner_id = (select auth.uid())
      where candidate.resume_path = storage.objects.name
        and candidate.role = 'candidate'
        and candidate.is_public = true
        and employer.verified_at is not null
    )
  );
