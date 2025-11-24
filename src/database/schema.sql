-- Siteler tablosu
CREATE TABLE IF NOT EXISTS sites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT UNIQUE NOT NULL,
    type TEXT NOT NULL, -- 'movie' veya 'series'
    status TEXT DEFAULT 'active', -- 'active', 'inactive', 'error'
    last_scraped DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- İçerik tablosu (filmler/diziler)
CREATE TABLE IF NOT EXISTS content (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    original_title TEXT,
    year INTEGER,
    poster_url TEXT,
    backdrop_url TEXT,
    content_url TEXT NOT NULL, -- Film sayfasının URL'i
    video_url TEXT, -- Çekilmiş video URL'i (cache)
    rating REAL,
    genre TEXT,
    description TEXT,
    duration INTEGER, -- dakika
    type TEXT NOT NULL, -- 'movie' veya 'series'
    quality TEXT, -- '1080p', '720p' vs
    language TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

-- Diziler için sezonlar
CREATE TABLE IF NOT EXISTS seasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_id INTEGER NOT NULL,
    season_number INTEGER NOT NULL,
    title TEXT,
    episode_count INTEGER,
    FOREIGN KEY (content_id) REFERENCES content(id) ON DELETE CASCADE
);

-- Diziler için bölümler
CREATE TABLE IF NOT EXISTS episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    season_id INTEGER NOT NULL,
    episode_number INTEGER NOT NULL,
    title TEXT,
    content_url TEXT NOT NULL,
    video_url TEXT,
    duration INTEGER,
    FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
);

-- İndeksler
CREATE INDEX IF NOT EXISTS idx_content_site ON content(site_id);
CREATE INDEX IF NOT EXISTS idx_content_type ON content(type);
CREATE INDEX IF NOT EXISTS idx_content_title ON content(title);
CREATE INDEX IF NOT EXISTS idx_seasons_content ON seasons(content_id);
CREATE INDEX IF NOT EXISTS idx_episodes_season ON episodes(season_id);