/**
 * Auth routes
 *
 * Endpoints
 *   POST   /api/auth/send-otp       – Send phone OTP to farmer
 *   POST   /api/auth/verify-otp     – Verify OTP → create/login farmer session
 *   POST   /api/auth/register       – Email registration for consultants
 *   POST   /api/auth/login          – Email login for consultants & admins
 *   POST   /api/auth/logout         – Invalidate session
 *   DELETE /api/auth/delete-account – DPDP right to erasure (re-auth required)
 *
 * Auth strategy
 *   Farmers    → Phone OTP (verify-otp creates the account on first use)
 *   Consultants → Email + password (register then login)
 *   Admins     → Email + password (account created manually in Supabase dashboard)
 */

'use strict';

const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const router = express.Router();

// ── Supabase admin client (service role — never sent to client) ────────────
const defaultSupabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ── Supabase anon client (for authenticating user sessions) ─────────────────
const defaultSupabaseAnon = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
);

function getClients(req) {
  return {
    supabase: req?.app?.locals?.supabase || defaultSupabase,
    supabaseAnon: req?.app?.locals?.supabaseAnon || defaultSupabaseAnon,
  };
}

// ── Development-Only Simulated OTP Store & Helpers ────────────────────────
const DEMO_OTP_TTL_MS = 5 * 60 * 1000;          // 5 minutes
const DEMO_OTP_RESEND_COOLDOWN_MS = 30 * 1000;  // 30 seconds
const DEMO_OTP_MAX_ATTEMPTS = 5;
const demoOtpStore = new Map();

function isDemoOtpEnabled() {
  if (process.env.NODE_ENV !== 'development') {
    return false;
  }
  if (process.env.DEMO_OTP_ENABLED === 'false') {
    return false;
  }
  return (
    process.env.DEMO_OTP_ENABLED === 'true' ||
    process.env.DEMO_AUTH_ENABLED === 'true'
  );
}

function generateSixDigitOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOtp(phone, otp) {
  return crypto.createHash('sha256').update(`${phone}:${otp}`).digest('hex');
}

function verifyOtpHash(phone, otp, expectedHash) {
  const actual = Buffer.from(hashOtp(phone, otp), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function getRegistrationSecret() {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.JWT_SECRET ||
    'farmsphere-dev-registration-secret'
  );
}

function getDevCredentialsForPhone(phone) {
  const digits = phone.replace(/\D/g, '');
  const syntheticEmail = `farmer-${digits}@demo.farmsphere.local`;
  const hmac = crypto
    .createHmac('sha256', getRegistrationSecret())
    .update(`dev-pass:${digits}`)
    .digest('hex')
    .slice(0, 24);
  const password = `Fs!${hmac}9a`;
  return { email: syntheticEmail, password };
}

async function issueDevSessionForPhone(supabase, supabaseAnon, phone, existingUser = null, metadata = {}) {
  const { email: syntheticEmail, password } = getDevCredentialsForPhone(phone);
  let targetUserId = existingUser?.id || null;
  let targetEmail = existingUser?.email || syntheticEmail;

  if (!targetUserId) {
    const { data: usersList, error: listError } = await supabase.auth.admin.listUsers();
    if (listError) {
      throw new Error(`Failed to inspect auth users: ${listError.message}`);
    }
    const found = usersList?.users?.find(
      (u) => u.phone === phone || (u.email && u.email.toLowerCase() === syntheticEmail)
    );
    if (found) {
      targetUserId = found.id;
      targetEmail = found.email || syntheticEmail;
    }
  }

  if (!targetUserId) {
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: targetEmail,
      phone,
      password,
      email_confirm: true,
      phone_confirm: true,
      user_metadata: {
        role: 'farmer',
        is_demo_otp: true,
        ...metadata,
      },
    });
    if (createError || !created?.user) {
      throw new Error(`Failed to create auth user: ${createError?.message || 'Unknown error'}`);
    }
    targetUserId = created.user.id;
  } else {
    const { error: updateErr } = await supabase.auth.admin.updateUserById(targetUserId, {
      email: targetEmail,
      password,
      email_confirm: true,
      phone_confirm: true,
      ...(Object.keys(metadata).length > 0 ? { user_metadata: metadata } : {}),
    });
    if (updateErr) {
      throw new Error(`Failed to prepare auth session: ${updateErr.message}`);
    }
  }

  const { data: signInData, error: signInError } = await supabaseAnon.auth.signInWithPassword({
    email: targetEmail,
    password,
  });

  if (signInError || !signInData?.session) {
    throw new Error(`Failed to issue authenticated session: ${signInError?.message || 'No session'}`);
  }

  return {
    userId: targetUserId,
    email: targetEmail,
    session: signInData.session,
  };
}


// ── Validation helpers ────────────────────────────────────────────────────

const VALID_ROLES     = ['farmer', 'consultant'];
const VALID_LANGUAGES = ['en', 'hi', 'kn', 'mr', 'te'];
// E.164 Indian mobile numbers: +91 followed by 10 digits (6-9 first digit)
const INDIAN_PHONE_RE = /^\+91[6-9]\d{9}$/;

function isValidPhone(phone) {
  return typeof phone === 'string' && INDIAN_PHONE_RE.test(phone.trim());
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isStrongPassword(password) {
  // Min 8 chars, at least one letter and one number
  return typeof password === 'string' && password.length >= 8 &&
    /[a-zA-Z]/.test(password) && /\d/.test(password);
}

/**
 * Extract the Bearer token from the Authorization header.
 * Returns null when absent or malformed.
 */
function extractToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

// ── Helper: upsert the public users row after Supabase Auth creates the account
async function upsertUserRow({ id, phone, email, role, language }, supabase = defaultSupabase) {
  if (!id) throw new Error('Cannot upsert user record without id');

  const normalizedPhone = phone ? phone.trim() : null;
  const normalizedEmail = email ? email.trim().toLowerCase() : null;

  // 1. Verify phone uniqueness conflict safely (never overwrite/reassign another user's record)
  if (normalizedPhone) {
    const { data: existingByPhone, error: phoneErr } = await supabase
      .from('users')
      .select('id, phone')
      .eq('phone', normalizedPhone)
      .maybeSingle();

    if (phoneErr) {
      throw new Error(`Database error verifying phone uniqueness: ${phoneErr.message}`);
    }

    if (existingByPhone && existingByPhone.id !== id) {
      throw new Error(
        `Phone uniqueness conflict: phone ${normalizedPhone} is already registered under existing user ID ${existingByPhone.id}. Manual verification required before reassignment.`
      );
    }
  }

  // 2. Verify email uniqueness conflict safely (never overwrite/reassign another user's record)
  if (normalizedEmail) {
    const { data: existingByEmail, error: emailErr } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (emailErr) {
      throw new Error(`Database error verifying email uniqueness: ${emailErr.message}`);
    }

    if (existingByEmail && existingByEmail.id !== id) {
      throw new Error(
        `Email uniqueness conflict: email ${normalizedEmail} is already registered under existing user ID ${existingByEmail.id}. Manual verification required before reassignment.`
      );
    }
  }

  // 3. Upsert record with matching auth.users.id
  const { error } = await supabase
    .from('users')
    .upsert(
      {
        id,
        phone: normalizedPhone,
        email: normalizedEmail,
        role,
        language: language || 'en',
      },
      { onConflict: 'id' }
    );

  if (error) throw new Error(`Failed to create or update user record: ${error.message}`);
}

// ── Helper: record DPDP consent
async function recordConsent(userId, policyVersion = '1.0', supabase = defaultSupabase) {
  const { error } = await supabase.from('consent_records').insert({
    user_id:        userId,
    consent_given:  true,
    policy_version: policyVersion,
  });
  if (error) throw new Error(`Failed to record consent: ${error.message}`);
}

// ── Helper: create an empty profile shell for the given role
async function createProfileShell(userId, role, supabase = defaultSupabase) {
  if (role === 'farmer') {
    await supabase
      .from('farmer_profiles')
      .upsert({ user_id: userId }, { onConflict: 'user_id' });
  } else if (role === 'consultant') {
    await supabase
      .from('consultant_profiles')
      .upsert(
        { user_id: userId, verification_status: 'pending' },
        { onConflict: 'user_id' }
      );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/send-otp
// Body: { phone: '+91XXXXXXXXXX' }
//
// In development with DEMO_OTP_ENABLED (or DEMO_AUTH_ENABLED), generates a
// random 6-digit OTP stored server-side for 5 minutes (no SMS sent).
// In production, always delegates to Supabase Auth SMS OTP.
// ─────────────────────────────────────────────────────────────────────────────
router.post('/send-otp', async (req, res) => {
  try {
    const { supabase } = getClients(req);
    const { phone } = req.body || {};

    if (!phone) {
      return res.status(400).json({ error: 'phone is required' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({
        error: 'Invalid phone number. Provide an Indian mobile number in E.164 format (+91XXXXXXXXXX).',
      });
    }

    const trimmedPhone = phone.trim();

    // ── Development-Only Simulated OTP Branch ──
    if (isDemoOtpEnabled()) {
      const now = Date.now();
      const existing = demoOtpStore.get(trimmedPhone);
      if (existing && now - existing.lastSentAt < DEMO_OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil(
          (DEMO_OTP_RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000
        );
        return res.status(429).json({
          error: `Please wait ${retryAfterSeconds}s before requesting a new OTP.`,
          retryAfterSeconds,
        });
      }

      const otp = generateSixDigitOtp();
      demoOtpStore.set(trimmedPhone, {
        otpHash: hashOtp(trimmedPhone, otp),
        expiresAt: now + DEMO_OTP_TTL_MS,
        attempts: 0,
        lastSentAt: now,
      });

      return res.json({
        message: 'Simulated demo OTP generated. No SMS was sent.',
        phone: trimmedPhone,
        demo_mode: true,
        demo_otp: otp,
        demo_label: 'DEMO OTP — NO SMS SENT',
        expires_in_seconds: Math.floor(DEMO_OTP_TTL_MS / 1000),
        resend_cooldown_seconds: Math.floor(DEMO_OTP_RESEND_COOLDOWN_MS / 1000),
      });
    }

    const { error } = await supabase.auth.signInWithOtp({
      phone: trimmedPhone,
    });

    if (error) {
      if (error.message?.toLowerCase().includes('rate')) {
        return res.status(429).json({ error: 'Too many OTP requests. Please wait a few minutes.' });
      }
      throw error;
    }

    return res.json({
      message: 'OTP sent successfully. Valid for 10 minutes.',
      phone: trimmedPhone,
      demo_mode: false,
    });
  } catch (err) {
    console.error('[AUTH] send-otp error:', err.message);
    return res.status(500).json({ error: 'Failed to send OTP. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/verify-otp
// Body: { phone, token, role?, language?, consent_given? }
//
// Verifies the OTP.
// - Existing farmer with completed profile → returns authenticated session.
// - New farmer (or incomplete profile) → returns { needs_registration: true, registration_token }.
// ─────────────────────────────────────────────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  try {
    const { supabase, supabaseAnon } = getClients(req);
    const {
      phone,
      token,
      role          = 'farmer',
      language      = 'en',
      consent_given = false,
    } = req.body || {};

    // ── Validate inputs ──
    if (!phone || !token) {
      return res.status(400).json({ error: 'phone and token are required' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ error: 'Invalid phone number format (+91XXXXXXXXXX)' });
    }
    if (typeof token !== 'string' || !/^\d{6}$/.test(token.trim())) {
      return res.status(400).json({ error: 'OTP must be a 6-digit numeric code.' });
    }
    if (role !== 'farmer') {
      return res.status(400).json({ error: 'Phone OTP login is only available for farmers' });
    }
    if (!VALID_LANGUAGES.includes(language)) {
      return res.status(400).json({
        error: `Invalid language. Supported: ${VALID_LANGUAGES.join(', ')}`,
      });
    }

    const trimmedPhone = phone.trim();
    const trimmedToken = token.trim();

    // ── Development-Only Simulated OTP Branch ──
    if (isDemoOtpEnabled()) {
      const record = demoOtpStore.get(trimmedPhone);
      if (!record) {
        return res.status(401).json({
          error: 'No active OTP found for this number. Please generate a new OTP.',
        });
      }

      if (Date.now() > record.expiresAt) {
        demoOtpStore.delete(trimmedPhone);
        return res.status(401).json({
          error: 'OTP has expired. Please request a new OTP.',
          expired: true,
        });
      }

      if (record.attempts >= DEMO_OTP_MAX_ATTEMPTS) {
        demoOtpStore.delete(trimmedPhone);
        return res.status(429).json({
          error: 'Too many failed verification attempts. Please request a new OTP.',
          too_many_attempts: true,
        });
      }

      const isMatch = verifyOtpHash(trimmedPhone, trimmedToken, record.otpHash);
      if (!isMatch) {
        record.attempts += 1;
        if (record.attempts >= DEMO_OTP_MAX_ATTEMPTS) {
          demoOtpStore.delete(trimmedPhone);
          return res.status(429).json({
            error: 'Too many failed verification attempts. Please request a new OTP.',
            too_many_attempts: true,
          });
        }
        return res.status(401).json({
          error: 'Invalid OTP. Please check the 6-digit code and try again.',
          attemptsRemaining: DEMO_OTP_MAX_ATTEMPTS - record.attempts,
        });
      }

      // Single-use OTP: consume immediately upon verification
      demoOtpStore.delete(trimmedPhone);

      // Check if an account already exists for this verified phone number
      const { data: existingUser, error: userLookupErr } = await supabase
        .from('users')
        .select('id, role, language, phone, email, deleted_at')
        .eq('phone', trimmedPhone)
        .maybeSingle();

      if (userLookupErr) {
        throw new Error(`Database error checking existing account: ${userLookupErr.message}`);
      }

      if (existingUser?.deleted_at) {
        return res.status(403).json({ error: 'Account has been deleted.' });
      }

      let existingProfile = null;
      if (existingUser) {
        const { data: prof, error: profErr } = await supabase
          .from('farmer_profiles')
          .select('user_id, name, state, district, primary_crops, onboarding_done')
          .eq('user_id', existingUser.id)
          .maybeSingle();

        if (profErr) {
          throw new Error(`Database error checking farmer profile: ${profErr.message}`);
        }
        existingProfile = prof;
      }

      const hasCompletedProfile = Boolean(
        existingUser &&
          existingProfile &&
          (existingProfile.onboarding_done === true ||
            (existingProfile.name && existingProfile.state && existingProfile.district))
      );

      if (hasCompletedProfile) {
        const { session } = await issueDevSessionForPhone(
          supabase,
          supabaseAnon,
          trimmedPhone,
          existingUser
        );

        return res.json({
          session,
          user: {
            id: existingUser.id,
            role: existingUser.role,
            language: existingUser.language,
            phone: existingUser.phone,
          },
          profile: existingProfile,
          is_new_user: false,
          needs_registration: false,
        });
      }

      // New farmer or incomplete registration → issue short-lived registration token
      const registrationToken = jwt.sign(
        {
          phone: trimmedPhone,
          existing_user_id: existingUser?.id || null,
          purpose: 'farmer_registration',
        },
        getRegistrationSecret(),
        { expiresIn: '15m' }
      );

      return res.json({
        verified: true,
        phone: trimmedPhone,
        is_new_user: !existingUser,
        needs_registration: true,
        registration_token: registrationToken,
      });
    }

    // ── Production / Live SMS OTP Verification with Supabase ──
    const { data, error } = await supabase.auth.verifyOtp({
      phone: trimmedPhone,
      token: trimmedToken,
      type:  'sms',
    });

    if (error) {
      if (error.message?.toLowerCase().includes('expired') ||
          error.message?.toLowerCase().includes('invalid')) {
        return res.status(401).json({ error: 'Invalid or expired OTP. Please request a new one.' });
      }
      if (error.message?.includes('Authentication synchronization conflict') ||
          error.message?.toLowerCase().includes('unique_violation')) {
        return res.status(409).json({ error: error.message });
      }
      throw error;
    }

    const authUser = data.user;
    const session  = data.session;

    // ── Check if this is a brand-new user (no consent record yet) ──
    const { data: existingConsent } = await supabase
      .from('consent_records')
      .select('id')
      .eq('user_id', authUser.id)
      .maybeSingle();

    const isNewUser = !existingConsent;

    if (isNewUser) {
      if (!consent_given) {
        await supabase.auth.admin.signOut(authUser.id);
        return res.status(400).json({
          error: 'You must accept the Privacy Policy and consent to data processing before creating an account.',
          requires_consent: true,
        });
      }

      await upsertUserRow({ id: authUser.id, phone: trimmedPhone, role, language }, supabase);
      await recordConsent(authUser.id, '1.0', supabase);
      await createProfileShell(authUser.id, role, supabase);
    }

    const { data: userRow } = await supabase
      .from('users')
      .select('id, role, language, phone')
      .eq('id', authUser.id)
      .single();

    const { data: profileRow } = await supabase
      .from('farmer_profiles')
      .select('user_id, name, state, district, primary_crops, onboarding_done')
      .eq('user_id', authUser.id)
      .maybeSingle();

    const needsRegistration = !(
      profileRow &&
      (profileRow.onboarding_done === true ||
        (profileRow.name && profileRow.state && profileRow.district))
    );

    return res.json({
      session,
      user:               userRow,
      profile:            profileRow || null,
      is_new_user:        isNewUser,
      needs_registration: needsRegistration,
    });
  } catch (err) {
    console.error('[AUTH] verify-otp error:', err.message);
    return res.status(500).json({ error: 'OTP verification failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/complete-registration
// Body: { registration_token, name, state, district, village?, language?, primary_crop?, consent_given? }
//
// Completes first-time farmer registration after OTP verification and issues
// an authenticated Supabase session without creating duplicate phone accounts.
// ─────────────────────────────────────────────────────────────────────────────
router.post('/complete-registration', async (req, res) => {
  try {
    if (!isDemoOtpEnabled()) {
      return res.status(403).json({
        error: 'Simulated registration token flow is only available in development demo OTP mode.',
      });
    }

    const { supabase, supabaseAnon } = getClients(req);
    const {
      registration_token,
      name,
      state,
      district,
      village = '',
      language = 'en',
      primary_crop = '',
      consent_given = true,
    } = req.body || {};

    if (!registration_token || typeof registration_token !== 'string') {
      return res.status(400).json({ error: 'registration_token is required.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(registration_token, getRegistrationSecret());
    } catch (_jwtErr) {
      return res.status(401).json({
        error: 'Registration session expired or invalid. Please verify your phone number again.',
      });
    }

    if (decoded?.purpose !== 'farmer_registration' || !isValidPhone(decoded.phone)) {
      return res.status(401).json({ error: 'Invalid registration token.' });
    }

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanState = typeof state === 'string' ? state.trim() : '';
    const cleanDistrict = typeof district === 'string' ? district.trim() : '';
    const cleanVillage = typeof village === 'string' ? village.trim() : '';
    const cleanCrop = typeof primary_crop === 'string' ? primary_crop.trim() : '';
    const cleanLang = VALID_LANGUAGES.includes(language) ? language : 'en';

    if (!cleanName || !cleanState || !cleanDistrict) {
      return res.status(400).json({
        error: 'Full name, state, and district are required to complete registration.',
      });
    }
    if (!consent_given) {
      return res.status(400).json({
        error: 'Consent is required to create your FarmSphere account.',
      });
    }

    const verifiedPhone = decoded.phone.trim();

    // Prevent duplicate accounts: check if public.users already exists for this phone
    const { data: existingUser, error: lookupErr } = await supabase
      .from('users')
      .select('id, role, language, phone, email, deleted_at')
      .eq('phone', verifiedPhone)
      .maybeSingle();

    if (lookupErr) {
      throw new Error(`Database error checking existing phone: ${lookupErr.message}`);
    }
    if (existingUser?.deleted_at) {
      return res.status(403).json({ error: 'Account has been deleted.' });
    }

    const { userId, email, session } = await issueDevSessionForPhone(
      supabase,
      supabaseAnon,
      verifiedPhone,
      existingUser,
      {
        full_name: cleanName,
        language: cleanLang,
        ...(cleanVillage ? { village: cleanVillage } : {}),
      }
    );

    await upsertUserRow(
      {
        id: userId,
        phone: verifiedPhone,
        email: existingUser?.email || email,
        role: 'farmer',
        language: cleanLang,
      },
      supabase
    );

    const { data: existingConsent } = await supabase
      .from('consent_records')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!existingConsent) {
      await recordConsent(userId, '1.0', supabase);
    }

    const primaryCrops = cleanCrop ? [cleanCrop] : [];
    const { data: profile, error: profileErr } = await supabase
      .from('farmer_profiles')
      .upsert(
        {
          user_id: userId,
          name: cleanName,
          state: cleanState,
          district: cleanDistrict,
          primary_crops: primaryCrops,
          onboarding_done: true,
        },
        { onConflict: 'user_id' }
      )
      .select('user_id, name, state, district, primary_crops, onboarding_done')
      .single();

    if (profileErr) {
      throw new Error(`Failed to save farmer profile: ${profileErr.message}`);
    }

    return res.json({
      session,
      user: {
        id: userId,
        role: 'farmer',
        language: cleanLang,
        phone: verifiedPhone,
      },
      profile,
      is_new_user: !existingUser,
      needs_registration: false,
    });
  } catch (err) {
    console.error('[AUTH] complete-registration error:', err.message);
    return res.status(500).json({ error: 'Failed to complete registration. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/register
// Body: { email, password, role, language, consent_given }
//
// Email-based registration for consultants.
// Admins are created directly in the Supabase dashboard.
// Returns: { session, user } — Supabase auto-sends a confirmation email.
// ─────────────────────────────────────────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const {
      email,
      password,
      role          = 'consultant',
      language      = 'en',
      consent_given = false,
    } = req.body;

    // ── Validate inputs ──
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    if (!isStrongPassword(password)) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters and include both letters and numbers',
      });
    }
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({
        error: `Invalid role. Allowed: ${VALID_ROLES.join(', ')}`,
      });
    }
    if (role === 'farmer') {
      return res.status(400).json({
        error: 'Farmers must register using phone number OTP, not email.',
      });
    }
    if (!VALID_LANGUAGES.includes(language)) {
      return res.status(400).json({
        error: `Invalid language. Supported: ${VALID_LANGUAGES.join(', ')}`,
      });
    }
    if (!consent_given) {
      return res.status(400).json({
        error: 'You must accept the Privacy Policy and consent to data processing.',
        requires_consent: true,
      });
    }

    // ── Create Supabase Auth user ──
    const { data, error } = await supabase.auth.signUp({
      email:    email.trim().toLowerCase(),
      password,
    });

    if (error) {
      if (error.message?.toLowerCase().includes('already registered') ||
          error.message?.toLowerCase().includes('already exists')) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      if (error.message?.includes('Authentication synchronization conflict') ||
          error.message?.toLowerCase().includes('unique_violation')) {
        return res.status(409).json({ error: error.message });
      }
      throw error;
    }

    const authUser = data.user;
    const session  = data.session; // null until email is confirmed (Supabase default)

    // ── Create public user row + consent record + profile shell ──
    await upsertUserRow({
      id:       authUser.id,
      email:    email.trim().toLowerCase(),
      role,
      language,
    });
    await recordConsent(authUser.id);
    await createProfileShell(authUser.id, role);

    // ── Fetch the created user row ──
    const { data: userRow } = await supabase
      .from('users')
      .select('id, role, language, email')
      .eq('id', authUser.id)
      .single();

    return res.status(201).json({
      message: 'Account created. Please check your email to confirm your address.',
      session,        // null if email confirmation required
      user: userRow,
    });
  } catch (err) {
    console.error('[AUTH] register error:', err.message);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// Body: { email, password }
//
// Email + password login for consultants and admins.
// Returns: { session, user }
// ─────────────────────────────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email:    email.trim().toLowerCase(),
      password,
    });

    if (error) {
      // Never reveal which field is wrong (security best practice)
      if (error.message?.toLowerCase().includes('invalid') ||
          error.message?.toLowerCase().includes('credentials')) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      if (error.message?.toLowerCase().includes('confirm')) {
        return res.status(401).json({
          error: 'Please confirm your email address before logging in.',
        });
      }
      throw error;
    }

    const authUser = data.user;
    const session  = data.session;

    // ── Look up the user in our users table ──
    const { data: userRow, error: dbError } = await supabase
      .from('users')
      .select('id, role, language, email, deleted_at')
      .eq('id', authUser.id)
      .single();

    if (dbError || !userRow) {
      return res.status(401).json({ error: 'User record not found.' });
    }

    if (userRow.deleted_at) {
      return res.status(403).json({ error: 'This account has been deleted.' });
    }

    // Farmers must use OTP, not email
    if (userRow.role === 'farmer') {
      return res.status(400).json({
        error: 'Farmer accounts use phone OTP login. Please use the OTP flow.',
      });
    }

    const { deleted_at: _omit, ...safeUser } = userRow;

    return res.json({ session, user: safeUser });
  } catch (err) {
    console.error('[AUTH] login error:', err.message);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/logout
// Header: Authorization: Bearer <access_token>
//
// Invalidates the user's Supabase session server-side.
// ─────────────────────────────────────────────────────────────────────────────
router.post('/logout', async (req, res) => {
  try {
    const token = extractToken(req);
    if (!token) {
      // Already logged out / no session — treat as success
      return res.json({ message: 'Logged out successfully.' });
    }

    // Resolve the user so we can call admin signOut with their id
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      // Token invalid — session is already gone, return success
      return res.json({ message: 'Logged out successfully.' });
    }

    // Invalidate ALL sessions for this user (secure: prevents other
    // open tabs/devices from continuing with the same token)
    await supabase.auth.admin.signOut(data.user.id, 'global');

    return res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    console.error('[AUTH] logout error:', err.message);
    return res.status(500).json({ error: 'Logout failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/auth/delete-account
// Header: Authorization: Bearer <access_token>
//
// DPDP Act — Right to Erasure.
// Requires re-authentication proof in the request body:
//   Farmers     → { phone, otp_token }
//   Consultants → { email, password }
//
// Deletion strategy:
//   • Hard delete: farmer_profiles, consultant_profiles, messages,
//                  ai_conversations, farmer_ai_context, crop_health_scores,
//                  farmer_crop_plans, notifications, consent_records,
//                  farmer_connections, appointments, consultant_reviews
//   • Anonymise:   community_posts.author_id → NULL (content preserved for community)
//                  community_comments.author_id → NULL
//   • Soft delete: users.deleted_at = now()  (keeps the id to maintain FK integrity)
//   • Supabase Auth: delete the auth user entirely
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/delete-account', async (req, res) => {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authorization token required.' });
    }

    // ── Step 1: verify the current session token ──
    const { data: sessionData, error: sessionError } = await supabase.auth.getUser(token);
    if (sessionError || !sessionData?.user) {
      return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
    }

    const authUser = sessionData.user;

    // ── Step 2: fetch the users row ──
    const { data: userRow, error: userError } = await supabase
      .from('users')
      .select('id, role, phone, email, deleted_at')
      .eq('id', authUser.id)
      .single();

    if (userError || !userRow) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (userRow.deleted_at) {
      return res.status(409).json({ error: 'Account is already deleted.' });
    }

    // ── Step 3: re-authentication check ──
    const { phone, otp_token, email, password } = req.body;

    if (userRow.role === 'farmer') {
      // Farmer must supply phone + OTP
      if (!phone || !otp_token) {
        return res.status(400).json({
          error: 'Farmers must confirm deletion with phone and otp_token.',
        });
      }
      if (!isValidPhone(phone) || phone.trim() !== userRow.phone) {
        return res.status(400).json({ error: 'Phone number does not match account.' });
      }

      const { error: otpError } = await supabase.auth.verifyOtp({
        phone: phone.trim(),
        token: otp_token.trim(),
        type:  'sms',
      });
      if (otpError) {
        return res.status(401).json({
          error: 'Invalid or expired OTP. Please request a new OTP and try again.',
        });
      }
    } else {
      // Consultant / Admin must re-supply email + password
      if (!email || !password) {
        return res.status(400).json({
          error: 'Please confirm deletion with your email and password.',
        });
      }

      const { error: loginError } = await supabase.auth.signInWithPassword({
        email:    email.trim().toLowerCase(),
        password,
      });
      if (loginError) {
        return res.status(401).json({
          error: 'Incorrect email or password. Account deletion cancelled.',
        });
      }
    }

    const userId = userRow.id;

    // ── Step 4: Hard-delete all personal / private data ──
    const hardDeletes = [
      supabase.from('messages').delete().or(`sender_id.eq.${userId},receiver_id.eq.${userId}`),
      supabase.from('ai_conversations').delete().eq('user_id', userId),
      supabase.from('farmer_ai_context').delete().eq('user_id', userId),
      supabase.from('crop_health_scores').delete().eq('farmer_id', userId),
      supabase.from('farmer_crop_plans').delete().eq('farmer_id', userId),
      supabase.from('farmer_connections').delete().or(`requester_id.eq.${userId},receiver_id.eq.${userId}`),
      supabase.from('notifications').delete().eq('user_id', userId),
      supabase.from('consent_records').delete().eq('user_id', userId),
      supabase.from('appointments').delete().or(`farmer_id.eq.${userId},consultant_id.eq.${userId}`),
      supabase.from('consultant_reviews').delete().or(`farmer_id.eq.${userId},consultant_id.eq.${userId}`),
      supabase.from('farmer_profiles').delete().eq('user_id', userId),
      supabase.from('consultant_profiles').delete().eq('user_id', userId),
    ];

    const results = await Promise.allSettled(hardDeletes);
    const failures = results.filter((r) => r.status === 'rejected' || r.value?.error);
    if (failures.length > 0) {
      console.error('[AUTH] delete-account: some hard deletes failed:', failures);
      // Continue — partial failure should not block account deletion
    }

    // ── Step 5: Anonymise community content (preserve for community value) ──
    await supabase
      .from('community_posts')
      .update({ author_id: null })
      .eq('author_id', userId);

    await supabase
      .from('community_comments')
      .update({ author_id: null })
      .eq('author_id', userId);

    // ── Step 6: Soft-delete the users row ──
    await supabase
      .from('users')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', userId);

    // ── Step 7: Revoke all Supabase Auth sessions & delete auth record ──
    await supabase.auth.admin.signOut(userId, 'global');
    await supabase.auth.admin.deleteUser(userId);

    console.log(`[AUTH] Account deleted: ${userId} (role: ${userRow.role})`);

    return res.json({
      message: 'Your account and all associated personal data have been permanently deleted.',
    });
  } catch (err) {
    console.error('[AUTH] delete-account error:', err.message);
    return res.status(500).json({ error: 'Account deletion failed. Please contact support.' });
  }
});

router._demoOtpStore = demoOtpStore;
module.exports = router;
