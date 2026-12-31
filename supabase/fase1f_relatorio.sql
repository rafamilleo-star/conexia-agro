-- CONÉXIA para empresas — Fase 1f (relatório mensal para a diretoria)
--
-- Aplicar depois da 1e e antes do merge do PR que traz o relatório.
-- Só o admin da empresa. Devolve, mês a mês desde a criação da empresa
-- (até 12 meses), apenas números somados da equipe toda: nenhum nome,
-- nenhuma conta, nenhuma pessoa.

begin;

create or replace function public.get_org_monthly_report(p_organization_id uuid)
returns table(
  month date,
  people_in_org integer,
  people_active integer,
  interactions integer,
  accounts_total integer,
  accounts_touched integer,
  pct_evoluindo integer
)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_start date;
begin
  if not public.is_org_admin(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;

  select date_trunc('month', (created_at at time zone 'America/Sao_Paulo'))::date into v_start
  from public.organizations where id = p_organization_id;
  v_start := greatest(v_start, (date_trunc('month', (now() at time zone 'America/Sao_Paulo')) - interval '11 months')::date);

  return query
  with meses as (
    select gs::date as m
    from generate_series(v_start, date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date, interval '1 month') gs
  ),
  equipe as (
    -- Quem está hoje na empresa e aceitou o aviso (admin vê a partir do v3).
    select x as id from public.org_visible_member_ids(p_organization_id) x
  ),
  i as (
    select date_trunc('month', (it.created_at at time zone 'America/Sao_Paulo'))::date as m, it.user_id, it.contact_id
    from public.interactions it
    where it.user_id in (select id from equipe)
      and it.created_at >= (v_start::timestamp at time zone 'America/Sao_Paulo')
  ),
  obs as (
    -- Estados semanais da equipe, agrupados pelo mês da leitura.
    select date_trunc('month', (pi.created_at at time zone 'America/Sao_Paulo'))::date as m, pi.user_id,
           (jsonb_each(pi.description::jsonb)).value->>'state' as state
    from public.plan_insights pi
    where pi.user_id in (select id from equipe)
      and pi.insight_type = 'dimension_observation'
      and pi.created_at >= (v_start::timestamp at time zone 'America/Sao_Paulo')
  )
  select
    me.m,
    (select count(*)::int from public.profiles p
      where p.id in (select id from equipe)
        and coalesce(p.org_joined_at, p.org_consent_at) < ((me.m + interval '1 month')::timestamp at time zone 'America/Sao_Paulo')),
    (select count(distinct i.user_id)::int from i where i.m = me.m),
    (select count(*)::int from i where i.m = me.m),
    (select count(*)::int from public.org_accounts a
      where a.organization_id = p_organization_id
        and a.created_at < ((me.m + interval '1 month')::timestamp at time zone 'America/Sao_Paulo')
        and (a.archived_at is null or a.archived_at >= ((me.m + interval '1 month')::timestamp at time zone 'America/Sao_Paulo'))),
    (select count(distinct c.org_account_id)::int from i join public.contacts c on c.id = i.contact_id
      where i.m = me.m and c.org_account_id is not null),
    (select case when count(distinct o.user_id) >= 3 and count(*) > 0
                 then round(100.0 * count(*) filter (where o.state = 'evoluindo') / count(*))::int end
       from obs o where o.m = me.m)
  from meses me
  order by me.m;
end;
$function$;

revoke all on function public.get_org_monthly_report(uuid) from public, anon;
grant execute on function public.get_org_monthly_report(uuid) to authenticated;

commit;
