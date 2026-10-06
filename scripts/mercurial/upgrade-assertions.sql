DO $$ DECLARE item record; actual jsonb; BEGIN
  FOR item IN SELECT * FROM qualification.rows LOOP
    EXECUTE format('SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.%I t',item.name) INTO actual;
    IF actual IS DISTINCT FROM item.rows THEN RAISE EXCEPTION 'Current rows changed in %',item.name; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM qualification.objects old LEFT JOIN pg_class r ON old.kind='relation' AND r.oid=old.oid
      LEFT JOIN pg_proc p ON old.kind='function' AND p.oid=old.oid
      WHERE (old.kind='relation' AND (r.oid IS NULL OR r.relowner<>old.owner OR r.relacl::text IS DISTINCT FROM old.acl))
         OR (old.kind='function' AND (p.oid IS NULL OR p.proowner<>old.owner OR p.proacl::text IS DISTINCT FROM old.acl)))
  THEN RAISE EXCEPTION 'Current database object identity, ownership or ACL changed'; END IF;
  IF (SELECT token FROM session WHERE id='qualification-session') <> 'qualification-token'
    OR (SELECT "userId" FROM account WHERE id='qualification-account') <> 'qualification-owner'
    OR (SELECT role FROM establishment_member WHERE id='qualification-membership') <> 'owner'
    OR (SELECT "encryptedRefreshToken" FROM gmail_connection WHERE id='qualification-connection') <> 'synthetic-encrypted-refresh'
    OR (SELECT "historyAfter" FROM gmail_connection WHERE id='qualification-connection') <> '2025-10-06'
  THEN RAISE EXCEPTION 'Retained auth, ownership or mailbox consent changed'; END IF;
END $$;
