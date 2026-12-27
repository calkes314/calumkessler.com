-- Comments on a passage are private (only Calum and the people writing in the thread) unless
-- Calum makes them public. Set on the first comment of a thread; replies follow it. General
-- comments at the bottom are always visible and ignore this.
ALTER TABLE comments ADD COLUMN public INTEGER NOT NULL DEFAULT 0;
