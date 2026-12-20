CREATE TABLE IF NOT EXISTS rooms(
  id TEXT PRIMARY KEY,
  title TEXT,
  deck TEXT,
  kind TEXT,
  owner TEXT,
  champ TEXT,
  expires BIGINT,
  callout TEXT,
  edition TEXT
);
CREATE TABLE IF NOT EXISTS runs(
  id TEXT PRIMARY KEY,
  room TEXT,
  player TEXT,
  name TEXT,
  avatar INTEGER,
  opp TEXT,
  started BIGINT,
  score INTEGER,
  results TEXT,
  receipt TEXT,
  UNIQUE(room, player)
);
CREATE TABLE IF NOT EXISTS media(
  id TEXT PRIMARY KEY,
  expires BIGINT,
  body TEXT,
  url TEXT
);
CREATE TABLE IF NOT EXISTS stamps(
  room TEXT,
  run TEXT PRIMARY KEY,
  stamp INTEGER,
  at BIGINT
);
CREATE TABLE IF NOT EXISTS reigns(
  room TEXT,
  run TEXT,
  at BIGINT
);
CREATE TABLE IF NOT EXISTS issues(
  id TEXT PRIMARY KEY,
  state TEXT,
  slot TEXT,
  body TEXT,
  updated BIGINT
);
CREATE TABLE IF NOT EXISTS assets(
  id TEXT PRIMARY KEY,
  name TEXT,
  mime TEXT,
  bytes INTEGER,
  created BIGINT,
  url TEXT
);
CREATE TABLE IF NOT EXISTS attached(
  issue TEXT,
  asset TEXT,
  PRIMARY KEY(issue, asset)
);
CREATE TABLE IF NOT EXISTS log(
  issue TEXT,
  verb TEXT,
  at BIGINT
);
CREATE TABLE IF NOT EXISTS studio_sessions(
  id TEXT PRIMARY KEY,
  expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS studio_failures(
  at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS uploads(
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  mime TEXT,
  name TEXT,
  bytes INTEGER,
  parts INTEGER,
  created BIGINT
);
CREATE INDEX IF NOT EXISTS friends ON runs(player, started);
CREATE INDEX IF NOT EXISTS duels ON runs(opp, score);
CREATE INDEX IF NOT EXISTS reactions ON stamps(room, at);
CREATE INDEX IF NOT EXISTS history ON reigns(room, at);
CREATE INDEX IF NOT EXISTS editionRooms ON rooms(edition);
CREATE INDEX IF NOT EXISTS mediaUse ON attached(asset);
CREATE UNIQUE INDEX IF NOT EXISTS booked ON issues(slot) WHERE slot <> '' AND state = 'released';

CREATE TABLE IF NOT EXISTS performances(
 id TEXT PRIMARY KEY, edition TEXT NOT NULL, player TEXT NOT NULL,
 name TEXT NOT NULL, mode TEXT NOT NULL, started BIGINT NOT NULL,
 score INTEGER, correct INTEGER, timeline TEXT, photo TEXT,
 shared INTEGER DEFAULT 0, film TEXT, UNIQUE(edition,player)
);
CREATE INDEX IF NOT EXISTS perf_player ON performances(player,started);
CREATE TABLE IF NOT EXISTS footage(
 id TEXT PRIMARY KEY, performance TEXT NOT NULL, part INTEGER NOT NULL,
 secret TEXT NOT NULL, url TEXT, expires BIGINT NOT NULL, UNIQUE(performance,part)
);
CREATE INDEX IF NOT EXISTS film_expiry ON footage(expires);

CREATE TABLE IF NOT EXISTS pulse_events(
 edition TEXT NOT NULL, kind TEXT NOT NULL, guest TEXT NOT NULL,
 PRIMARY KEY(edition,kind,guest)
);

CREATE TABLE IF NOT EXISTS voice_limits (
 bucket TEXT PRIMARY KEY,
 hits INTEGER NOT NULL,
 expires BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS voice_expiry ON voice_limits(expires);
CREATE TABLE IF NOT EXISTS score_images(performance TEXT PRIMARY KEY, image TEXT NOT NULL);
