BEGIN;
ALTER TABLE codex_message ADD COLUMN "recoveryHistory" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE codex_message ADD CONSTRAINT codex_message_recovery_history
  CHECK (jsonb_typeof("recoveryHistory")='array' AND jsonb_array_length("recoveryHistory")<=3);

CREATE FUNCTION reject_codex_recovery_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE position integer;
BEGIN
  IF TG_OP='DELETE' THEN
    IF jsonb_array_length(OLD."recoveryHistory")>0 THEN
      RAISE EXCEPTION 'Codex source recovery history is immutable';
    END IF;
    RETURN OLD;
  END IF;
  IF jsonb_array_length(NEW."recoveryHistory")<jsonb_array_length(OLD."recoveryHistory") THEN
    RAISE EXCEPTION 'Codex source recovery history is immutable';
  END IF;
  FOR position IN 0..jsonb_array_length(OLD."recoveryHistory")-1 LOOP
    IF NEW."recoveryHistory"->position IS DISTINCT FROM OLD."recoveryHistory"->position THEN
      RAISE EXCEPTION 'Codex source recovery history is immutable';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER codex_recovery_immutable
  BEFORE UPDATE OF "recoveryHistory" OR DELETE ON codex_message
  FOR EACH ROW EXECUTE FUNCTION reject_codex_recovery_mutation();
COMMIT;
