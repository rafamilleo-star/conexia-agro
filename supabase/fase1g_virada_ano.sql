-- CONÉXIA para empresas — Fase 1g (virada do ano nas leituras semanais)
--
-- As leituras semanais (plan_insights, tipo dimension_observation) guardam
-- o número da semana do ano. Na segunda 04/01/2027 a semana volta a 1, e as
-- funções que ordenavam pelo número passariam a tratar a semana 52 como a
-- mais recente: a lista da equipe, a tendência de 8 semanas, os alertas de
-- queda e a tela Pessoa mostrariam dezembro como se fosse a leitura atual.
--
-- Aqui as quatro funções passam a ordenar pela data da leitura. Nada muda
-- em quem pode ver o quê. Pode ser aplicado antes ou depois do merge do PR
-- (o app não muda de contrato), mas precisa estar no banco antes de 04/01.

begin;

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
    order by pi.created_at desc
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
        select pi.description::jsonb as obs, row_number() over (order by pi.created_at desc) as rn
        from public.plan_insights pi
        where pi.user_id = p.id and pi.insight_type = 'dimension_observation'
        order by pi.created_at desc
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
    -- Janela pelas datas das leituras, não pelo número da semana: na virada
    -- do ano a semana volta a 1 e "maior número" deixa de ser "mais recente".
    select pi.user_id, pi.week as obs_week,
           date_trunc('week', (pi.created_at at time zone 'America/Sao_Paulo'))::date as obs_monday,
           pi.description::jsonb as obs
    from public.plan_insights pi
    join visible vi on vi.id = pi.user_id
    where pi.insight_type = 'dimension_observation'
      and pi.created_at >= (select max(pi2.created_at) from public.plan_insights pi2 join visible v2 on v2.id = pi2.user_id where pi2.insight_type = 'dimension_observation') - make_interval(days => 7 * p_weeks - 3)
  ),
  expanded as (
    select mw.obs_week, mw.obs_monday, mw.user_id, (jsonb_each(mw.obs)).value->>'state' as state
    from member_weeks mw
  )
  select
    max(e.obs_week)::int,
    case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where e.state = 'evoluindo') / count(*))::int end,
    count(distinct e.user_id)::int
  from expanded e
  group by e.obs_monday
  having count(distinct e.user_id) >= 3
  order by e.obs_monday;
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
      row_number() over (partition by pi.user_id order by pi.created_at desc) as rn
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

create or replace function public.get_member_detail(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid;
  v_profile public.profiles%rowtype;
  v_weeks jsonb;
  v_activity jsonb;
  v_plan jsonb;
  v_manager text;
begin
  select * into v_profile from public.profiles where id = p_member_id;
  v_org := v_profile.organization_id;

  if v_org is null
     or not public.can_view_org(v_org)
     or p_member_id not in (select public.org_visible_member_ids(v_org)) then
    raise exception 'not authorized for this member';
  end if;

  insert into public.org_access_log (organization_id, viewer_id, subject_id, scope)
  values (v_org, auth.uid(), p_member_id, 'pessoa');

  -- Últimas 8 leituras semanais, só o estado de cada dimensão.
  select coalesce(jsonb_agg(jsonb_build_object('week', w.week, 'states', w.states) order by w.created_at), '[]'::jsonb)
  into v_weeks
  from (
    select distinct on (date_trunc('week', (pi.created_at at time zone 'America/Sao_Paulo')))
      pi.week,
      pi.created_at,
      (select jsonb_object_agg(e.key, e.value->>'state') from jsonb_each(pi.description::jsonb) e) as states
    from public.plan_insights pi
    where pi.user_id = p_member_id and pi.insight_type = 'dimension_observation'
    order by date_trunc('week', (pi.created_at at time zone 'America/Sao_Paulo')) desc, pi.created_at desc
    limit 8
  ) w;

  -- Interações e dias com registro em cada uma das últimas 8 semanas
  -- (semana 0 = os últimos 7 dias).
  select coalesce(jsonb_agg(jsonb_build_object('weeks_ago', s.n, 'interactions', s.total, 'active_days', s.dias) order by s.n desc), '[]'::jsonb)
  into v_activity
  from (
    select g.n,
           count(i.id)::int as total,
           count(distinct (i.created_at at time zone 'America/Sao_Paulo')::date)::int as dias
    from generate_series(0, 7) g(n)
    left join public.interactions i
      on i.user_id = p_member_id
     and i.created_at > now() - make_interval(days => 7 * (g.n + 1))
     and i.created_at <= now() - make_interval(days => 7 * g.n)
    group by g.n
  ) s;

  -- Plano de 4 semanas: só com o aviso versão 5, o primeiro que o cita.
  if coalesce(v_profile.org_consent_version, 0) >= 5 then
    select jsonb_build_object(
      'current_week', least(4, greatest(1, ceil(extract(epoch from (now() - coalesce(v_profile.last_assessment_at, v_profile.created_at))) / 604800.0)::int)),
      'started', v_profile.last_assessment_at is not null,
      'steps_by_week', coalesce((
        select jsonb_object_agg(x.week::text, x.n)
        from (
          select psc.week, count(*)::int as n
          from public.plan_step_completion psc
          where psc.user_id = p_member_id and psc.phase = 1 and psc.step_number >= 0
          group by psc.week
        ) x
      ), '{}'::jsonb),
      'metas_by_week', coalesce((
        select jsonb_agg(distinct psc.week)
        from public.plan_step_completion psc
        where psc.user_id = p_member_id and psc.phase = 1 and psc.step_number = -1
      ), '[]'::jsonb)
    ) into v_plan;
  end if;

  select coalesce(nullif(trim(m.first_name), ''), split_part(coalesce(m.name, ''), ' ', 1))
  into v_manager
  from public.profiles m where m.id = v_profile.org_reports_to;

  return jsonb_build_object(
    'member_id', v_profile.id,
    'first_name', coalesce(nullif(trim(v_profile.first_name), ''), split_part(coalesce(v_profile.name, ''), ' ', 1)),
    'profile_name', v_profile.profile_name,
    'org_role', v_profile.org_role,
    'reports_to_name', v_manager,
    'onboarding_completed', coalesce(v_profile.onboarding_completed, false),
    'consent_version', coalesce(v_profile.org_consent_version, 0),
    'weeks', v_weeks,
    'activity', v_activity,
    'plan', v_plan
  );
end;
$function$;

commit;
