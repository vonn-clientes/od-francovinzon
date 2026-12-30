-- Métricas de Mi Consultorio y de la agenda online para /admin.
-- cuenta_uso: una fila por cuenta y día. ia_preguntas: solo el TEMA y la cantidad; nunca el texto ni quién preguntó.
create table if not exists consultorio.cuenta_uso (
  cuenta_id uuid not null references consultorio.cuentas(id) on delete cascade, dia date not null, primary key (cuenta_id, dia)
);
create index if not exists cuenta_uso_dia on consultorio.cuenta_uso (dia);
create table if not exists consultorio.ia_preguntas (dia date not null, canal text not null, tema text not null, cantidad integer not null default 0, primary key (dia, canal, tema));
alter table consultorio.cuenta_uso enable row level security;
alter table consultorio.ia_preguntas enable row level security;
revoke all on consultorio.cuenta_uso, consultorio.ia_preguntas from public, anon, authenticated;
-- Punto de partida: el día de creación y el del último ingreso con contraseña.
insert into consultorio.cuenta_uso select id, (creada_en at time zone 'America/Argentina/Buenos_Aires')::date from consultorio.cuentas on conflict do nothing;
insert into consultorio.cuenta_uso select id, (ultimo_ingreso at time zone 'America/Argentina/Buenos_Aires')::date from consultorio.cuentas where ultimo_ingreso is not null on conflict do nothing;

-- Desde cuándo la usa como app instalada (abierta desde la pantalla de inicio). Vacío = solo la abrió en el navegador.
alter table consultorio.cuentas add column if not exists app_desde timestamptz;

create or replace function public.consultorio_uso_app(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; n integer := least(greatest(coalesce((p->>'dias')::integer,30),7),365);
begin
  if p->>'accion'='visto' then
    insert into consultorio.cuenta_uso(cuenta_id,dia) values ((p->>'id')::uuid,hoy) on conflict do nothing;
    if (p->>'app')::boolean then update consultorio.cuentas set app_desde=now() where id=(p->>'id')::uuid and app_desde is null; end if;
    return jsonb_build_object('ok',true);
  elsif p->>'accion'='pregunta' then
    insert into consultorio.ia_preguntas as i (dia,canal,tema,cantidad) values (hoy,left(p->>'canal',20),left(p->>'tema',30),1) on conflict (dia,canal,tema) do update set cantidad=i.cantidad+1;
    return jsonb_build_object('ok',true);
  elsif p->>'accion'='resumen' then
    return (with c as (select * from consultorio.cuentas where eliminada_en is null),
      u as (select x.cuenta_id, x.dia from consultorio.cuenta_uso x join c on c.id=x.cuenta_id where x.dia > hoy-greatest(n,30)),
      t as (select a.ocurrido_at, a.detalle, (a.ocurrido_at at time zone 'America/Argentina/Buenos_Aires')::date as dia,
          case when a.actor='paciente (Mi Consultorio)' then 'cuenta' when a.actor='paciente (Lucía)' then 'lucia' when a.actor like 'paciente%' then 'web' else 'ayelen' end as canal
        from consultorio.actividad_log a where a.tipo in ('turno_creado','sobreturno_creado') and a.ocurrido_at > now()-make_interval(days => 2*n+2)),
      q as (select * from consultorio.ia_preguntas where dia > hoy-n)
      select jsonb_build_object('ok',true,'dias',n,
        'cuentas',(select count(*) from c),
        -- Quiénes tienen cuenta: nombre, alta, último día que entraron y días de uso en 30. Sin mail, DNI ni contraseña.
        'personas',coalesce((select jsonb_agg(jsonb_build_object('nombre',btrim(z.nombre||' '||z.apellido),'creada',(z.creada_en at time zone 'America/Argentina/Buenos_Aires')::date,
            'ultimo',(select max(x.dia) from consultorio.cuenta_uso x where x.cuenta_id=z.id),
            'dias30',(select count(*) from u where u.cuenta_id=z.id and u.dia > hoy-30),
            'familiares',(select count(*) from consultorio.cuenta_personas f where f.cuenta_id=z.id),
            'app',z.app_desde,
            'avisos',exists(select 1 from consultorio.avisos_celular a where a.cuenta_id=z.id)) order by z.creada_en desc)
          from (select * from c order by creada_en desc limit 300) z),'[]'::jsonb),
        'nuevas',(select count(*) from c where (creada_en at time zone 'America/Argentina/Buenos_Aires')::date > hoy-n),
        'hoy',(select count(*) from u where dia=hoy),
        'activos7',(select count(distinct cuenta_id) from u where dia > hoy-7),
        'activos30',(select count(distinct cuenta_id) from u where dia > hoy-30),
        'conApp',(select count(*) from c where app_desde is not null),
        'conAvisos',(select count(distinct a.cuenta_id) from consultorio.avisos_celular a join c on c.id=a.cuenta_id),
        'porDia',(select jsonb_agg(jsonb_build_object('fecha',d::date,'cantidad',(select count(*) from u where u.dia=d::date)) order by d) from generate_series(hoy-29,hoy,interval '1 day') d),
        'canales',(select jsonb_object_agg(k.canal,jsonb_build_object(
            'cantidad',(select count(*) from t where t.canal=k.canal and t.dia > hoy-n),
            'antes',(select count(*) from t where t.canal=k.canal and t.dia <= hoy-n and t.dia > hoy-2*n),
            'ultimos',coalesce((select jsonb_agg(jsonb_build_object('cuando',z.ocurrido_at,'detalle',z.detalle) order by z.ocurrido_at desc) from (select * from t where t.canal=k.canal and t.dia > hoy-n order by ocurrido_at desc limit 40) z),'[]'::jsonb)))
          from (values ('ayelen'),('web'),('lucia'),('cuenta')) k(canal)),
        'preguntas',coalesce((select jsonb_agg(jsonb_build_object('tema',z.tema,'cantidad',z.n,'cuenta',z.c) order by z.n desc, z.tema) from (select tema, sum(cantidad) n, coalesce(sum(cantidad) filter (where canal='cuenta'),0) c from q group by tema) z),'[]'::jsonb)));
  end if;
  return jsonb_build_object('ok',false);
end $$;
revoke all on function public.consultorio_uso_app(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_uso_app(jsonb) to service_role;
