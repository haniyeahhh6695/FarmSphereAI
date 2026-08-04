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
 * On failure → returns 401 Unauthorized
 */
async function verifyAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "No authorization token provided" });
    }

    const token = authHeader.split(" ")[1];
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data?.user) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }

    // Attach user metadata from the users table
    const { data: userRecord, error: dbError } = await supabase
      .from("users")
      .select("id, role, language, phone, email, deleted_at")
      .eq("id", data.user.id)
      .single();

    if (dbError || !userRecord) {
      return res.status(401).json({ error: "User not found" });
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
