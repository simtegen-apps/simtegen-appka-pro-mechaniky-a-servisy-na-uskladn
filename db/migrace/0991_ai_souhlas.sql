-- simtegen-ai — z modulu AI SimteGenu. Souhlas s doplňky o pomocníkovi AI.
-- Switching the helper on is the customer accepting the AI addenda of the
-- terms and (business accounts) of the processing agreement — text B0,
-- lawyer 6. 12. 2026. Which version and when is the proof of that consent,
-- so both are kept per account; switching off keeps them (the consent was
-- given, the helper is just not used). Columns, not a new table: the row
-- is the account's AI state and export/erasure already cover it.

ALTER TABLE ai_ucty ADD COLUMN souhlas_verze TEXT;
ALTER TABLE ai_ucty ADD COLUMN souhlas_kdy INTEGER NOT NULL DEFAULT 0;
