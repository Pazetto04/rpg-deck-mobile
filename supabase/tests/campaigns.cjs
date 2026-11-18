const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require(path.resolve(__dirname,'../../.expo/campaign-tools/node_modules/@electric-sql/pglite'));
test('campaign SQL: membership limits, RLS, GM controls, storage and account cleanup',async t=>{
 const db=new PGlite();
 await db.exec(`
  create role anon;create role authenticated;
  create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
  create schema storage;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner_id text,metadata jsonb);
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant select,insert,delete on storage.objects to authenticated;
 `);
 await db.exec(fs.readFileSync(path.resolve(__dirname,'../migrations/20261116160937_campaigns.sql'),'utf8').replace(/^\uFEFF/,''));
 await db.exec(fs.readFileSync(path.resolve(__dirname,'../migrations/20261116170117_campaign_player_cards.sql'),'utf8').replace(/^\uFEFF/,''));
 const gm='11111111-1111-4111-8111-111111111111',player='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333';
 await db.query('insert into auth.users(id) values ($1),($2),($3)',[gm,player,outsider]);
 async function as(user){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user || '']);await db.exec('set role authenticated');}
 async function action(type,payload){return (await db.query('select public.campaign_action($1,$2::jsonb) result',[type,JSON.stringify(payload)])).rows[0].result;}
 let campaign,code,season,episode,doc;
 await t.test('creating/joining atomically establishes membership; invalid invites and anonymous users fail',async()=>{
  await as(gm);campaign=(await action('create',{name:'Test Campaign',display_name:'GM'})).id;
  code=(await action('invite',{campaign_id:campaign})).code;
  await as(player);await assert.rejects(action('join',{code:'wrong',display_name:'Player'}),/inválido/);
  await action('join',{code,display_name:'Player'});
  await as(null);await assert.rejects(action('join',{code,display_name:'No user'}),/Entre novamente/);
 });
 await t.test('outsiders cannot read party data or mutate content, and direct table writes are forbidden',async()=>{
  await as(outsider);
  for(const table of ['campaigns','campaign_members','campaign_seasons','campaign_documents','campaign_announcements'])assert.equal((await db.query('select * from public.'+table)).rows.length,0);
  await assert.rejects(action('rename',{campaign_id:campaign,name:'Intruder'}),/acesso removido/);
  await as(player);
  await assert.rejects(db.query("update public.campaigns set owner_id=$1 where id=$2",[player,campaign]),/permission denied/);
  await assert.rejects(db.query("insert into public.campaign_members(campaign_id,user_id,display_name) values($1,$2,'Forgery')",[campaign,outsider]),/permission denied/);
  for(const type of ['invite','rename','season_save','episode_save','document_create','announce','kick','delete'])
   await assert.rejects(action(type,{campaign_id:campaign,title:'Not allowed',name:'Forged',user_id:gm}),/Somente o mestre/);
 });
 await t.test('only the GM builds seasons and episodes; cross-campaign relationships are rejected',async()=>{
  await as(gm);
  season=(await action('season_save',{campaign_id:campaign,title:'Season 1'})).id;
  episode=(await action('episode_save',{campaign_id:campaign,season_id:season,title:'Episode 1'})).id;
  const other=(await action('create',{name:'Other',display_name:'GM'})).id;
  await assert.rejects(action('episode_save',{campaign_id:other,season_id:season,title:'Wrong'}),/foreign key/);
  await assert.rejects(action('season_delete',{campaign_id:campaign,id:season}),/episódios/);
 });
 await t.test('private file uploads, publish, assignment and reader permissions',async()=>{
  await as(gm);
  doc=await action('document_create',{campaign_id:campaign,episode_id:episode,title:'Clue',filename:'clue.pdf',mime_type:'application/pdf',byte_size:100,assignee_id:player});
  await assert.rejects(action('document_ready',{campaign_id:campaign,id:doc.id}),/Envie o arquivo/);
  await as(player);
  assert.equal((await db.query('select * from public.campaign_documents')).rows.length,0);
  await assert.rejects(db.query("insert into storage.objects(bucket_id,name) values('campaign-documents',$1)",[doc.storage_path]),/row-level security/);
  await as(gm);
  await db.query("insert into storage.objects(bucket_id,name,owner_id) values('campaign-documents',$1,$2)",[doc.storage_path,gm]);
  await action('document_ready',{campaign_id:campaign,id:doc.id});
  await assert.rejects(action('document_delete',{campaign_id:campaign,id:doc.id}),/Remova o arquivo/);
  await as(player);
  assert.equal((await db.query('select * from public.campaign_documents')).rows.length,1);
  assert.equal((await db.query('select * from storage.objects')).rows.length,1);
  assert.equal((await db.query('delete from storage.objects returning *')).rows.length,0);
  await as(outsider);
  assert.equal((await db.query('select * from storage.objects')).rows.length,0);
 });
 await t.test('announcements are member-readable and read state is scoped to current user',async()=>{
  await as(gm);await action('announce',{campaign_id:campaign,title:'Next session',body:'Bring dice',session_at:'2026-12-01T21:00:00Z'});
  await as(player);assert.equal((await db.query('select * from public.campaign_announcements')).rows.length,1);
  await action('read',{campaign_id:campaign,user_id:gm});
  const rows=(await db.query('select user_id,last_read_at::text from public.campaign_members where campaign_id=$1',[campaign])).rows;
  assert.equal(rows.find(m=>m.user_id===gm).last_read_at,'-infinity');
  assert.notEqual(rows.find(m=>m.user_id===player).last_read_at,'-infinity');
 });
 await t.test('roster shares current names and thumbnails only within a campaign',async()=>{
  await db.exec('reset role');
  await db.query("update auth.users set raw_user_meta_data=$1::jsonb where id=$2",[JSON.stringify({display_name:'Current GM',rpg_deck_avatar:{token:'profile-token-123'}}),gm]);
  const thumbnail=gm+'/profile/profile-token-123/thumbnail.jpg';
  const source=gm+'/profile/profile-token-123/source.jpg';
  const old=gm+'/profile/old-token-123/thumbnail.jpg';
  for(const name of [thumbnail,source,old])await db.query("insert into storage.objects(bucket_id,name) values('character-portraits',$1)",[name]);
  await as(player);
  const roster=(await db.query('select * from public.campaign_roster()')).rows;
  assert.equal(roster.find(m=>m.user_id===gm).display_name,'Current GM');
  assert.equal(roster.find(m=>m.user_id===gm).avatar_path,thumbnail);
  assert.equal('raw_user_meta_data' in roster[0],false);
  const visible=(await db.query("select name from storage.objects where bucket_id='character-portraits'")).rows.map(r=>r.name);
  assert.deepEqual(visible,[thumbnail]);
  await as(outsider);
  assert.equal((await db.query('select * from public.campaign_roster()')).rows.length,0);
  assert.equal((await db.query("select * from storage.objects where bucket_id='character-portraits'")).rows.length,0);
  await db.exec('reset role');
  await db.query("update auth.users set raw_user_meta_data=$1::jsonb where id=$2",[JSON.stringify({display_name:'Renamed GM',rpg_deck_avatar:{token:'../../forged'}}),gm]);
  await as(player);
  const updated=(await db.query('select * from public.campaign_roster()')).rows.find(m=>m.user_id===gm);
  assert.equal(updated.display_name,'Renamed GM');assert.equal(updated.avatar_path,null);
  assert.equal((await db.query("select * from storage.objects where bucket_id='character-portraits'")).rows.length,0);
 });
 await t.test('kick clears in-game owner and revokes file access; rotated invite invalidates old code',async()=>{
  await as(gm);
  await action('kick',{campaign_id:campaign,user_id:player});
  assert.equal((await db.query('select assignee_id from public.campaign_documents where id=$1',[doc.id])).rows[0].assignee_id,null);
  await assert.rejects(action('kick',{campaign_id:campaign,user_id:gm}),/mestre/);
  await action('invite',{campaign_id:campaign,rotate:true});
  await as(player);assert.equal((await db.query('select * from storage.objects')).rows.length,0);
  await assert.rejects(action('join',{code,display_name:'Player'}),/inválido/);
 });
 await t.test('the sixth membership fails on both create and join, while joining the same campaign is idempotent',async()=>{
  await as(player);
  for(let i=0;i<5;i++)await action('create',{name:'My '+i,display_name:'Player'});
  await assert.rejects(action('create',{name:'Sixth',display_name:'Player'}),/5 campanhas/);
  await as(gm);code=(await action('invite',{campaign_id:campaign})).code;
  await as(player);await assert.rejects(action('join',{code,display_name:'Player'}),/5 campanhas/);
  await as(gm);assert.equal((await action('join',{code,display_name:'GM'})).id,campaign);
 });
 await t.test('deleting episodes/campaigns requires removing files; auth deletion cascades hierarchy after Edge cleanup',async()=>{
  await as(gm);
  await assert.rejects(action('episode_delete',{campaign_id:campaign,id:episode}),/documentos/);
  await assert.rejects(action('delete',{campaign_id:campaign}),/documentos/);
  await db.query('delete from storage.objects where name=$1',[doc.storage_path]);
  await action('document_delete',{campaign_id:campaign,id:doc.id});
  await action('episode_delete',{campaign_id:campaign,id:episode});
  await action('season_delete',{campaign_id:campaign,id:season});
  await action('delete',{campaign_id:campaign});
  await db.exec('reset role');
  await db.query('delete from auth.users where id=$1',[gm]);
  assert.equal((await db.query('select * from public.campaigns where owner_id=$1',[gm])).rows.length,0);
  // A populated cascade must also work (account deletion does not use campaign_action).
  await as(player);
  const c=(await db.query('select id from public.campaigns limit 1')).rows[0].id;
  const s=(await action('season_save',{campaign_id:c,title:'Populated'})).id;
  const e=(await action('episode_save',{campaign_id:c,season_id:s,title:'Populated'})).id;
  await action('document_create',{campaign_id:c,episode_id:e,title:'Pending',filename:'x.pdf',mime_type:'application/pdf',byte_size:1});
  await db.exec('reset role');await db.query('delete from auth.users where id=$1',[player]);
  assert.equal((await db.query('select * from public.campaign_documents')).rows.length,0);
 });
 await db.close();
});

