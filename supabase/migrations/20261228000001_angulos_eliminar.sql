-- Banco de ángulos: eliminar de verdad para quien lo usa, sin romper el histórico.
-- Un ángulo con piezas se marca con eliminado_at: no aparece en ninguna pantalla ni lista,
-- pero las piezas viejas conservan su categoría y el número no se vuelve a usar.
alter table public.crm_angulos add column if not exists eliminado_at timestamptz;
