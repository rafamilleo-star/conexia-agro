-- CONÉXIA para empresas — Fase 1b (ritmo da equipe)
--
-- Aplicar depois da fase 1a e antes do merge do PR que traz a lista por
-- atenção. Devolve, para cada pessoa que quem chama pode ver (admin: a
-- empresa toda; gestor: a própria equipe), só contagens do próprio ritmo de
-- registro: interações nos últimos 7 dias e em quantos dias houve registro.
-- Nenhum contato, texto ou nome de contato sai daqui.

begin;

create or replace function public.get_org_team_activity(p_organization_id uuid)
returns table(
  member_id uuid,
  interactions_7d integer,
  active_days_7d integer,
  active_days_28d integer,
  last_activity_on date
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
    v.id,
    count(i.id) filter (where i.created_at > now() - interval '7 days')::int,
    count(distinct (i.created_at at time zone 'America/Sao_Paulo')::date) filter (where i.created_at > now() - interval '7 days')::int,
    count(distinct (i.created_at at time zone 'America/Sao_Paulo')::date) filter (where i.created_at > now() - interval '28 days')::int,
    max((i.created_at at time zone 'America/Sao_Paulo')::date)
  from (select x as id from public.org_visible_member_ids(p_organization_id) x) v
  left join public.interactions i on i.user_id = v.id
  group by v.id;
end;
$function$;

revoke all on function public.get_org_team_activity(uuid) from public, anon;
grant execute on function public.get_org_team_activity(uuid) to authenticated;

commit;
