-- Recordatorios al celular (web push). Las claves de envío se generan solas y viven acá: solo las lee el servidor.
create table if not exists consultorio.avisos_config (clave text primary key, valor text not null, creado timestamptz not null default now());
create table if not exists consultorio.avisos_celular (
  endpoint text primary key, cuenta_id uuid not null references consultorio.cuentas(id) on delete cascade,
  p256dh text not null, auth text not null, creado timestamptz not null default now()
);
create index if not exists avisos_celular_cuenta on consultorio.avisos_celular (cuenta_id);
create table if not exists consultorio.avisos_enviados (turno_id text not null, tipo text not null, inicio timestamptz not null, cuenta_id uuid not null, enviado timestamptz not null default now(), primary key (turno_id, tipo, inicio, cuenta_id));
alter table consultorio.avisos_config enable row level security;
alter table consultorio.avisos_celular enable row level security;
alter table consultorio.avisos_enviados enable row level security;

create or replace function public.consultorio_avisos(p jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
  if p->>'accion'='config' then
    -- La primera vez guarda lo que manda el servidor; después siempre devuelve lo guardado.
    insert into consultorio.avisos_config(clave,valor) select key, value from jsonb_each_text(coalesce(p->'nuevos','{}'::jsonb)) on conflict (clave) do nothing;
    return coalesce((select jsonb_object_agg(clave,valor) from consultorio.avisos_config),'{}'::jsonb);
  elsif p->>'accion'='sumar' then
    insert into consultorio.avisos_celular(endpoint,cuenta_id,p256dh,auth) values (p->>'endpoint',(p->>'cuenta')::uuid,p->>'p256dh',p->>'auth')
      on conflict (endpoint) do update set cuenta_id=excluded.cuenta_id, p256dh=excluded.p256dh, auth=excluded.auth, creado=now();
    delete from consultorio.avisos_celular where cuenta_id=(p->>'cuenta')::uuid and endpoint not in (select endpoint from consultorio.avisos_celular where cuenta_id=(p->>'cuenta')::uuid order by creado desc limit 6);
    return jsonb_build_object('ok',true);
  elsif p->>'accion'='sacar' then
    delete from consultorio.avisos_celular where endpoint=p->>'endpoint' and (p->>'cuenta' is null or cuenta_id=(p->>'cuenta')::uuid);
    return jsonb_build_object('ok',true);
  elsif p->>'accion'='tomar' then
    -- Marca y devuelve en un solo paso: dos corridas a la vez no mandan el aviso dos veces.
    delete from consultorio.avisos_enviados where enviado < now() - interval '60 days';
      with gente as (
        select c.id as cuenta, c.dni, c.nombre, c.apellido, true as titular, c.verificada, right(regexp_replace(c.telefono,'\D','','g'),10) as tel from consultorio.cuentas c where c.eliminada_en is null
        union all select c.id, x.dni, x.nombre, x.apellido, false, true, right(regexp_replace(c.telefono,'\D','','g'),10) from consultorio.cuentas c join consultorio.cuenta_personas x on x.cuenta_id=c.id where c.eliminada_en is null
      ), toca as (
        select t.id::text as turno, t.inicio, t.confirmado, t.tipo, g.cuenta, g.nombre, g.titular from consultorio.turnos t join gente g on regexp_replace(coalesce(t.dni,''),'\D','','g')=g.dni
          -- Turno que dio el consultorio sin cargar el DNI (o con uno de relleno, 22222222): mismo celular y nombre completo exacto. Padre e hijo pueden compartir celular.
          or ((length(regexp_replace(coalesce(t.dni,''),'\D','','g'))<7 or regexp_replace(coalesce(t.dni,''),'\D','','g') ~ '^(\d)\1*$') and length(g.tel)=10 and right(regexp_replace(coalesce(t.telefono,''),'\D','','g'),10)=g.tel and trim(t.paciente_nombre) like '% %'
            and regexp_split_to_array(translate(lower(trim(t.paciente_nombre)),'áéíóúü','aeiouu'),'\s+') <@ regexp_split_to_array(translate(lower(trim(g.nombre||' '||g.apellido)),'áéíóúü','aeiouu'),'\s+')
            and regexp_split_to_array(translate(lower(trim(t.paciente_nombre)),'áéíóúü','aeiouu'),'\s+') @> regexp_split_to_array(translate(lower(trim(g.nombre||' '||g.apellido)),'áéíóúü','aeiouu'),'\s+'))
        where t.estado<>'cancelado' and t.en_origen is not false and t.inicio >= (p->>'desde')::timestamptz and t.inicio < (p->>'hasta')::timestamptz
          and (g.verificada or right(regexp_replace(coalesce(t.telefono,''),'\D','','g'),10)=g.tel)
          and exists (select 1 from consultorio.avisos_celular a where a.cuenta_id=g.cuenta)
      ), nuevos as (
        insert into consultorio.avisos_enviados(turno_id,tipo,inicio,cuenta_id) select turno, p->>'tipo', inicio, cuenta from toca on conflict do nothing returning turno_id, cuenta_id
      )
      select coalesce(jsonb_agg(jsonb_build_object('turno',k.turno,'inicio',k.inicio,'confirmado',coalesce(k.confirmado,false),'sobre',k.tipo='sobreturno','nombre',k.nombre,'titular',k.titular,
        'celulares',(select jsonb_agg(jsonb_build_object('endpoint',a.endpoint,'keys',jsonb_build_object('p256dh',a.p256dh,'auth',a.auth))) from consultorio.avisos_celular a where a.cuenta_id=k.cuenta))),'[]'::jsonb) into r
      from toca k join nuevos z on z.turno_id=k.turno and z.cuenta_id=k.cuenta;
    return r;
  end if;
  return jsonb_build_object('ok',false);
end $$;
revoke all on function public.consultorio_avisos(jsonb) from public, anon, authenticated;
grant execute on function public.consultorio_avisos(jsonb) to service_role;
