-- CONÉXIA para empresas — Fase 0 (arrumar a base)
--
-- Aplicar ANTES do merge do PR que traz as mudanças do App.jsx, para o modal
-- de reaceite (aviso versão 3) já encontrar a função nova no banco.
--
-- 1. Remove a estrutura antiga de "times" (teams, team_members,
--    visibility_settings, cross_team_interactions e get_corporate_network):
--    vazia em 31/12/2026, sem uso no código e com regras de acesso frouxas
--    (qualquer pessoa podia criar um time e incluir qualquer usuário).
-- 2. Remove get_org_contact_coverage: sem uso no app e devolvia cidade e
--    cultura dos contatos PESSOAIS de cada membro.
-- 3. get_org_team_overview deixa de devolver a taxa de valor por pessoa
--    (o aviso ao membro não a mencionava) e passa a exigir o aviso versão 3.
-- 4. Nova get_org_team_value_rate: taxa de valor só da equipe somada, com
--    piso de 3 pessoas.
-- 5. respond_to_org_invite grava a versão 3 e aceita o reaceite de quem já
--    estava na organização com o aviso antigo.
-- 6. get_org_team_trend e get_org_decline_alerts passam a exigir a versão 3.

begin;

-- 1. Estrutura antiga de times
drop function if exists public.get_corporate_network(uuid);
drop table if exists public.cross_team_interactions;
drop table if exists public.visibility_settings;
drop table if exists public.team_members;
drop table if exists public.teams;

-- 2. Cobertura por contatos pessoais
drop function if exists public.get_org_contact_coverage(uuid);

-- 3. Visão da equipe sem taxa de valor por pessoa
drop function if exists public.get_org_team_overview(uuid);
create function public.get_org_team_overview(p_organization_id uuid)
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
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and organization_id = p_organization_id
      and org_role = 'admin'
  ) then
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
  where p.organization_id = p_organization_id
    and p.org_role = 'membro'
    and p.org_consent_status = 'accepted'
    and coalesce(p.org_consent_version, 0) >= 3;
end;
$function$;

revoke all on function public.get_org_team_overview(uuid) from public, anon;
grant execute on function public.get_org_team_overview(uuid) to authenticated, service_role;

-- 4. Taxa de valor só no agregado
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
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and organization_id = p_organization_id
      and org_role = 'admin'
  ) then
    raise exception 'not authorized for this organization';
  end if;

  select count(*) into v_members
  from public.profiles p
  where p.organization_id = p_organization_id
    and p.org_role = 'membro'
    and p.org_consent_status = 'accepted'
    and coalesce(p.org_consent_version, 0) >= 3;

  -- Piso de anonimato: com menos de 3 pessoas o "agregado" identificaria alguém.
  if v_members < 3 then
    return;
  end if;

  select count(*), count(*) filter (where i.value_generated)
  into v_total, v_value
  from public.interactions i
  join public.profiles p on p.id = i.user_id
  where p.organization_id = p_organization_id
    and p.org_role = 'membro'
    and p.org_consent_status = 'accepted'
    and coalesce(p.org_consent_version, 0) >= 3;

  return query select
    v_members,
    v_total,
    case when v_total > 0 then round(100.0 * v_value / v_total)::int else 0 end;
end;
$function$;

revoke all on function public.get_org_team_value_rate(uuid) from public, anon;
grant execute on function public.get_org_team_value_rate(uuid) to authenticated, service_role;

-- 5. Aceite e reaceite do aviso versão 3
create or replace function public.respond_to_org_invite(p_accept boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_accept then
    update public.profiles
    set org_consent_status = 'accepted', org_consent_at = now(), org_consent_version = 3
    where id = auth.uid()
      and organization_id is not null
      and (
        org_consent_status = 'pending'
        or (org_consent_status = 'accepted' and coalesce(org_consent_version, 0) < 3)
      );
  else
    update public.profiles
    set organization_id = null
    where id = auth.uid() and organization_id is not null;
  end if;
end;
$function$;

-- 6. Tendência e alertas também só com o aviso versão 3
create or replace function public.get_org_team_trend(p_organization_id uuid, p_weeks integer default 8)
returns table(week integer, pct_evoluindo integer, member_count integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and organization_id = p_organization_id
      and org_role = 'admin'
  ) then
    raise exception 'not authorized for this organization';
  end if;

  return query
  with member_weeks as (
    select pi.user_id, pi.week as obs_week, pi.description::jsonb as obs
    from public.plan_insights pi
    join public.profiles p on p.id = pi.user_id
    where p.organization_id = p_organization_id
      and p.org_role = 'membro'
      and p.org_consent_status = 'accepted'
      and coalesce(p.org_consent_version, 0) >= 3
      and pi.insight_type = 'dimension_observation'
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
  if not exists (
    select 1 from public.profiles
    where id = auth.uid()
      and organization_id = p_organization_id
      and org_role = 'admin'
  ) then
    raise exception 'not authorized for this organization';
  end if;

  return query
  with member_recent as (
    select
      pi.user_id,
      pi.week,
      pi.description::jsonb as obs,
      row_number() over (partition by pi.user_id order by pi.week desc) as rn
    from public.plan_insights pi
    join public.profiles p on p.id = pi.user_id
    where p.organization_id = p_organization_id
      and p.org_role = 'membro'
      and p.org_consent_status = 'accepted'
      and coalesce(p.org_consent_version, 0) >= 3
      and pi.insight_type = 'dimension_observation'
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

commit;
