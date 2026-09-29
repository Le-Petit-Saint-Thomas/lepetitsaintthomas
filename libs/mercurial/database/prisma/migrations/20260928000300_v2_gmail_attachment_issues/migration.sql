-- Preserve independent attachment failures while allowing valid siblings to queue.
ALTER TABLE "v2_gmail_message"
  ADD COLUMN "issues" JSONB NOT NULL DEFAULT '[]';

ALTER TABLE "v2_gmail_message"
  ADD CONSTRAINT "v2_gmail_message_issues_array" CHECK (jsonb_typeof("issues") = 'array');
