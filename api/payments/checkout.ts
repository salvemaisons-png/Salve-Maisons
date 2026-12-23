type Request = {
  method?: string;
  body?: unknown;
};

type Response = {
  status: (code: number) => Response;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
};

type Booking = {
  id: string;
  customer_name: string;
  item_name: string;
  amount_ngn: number | null;
  status: string;
  bachs_checkout_id: string | null;
};

type BachsCheckout = {
  checkout_id?: string;
  checkout_url?: string | null;
};

export default async function handler(req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bachsKey = process.env.BACHS_API_KEY;
  const bachsApiUrl = process.env.BACHS_API_URL ?? "https://sandbox-api.bachs.io";
  if (!supabaseUrl || !serviceKey || !bachsKey) {
    return res.status(503).json({ error: "Payment service is not configured." });
  }

  const bookingId = (req.body as { booking_id?: unknown } | undefined)?.booking_id;
  if (typeof bookingId !== "string" || !/^[0-9a-f-]{36}$/i.test(bookingId)) {
    return res.status(400).json({ error: "A valid booking is required." });
  }

  const supabaseHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };
  try {
    const bookingResponse = await fetch(
      `${supabaseUrl}/rest/v1/bookings?id=eq.${encodeURIComponent(bookingId)}&select=id,customer_name,item_name,amount_ngn,status,bachs_checkout_id&limit=1`,
      { headers: supabaseHeaders },
    );
    if (!bookingResponse.ok) return res.status(502).json({ error: "Could not load this booking." });
    const bookings = await bookingResponse.json() as Booking[];
    const booking = bookings[0];
    if (!booking) return res.status(404).json({ error: "Booking not found." });
    if (booking.status !== "pending_payment") {
      return res.status(409).json({ error: "This booking is no longer awaiting payment." });
    }
    if (!Number.isSafeInteger(booking.amount_ngn) || (booking.amount_ngn ?? 0) <= 0) {
      return res.status(409).json({ error: "The team must confirm the price before payment can be collected." });
    }

    const bachsResponse = await fetch(`${bachsApiUrl}/v1/checkout-sessions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${bachsKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `salve-booking-${booking.id}`,
      },
      body: JSON.stringify({
        pricing: { currency: "NGN", amount: `${booking.amount_ngn}.00` },
        reference: booking.id,
        metadata: { booking_id: booking.id, item_name: booking.item_name },
      }),
    });
    const responseText = await bachsResponse.text();
    let checkout: BachsCheckout & {
      error?: string | { code?: string; message?: string };
      error_code?: string;
      error_description?: string;
      detail?: string;
      message?: string;
    } = {};
    try {
      checkout = JSON.parse(responseText) as typeof checkout;
    } catch {
      checkout = {};
    }
    if (!bachsResponse.ok || !checkout.checkout_id || !checkout.checkout_url) {
      const providerMessage = typeof checkout.error === "string"
        ? checkout.error
        : checkout.error?.message ?? checkout.message ?? checkout.error_description ?? checkout.detail;
      const providerCode = typeof checkout.error === "object"
        ? checkout.error?.code ?? checkout.error_code
        : checkout.error_code;
      console.error("Bachs checkout rejected", {
        status: bachsResponse.status,
        code: providerCode,
        message: providerMessage,
        response: providerMessage ? undefined : responseText.slice(0, 500),
      });
      return res.status(502).json({
        error: providerMessage
          ? `Bachs checkout error${providerCode ? ` (${providerCode})` : ""}: ${providerMessage}`
          : `Bachs rejected the checkout request (HTTP ${bachsResponse.status}). Check the server terminal for details.`,
      });
    }

    const updateResponse = await fetch(
      `${supabaseUrl}/rest/v1/bookings?id=eq.${encodeURIComponent(booking.id)}&status=eq.pending_payment`,
      {
        method: "PATCH",
        headers: { ...supabaseHeaders, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ bachs_checkout_id: checkout.checkout_id }),
      },
    );
    if (!updateResponse.ok) return res.status(502).json({ error: "Checkout started but could not be linked to the booking. Contact the studio before paying again." });
    const updatedBookings = await updateResponse.json() as Booking[];
    if (!updatedBookings.length) return res.status(409).json({ error: "Booking changed while checkout was starting. Please contact the studio before paying." });
    return res.status(200).json({ checkout_url: checkout.checkout_url });
  } catch {
    return res.status(503).json({ error: "Payment service is temporarily unavailable. Please try again." });
  }
}
