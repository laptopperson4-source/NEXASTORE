-- NexaStore developer identity, invitations and verification foundation.
-- This migration records the schema applied to the hosted Supabase project.
-- It is idempotent for the already-provisioned project.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists private.platform_admins (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role text not null default 'super_admin' check (role='super_admin'),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
alter table private.platform_admins enable row level security;
revoke all on private.platform_admins from public,anon,authenticated;
insert into private.platform_admins(user_id,role)
select id,'super_admin' from auth.users where lower(email)=lower('blacknick517@gmail.com')
on conflict(user_id) do nothing;

create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from private.platform_admins pa
   where pa.user_id=(select auth.uid()) and pa.role='super_admin');
$$;

create table if not exists public.developer_profiles (
 user_id uuid primary key references auth.users(id) on delete restrict,
 display_name text not null, website_url text, country_code text, biography text,
 account_status text not null default 'pending'
   check(account_status in ('pending','active','suspended','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 legal_full_name text, phone_number text
);
create table if not exists public.developer_organizations (
 id uuid primary key default gen_random_uuid(), display_name text not null, legal_name text not null,
 website_url text, country_code text,
 account_status text not null default 'pending'
   check(account_status in ('pending','active','suspended','closed')),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 registration_status text not null default 'unregistered'
   check(registration_status in ('registered','unregistered')),
 registration_number text, registered_address text,
 constraint developer_organizations_registration_details_check check(
   registration_status<>'registered' or
   (nullif(btrim(registration_number),'') is not null and nullif(btrim(registered_address),'') is not null)
 )
);
create table if not exists public.organization_members (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.developer_organizations(id) on delete restrict,
 user_id uuid not null references auth.users(id) on delete restrict,
 membership_role text not null check(membership_role in ('owner','manager','member')),
 membership_status text not null default 'active' check(membership_status in ('active','suspended','removed')),
 invited_by uuid references auth.users(id) on delete set null,
 joined_at timestamptz not null default now(), unique(organization_id,user_id)
);
create table if not exists public.developer_verifications (
 id uuid primary key default gen_random_uuid(),
 subject_type text not null check(subject_type in ('individual','organization')),
 developer_user_id uuid references public.developer_profiles(user_id) on delete restrict,
 organization_id uuid references public.developer_organizations(id) on delete restrict,
 verification_status text not null default 'pending'
   check(verification_status in ('pending','in_review','needs_more_info','verified','rejected','expired')),
 evidence_manifest jsonb not null default '[]'::jsonb check(jsonb_typeof(evidence_manifest)='array'),
 submitted_at timestamptz not null default now(),
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz, reviewer_notes text, created_at timestamptz not null default now(),
 representative_full_name text, representative_title text,
 constraint developer_verification_subject_check check(
  (subject_type='individual' and developer_user_id is not null and organization_id is null)
  or (subject_type='organization' and organization_id is not null and developer_user_id is null)
 )
);
create table if not exists public.developer_invitations (
 id uuid primary key default gen_random_uuid(),
 invitation_type text not null check(invitation_type in ('individual','organization_member')),
 invitee_email text not null check(length(trim(invitee_email)) between 5 and 254 and position('@' in invitee_email)>1),
 organization_id uuid references public.developer_organizations(id) on delete restrict,
 organization_role text check(organization_role in ('owner','manager','member')),
 token_hash bytea not null unique,
 invited_by uuid not null references auth.users(id) on delete restrict,
 expires_at timestamptz not null, accepted_at timestamptz,
 accepted_by uuid references auth.users(id) on delete set null, revoked_at timestamptz,
 created_at timestamptz not null default now(),
 constraint developer_invitation_expiry_check check(expires_at>created_at),
 constraint developer_invitation_target_check check(
  (invitation_type='individual' and organization_id is null and organization_role is null)
  or (invitation_type='organization_member' and organization_id is not null and organization_role is not null)
 )
);
create table if not exists public.developer_audit_logs (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 event_type text not null, subject_type text, subject_id text,
 metadata jsonb not null default '{}'::jsonb, occurred_at timestamptz not null default now()
);
create table if not exists public.developer_verification_evidence (
 id uuid primary key default gen_random_uuid(),
 verification_id uuid not null references public.developer_verifications(id) on delete restrict,
 uploaded_by uuid not null references auth.users(id) on delete restrict,
 evidence_type text not null check(evidence_type in
  ('individual_identity','organisation_registration','representative_identity','authority_proof','address_proof','other')),
 object_path text not null unique,
 original_filename text not null check(char_length(original_filename) between 1 and 255),
 content_type text not null check(content_type in ('application/pdf','image/jpeg','image/png','image/webp')),
 size_bytes bigint not null check(size_bytes between 1 and 10485760),
 created_at timestamptz not null default now(),
 constraint developer_verification_evidence_path_owner_check check(split_part(object_path,'/',1)=uploaded_by::text),
 constraint developer_verification_evidence_path_shape_check check(
  split_part(object_path,'/',2)<>'' and split_part(object_path,'/',3)<>''
 )
);

create index if not exists organization_members_user_idx on public.organization_members(user_id,organization_id);
create unique index if not exists organization_one_owner_idx on public.organization_members(organization_id)
 where membership_role='owner' and membership_status='active';
create index if not exists developer_invitations_email_idx on public.developer_invitations(lower(invitee_email),created_at desc);
create index if not exists developer_audit_logs_subject_idx on public.developer_audit_logs(subject_type,subject_id,occurred_at desc);
create unique index if not exists developer_verification_one_open_org_idx on public.developer_verifications(organization_id)
 where organization_id is not null and verification_status in ('pending','in_review','needs_more_info');
create unique index if not exists developer_verification_one_open_individual_idx on public.developer_verifications(developer_user_id)
 where developer_user_id is not null and verification_status in ('pending','in_review','needs_more_info');
create index if not exists developer_verification_evidence_verification_idx on public.developer_verification_evidence(verification_id,created_at);

alter table public.developer_profiles enable row level security;
alter table public.developer_organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.developer_verifications enable row level security;
alter table public.developer_invitations enable row level security;
alter table public.developer_audit_logs enable row level security;
alter table public.developer_verification_evidence enable row level security;

revoke all on public.developer_profiles,public.developer_organizations,public.organization_members,
 public.developer_verifications,public.developer_invitations,public.developer_audit_logs,
 public.developer_verification_evidence from anon;
grant select on public.developer_profiles,public.developer_organizations,public.organization_members,
 public.developer_verifications,public.developer_invitations,public.developer_audit_logs to authenticated;
grant insert on public.developer_verifications to authenticated;
grant select,insert,delete on public.developer_verification_evidence to authenticated;

revoke update on public.developer_profiles,public.developer_organizations from authenticated;
grant update(display_name,website_url,country_code,biography,legal_full_name,phone_number)
 on public.developer_profiles to authenticated;
grant update(display_name,legal_name,website_url,country_code,registration_status,registration_number,registered_address)
 on public.developer_organizations to authenticated;

-- The verification review workflow must only change these fields through privileged RPCs.
revoke update on public.developer_verifications from authenticated;
revoke update(verification_status,reviewed_by,reviewed_at,reviewer_notes,submitted_at,subject_type,
 developer_user_id,organization_id,evidence_manifest) on public.developer_verifications from authenticated;
grant update(representative_full_name,representative_title) on public.developer_verifications to authenticated;

-- RLS helper functions must exist before policies that call them.
create or replace function private.is_active_organization_member(p_organization_id uuid)
returns boolean language sql stable security definer set search_path=''
as $helper$ select exists(select 1 from public.organization_members m where m.organization_id=p_organization_id
 and m.user_id=(select auth.uid()) and m.membership_status='active'); $helper$;
create or replace function private.is_organization_manager(p_organization_id uuid)
returns boolean language sql stable security definer set search_path=''
as $helper$ select exists(select 1 from public.organization_members m where m.organization_id=p_organization_id
 and m.user_id=(select auth.uid()) and m.membership_status='active'
 and m.membership_role in ('owner','manager')); $helper$;

drop policy if exists developer_profiles_admin_all on public.developer_profiles;
create policy developer_profiles_admin_all on public.developer_profiles for all to authenticated
 using((select private.is_platform_admin())) with check((select private.is_platform_admin()));
drop policy if exists developer_profiles_read_self_or_admin on public.developer_profiles;
create policy developer_profiles_read_self_or_admin on public.developer_profiles for select to authenticated
 using(user_id=(select auth.uid()) or (select private.is_platform_admin()));
drop policy if exists developer_profiles_update_self on public.developer_profiles;
create policy developer_profiles_update_self on public.developer_profiles for update to authenticated
 using(user_id=(select auth.uid()) and account_status in ('pending','active'))
 with check(user_id=(select auth.uid()) and account_status in ('pending','active'));

drop policy if exists developer_organizations_admin_all on public.developer_organizations;
create policy developer_organizations_admin_all on public.developer_organizations for all to authenticated
 using((select private.is_platform_admin())) with check((select private.is_platform_admin()));
drop policy if exists developer_organizations_read_members on public.developer_organizations;
create policy developer_organizations_read_members on public.developer_organizations for select to authenticated
 using((select private.is_platform_admin()) or (select private.is_active_organization_member(id)));
drop policy if exists developer_organizations_update_managers on public.developer_organizations;
create policy developer_organizations_update_managers on public.developer_organizations for update to authenticated
 using((select private.is_organization_manager(id)))
 with check((select private.is_organization_manager(id)) and account_status in ('pending','active'));

drop policy if exists organization_members_admin_all on public.organization_members;
create policy organization_members_admin_all on public.organization_members for all to authenticated
 using((select private.is_platform_admin())) with check((select private.is_platform_admin()));
drop policy if exists organization_members_read_org on public.organization_members;
create policy organization_members_read_org on public.organization_members for select to authenticated
 using(user_id=(select auth.uid()) or (select private.is_platform_admin()) or
  (select private.is_active_organization_member(organization_id)));

drop policy if exists developer_verifications_admin_delete on public.developer_verifications;
create policy developer_verifications_admin_delete on public.developer_verifications for delete to authenticated
 using((select private.is_platform_admin()));
drop policy if exists developer_verifications_admin_update on public.developer_verifications;
create policy developer_verifications_admin_update on public.developer_verifications for update to authenticated
 using((select private.is_platform_admin()))
 with check((select private.is_platform_admin()) and (reviewed_by is null or reviewed_by=(select auth.uid())));
drop policy if exists developer_verifications_insert_subject on public.developer_verifications;
create policy developer_verifications_insert_subject on public.developer_verifications for insert to authenticated
 with check(verification_status='pending' and reviewed_by is null and reviewed_at is null and reviewer_notes is null
  and ((subject_type='individual' and developer_user_id=(select auth.uid()))
   or (subject_type='organization' and (select private.is_organization_manager(organization_id)))));
drop policy if exists developer_verifications_read_subject_or_admin on public.developer_verifications;
create policy developer_verifications_read_subject_or_admin on public.developer_verifications for select to authenticated
 using(developer_user_id=(select auth.uid()) or (select private.is_platform_admin()) or
  (organization_id is not null and (select private.is_active_organization_member(organization_id))));
drop policy if exists developer_verifications_update_org_representative on public.developer_verifications;
create policy developer_verifications_update_org_representative on public.developer_verifications for update to authenticated
 using(subject_type='organization' and verification_status in ('pending','needs_more_info')
  and (select private.is_organization_manager(organization_id)))
 with check(subject_type='organization' and verification_status in ('pending','needs_more_info')
  and (select private.is_organization_manager(organization_id)));

drop policy if exists developer_invitations_admin_all on public.developer_invitations;
create policy developer_invitations_admin_all on public.developer_invitations for all to authenticated
 using((select private.is_platform_admin())) with check((select private.is_platform_admin()));
drop policy if exists developer_audit_logs_admin_read on public.developer_audit_logs;
create policy developer_audit_logs_admin_read on public.developer_audit_logs for select to authenticated
 using((select private.is_platform_admin()));

drop policy if exists developer_verification_evidence_read_subject_or_admin on public.developer_verification_evidence;
create policy developer_verification_evidence_read_subject_or_admin on public.developer_verification_evidence for select to authenticated
 using((select private.is_platform_admin()) or exists(select 1 from public.developer_verifications v
  where v.id=verification_id and (v.developer_user_id=(select auth.uid()) or
   (v.organization_id is not null and (select private.is_organization_manager(v.organization_id))))));
drop policy if exists developer_verification_evidence_insert_subject on public.developer_verification_evidence;
create policy developer_verification_evidence_insert_subject on public.developer_verification_evidence for insert to authenticated
 with check(uploaded_by=(select auth.uid()) and exists(select 1 from public.developer_verifications v
  where v.id=verification_id and v.verification_status in ('pending','in_review','needs_more_info')
   and (v.developer_user_id=(select auth.uid()) or
    (v.organization_id is not null and (select private.is_organization_manager(v.organization_id))))));
drop policy if exists developer_verification_evidence_delete_uploader_or_admin on public.developer_verification_evidence;
create policy developer_verification_evidence_delete_uploader_or_admin on public.developer_verification_evidence for delete to authenticated
 using((select private.is_platform_admin()) or (uploaded_by=(select auth.uid()) and exists(
  select 1 from public.developer_verifications v where v.id=verification_id
   and v.verification_status in ('pending','needs_more_info')
   and (v.developer_user_id=(select auth.uid()) or
    (v.organization_id is not null and (select private.is_organization_manager(v.organization_id)))))));

create or replace function private.is_active_organization_member(p_organization_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.organization_members m where m.organization_id=p_organization_id
 and m.user_id=(select auth.uid()) and m.membership_status='active'); $$;
create or replace function private.is_organization_manager(p_organization_id uuid)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.organization_members m where m.organization_id=p_organization_id
 and m.user_id=(select auth.uid()) and m.membership_status='active'
 and m.membership_role in ('owner','manager')); $$;

create or replace function private.create_developer_organization(
 p_display_name text,p_legal_name text,p_website_url text default null,p_country_code text default null
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
 if not (select private.is_platform_admin()) then raise exception 'Platform administrator permission required' using errcode='42501'; end if;
 if length(trim(coalesce(p_display_name,'')))<2 or length(trim(coalesce(p_legal_name,'')))<2 then
  raise exception 'Organisation display name and legal name are required' using errcode='22023';
 end if;
 insert into public.developer_organizations(display_name,legal_name,website_url,country_code,created_by)
 values(trim(p_display_name),trim(p_legal_name),nullif(trim(p_website_url),''),upper(nullif(trim(p_country_code),'')),(select auth.uid()))
 returning id into v_id;
 insert into public.developer_audit_logs(actor_id,event_type,subject_type,subject_id,metadata)
 values((select auth.uid()),'developer_organization.created','organization',v_id::text,
  jsonb_build_object('display_name',trim(p_display_name)));
 return v_id;
end; $$;

create or replace function private.create_developer_invitation(
 p_invitee_email text,p_invitation_type text,p_organization_id uuid default null,
 p_organization_role text default null,p_expires_in_hours integer default 168
) returns table(invitation_id uuid,invitation_token text,expires_at timestamptz)
language plpgsql security definer set search_path=''
as $$
declare v_email text; v_token text; v_id uuid; v_expires timestamptz;
begin
 if not (select private.is_platform_admin()) then raise exception 'Platform administrator permission required' using errcode='42501'; end if;
 v_email:=lower(trim(coalesce(p_invitee_email,'')));
 if length(v_email)<5 or length(v_email)>254 or position('@' in v_email)<2 then raise exception 'A valid invitation email is required' using errcode='22023'; end if;
 if p_expires_in_hours is null or p_expires_in_hours<1 or p_expires_in_hours>720 then raise exception 'Invitation expiry must be between 1 and 720 hours' using errcode='22023'; end if;
 if p_invitation_type not in ('individual','organization_member') then raise exception 'Unsupported invitation type' using errcode='22023'; end if;
 if p_invitation_type='individual' and (p_organization_id is not null or p_organization_role is not null) then raise exception 'Individual invitations cannot include an organisation or organisation role' using errcode='22023'; end if;
 if p_invitation_type='organization_member' then
  if p_organization_id is null or p_organization_role not in ('owner','manager','member') then raise exception 'Organisation invitations require an organisation and valid membership role' using errcode='22023'; end if;
  if not exists(select 1 from public.developer_organizations o where o.id=p_organization_id and o.account_status in ('pending','active')) then raise exception 'Organisation not found or unavailable' using errcode='22023'; end if;
  if p_organization_role='owner' and exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.membership_role='owner' and m.membership_status='active') then raise exception 'This organisation already has an active owner' using errcode='23505'; end if;
 end if;
 update public.developer_invitations i set revoked_at=now()
 where lower(i.invitee_email)=v_email and i.invitation_type=p_invitation_type
  and i.organization_id is not distinct from p_organization_id
  and i.accepted_at is null and i.revoked_at is null and i.expires_at>now();
 v_token:=encode(extensions.gen_random_bytes(32),'hex');
 v_expires:=now()+make_interval(hours=>p_expires_in_hours);
 insert into public.developer_invitations(invitation_type,invitee_email,organization_id,organization_role,token_hash,invited_by,expires_at)
 values(p_invitation_type,v_email,p_organization_id,p_organization_role,extensions.digest(v_token,'sha256'),(select auth.uid()),v_expires)
 returning id into v_id;
 insert into public.developer_audit_logs(actor_id,event_type,subject_type,subject_id,metadata)
 values((select auth.uid()),'developer_invitation.created','invitation',v_id::text,
  jsonb_build_object('invitee_email',v_email,'invitation_type',p_invitation_type,'organization_id',p_organization_id,
   'organization_role',p_organization_role,'expires_at',v_expires));
 return query select v_id,v_token,v_expires;
end; $$;

create or replace function private.accept_developer_invitation(p_invitation_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_user_id uuid; v_email text; v_inv public.developer_invitations%rowtype; v_display_name text;
begin
 v_user_id:=(select auth.uid());
 if v_user_id is null then raise exception 'Sign in before accepting an invitation' using errcode='28000'; end if;
 if length(coalesce(p_invitation_token,''))<>64 then raise exception 'Invalid invitation token' using errcode='22023'; end if;
 select u.email into v_email from auth.users u where u.id=v_user_id and u.email_confirmed_at is not null;
 if v_email is null then raise exception 'A confirmed email address is required' using errcode='42501'; end if;
 select * into v_inv from public.developer_invitations i
  where i.token_hash=extensions.digest(p_invitation_token,'sha256') for update;
 if not found then raise exception 'Invitation is invalid' using errcode='22023'; end if;
 if v_inv.accepted_at is not null or v_inv.revoked_at is not null or v_inv.expires_at<=now() then raise exception 'Invitation is expired, revoked, or already used' using errcode='22023'; end if;
 if lower(v_inv.invitee_email)<>lower(v_email) then raise exception 'This invitation belongs to a different email address' using errcode='42501'; end if;
 if v_inv.invitation_type='individual' then
  select coalesce(nullif(trim(p.display_name),''),split_part(v_email,'@',1)) into v_display_name
   from public.profiles p where p.id=v_user_id;
  if v_display_name is null then v_display_name:=split_part(v_email,'@',1); end if;
  insert into public.developer_profiles(user_id,display_name,account_status)
   values(v_user_id,v_display_name,'pending') on conflict(user_id) do nothing;
 else
  if exists(select 1 from public.organization_members m where m.organization_id=v_inv.organization_id and m.user_id=v_user_id) then
   raise exception 'This account is already a member of the organisation' using errcode='23505';
  end if;
  insert into public.organization_members(organization_id,user_id,membership_role,membership_status,invited_by)
   values(v_inv.organization_id,v_user_id,v_inv.organization_role,'active',v_inv.invited_by);
 end if;
 update public.developer_invitations set accepted_at=now(),accepted_by=v_user_id where id=v_inv.id;
 insert into public.developer_audit_logs(actor_id,event_type,subject_type,subject_id,metadata)
 values(v_user_id,'developer_invitation.accepted','invitation',v_inv.id::text,
  jsonb_build_object('invitation_type',v_inv.invitation_type,'organization_id',v_inv.organization_id));
 return jsonb_build_object('accepted',true,'invitation_type',v_inv.invitation_type,'organization_id',v_inv.organization_id);
end; $$;

create or replace function private.revoke_developer_invitation(p_invitation_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_rows integer;
begin
 if not (select private.is_platform_admin()) then raise exception 'Platform administrator permission required' using errcode='42501'; end if;
 update public.developer_invitations set revoked_at=now()
  where id=p_invitation_id and accepted_at is null and revoked_at is null;
 get diagnostics v_rows=row_count;
 if v_rows=1 then insert into public.developer_audit_logs(actor_id,event_type,subject_type,subject_id)
  values((select auth.uid()),'developer_invitation.revoked','invitation',p_invitation_id::text); end if;
 return v_rows=1;
end; $$;

create or replace function private.review_developer_verification(
 p_verification_id uuid,p_decision text,p_reviewer_notes text default null
) returns boolean language plpgsql security definer set search_path=''
as $$
declare v_record public.developer_verifications%rowtype;
begin
 if not (select private.is_platform_admin()) then raise exception 'Platform administrator permission required' using errcode='42501'; end if;
 if p_decision not in ('verified','rejected','needs_more_info','in_review') then raise exception 'Unsupported verification decision' using errcode='22023'; end if;
 update public.developer_verifications set verification_status=p_decision,reviewed_by=(select auth.uid()),
  reviewed_at=now(),reviewer_notes=nullif(trim(p_reviewer_notes),'')
 where id=p_verification_id and verification_status in ('pending','in_review','needs_more_info')
 returning * into v_record;
 if not found then return false; end if;
 if p_decision='verified' then
  if v_record.subject_type='individual' then
   update public.developer_profiles set account_status='active',updated_at=now() where user_id=v_record.developer_user_id;
  else
   update public.developer_organizations set account_status='active',updated_at=now() where id=v_record.organization_id;
  end if;
 end if;
 insert into public.developer_audit_logs(actor_id,event_type,subject_type,subject_id,metadata)
 values((select auth.uid()),'developer_verification.reviewed',v_record.subject_type,
  coalesce(v_record.developer_user_id::text,v_record.organization_id::text),
  jsonb_build_object('verification_id',v_record.id,'decision',p_decision));
 return true;
end; $$;

create or replace function private.submit_developer_verification(p_verification_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v public.developer_verifications%rowtype; v_profile public.developer_profiles%rowtype; v_org public.developer_organizations%rowtype;
begin
 if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
 select * into v from public.developer_verifications where id=p_verification_id for update;
 if not found then raise exception 'Verification request not found'; end if;
 if v.verification_status not in ('pending','needs_more_info') then raise exception 'This verification request cannot be submitted in its current state'; end if;
 if v.subject_type='individual' then
  if v.developer_user_id<>(select auth.uid()) then raise exception 'You cannot submit verification for this developer'; end if;
  select * into v_profile from public.developer_profiles where user_id=v.developer_user_id;
  if nullif(btrim(v_profile.legal_full_name),'') is null or nullif(btrim(v_profile.country_code),'') is null then raise exception 'Complete your legal name and country before submitting'; end if;
  if not exists(select 1 from public.developer_verification_evidence e where e.verification_id=v.id and e.evidence_type='individual_identity') then raise exception 'Upload a government-issued identity document before submitting'; end if;
 elsif v.subject_type='organization' then
  if not (select private.is_organization_manager(v.organization_id)) then raise exception 'Only an organisation owner or manager can submit verification'; end if;
  if nullif(btrim(v.representative_full_name),'') is null or nullif(btrim(v.representative_title),'') is null then raise exception 'Enter the representative legal name and position'; end if;
  select * into v_org from public.developer_organizations where id=v.organization_id;
  if nullif(btrim(v_org.legal_name),'') is null or nullif(btrim(v_org.country_code),'') is null then raise exception 'Complete the organisation legal name and country before submitting'; end if;
  if v_org.registration_status='registered' and (nullif(btrim(v_org.registration_number),'') is null or nullif(btrim(v_org.registered_address),'') is null) then raise exception 'Add the registration number and registered address before submitting'; end if;
  if not exists(select 1 from public.developer_verification_evidence e where e.verification_id=v.id and e.evidence_type='representative_identity') then raise exception 'Upload the representative identity document before submitting'; end if;
  if not exists(select 1 from public.developer_verification_evidence e where e.verification_id=v.id and e.evidence_type='authority_proof') then raise exception 'Upload proof that the representative is authorised to act for the organisation'; end if;
  if v_org.registration_status='registered' and not exists(select 1 from public.developer_verification_evidence e where e.verification_id=v.id and e.evidence_type='organisation_registration') then raise exception 'Upload the organisation registration certificate or equivalent'; end if;
 else raise exception 'Unsupported verification subject';
 end if;
 update public.developer_verifications set verification_status='in_review',submitted_at=now() where id=v.id;
 insert into public.developer_audit_logs(actor_id,event_type,subject_type,subject_id,metadata)
 values((select auth.uid()),'verification_submitted','developer_verification',v.id::text,jsonb_build_object('subject_type',v.subject_type));
 return v.id;
end; $$;

create or replace function public.is_platform_admin()
returns boolean language sql stable set search_path='' as $$ select private.is_platform_admin(); $$;
create or replace function public.create_developer_organization(
 p_display_name text,p_legal_name text,p_website_url text default null,p_country_code text default null
) returns uuid language sql set search_path=''
as $$ select private.create_developer_organization(p_display_name,p_legal_name,p_website_url,p_country_code); $$;
create or replace function public.create_developer_invitation(
 p_invitee_email text,p_invitation_type text,p_organization_id uuid default null,
 p_organization_role text default null,p_expires_in_hours integer default 168
) returns table(invitation_id uuid,invitation_token text,expires_at timestamptz) language sql set search_path=''
as $$ select * from private.create_developer_invitation(p_invitee_email,p_invitation_type,p_organization_id,p_organization_role,p_expires_in_hours); $$;
create or replace function public.accept_developer_invitation(p_invitation_token text)
returns jsonb language sql set search_path='' as $$ select private.accept_developer_invitation(p_invitation_token); $$;
create or replace function public.revoke_developer_invitation(p_invitation_id uuid)
returns boolean language sql set search_path='' as $$ select private.revoke_developer_invitation(p_invitation_id); $$;
create or replace function public.review_developer_verification(
 p_verification_id uuid,p_decision text,p_reviewer_notes text default null
) returns boolean language sql set search_path=''
as $$ select private.review_developer_verification(p_verification_id,p_decision,p_reviewer_notes); $$;
create or replace function public.submit_developer_verification(p_verification_id uuid)
returns uuid language sql set search_path='' as $$ select private.submit_developer_verification(p_verification_id); $$;

revoke all on function private.is_platform_admin() from public,anon;
revoke all on function private.is_active_organization_member(uuid) from public,anon;
revoke all on function private.is_organization_manager(uuid) from public,anon;
revoke all on function private.create_developer_organization(text,text,text,text) from public,anon;
revoke all on function private.create_developer_invitation(text,text,uuid,text,integer) from public,anon;
revoke all on function private.accept_developer_invitation(text) from public,anon;
revoke all on function private.revoke_developer_invitation(uuid) from public,anon;
revoke all on function private.review_developer_verification(uuid,text,text) from public,anon;
revoke all on function private.submit_developer_verification(uuid) from public,anon;
grant execute on function private.is_platform_admin() to authenticated;
grant execute on function private.is_active_organization_member(uuid) to authenticated;
grant execute on function private.is_organization_manager(uuid) to authenticated;
grant execute on function private.create_developer_organization(text,text,text,text) to authenticated;
grant execute on function private.create_developer_invitation(text,text,uuid,text,integer) to authenticated;
grant execute on function private.accept_developer_invitation(text) to authenticated;
grant execute on function private.revoke_developer_invitation(uuid) to authenticated;
grant execute on function private.review_developer_verification(uuid,text,text) to authenticated;
grant execute on function private.submit_developer_verification(uuid) to authenticated;

revoke all on function public.is_platform_admin() from public,anon;
revoke all on function public.create_developer_organization(text,text,text,text) from public,anon;
revoke all on function public.create_developer_invitation(text,text,uuid,text,integer) from public,anon;
revoke all on function public.accept_developer_invitation(text) from public,anon;
revoke all on function public.revoke_developer_invitation(uuid) from public,anon;
revoke all on function public.review_developer_verification(uuid,text,text) from public,anon;
revoke all on function public.submit_developer_verification(uuid) from public,anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.create_developer_organization(text,text,text,text) to authenticated;
grant execute on function public.create_developer_invitation(text,text,uuid,text,integer) to authenticated;
grant execute on function public.accept_developer_invitation(text) to authenticated;
grant execute on function public.revoke_developer_invitation(uuid) to authenticated;
grant execute on function public.review_developer_verification(uuid,text,text) to authenticated;
grant execute on function public.submit_developer_verification(uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('nexastore-verification','nexastore-verification',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists developer_verification_files_upload_subject on storage.objects;
create policy developer_verification_files_upload_subject on storage.objects for insert to authenticated
with check(bucket_id='nexastore-verification' and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists(select 1 from public.developer_verifications v where v.id::text=(storage.foldername(name))[2]
  and v.verification_status in ('pending','in_review','needs_more_info')
  and (v.developer_user_id=(select auth.uid()) or (v.organization_id is not null and (select private.is_organization_manager(v.organization_id))))));
drop policy if exists developer_verification_files_read_subject_or_admin on storage.objects;
create policy developer_verification_files_read_subject_or_admin on storage.objects for select to authenticated
using(bucket_id='nexastore-verification' and ((select private.is_platform_admin()) or exists(
 select 1 from public.developer_verifications v where v.id::text=(storage.foldername(name))[2]
  and ((v.developer_user_id=(select auth.uid()) and (storage.foldername(name))[1]=(select auth.uid())::text)
   or (v.organization_id is not null and (select private.is_organization_manager(v.organization_id)))))));
drop policy if exists developer_verification_files_delete_uploader_or_admin on storage.objects;
create policy developer_verification_files_delete_uploader_or_admin on storage.objects for delete to authenticated
using(bucket_id='nexastore-verification' and ((select private.is_platform_admin()) or
 ((storage.foldername(name))[1]=(select auth.uid())::text and exists(
  select 1 from public.developer_verifications v where v.id::text=(storage.foldername(name))[2]
   and v.verification_status in ('pending','needs_more_info')
   and (v.developer_user_id=(select auth.uid()) or
    (v.organization_id is not null and (select private.is_organization_manager(v.organization_id))))))));
