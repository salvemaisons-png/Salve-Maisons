import { packages, services } from "../src/data/services.js";

type Request = {
  method?: string;
  body?: unknown;
};

type Response = {
  status: (code: number) => Response;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
};

const cleanText = (value: unknown, maxLength: number) =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

const exactPrice = (price: string) => {
  if (/custom|per person|\//i.test(price)) return null;
  const digits = price.replace(/[^\d]/g, "");
  const amount = Number(digits);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
};

export default async function handler(req: Request, res: Response) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return res.status(503).json({ error: "Booking service is not configured." });

  const body = req.body as Record<string, unknown> | undefined;
  const customerName = cleanText(body?.customer_name, 120);
  const customerPhone = cleanText(body?.customer_phone, 40);
  const itemType = body?.item_type;
  const itemId = cleanText(body?.item_id, 100);
  const selectedDuration = cleanText(body?.selected_duration, 40);
  const preferredDate = cleanText(body?.preferred_date, 10);
  const preferredTime = cleanText(body?.preferred_time, 8);
  const serviceAddress = cleanText(body?.service_address, 500);
  const customerNotes = cleanText(body?.customer_notes, 2000);

  if (customerName.length < 2 || customerPhone.length < 5 || !serviceAddress ||
      !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || !/^\d{2}:\d{2}$/.test(preferredTime) ||
      (itemType !== "service" && itemType !== "package")) {
    return res.status(400).json({ error: "Please complete all required booking details." });
  }
  const catalogItem = itemType === "service"
    ? services.find((item) => item.id === itemId)
    : packages.find((item) => item.id === itemId);
  if (!catalogItem) return res.status(400).json({ error: "Please choose a valid treatment or package." });
  const durationOptions = itemType === "service" && /\bor\b/i.test(catalogItem.duration)
    ? catalogItem.duration.match(/\d+/g) ?? []
    : [];
  const priceOptions = catalogItem.price.split("/").map((price) => price.trim());
  if (durationOptions.length && (!durationOptions.includes(selectedDuration) || priceOptions.length !== durationOptions.length)) {
    return res.status(400).json({ error: "Please select a valid treatment duration." });
  }
  const selectedPrice = durationOptions.length
    ? priceOptions[durationOptions.indexOf(selectedDuration)]
    : catalogItem.price;

  try {
    const response = await fetch(`${url}/rest/v1/bookings`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        customer_name: customerName,
        customer_phone: customerPhone,
        item_type: itemType,
        item_id: catalogItem.id,
        item_name: durationOptions.length ? `${catalogItem.name} (${selectedDuration} min)` : catalogItem.name,
        amount_ngn: exactPrice(selectedPrice),
        listed_price: selectedPrice,
        preferred_date: preferredDate,
        preferred_time: preferredTime,
        service_address: serviceAddress,
        customer_notes: customerNotes || null,
      }),
    });
    if (!response.ok) return res.status(502).json({ error: "Could not save your booking request. Please try again." });
    const rows = await response.json() as { id: string }[];
    return res.status(201).json({ id: rows[0]?.id, amount_ngn: exactPrice(selectedPrice), listed_price: selectedPrice });
  } catch {
    return res.status(503).json({ error: "Booking service is temporarily unavailable. Please try again." });
  }
}
