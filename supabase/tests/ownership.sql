-- Optional ownership/revision smoke test, run AFTER the migration.
-- Create two disposable test accounts in Supabase Auth first, then replace BOTH UUIDs below.
-- Runs as authenticated/anon roles, not the SQL Editor's usual privileged role.
-- All test rows are rolled back. If execution stops early, run ROLLBACK manually.
begin;
select set_config('rpgdeck.test_user_a', 'REPLACE_WITH_FIRST_TEST_USER_UUID', true);
select set_config('rpgdeck.test_user_b', 'REPLACE_WITH_SECOND_TEST_USER_UUID', true);
select set_config('rpgdeck.test_id', 'policy-test-' || gen_random_uuid()::text, true);

do $$
begin
  if current_setting('rpgdeck.test_user_a')::uuid = current_setting('rpgdeck.test_user_b')::uuid then
    raise exception 'Use two different test accounts';
  end if;
  if (select count(*) from auth.users where id in (current_setting('rpgdeck.test_user_a')::uuid, current_setting('rpgdeck.test_user_b')::uuid)) <> 2 then
    raise exception 'Create both test accounts in Supabase Auth first';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('rpgdeck.test_user_a'), true);
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('rpgdeck.test_user_a'), 'role', 'authenticated')::text, true);

insert into public.characters (id, data)
values (current_setting('rpgdeck.test_id'), jsonb_build_object(
  'id', current_setting('rpgdeck.test_id'),
  'character', jsonb_build_object('name', 'Policy test', 'playerName', '', 'subtitle', '', 'system', 'Test', 'photoKey', null),
  'presetId', 'free', 'attributes', '[]'::jsonb, 'resources', '[]'::jsonb,
  'notebooks', '[]'::jsonb, 'notes', '[]'::jsonb, 'history', '[]'::jsonb,
  'recipes', '[]'::jsonb, 'blocks', '[]'::jsonb
));
insert into public.system_presets (id, data)
values (current_setting('rpgdeck.test_id'), jsonb_build_object(
  'id', current_setting('rpgdeck.test_id'), 'name', 'Policy test', 'description', '',
  'builtin', false, 'attributes', '[]'::jsonb, 'resources', '[]'::jsonb
));

do $$
declare
  new_revision bigint;
  changed integer;
begin
  update public.characters set data = jsonb_set(data, '{character,name}', '"Revision test"'::jsonb)
    where id = current_setting('rpgdeck.test_id') and revision = 1 returning revision into new_revision;
  if new_revision is distinct from 2 then raise exception 'Revision did not increase'; end if;
  update public.characters set data = data where id = current_setting('rpgdeck.test_id') and revision = 1;
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'A stale revision overwrote a newer row'; end if;
  update public.system_presets set data = jsonb_set(data, '{description}', '"Updated"'::jsonb)
    where id = current_setting('rpgdeck.test_id') and revision = 1 returning revision into new_revision;
  if new_revision is distinct from 2 then raise exception 'Preset revision did not increase'; end if;
  begin
    update public.characters set user_id = current_setting('rpgdeck.test_user_b')::uuid where id = current_setting('rpgdeck.test_id');
    raise exception 'Ownership transfer unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- User B must not see or modify either of A's records.
select set_config('request.jwt.claim.sub', current_setting('rpgdeck.test_user_b'), true);
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('rpgdeck.test_user_b'), 'role', 'authenticated')::text, true);

do $$
declare changed integer;
begin
  if exists (select 1 from public.characters where id = current_setting('rpgdeck.test_id')) then raise exception 'Cross-account character read allowed'; end if;
  if exists (select 1 from public.system_presets where id = current_setting('rpgdeck.test_id')) then raise exception 'Cross-account preset read allowed'; end if;
  update public.characters set data = data where id = current_setting('rpgdeck.test_id');
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Cross-account character update allowed'; end if;
  update public.system_presets set data = data where id = current_setting('rpgdeck.test_id');
  get diagnostics changed = row_count;
  if changed <> 0 then raise exception 'Cross-account preset update allowed'; end if;
  begin
    insert into public.characters (user_id, id, data)
    values (current_setting('rpgdeck.test_user_a')::uuid, current_setting('rpgdeck.test_id') || '-forged', jsonb_build_object(
      'id', current_setting('rpgdeck.test_id') || '-forged',
      'character', jsonb_build_object('name', 'Forged', 'playerName', '', 'subtitle', '', 'system', 'Test', 'photoKey', null),
      'presetId', 'free', 'attributes', '[]'::jsonb, 'resources', '[]'::jsonb,
      'notebooks', '[]'::jsonb, 'notes', '[]'::jsonb, 'history', '[]'::jsonb
    ));
    raise exception 'Cross-account insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Back to A: deletion must remain readable and cannot be silently undone.
select set_config('request.jwt.claim.sub', current_setting('rpgdeck.test_user_a'), true);
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('rpgdeck.test_user_a'), 'role', 'authenticated')::text, true);
update public.characters set deleted_at = '2000-01-01'::timestamptz
where id = current_setting('rpgdeck.test_id') and revision = 2;

do $$
begin
  if not exists (select 1 from public.characters where id = current_setting('rpgdeck.test_id') and revision = 3 and deleted_at = updated_at) then
    raise exception 'Deletion tombstone or server timestamp missing';
  end if;
  begin
    update public.characters set deleted_at = null where id = current_setting('rpgdeck.test_id');
    raise exception 'Deleted record was resurrected';
  exception when check_violation then null;
  end;
  begin
    delete from public.characters where id = current_setting('rpgdeck.test_id');
    raise exception 'Physical DELETE unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform 1 from public.characters limit 1;
    raise exception 'Anonymous character read unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.system_presets limit 1;
    raise exception 'Anonymous preset read unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'character-portraits' and public = false and file_size_limit = 2097152 and allowed_mime_types = array['image/jpeg']) then
    raise exception 'Private portrait bucket configuration differs from the migration';
  end if;
end;
$$;
select 'Ownership, revision, tombstone and bucket configuration checks passed; test rows rolled back.' as result;
rollback;
