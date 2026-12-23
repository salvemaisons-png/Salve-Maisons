import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const hashPassword = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
};

export const verifyPassword = (password: string, encoded: string) => {
  const [algorithm, salt, expectedHex] = encoded.split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex || !/^[a-f0-9]{32}$/i.test(salt) || !/^[a-f0-9]{128}$/i.test(expectedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return timingSafeEqual(actual, expected);
};

const getSessionSecret = () => {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("ADMIN_SESSION_SECRET must contain at least 32 characters.");
  return secret;
};

export const createAdminSession = () => {
  const payload = Buffer.from(JSON.stringify({ expires: Date.now() + 8 * 60 * 60 * 1000 })).toString("base64url");
  const signature = createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
};

export const isValidAdminSession = (session?: string) => {
  if (!session) return false;
  try {
    const [payload, signature] = session.split(".");
    if (!payload || !signature) return false;
    const expected = createHmac("sha256", getSessionSecret()).update(payload).digest();
    const provided = Buffer.from(signature, "base64url");
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return false;
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { expires?: number };
    return typeof decoded.expires === "number" && decoded.expires > Date.now();
  } catch {
    return false;
  }
};

export const readAdminSession = (cookieHeader?: string | string[]) => {
  const header = Array.isArray(cookieHeader) ? cookieHeader[0] : cookieHeader;
  const match = header?.match(/(?:^|;\s*)salve_admin_session=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
};
