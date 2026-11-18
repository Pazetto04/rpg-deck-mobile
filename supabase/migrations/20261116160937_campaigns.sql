-- Shared campaigns: all writes are validated by one authenticated RPC.
begin;
create schema if not exists rpg_deck_private;
revoke all on schema rpg_deck_private from public, anon;
grant usage on schema rpg_deck_private to authenticated;

create table public.campaigns (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 80),
 description text not null default '' check (char_length(description) <= 2000),
 created_at timestamptz not null default now()
);
create index campaigns_owner on public.campaigns(owner_id);
create table public.campaign_members (
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
 joined_at timestamptz not null default now(),
 last_read_at timestamptz not null default '-infinity',
 primary key(campaign_id,user_id)
);
create index campaign_members_user on public.campaign_members(user_id);
create table rpg_deck_private.campaign_invites (
 campaign_id uuid primary key references public.campaigns(id) on delete cascade,
 code text not null unique default replace(gen_random_uuid()::text,'-','')
);
create table public.campaign_seasons (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 100),
 created_at timestamptz not null default now(),
 unique(campaign_id,id)
);
create table public.campaign_episodes (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null,
 season_id uuid not null,
 title text not null check (char_length(btrim(title)) between 1 and 100),
 created_at timestamptz not null default now(),
 foreign key(campaign_id,season_id) references public.campaign_seasons(campaign_id,id) on delete cascade,
 unique(campaign_id,id)
);
create index campaign_episodes_season on public.campaign_episodes(campaign_id,season_id);
create table public.campaign_documents (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null,
 episode_id uuid not null,
 title text not null check (char_length(btrim(title)) between 1 and 120),
 filename text not null check (char_length(filename) between 1 and 255),
 mime_type text not null check (mime_type in ('audio/mpeg','image/png','application/pdf')),
 byte_size integer not null check (byte_size between 1 and 26214400),
 storage_path text not null unique,
 assignee_id uuid,
 ready boolean not null default false,
 created_at timestamptz not null default now(),
 foreign key(campaign_id,episode_id) references public.campaign_episodes(campaign_id,id) on delete cascade,
 foreign key(campaign_id,assignee_id) references public.campaign_members(campaign_id,user_id) on delete set null (assignee_id)
);
create index campaign_documents_episode on public.campaign_documents(campaign_id,episode_id);
create index campaign_documents_assignee on public.campaign_documents(campaign_id,assignee_id);
create table public.campaign_announcements (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 120),
 body text not null default '' check (char_length(body) <= 4000),
 session_at timestamptz,
 created_at timestamptz not null default clock_timestamp()
);
create index campaign_announcements_campaign on public.campaign_announcements(campaign_id,created_at desc);

create function rpg_deck_private.campaign_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.campaign_members where campaign_id=cid and user_id=auth.uid());
$$;
create function rpg_deck_private.campaign_gm(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.campaigns where id=cid and owner_id=auth.uid());
$$;
revoke all on function rpg_deck_private.campaign_member(uuid), rpg_deck_private.campaign_gm(uuid) from public,anon;
grant execute on function rpg_deck_private.campaign_member(uuid), rpg_deck_private.campaign_gm(uuid) to authenticated;

alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.campaign_seasons enable row level security;
alter table public.campaign_episodes enable row level security;
alter table public.campaign_documents enable row level security;
alter table public.campaign_announcements enable row level security;
alter table rpg_deck_private.campaign_invites enable row level security;
create policy campaigns_read on public.campaigns for select to authenticated using (rpg_deck_private.campaign_member(id));
create policy campaign_members_read on public.campaign_members for select to authenticated using (rpg_deck_private.campaign_member(campaign_id));
create policy campaign_seasons_read on public.campaign_seasons for select to authenticated using (rpg_deck_private.campaign_member(campaign_id));
create policy campaign_episodes_read on public.campaign_episodes for select to authenticated using (rpg_deck_private.campaign_member(campaign_id));
create policy campaign_documents_read on public.campaign_documents for select to authenticated using (rpg_deck_private.campaign_member(campaign_id) and (ready or rpg_deck_private.campaign_gm(campaign_id)));
create policy campaign_announcements_read on public.campaign_announcements for select to authenticated using (rpg_deck_private.campaign_member(campaign_id));
revoke all on public.campaigns,public.campaign_members,public.campaign_seasons,public.campaign_episodes,public.campaign_documents,public.campaign_announcements from anon,authenticated;
grant select on public.campaigns,public.campaign_members,public.campaign_seasons,public.campaign_episodes,public.campaign_documents,public.campaign_announcements to authenticated;

-- This non-exposed definer is necessary for atomic membership caps and invite lookup.
-- It never accepts an actor/role from the client; all GM checks use the stored owner.
create function rpg_deck_private.campaign_action(action text, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); cid uuid; rid uuid; target uuid; code_value text; extension text; path_value text; gm uuid;
begin
 if actor is null or not exists(select 1 from auth.users where id=actor) then raise exception 'Entre novamente na sua conta.'; end if;
 if payload is null or jsonb_typeof(payload) <> 'object' or octet_length(payload::text)>20000 then raise exception 'Dados inválidos.'; end if;
 if action in ('create','join') then
  -- Same account cannot race two joins/creates past the five-campaign limit.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,0));
  if action='join' then
   select campaign_id into cid from rpg_deck_private.campaign_invites where code=lower(btrim(payload->>'code'));
   if cid is null then raise exception 'Código de convite inválido.'; end if;
   perform 1 from public.campaigns where id=cid for update;
   if exists(select 1 from public.campaign_members where campaign_id=cid and user_id=actor) then return jsonb_build_object('id',cid); end if;
  end if;
  if (select count(*) from public.campaign_members where user_id=actor)>=5 then raise exception 'Você já participa de 5 campanhas. Saia de uma antes de entrar em outra.'; end if;
  if action='create' then
   insert into public.campaigns(owner_id,name,description) values(actor,btrim(payload->>'name'),coalesce(payload->>'description','')) returning id into cid;
   insert into rpg_deck_private.campaign_invites(campaign_id) values(cid);
  end if;
  insert into public.campaign_members(campaign_id,user_id,display_name) values(cid,actor,btrim(payload->>'display_name'));
  return jsonb_build_object('id',cid);
 end if;
 cid := (payload->>'campaign_id')::uuid;
 -- Serialize campaign mutations with joining, kicking and removal.
 select owner_id into gm from public.campaigns where id=cid for update;
 if gm is null or not rpg_deck_private.campaign_member(cid) then raise exception 'Campanha indisponível ou acesso removido.'; end if;
 if action='read' then
  update public.campaign_members set last_read_at=clock_timestamp() where campaign_id=cid and user_id=actor;
  return '{}'::jsonb;
 end if;
 if action='leave' then
  if gm=actor then raise exception 'O mestre deve excluir a campanha para sair.'; end if;
  delete from public.campaign_members where campaign_id=cid and user_id=actor;
  return '{}'::jsonb;
 end if;
 if gm<>actor then raise exception 'Somente o mestre pode alterar esta campanha.'; end if;
 rid := nullif(payload->>'id','')::uuid;
 case action
 when 'rename' then update public.campaigns set name=btrim(payload->>'name'),description=coalesce(payload->>'description','') where id=cid;
 when 'invite' then
  if coalesce((payload->>'rotate')::boolean,false) then update rpg_deck_private.campaign_invites set code=replace(gen_random_uuid()::text,'-','') where campaign_id=cid; end if;
  select code into code_value from rpg_deck_private.campaign_invites where campaign_id=cid;
  return jsonb_build_object('code',code_value);
 when 'kick' then
  target := (payload->>'user_id')::uuid;
  if target=actor then raise exception 'Não é possível remover o mestre.'; end if;
  delete from public.campaign_members where campaign_id=cid and user_id=target;
 when 'season_save' then
  if rid is null then insert into public.campaign_seasons(campaign_id,title) values(cid,btrim(payload->>'title')) returning id into rid;
  else update public.campaign_seasons set title=btrim(payload->>'title') where campaign_id=cid and id=rid; end if;
 when 'season_delete' then
  if exists(select 1 from public.campaign_episodes where campaign_id=cid and season_id=rid) then raise exception 'Exclua os episódios desta temporada primeiro.'; end if;
  delete from public.campaign_seasons where campaign_id=cid and id=rid;
 when 'episode_save' then
  if rid is null then insert into public.campaign_episodes(campaign_id,season_id,title) values(cid,(payload->>'season_id')::uuid,btrim(payload->>'title')) returning id into rid;
  else update public.campaign_episodes set title=btrim(payload->>'title') where campaign_id=cid and id=rid; end if;
 when 'episode_delete' then
  if exists(select 1 from public.campaign_documents where campaign_id=cid and episode_id=rid) then raise exception 'Exclua os documentos deste episódio primeiro.'; end if;
  delete from public.campaign_episodes where campaign_id=cid and id=rid;
 when 'document_create' then
  rid := gen_random_uuid();
  extension := case payload->>'mime_type' when 'audio/mpeg' then 'mp3' when 'image/png' then 'png' when 'application/pdf' then 'pdf' else null end;
  if extension is null then raise exception 'Use arquivos MP3, PNG ou PDF.'; end if;
  path_value := actor::text||'/'||cid::text||'/'||rid::text||'.'||extension;
  insert into public.campaign_documents(id,campaign_id,episode_id,title,filename,mime_type,byte_size,storage_path,assignee_id)
  values(rid,cid,(payload->>'episode_id')::uuid,btrim(payload->>'title'),payload->>'filename',payload->>'mime_type',(payload->>'byte_size')::integer,path_value,nullif(payload->>'assignee_id','')::uuid);
  return jsonb_build_object('id',rid,'storage_path',path_value);
 when 'document_ready' then
  if not exists(select 1 from public.campaign_documents d join storage.objects o on o.bucket_id='campaign-documents' and o.name=d.storage_path where d.id=rid and d.campaign_id=cid) then raise exception 'Envie o arquivo antes de publicá-lo.'; end if;
  update public.campaign_documents set ready=true where campaign_id=cid and id=rid;
 when 'document_save' then
  update public.campaign_documents set title=btrim(payload->>'title'),assignee_id=nullif(payload->>'assignee_id','')::uuid where campaign_id=cid and id=rid;
 when 'document_delete' then
  if exists(select 1 from public.campaign_documents d join storage.objects o on o.bucket_id='campaign-documents' and o.name=d.storage_path where d.id=rid and d.campaign_id=cid) then raise exception 'Remova o arquivo antes de excluir o documento.'; end if;
  delete from public.campaign_documents where campaign_id=cid and id=rid;
 when 'announce' then
  insert into public.campaign_announcements(campaign_id,title,body,session_at) values(cid,btrim(payload->>'title'),coalesce(payload->>'body',''),nullif(payload->>'session_at','')::timestamptz) returning id into rid;
 when 'announcement_delete' then delete from public.campaign_announcements where campaign_id=cid and id=rid;
 when 'delete' then
  if exists(select 1 from public.campaign_documents where campaign_id=cid) then raise exception 'Exclua todos os documentos antes de encerrar a campanha.'; end if;
  delete from public.campaign_episodes where campaign_id=cid;
  delete from public.campaign_seasons where campaign_id=cid;
  delete from public.campaigns where id=cid;
 else raise exception 'Ação inválida.';
 end case;
 return jsonb_build_object('id',rid);
end;
$$;
revoke all on function rpg_deck_private.campaign_action(text,jsonb) from public,anon;
grant execute on function rpg_deck_private.campaign_action(text,jsonb) to authenticated;
create function public.campaign_action(action text,payload jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
 select rpg_deck_private.campaign_action(action,payload);
$$;
revoke all on function public.campaign_action(text,jsonb) from public,anon;
grant execute on function public.campaign_action(text,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('campaign-documents','campaign-documents',false,26214400,array['audio/mpeg','image/png','application/pdf']);
-- Match an existing manifest, never trust a caller-chosen path to grant access.
create policy campaign_files_read on storage.objects for select to authenticated using (
 bucket_id='campaign-documents' and exists(select 1 from public.campaign_documents d where d.storage_path=name and (d.ready or rpg_deck_private.campaign_gm(d.campaign_id)))
);
create policy campaign_files_insert on storage.objects for insert to authenticated with check (
 bucket_id='campaign-documents' and exists(select 1 from public.campaign_documents d where d.storage_path=name and not d.ready and rpg_deck_private.campaign_gm(d.campaign_id))
);
create policy campaign_files_delete on storage.objects for delete to authenticated using (
 bucket_id='campaign-documents' and exists(select 1 from public.campaign_documents d where d.storage_path=name and rpg_deck_private.campaign_gm(d.campaign_id))
);
commit;


