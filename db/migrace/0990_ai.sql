-- simtegen-ai — z modulu AI SimteGenu. Pomocník AI: zapnutí, kredity a
-- měření bez textu. Every table carries uzivatel_id, so export and erasure
-- (spolecne.js tabulkySUzivatelem) include them without a list.

CREATE TABLE IF NOT EXISTS ai_ucty (
  uzivatel_id INTEGER PRIMARY KEY REFERENCES uzivatele(id) ON DELETE CASCADE,
  zapnuto INTEGER NOT NULL DEFAULT 0,
  -- when the account confirmed the first-use notice (text B); 0 = not yet
  poucen INTEGER NOT NULL DEFAULT 0,
  zmeneno INTEGER NOT NULL DEFAULT (unixepoch())
);

-- obdobi: "RRRR-MM" for a paid month, "zkusebni" for the whole trial.
CREATE TABLE IF NOT EXISTS ai_kredity (
  uzivatel_id INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  obdobi TEXT NOT NULL,
  pocet INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (uzivatel_id, obdobi)
);

-- druh: videli / zkusili / prijato / upraveno / zamitnuto
CREATE TABLE IF NOT EXISTS ai_pouziti (
  uzivatel_id INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  pouziti TEXT NOT NULL,
  druh TEXT NOT NULL,
  pocet INTEGER NOT NULL DEFAULT 0,
  posledni INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (uzivatel_id, pouziti, druh)
);
