-- Unir ángulos repetidos (pedido de Alex, 28/12/2026): las piezas de los que se unen pasan al que queda.
-- Con p_origenes vacío solo pone al día la etiqueta de las piezas (se usa al renombrar un ángulo).
-- La pieza guarda en metadata.angulo_anterior la etiqueta que tenía, por si hay que volver atrás.
alter table public.crm_angulos add column if not exists unido_a integer;

create or replace function public.crm_angulos_unir(p_destino uuid, p_origenes uuid[], p_titulo text default null, p_dolor text default null)
returns jsonb language plpgsql set search_path = public as $$
declare d public.crm_angulos; nums integer[]; et text; n integer;
begin
  p_origenes := array(select distinct x from unnest(coalesce(p_origenes, '{}')) x where x <> p_destino);
  perform 1 from crm_angulos where id = p_destino or id = any(p_origenes) order by id for update;
  select array_agg(numero) into nums from crm_angulos where id = any(p_origenes) and eliminado_at is null;
  nums := coalesce(nums, '{}');
  if cardinality(nums) <> cardinality(p_origenes) then raise exception 'Uno de los ángulos ya no existe. Recargá la página.'; end if;
  update crm_angulos set titulo = coalesce(nullif(btrim(p_titulo), ''), titulo), dolor = coalesce(nullif(btrim(p_dolor), ''), dolor),
    activo = activo or cardinality(nums) > 0
  where id = p_destino and eliminado_at is null returning * into d;
  if d.id is null then raise exception 'El ángulo que queda ya no existe. Recargá la página.'; end if;
  et := d.numero || ' · ' || d.titulo;

  with p as (select id, angle, substring(angle from '^#?\s*(\d{1,3})\s*(?:[·—:)-]|$)')::int num from crm_content_assets where angle ~ '^#?\s*\d{1,3}\s*([·—:)-]|$)')
  update crm_content_assets c set angle = et, updated_at = now(),
    metadata = case when p.num = any(nums) then jsonb_build_object('angulo_anterior', p.angle) || coalesce(c.metadata, '{}') else c.metadata end
  from p where p.id = c.id and (p.num = d.numero or p.num = any(nums)) and c.angle <> et;
  get diagnostics n = row_count;

  update radar_piezas set analisis = analisis || jsonb_build_object('angulo_bm_id', d.numero, 'angulo_bm_nombre', d.titulo)
  where analisis->>'angulo_bm_id' = any((nums || d.numero)::text[]);

  update crm_angulos set activo = false, eliminado_at = now(), unido_a = d.numero where id = any(p_origenes);
  return jsonb_build_object('piezas', n, 'etiqueta', et);
end $$;
revoke all on function public.crm_angulos_unir(uuid, uuid[], text, text) from public, anon, authenticated;
grant execute on function public.crm_angulos_unir(uuid, uuid[], text, text) to service_role;
