-- ═══════════════════════════════════════════════════════════════════════════
-- FarmSphere AI — Row Level Security (RLS) Policies
-- Run AFTER schema.sql
-- These policies ensure no user can access another user's private data.
-- ═══════════════════════════════════════════════════════════════════════════

-- Enable RLS on all tables
ALTER TABLE users                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records        ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log              ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmer_profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE consultant_profiles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE consultant_reviews     ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations       ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmer_ai_context      ENABLE ROW LEVEL SECURITY;
ALTER TABLE crop_health_scores     ENABLE ROW LEVEL SECURITY;
ALTER TABLE crop_calendar_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmer_crop_plans      ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_posts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_comments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE district_insights      ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmer_connections     ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments           ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages               ENABLE ROW LEVEL SECURITY;
ALTER TABLE district_alerts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications          ENABLE ROW LEVEL SECURITY;
ALTER TABLE government_schemes     ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_posts             ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery_items          ENABLE ROW LEVEL SECURITY;
ALTER TABLE news_articles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_cache              ENABLE ROW LEVEL SECURITY;

-- ═══════════════════════════════════════
-- HELPER: Check if current user is admin
-- ═══════════════════════════════════════
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM users
    WHERE id = auth.uid() AND role = 'admin' AND deleted_at IS NULL
  );
$$;

-- Check if current user is a verified consultant
CREATE OR REPLACE FUNCTION is_verified_consultant()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM consultant_profiles
    WHERE user_id = auth.uid() AND verification_status = 'verified'
  );
$$;

-- ═══════════════════════════════════════
-- users
-- ═══════════════════════════════════════
CREATE POLICY "Users: read own row"
  ON users FOR SELECT USING (id = auth.uid());

CREATE POLICY "Users: update own row"
  ON users FOR UPDATE USING (id = auth.uid());

CREATE POLICY "Admins: read all users"
  ON users FOR SELECT USING (is_admin());

-- ═══════════════════════════════════════
-- consent_records
-- ═══════════════════════════════════════
CREATE POLICY "Consent: read own record"
  ON consent_records FOR SELECT USING (user_id = auth.uid());

-- Insert only allowed via service role (backend creates consent record at registration)

-- ═══════════════════════════════════════
-- audit_log
-- ═══════════════════════════════════════
CREATE POLICY "Audit: admins read all"
  ON audit_log FOR SELECT USING (is_admin());

-- ═══════════════════════════════════════
-- farmer_profiles
-- ═══════════════════════════════════════
CREATE POLICY "Farmer profile: read own"
  ON farmer_profiles FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Farmer profile: insert own"
  ON farmer_profiles FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Farmer profile: update own"
  ON farmer_profiles FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "Admin: read all farmer profiles"
  ON farmer_profiles FOR SELECT USING (is_admin());

-- ═══════════════════════════════════════
-- consultant_profiles
-- ═══════════════════════════════════════
-- Verified consultants visible to all logged-in users (for discovery)
CREATE POLICY "Consultant profile: read verified (public)"
  ON consultant_profiles FOR SELECT
  USING (verification_status = 'verified' OR user_id = auth.uid() OR is_admin());

CREATE POLICY "Consultant profile: insert own"
  ON consultant_profiles FOR INSERT WITH CHECK (user_id = auth.uid());

CREATE POLICY "Consultant profile: update own"
  ON consultant_profiles FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "Admin: update any consultant profile"
  ON consultant_profiles FOR UPDATE USING (is_admin());

-- ═══════════════════════════════════════
-- consultant_reviews
-- ═══════════════════════════════════════
CREATE POLICY "Reviews: read all (public)"
  ON consultant_reviews FOR SELECT USING (true);

-- Farmers can only insert reviews for completed appointments they participated in
CREATE POLICY "Reviews: farmer can insert after completed appointment"
  ON consultant_reviews FOR INSERT WITH CHECK (
    farmer_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM appointments
      WHERE id = appointment_id
        AND farmer_id = auth.uid()
        AND status = 'completed'
    )
  );

-- ═══════════════════════════════════════
-- ai_conversations
-- ═══════════════════════════════════════
CREATE POLICY "AI conversations: own only"
  ON ai_conversations FOR ALL USING (user_id = auth.uid());

-- ═══════════════════════════════════════
-- farmer_ai_context
-- ═══════════════════════════════════════
CREATE POLICY "AI context: read own"
  ON farmer_ai_context FOR SELECT USING (user_id = auth.uid());

-- Service role (backend) handles inserts/updates via service key

-- ═══════════════════════════════════════
-- crop_health_scores
-- ═══════════════════════════════════════
CREATE POLICY "Crop health: read own"
  ON crop_health_scores FOR SELECT USING (farmer_id = auth.uid());

-- ═══════════════════════════════════════
-- crop_calendar_templates
-- ═══════════════════════════════════════
CREATE POLICY "Calendar templates: read all"
  ON crop_calendar_templates FOR SELECT USING (true);

CREATE POLICY "Calendar templates: admin manages"
  ON crop_calendar_templates FOR ALL USING (is_admin());

-- ═══════════════════════════════════════
-- farmer_crop_plans
-- ═══════════════════════════════════════
CREATE POLICY "Crop plans: own only"
  ON farmer_crop_plans FOR ALL USING (farmer_id = auth.uid());

-- ═══════════════════════════════════════
-- community_posts
-- ═══════════════════════════════════════
CREATE POLICY "Posts: read all non-deleted"
  ON community_posts FOR SELECT USING (deleted_at IS NULL);

CREATE POLICY "Posts: insert as self"
  ON community_posts FOR INSERT WITH CHECK (author_id = auth.uid());

CREATE POLICY "Posts: update own"
  ON community_posts FOR UPDATE USING (author_id = auth.uid());

CREATE POLICY "Posts: soft-delete own or admin"
  ON community_posts FOR UPDATE
  USING (author_id = auth.uid() OR is_admin());

-- ═══════════════════════════════════════
-- community_comments
-- ═══════════════════════════════════════
CREATE POLICY "Comments: read all non-deleted"
  ON community_comments FOR SELECT USING (deleted_at IS NULL);

CREATE POLICY "Comments: insert as self"
  ON community_comments FOR INSERT WITH CHECK (author_id = auth.uid());

CREATE POLICY "Comments: update own or admin"
  ON community_comments FOR UPDATE
  USING (author_id = auth.uid() OR is_admin());

-- ═══════════════════════════════════════
-- district_insights (aggregated, public)
-- ═══════════════════════════════════════
CREATE POLICY "District insights: read all"
  ON district_insights FOR SELECT USING (true);

-- ═══════════════════════════════════════
-- farmer_connections
-- ═══════════════════════════════════════
CREATE POLICY "Connections: read own"
  ON farmer_connections FOR SELECT
  USING (requester_id = auth.uid() OR receiver_id = auth.uid());

CREATE POLICY "Connections: insert as requester"
  ON farmer_connections FOR INSERT WITH CHECK (requester_id = auth.uid());

CREATE POLICY "Connections: update (receiver accepts/rejects)"
  ON farmer_connections FOR UPDATE
  USING (receiver_id = auth.uid() OR requester_id = auth.uid());

-- ═══════════════════════════════════════
-- appointments
-- ═══════════════════════════════════════
CREATE POLICY "Appointments: read own"
  ON appointments FOR SELECT
  USING (farmer_id = auth.uid() OR consultant_id = auth.uid());

CREATE POLICY "Appointments: farmer creates"
  ON appointments FOR INSERT WITH CHECK (farmer_id = auth.uid());

CREATE POLICY "Appointments: both parties can update"
  ON appointments FOR UPDATE
  USING (farmer_id = auth.uid() OR consultant_id = auth.uid());

-- ═══════════════════════════════════════
-- messages
-- ═══════════════════════════════════════
CREATE POLICY "Messages: read own conversations"
  ON messages FOR SELECT
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());

CREATE POLICY "Messages: insert as sender"
  ON messages FOR INSERT WITH CHECK (sender_id = auth.uid());

-- ═══════════════════════════════════════
-- district_alerts
-- ═══════════════════════════════════════
CREATE POLICY "Alerts: read all active"
  ON district_alerts FOR SELECT USING (is_active = true);

CREATE POLICY "Alerts: admin manages"
  ON district_alerts FOR ALL USING (is_admin());

-- ═══════════════════════════════════════
-- notifications
-- ═══════════════════════════════════════
CREATE POLICY "Notifications: read own"
  ON notifications FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Notifications: mark own as read"
  ON notifications FOR UPDATE USING (user_id = auth.uid());

-- ═══════════════════════════════════════
-- government_schemes (public read, admin manages)
-- ═══════════════════════════════════════
CREATE POLICY "Schemes: read all active"
  ON government_schemes FOR SELECT USING (is_active = true);

CREATE POLICY "Schemes: admin manages"
  ON government_schemes FOR ALL USING (is_admin());

-- ═══════════════════════════════════════
-- blog_posts
-- ═══════════════════════════════════════
CREATE POLICY "Blog: read all published non-deleted"
  ON blog_posts FOR SELECT
  USING (deleted_at IS NULL AND published_at IS NOT NULL AND published_at <= now());

CREATE POLICY "Blog: admin or verified consultant can insert"
  ON blog_posts FOR INSERT
  WITH CHECK (is_admin() OR is_verified_consultant());

CREATE POLICY "Blog: author or admin can update"
  ON blog_posts FOR UPDATE
  USING (author_id = auth.uid() OR is_admin());

-- ═══════════════════════════════════════
-- gallery_items (public read, admin manages)
-- ═══════════════════════════════════════
CREATE POLICY "Gallery: read non-deleted"
  ON gallery_items FOR SELECT USING (deleted_at IS NULL);

CREATE POLICY "Gallery: admin manages"
  ON gallery_items FOR ALL USING (is_admin());

-- ═══════════════════════════════════════
-- news_articles (public read, service manages)
-- ═══════════════════════════════════════
CREATE POLICY "News: read all"
  ON news_articles FOR SELECT USING (true);

-- ═══════════════════════════════════════
-- api_cache (service role only — no direct client access)
-- ═══════════════════════════════════════
CREATE POLICY "Cache: deny all direct client access"
  ON api_cache FOR ALL USING (false);
-- Note: api_cache is only accessed via service role key in the backend
