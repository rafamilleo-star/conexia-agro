-- Fase 1k: o mapa de calor do painel passa a ser por semana.
-- O aviso que cada pessoa aceitou diz que o gestor vê quantas interações
-- cada uma registra por semana. A versão anterior (fase 1j) devolvia a
-- contagem de cada pessoa dia a dia, o que ia além do aviso. Agora:
--   person_weeks: contagem por pessoa, em 8 semanas (a mais recente termina agora);
--   team_daily:   contagem por dia nos últimos 28 dias, só da equipe somada
--                 e só com 3 pessoas ou mais no escopo, para não revelar ninguém.
-- O campo daily (por pessoa e por dia) deixa de existir. O resto (weeks,
-- people) fica igual.

begin;


create or replace function public.get_org_panel_series(p_organization_id uuid, p_weeks integer default 12)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_admin boolean;
  v_weeks int := least(greatest(coalesce(p_weeks, 12), 4), 26);
  v_result jsonb;
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;
  v_admin := public.is_org_admin(p_organization_id);

  with visible as (
    select x as id from public.org_visible_member_ids(p_organization_id) x
  ),
  scope as (
    select a.id, a.created_at
    from public.org_accounts a
    where a.organization_id = p_organization_id
      and a.archived_at is null
      and (
        v_admin
        or a.owner_id is null
        or a.owner_id = auth.uid()
        or a.owner_id in (select id from visible)
      )
  ),
  acc_i as (
    select c.org_account_id as account_id, i.created_at
    from public.interactions i
    join public.contacts c on c.id = i.contact_id
    where c.org_account_id in (select id from scope)
  ),
  pts as (
    select g as k, now() - make_interval(days => 7 * g) as t
    from generate_series(v_weeks - 1, 0, -1) g
  ),
  wk as (
    select
      p.k, p.t,
      (select count(*) from scope s where s.created_at <= p.t)::int as accounts,
      (select count(*) from scope s
        where s.created_at <= p.t
          and exists (select 1 from acc_i ai where ai.account_id = s.id and ai.created_at <= p.t and ai.created_at > p.t - interval '30 days'))::int as covered,
      (select count(*) from scope s
        where s.created_at <= p.t
          and not exists (select 1 from acc_i ai where ai.account_id = s.id and ai.created_at <= p.t and ai.created_at > p.t - interval '60 days'))::int as cooling,
      (select count(distinct i.user_id) from public.interactions i
        where i.user_id in (select id from visible) and i.created_at <= p.t and i.created_at > p.t - interval '7 days')::int as active_people,
      (select count(*) from public.interactions i
        where i.user_id in (select id from visible) and i.created_at <= p.t and i.created_at > p.t - interval '7 days')::int as interactions
    from pts p
  ),
  -- Registros por pessoa e por semana (8 semanas), como o aviso promete.
  pw as (
    select v.id as member_id, g as k,
      (select count(*) from public.interactions i
        where i.user_id = v.id
          and i.created_at <= now() - make_interval(days => 7 * g)
          and i.created_at > now() - make_interval(days => 7 * (g + 1)))::int as n
    from visible v
    cross join generate_series(0, 7) g
  ),
  -- Dia a dia só da equipe somada, e só com 3 pessoas ou mais.
  td as (
    select (i.created_at at time zone 'America/Sao_Paulo')::date as day, count(*)::int as n
    from public.interactions i
    where i.user_id in (select id from visible)
      and i.created_at > now() - interval '28 days'
      and (select count(*) from visible) >= 3
    group by 1
  )
  select jsonb_build_object(
    'people', (select count(*) from visible),
    'weeks', coalesce((select jsonb_agg(jsonb_build_object(
        'week_end', (wk.t at time zone 'America/Sao_Paulo')::date,
        'accounts', wk.accounts, 'covered', wk.covered, 'cooling', wk.cooling,
        'active_people', wk.active_people, 'interactions', wk.interactions
      ) order by wk.k desc) from wk), '[]'::jsonb),
    'person_weeks', coalesce((select jsonb_agg(jsonb_build_object(
        'member_id', pw.member_id,
        'week_end', ((now() - make_interval(days => 7 * pw.k)) at time zone 'America/Sao_Paulo')::date,
        'n', pw.n
      ) order by pw.member_id, pw.k desc) from pw), '[]'::jsonb),
    'team_daily', coalesce((select jsonb_agg(jsonb_build_object('day', td.day, 'n', td.n) order by td.day) from td), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_org_panel_series(uuid, integer) from public, anon;
grant execute on function public.get_org_panel_series(uuid, integer) to authenticated;

commit;
