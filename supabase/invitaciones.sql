-- "Gracias por recomendarnos": cada cuenta tiene un link propio para invitar. Si con ese link saca turno alguien nuevo y viene,
-- quien invitó recibe un agradecimiento. El primer nombre de quien vino se dice solo si esa persona lo aceptó al sacar SU turno (nombrar).
alter table consultorio.cuentas add column if not exists invita_codigo text unique;
create table if not exists consultorio.invitaciones (turno_id uuid primary key references consultorio.turnos(id) on delete cascade, cuenta_id uuid not null references consultorio.cuentas(id) on delete cascade, nombrar boolean not null default false);
create index if not exists invitaciones_cuenta on consultorio.invitaciones (cuenta_id);
alter table consultorio.invitaciones enable row level security;
revoke all on consultorio.invitaciones from public, anon, authenticated;
create or replace function public.consultorio_invitar(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare c text; n text; k integer; g jsonb;
begin
  if p->>'accion'='codigo' then
    update consultorio.cuentas set invita_codigo=left(replace(gen_random_uuid()::text,'-',''),10) where id=(p->>'cuenta')::uuid and invita_codigo is null;
    select invita_codigo into c from consultorio.cuentas where id=(p->>'cuenta')::uuid and eliminada_en is null;
    -- Cuenta desde el día siguiente, y cada persona una sola vez.
    -- `nombres` va del más nuevo al más viejo; null si no aceptó que se diga.
    select count(*), coalesce(jsonb_agg(case when z.nombrar then split_part(btrim(z.paciente_nombre),' ',1) end order by z.fin desc),'[]'::jsonb) into k, g
      from (select distinct on (regexp_replace(coalesce(t.dni,''),'\D','','g')) t.fin, t.paciente_nombre, i.nombrar from consultorio.invitaciones i join consultorio.turnos t on t.id=i.turno_id
        where i.cuenta_id=(p->>'cuenta')::uuid and t.estado<>'cancelado' and t.en_origen is not false and t.fin < now()-interval '12 hours'
        order by regexp_replace(coalesce(t.dni,''),'\D','','g'), t.fin) z;
    return jsonb_build_object('ok',c is not null,'codigo',c,'vinieron',k,'nombres',g);
  elsif p->>'accion'='quien' then
    select split_part(btrim(nombre),' ',1) into n from consultorio.cuentas where invita_codigo=p->>'codigo' and eliminada_en is null;
    return jsonb_build_object('ok',n is not null,'nombre',n);
  elsif p->>'accion'='anotar' then
    -- Solo pacientes nuevos, y no vale invitarse a uno mismo ni a alguien de la propia cuenta.
    insert into consultorio.invitaciones(turno_id,cuenta_id,nombrar)
      select t.id, q.id, coalesce((p->>'nombrar')::boolean,false) from consultorio.turnos t join consultorio.cuentas q on q.invita_codigo=p->>'codigo' and q.eliminada_en is null
      where t.codigo_corto=p->>'turno' and t.paciente_nuevo and t.inicio>now() and regexp_replace(coalesce(t.dni,''),'\D','','g')<>q.dni
        and not exists (select 1 from consultorio.cuenta_personas x where x.cuenta_id=q.id and x.dni=regexp_replace(coalesce(t.dni,''),'\D','','g'))
      limit 1 on conflict (turno_id) do nothing;
    get diagnostics k = row_count; return jsonb_build_object('ok',true,'anotada',k>0);
  end if;
  return jsonb_build_object('ok',false);
end $$;
revoke all on function public.consultorio_invitar(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_invitar(jsonb) to service_role;
