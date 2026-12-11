create table public.activity_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('achievement', 'project', 'skill', 'update')),
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  link text not null default '',
  created_at timestamptz not null default now()
);

create table public.activity_post_likes (
  post_id uuid not null references public.activity_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.activity_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.activity_posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index activity_posts_created_at_idx on public.activity_posts (created_at desc);
create index activity_post_comments_post_id_idx on public.activity_post_comments (post_id, created_at);

alter table public.activity_posts enable row level security;
alter table public.activity_post_likes enable row level security;
alter table public.activity_post_comments enable row level security;

create or replace function public.can_access_social_feed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'candidate'
  )
  or exists (
    select 1
    from public.organizations o
    where o.owner_id = auth.uid()
      and o.verified_at is not null
  );
$$;

revoke all on function public.can_access_social_feed() from public;
grant execute on function public.can_access_social_feed() to authenticated;

create or replace function public.can_view_social_post_author(p_author_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles author
    where author.id = p_author_id
      and author.role = 'candidate'
  )
  and (
    exists (
      select 1 from public.profiles viewer
      where viewer.id = auth.uid()
        and viewer.role = 'candidate'
    )
    or (
      exists (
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
        where si.candidate_id = p_author_id
          and o.owner_id = auth.uid()
          and s.reviewed_at is null
      )
    )
  );
$$;

revoke all on function public.can_view_social_post_author(uuid) from public;
grant execute on function public.can_view_social_post_author(uuid) to authenticated;

create policy "Signed-in candidates and verified employers read activity posts"
  on public.activity_posts for select to authenticated
  using (
    public.can_access_social_feed()
    and public.can_view_social_post_author(author_id)
  );

create policy "Candidates create their own activity posts"
  on public.activity_posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'candidate'
    )
  );

create policy "Candidates delete their own activity posts"
  on public.activity_posts for delete to authenticated
  using (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'candidate'
    )
  );

create policy "Social feed members read post likes"
  on public.activity_post_likes for select to authenticated
  using (
    public.can_access_social_feed()
    and exists (
      select 1 from public.activity_posts posts
      where posts.id = activity_post_likes.post_id
    )
  );

create policy "Social feed members like posts as themselves"
  on public.activity_post_likes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.can_access_social_feed()
    and exists (
      select 1 from public.activity_posts posts
      where posts.id = activity_post_likes.post_id
    )
  );

create policy "Members remove their own post likes"
  on public.activity_post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Social feed members read comments"
  on public.activity_post_comments for select to authenticated
  using (
    public.can_access_social_feed()
    and exists (
      select 1 from public.activity_posts posts
      where posts.id = activity_post_comments.post_id
    )
  );

create policy "Social feed members comment as themselves"
  on public.activity_post_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and public.can_access_social_feed()
    and char_length(btrim(content)) between 1 and 1000
    and exists (
      select 1 from public.activity_posts posts
      where posts.id = activity_post_comments.post_id
    )
  );

create view public.social_feed
with (security_invoker = false, security_barrier = true)
as
select
  p.id,
  p.author_id,
  p.category,
  p.content,
  p.link,
  p.created_at,
  case when author.role = 'employer' then coalesce(org.name, author.full_name) else author.full_name end as author_name,
  author.headline as author_headline,
  author.role as author_role,
  (
    select count(*)::integer
    from public.activity_post_likes likes
    where likes.post_id = p.id
  ) as like_count,
  (
    select count(*)::integer
    from public.activity_post_comments comments
    where comments.post_id = p.id
  ) as comment_count,
  exists (
    select 1
    from public.activity_post_likes likes
    where likes.post_id = p.id
      and likes.user_id = auth.uid()
  ) as viewer_liked
from public.activity_posts p
join public.profiles author on author.id = p.author_id
left join public.organizations org on org.owner_id = author.id
where public.can_access_social_feed()
  and public.can_view_social_post_author(p.author_id);

create view public.social_post_comments
with (security_invoker = false, security_barrier = true)
as
select
  comments.id,
  comments.post_id,
  comments.author_id,
  comments.content,
  comments.created_at,
  case when author.role = 'employer' then coalesce(org.name, author.full_name) else author.full_name end as author_name,
  author.role as author_role
from public.activity_post_comments comments
join public.activity_posts post on post.id = comments.post_id
join public.profiles author on author.id = comments.author_id
left join public.organizations org on org.owner_id = author.id
where public.can_access_social_feed()
  and public.can_view_social_post_author(post.author_id);

grant select, insert, delete on public.activity_posts to authenticated;
grant select, insert, delete on public.activity_post_likes to authenticated;
grant select, insert on public.activity_post_comments to authenticated;
grant select on public.social_feed to authenticated;
grant select on public.social_post_comments to authenticated;
