import { isValidAdminSession, readAdminSession } from "../../server/adminAuth.js";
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

const allowedStatuses = new Set([
  "confirmed",
  "completed",
  "cancelled",
]);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "PATCH") {
    res.setHeader("Allow", "GET, PATCH");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return res.status(503).json({ error: "Admin booking service is not configured." });
  }
  if (!isValidAdminSession(readAdminSession(req.headers.cookie))) {
    return res.status(401).json({ error: "Sign in required." });
  }

  try {
    const restHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    };

    if (req.method === "PATCH") {
      const body = req.body as { id?: unknown; status?: unknown } | undefined;
      if (typeof body?.id !== "string" || typeof body.status !== "string" || !allowedStatuses.has(body.status)) {
        return res.status(400).json({ error: "A booking ID and valid status are required." });
      }
      const currentResponse = await fetch(
        `${url}/rest/v1/bookings?id=eq.${encodeURIComponent(body.id)}&select=id,status,bachs_checkout_id&limit=1`,
        { headers: restHeaders },
      );
      if (!currentResponse.ok) return res.status(502).json({ error: "Could not verify the current booking status." });
      const [current] = await currentResponse.json() as Array<{ id: string; status: string; bachs_checkout_id: string | null }>;
      if (!current) return res.status(404).json({ error: "Booking not found." });
      const validTransition = (body.status === "confirmed" && current.status === "paid") ||
        (body.status === "completed" && current.status === "confirmed") ||
        (body.status === "cancelled" && ["pending_payment", "payment_failed"].includes(current.status) && !current.bachs_checkout_id);
      if (!validTransition) return res.status(409).json({ error: "Only a verified paid booking can be confirmed, and only a confirmed booking can be completed. A booking with an active checkout cannot be cancelled here." });
      const updates: Record<string, string> = { status: body.status };
      const now = new Date().toISOString();
      if (body.status === "confirmed") updates.confirmed_at = now;
      if (body.status === "completed") updates.completed_at = now;
      const updateResponse = await fetch(
        `${url}/rest/v1/bookings?id=eq.${encodeURIComponent(body.id)}&status=eq.${encodeURIComponent(current.status)}`,
        { method: "PATCH", headers: { ...restHeaders, Prefer: "return=representation" }, body: JSON.stringify(updates) },
      );
      if (!updateResponse.ok) return res.status(502).json({ error: "Could not update booking." });
      const rows = await updateResponse.json();
      return rows.length
        ? res.status(200).json(rows[0])
        : res.status(404).json({ error: "Booking not found." });
    }

    const bookingsResponse = await fetch(
      `${url}/rest/v1/bookings?select=*&order=created_at.desc&limit=200`,
      { headers: restHeaders },
    );
    if (!bookingsResponse.ok) return res.status(502).json({ error: "Could not load bookings." });
    return res.status(200).json(await bookingsResponse.json());
  } catch {
    return res.status(502).json({ error: "Booking service is temporarily unavailable." });
  }
}
