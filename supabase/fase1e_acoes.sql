-- CONÉXIA para empresas — Fase 1e (ações do gestor)
--
-- Aplicar depois da 1d e antes do merge do PR que traz as ações.
-- Nada aqui amplia o que o gestor vê: são ações sobre o que ele já vê, e
-- a pessoa enxerga tudo o que é feito sobre ela.
--
-- 1. Pauta da conversa individual (1:1), compartilhada: o gestor monta até
--    3 pontos, a pessoa vê antes e pode acrescentar 1, e os combinados ficam
--    salvos para os dois.
-- 2. Reconhecimento: o gestor reconhece uma evolução; a pessoa recebe no app.
-- 3. Foco da semana: o gestor escolhe uma dimensão, que aparece como missão
--    opcional para a equipe dele; ele vê só quantas pessoas cumpriram.
-- 4. Meta de cobertura combinada com cada pessoa (por exemplo, 80% das
--    contas da empresa dela com interação em 30 dias).

begin;

-- ─── Tabelas (todas lidas só por funções) ────────────────────────────────
create table if not exists public.org_one_on_ones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  manager_id uuid references public.profiles(id) on delete set null,
  member_id uuid not null references public.profiles(id) on delete cascade,
  scheduled_for date,
  points text[] not null default '{}',
  member_point text check (member_point is null or length(member_point) <= 280),
  agreements text check (agreements is null or length(agreements) <= 2000),
  status text not null default 'aberta' check (status = any (array['aberta'::text, 'concluida'::text])),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists org_one_on_ones_member_idx on public.org_one_on_ones (member_id, created_at desc);

create table if not exists public.org_recognitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  from_id uuid references public.profiles(id) on delete set null,
  to_id uuid not null references public.profiles(id) on delete cascade,
  dimension text,
  message text not null check (length(message) between 1 and 280),
  seen_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists org_recognitions_to_idx on public.org_recognitions (to_id, created_at desc);

create table if not exists public.org_weekly_focus (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  manager_id uuid references public.profiles(id) on delete cascade,
  dimension text not null,
  message text check (message is null or length(message) <= 280),
  week_start date not null,
  created_at timestamptz not null default now(),
  unique (manager_id, week_start)
);

create table if not exists public.org_focus_checkins (
  focus_id uuid not null references public.org_weekly_focus(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (focus_id, user_id)
);

create table if not exists public.org_coverage_goals (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  set_by uuid references public.profiles(id) on delete set null,
  target_pct integer not null check (target_pct between 1 and 100),
  window_days integer not null default 30 check (window_days between 7 and 120),
  updated_at timestamptz not null default now()
);

alter table public.org_one_on_ones enable row level security;
alter table public.org_recognitions enable row level security;
alter table public.org_weekly_focus enable row level security;
alter table public.org_focus_checkins enable row level security;
alter table public.org_coverage_goals enable row level security;
revoke all on table public.org_one_on_ones, public.org_recognitions, public.org_weekly_focus,
  public.org_focus_checkins, public.org_coverage_goals from anon, authenticated;

-- Quem sai da empresa leva consigo o que é dele: pautas, reconhecimentos e
-- meta daquela empresa somem do lado dela.
create or replace function public.cleanup_org_actions_on_exit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if old.organization_id is not null and new.organization_id is distinct from old.organization_id then
    delete from public.org_coverage_goals where member_id = new.id and organization_id = old.organization_id;
    delete from public.org_one_on_ones where member_id = new.id and organization_id = old.organization_id;
    delete from public.org_recognitions where to_id = new.id and organization_id = old.organization_id;
  end if;
  return null;
end;
$function$;

revoke all on function public.cleanup_org_actions_on_exit() from public, anon, authenticated;
drop trigger if exists trg_cleanup_org_actions_on_exit on public.profiles;
create trigger trg_cleanup_org_actions_on_exit
  after update of organization_id on public.profiles
  for each row execute function public.cleanup_org_actions_on_exit();

create or replace function public.org_first_name(p_id uuid)
returns text
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(nullif(trim(first_name), ''), split_part(coalesce(name, ''), ' ', 1))
  from public.profiles where id = p_id;
$function$;
revoke all on function public.org_first_name(uuid) from public, anon, authenticated;

-- ─── 1. Pauta do 1:1 ─────────────────────────────────────────────────────
create or replace function public.create_one_on_one(p_member_id uuid, p_scheduled_for date, p_points text[])
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
  v_points text[];
begin
  if not public.is_org_manager_of(p_member_id) then
    raise exception 'not authorized for this member';
  end if;
  select coalesce(array_agg(left(trim(x), 280)), '{}') into v_points
  from (select x from unnest(coalesce(p_points, '{}')) x where trim(x) <> '' limit 3) t;

  insert into public.org_one_on_ones (organization_id, manager_id, member_id, scheduled_for, points)
  select organization_id, auth.uid(), p_member_id, p_scheduled_for, v_points
  from public.profiles where id = p_member_id
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.update_one_on_one(p_id uuid, p_points text[], p_agreements text, p_done boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_member uuid;
  v_points text[];
begin
  select member_id into v_member from public.org_one_on_ones where id = p_id;
  if v_member is null or not public.is_org_manager_of(v_member) then
    raise exception 'not authorized for this member';
  end if;
  select coalesce(array_agg(left(trim(x), 280)), '{}') into v_points
  from (select x from unnest(coalesce(p_points, '{}')) x where trim(x) <> '' limit 3) t;

  update public.org_one_on_ones
  set points = v_points,
      agreements = nullif(left(trim(coalesce(p_agreements, '')), 2000), ''),
      status = case when p_done then 'concluida' else 'aberta' end,
      updated_at = now()
  where id = p_id;
end;
$function$;

-- A pessoa acrescenta (ou troca) o ponto dela numa pauta aberta.
create or replace function public.set_one_on_one_member_point(p_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.org_one_on_ones
  set member_point = nullif(left(trim(coalesce(p_text, '')), 280), ''), updated_at = now()
  where id = p_id and member_id = auth.uid() and status = 'aberta';
  if not found then
    raise exception 'not authorized for this agenda';
  end if;
end;
$function$;

-- Pautas de uma pessoa, para quem a gerencia.
create or replace function public.get_member_one_on_ones(p_member_id uuid)
returns table(id uuid, manager_name text, scheduled_for date, points text[], member_point text, agreements text, status text, updated_at timestamptz)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_org_manager_of(p_member_id) then
    raise exception 'not authorized for this member';
  end if;
  return query
  select o.id, public.org_first_name(o.manager_id), o.scheduled_for, o.points, o.member_point, o.agreements, o.status, o.updated_at
  from public.org_one_on_ones o
  join public.profiles m on m.id = o.member_id and m.organization_id = o.organization_id
  where o.member_id = p_member_id
  order by o.created_at desc
  limit 10;
end;
$function$;

-- As pautas da própria pessoa.
create or replace function public.get_my_one_on_ones()
returns table(id uuid, manager_name text, scheduled_for date, points text[], member_point text, agreements text, status text, updated_at timestamptz)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  return query
  select o.id, public.org_first_name(o.manager_id), o.scheduled_for, o.points, o.member_point, o.agreements, o.status, o.updated_at
  from public.org_one_on_ones o
  join public.profiles me on me.id = auth.uid() and me.organization_id = o.organization_id
  where o.member_id = auth.uid()
  order by (o.status = 'aberta') desc, o.created_at desc
  limit 10;
end;
$function$;

-- ─── 2. Reconhecimento ───────────────────────────────────────────────────
create or replace function public.give_recognition(p_member_id uuid, p_dimension text, p_message text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
begin
  if not public.is_org_manager_of(p_member_id) then
    raise exception 'not authorized for this member';
  end if;
  if trim(coalesce(p_message, '')) = '' then
    raise exception 'invalid_message';
  end if;
  insert into public.org_recognitions (organization_id, from_id, to_id, dimension, message)
  select organization_id, auth.uid(), p_member_id, nullif(p_dimension, ''), left(trim(p_message), 280)
  from public.profiles where id = p_member_id
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.get_my_recognitions()
returns table(id uuid, from_name text, dimension text, message text, seen_at timestamptz, created_at timestamptz)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  return query
  select r.id, public.org_first_name(r.from_id), r.dimension, r.message, r.seen_at, r.created_at
  from public.org_recognitions r
  join public.profiles me on me.id = auth.uid() and me.organization_id = r.organization_id
  where r.to_id = auth.uid()
  order by r.created_at desc
  limit 20;
end;
$function$;

create or replace function public.mark_my_recognitions_seen()
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.org_recognitions set seen_at = now() where to_id = auth.uid() and seen_at is null;
$function$;

create or replace function public.get_member_recognitions(p_member_id uuid)
returns table(id uuid, from_name text, dimension text, message text, seen_at timestamptz, created_at timestamptz)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_org_manager_of(p_member_id) then
    raise exception 'not authorized for this member';
  end if;
  return query
  select r.id, public.org_first_name(r.from_id), r.dimension, r.message, r.seen_at, r.created_at
  from public.org_recognitions r
  join public.profiles m on m.id = r.to_id and m.organization_id = r.organization_id
  where r.to_id = p_member_id
  order by r.created_at desc
  limit 10;
end;
$function$;

-- ─── 3. Foco da semana ───────────────────────────────────────────────────
-- A semana começa na segunda-feira, no horário de Brasília.
create or replace function public.org_current_week_start()
returns date
language sql
stable
as $function$
  select date_trunc('week', (now() at time zone 'America/Sao_Paulo'))::date;
$function$;

create or replace function public.set_weekly_focus(p_organization_id uuid, p_dimension text, p_message text)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;
  if p_dimension not in ('intencao_estrategica', 'escuta_relacional', 'presenca_mercado', 'reciprocidade_ativa', 'ritual_consistencia', 'confianca_autentica') then
    raise exception 'invalid_dimension';
  end if;
  insert into public.org_weekly_focus (organization_id, manager_id, dimension, message, week_start)
  values (p_organization_id, auth.uid(), p_dimension, nullif(left(trim(coalesce(p_message, '')), 280), ''), public.org_current_week_start())
  on conflict (manager_id, week_start) do update
    set dimension = excluded.dimension, message = excluded.message, created_at = now()
  returning id into v_id;
  -- Quem já tinha cumprido um foco anterior desta semana começa de novo.
  delete from public.org_focus_checkins c
  where c.focus_id = v_id
    and c.created_at < (select f.created_at from public.org_weekly_focus f where f.id = v_id);
  return v_id;
end;
$function$;

-- O foco desta semana do próprio gestor, com quantas pessoas da equipe dele
-- cumpriram (só a contagem).
create or replace function public.get_weekly_focus_status(p_organization_id uuid)
returns table(focus_id uuid, dimension text, message text, week_start date, team_size integer, done_count integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.can_view_org(p_organization_id) then
    raise exception 'not authorized for this organization';
  end if;
  -- Com menos de 3 pessoas na equipe, a contagem apontaria quem cumpriu:
  -- nesse caso done_count volta vazio.
  return query
  select f.id, f.dimension, f.message, f.week_start, t.n,
         case when t.n >= 3 then (
           select count(*)::int from public.org_focus_checkins c
           where c.focus_id = f.id and c.user_id in (select public.org_visible_member_ids(p_organization_id))
         ) else null end
  from public.org_weekly_focus f
  cross join (select count(*)::int as n from public.org_visible_member_ids(p_organization_id)) t
  where f.manager_id = auth.uid()
    and f.organization_id = p_organization_id
    and f.week_start = public.org_current_week_start();
end;
$function$;

-- Os focos desta semana que chegam à pessoa: do admin da empresa e dos
-- gestores acima dela.
create or replace function public.get_my_weekly_focus()
returns table(focus_id uuid, manager_name text, dimension text, message text, done boolean)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me public.profiles%rowtype;
begin
  select * into v_me from public.profiles where id = auth.uid();
  if v_me.organization_id is null or v_me.org_consent_status is distinct from 'accepted' or v_me.org_role = 'admin' then
    return;
  end if;
  return query
  with recursive chain as (
    select m.id, m.org_reports_to, 1 as depth
    from public.profiles m
    where m.id = v_me.org_reports_to and m.organization_id = v_me.organization_id
    union
    select m.id, m.org_reports_to, c.depth + 1
    from public.profiles m join chain c on m.id = c.org_reports_to
    where m.organization_id = v_me.organization_id and c.depth < 20
  )
  select f.id, public.org_first_name(f.manager_id), f.dimension, f.message,
         exists (select 1 from public.org_focus_checkins c where c.focus_id = f.id and c.user_id = auth.uid())
  from public.org_weekly_focus f
  join public.profiles mg on mg.id = f.manager_id
  where f.organization_id = v_me.organization_id
    and f.week_start = public.org_current_week_start()
    and (mg.org_role = 'admin' or f.manager_id in (select id from chain))
  order by f.created_at desc;
end;
$function$;

create or replace function public.checkin_weekly_focus(p_focus_id uuid, p_done boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not exists (select 1 from public.get_my_weekly_focus() f where f.focus_id = p_focus_id) then
    raise exception 'not authorized for this focus';
  end if;
  if p_done then
    insert into public.org_focus_checkins (focus_id, user_id) values (p_focus_id, auth.uid())
    on conflict do nothing;
  else
    delete from public.org_focus_checkins where focus_id = p_focus_id and user_id = auth.uid();
  end if;
end;
$function$;

-- ─── 4. Meta de cobertura ────────────────────────────────────────────────
create or replace function public.set_coverage_goal(p_member_id uuid, p_target_pct integer, p_window_days integer default 30)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_org_manager_of(p_member_id) then
    raise exception 'not authorized for this member';
  end if;
  if p_target_pct is null then
    delete from public.org_coverage_goals where member_id = p_member_id;
    return;
  end if;
  insert into public.org_coverage_goals (member_id, organization_id, set_by, target_pct, window_days, updated_at)
  select p_member_id, organization_id, auth.uid(), p_target_pct, coalesce(p_window_days, 30), now()
  from public.profiles where id = p_member_id
  on conflict (member_id) do update
    set target_pct = excluded.target_pct, window_days = excluded.window_days, set_by = excluded.set_by, updated_at = now();
end;
$function$;

-- Cobertura atual das contas da empresa sob responsabilidade da pessoa.
create or replace function public.org_member_coverage(p_member_id uuid, p_window_days integer)
returns table(accounts_total integer, accounts_covered integer)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    count(*)::int,
    count(*) filter (where exists (
      select 1 from public.interactions i
      join public.contacts c on c.id = i.contact_id
      where c.org_account_id = a.id and i.created_at > now() - make_interval(days => p_window_days)
    ))::int
  from public.org_accounts a
  join public.profiles p on p.id = a.owner_id and p.organization_id = a.organization_id
  where a.owner_id = p_member_id and a.archived_at is null;
$function$;
revoke all on function public.org_member_coverage(uuid, integer) from public, anon, authenticated;

create or replace function public.get_member_coverage(p_member_id uuid)
returns table(target_pct integer, window_days integer, accounts_total integer, accounts_covered integer, set_by_name text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_window int;
begin
  if not public.is_org_manager_of(p_member_id) and p_member_id <> auth.uid() then
    raise exception 'not authorized for this member';
  end if;
  select g.window_days into v_window from public.org_coverage_goals g where g.member_id = p_member_id;
  return query
  select g.target_pct, coalesce(g.window_days, 30), cov.accounts_total, cov.accounts_covered, public.org_first_name(g.set_by)
  from public.org_member_coverage(p_member_id, coalesce(v_window, 30)) cov
  left join public.org_coverage_goals g on g.member_id = p_member_id;
end;
$function$;

-- ─── Permissões ──────────────────────────────────────────────────────────
revoke all on function public.create_one_on_one(uuid, date, text[]) from public, anon;
revoke all on function public.update_one_on_one(uuid, text[], text, boolean) from public, anon;
revoke all on function public.set_one_on_one_member_point(uuid, text) from public, anon;
revoke all on function public.get_member_one_on_ones(uuid) from public, anon;
revoke all on function public.get_my_one_on_ones() from public, anon;
revoke all on function public.give_recognition(uuid, text, text) from public, anon;
revoke all on function public.get_my_recognitions() from public, anon;
revoke all on function public.mark_my_recognitions_seen() from public, anon;
revoke all on function public.get_member_recognitions(uuid) from public, anon;
revoke all on function public.set_weekly_focus(uuid, text, text) from public, anon;
revoke all on function public.get_weekly_focus_status(uuid) from public, anon;
revoke all on function public.get_my_weekly_focus() from public, anon;
revoke all on function public.checkin_weekly_focus(uuid, boolean) from public, anon;
revoke all on function public.set_coverage_goal(uuid, integer, integer) from public, anon;
revoke all on function public.get_member_coverage(uuid) from public, anon;

grant execute on function public.create_one_on_one(uuid, date, text[]) to authenticated;
grant execute on function public.update_one_on_one(uuid, text[], text, boolean) to authenticated;
grant execute on function public.set_one_on_one_member_point(uuid, text) to authenticated;
grant execute on function public.get_member_one_on_ones(uuid) to authenticated;
grant execute on function public.get_my_one_on_ones() to authenticated;
grant execute on function public.give_recognition(uuid, text, text) to authenticated;
grant execute on function public.get_my_recognitions() to authenticated;
grant execute on function public.mark_my_recognitions_seen() to authenticated;
grant execute on function public.get_member_recognitions(uuid) to authenticated;
grant execute on function public.set_weekly_focus(uuid, text, text) to authenticated;
grant execute on function public.get_weekly_focus_status(uuid) to authenticated;
grant execute on function public.get_my_weekly_focus() to authenticated;
grant execute on function public.checkin_weekly_focus(uuid, boolean) to authenticated;
grant execute on function public.set_coverage_goal(uuid, integer, integer) to authenticated;
grant execute on function public.get_member_coverage(uuid) to authenticated;

commit;
