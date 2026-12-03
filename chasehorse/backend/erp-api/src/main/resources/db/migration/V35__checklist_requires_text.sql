-- V35: Allow checklist steps to include a text note/remarks field.
ALTER TABLE checklist_items ADD COLUMN IF NOT EXISTS requires_text BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE task_checklist_results ADD COLUMN IF NOT EXISTS text_note TEXT;
