-- Asignaciones a mano turno/persona → ficha (botón "＋ Ficha" de /gestion y /admin). Permanentes.
-- Claves: 't:<id del turno>', 'd:<dni>', 'p:<nombre en palabras ordenadas>|<teléfono>'. Las arma lib/vinculosFicha.js.
create table if not exists consultorio.vinculos_ficha (
  clave text primary key, ficha_id text not null, creado timestamptz not null default now(), actualizado timestamptz not null default now()
);
create index if not exists vinculos_ficha_ficha_idx on consultorio.vinculos_ficha (ficha_id);
alter table consultorio.vinculos_ficha enable row level security;

create or replace function public.consultorio_vinculos_guardar(p_claves text[], p_ficha text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if coalesce(array_length(p_claves,1),0)=0 or not exists (select 1 from consultorio.pacientes where ficha_sheet_id=p_ficha and eliminado_at is null) then
    return jsonb_build_object('ok',false);
  end if;
  insert into consultorio.vinculos_ficha(clave,ficha_id) select distinct c, p_ficha from unnest(p_claves) c where length(c) between 3 and 300
  on conflict (clave) do update set ficha_id=excluded.ficha_id, actualizado=now();
  return jsonb_build_object('ok',true);
end $$;
create or replace function public.consultorio_vinculos_buscar(p_claves text[])
returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_object_agg(v.clave,v.ficha_id),'{}'::jsonb) from consultorio.vinculos_ficha v
  where v.clave = any(p_claves) and exists (select 1 from consultorio.pacientes p where p.ficha_sheet_id=v.ficha_id and p.eliminado_at is null);
$$;
create or replace function public.consultorio_vinculos_quitar(p_claves text[], p_ficha text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin delete from consultorio.vinculos_ficha where clave=any(p_claves) and ficha_id=p_ficha; return jsonb_build_object('ok',true); end $$;
create or replace function public.consultorio_vinculos_mover(p_de text, p_a text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin update consultorio.vinculos_ficha set ficha_id=p_a, actualizado=now() where ficha_id=p_de; return jsonb_build_object('ok',true); end $$;
do $$ declare f text; begin
  foreach f in array array['consultorio_vinculos_guardar(text[],text)','consultorio_vinculos_buscar(text[])','consultorio_vinculos_quitar(text[],text)','consultorio_vinculos_mover(text,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
