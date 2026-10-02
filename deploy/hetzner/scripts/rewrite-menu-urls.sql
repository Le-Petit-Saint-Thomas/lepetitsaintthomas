-- psql -X -v old_base='https://approved-source/' -v new_base='https://approved-target/' -f -
-- Execute only on a stopped migration/recovery target; prefixes are literal data.
\set ON_ERROR_STOP on
\set QUIET on
\set ECHO none
\pset format unaligned
\pset tuples_only on

BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TEMP TABLE lpst_menu_prefixes ON COMMIT DROP AS
SELECT :'old_base'::text AS old_base, :'new_base'::text AS new_base;

DO $$
DECLARE prefixes record;
BEGIN
  SELECT * INTO STRICT prefixes FROM pg_temp.lpst_menu_prefixes;
  IF prefixes.old_base !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?/[^[:space:]?#]*$'
     OR prefixes.new_base !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?/[^[:space:]?#]*$'
     OR right(prefixes.old_base, 1) <> '/' OR right(prefixes.new_base, 1) <> '/'
     OR starts_with(prefixes.old_base, prefixes.new_base)
     OR starts_with(prefixes.new_base, prefixes.old_base) THEN
    RAISE EXCEPTION 'Use distinct, non-overlapping HTTPS prefixes with trailing / and no credentials, whitespace, query or fragment';
  END IF;
END $$;

LOCK TABLE public."Menu" IN SHARE ROW EXCLUSIVE MODE;
WITH changed AS (
  UPDATE public."Menu" AS menu
  SET "pdfUrl" = prefixes.new_base || substr(menu."pdfUrl", length(prefixes.old_base) + 1)
  FROM pg_temp.lpst_menu_prefixes AS prefixes
  WHERE starts_with(menu."pdfUrl", prefixes.old_base)
  RETURNING 1
)
SELECT count(*) AS changed_rows FROM changed
\gset
COMMIT;

-- Publish success only after commit; never emit IDs, URL paths or record data.
SELECT json_build_object('changed_rows', :changed_rows::bigint);
