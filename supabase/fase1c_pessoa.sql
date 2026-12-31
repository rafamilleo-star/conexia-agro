-- CONÉXIA para empresas — Fase 1c (tela Pessoa e "O que minha empresa vê")
--
-- Aplicar depois da 1b e antes do merge do PR que traz as duas telas.
--
-- 1. org_access_log: cada vez que o admin ou o gestor abre a página de uma
--    pessoa, fica registrado quem abriu e quando. A própria pessoa lê o
--    histórico dela; ninguém mais lê a tabela.
-- 2. get_member_detail: a página da pessoa para quem pode vê-la. Devolve
--    só estados (sem a evidência numérica de cada dimensão), contagens por
--    semana e, para quem aceitou o aviso versão 5, o andamento do plano de
--    4 semanas. Grava o acesso.
-- 3. get_my_org_visibility: para a própria pessoa, quem na empresa pode ver
--    os dados dela, o que cada um vê e o histórico de aberturas.
-- 4. Aviso versão 5: cita o plano de 4 semanas, as contas da empresa
--    (quando a pessoa marcar uma) e o registro de aberturas.

begin;

create table if not exists public.org_access_log (
  id bigserial primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  subject_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null default 'pessoa',
  created_at timestamptz not null default now()
);
create index if not exists org_access_log_subject_idx on public.org_access_log (subject_id, created_at desc);
alter table public.org_access_log enable row level security;
revoke all on table public.org_access_log from anon, authenticated;
revoke all on sequence public.org_access_log_id_seq from anon, authenticated;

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
  select coalesce(jsonb_agg(jsonb_build_object('week', w.week, 'states', w.states) order by w.week), '[]'::jsonb)
  into v_weeks
  from (
    select distinct on (pi.week)
      pi.week,
      (select jsonb_object_agg(e.key, e.value->>'state') from jsonb_each(pi.description::jsonb) e) as states
    from public.plan_insights pi
    where pi.user_id = p_member_id and pi.insight_type = 'dimension_observation'
    order by pi.week desc, pi.created_at desc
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

-- Para a própria pessoa: quem pode ver, e o histórico de aberturas.
create or replace function public.get_my_org_visibility()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me public.profiles%rowtype;
  v_org_name text;
  v_viewers jsonb;
  v_log jsonb;
begin
  select * into v_me from public.profiles where id = auth.uid();
  if v_me.organization_id is null then
    return null;
  end if;

  select name into v_org_name from public.organizations where id = v_me.organization_id;

  -- Quem pode ver: os admins (se o aviso aceito for 3 ou mais) e a cadeia
  -- de gestores acima da pessoa (se for 4 ou mais).
  with recursive chain as (
    select m.id, m.org_reports_to, 1 as depth
    from public.profiles m
    where m.id = v_me.org_reports_to and m.organization_id = v_me.organization_id
    union
    select m.id, m.org_reports_to, c.depth + 1
    from public.profiles m
    join chain c on m.id = c.org_reports_to
    where m.organization_id = v_me.organization_id and c.depth < 20
  ),
  viewers as (
    select p.id, p.first_name, p.name, p.org_role
    from public.profiles p
    where p.organization_id = v_me.organization_id
      and p.org_role = 'admin'
      and p.id <> v_me.id
      and v_me.org_consent_status = 'accepted'
      and coalesce(v_me.org_consent_version, 0) >= 3
    union
    select p.id, p.first_name, p.name, p.org_role
    from public.profiles p
    join chain c on c.id = p.id
    where p.org_role = 'gestor'
      and p.org_consent_status = 'accepted'
      and v_me.org_consent_status = 'accepted'
      and coalesce(v_me.org_consent_version, 0) >= 4
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'first_name', coalesce(nullif(trim(first_name), ''), split_part(coalesce(name, ''), ' ', 1)),
           'org_role', org_role)
         order by (org_role = 'admin') desc, first_name), '[]'::jsonb)
  into v_viewers
  from viewers;

  select coalesce(jsonb_agg(jsonb_build_object(
           'viewer', coalesce(nullif(trim(p.first_name), ''), split_part(coalesce(p.name, ''), ' ', 1), 'Alguém que saiu da empresa'),
           'scope', l.scope,
           'at', l.created_at)
         order by l.created_at desc), '[]'::jsonb)
  into v_log
  from (
    select * from public.org_access_log
    where subject_id = v_me.id and organization_id = v_me.organization_id
    order by created_at desc
    limit 50
  ) l
  left join public.profiles p on p.id = l.viewer_id;

  return jsonb_build_object(
    'organization_name', v_org_name,
    'org_role', v_me.org_role,
    'consent_status', v_me.org_consent_status,
    'consent_version', coalesce(v_me.org_consent_version, 0),
    'viewers', v_viewers,
    'access_log', v_log
  );
end;
$function$;

-- Aceitar grava a versão 5 e aceita o reaceite de quem estava em versão anterior.
create or replace function public.respond_to_org_invite(p_accept boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_accept then
    update public.profiles
    set org_consent_status = 'accepted', org_consent_at = now(), org_consent_version = 5
    where id = auth.uid()
      and organization_id is not null
      and (
        org_consent_status = 'pending'
        or (org_consent_status = 'accepted' and coalesce(org_consent_version, 0) < 5)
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

revoke all on function public.get_member_detail(uuid) from public, anon;
revoke all on function public.get_my_org_visibility() from public, anon;
grant execute on function public.get_member_detail(uuid) to authenticated;
grant execute on function public.get_my_org_visibility() to authenticated;

commit;
