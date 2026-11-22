-- ═══════════════════════════════════════════════════════════════════════════
-- FarmSphere AI — Complete Database Schema
-- Target: Supabase (PostgreSQL 15+)
-- Run this migration first, then rls-policies.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ═══════════════════════════════════════
-- CORE TABLES
-- ═══════════════════════════════════════

-- Base user record (all roles)
CREATE TABLE users (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone        TEXT UNIQUE,                                 -- Primary for farmers
  email        TEXT UNIQUE,                                 -- Primary for admins/consultants
  role         TEXT NOT NULL CHECK (role IN ('farmer', 'consultant', 'admin')),
  language     TEXT NOT NULL DEFAULT 'en'
                 CHECK (language IN ('en', 'hi', 'kn', 'mr', 'te')),
  deleted_at   TIMESTAMPTZ,                                 -- Soft delete (DPDP)
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- DPDP Act 2023 — Consent records
CREATE TABLE consent_records (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consent_given  BOOLEAN NOT NULL,
  policy_version TEXT NOT NULL DEFAULT '1.0',
  consented_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Admin action audit trail
CREATE TABLE audit_log (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id     UUID NOT NULL REFERENCES users(id),
  action       TEXT NOT NULL,        -- e.g. 'verify_consultant', 'suspend_user'
  target_table TEXT,
  target_id    UUID,
  metadata     JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════
-- FARMER PROFILE
-- ═══════════════════════════════════════

CREATE TABLE farmer_profiles (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name             TEXT,
  country          TEXT NOT NULL DEFAULT 'India',
  state            TEXT,
  district         TEXT,
  land_size_acres  NUMERIC(8,2),
  primary_crops    TEXT[],
  soil_type        TEXT,
  farm_photo_url   TEXT,
  onboarding_done  BOOLEAN DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════
-- CONSULTANT PROFILE
-- ═══════════════════════════════════════

CREATE TABLE consultant_profiles (
  user_id              UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name                 TEXT,
  bio                  TEXT,
  specializations      TEXT[],
  languages            TEXT[],
  experience_years     INT,
  profile_photo_url    TEXT,
  verification_status  TEXT NOT NULL DEFAULT 'pending'
                         CHECK (verification_status IN ('pending', 'verified', 'suspended')),
  rating               NUMERIC(3, 2) DEFAULT 0.00,
  review_count         INT DEFAULT 0,
  verified_at          TIMESTAMPTZ,
  deleted_at           TIMESTAMPTZ
);

-- Consultant reviews (unlocked after completed appointment)
CREATE TABLE consultant_reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id  UUID NOT NULL UNIQUE,  -- FK added below after appointments table
  farmer_id       UUID NOT NULL REFERENCES users(id),
  consultant_id   UUID NOT NULL REFERENCES users(id),
  rating          INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════
-- AI & FARMER MEMORY
-- ═══════════════════════════════════════

-- Session-based AI conversation history (not persisted beyond 30 days)
CREATE TABLE ai_conversations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  messages    JSONB NOT NULL DEFAULT '[]',   -- Array of {role, content, timestamp}
  language    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Long-term AI memory — ONLY relevant context, not full transcripts
CREATE TABLE farmer_ai_context (
  user_id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  recent_topics    JSONB DEFAULT '[]',       -- Max 3 topic summaries (rolling)
  last_updated     TIMESTAMPTZ DEFAULT now(),
  context_version  INT DEFAULT 1
);

-- Weekly Crop Health Score
CREATE TABLE crop_health_scores (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score        INT NOT NULL CHECK (score BETWEEN 0 AND 100),
  explanation  TEXT,
  trend        TEXT CHECK (trend IN ('up', 'stable', 'down')),
  factors      JSONB DEFAULT '{}',           -- Breakdown of scoring factors
  computed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════
-- CROP CALENDAR
-- ═══════════════════════════════════════

-- Admin-seeded task templates per crop + season
CREATE TABLE crop_calendar_templates (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_type  TEXT NOT NULL,
  region     TEXT DEFAULT 'all',             -- state name or 'all'
  season     TEXT CHECK (season IN ('kharif', 'rabi', 'zaid')),
  tasks      JSONB NOT NULL DEFAULT '[]'     -- [{day_offset, title, description, type, category}]
);

-- Farmer-specific crop plans (hydrated from templates)
CREATE TABLE farmer_crop_plans (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop_type              TEXT NOT NULL,
  sow_date               DATE,
  expected_harvest_date  DATE,
  tasks                  JSONB DEFAULT '[]', -- [{...template task, due_date, completed, completed_at}]
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════
-- COMMUNITY & SOCIAL
-- ═══════════════════════════════════════

CREATE TABLE community_posts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id      UUID REFERENCES users(id) ON DELETE SET NULL, -- SET NULL = anonymise, not delete
  title          TEXT NOT NULL,
  content        TEXT NOT NULL,
  tags           TEXT[],
  language       TEXT DEFAULT 'en',
  likes_count    INT DEFAULT 0,
  comments_count INT DEFAULT 0,
  deleted_at     TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE community_comments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id     UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  author_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  content     TEXT NOT NULL,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- District-level aggregated insights (NEVER individual data)
CREATE TABLE district_insights (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  district       TEXT NOT NULL,
  state          TEXT NOT NULL,
  crop_type      TEXT,
  insight_type   TEXT CHECK (insight_type IN ('disease', 'weather', 'market')),
  description    TEXT NOT NULL,
  affected_count INT DEFAULT 0,
  week_of        DATE NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(district, state, crop_type, insight_type, week_of)
);

-- Ask Nearby Farmer — peer connection requests
CREATE TABLE farmer_connections (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status        TEXT DEFAULT 'pending'
                  CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(requester_id, receiver_id)
);

-- ═══════════════════════════════════════
-- APPOINTMENTS
-- ═══════════════════════════════════════

CREATE TABLE appointments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id       UUID NOT NULL REFERENCES users(id),
  consultant_id   UUID NOT NULL REFERENCES users(id),
  scheduled_at    TIMESTAMPTZ NOT NULL,
  status          TEXT DEFAULT 'pending'
                    CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Now add the FK from consultant_reviews → appointments
ALTER TABLE consultant_reviews
  ADD CONSTRAINT fk_review_appointment
  FOREIGN KEY (appointment_id) REFERENCES appointments(id);

-- ═══════════════════════════════════════
-- MESSAGING
-- ═══════════════════════════════════════

CREATE TABLE messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id    UUID NOT NULL REFERENCES users(id),
  receiver_id  UUID NOT NULL REFERENCES users(id),
  content      TEXT NOT NULL,
  language     TEXT,
  is_read      BOOLEAN DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════
-- ALERTS & NOTIFICATIONS
-- ═══════════════════════════════════════

CREATE TABLE district_alerts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title             TEXT NOT NULL,
  body              TEXT NOT NULL,
  alert_type        TEXT NOT NULL
                      CHECK (alert_type IN ('emergency', 'disease', 'weather', 'scheme')),
  target_districts  TEXT[],             -- Empty = all districts
  target_states     TEXT[],             -- Empty = all states
  is_active         BOOLEAN DEFAULT true,
  created_by        UUID NOT NULL REFERENCES users(id),
  expires_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  type        TEXT NOT NULL
                CHECK (type IN ('emergency', 'reminder', 'scheme', 'ai', 'system')),
  language    TEXT NOT NULL DEFAULT 'en',
  is_read     BOOLEAN DEFAULT false,
  link        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════
-- CONTENT
-- ═══════════════════════════════════════

CREATE TABLE government_schemes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title               TEXT NOT NULL,
  description         TEXT,
  eligibility         TEXT,
  benefit_amount      TEXT,
  deadline            DATE,
  applicable_states   TEXT[],
  applicable_crops    TEXT[],
  scheme_url          TEXT,
  language            TEXT DEFAULT 'en',
  is_active           BOOLEAN DEFAULT true,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE blog_posts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id        UUID NOT NULL REFERENCES users(id),  -- admin or verified consultant
  title            TEXT NOT NULL,
  slug             TEXT UNIQUE NOT NULL,
  content          TEXT,
  cover_image_url  TEXT,
  language         TEXT DEFAULT 'en',
  deleted_at       TIMESTAMPTZ,
  published_at     TIMESTAMPTZ
);

CREATE TABLE gallery_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url   TEXT NOT NULL,
  caption     TEXT,
  category    TEXT,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE news_articles (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         TEXT NOT NULL,
  summary       TEXT,
  url           TEXT NOT NULL UNIQUE,
  source        TEXT,
  language      TEXT DEFAULT 'en',
  published_at  TIMESTAMPTZ,
  tags          TEXT[]
);

-- ═══════════════════════════════════════
-- CACHE
-- ═══════════════════════════════════════

CREATE TABLE api_cache (
  key         TEXT PRIMARY KEY,
  data        JSONB NOT NULL,
  fetched_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);

-- ═══════════════════════════════════════
-- INDEXES (performance)
-- ═══════════════════════════════════════

-- Users
CREATE INDEX idx_users_role ON users(role) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_phone ON users(phone);

-- Farmer profiles
CREATE INDEX idx_farmer_district ON farmer_profiles(district, state);
CREATE INDEX idx_farmer_crops ON farmer_profiles USING gin(primary_crops);

-- Notifications (primary query pattern: by user + unread)
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at DESC);

-- Messages (conversation fetch)
CREATE INDEX idx_messages_sender ON messages(sender_id, created_at DESC);
CREATE INDEX idx_messages_receiver ON messages(receiver_id, created_at DESC);

-- Community posts
CREATE INDEX idx_posts_created ON community_posts(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_posts_tags ON community_posts USING gin(tags);

-- District insights
CREATE INDEX idx_insights_district ON district_insights(district, state, week_of DESC);

-- Crop health scores (latest per farmer)
CREATE INDEX idx_crop_health_farmer ON crop_health_scores(farmer_id, computed_at DESC);

-- Appointments
CREATE INDEX idx_appointments_farmer ON appointments(farmer_id, scheduled_at DESC);
CREATE INDEX idx_appointments_consultant ON appointments(consultant_id, scheduled_at DESC);

-- Consultant profiles (discovery: only show verified)
CREATE INDEX idx_consultant_verified ON consultant_profiles(verification_status, rating DESC)
  WHERE verification_status = 'verified';

-- Blog posts
CREATE INDEX idx_blog_slug ON blog_posts(slug) WHERE deleted_at IS NULL;
CREATE INDEX idx_blog_published ON blog_posts(published_at DESC) WHERE deleted_at IS NULL AND published_at IS NOT NULL;

-- API cache (expiry cleanup)
CREATE INDEX idx_cache_expires ON api_cache(expires_at);

-- District alerts (active only)
CREATE INDEX idx_alerts_active ON district_alerts(is_active, expires_at) WHERE is_active = true;

-- ═══════════════════════════════════════
-- TRIGGERS
-- ═══════════════════════════════════════

-- Auto-create matching public.users record when a new Supabase Auth user is created.
-- Ensures public.users.id strictly matches auth.users.id (auth.uid()).
-- Fails Auth user creation clearly if a phone/email conflict prevents safe matching.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
DECLARE
  user_language TEXT;
  conflicting_user_id UUID;
BEGIN
  -- Validate language if provided in user metadata, fallback to 'en'
  user_language := COALESCE(NEW.raw_user_meta_data->>'language', 'en');
  IF user_language NOT IN ('en', 'hi', 'kn', 'mr', 'te') THEN
    user_language := 'en';
  END IF;

  -- 1. Check for phone number conflict with an existing public.users record
  IF NEW.phone IS NOT NULL THEN
    SELECT id INTO conflicting_user_id
    FROM public.users
    WHERE phone = NEW.phone AND id <> NEW.id
    LIMIT 1;

    IF conflicting_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'Authentication synchronization conflict: phone number % is already linked to public user %. Cannot create new Auth user without manual resolution.',
        NEW.phone, conflicting_user_id
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  -- 2. Check for email conflict with an existing public.users record
  IF NEW.email IS NOT NULL THEN
    SELECT id INTO conflicting_user_id
    FROM public.users
    WHERE LOWER(email) = LOWER(NEW.email) AND id <> NEW.id
    LIMIT 1;

    IF conflicting_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'Authentication synchronization conflict: email address % is already linked to public user %. Cannot create new Auth user without manual resolution.',
        NEW.email, conflicting_user_id
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  -- 3. Security check: Never trust raw_user_meta_data for elevated roles ('consultant', 'admin').
  -- New users always default to 'farmer'. Privileged roles must be assigned through trusted backend operations.
  INSERT INTO public.users (id, phone, email, role, language)
  VALUES (
    NEW.id,
    NEW.phone,
    NEW.email,
    'farmer',
    user_language
  )
  ON CONFLICT (id) DO UPDATE SET
    phone = COALESCE(EXCLUDED.phone, public.users.phone),
    email = COALESCE(EXCLUDED.email, public.users.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

-- Trigger: execute after insert on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ═══════════════════════════════════════
-- BACKFILL: Existing Supabase Auth Users
-- ═══════════════════════════════════════
-- Safely backfills pre-existing auth.users into public.users when schema is applied.
-- Uses auth.users.id directly for public.users.id.
-- Reports any conflicting records requiring manual resolution.
DO $$
DECLARE
  conflict_record RECORD;
  backfilled_count INT := 0;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) THEN

    -- 1. Identify and visibly report all auth.users with phone or email conflicts
    FOR conflict_record IN
      SELECT
        au.id AS auth_user_id,
        au.phone AS auth_phone,
        au.email AS auth_email,
        pu.id AS conflicting_public_user_id,
        CASE
          WHEN au.phone IS NOT NULL AND pu.phone = au.phone THEN 'phone ' || au.phone
          WHEN au.email IS NOT NULL AND LOWER(pu.email) = LOWER(au.email) THEN 'email ' || au.email
        END AS conflict_detail
      FROM auth.users au
      JOIN public.users pu ON (
        (au.phone IS NOT NULL AND pu.phone = au.phone AND pu.id <> au.id) OR
        (au.email IS NOT NULL AND LOWER(pu.email) = LOWER(au.email) AND pu.id <> au.id)
      )
      WHERE NOT EXISTS (SELECT 1 FROM public.users existing_exact WHERE existing_exact.id = au.id)
    LOOP
      RAISE WARNING 'BACKFILL CONFLICT: Auth user % cannot be synced because % is already linked to existing public user %. Manual resolution required.',
        conflict_record.auth_user_id,
        conflict_record.conflict_detail,
        conflict_record.conflicting_public_user_id;
    END LOOP;

    -- 2. Backfill all un-synced auth.users that have no uniqueness conflicts
    WITH inserted AS (
      INSERT INTO public.users (id, phone, email, role, language)
      SELECT
        au.id,
        au.phone,
        au.email,
        'farmer' AS role,
        'en' AS language
      FROM auth.users au
      WHERE NOT EXISTS (
        SELECT 1 FROM public.users pu WHERE pu.id = au.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.users pu2
        WHERE (au.phone IS NOT NULL AND pu2.phone = au.phone AND pu2.id <> au.id)
           OR (au.email IS NOT NULL AND LOWER(pu2.email) = LOWER(au.email) AND pu2.id <> au.id)
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    )
    SELECT COUNT(*) INTO backfilled_count FROM inserted;

    RAISE NOTICE 'Safe backfill complete: % existing auth user(s) synced to public.users.', backfilled_count;

  END IF;
END $$;

-- Auto-update ai_conversations.updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ai_conversations_updated
  BEFORE UPDATE ON ai_conversations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-recalculate consultant rating after review insert/update
CREATE OR REPLACE FUNCTION refresh_consultant_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE consultant_profiles
  SET
    rating       = (SELECT AVG(rating) FROM consultant_reviews WHERE consultant_id = NEW.consultant_id),
    review_count = (SELECT COUNT(*)    FROM consultant_reviews WHERE consultant_id = NEW.consultant_id)
  WHERE user_id = NEW.consultant_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_refresh_consultant_rating
  AFTER INSERT OR UPDATE ON consultant_reviews
  FOR EACH ROW EXECUTE FUNCTION refresh_consultant_rating();
