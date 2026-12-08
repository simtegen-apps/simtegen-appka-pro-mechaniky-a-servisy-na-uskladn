-- simtegen-ai — z modulu AI SimteGenu. Upozornění před první fotkou.
-- Text B2 (lawyer 6. 12. 2026) is shown once before the first photo, even
-- to an account that confirmed text B for pasting text: a photo can catch
-- what a pasted text cannot (a person, a licence plate). When it was
-- confirmed, like poucen; 0 = not yet.

ALTER TABLE ai_ucty ADD COLUMN poucen_foto INTEGER NOT NULL DEFAULT 0;
