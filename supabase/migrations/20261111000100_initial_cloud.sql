-- RPG Deck cloud foundation. Run once in a NEW Supabase project.
-- This migration does not connect the app or implement the offline sync queue.
-- Existing local IDs are intentionally text; auth user IDs remain UUIDs.
begin;

create schema if not exists rpg_deck_private;
revoke all on schema rpg_deck_private from public, anon, authenticated;

create function rpg_deck_private.stamp_record()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if TG_OP = 'INSERT' then
    new.created_at := pg_catalog.clock_timestamp();
    new.updated_at := new.created_at;
    new.revision := 1;
    new.deleted_at := null;
  else
    if new.id is distinct from old.id or new.user_id is distinct from old.user_id then
      raise exception 'Record identity and owner cannot be changed' using errcode = '23514';
    end if;
    if old.deleted_at is not null then
      raise exception 'Deleted records cannot be edited or restored; create a new ID' using errcode = '23514';
    end if;
    new.created_at := old.created_at;
    new.updated_at := pg_catalog.clock_timestamp();
    new.revision := old.revision + 1;
    if new.deleted_at is not null then
      new.deleted_at := new.updated_at;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function rpg_deck_private.stamp_record() from public, anon, authenticated;

create table public.characters (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  data jsonb not null,
  schema_version integer not null default 2 check (schema_version = 2),
  portrait_source_path text,
  portrait_thumbnail_path text,
  portrait_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(portrait_metadata) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  primary key (user_id, id),
  constraint character_data_shape check (coalesce(
    jsonb_typeof(data) = 'object'
    and data->>'id' = id
    and jsonb_typeof(data->'character') = 'object'
    and jsonb_typeof(data->'character'->'name') = 'string'
    and char_length(btrim(data->'character'->>'name')) between 1 and 60
    and jsonb_typeof(data->'character'->'playerName') = 'string'
    and jsonb_typeof(data->'character'->'subtitle') = 'string'
    and jsonb_typeof(data->'character'->'system') = 'string'
    and data->'character'->'photoKey' = 'null'::jsonb
    and jsonb_typeof(data->'presetId') = 'string'
    and jsonb_typeof(data->'attributes') = 'array'
    and jsonb_typeof(data->'resources') = 'array'
    and jsonb_typeof(data->'notebooks') = 'array'
    and jsonb_typeof(data->'notes') = 'array'
    and jsonb_typeof(data->'history') = 'array'
    and (not (data ? 'recipes') or jsonb_typeof(data->'recipes') = 'array')
    and (not (data ? 'blocks') or jsonb_typeof(data->'blocks') = 'array'), false)),
  constraint portrait_path_pair check ((portrait_source_path is null) = (portrait_thumbnail_path is null)),
  constraint portrait_owner_paths check (
    portrait_source_path is null or (
      left(portrait_source_path, char_length(user_id::text || '/' || id || '/')) = user_id::text || '/' || id || '/'
      and left(portrait_thumbnail_path, char_length(user_id::text || '/' || id || '/')) = user_id::text || '/' || id || '/'
    )
  )
);

create table public.system_presets (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  data jsonb not null,
  schema_version integer not null default 2 check (schema_version = 2),
  revision bigint not null default 1 check (revision > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  primary key (user_id, id),
  constraint preset_data_shape check (coalesce(
    jsonb_typeof(data) = 'object'
    and data->>'id' = id
    and jsonb_typeof(data->'name') = 'string'
    and char_length(btrim(data->>'name')) between 1 and 60
    and jsonb_typeof(data->'description') = 'string'
    and data->'builtin' = 'false'::jsonb
    and jsonb_typeof(data->'attributes') = 'array'
    and jsonb_typeof(data->'resources') = 'array'
    and (not (data ? 'recipes') or jsonb_typeof(data->'recipes') = 'array')
    and (not (data ? 'blocks') or jsonb_typeof(data->'blocks') = 'array'), false))
);

create trigger characters_stamp before insert or update on public.characters
for each row execute function rpg_deck_private.stamp_record();
create trigger system_presets_stamp before insert or update on public.system_presets
for each row execute function rpg_deck_private.stamp_record();

create index characters_owner_updated on public.characters (user_id, updated_at, id);
create index system_presets_owner_updated on public.system_presets (user_id, updated_at, id);

alter table public.characters enable row level security;
alter table public.system_presets enable row level security;

revoke all on table public.characters, public.system_presets from public, anon, authenticated;
grant select on public.characters, public.system_presets to authenticated;
grant insert (user_id, id, data, portrait_source_path, portrait_thumbnail_path, portrait_metadata)
  on public.characters to authenticated;
grant update (data, portrait_source_path, portrait_thumbnail_path, portrait_metadata, deleted_at)
  on public.characters to authenticated;
grant insert (user_id, id, data) on public.system_presets to authenticated;
grant update (data, deleted_at) on public.system_presets to authenticated;
grant all on public.characters, public.system_presets to service_role;

-- Owners can read tombstones too, so offline devices learn about deletions.
create policy characters_select_own on public.characters for select to authenticated
using ((select auth.uid()) = user_id);
create policy characters_insert_own on public.characters for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy characters_update_own on public.characters for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy system_presets_select_own on public.system_presets for select to authenticated
using ((select auth.uid()) = user_id);
create policy system_presets_insert_own on public.system_presets for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy system_presets_update_own on public.system_presets for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Physical DELETE is intentionally unavailable to mobile clients. Use deleted_at.
-- Source + thumbnail preserve cross-device re-cropping. JPEG matches the app output.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('character-portraits', 'character-portraits', false, 2097152, array['image/jpeg']);

create policy rpg_portraits_select_own on storage.objects for select to authenticated
using (bucket_id = 'character-portraits' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rpg_portraits_insert_own on storage.objects for insert to authenticated
with check (bucket_id = 'character-portraits' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rpg_portraits_update_own on storage.objects for update to authenticated
using (bucket_id = 'character-portraits' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'character-portraits' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy rpg_portraits_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'character-portraits' and (storage.foldername(name))[1] = (select auth.uid())::text);

comment on table public.characters is 'Private per-character snapshots. Sync with revision comparisons and retained deleted_at tombstones.';
comment on table public.system_presets is 'Private custom presets only. Bundled free/D&D presets stay in the app.';
comment on column public.characters.data is 'Character sheet, not the whole deck. Keep nested IDs; set character.photoKey to JSON null. No image base64.';
comment on column public.characters.portrait_metadata is 'Source width/height and crop {zoom,x,y}; store Storage object paths separately, never expiring signed URLs.';

commit;
