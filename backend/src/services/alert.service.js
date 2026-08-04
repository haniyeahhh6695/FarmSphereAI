/**
 * Emergency Alert Service — creates district-targeted alerts and bulk notifications.
 */
const { createClient } = require('@supabase/supabase-js');
const notificationService = require('./notification.service');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Publish an emergency alert and notify all affected farmers.
 */
async function publishAlert({ title, body, alertType, targetDistricts, targetStates, createdBy, expiresAt }) {
  // TODO: insert into district_alerts
  // TODO: query farmers in targetDistricts/targetStates
  // TODO: bulk-create notifications for all affected farmers
  // TODO: write audit_log entry
  throw new Error('Not implemented yet');
}

/**
 * Get active alerts for a given district.
 */
async function getActiveAlerts(district, state) {
  const { data, error } = await supabase
    .from('district_alerts')
    .select('*')
    .eq('is_active', true)
    .gt('expires_at', new Date().toISOString())
    .or(`target_districts.cs.{${district}},target_states.cs.{${state}}`);

  if (error) throw error;
  return data || [];
}

module.exports = { publishAlert, getActiveAlerts };
