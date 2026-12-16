-- Audited administrator controls for suspending and reactivating verified developer accounts.
-- This migration is applied to the hosted NexaStore project.

create or replace function private.set_developer_account_status(
  p_subject_type text,
  p_subject_id uuid,
  p_status text,
  p_reason text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_previous_status text;
begin
  if not (select private.is_platform_admin()) then
    raise exception 'Platform administrator permission required' using errcode='42501';
  end if;
  if p_subject_type not in ('individual','organization') then
    raise exception 'Unsupported account type' using errcode='22023';
  end if;
  if p_status not in ('active','suspended') then
    raise exception 'Account status must be active or suspended' using errcode='22023';
  end if;
  if nullif(btrim(coalesce(p_reason,'')),'') is null then
    raise exception 'A reason is required for account status changes' using errcode='22023';
  end if;

  if p_subject_type='individual' then
    select account_status into v_previous_status
    from public.developer_profiles
    where user_id=p_subject_id
    for update;
    if not found then raise exception 'Developer account not found' using errcode='P0002'; end if;
    if p_status='active' and not exists (
      select 1 from public.developer_verifications
      where developer_user_id=p_subject_id and subject_type='individual'
        and verification_status='verified'
    ) then
      raise exception 'An individual account must have an approved verification before reactivation' using errcode='42501';
    end if;
    update public.developer_profiles
      set account_status=p_status,updated_at=now()
      where user_id=p_subject_id;
  else
    select account_status into v_previous_status
    from public.developer_organizations
    where id=p_subject_id
    for update;
    if not found then raise exception 'Organisation account not found' using errcode='P0002'; end if;
    if p_status='active' and not exists (
      select 1 from public.developer_verifications
      where organization_id=p_subject_id and subject_type='organization'
        and verification_status='verified'
    ) then
      raise exception 'An organisation must have an approved verification before reactivation' using errcode='42501';
    end if;
    update public.developer_organizations
      set account_status=p_status,updated_at=now()
      where id=p_subject_id;
  end if;

  insert into public.developer_audit_logs(actor_id,event_type,subject_type,subject_id,metadata)
  values(
    (select auth.uid()),
    'developer_account.status_changed',
    p_subject_type,
    p_subject_id::text,
    jsonb_build_object(
      'previous_status',v_previous_status,
      'new_status',p_status,
      'reason',left(btrim(p_reason),1000)
    )
  );
  return true;
end;
$function$;

create or replace function public.set_developer_account_status(
  p_subject_type text,
  p_subject_id uuid,
  p_status text,
  p_reason text
) returns boolean
language sql
set search_path = ''
as $function$
  select private.set_developer_account_status(p_subject_type,p_subject_id,p_status,p_reason);
$function$;

revoke all on function private.set_developer_account_status(text,uuid,text,text) from public,anon;
grant execute on function private.set_developer_account_status(text,uuid,text,text) to authenticated;
revoke all on function public.set_developer_account_status(text,uuid,text,text) from public,anon;
grant execute on function public.set_developer_account_status(text,uuid,text,text) to authenticated;
