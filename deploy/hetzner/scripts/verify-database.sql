-- psql -X -v old_base='https://approved-legacy-prefix/' -f -
-- Consistent, read-only counts. No customer/session/migration record contents.
\set ON_ERROR_STOP on
\set QUIET on
\set ECHO none
\pset format unaligned
\pset tuples_only on

BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT :'old_base' ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?/[^[:space:]?#]*$'
       AND right(:'old_base', 1) = '/' AS legacy_prefix_valid
\gset
\if :legacy_prefix_valid
\else
  DO $$ BEGIN RAISE EXCEPTION 'Supply an approved HTTPS old_base with trailing /'; END $$;
\endif

DO $$ BEGIN
  IF to_regclass('public.session') IS NULL
     OR to_regclass('public._prisma_migrations') IS NULL
     OR to_regclass('public."Menu"') IS NULL THEN
    RAISE EXCEPTION 'Required session, migration history or Menu table is missing';
  END IF;
END $$;

SELECT json_build_object('kind', 'coverage',
  'session', to_regclass('public.session') IS NOT NULL,
  'prisma_migrations', to_regclass('public._prisma_migrations') IS NOT NULL);

-- Quote both identifiers and JSON labels. Include every public table and any
-- additional user schemas (whole-database recovery must retain those too).
SELECT format(
  'SELECT json_build_object(''kind'', ''table'', ''schema'', %L, ''table'', %L, ''rows'', count(*)) FROM %I.%I;',
  schemaname, tablename, schemaname, tablename)
FROM pg_tables
WHERE schemaname <> 'information_schema' AND schemaname !~ '^pg_'
ORDER BY schemaname, tablename
\gexec

SELECT json_build_object('kind', 'migrations',
  'applied', count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL),
  'unfinished', count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL),
  'rolled_back', count(*) FILTER (WHERE rolled_back_at IS NOT NULL))
FROM public._prisma_migrations;

SELECT json_build_object('kind', 'menu_urls', 'legacy_rows', count(*))
FROM public."Menu" WHERE starts_with("pdfUrl", :'old_base');
COMMIT;
