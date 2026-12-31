-- CONÉXIA para empresas — Fase 1d (carteira da empresa)
--
-- Aplicar depois da 1c e antes do merge do PR que traz a tela Carteira.
-- Uma conta sem empresa não é tocada: marcar contato como conta da
-- empresa exige estar numa empresa e ter aceito o aviso versão 5.
--
-- 1. org_accounts: as contas da empresa (produtor, fazenda, revenda...), com
--    responsável. Ninguém lê a tabela direto; tudo passa por funções.
-- 2. contacts.org_account_id: o vínculo, contato por contato, que a própria
--    pessoa faz. O navegador não consegue mudar esse campo sozinho.
-- 3. interactions.shared_with_team: a pessoa escolhe, interação por
--    interação, se o texto aparece para a equipe. Desligado por padrão.
-- 4. Quem sai da empresa: as contas dela ficam com a empresa, sem dono; o
--    contato pessoal dela continua dela, só sem o vínculo.
-- 5. Funções: marcar e desmarcar contato, listar a carteira (gestor vê a
--    da própria equipe e as sem dono), ver as interações de uma conta (só
--    data e tipo; o texto só se compartilhado), trocar o responsável, pedir
--    atenção a uma conta e, para o admin, pré-cadastrar contas.

begin;

-- ─── 1. Contas da empresa ────────────────────────────────────────────────
create table if not exists public.org_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  account_type text not null default 'produtor'
    check (account_type = any (array['produtor'::text, 'fazenda'::text, 'revenda'::text, 'cooperativa'::text, 'industria'::text, 'outro'::text])),
  main_culture text,
  city text,
  state_code text,
  owner_id uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  attention_requested_at timestamptz,
  attention_requested_by uuid references public.profiles(id) on delete set null,
  attention_note text check (attention_note is null or length(attention_note) <= 280),
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists org_accounts_org_idx on public.org_accounts (organization_id) where archived_at is null;
create index if not exists org_accounts_owner_idx on public.org_accounts (owner_id);
alter table public.org_accounts enable row level security;
revoke all on table public.org_accounts from anon, authenticated;

-- ─── 2. Vínculo do contato e compartilhamento da interação ───────────────
alter table public.contacts add column if not exists org_account_id uuid
  references public.org_accounts(id) on delete set null;
create index if not exists contacts_org_account_idx on public.contacts (org_account_id) where org_account_id is not null;

alter table public.interactions add column if not exists shared_with_team boolean not null default false;

create or replace function public.guard_contact_org_account()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.org_account_id is not null then
      raise exception 'org account link can only be set by the server' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and new.org_account_id is distinct from old.org_account_id then
      raise exception 'org account link can only be changed by the server' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_guard_contact_org_account on public.contacts;
create trigger trg_guard_contact_org_account
  before insert or update on public.contacts
  for each row execute function public.guard_contact_org_account();

-- ─── 3. Saída da empresa: contas ficam, vínculo pessoal sai ──────────────
create or replace function public.after_profile_org_change()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_reason text := nullif(current_setting('conexia.org_exit_reason', true), '');
begin
  if old.organization_id is not null and new.organization_id is distinct from old.organization_id then
    insert into public.org_membership_events (organization_id, user_id, event)
    values (
      old.organization_id, new.id,
      case
        when v_reason = 'removido' then 'removido'
        when v_reason = 'recusou' or old.org_consent_status = 'pending' then 'recusou'
        else 'saiu'
      end
    );
    update public.profiles
    set org_reports_to = null
    where organization_id = old.organization_id and org_reports_to = new.id;
    -- As contas da empresa ficam com a empresa, sem dono.
    update public.org_accounts
    set owner_id = null
    where organization_id = old.organization_id and owner_id = new.id;
    -- O contato continua da pessoa, só sem o vínculo com a empresa antiga.
    update public.contacts c
    set org_account_id = null
    from public.org_accounts a
    where c.user_id = new.id and c.org_account_id = a.id and a.organization_id = old.organization_id;
    perform public.sync_org_member_pro(old.organization_id);
  end if;

  if new.organization_id is not null and new.organization_id is distinct from old.organization_id then
    insert into public.org_membership_events (organization_id, user_id, event)
    values (new.organization_id, new.id, 'entrou');
  end if;

  if new.organization_id is not null
     and new.organization_id is not distinct from old.organization_id
     and new.org_consent_status = 'accepted'
     and old.org_consent_status is distinct from 'accepted' then
    insert into public.org_membership_events (organization_id, user_id, event)
    values (new.organization_id, new.id, 'aceitou');
  end if;

  if new.organization_id is not null
     and (new.organization_id is distinct from old.organization_id
          or new.org_consent_status is distinct from old.org_consent_status) then
    perform public.sync_org_member_pro(new.organization_id);
  end if;

  return null;
end;
$function$;

-- ─── 4. Quem pode ver e mexer em uma conta ───────────────────────────────
-- Admin: todas da empresa. Gestor: as da própria equipe, as dele e as sem dono.
create or replace function public.can_manage_org_account(p_account_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
  v_owner uuid;
begin
  select organization_id, owner_id into v_org, v_owner
  from public.org_accounts where id = p_account_id and archived_at is null;
  if v_org is null or not public.can_view_org(v_org) then
    return false;
  end if;
  if public.is_org_admin(v_org) then
    return true;
  end if;
  return v_owner is null
      or v_owner = auth.uid()
      or v_owner in (select public.org_visible_member_ids(v_org));
end;
$function$;

revoke all on function public.can_manage_org_account(uuid) from public, anon, authenticated;

-- ─── 5. Funções da pessoa ────────────────────────────────────────────────
-- Marca um contato próprio como conta da empresa: cria a conta a partir do
-- contato (nome, cidade, UF, cultura) ou liga a uma conta já atribuída à
-- pessoa (p_account_id).
create or replace function public.mark_contact_as_org_account(
  p_contact_id uuid,
  p_account_type text default 'produtor',
  p_account_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me public.profiles%rowtype;
  v_contact public.contacts%rowtype;
  v_account uuid;
begin
  select * into v_me from public.profiles where id = auth.uid();
  -- O admin não passa pelo aviso (ele contratou); os demais precisam do v5.
  if v_me.organization_id is null
     or v_me.org_consent_status is distinct from 'accepted'
     or (v_me.org_role <> 'admin' and coalesce(v_me.org_consent_version, 0) < 5) then
    raise exception 'org_consent_required';
  end if;

  select * into v_contact from public.contacts where id = p_contact_id and user_id = auth.uid();
  if v_contact.id is null then
    raise exception 'contact_not_found';
  end if;
  if v_contact.org_account_id is not null then
    return v_contact.org_account_id;
  end if;

  if p_account_id is not null then
    select id into v_account from public.org_accounts
    where id = p_account_id
      and organization_id = v_me.organization_id
      and owner_id = auth.uid()
      and archived_at is null;
    if v_account is null then
      raise exception 'account_not_found';
    end if;
  else
    insert into public.org_accounts (organization_id, name, account_type, main_culture, city, state_code, owner_id, created_by)
    values (
      v_me.organization_id,
      coalesce(nullif(trim(v_contact.name), ''), 'Conta sem nome'),
      coalesce(nullif(p_account_type, ''), 'produtor'),
      v_contact.main_culture, v_contact.city, v_contact.state_code,
      auth.uid(), auth.uid()
    )
    returning id into v_account;
  end if;

  update public.contacts set org_account_id = v_account where id = p_contact_id;
  return v_account;
end;
$function$;

-- Desmarca. Se a conta foi criada pela própria pessoa a partir deste
-- contato e nada mais está ligado a ela, a conta é apagada (foi engano);
-- se veio da empresa, a conta fica, com a pessoa ainda como responsável.
create or replace function public.unmark_contact_org_account(p_contact_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_account uuid;
  v_created_by uuid;
begin
  select org_account_id into v_account from public.contacts where id = p_contact_id and user_id = auth.uid();
  if v_account is null then
    return;
  end if;

  update public.contacts set org_account_id = null where id = p_contact_id;

  select created_by into v_created_by from public.org_accounts where id = v_account;
  if v_created_by = auth.uid()
     and not exists (select 1 from public.contacts where org_account_id = v_account) then
    delete from public.org_accounts where id = v_account;
  end if;
end;
$function$;

-- As contas da empresa sob responsabilidade da pessoa, com os pedidos de
-- atenção do gestor e se já estão ligadas a um contato.
create or replace function public.get_my_org_accounts()
returns table(
  account_id uuid,
  name text,
  account_type text,
  main_culture text,
  linked_contact_id uuid,
  attention_requested_at timestamptz,
  attention_note text,
  attention_by_name text
)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  return query
  select
    a.id, a.name, a.account_type, a.main_culture,
    (select c.id from public.contacts c where c.org_account_id = a.id and c.user_id = auth.uid() limit 1),
    a.attention_requested_at, a.attention_note,
    coalesce(nullif(trim(r.first_name), ''), split_part(coalesce(r.name, ''), ' ', 1))
  from public.org_accounts a
  join public.profiles me on me.id = auth.uid() and me.organization_id = a.organization_id
  left join public.profiles r on r.id = a.attention_requested_by
  where a.owner_id = auth.uid() and a.archived_at is null
  order by a.attention_requested_at desc nulls last, a.name;
end;
$function$;

-- ─── 6. Funções do admin e do gestor ─────────────────────────────────────
create or replace function public.get_org_accounts(p_organization_id uuid)
returns table(
  account_id uuid,
  name text,
  account_type text,
  main_culture text,
  city text,
  state_code text,
  owner_id uuid,
  owner_name text,
  last_interaction_at timestamptz,
  last_interaction_type text,
  interactions_30d integer,
  next_action text,
  next_action_date date,
  status text,
  attention_requested_at timestamptz,
  attention_note text
)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_admin boolean;
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;
  v_admin := public.is_org_admin(p_organization_id);

  return query
  with scope as (
    select a.*
    from public.org_accounts a
    where a.organization_id = p_organization_id
      and a.archived_at is null
      and (
        v_admin
        or a.owner_id is null
        or a.owner_id = auth.uid()
        or a.owner_id in (select public.org_visible_member_ids(p_organization_id))
      )
  ),
  last_i as (
    select distinct on (c.org_account_id)
      c.org_account_id, i.created_at, i.type
    from public.interactions i
    join public.contacts c on c.id = i.contact_id
    where c.org_account_id in (select s.id from scope s)
    order by c.org_account_id, i.created_at desc
  ),
  n30 as (
    select c.org_account_id, count(*)::int as n
    from public.interactions i
    join public.contacts c on c.id = i.contact_id
    where c.org_account_id in (select s.id from scope s)
      and i.created_at > now() - interval '30 days'
    group by c.org_account_id
  ),
  nxt as (
    select distinct on (c.org_account_id)
      c.org_account_id, c.next_action, c.next_action_date
    from public.contacts c
    where c.org_account_id in (select s.id from scope s)
      and c.next_action is not null
    order by c.org_account_id, c.next_action_date nulls last
  )
  select
    s.id, s.name, s.account_type, s.main_culture, s.city, s.state_code,
    s.owner_id,
    coalesce(nullif(trim(o.first_name), ''), split_part(coalesce(o.name, ''), ' ', 1)),
    li.created_at, li.type,
    coalesce(n30.n, 0),
    nxt.next_action, nxt.next_action_date,
    case
      when li.created_at is null or li.created_at < now() - interval '60 days' then 'esfriando'
      when li.created_at < now() - interval '30 days' then 'atencao'
      else 'em_dia'
    end,
    s.attention_requested_at, s.attention_note
  from scope s
  left join public.profiles o on o.id = s.owner_id
  left join last_i li on li.org_account_id = s.id
  left join n30 on n30.org_account_id = s.id
  left join nxt on nxt.org_account_id = s.id
  order by s.name;
end;
$function$;

-- Interações de uma conta: data e tipo sempre; o texto só quando a pessoa
-- marcou "compartilhar com a equipe". Grava a abertura.
create or replace function public.get_org_account_interactions(p_account_id uuid)
returns table(
  interaction_at timestamptz,
  interaction_type text,
  author_name text,
  shared_text text
)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
  v_owner uuid;
begin
  if not public.can_manage_org_account(p_account_id) then
    raise exception 'not authorized for this account';
  end if;

  select organization_id, owner_id into v_org, v_owner from public.org_accounts where id = p_account_id;
  if v_owner is not null and v_owner <> auth.uid() then
    insert into public.org_access_log (organization_id, viewer_id, subject_id, scope)
    values (v_org, auth.uid(), v_owner, 'conta');
  end if;

  return query
  select
    i.created_at,
    i.type,
    coalesce(nullif(trim(p.first_name), ''), split_part(coalesce(p.name, ''), ' ', 1)),
    case when i.shared_with_team then i.description else null end
  from public.interactions i
  join public.contacts c on c.id = i.contact_id
  left join public.profiles p on p.id = i.user_id
  where c.org_account_id = p_account_id
  order by i.created_at desc
  limit 30;
end;
$function$;

-- Troca o responsável. O novo responsável precisa ser alguém que quem
-- troca pode ver (ou ele mesmo). O vínculo do contato antigo sai: o
-- contato continua do responsável anterior, a conta passa ao novo.
create or replace function public.org_transfer_account(p_account_id uuid, p_new_owner uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
begin
  if not public.can_manage_org_account(p_account_id) then
    raise exception 'not authorized for this account';
  end if;
  select organization_id into v_org from public.org_accounts where id = p_account_id;

  if p_new_owner is not null
     and p_new_owner <> auth.uid()
     and not public.is_org_admin(v_org)
     and p_new_owner not in (select public.org_visible_member_ids(v_org)) then
    raise exception 'invalid_owner';
  end if;
  if p_new_owner is not null and not exists (
    select 1 from public.profiles
    where id = p_new_owner and organization_id = v_org and org_consent_status = 'accepted'
  ) then
    raise exception 'invalid_owner';
  end if;

  update public.contacts set org_account_id = null
  where org_account_id = p_account_id and user_id is distinct from p_new_owner;

  update public.org_accounts
  set owner_id = p_new_owner, attention_requested_at = null, attention_requested_by = null, attention_note = null
  where id = p_account_id;
end;
$function$;

-- Pede atenção do responsável para uma conta (aparece para ele no Perfil).
-- p_note vazio retira o pedido.
create or replace function public.org_request_account_attention(p_account_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_note text := nullif(left(trim(coalesce(p_note, '')), 280), '');
begin
  if not public.can_manage_org_account(p_account_id) then
    raise exception 'not authorized for this account';
  end if;

  update public.org_accounts
  set attention_requested_at = case when v_note is null then null else now() end,
      attention_requested_by = case when v_note is null then null else auth.uid() end,
      attention_note = v_note
  where id = p_account_id;
end;
$function$;

-- O admin pré-cadastra uma conta da carteira oficial, com ou sem dono.
create or replace function public.org_create_account(
  p_organization_id uuid,
  p_name text,
  p_account_type text default 'produtor',
  p_main_culture text default null,
  p_city text default null,
  p_state_code text default null,
  p_owner_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
begin
  if not public.is_org_admin(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;
  if trim(coalesce(p_name, '')) = '' then
    raise exception 'invalid_name';
  end if;
  if p_owner_id is not null and not exists (
    select 1 from public.profiles
    where id = p_owner_id and organization_id = p_organization_id and org_consent_status = 'accepted'
  ) then
    raise exception 'invalid_owner';
  end if;

  insert into public.org_accounts (organization_id, name, account_type, main_culture, city, state_code, owner_id, created_by)
  values (
    p_organization_id, trim(p_name), coalesce(nullif(p_account_type, ''), 'produtor'),
    nullif(trim(coalesce(p_main_culture, '')), ''), nullif(trim(coalesce(p_city, '')), ''),
    nullif(upper(trim(coalesce(p_state_code, ''))), ''), p_owner_id, auth.uid()
  )
  returning id into v_id;
  return v_id;
end;
$function$;

-- Arquiva (sai da carteira, o histórico fica). Só o admin.
create or replace function public.org_archive_account(p_account_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.org_accounts where id = p_account_id;
  if v_org is null or not public.is_org_admin(v_org) then
    raise exception 'not authorized for this organization';
  end if;
  update public.contacts set org_account_id = null where org_account_id = p_account_id;
  update public.org_accounts set archived_at = now() where id = p_account_id;
end;
$function$;

revoke all on function public.mark_contact_as_org_account(uuid, text, uuid) from public, anon;
revoke all on function public.unmark_contact_org_account(uuid) from public, anon;
revoke all on function public.get_my_org_accounts() from public, anon;
revoke all on function public.get_org_accounts(uuid) from public, anon;
revoke all on function public.get_org_account_interactions(uuid) from public, anon;
revoke all on function public.org_transfer_account(uuid, uuid) from public, anon;
revoke all on function public.org_request_account_attention(uuid, text) from public, anon;
revoke all on function public.org_create_account(uuid, text, text, text, text, text, uuid) from public, anon;
revoke all on function public.org_archive_account(uuid) from public, anon;

grant execute on function public.mark_contact_as_org_account(uuid, text, uuid) to authenticated;
grant execute on function public.unmark_contact_org_account(uuid) to authenticated;
grant execute on function public.get_my_org_accounts() to authenticated;
grant execute on function public.get_org_accounts(uuid) to authenticated;
grant execute on function public.get_org_account_interactions(uuid) to authenticated;
grant execute on function public.org_transfer_account(uuid, uuid) to authenticated;
grant execute on function public.org_request_account_attention(uuid, text) to authenticated;
grant execute on function public.org_create_account(uuid, text, text, text, text, text, uuid) to authenticated;
grant execute on function public.org_archive_account(uuid) to authenticated;

commit;
