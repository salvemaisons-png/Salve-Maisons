import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Clock, Instagram, Mail, MapPin, Phone } from "lucide-react";
import Layout from "@/components/layout/Layout";
import { SALVE, packages, services, waLink } from "@/data/services";
import { SnapchatIcon, TikTokIcon } from "@/components/BrandIcons";

type BookingFormDraft = {
  name: string;
  phone: string;
  selection: string;
  serviceDuration: string;
  date: string;
  time: string;
  location: string;
  notes: string;
  bookingSaved: boolean;
  bookingId: string;
  payableAmount: number | null;
};

const bookingDraftKey = "salve-booking-form-draft";

const readBookingDraft = (): Partial<BookingFormDraft> => {
  try {
    const stored = sessionStorage.getItem(bookingDraftKey);
    if (!stored) return {};
    const draft: unknown = JSON.parse(stored);
    return draft && typeof draft === "object" ? draft as Partial<BookingFormDraft> : {};
  } catch {
    return {};
  }
};

const Contact = () => {
  const [draft] = useState(readBookingDraft);
  const [name, setName] = useState(draft.name ?? "");
  const [phone, setPhone] = useState(draft.phone ?? "");
  const [selection, setSelection] = useState(draft.selection ?? `service:${services[0].id}`);
  const [serviceDuration, setServiceDuration] = useState(draft.serviceDuration ?? "60");
  const [date, setDate] = useState(draft.date ?? "");
  const [time, setTime] = useState(draft.time ?? "");
  const [location, setLocation] = useState(draft.location ?? "");
  const [notes, setNotes] = useState(draft.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const submissionLock = useRef(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingSaved, setBookingSaved] = useState(draft.bookingSaved ?? false);
  const [bookingId, setBookingId] = useState(draft.bookingId ?? "");
  const [payableAmount, setPayableAmount] = useState<number | null>(draft.payableAmount ?? null);
  const [startingPayment, setStartingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  useEffect(() => {
    try {
      sessionStorage.setItem(bookingDraftKey, JSON.stringify({
        name,
        phone,
        selection,
        serviceDuration,
        date,
        time,
        location,
        notes,
        bookingSaved,
        bookingId,
        payableAmount,
      } satisfies BookingFormDraft));
    } catch {
      return;
    }
  }, [name, phone, selection, serviceDuration, date, time, location, notes, bookingSaved, bookingId, payableAmount]);

  const selectedService = selection.startsWith("service:")
    ? services.find((item) => item.id === selection.slice("service:".length))
    : undefined;
  const selectedPackage = selection.startsWith("package:")
    ? packages.find((item) => item.id === selection.slice("package:".length))
    : undefined;
  const durationOptions = selectedService && /\bor\b/i.test(selectedService.duration)
    ? selectedService.duration.match(/\d+/g) ?? []
    : [];
  const selectedName = selectedService?.name ?? selectedPackage?.name ?? "";
  const durationIndex = durationOptions.indexOf(serviceDuration);
  const selectedPrice = selectedService && durationIndex >= 0
    ? selectedService.price.split("/")[durationIndex]?.trim() ?? selectedService.price
    : selectedService?.price ?? selectedPackage?.price ?? "";
  const today = new Date();
  const minDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const submitBookingRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionLock.current || bookingSaved) return;
    submissionLock.current = true;
    setSubmitting(true);
    setBookingError("");
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: name,
          customer_phone: phone,
          item_type: selection.startsWith("service:") ? "service" : "package",
          item_id: selection.slice(selection.indexOf(":") + 1),
          selected_duration: durationOptions.length ? serviceDuration : undefined,
          preferred_date: date,
          preferred_time: time,
          service_address: location,
          customer_notes: notes,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save your booking request.");
      if (typeof result.id !== "string") throw new Error("The booking was saved without a booking reference. Please contact the studio before paying.");
      setBookingId(result.id);
      const amount = Number.isSafeInteger(result.amount_ngn) && result.amount_ngn > 0 ? result.amount_ngn : null;
      setPayableAmount(amount);
      setBookingSaved(true);
      if (amount !== null) await startPayment(result.id);
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Could not save your booking request.");
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  };

  const startPayment = async (id: string) => {
    setStartingPayment(true);
    setPaymentError("");
    try {
      const response = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ booking_id: id }),
      });
      const result = await response.json();
      if (!response.ok || typeof result.checkout_url !== "string") {
        throw new Error(result.error || "Could not start payment.");
      }
      window.location.assign(result.checkout_url);
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : "Could not start payment.");
      setStartingPayment(false);
    }
  };

  return (
    <Layout
      title="Book a Mobile Spa Experience | Salve Maison"
      description="Book a luxury Salve Maison spa experience at your home, hotel, office or private event."
    >
      <section className="bg-gradient-soft py-20 md:py-24">
        <div className="max-w-7xl mx-auto px-4 md:px-8 text-center">
          <p className="kicker text-primary mb-4">Book Your Experience</p>
          <h1 className="font-display text-4xl md:text-6xl font-bold">We'd love to come to you</h1>
          <p className="mt-5 text-muted-foreground max-w-2xl mx-auto">
            Share your preferred treatment, time and location. We’ll review availability and contact
            you to confirm your booking.
          </p>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 md:px-8 grid lg:grid-cols-2 gap-12">
          <div className="bg-card border border-border  p-8 shadow-soft">
            <h2 className="font-display text-2xl font-bold mb-6">Request an appointment</h2>
            <form onSubmit={submitBookingRequest} className="space-y-5">
              <div>
                <label htmlFor="name" className="kicker text-muted-foreground block mb-2">Your name</label>
                <input
                  id="name"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full  border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label htmlFor="phone" className="kicker text-muted-foreground block mb-2">Your phone number</label>
                <input
                  id="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234..."
                  className="w-full border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div>
                <label htmlFor="service" className="kicker text-muted-foreground block mb-2">Treatment or package</label>
                <select
                  id="service"
                  value={selection}
                  onChange={(e) => { setSelection(e.target.value); setServiceDuration("60"); setBookingSaved(false); }}
                  className="w-full  border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <optgroup label="Treatments">
                    {services.map((item) => <option key={item.id} value={`service:${item.id}`}>{item.name} — {item.price}</option>)}
                  </optgroup>
                  <optgroup label="Packages">
                    {packages.map((item) => <option key={item.id} value={`package:${item.id}`}>{item.name} — {item.price}</option>)}
                  </optgroup>
                </select>
                <p className="mt-2 text-xs text-muted-foreground">Listed price: <span className="font-semibold text-foreground">{selectedPrice}</span></p>
              </div>
              {durationOptions.length > 0 && <div>
                <label htmlFor="service-duration" className="kicker text-muted-foreground mb-2 block">Treatment duration</label>
                <select id="service-duration" value={serviceDuration} onChange={(event) => { setServiceDuration(event.target.value); setBookingSaved(false); }} className="w-full border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                  {durationOptions.map((duration, index) => <option key={duration} value={duration}>{duration} minutes — {selectedService?.price.split("/")[index]?.trim()}</option>)}
                </select>
              </div>}
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="date" className="kicker text-muted-foreground block mb-2">Preferred date</label>
                  <input id="date" type="date" required min={minDate} value={date} onChange={(e) => setDate(e.target.value)} className="w-full border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
                </div>
                <div>
                  <label htmlFor="time" className="kicker text-muted-foreground block mb-2">Preferred time</label>
                  <input id="time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="w-full border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
                </div>
              </div>
              <div>
                <label htmlFor="location" className="kicker text-muted-foreground block mb-2">Service address</label>
                <input id="location" required autoComplete="street-address" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Area and full address in Lagos" className="w-full border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
              </div>
              <div>
                <label htmlFor="notes" className="kicker text-muted-foreground block mb-2">Anything we should know?</label>
                <textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  placeholder="Allergies, pregnancy, pressure preference…"
                  className="w-full  border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <button type="submit" disabled={submitting || bookingSaved} className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground px-6 py-3.5 text-xs uppercase tracking-[0.2em] hover:opacity-90 transition disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "Saving request…" : bookingSaved ? "Booking request saved" : "Save booking request"}</button>
              {bookingError && <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">{bookingError}</p>}
              {bookingSaved && <div role="status" className="space-y-3 rounded-lg bg-secondary/40 p-4"><p className="text-sm font-medium">{payableAmount !== null ? startingPayment ? "Booking saved. Opening secure payment…" : paymentError ? "Booking saved, but checkout could not open." : "Booking saved. Continue to secure payment." : "The team will contact you to confirm your quote before payment."}</p>{payableAmount !== null && (paymentError || !startingPayment) && <button type="button" disabled={startingPayment} onClick={() => startPayment(bookingId)} className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-2.5 text-xs text-primary-foreground disabled:opacity-60">{startingPayment ? "Opening secure checkout…" : paymentError ? "Retry payment" : `Pay ${new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(payableAmount)}`}</button>}{paymentError && <p role="alert" className="text-sm text-destructive">{paymentError}</p>}</div>}
              <p className="text-xs text-muted-foreground">Payments are confirmed only after Bachs securely verifies the transaction.</p>
            </form>
          </div>

          {/* Details */}
          <div className="space-y-8">
            <div>
              <h2 className="font-display text-2xl font-bold mb-5">Find us</h2>
              <ul className="space-y-4 text-sm text-muted-foreground">
                <li className="flex gap-3">
                  <MapPin className="w-5 h-5 text-primary shrink-0" />
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SALVE.location)}`} target="_blank" rel="noreferrer" className="hover:text-primary transition">
                    {SALVE.location}
                  </a>
                </li>
                <li className="flex gap-3">
                  <Phone className="w-5 h-5 text-primary shrink-0" />
                  <a href={waLink()} target="_blank" rel="noreferrer" className="hover:text-primary transition">
                    {SALVE.phoneDisplay} (call or WhatsApp)
                  </a>
                </li>
                <li className="flex gap-3">
                  <Mail className="w-5 h-5 text-primary shrink-0" />
                  <a href={`mailto:${SALVE.email}`} className="hover:text-primary transition break-all">
                    {SALVE.email}
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-xl font-bold mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" /> Opening hours
              </h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {SALVE.hours.map((h) => (
                  <li key={h.day} className="flex justify-between border-b border-border pb-2">
                    <span>{h.day}</span>
                    <span className="text-foreground">{h.time}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-display text-xl font-bold mb-4">Follow the house</h3>
              <div className="flex items-center gap-5">
                <a
                  href={`https://instagram.com/${SALVE.instagram}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Instagram @${SALVE.instagram}`}
                  title={`Instagram @${SALVE.instagram}`}
                  className="inline-flex h-12 w-12 items-center justify-center text-foreground transition hover:-translate-y-0.5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Instagram className="h-7 w-7" />
                </a>
                <a
                  href={`https://tiktok.com/@${SALVE.tiktok}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`TikTok @${SALVE.tiktok}`}
                  title={`TikTok @${SALVE.tiktok}`}
                  className="inline-flex h-12 w-12 items-center justify-center text-foreground transition hover:-translate-y-0.5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <TikTokIcon className="h-7 w-7" />
                </a>
                <a
                  href={`https://snapchat.com/add/${SALVE.snapchat}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Snapchat @${SALVE.snapchat}`}
                  title={`Snapchat @${SALVE.snapchat}`}
                  className="inline-flex h-12 w-12 items-center justify-center text-foreground transition hover:-translate-y-0.5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <SnapchatIcon className="h-7 w-7" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default Contact;
