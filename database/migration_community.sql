-- ═══════════════════════════════════════════════════════════════════════════
-- FarmSphere AI — Multimedia Community Upgrade Migration
-- Run on Supabase PostgreSQL database
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Add multimedia & language columns to community_posts
ALTER TABLE community_posts 
  ADD COLUMN IF NOT EXISTS audio_url TEXT,
  ADD COLUMN IF NOT EXISTS media_urls TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS original_language TEXT DEFAULT 'en';

-- 2. Create persistent likes table
CREATE TABLE IF NOT EXISTS community_post_likes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id     UUID NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(post_id, user_id)
);

-- Index for fast user like check
CREATE INDEX IF NOT EXISTS idx_post_likes_lookup ON community_post_likes(post_id, user_id);

-- 3. Enable RLS and add policies
ALTER TABLE community_post_likes ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Likes: read all') THEN
    CREATE POLICY "Likes: read all" ON community_post_likes FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Likes: insert own') THEN
    CREATE POLICY "Likes: insert own" ON community_post_likes FOR INSERT WITH CHECK (user_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Likes: delete own') THEN
    CREATE POLICY "Likes: delete own" ON community_post_likes FOR DELETE USING (user_id = auth.uid());
  END IF;
END $$;
