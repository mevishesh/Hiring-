alter table public.activity_posts
  add column media_path text,
  add column media_type text,
  add column media_name text,
  add constraint activity_posts_media_fields_check
    check (
      (
        media_path is null
        and media_type is null
        and media_name is null
      )
      or (
        media_path is not null
        and split_part(media_path, '/', 1) = author_id::text
        and media_type is not null
        and media_type in (
          'image/jpeg',
          'image/png',
          'image/webp',
          'video/mp4',
          'video/webm',
          'video/quicktime'
        )
        and media_name is not null
      )
    );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'activity-post-media',
  'activity-post-media',
  false,
  15728640,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 15728640,
    allowed_mime_types = array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'video/mp4',
      'video/webm',
      'video/quicktime'
    ];

create policy "Candidates upload their own activity post media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'activity-post-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'candidate'
    )
  );

create policy "Feed members read visible activity post media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'activity-post-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.activity_posts p
        where p.media_path = storage.objects.name
          and public.can_access_social_feed()
          and public.can_view_social_post_author(p.author_id)
      )
    )
  );

create policy "Candidates delete their own activity post media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'activity-post-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'candidate'
    )
  );

drop view public.social_feed;

create view public.social_feed
with (security_invoker = false, security_barrier = true)
as
select
  p.id,
  p.author_id,
  p.category,
  p.content,
  p.link,
  p.media_path,
  p.media_type,
  p.media_name,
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

grant select on public.social_feed to authenticated;
