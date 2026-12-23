import { createAdminSession, hashPassword, isValidAdminSession, readAdminSession, verifyPassword } from "../../server/adminAuth.js";

type VercelRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
};

const getCookieOptions = (req: VercelRequest) => {
  const hostHeader = req.headers.host;
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const secure = host !== "localhost" && !host?.startsWith("localhost:") && host !== "127.0.0.1" && !host?.startsWith("127.0.0.1:");
  return `Path=/; HttpOnly; ${secure ? "Secure; " : ""}SameSite=Strict`;
};

const getPasswordHash = async (url: string, serviceKey: string) => {
  const response = await fetch(`${url}/rest/v1/admin_credentials?id=eq.1&select=password_hash,failed_attempts,locked_until`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (!response.ok) throw new Error("Could not load admin credentials.");
  const rows = await response.json() as { password_hash: string; failed_attempts: number; locked_until: string | null }[];
  return rows[0] || { password_hash: process.env.ADMIN_PASSWORD_HASH || "", failed_attempts: 0, locked_until: null };
};

const saveCredentials = async (url: string, serviceKey: string, credentials: { password_hash: string; failed_attempts: number; locked_until: string | null }) => {
  const response = await fetch(`${url}/rest/v1/admin_credentials?on_conflict=id`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ id: 1, ...credentials, updated_at: new Date().toISOString() }),
  });
  if (!response.ok) throw new Error("Could not save admin password.");
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: "Admin service is not configured." });
  }
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    if (req.method === "GET") {
      return res.status(200).json({ authenticated: isValidAdminSession(readAdminSession(req.headers.cookie)) });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Method not allowed." });
    }

    const body = req.body as { action?: unknown; password?: unknown; currentPassword?: unknown; newPassword?: unknown } | undefined;
    if (body?.action === "logout") {
      res.setHeader("Set-Cookie", `salve_admin_session=; ${getCookieOptions(req)}; Max-Age=0`);
      return res.status(200).json({ ok: true });
    }
    if (body?.action === "login") {
      if (typeof body.password !== "string" || body.password.length > 256) return res.status(400).json({ error: "Enter a valid password." });
      const credentials = await getPasswordHash(url, serviceKey);
      if (credentials.locked_until && new Date(credentials.locked_until).getTime() > Date.now()) {
        return res.status(429).json({ error: "Too many failed attempts. Try again in 15 minutes." });
      }
      if (!credentials.password_hash || !verifyPassword(body.password, credentials.password_hash)) {
        const failures = credentials.failed_attempts + 1;
        await saveCredentials(url, serviceKey, {
          password_hash: credentials.password_hash || process.env.ADMIN_PASSWORD_HASH || "",
          failed_attempts: failures >= 5 ? 0 : failures,
          locked_until: failures >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
        });
        return res.status(401).json({ error: "Incorrect password." });
      }
      if (!process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET.length < 32) return res.status(503).json({ error: "Admin session secret is not configured." });
      await saveCredentials(url, serviceKey, { ...credentials, failed_attempts: 0, locked_until: null });
      res.setHeader("Set-Cookie", `salve_admin_session=${encodeURIComponent(createAdminSession())}; ${getCookieOptions(req)}; Max-Age=28800`);
      return res.status(200).json({ ok: true });
    }
    if (body?.action === "change-password") {
      if (!isValidAdminSession(readAdminSession(req.headers.cookie))) return res.status(401).json({ error: "Sign in again to continue." });
      if (typeof body.currentPassword !== "string" || typeof body.newPassword !== "string" || body.newPassword.length < 12 || body.newPassword.length > 256) {
        return res.status(400).json({ error: "Choose a new password with at least 12 characters." });
      }
      const credentials = await getPasswordHash(url, serviceKey);
      if (!credentials.password_hash || !verifyPassword(body.currentPassword, credentials.password_hash)) return res.status(401).json({ error: "Current password is incorrect." });
      await saveCredentials(url, serviceKey, { password_hash: hashPassword(body.newPassword), failed_attempts: 0, locked_until: null });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "Unsupported admin action." });
  } catch {
    return res.status(503).json({ error: "Admin service is temporarily unavailable." });
  }
}
