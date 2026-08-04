/**
 * NotificationService — multi-channel delivery (in-app + email).
 * Future channels: FCM (push), WhatsApp (Phase 4).
 */

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Create an in-app notification for a single user.
 *
 * @param {object} opts
 * @param {string} opts.userId
 * @param {string} opts.title - in farmer's language
 * @param {string} opts.body - in farmer's language
 * @param {string} opts.type - 'emergency' | 'reminder' | 'scheme' | 'ai' | 'system'
 * @param {string} opts.language
 * @param {string} [opts.link] - deep link (e.g. '/farmer/schemes/123')
 */
async function createInAppNotification({ userId, title, body, type, language, link }) {
  const { error } = await supabase.from('notifications').insert({
    user_id: userId,
    title,
    body,
    type,
    language,
    link,
    is_read: false,
  });
  if (error) console.error('[NOTIFICATION SERVICE]', error);
}

/**
 * Create notifications for multiple users at once (e.g. district alert).
 */
async function createBulkNotifications(notifications) {
  const { error } = await supabase.from('notifications').insert(notifications);
  if (error) console.error('[BULK NOTIFICATION SERVICE]', error);
}

/**
 * Send an email notification via Resend.
 * TODO: implement Resend integration.
 */
async function sendEmail({ to, subject, htmlBody }) {
  // TODO: integrate Resend API (https://resend.com)
  console.log(`[EMAIL STUB] To: ${to} | Subject: ${subject}`);
}

module.exports = { createInAppNotification, createBulkNotifications, sendEmail };
