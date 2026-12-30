-- "¿Cómo estuvo tu visita?": al día siguiente de una visita anotada en la ficha, un aviso con el link para opinar en Google.
-- Se le pregunta a todos por igual (Google no permite elegir a quién pedirle ni dar algo a cambio). Google no avisa quién opinó:
-- al volver a la app se le pregunta si pudo. Si opinó, 6 meses sin pedirle; si no, una vez cada 60 días como mucho. No toca consultorio_avisos: los recordatorios de turnos siguen igual.
alter table consultorio.cuentas add column if not exists opino_en timestamptz, add column if not exists opinion_pedida_en timestamptz;
create or replace function public.consultorio_opiniones(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb; dia text := to_char(((p->>'desde')::timestamptz) at time zone 'America/Argentina/Buenos_Aires','DD/MM/YYYY');
begin
  if p->>'accion'='opino' then
    update consultorio.cuentas set opino_en=case when coalesce(p->>'si','')='false' then null else now() end, opinion_pedida_en=now() where id=(p->>'cuenta')::uuid; return jsonb_build_object('ok',true);
  elsif p->>'accion'='tomar' then
    with gente as (
      select c.id as cuenta, c.dni, c.nombre, true as titular from consultorio.cuentas c where c.eliminada_en is null and c.verificada
      union all select c.id, x.dni, x.nombre, false from consultorio.cuentas c join consultorio.cuenta_personas x on x.cuenta_id=c.id where c.eliminada_en is null
    ), vino as (
      -- Vino de verdad: la visita quedó anotada en su ficha ese día.
      select distinct on (g.cuenta) g.cuenta, g.nombre, g.titular from gente g
      join consultorio.cuentas c on c.id=g.cuenta and coalesce(c.opino_en,'-infinity') < now()-interval '6 months' and coalesce(c.opinion_pedida_en,'-infinity') < now()-interval '60 days'
      join consultorio.pacientes f on regexp_replace(coalesce(f.dni,''),'\D','','g')=g.dni and length(g.dni)>=7 and f.eliminado_at is null
      where exists (select 1 from jsonb_array_elements(case when jsonb_typeof(f.ficha_json->'movimientos')='array' then f.ficha_json->'movimientos' else '[]'::jsonb end) m where to_char(case when m->>'fecha' ~ '^\d{1,2}/\d{1,2}/\d{4}$' then to_date(m->>'fecha','DD/MM/YYYY') end,'DD/MM/YYYY')=dia and coalesce(m->>'anulado','') not in ('true','1'))
        and exists (select 1 from consultorio.avisos_celular a where a.cuenta_id=g.cuenta)
      order by g.cuenta, g.titular desc
    ), nuevos as (
      update consultorio.cuentas c set opinion_pedida_en=now() from vino v where c.id=v.cuenta and coalesce(c.opinion_pedida_en,'-infinity') < now()-interval '60 days' returning c.id as cuenta_id
    )
    select coalesce(jsonb_agg(jsonb_build_object('nombre',v.nombre,'titular',v.titular,'celulares',(select jsonb_agg(jsonb_build_object('endpoint',a.endpoint,'keys',jsonb_build_object('p256dh',a.p256dh,'auth',a.auth))) from consultorio.avisos_celular a where a.cuenta_id=v.cuenta))),'[]'::jsonb) into r
    from vino v join nuevos n on n.cuenta_id=v.cuenta;
    return r;
  end if;
  return jsonb_build_object('ok',false);
end $$;
revoke all on function public.consultorio_opiniones(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_opiniones(jsonb) to service_role;
