import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/bookings";

const invoke = async (body: unknown, method = "POST") => {
  const response = {
    code: 200,
    headers: {} as Record<string, string>,
    payload: undefined as unknown,
    status(code: number) { this.code = code; return this; },
    json(payload: unknown) { this.payload = payload; },
    setHeader(name: string, value: string) { this.headers[name] = value; },
  };
  await handler({ method, body }, response);
  return response;
};

describe("public booking endpoint", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("stores the exact catalog price and chosen duration", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-only-test-key");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [{ id: "test-booking-id" }] });
    vi.stubGlobal("fetch", fetchMock);

    const result = await invoke({
      customer_name: "Test Client",
      customer_phone: "+2348000000000",
      item_type: "service",
      item_id: "maison-relax",
      selected_duration: "90",
      preferred_date: "2027-01-20",
      preferred_time: "14:30",
      service_address: "Test address, Lagos",
      customer_notes: "Test booking",
    });

    expect(result.code).toBe(201);
    expect(result.payload).toEqual({ id: "test-booking-id", amount_ngn: 90000, listed_price: "₦90,000" });
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(requestBody.item_name).toBe("Maison Relax – Swedish Massage (90 min)");
    expect(requestBody.amount_ngn).toBe(90000);
    expect(requestBody.listed_price).toBe("₦90,000");
  });

  it("rejects a duration that is not offered without calling Supabase", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-only-test-key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await invoke({
      customer_name: "Test Client",
      customer_phone: "+2348000000000",
      item_type: "service",
      item_id: "maison-relax",
      selected_duration: "120",
      preferred_date: "2027-01-20",
      preferred_time: "14:30",
      service_address: "Test address, Lagos",
    });

    expect(result.code).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
