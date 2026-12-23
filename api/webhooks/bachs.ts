import { createHmac, timingSafeEqual } from "node:crypto";

type Request = AsyncIterable<Uint8Array> & {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
};

type Response = {
  status: (code: number) => Response;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
};

type CheckoutCompletedEvent = {
  id?: string;
  type?: string;
  data?: {
    checkout_id?: string;
    payment_status?: string;
    amount?: string;
    currency?: string;
    reference?: string;
    charge?: { id?: string };
  };
};

export const config = { api: { bodyParser: false } };

function verifySignature(signatureHeader: string, rawBody: string, secret: string) {
  const parts = signatureHeader.split(",").map((part) => part.trim().split("=", 2));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  const timestampNumber = Number(timestamp);
  if (!timestamp || !Number.isFinite(timestampNumber) || Math.abs(Date.now() / 1000 - timestampNumber) > 300) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest();
  return signatures.some((signature) => {
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
    const received = Buffer.from(signature, "hex");
    return received.length === expected.length && timingSafeEqual(received, expected);
  });
}

function amountInKobo(value: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
}

export default async function handler(req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const webhookSecret = process.env.BACHS_WEBHOOK_SECRET;
  if (!supabaseUrl || !serviceKey || !webhookSecret) {
    return res.status(503).json({ error: "Webhook service is not configured." });
  }

  const rawBody = Buffer.concat(await (async () => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    return chunks;
  })()).toString("utf8");
  const headerValue = req.headers["x-bachs-signature-v2"];
  const signature = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (!signature || !verifySignature(signature, rawBody, webhookSecret)) {
    return res.status(400).json({ error: "Invalid webhook signature." });
  }

  let event: CheckoutCompletedEvent;
  try {
    event = JSON.parse(rawBody) as CheckoutCompletedEvent;
  } catch {
    return res.status(400).json({ error: "Invalid webhook payload." });
  }
  if (event.type !== "checkout.completed" || event.data?.payment_status !== "paid") {
    return res.status(200).json({ received: true });
  }

  const checkoutId = event.data.checkout_id;
  const paymentId = event.data.charge?.id;
  const amount = event.data.amount;
  const reference = event.data.reference;
  if (!event.id || !checkoutId || !paymentId || !amount || !reference || event.data.currency !== "NGN") {
    return res.status(400).json({ error: "Required paid-checkout details are missing." });
  }

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  try {
    const lookup = await fetch(
      `${supabaseUrl}/rest/v1/bookings?id=eq.${encodeURIComponent(reference)}&bachs_checkout_id=eq.${encodeURIComponent(checkoutId)}&select=id,amount_ngn,status,bachs_payment_id&limit=1`,
      { headers },
    );
    if (!lookup.ok) return res.status(502).json({ error: "Could not verify the booking." });
    const [booking] = await lookup.json() as Array<{ id: string; amount_ngn: number | null; status: string; bachs_payment_id: string | null }>;
    if (!booking) return res.status(400).json({ error: "No matching booking for this checkout." });
    const paidAmount = amountInKobo(amount);
    if (booking.amount_ngn === null || paidAmount !== BigInt(booking.amount_ngn) * 100n) {
      return res.status(400).json({ error: "Payment amount does not match the booking." });
    }
    if (["paid", "confirmed", "completed"].includes(booking.status) && booking.bachs_payment_id === paymentId) {
      return res.status(200).json({ received: true });
    }
    if (booking.status !== "pending_payment") return res.status(409).json({ error: "Booking is not awaiting payment." });

    const update = await fetch(
      `${supabaseUrl}/rest/v1/bookings?id=eq.${encodeURIComponent(booking.id)}&status=eq.pending_payment&bachs_checkout_id=eq.${encodeURIComponent(checkoutId)}`,
      {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ status: "paid", bachs_payment_id: paymentId, paid_at: new Date().toISOString() }),
      },
    );
    if (!update.ok) return res.status(502).json({ error: "Could not record the payment." });
    const updated = await update.json() as unknown[];
    if (!updated.length) return res.status(502).json({ error: "Booking changed before payment could be recorded." });
    return res.status(200).json({ received: true });
  } catch {
    return res.status(503).json({ error: "Webhook processing is temporarily unavailable." });
  }
}
