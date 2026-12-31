-- CONÉXIA para empresas — Fase 1a (hierarquia, criação de empresa, PRO dos membros)
--
-- Aplicar ANTES do merge do PR que traz as telas novas do App.jsx.
-- Uma conta sem empresa não é tocada por nada aqui: toda regra nova só age
-- sobre perfis com organization_id preenchido.
--
-- 1. Papéis: além de admin e membro, passa a existir "gestor". Cada pessoa
--    pode ter um "responde a" (org_reports_to). Os dois campos são
--    protegidos: só mudam por funções do servidor.
-- 2. Escopo de quem vê quem: o admin vê toda a empresa (aviso versão 3 ou
--    mais); o gestor vê só quem responde a ele, direta ou indiretamente,
--    e só quem aceitou o aviso versão 4, que é o primeiro a citar o gestor.
--    As 4 funções da aba Empresa passam a usar esse escopo.
-- 3. Criação de empresa só pelo admin da plataforma. A antiga
--    create_organization (qualquer pessoa logada podia criar uma empresa e
--    virar admin) é removida.
-- 4. Assentos e PRO dos membros: a empresa ganha assentos contratados e a
--    chave "PRO para os membros", que só o admin da plataforma liga. Com a
--    chave ligada, as pessoas que aceitaram o aviso, até o número de
--    assentos, recebem o PRO com origem "organization". Quem sai da empresa,
--    ou fica fora dos assentos, perde só esse PRO; PRO de outra origem
--    (Stripe, chave de acesso, admin) nunca é tocado.
-- 5. Registro de entradas, aceites e saídas (base do quadro de adesão).
-- 6. Funções do admin da empresa: mudar papel, definir "responde a",
--    remover pessoa, ver a equipe e os assentos.
-- 7. Funções do admin da plataforma: listar, criar e ajustar empresas.

begin;

-- ─── 1. Papéis e "responde a" ────────────────────────────────────────────
alter table public.profiles drop constraint if exists profiles_org_role_check;
alter table public.profiles add constraint profiles_org_role_check
  check (org_role = any (array['admin'::text, 'gestor'::text, 'membro'::text]));

alter table public.profiles add column if not exists org_reports_to uuid
  references public.profiles(id) on delete set null;
alter table public.profiles add column if not exists org_joined_at timestamptz;

update public.profiles
set org_joined_at = coalesce(org_consent_at, created_at)
where organization_id is not null and org_joined_at is null;

create index if not exists profiles_org_reports_to_idx on public.profiles (org_reports_to)
  where org_reports_to is not null;

-- O navegador não pode mexer em papel, "responde a" nem data de entrada.
create or replace function public.guard_profile_privileged_fields()
returns trigger
language plpgsql
set search_path to ''
as $function$
BEGIN
  IF current_user IN ('anon','authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF COALESCE(NEW.is_pro,false)
         OR COALESCE(NEW.plan,'free') <> 'free'
         OR NEW.pro_access_source IS NOT NULL
         OR NEW.pro_expires_at IS NOT NULL
         OR NEW.stripe_customer_id IS NOT NULL
         OR NEW.organization_id IS NOT NULL
         OR NEW.org_role IS NOT NULL
         OR NEW.org_consent_status IS NOT NULL
         OR NEW.org_consent_at IS NOT NULL
         OR NEW.org_reports_to IS NOT NULL
         OR NEW.org_joined_at IS NOT NULL
      THEN
        RAISE EXCEPTION 'profile privileged fields can only be set by the server'
          USING ERRCODE='42501';
      END IF;
      -- Start the trial on the database clock once a phone is supplied.
      IF NEW.whatsapp IS NOT NULL AND length(trim(NEW.whatsapp)) > 0 THEN
        NEW.whatsapp_trial_started_at := now();
      ELSIF NEW.whatsapp_trial_started_at IS NOT NULL THEN
        RAISE EXCEPTION 'WhatsApp trial requires an associated phone' USING ERRCODE='42501';
      END IF;
    ELSE
      IF ROW(
        NEW.id, NEW.user_id, NEW.is_pro, NEW.plan, NEW.pro_access_source,
        NEW.pro_expires_at, NEW.stripe_customer_id,
        NEW.organization_id, NEW.org_role, NEW.org_consent_status,
        NEW.org_consent_at, NEW.org_consent_version,
        NEW.org_reports_to, NEW.org_joined_at
      ) IS DISTINCT FROM ROW(
        OLD.id, OLD.user_id, OLD.is_pro, OLD.plan, OLD.pro_access_source,
        OLD.pro_expires_at, OLD.stripe_customer_id,
        OLD.organization_id, OLD.org_role, OLD.org_consent_status,
        OLD.org_consent_at, OLD.org_consent_version,
        OLD.org_reports_to, OLD.org_joined_at
      ) THEN
        RAISE EXCEPTION 'profile privileged fields can only be changed by the server'
          USING ERRCODE='42501';
      END IF;

      IF OLD.whatsapp_trial_started_at IS NOT NULL THEN
        IF NEW.whatsapp_trial_started_at IS DISTINCT FROM OLD.whatsapp_trial_started_at THEN
          RAISE EXCEPTION 'WhatsApp trial cannot be restarted' USING ERRCODE='42501';
        END IF;
      ELSIF NEW.whatsapp_trial_started_at IS NOT NULL THEN
        IF NEW.whatsapp IS NULL OR length(trim(NEW.whatsapp))=0 THEN
          RAISE EXCEPTION 'WhatsApp trial requires a phone' USING ERRCODE='42501';
        END IF;
        -- Never trust the timestamp supplied by the browser.
        NEW.whatsapp_trial_started_at := now();
      ELSIF NEW.whatsapp IS NOT NULL AND length(trim(NEW.whatsapp))>0
          AND NEW.whatsapp IS DISTINCT FROM OLD.whatsapp THEN
        NEW.whatsapp_trial_started_at := now();
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- Ao entrar ou sair de uma empresa: aviso pendente (ou aceito, se admin),
-- data de entrada, e ao sair limpa papel, "responde a" e o PRO que vinha
-- da empresa. PRO de outra origem fica como está.
create or replace function public.reset_org_consent_on_link()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.organization_id is distinct from old.organization_id and new.organization_id is not null then
    if new.org_role = 'admin' then
      new.org_consent_status := 'accepted';
      new.org_consent_at := now();
    else
      new.org_consent_status := 'pending';
      new.org_consent_at := null;
    end if;
    new.org_joined_at := now();
    new.org_reports_to := null;
  end if;
  if new.organization_id is null then
    new.org_role := null;
    new.org_consent_status := null;
    new.org_consent_at := null;
    new.org_reports_to := null;
    new.org_joined_at := null;
    if old.pro_access_source = 'organization' then
      new.is_pro := false;
      new.plan := 'free';
      new.pro_access_source := null;
      new.pro_expires_at := null;
    end if;
  end if;
  return new;
end;
$function$;

-- ─── 2. Assentos e PRO dos membros ───────────────────────────────────────
alter table public.organizations add column if not exists seats_contracted integer not null default 0;
alter table public.organizations add column if not exists members_pro boolean not null default false;
alter table public.organizations add column if not exists plan_label text;
alter table public.organizations drop constraint if exists organizations_seats_contracted_check;
alter table public.organizations add constraint organizations_seats_contracted_check check (seats_contracted >= 0);
alter table public.organizations drop constraint if exists organizations_plan_label_check;
alter table public.organizations add constraint organizations_plan_label_check
  check (plan_label is null or plan_label = any (array['piloto'::text, 'equipe'::text, 'cooperativa'::text]));

-- O admin da empresa continua podendo renomear a empresa pelo app, mas
-- assentos, PRO, plano, CNPJ e o dono só mudam pelo admin da plataforma.
create or replace function public.guard_organization_plan_fields()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user in ('anon', 'authenticated') and not public.is_platform_admin() then
    if row(new.seats_contracted, new.members_pro, new.plan_label, new.admin_user_id, new.cnpj, new.razao_social)
       is distinct from
       row(old.seats_contracted, old.members_pro, old.plan_label, old.admin_user_id, old.cnpj, old.razao_social) then
      raise exception 'organization plan fields can only be changed by the platform admin'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_guard_organization_plan_fields on public.organizations;
create trigger trg_guard_organization_plan_fields
  before update on public.organizations
  for each row execute function public.guard_organization_plan_fields();

-- Distribui o PRO da empresa pelos assentos. Ordem dos assentos: admins
-- primeiro, depois quem aceitou o aviso antes. Quem já tem PRO de outra
-- origem ocupa assento, mas o PRO dele não é tocado.
create or replace function public.sync_org_member_pro(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_seats int;
  v_on boolean;
begin
  select seats_contracted, members_pro into v_seats, v_on
  from public.organizations where id = p_organization_id;

  if not found then
    return;
  end if;

  with ranked as (
    select p.id,
           row_number() over (
             order by (p.org_role = 'admin') desc, p.org_consent_at nulls last, p.org_joined_at nulls last, p.id
           ) as rn
    from public.profiles p
    where p.organization_id = p_organization_id
      and p.org_consent_status = 'accepted'
  )
  update public.profiles p
  set is_pro = false, plan = 'free', pro_access_source = null, pro_expires_at = null
  where p.organization_id = p_organization_id
    and p.pro_access_source = 'organization'
    and (
      not v_on
      or not exists (select 1 from ranked r where r.id = p.id and r.rn <= v_seats)
    );

  if v_on and v_seats > 0 then
    with ranked as (
      select p.id,
             row_number() over (
               order by (p.org_role = 'admin') desc, p.org_consent_at nulls last, p.org_joined_at nulls last, p.id
             ) as rn
      from public.profiles p
      where p.organization_id = p_organization_id
        and p.org_consent_status = 'accepted'
    )
    update public.profiles p
    set is_pro = true, plan = 'pro', pro_access_source = 'organization', pro_expires_at = null
    from ranked r
    where r.id = p.id
      and r.rn <= v_seats
      and coalesce(p.is_pro, false) = false
      and not (coalesce(p.plan, 'free') = 'pro' and (p.pro_expires_at is null or p.pro_expires_at > now()));
  end if;
end;
$function$;

revoke all on function public.sync_org_member_pro(uuid) from public, anon, authenticated;

-- ─── 3. Registro de entradas, aceites e saídas ───────────────────────────
create table if not exists public.org_membership_events (
  id bigserial primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  event text not null check (event = any (array['entrou'::text, 'aceitou'::text, 'recusou'::text, 'saiu'::text, 'removido'::text, 'papel'::text])),
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists org_membership_events_org_idx on public.org_membership_events (organization_id, created_at desc);

-- Leitura só por funções do servidor.
alter table public.org_membership_events enable row level security;
revoke all on table public.org_membership_events from anon, authenticated;
revoke all on sequence public.org_membership_events_id_seq from anon, authenticated;

-- Depois de cada mudança de vínculo ou de aceite: registra o evento,
-- solta quem respondia a quem saiu, e redistribui o PRO da empresa.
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

revoke all on function public.after_profile_org_change() from public, anon, authenticated;

drop trigger if exists trg_after_profile_org_change on public.profiles;
create trigger trg_after_profile_org_change
  after update of organization_id, org_consent_status on public.profiles
  for each row
  when (pg_trigger_depth() < 1)
  execute function public.after_profile_org_change();

-- ─── 4. Quem vê quem ─────────────────────────────────────────────────────
-- Devolve as pessoas que quem chama pode ver nesta empresa.
--   admin: todos os admins? não; todos os membros e gestores, aviso >= 3
--   gestor: quem responde a ele, direta ou indiretamente, aviso >= 4
-- Quem chama nunca aparece na própria lista.
create or replace function public.org_visible_member_ids(p_organization_id uuid)
returns setof uuid
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_role text;
begin
  select p.org_role into v_role
  from public.profiles p
  where p.id = auth.uid()
    and p.organization_id = p_organization_id
    and p.org_consent_status = 'accepted';

  if v_role = 'admin' then
    return query
      select p.id from public.profiles p
      where p.organization_id = p_organization_id
        and p.org_role in ('membro', 'gestor')
        and p.org_consent_status = 'accepted'
        and coalesce(p.org_consent_version, 0) >= 3
        and p.id <> auth.uid();
  elsif v_role = 'gestor' then
    return query
      with recursive tree as (
        select p.id, 1 as depth
        from public.profiles p
        where p.organization_id = p_organization_id
          and p.org_reports_to = auth.uid()
        union
        select p.id, t.depth + 1
        from public.profiles p
        join tree t on p.org_reports_to = t.id
        where p.organization_id = p_organization_id
          and t.depth < 20
      )
      select p.id from public.profiles p
      join (select distinct id from tree) t on t.id = p.id
      where p.organization_id = p_organization_id
        and p.org_role in ('membro', 'gestor')
        and p.org_consent_status = 'accepted'
        and coalesce(p.org_consent_version, 0) >= 4
        and p.id <> auth.uid();
  end if;
end;
$function$;

revoke all on function public.org_visible_member_ids(uuid) from public, anon, authenticated;

-- Quem chama é admin ou gestor acima desta pessoa?
create or replace function public.is_org_manager_of(p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1
    from public.profiles m
    where m.id = p_member_id
      and m.organization_id is not null
      and p_member_id in (select public.org_visible_member_ids(m.organization_id))
  );
$function$;

revoke all on function public.is_org_manager_of(uuid) from public, anon;
grant execute on function public.is_org_manager_of(uuid) to authenticated;

-- Pode abrir a aba Empresa desta organização?
create or replace function public.can_view_org(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and organization_id = p_organization_id
      and org_role in ('admin', 'gestor')
      and org_consent_status = 'accepted'
  );
$function$;

revoke all on function public.can_view_org(uuid) from public, anon, authenticated;

-- ─── 5. Funções da aba Empresa com o escopo novo ─────────────────────────
create or replace function public.get_org_team_overview(p_organization_id uuid)
returns table(
  member_id uuid,
  first_name text,
  profile_name text,
  onboarding_completed boolean,
  last_assessment_at timestamptz,
  dimension_observation jsonb,
  observation_week integer,
  contacts_count integer,
  contacts_cooling_count integer,
  interactions_count integer,
  interactions_last_30d integer,
  declining_dimensions text[],
  weeks_with_data integer
)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;

  return query
  select
    p.id,
    p.first_name,
    p.profile_name,
    p.onboarding_completed,
    p.last_assessment_at,
    latest.description::jsonb,
    latest.week,
    coalesce(cc.n_contacts, 0)::int,
    coalesce(cc.n_cooling, 0)::int,
    coalesce(ic.n_interactions, 0)::int,
    coalesce(ic.n_last_30d, 0)::int,
    coalesce(decl.dims, array[]::text[]),
    coalesce(wk.n_weeks, 0)::int
  from public.profiles p
  left join lateral (
    select pi.description, pi.week
    from public.plan_insights pi
    where pi.user_id = p.id
      and pi.insight_type = 'dimension_observation'
    order by pi.week desc, pi.created_at desc
    limit 1
  ) latest on true
  left join lateral (
    select count(*) as n_weeks
    from public.plan_insights pi
    where pi.user_id = p.id and pi.insight_type = 'dimension_observation'
  ) wk on true
  left join lateral (
    select
      count(*) as n_contacts,
      count(*) filter (where coalesce(c.last_interaction_at, c.last_interaction) is null or coalesce(c.last_interaction_at, c.last_interaction) < now() - interval '60 days') as n_cooling
    from public.contacts c
    where c.user_id = p.id
  ) cc on true
  left join lateral (
    select
      count(*) as n_interactions,
      count(*) filter (where i.created_at > now() - interval '30 days') as n_last_30d
    from public.interactions i
    where i.user_id = p.id
  ) ic on true
  left join lateral (
    select array_agg(pv.dim) as dims
    from (
      select
        e.key as dim,
        max(e.value->>'state') filter (where mr.rn = 1) as state_latest,
        max(e.value->>'state') filter (where mr.rn = 2) as state_prev
      from (
        select pi.description::jsonb as obs, row_number() over (order by pi.week desc) as rn
        from public.plan_insights pi
        where pi.user_id = p.id and pi.insight_type = 'dimension_observation'
        order by pi.week desc
        limit 2
      ) mr
      cross join lateral jsonb_each(mr.obs) as e(key, value)
      group by e.key
    ) pv
    where pv.state_latest = 'perdendo_intensidade' and pv.state_prev = 'perdendo_intensidade'
  ) decl on true
  where p.id in (select public.org_visible_member_ids(p_organization_id));
end;
$function$;

create or replace function public.get_org_team_trend(p_organization_id uuid, p_weeks integer default 8)
returns table(week integer, pct_evoluindo integer, member_count integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;

  return query
  with visible as (
    select v as id from public.org_visible_member_ids(p_organization_id) v
  ),
  member_weeks as (
    select pi.user_id, pi.week as obs_week, pi.description::jsonb as obs
    from public.plan_insights pi
    join visible vi on vi.id = pi.user_id
    where pi.insight_type = 'dimension_observation'
      and pi.week > (select coalesce(max(pi2.week), 0) from public.plan_insights pi2 where pi2.insight_type = 'dimension_observation') - p_weeks
  ),
  expanded as (
    select mw.obs_week, mw.user_id, (jsonb_each(mw.obs)).value->>'state' as state
    from member_weeks mw
  )
  select
    e.obs_week,
    case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where e.state = 'evoluindo') / count(*))::int end,
    count(distinct e.user_id)::int
  from expanded e
  group by e.obs_week
  having count(distinct e.user_id) >= 3
  order by e.obs_week;
end;
$function$;

create or replace function public.get_org_decline_alerts(p_organization_id uuid)
returns table(dimension text, member_count integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;

  return query
  with visible as (
    select v as id from public.org_visible_member_ids(p_organization_id) v
  ),
  member_recent as (
    select
      pi.user_id,
      pi.week,
      pi.description::jsonb as obs,
      row_number() over (partition by pi.user_id order by pi.week desc) as rn
    from public.plan_insights pi
    join visible vi on vi.id = pi.user_id
    where pi.insight_type = 'dimension_observation'
  ),
  last_two as (
    select * from member_recent where rn <= 2
  ),
  expanded as (
    select lt.user_id, lt.rn, e.key as dim, e.value->>'state' as state
    from last_two lt
    cross join lateral jsonb_each(lt.obs) as e(key, value)
  ),
  pivoted as (
    select
      user_id,
      dim,
      max(state) filter (where rn = 1) as state_latest,
      max(state) filter (where rn = 2) as state_prev
    from expanded
    group by user_id, dim
  )
  select dim, count(*)::int
  from pivoted
  where state_latest = 'perdendo_intensidade' and state_prev = 'perdendo_intensidade'
  group by dim
  order by count(*) desc;
end;
$function$;

create or replace function public.get_org_team_value_rate(p_organization_id uuid)
returns table(member_count integer, interactions_count integer, value_rate integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_members int;
  v_total int;
  v_value int;
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;

  select count(*) into v_members from public.org_visible_member_ids(p_organization_id);

  -- Piso de anonimato: com menos de 3 pessoas o "agregado" identificaria alguém.
  if v_members < 3 then
    return;
  end if;

  select count(*), count(*) filter (where i.value_generated)
  into v_total, v_value
  from public.interactions i
  where i.user_id in (select public.org_visible_member_ids(p_organization_id));

  return query select
    v_members,
    v_total,
    case when v_total > 0 then round(100.0 * v_value / v_total)::int else 0 end;
end;
$function$;

-- Aceitar grava a versão 4 do aviso (a primeira que cita o gestor) e aceita
-- o reaceite de quem estava numa versão anterior.
create or replace function public.respond_to_org_invite(p_accept boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_accept then
    update public.profiles
    set org_consent_status = 'accepted', org_consent_at = now(), org_consent_version = 4
    where id = auth.uid()
      and organization_id is not null
      and (
        org_consent_status = 'pending'
        or (org_consent_status = 'accepted' and coalesce(org_consent_version, 0) < 4)
      );
  else
    perform set_config('conexia.org_exit_reason', 'recusou', true);
    update public.profiles
    set organization_id = null
    where id = auth.uid() and organization_id is not null;
    perform set_config('conexia.org_exit_reason', '', true);
  end if;
end;
$function$;

-- ─── 6. Funções do admin da empresa ──────────────────────────────────────
create or replace function public.is_org_admin(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and organization_id = p_organization_id
      and org_role = 'admin'
  );
$function$;

revoke all on function public.is_org_admin(uuid) from public, anon, authenticated;

-- Equipe para administração: quem aceitou o aviso (nome, papel, a quem
-- responde, se tem o PRO da empresa). Quem ainda não aceitou entra só na
-- contagem de pendentes de get_org_seats.
create or replace function public.get_org_members_admin(p_organization_id uuid)
returns table(
  member_id uuid,
  first_name text,
  org_role text,
  reports_to uuid,
  reports_to_name text,
  joined_at timestamptz,
  consent_version integer,
  has_org_pro boolean
)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_org_admin(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;

  return query
  select
    p.id,
    coalesce(nullif(trim(p.first_name), ''), split_part(coalesce(p.name, ''), ' ', 1)),
    p.org_role,
    p.org_reports_to,
    coalesce(nullif(trim(m.first_name), ''), split_part(coalesce(m.name, ''), ' ', 1)),
    p.org_joined_at,
    coalesce(p.org_consent_version, 0),
    coalesce(p.pro_access_source = 'organization', false)
  from public.profiles p
  left join public.profiles m on m.id = p.org_reports_to
  where p.organization_id = p_organization_id
    and p.org_consent_status = 'accepted'
  order by (p.org_role = 'admin') desc, (p.org_role = 'gestor') desc, p.first_name nulls last;
end;
$function$;

-- Assentos e adesão, para o admin da empresa.
create or replace function public.get_org_seats(p_organization_id uuid)
returns table(
  seats_contracted integer,
  members_pro boolean,
  plan_label text,
  accepted_count integer,
  pending_count integer,
  org_pro_count integer,
  exits_30d integer
)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_org_admin(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;

  return query
  select
    o.seats_contracted,
    o.members_pro,
    o.plan_label,
    (select count(*)::int from public.profiles p where p.organization_id = o.id and p.org_consent_status = 'accepted'),
    (select count(*)::int from public.profiles p where p.organization_id = o.id and p.org_consent_status = 'pending'),
    (select count(*)::int from public.profiles p where p.organization_id = o.id and p.pro_access_source = 'organization'),
    (select count(*)::int from public.org_membership_events e
      where e.organization_id = o.id and e.event in ('saiu', 'removido') and e.created_at > now() - interval '30 days')
  from public.organizations o
  where o.id = p_organization_id;
end;
$function$;

-- Muda o papel de uma pessoa entre membro e gestor. Quem deixa de ser
-- gestor passa a equipe dele para o gestor de cima (ou para ninguém).
create or replace function public.org_set_member_role(p_member_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
  v_old_role text;
  v_up uuid;
begin
  if p_role not in ('membro', 'gestor') then
    raise exception 'invalid_role';
  end if;

  select organization_id, org_role, org_reports_to into v_org, v_old_role, v_up
  from public.profiles
  where id = p_member_id and org_consent_status = 'accepted';

  if v_org is null or not public.is_org_admin(v_org) then
    raise exception 'not authorized for this organization';
  end if;
  if v_old_role = 'admin' then
    raise exception 'cannot_change_admin';
  end if;
  if v_old_role = p_role then
    return;
  end if;

  if v_old_role = 'gestor' and p_role = 'membro' then
    update public.profiles
    set org_reports_to = v_up
    where organization_id = v_org and org_reports_to = p_member_id;
  end if;

  update public.profiles set org_role = p_role where id = p_member_id;

  insert into public.org_membership_events (organization_id, user_id, event, detail)
  values (v_org, p_member_id, 'papel', p_role);
end;
$function$;

-- Define a quem a pessoa responde (um gestor ou admin da mesma empresa),
-- ou ninguém (null). Não deixa formar ciclo.
create or replace function public.org_set_reports_to(p_member_id uuid, p_manager_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
  v_member_role text;
begin
  select organization_id, org_role into v_org, v_member_role
  from public.profiles
  where id = p_member_id and org_consent_status = 'accepted';

  if v_org is null or not public.is_org_admin(v_org) then
    raise exception 'not authorized for this organization';
  end if;
  if v_member_role = 'admin' then
    raise exception 'cannot_change_admin';
  end if;

  if p_manager_id is not null then
    if p_manager_id = p_member_id then
      raise exception 'invalid_manager';
    end if;
    if not exists (
      select 1 from public.profiles
      where id = p_manager_id
        and organization_id = v_org
        and org_role in ('admin', 'gestor')
        and org_consent_status = 'accepted'
    ) then
      raise exception 'invalid_manager';
    end if;
    -- O novo gestor não pode estar abaixo da própria pessoa.
    if exists (
      with recursive tree as (
        select id, 1 as depth from public.profiles
        where organization_id = v_org and org_reports_to = p_member_id
        union
        select p.id, t.depth + 1 from public.profiles p
        join tree t on p.org_reports_to = t.id
        where p.organization_id = v_org and t.depth < 20
      )
      select 1 from tree where id = p_manager_id
    ) then
      raise exception 'reports_cycle';
    end if;
  end if;

  update public.profiles set org_reports_to = p_manager_id where id = p_member_id;
end;
$function$;

-- Tira uma pessoa da empresa. A rede pessoal, as notas e o histórico dela
-- não mudam: ela continua usando o app como pessoa física.
create or replace function public.org_remove_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
  v_role text;
begin
  select organization_id, org_role into v_org, v_role
  from public.profiles where id = p_member_id;

  if v_org is null or not public.is_org_admin(v_org) then
    raise exception 'not authorized for this organization';
  end if;
  if v_role = 'admin' then
    raise exception 'cannot_change_admin';
  end if;

  perform set_config('conexia.org_exit_reason', 'removido', true);
  update public.profiles set organization_id = null where id = p_member_id;
  perform set_config('conexia.org_exit_reason', '', true);
end;
$function$;

-- ─── 7. Funções do admin da plataforma ───────────────────────────────────
-- A criação de empresa sai do alcance de qualquer pessoa logada.
drop function if exists public.create_organization(text, text, text);

create or replace function public.platform_list_organizations()
returns table(
  organization_id uuid,
  name text,
  cnpj text,
  invite_code text,
  admin_email text,
  seats_contracted integer,
  members_pro boolean,
  plan_label text,
  accepted_count integer,
  pending_count integer,
  org_pro_count integer,
  created_at timestamptz
)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    o.id, o.name, o.cnpj, o.invite_code, a.email,
    o.seats_contracted, o.members_pro, o.plan_label,
    (select count(*)::int from public.profiles p where p.organization_id = o.id and p.org_consent_status = 'accepted'),
    (select count(*)::int from public.profiles p where p.organization_id = o.id and p.org_consent_status = 'pending'),
    (select count(*)::int from public.profiles p where p.organization_id = o.id and p.pro_access_source = 'organization'),
    o.created_at
  from public.organizations o
  left join public.profiles a on a.id = o.admin_user_id
  order by o.created_at desc;
end;
$function$;

-- Cria a empresa e põe como admin a pessoa do e-mail informado, que já
-- precisa ter conta e não pode estar em outra empresa.
create or replace function public.platform_create_organization(
  p_name text,
  p_admin_email text,
  p_cnpj text default null,
  p_razao_social text default null,
  p_seats integer default 0,
  p_members_pro boolean default false,
  p_plan_label text default null
)
returns table(organization_id uuid, invite_code text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org_id uuid;
  v_code text;
  v_admin uuid;
  v_name text := trim(coalesce(p_name, ''));
  v_cnpj text := nullif(regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g'), '');
  v_razao text := nullif(trim(coalesce(p_razao_social, '')), '');
  v_label text := nullif(trim(coalesce(p_plan_label, '')), '');
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_name = '' then
    raise exception 'invalid_name';
  end if;
  if v_cnpj is not null and length(v_cnpj) <> 14 then
    raise exception 'invalid_cnpj';
  end if;
  if v_cnpj is not null and exists (select 1 from public.organizations ox where ox.cnpj = v_cnpj) then
    raise exception 'cnpj_already_registered';
  end if;
  if coalesce(p_seats, 0) < 0 then
    raise exception 'invalid_seats';
  end if;

  select pa.id into v_admin
  from public.profiles pa
  where lower(pa.email) = lower(trim(coalesce(p_admin_email, '')))
  order by pa.created_at
  limit 1;

  if v_admin is null then
    raise exception 'admin_not_found';
  end if;
  if exists (select 1 from public.profiles pa where pa.id = v_admin and pa.organization_id is not null) then
    raise exception 'admin_already_in_organization';
  end if;

  insert into public.organizations (name, cnpj, razao_social, admin_user_id, seats_contracted, members_pro, plan_label)
  values (v_name, v_cnpj, v_razao, v_admin, coalesce(p_seats, 0), coalesce(p_members_pro, false), v_label)
  returning id, organizations.invite_code into v_org_id, v_code;

  -- O gatilho de vínculo marca o admin como "aceito"; o gatilho seguinte
  -- registra a entrada e distribui o PRO, se a chave estiver ligada.
  update public.profiles pa
  set organization_id = v_org_id, org_role = 'admin'
  where pa.id = v_admin;

  return query select v_org_id, v_code;
end;
$function$;

create or replace function public.platform_update_organization(
  p_organization_id uuid,
  p_seats integer,
  p_members_pro boolean,
  p_plan_label text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(p_seats, 0) < 0 then
    raise exception 'invalid_seats';
  end if;

  update public.organizations
  set seats_contracted = coalesce(p_seats, 0),
      members_pro = coalesce(p_members_pro, false),
      plan_label = nullif(trim(coalesce(p_plan_label, '')), '')
  where id = p_organization_id;

  if not found then
    raise exception 'organization_not_found';
  end if;

  perform public.sync_org_member_pro(p_organization_id);
end;
$function$;

-- ─── Permissões das funções chamadas pelo app ────────────────────────────
revoke all on function public.get_org_members_admin(uuid) from public, anon;
revoke all on function public.get_org_seats(uuid) from public, anon;
revoke all on function public.org_set_member_role(uuid, text) from public, anon;
revoke all on function public.org_set_reports_to(uuid, uuid) from public, anon;
revoke all on function public.org_remove_member(uuid) from public, anon;
revoke all on function public.platform_list_organizations() from public, anon;
revoke all on function public.platform_create_organization(text, text, text, text, integer, boolean, text) from public, anon;
revoke all on function public.platform_update_organization(uuid, integer, boolean, text) from public, anon;

grant execute on function public.get_org_members_admin(uuid) to authenticated;
grant execute on function public.get_org_seats(uuid) to authenticated;
grant execute on function public.org_set_member_role(uuid, text) to authenticated;
grant execute on function public.org_set_reports_to(uuid, uuid) to authenticated;
grant execute on function public.org_remove_member(uuid) to authenticated;
grant execute on function public.platform_list_organizations() to authenticated;
grant execute on function public.platform_create_organization(text, text, text, text, integer, boolean, text) to authenticated;
grant execute on function public.platform_update_organization(uuid, integer, boolean, text) to authenticated;

commit;
