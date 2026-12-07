-- ═══════════════════════════════════════════════════════════════════════════
-- FarmSphere AI — Pan-India State-Specific Agricultural Intelligence Migration
-- Version: 2026-12-07_01
-- Note: Review before executing against production Supabase. Do NOT auto-run.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Nationwide LGD Location Master
CREATE TABLE IF NOT EXISTS states (
  lgd_code    TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  is_ut       BOOLEAN NOT NULL DEFAULT false,
  synced_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS districts (
  lgd_code        TEXT PRIMARY KEY,
  state_lgd_code  TEXT NOT NULL REFERENCES states(lgd_code) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  latitude        NUMERIC(9,6),
  longitude       NUMERIC(9,6),
  synced_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(state_lgd_code, name)
);

CREATE TABLE IF NOT EXISTS district_aliases (
  alias_normalized            TEXT PRIMARY KEY,
  canonical_district_lgd_code TEXT NOT NULL REFERENCES districts(lgd_code) ON DELETE CASCADE
);

-- 2. Source Provenance Registry
CREATE TABLE IF NOT EXISTS agricultural_sources (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization        TEXT NOT NULL,
  url                 TEXT NOT NULL,
  source_type         TEXT NOT NULL CHECK (source_type IN ('live_api', 'government_portal', 'icar_sau', 'kvk', 'kcc_dataset')),
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'awaiting_verification', 'deprecated')),
  last_verified_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. State-Specific Crop & Regional Knowledge
CREATE TABLE IF NOT EXISTS crops (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL UNIQUE,
  scientific_name TEXT,
  regional_names  JSONB NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crop_regions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_id           UUID NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
  state_lgd_code    TEXT REFERENCES states(lgd_code) ON DELETE CASCADE,
  district_lgd_code TEXT REFERENCES districts(lgd_code) ON DELETE SET NULL,
  seasons           TEXT[] NOT NULL DEFAULT '{}',
  varieties         TEXT[] NOT NULL DEFAULT '{}',
  sowing_window     TEXT,
  harvesting_window TEXT,
  soil_requirements TEXT,
  source_id         UUID REFERENCES agricultural_sources(id),
  last_verified_date DATE,
  UNIQUE(crop_id, state_lgd_code, district_lgd_code)
);

CREATE TABLE IF NOT EXISTS agricultural_knowledge (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic               TEXT NOT NULL CHECK (topic IN ('diseases', 'soil', 'irrigation', 'practices', 'harvest', 'calendar')),
  state_lgd_code      TEXT REFERENCES states(lgd_code) ON DELETE CASCADE,
  district_lgd_code   TEXT REFERENCES districts(lgd_code) ON DELETE SET NULL,
  crop_name           TEXT,
  title               TEXT NOT NULL,
  summary             TEXT NOT NULL,
  content             JSONB NOT NULL DEFAULT '{}',
  language            TEXT NOT NULL DEFAULT 'en',
  source_id           UUID REFERENCES agricultural_sources(id),
  publication_date    DATE,
  last_verified_date  DATE,
  verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'awaiting_verification', 'stale'))
);

-- 4. Kisan Call Centre (KCC) Historical Q&A Archive
CREATE TABLE IF NOT EXISTS kcc_qa_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_name      TEXT NOT NULL DEFAULT 'unknown',
  district_name   TEXT NOT NULL DEFAULT 'unknown',
  crop_name       TEXT NOT NULL DEFAULT 'unknown',
  category        TEXT NOT NULL,
  question        TEXT NOT NULL,
  original_answer TEXT NOT NULL,
  language        TEXT NOT NULL DEFAULT 'en',
  record_date     DATE,
  source_url      TEXT DEFAULT 'https://data.gov.in',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Extend consultant_profiles for Pan-India LGD filtering & credentials
ALTER TABLE consultant_profiles
  ADD COLUMN IF NOT EXISTS state_code     TEXT,
  ADD COLUMN IF NOT EXISTS district_code  TEXT,
  ADD COLUMN IF NOT EXISTS state          TEXT,
  ADD COLUMN IF NOT EXISTS district       TEXT,
  ADD COLUMN IF NOT EXISTS qualification  TEXT,
  ADD COLUMN IF NOT EXISTS crop_expertise TEXT[] DEFAULT '{}';

-- 6. Extend government_schemes for Pan-India jurisdiction & provenance
ALTER TABLE government_schemes
  ADD COLUMN IF NOT EXISTS scheme_code          TEXT,
  ADD COLUMN IF NOT EXISTS jurisdiction_type    TEXT DEFAULT 'central' CHECK (jurisdiction_type IN ('central', 'state')),
  ADD COLUMN IF NOT EXISTS applicable_districts TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS focus_categories     TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS application_steps    JSONB DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS required_documents   TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source_name          TEXT,
  ADD COLUMN IF NOT EXISTS source_url           TEXT,
  ADD COLUMN IF NOT EXISTS effective_date       DATE,
  ADD COLUMN IF NOT EXISTS last_verified_date   DATE,
  ADD COLUMN IF NOT EXISTS verification_status  TEXT DEFAULT 'verified';

-- 7. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_districts_state ON districts(state_lgd_code, name);
CREATE INDEX IF NOT EXISTS idx_knowledge_lookup ON agricultural_knowledge(topic, state_lgd_code, crop_name);
CREATE INDEX IF NOT EXISTS idx_kcc_lookup ON kcc_qa_records(state_name, crop_name, category);
CREATE INDEX IF NOT EXISTS idx_consultant_location ON consultant_profiles(state, district, verification_status);

-- 8. Row Level Security (public read for reference tables, admin-managed writes)
ALTER TABLE states ENABLE ROW LEVEL SECURITY;
ALTER TABLE districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE district_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE agricultural_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE crops ENABLE ROW LEVEL SECURITY;
ALTER TABLE crop_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE agricultural_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE kcc_qa_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read states" ON states FOR SELECT USING (true);
CREATE POLICY "Public read districts" ON districts FOR SELECT USING (true);
CREATE POLICY "Public read district_aliases" ON district_aliases FOR SELECT USING (true);
CREATE POLICY "Public read agricultural_sources" ON agricultural_sources FOR SELECT USING (true);
CREATE POLICY "Public read crops" ON crops FOR SELECT USING (true);
CREATE POLICY "Public read crop_regions" ON crop_regions FOR SELECT USING (true);
CREATE POLICY "Public read agricultural_knowledge" ON agricultural_knowledge FOR SELECT USING (true);
CREATE POLICY "Public read kcc_qa_records" ON kcc_qa_records FOR SELECT USING (true);
