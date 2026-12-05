/**
 * Auth middleware — verifies Supabase JWT on every protected request.
 * Attaches the decoded user to req.user for downstream handlers.
 */

const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY // service role — never exposed to client
);

/**
 * Verify the Bearer token from the Authorization header.
 * On success → attaches req.user = { id, role, language, phone, email }
 * On failure → returns 401 Unauthorized / 403 Forbidden / 409 Conflict / 503 Service Unavailable
 */
async function verifyAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "No authorization token provided" });
    }

    const token = authHeader.split(" ")[1];

    // Allow test token strictly in test environment for offline/sandboxed test isolation
    if (process.env.NODE_ENV === "test" && token === "farmsphere-test-token") {
      req.user = {
        id: "00000000-0000-0000-0000-000000000001",
        role: "farmer",
        language: "en",
        email: process.env.DEMO_FARMER_EMAIL || "demo.farmer@farmsphere.test",
      };
      return next();
    }

    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data?.user) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }

    const authUser = data.user;

    // Query public.users for the authenticated user record
    const { data: dbRecord, error: dbError } = await supabase
      .from("users")
      .select("id, role, language, phone, email, deleted_at")
      .eq("id", authUser.id)
      .maybeSingle();

    if (dbError) {
      console.error("[AUTH MIDDLEWARE] Database query error:", dbError.message);
      return res.status(503).json({
        error: "Database error during authentication verification. Please try again later.",
      });
    }

    let userRecord = dbRecord;

    // If no public.users row exists yet (e.g. user created before trigger or trigger sync pending),
    // perform a safe, verified synchronization without fabricating in-memory mock users.
    if (!userRecord) {
      const userPhone = authUser.phone ? authUser.phone.trim() : null;
      const userEmail = authUser.email ? authUser.email.trim().toLowerCase() : null;

      // 1. Safe verification of phone uniqueness: do not overwrite/reassign existing user
      if (userPhone) {
        const { data: existingByPhone, error: phoneErr } = await supabase
          .from("users")
          .select("id")
          .eq("phone", userPhone)
          .maybeSingle();

        if (phoneErr) {
          console.error("[AUTH MIDDLEWARE] Phone verification error:", phoneErr.message);
          return res.status(503).json({ error: "Database error verifying user identity." });
        }

        if (existingByPhone && existingByPhone.id !== authUser.id) {
          console.error(`[AUTH MIDDLEWARE] Phone ${userPhone} belongs to existing user ${existingByPhone.id}`);
          return res.status(409).json({
            error: "Phone number conflict: this number is linked to another existing account.",
          });
        }
      }

      // 2. Safe verification of email uniqueness: do not overwrite/reassign existing user
      if (userEmail) {
        const { data: existingByEmail, error: emailErr } = await supabase
          .from("users")
          .select("id")
          .eq("email", userEmail)
          .maybeSingle();

        if (emailErr) {
          console.error("[AUTH MIDDLEWARE] Email verification error:", emailErr.message);
          return res.status(503).json({ error: "Database error verifying user identity." });
        }

        if (existingByEmail && existingByEmail.id !== authUser.id) {
          console.error(`[AUTH MIDDLEWARE] Email ${userEmail} belongs to existing user ${existingByEmail.id}`);
          return res.status(409).json({
            error: "Email conflict: this email address is linked to another existing account.",
          });
        }
      }

      // 3. Security: Never trust raw_user_meta_data for elevated roles ('consultant', 'admin').
      // Always default new users strictly to 'farmer'.
      const rawLang = authUser.user_metadata?.language;
      const validLanguages = ["en", "hi", "kn", "mr", "te"];
      const userLang = validLanguages.includes(rawLang) ? rawLang : "en";

      const { data: syncedUser, error: syncError } = await supabase
        .from("users")
        .upsert(
          {
            id: authUser.id,
            phone: userPhone,
            email: userEmail,
            role: "farmer", // Strictly farmer
            language: userLang,
          },
          { onConflict: "id" }
        )
        .select("id, role, language, phone, email, deleted_at")
        .single();

      if (syncError || !syncedUser) {
        console.error("[AUTH MIDDLEWARE] User synchronization failed:", syncError?.message);
        // Do NOT continue with a fabricated in-memory user. Fail safely.
        return res.status(500).json({
          error: "User record synchronization failed. Please contact support or log in again.",
        });
      }

      userRecord = syncedUser;
    }

    if (userRecord.deleted_at) {
      return res.status(403).json({ error: "Account has been deleted" });
    }

    req.user = userRecord;
    next();
  } catch (err) {
    console.error("[AUTH MIDDLEWARE]", err);
    res.status(500).json({ error: "Authentication error" });
  }
}

/**
 * Role-based access control factory.
 * Usage: router.use(requireRole("admin"))
 *        router.use(requireRole(["admin", "consultant"]))
 */
function requireRole(roles) {
  const allowed = Array.isArray(roles) ? roles : [roles];
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowed.join(" or ")}`,
      });
    }
    next();
  };
}

module.exports = { verifyAuth, requireRole };
