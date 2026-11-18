-- Share only current profile thumbnails and display names with fellow campaign members.
begin;
create function rpg_deck_private.campaign_roster()
returns table(campaign_id uuid,user_id uuid,display_name text,joined_at timestamptz,last_read_at timestamptz,avatar_path text)
language sql stable security definer set search_path = '' as $$
 select m.campaign_id,m.user_id,
  coalesce(nullif(left(btrim(u.raw_user_meta_data->>'display_name'),60),''),m.display_name),
  m.joined_at,m.last_read_at,
  case when u.raw_user_meta_data->'rpg_deck_avatar'->>'token' ~ '^[a-z0-9-]{8,80}$'
   then m.user_id::text||'/profile/'||(u.raw_user_meta_data->'rpg_deck_avatar'->>'token')||'/thumbnail.jpg'
   else null end
 from public.campaign_members m join auth.users u on u.id=m.user_id
 where auth.uid() is not null and exists(
  select 1 from public.campaign_members mine where mine.campaign_id=m.campaign_id and mine.user_id=auth.uid()
 )
 order by m.joined_at,m.user_id;
$$;
revoke all on function rpg_deck_private.campaign_roster() from public,anon;
grant execute on function rpg_deck_private.campaign_roster() to authenticated;
create function public.campaign_roster()
returns table(campaign_id uuid,user_id uuid,display_name text,joined_at timestamptz,last_read_at timestamptz,avatar_path text)
language sql stable security invoker set search_path = '' as $$
 select * from rpg_deck_private.campaign_roster();
$$;
revoke all on function public.campaign_roster() from public,anon;
grant execute on function public.campaign_roster() to authenticated;

create function rpg_deck_private.campaign_thumbnail_allowed(object_path text)
returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(
  select 1 from public.campaign_members mine
  join public.campaign_members peer on peer.campaign_id=mine.campaign_id
  join auth.users u on u.id=peer.user_id
  where mine.user_id=auth.uid()
   and u.raw_user_meta_data->'rpg_deck_avatar'->>'token' ~ '^[a-z0-9-]{8,80}$'
   and object_path = peer.user_id::text||'/profile/'||(u.raw_user_meta_data->'rpg_deck_avatar'->>'token')||'/thumbnail.jpg'
 );
$$;
revoke all on function rpg_deck_private.campaign_thumbnail_allowed(text) from public,anon;
grant execute on function rpg_deck_private.campaign_thumbnail_allowed(text) to authenticated;
create policy campaign_profile_thumbnail_read on storage.objects for select to authenticated
 using(bucket_id='character-portraits' and rpg_deck_private.campaign_thumbnail_allowed(name));
commit;

