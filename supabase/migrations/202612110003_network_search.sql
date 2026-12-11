create view public.public_candidate_directory
with (security_invoker = false, security_barrier = true)
as
select
  candidate.id,
  candidate.full_name,
  candidate.city,
  candidate.headline,
  candidate.bio,
  candidate.skills
from public.profiles candidate
where candidate.role = 'candidate'
  and candidate.is_public = true
  and exists (
    select 1
    from public.profiles viewer
    where viewer.id = auth.uid()
      and viewer.role = 'candidate'
  );

grant select on public.public_candidate_directory to authenticated;
