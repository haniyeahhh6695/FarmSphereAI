/**
 * Auth routes — registration (phone OTP + email), login, logout, token refresh.
 * DPDP: consent is recorded at registration.
 */
const express = require('express');
const router = express.Router();

// POST /api/auth/register — create new user account
router.post('/register', async (req, res) => {
  // TODO: validate phone/email + role
  // TODO: verify OTP (phone) or create email user via Supabase Auth
  // TODO: insert into users table with role + language
  // TODO: record consent in consent_records table (DPDP)
  // TODO: begin onboarding — return session token
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/auth/send-otp — send phone OTP (farmers)
router.post('/send-otp', async (req, res) => {
  // TODO: validate Indian phone number (+91XXXXXXXXXX)
  // TODO: call Supabase Auth signInWithOtp({ phone })
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/auth/verify-otp — verify OTP and return session
router.post('/verify-otp', async (req, res) => {
  // TODO: call Supabase Auth verifyOtp({ phone, token, type: 'sms' })
  // TODO: return session + user record
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/auth/login — email login (consultants and admins)
router.post('/login', async (req, res) => {
  // TODO: call Supabase Auth signInWithPassword({ email, password })
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/auth/logout
router.post('/logout', async (req, res) => {
  // TODO: invalidate Supabase session
  res.status(501).json({ message: 'Not implemented yet' });
});

// DELETE /api/auth/delete-account — DPDP right to erasure
router.delete('/delete-account', async (req, res) => {
  // TODO: require OTP re-verification
  // TODO: soft-delete personal data: set users.deleted_at
  // TODO: anonymize community posts (author_id = null)
  // TODO: hard-delete messages, AI conversations, profiles
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
