CREATE TABLE IF NOT EXISTS links (
 code TEXT PRIMARY KEY, channel TEXT NOT NULL, lang TEXT NOT NULL, topic TEXT,
 campaign TEXT NOT NULL, created INTEGER DEFAULT (unixepoch()), enabled INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS daily (
 code TEXT NOT NULL REFERENCES links(code), day TEXT NOT NULL, event TEXT NOT NULL,
 n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(code,day,event)
);
CREATE TABLE IF NOT EXISTS apple (
 campaign TEXT PRIMARY KEY, downloads INTEGER NOT NULL CHECK(downloads>=0), through TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
 code TEXT PRIMARY KEY REFERENCES links(code), copy TEXT NOT NULL, due INTEGER NOT NULL,
 state TEXT NOT NULL, remote TEXT, updated INTEGER DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS jobs_due ON jobs(state,due);
INSERT OR IGNORE INTO links(code,channel,lang,campaign) VALUES
 ('yt-jess-en','youtube','en','gg_youtube_en'),('yt-taya-en','youtube','en','gg_youtube_en'),
 ('yt-jess-pt','youtube','pt','gg_youtube_pt'),('yt-taya-pt','youtube','pt','gg_youtube_pt'),
 ('fb-en','facebook','en','gg_facebook_en'),('fb-pt','facebook','pt','gg_facebook_pt'),
 ('th-en','threads','en','gg_threads_en'),('th-pt','threads','pt','gg_threads_pt');
INSERT OR IGNORE INTO links(code,channel,lang,campaign,topic)
 SELECT substr(code,1,2)||'-story-'||lang,channel,lang,campaign,'7a0a3cf4-63aa-4309-9cf1-13dfcbb486ba'
 FROM links WHERE code IN ('fb-en','fb-pt','th-en','th-pt');
CREATE TABLE IF NOT EXISTS publisher_checks (
 channel TEXT NOT NULL, code TEXT PRIMARY KEY, status TEXT NOT NULL,
 updated INTEGER DEFAULT (unixepoch())
);
