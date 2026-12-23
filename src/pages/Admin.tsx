import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, ChevronRight, CreditCard, Eye, EyeOff, LayoutDashboard, LogOut, Menu, Search, Settings, X } from "lucide-react";

type Booking = {
  id: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  item_name: string;
  amount_ngn: number | null;
  listed_price?: string | null;
  preferred_date: string;
  preferred_time: string;
  service_address: string;
  customer_notes: string | null;
  status: string;
  bachs_checkout_id?: string | null;
  bachs_payment_id?: string | null;
  paid_at?: string | null;
};

type Tab = "overview" | "bookings" | "payments" | "settings";
const navItems: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "bookings", label: "Bookings", icon: CalendarDays },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "settings", label: "Settings", icon: Settings },
];
const money = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const dateLabel = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

const Admin = () => {
  const [authenticated, setAuthenticated] = useState(false);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("bookings");
  const [menuOpen, setMenuOpen] = useState(false);
  const [bookingFiltersOpen, setBookingFiltersOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...init.headers },
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Request failed.");
    return result;
  }, []);

  const loadBookings = useCallback(async () => {
    const rows = await api("/api/admin/bookings") as Booking[];
    setBookings(rows);
  }, [api]);

  useEffect(() => {
    api("/api/admin/auth")
      .then((result) => setAuthenticated(result.authenticated))
      .catch(() => setAuthenticated(false))
      .finally(() => setReady(true));
  }, [api]);

  useEffect(() => {
    if (authenticated) loadBookings().catch((cause: Error) => setError(cause.message));
  }, [authenticated, loadBookings]);

  useEffect(() => {
    if (!authenticated) return;
    const refresh = () => {
      if (document.visibilityState === "visible") loadBookings().catch((cause: Error) => setError(cause.message));
    };
    const interval = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [authenticated, loadBookings]);

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/admin/auth", { method: "POST", body: JSON.stringify({ action: "login", password }) });
      setPassword("");
      setAuthenticated(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    try { await api("/api/admin/auth", { method: "POST", body: JSON.stringify({ action: "logout" }) }); } finally {
      setAuthenticated(false);
      setBookings([]);
      setActiveTab("bookings");
    }
  };

  const updateStatus = async (id: string, status: string) => {
    setError("");
    try {
      const updated = await api("/api/admin/bookings", { method: "PATCH", body: JSON.stringify({ id, status }) }) as Booking;
      setBookings((current) => current.map((booking) => booking.id === id ? updated : booking));
      setNotice("Booking status updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update booking.");
    }
  };

  const changePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await api("/api/admin/auth", { method: "POST", body: JSON.stringify({ action: "change-password", currentPassword, newPassword }) });
      setCurrentPassword("");
      setNewPassword("");
      setNotice("Password updated successfully.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update password.");
    }
  };

  const filteredBookings = useMemo(() => {
    const query = search.trim().toLowerCase();
    return bookings.filter((booking) => {
      const matchesQuery = !query || `${booking.customer_name} ${booking.item_name} ${booking.customer_phone}`.toLowerCase().includes(query);
      return matchesQuery && (statusFilter === "all" || booking.status === statusFilter);
    });
  }, [bookings, search, statusFilter]);

  if (!ready) return <main className="grid min-h-screen place-items-center bg-[#f6f4ee]"><div className="h-8 w-8 animate-spin rounded-full border-2 border-[#3d472c] border-t-transparent" /></main>;

  if (!authenticated) return (
    <main className="relative isolate grid min-h-[100svh] place-items-center overflow-hidden bg-white px-[18px] py-7 font-sans text-[#171717]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="admin-login-blob admin-login-blob-gold" />
        <span className="admin-login-blob admin-login-blob-blue" />
        <span className="admin-login-blob admin-login-blob-green" />
        <span className="admin-login-blob admin-login-blob-pink" />
      </div>
      <section className="admin-login-card relative z-10 w-full max-w-[390px] overflow-hidden rounded-[15px] bg-[#efe6d4] px-9 pb-[30px] pt-[38px] text-center shadow-[0_24px_55px_rgba(17,24,39,0.19)]">
        <div className="relative z-10">
          <div className="mb-5 flex items-center justify-center gap-2.5">
            <img className="h-12 w-12 rounded-full bg-[#3d472c] p-1.5 object-contain" src="/salve-maison-logo.png" alt="Salve Maison" />
            <span className="text-[10px] font-bold tracking-[0.16em] text-[#3d472c]">ADMIN</span>
          </div>
          <h1 className="font-sans text-[23px] font-bold tracking-[-0.035em] text-[#161616]">Hi, welcome back!</h1>
          <p className="mb-5 mt-2 text-xs text-[#707070]">Sign in to manage your bookings.</p>
          <form onSubmit={signIn} className="space-y-3.5">
            <label className="block text-left text-[10px] font-semibold text-[#555]" htmlFor="admin-password">Admin password</label>
            <div className="flex h-[43px] items-center gap-2 rounded-full border border-[#222] bg-white px-3.5 transition focus-within:border-[#1854ed] focus-within:ring-2 focus-within:ring-[#1854ed]/15">
              <input id="admin-password" className="min-w-0 flex-1 bg-transparent text-[13px] text-[#161616] outline-none placeholder:text-[#898f9d]" type={passwordVisible ? "text" : "password"} autoComplete="current-password" placeholder="Enter admin password" required value={password} onChange={(event) => setPassword(event.target.value)} />
              <button type="button" onClick={() => setPasswordVisible((visible) => !visible)} aria-label={passwordVisible ? "Hide password" : "Show password"} className="grid h-7 w-7 shrink-0 place-items-center text-[#666] hover:text-[#161616]">{passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </div>
            {error && <p role="alert" className="rounded-lg bg-[#fff0f0] px-3 py-2.5 text-left text-xs text-[#b42332]">{error}</p>}
            <button disabled={busy} className="mx-auto block min-h-[42px] w-full rounded-full bg-[#f2b735] px-7 text-[10px] font-bold uppercase tracking-[0.14em] text-[#29251b] transition hover:bg-[#e5a91f] disabled:opacity-60">{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <a className="mt-3 inline-block text-[10px] text-[#555] underline-offset-2 hover:underline" href="/">Return to site</a>
        </div>
      </section>
    </main>
  );

  const currentLabel = navItems.find((item) => item.id === activeTab)?.label ?? "Overview";
  const confirmedCount = bookings.filter((booking) => booking.status === "confirmed").length;
  const completedCount = bookings.filter((booking) => booking.status === "completed").length;
  const pendingCount = bookings.filter((booking) => booking.status === "pending_payment").length;

  return (
    <main className="relative isolate min-h-screen bg-[#e9eaf0] p-0 font-sans text-[#292a28] sm:p-4 lg:p-7">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <span className="admin-login-blob admin-login-blob-gold" />
        <span className="admin-login-blob admin-login-blob-blue" />
        <span className="admin-login-blob admin-login-blob-green" />
        <span className="admin-login-blob admin-login-blob-pink" />
      </div>
      <div className="relative z-10 mx-auto min-h-[calc(100vh-2rem)] max-w-[1480px] overflow-hidden rounded-none border border-white/10 bg-transparent shadow-[0_24px_80px_rgba(46,44,38,0.1)] sm:rounded-[26px]">
       <div className="grid min-h-[calc(100vh-2rem)] lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden flex-col border-r border-white/35 bg-white/35 px-4 py-7 text-[#373834] backdrop-blur-xl lg:flex">
        <div className="mb-12 px-2"><AdminWordmark /><p className="mt-2 text-[9px] uppercase tracking-[0.18em] text-[#4f4d46]">Booking studio</p></div>
        <p className="mb-3 px-2 text-[9px] font-bold uppercase tracking-[0.22em] text-[#5f5d55]">Workspace</p>
        <nav className="space-y-1">
          <button onClick={() => { setActiveTab("bookings"); setBookingFiltersOpen((open) => !open); setError(""); setNotice(""); }} aria-expanded={bookingFiltersOpen} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[12px] transition ${activeTab === "bookings" ? "bg-[#d2cec3] font-bold text-[#282a28]" : "text-[#64645e] hover:bg-white/70"}`}><CalendarDays className="h-5 w-5" />Bookings<ChevronRight className={`ml-auto h-4 w-4 transition-transform ${bookingFiltersOpen ? "rotate-90" : ""}`} /></button>
          <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${bookingFiltersOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}><div className="overflow-hidden"><div className="ml-3 mt-1 flex flex-col gap-1">{[["all", "All bookings"], ["pending_payment", "Awaiting payment"], ["confirmed", "Confirmed"], ["completed", "Completed"], ["cancelled", "Cancelled"]].map(([value, label]) => <button key={value} onClick={() => { setActiveTab("bookings"); setStatusFilter(value); setError(""); setNotice(""); }} className={`flex min-h-9 w-full items-center rounded-full px-3 text-left text-[10px] transition-colors duration-200 ${activeTab === "bookings" && statusFilter === value ? "bg-white font-semibold text-[#383934] shadow-sm" : "text-[#514f49] hover:bg-white/70"}`}>{label}</button>)}</div></div></div>
          {navItems.filter(({ id }) => id !== "bookings").map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setActiveTab(id); setError(""); setNotice(""); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[12px] transition ${activeTab === id ? "bg-[#d2cec3] font-bold text-[#282a28]" : "text-[#64645e] hover:bg-white/70"}`}><Icon className="h-5 w-5" />{label}</button>)}
        </nav>
        <button onClick={signOut} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-3 text-left text-[11px] font-semibold text-[#51433c] transition hover:bg-white/70"><LogOut className="h-5 w-5" />Sign out</button>
      </aside>
      <div className="min-w-0">
      <header className="fixed inset-x-0 top-0 z-30 mx-auto flex h-[68px] max-w-[1480px] items-center justify-between border-b border-white/35 bg-white/35 px-4 shadow-[0_8px_28px_rgba(52,49,41,0.035)] backdrop-blur-xl sm:inset-x-4 sm:top-4 sm:rounded-t-[26px] sm:px-7 lg:inset-x-7 lg:top-7 lg:px-9">
        <div className="flex items-center gap-3"><AdminWordmark className="text-[#33342f]" /><span aria-current="page" className="text-[9px] font-semibold lowercase tracking-[0.12em] text-[#55534c]">/ {currentLabel}</span>
          <label className="hidden h-9 w-60 items-center gap-2 rounded-full bg-[#efeee9] px-3 text-[#55534c] sm:flex"><Search className="h-4 w-4" /><input aria-label="Search bookings" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search bookings" className="w-full bg-transparent text-xs text-[#292a28] outline-none placeholder:text-[#625f57]" /></label>
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <span className="hidden items-center gap-2 rounded-full bg-[#eeece6] px-3 py-2 text-[10px] font-semibold text-[#484940] md:inline-flex"><i className="h-2 w-2 rounded-full bg-[#65794e]" />Booking desk live</span>
          <button onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? "Close admin navigation" : "Open admin navigation"} aria-expanded={menuOpen} className="group grid h-10 w-10 place-items-center rounded-full text-[#383a35] transition hover:bg-[#eeece6] lg:hidden"><span className="flex w-[18px] flex-col gap-[5px]"><i className={`h-[2px] w-full rounded-full bg-current transition-transform duration-300 ${menuOpen ? "translate-y-[7px] rotate-45" : "group-hover:translate-x-1"}`} /><i className={`h-[2px] w-full rounded-full bg-current transition-all duration-300 ${menuOpen ? "scale-x-0 opacity-0" : "group-hover:-translate-x-1"}`} /><i className={`h-[2px] w-full rounded-full bg-current transition-transform duration-300 ${menuOpen ? "-translate-y-[7px] -rotate-45" : "group-hover:translate-x-1"}`} /></span></button>
        </div>
      </header>

      {menuOpen && <div className="fixed inset-0 z-40 bg-[#1c2118]/35 lg:hidden" onClick={() => setMenuOpen(false)} />}
      {menuOpen && <aside className="fixed inset-y-0 right-0 z-50 flex w-[min(84vw,300px)] flex-col border-l border-white/35 bg-white/35 p-5 text-[#373834] shadow-2xl backdrop-blur-xl lg:hidden">
        <div className="mb-8 flex items-center justify-between border-b border-[#dedbd2] pb-5"><div><AdminWordmark /><p className="mt-2 text-[10px] text-[#5f5d55]">Admin workspace</p></div><button onClick={() => setMenuOpen(false)} aria-label="Close admin navigation" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/80"><X className="h-5 w-5" /></button></div>
        <nav className="space-y-1"><button onClick={() => { setActiveTab("bookings"); setBookingFiltersOpen((open) => !open); setError(""); setNotice(""); }} aria-expanded={bookingFiltersOpen} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ${activeTab === "bookings" ? "bg-[#d2cec3] font-semibold text-[#292a28]" : "text-[#66665f] hover:bg-white/80"}`}><CalendarDays className="h-5 w-5" />Bookings<ChevronRight className={`ml-auto h-4 w-4 transition-transform ${bookingFiltersOpen ? "rotate-90" : ""}`} /></button>
          <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${bookingFiltersOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}><div className="overflow-hidden"><div className="ml-3 mt-1 flex flex-col gap-1">{[["all", "All bookings"], ["pending_payment", "Awaiting payment"], ["confirmed", "Confirmed"], ["completed", "Completed"], ["cancelled", "Cancelled"]].map(([value, label]) => <button key={value} onClick={() => { setActiveTab("bookings"); setStatusFilter(value); setMenuOpen(false); setError(""); setNotice(""); }} className={`flex min-h-10 w-full items-center rounded-full px-3 text-left text-xs transition-colors duration-200 ${activeTab === "bookings" && statusFilter === value ? "bg-white font-semibold text-[#383934] shadow-sm" : "text-[#514f49] hover:bg-white/80"}`}>{label}</button>)}</div></div></div>
          {navItems.filter(({ id }) => id !== "bookings").map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setActiveTab(id); setMenuOpen(false); setError(""); setNotice(""); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ${activeTab === id ? "bg-[#d2cec3] font-semibold text-[#292a28]" : "text-[#66665f] hover:bg-white/80"}`}><Icon className="h-5 w-5" />{label}</button>)}
        </nav>
        <button onClick={signOut} className="mt-auto flex items-center gap-3 border-t border-[#dedbd2] px-3 pt-5 text-left text-xs font-semibold text-[#6d625b]"><LogOut className="h-5 w-5" />Sign out</button>
      </aside>}

      <section className="px-4 pb-7 pt-[92px] sm:px-7 lg:px-9 lg:pb-9 lg:pt-[108px]">
        {activeTab !== "payments" && <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="font-sans text-3xl font-black tracking-[-0.045em] text-[#202334] sm:text-[38px]">{activeTab === "bookings" ? "Bookings" : activeTab === "overview" ? "Good to see you" : currentLabel}</h1>{activeTab === "bookings" && <p className="mt-1 text-xs text-[#858a9a]">{filteredBookings.length} booking{filteredBookings.length === 1 ? "" : "s"} found</p>}</div><div className="hidden items-center gap-2 rounded-lg border border-[#ececf1] bg-white px-3 py-2 text-[10px] text-[#777e91] sm:flex"><CalendarDays className="h-3.5 w-3.5" />{new Date().toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" })}</div></div>}

        {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
        {notice && <div className="mb-5 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"><Check className="h-4 w-4" />{notice}</div>}

        {activeTab === "overview" && <div className="space-y-7">
          <section className="relative overflow-hidden rounded-2xl bg-[#353b32] px-5 py-6 text-[#faf8f1] sm:px-7 sm:py-8">
            <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full border border-white/10" /><div className="absolute -right-2 -top-8 h-32 w-32 rounded-full border border-white/10" />
            <p className="relative text-[9px] font-bold uppercase tracking-[0.24em] text-[#d7cdb9]">Booking operations</p>
            <div className="relative mt-3 flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-sans text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">{pendingCount ? `${pendingCount} booking${pendingCount === 1 ? "" : "s"} need payment review` : `${confirmedCount} visit${confirmedCount === 1 ? "" : "s"} confirmed`}</h2><p className="mt-2 max-w-md text-xs leading-5 text-[#d4d1c8]">{pendingCount ? "Check payment status before confirming these appointments." : "Review the latest requests and keep upcoming appointments on track."}</p></div><button onClick={() => { setActiveTab("bookings"); setStatusFilter(pendingCount ? "pending_payment" : "all"); }} className="rounded-full bg-[#f2b735] px-4 py-2.5 text-[10px] font-bold text-[#29251b] transition hover:bg-[#e5a91f]">{pendingCount ? "Review payments" : "Review bookings"}</button></div>
          </section>
          <section aria-label="Booking statistics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[
            { label: "Total bookings", value: bookings.length, note: "All-time requests", icon: CalendarDays },
            { label: "Awaiting payment", value: pendingCount, note: "Needs follow-up", icon: CreditCard },
            { label: "Confirmed", value: confirmedCount, note: "Scheduled visits", icon: Check },
            { label: "Completed", value: completedCount, note: "Care delivered", icon: LayoutDashboard },
          ].map(({ label, value, note, icon: Icon }) => <article key={label} className="group flex aspect-square min-w-0 flex-col justify-between rounded-2xl border border-[#e8e5dc] bg-white p-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(54,52,44,0.07)] sm:p-4"><div className="flex items-start justify-between"><span className="grid h-9 w-9 place-items-center text-[#4c5042]"><Icon className="h-5 w-5" /></span></div><div><p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[#5f5d55] sm:text-[10px]">{label}</p><p className="mt-2 text-3xl font-bold leading-none tracking-[-0.06em] text-[#32342f]">{value}</p><p className="mt-2 text-[9px] text-[#5f5d55]">{note}</p></div></article>)}</section>
          {pendingCount > 0 && <button onClick={() => { setActiveTab("bookings"); setStatusFilter("pending_payment"); }} className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#d8a52f] bg-[#f2b735] px-4 py-3 text-left text-[#29251b] transition hover:bg-[#e5a91f] sm:px-5"><span className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#e5a91f] text-[#29251b]"><CreditCard className="h-4 w-4" /></span><span><strong className="block text-xs font-semibold">Payment follow-up needed</strong><span className="mt-0.5 block text-[10px] text-[#49402c]">{pendingCount} booking{pendingCount === 1 ? "" : "s"} awaiting payment verification</span></span></span><ChevronRight className="h-4 w-4 shrink-0 text-[#49402c]" /></button>}
          <section className="overflow-hidden rounded-xl border border-[#e8e5dc] bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efede8] px-4 py-4 sm:px-5"><div><p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#5f5d55]">Latest activity</p><h2 className="mt-1 font-sans text-lg font-bold tracking-[-0.025em] text-[#32342f]">Recent bookings</h2><p className="mt-1 text-[10px] text-[#5f5d55]">The newest requests received by your studio</p></div><button onClick={() => { setActiveTab("bookings"); setStatusFilter("all"); }} className="rounded-full bg-[#f2b735] px-3.5 py-2 text-[10px] font-semibold text-[#29251b] transition hover:bg-[#e5a91f]">View all</button></div>{bookings.length ? <BookingTable bookings={bookings.slice(0, 5)} /> : <EmptyBookings />}</section>
        </div>}

        {activeTab === "bookings" && <section className="overflow-hidden rounded-xl border border-[#e5e2da] bg-white"><div className="flex items-center justify-between border-b border-[#efede8] bg-[#f8f7f3] px-4 py-3 sm:px-5"><p className="text-[10px] font-semibold text-[#514f47]">{statusFilter === "all" ? "All booking records" : statusFilter.replace(/_/g, " ")}</p><span className="inline-flex items-center gap-1.5 text-[10px] text-[#514f47]"><CalendarDays className="h-3.5 w-3.5" /> Booking list</span></div>{filteredBookings.length ? <BookingTable bookings={filteredBookings} updateStatus={updateStatus} /> : <EmptyBookings />}</section>}

        {activeTab === "payments" && <PaymentPanel bookings={bookings} />}

        {activeTab === "settings" && <section className="max-w-3xl rounded-2xl border border-[#e7e4db] bg-white p-5 sm:p-7"><div className="mb-6 border-b border-[#eeece5] pb-5"><h2 className="font-sans text-xl font-semibold">Security</h2><p className="mt-1 text-sm text-[#77796e]">Change the password used to access this admin workspace.</p></div><form onSubmit={changePassword} className="space-y-4"><label className="block text-sm font-medium">Current password<span className="mt-2 flex items-center gap-2 rounded-xl border border-[#e5e2d8] bg-[#fffefa] px-4 focus-within:border-[#778361]"><input className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none" type={currentPasswordVisible ? "text" : "password"} autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /><button type="button" onClick={() => setCurrentPasswordVisible((visible) => !visible)} aria-label={currentPasswordVisible ? "Hide current password" : "Show current password"} className="grid h-7 w-7 shrink-0 place-items-center text-[#7c8496] hover:text-[#33342f]">{currentPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label><label className="block text-sm font-medium">New password<span className="mt-2 flex items-center gap-2 rounded-xl border border-[#e5e2d8] bg-[#fffefa] px-4 focus-within:border-[#778361]"><input className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none" type={newPasswordVisible ? "text" : "password"} autoComplete="new-password" minLength={12} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><button type="button" onClick={() => setNewPasswordVisible((visible) => !visible)} aria-label={newPasswordVisible ? "Hide new password" : "Show new password"} className="grid h-7 w-7 shrink-0 place-items-center text-[#7c8496] hover:text-[#33342f]">{newPasswordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span><span className="mt-1 block text-xs font-normal text-[#85877b]">Use at least 12 characters.</span></label><button className="rounded-xl bg-[#f2b735] px-5 py-3 text-sm font-semibold text-[#29251b] hover:bg-[#e5a91f]">Update password</button></form></section>}
      </section>
      </div>
      </div>
      </div>
    </main>
  );
};

function EmptyBookings() {
  return <div className="px-5 py-14 text-center"><div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-[#f1f2eb] text-[#4f5c3c]"><CalendarDays className="h-5 w-5" /></div><p className="font-medium">No booking records yet</p><p className="mt-1 text-sm text-[#5f6158]">New booking requests will show up here.</p></div>;
}

function PaymentPanel({ bookings }: { bookings: Booking[] }) {
  const verifiedBookings = bookings.filter((booking) => ["paid", "confirmed", "completed"].includes(booking.status));
  const pendingBookings = bookings.filter((booking) => booking.status === "pending_payment");
  const paidTotal = verifiedBookings.reduce((total, booking) => total + (booking.amount_ngn ?? 0), 0);
  const paymentRows = bookings.filter((booking) => booking.amount_ngn !== null || booking.listed_price);
  const paymentLabels: Record<string, string> = {
    pending_payment: "Awaiting payment",
    paid: "Paid · awaiting confirmation",
    confirmed: "Paid · confirmed",
    completed: "Paid · completed",
    payment_failed: "Payment failed",
    cancelled: "Cancelled",
  };

  return <section className="space-y-5">
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      <article className="flex aspect-square min-w-0 flex-col justify-between rounded-2xl border border-[#e7e4db] bg-white p-3 sm:p-5"><p className="text-[9px] leading-tight text-[#858278] sm:text-xs">Verified paid</p><p className="text-lg font-bold text-[#32342f] sm:text-2xl">{verifiedBookings.length}</p></article>
      <article className="flex aspect-square min-w-0 flex-col justify-between rounded-2xl border border-[#e7e4db] bg-white p-3 sm:p-5"><p className="text-[9px] leading-tight text-[#858278] sm:text-xs">Awaiting payment</p><p className="text-lg font-bold text-[#32342f] sm:text-2xl">{pendingBookings.length}</p></article>
      <article className="flex aspect-square min-w-0 flex-col justify-between rounded-2xl border border-[#e7e4db] bg-white p-3 sm:p-5"><p className="text-[9px] leading-tight text-[#858278] sm:text-xs">Paid total</p><p className="break-words text-sm font-bold text-[#32342f] sm:text-xl">{money.format(paidTotal)}</p></article>
    </div>
    <div className="overflow-hidden rounded-xl border border-[#e5e2da] bg-white"><div className="border-b border-[#efede8] bg-[#f8f7f3] px-4 py-3 sm:px-5"><p className="text-sm font-semibold text-[#514f47]">Booking payment activity</p></div>
      {paymentRows.length ? <div className="divide-y divide-[#efede8]">{paymentRows.map((booking) => <article key={booking.id} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1.2fr)_auto_auto] sm:items-center sm:px-5"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#33342f]">{booking.customer_name} <span className="font-normal text-[#96938a]">· {booking.item_name}</span></p><p className="mt-1 truncate text-xs text-[#858278]">Booking #{booking.id.slice(0, 8).toUpperCase()}{booking.bachs_payment_id ? ` · Payment ${booking.bachs_payment_id}` : booking.bachs_checkout_id ? ` · Checkout ${booking.bachs_checkout_id}` : ""}</p></div><p className="text-sm font-bold text-[#373c4e]">{booking.amount_ngn === null ? booking.listed_price || "Price pending" : money.format(booking.amount_ngn)}</p><span className={`w-fit rounded-full px-2.5 py-1.5 text-[10px] font-semibold ${["paid", "confirmed", "completed"].includes(booking.status) ? "bg-[#e8f8f1] text-[#188b67]" : booking.status === "payment_failed" ? "bg-[#fff0f1] text-[#c34b5b]" : "bg-[#fff4e3] text-[#a47720]"}`}>{paymentLabels[booking.status] ?? booking.status.replace(/_/g, " ")}</span></article>)}</div> : <EmptyBookings />}
    </div>
  </section>;
}

function BookingTable({ bookings, updateStatus }: { bookings: Booking[]; updateStatus?: (id: string, status: string) => void }) {
  return <div className="w-full">
    <div className="hidden grid-cols-[.65fr_1.3fr_1.05fr_1.1fr_.7fr_1fr] gap-3 bg-[#fafafd] px-5 py-3 text-[9px] font-bold uppercase tracking-[0.1em] text-[#5f625a] lg:grid"><span>Booking ID</span><span>Client / treatment</span><span>Date & time</span><span>Service address</span><span>Total</span><span>Status / action</span></div>
    <div className="space-y-1.5 p-2 sm:p-3">{bookings.map((booking) => <BookingRow key={booking.id} booking={booking} updateStatus={updateStatus} />)}</div>
  </div>;
}

function BookingRow({ booking, updateStatus }: { booking: Booking; updateStatus?: (id: string, status: string) => void }) {
  const statusStyles: Record<string, string> = {
    pending_payment: "bg-[#fff4e3] text-[#a47720]",
    paid: "bg-[#e8f8f1] text-[#188b67]",
    confirmed: "bg-[#e8f8f1] text-[#188b67]",
    completed: "bg-[#f0f1f5] text-[#73798a]",
    cancelled: "bg-[#fff0f1] text-[#c34b5b]",
    payment_failed: "bg-[#fff0f1] text-[#c34b5b]",
  };
  const nextStatuses = booking.status === "paid" ? ["confirmed"] : booking.status === "confirmed" ? ["completed"] : booking.status === "pending_payment" && !booking.bachs_checkout_id ? ["cancelled"] : [];
  return <article className="grid gap-2 rounded-lg border border-[#eef0f5] bg-white px-3 py-3 transition hover:border-[#cfd7ff] hover:bg-[#f8f9ff] sm:px-4 lg:grid-cols-[.65fr_1.3fr_1.05fr_1.1fr_.7fr_1fr] lg:items-center lg:gap-3">
    <p className="text-[10px] font-semibold text-[#55584f] lg:truncate">#{booking.id.slice(0, 6).toUpperCase()}</p>
    <div className="min-w-0"><p className="truncate text-[11px] font-bold text-[#282c3a]">{booking.customer_name}</p><p className="mt-1 truncate text-[9px] text-[#555b68]">{booking.item_name} <span className="px-1 text-[#777b83]">·</span> {booking.customer_phone}</p></div>
    <p className="text-[10px] text-[#414655]">{dateLabel(booking.preferred_date)}<span className="pl-1.5 text-[#555b68]">{booking.preferred_time}</span></p>
    <p className="truncate text-[9px] text-[#505665]" title={booking.service_address}>{booking.service_address}</p>
    <p className="text-[11px] font-bold text-[#373c4e]">{booking.amount_ngn === null ? booking.listed_price || "Price pending" : money.format(booking.amount_ngn)}</p>
    <div className="flex items-center justify-between gap-2 lg:justify-start">{updateStatus && nextStatuses.length ? <select aria-label={`Update status for ${booking.item_name}`} className="max-w-full rounded-md border border-[#e7e9f0] bg-white px-2 py-1.5 text-[9px] capitalize" value={booking.status} onChange={(event) => updateStatus(booking.id, event.target.value)}><option value={booking.status} disabled>{booking.status.replace(/_/g, " ")}</option>{nextStatuses.map((status) => <option key={status} value={status}>{status.replace(/_/g, " ")}</option>)}</select> : <span className={`rounded-full px-2.5 py-1.5 text-[9px] font-semibold capitalize ${statusStyles[booking.status] ?? "bg-[#f0f1f5] text-[#73798a]"}`}>{booking.status.replace(/_/g, " ")}</span>}</div>
    {booking.customer_notes && <p className="border-t border-[#eef0f5] pt-2 text-[10px] text-[#777e90] lg:col-span-6">Note: {booking.customer_notes}</p>}
  </article>;
}

export default Admin;

function AdminWordmark({ className = "" }: { className?: string }) {
  return <span aria-label="Salve Maison" className={`inline-flex flex-col items-start leading-none ${className}`}>
    <span className="font-display text-[19px] font-semibold tracking-[0.2em] not-italic">SALVE</span>
    <span className="mt-1 text-[7px] font-semibold uppercase tracking-[0.38em]">MAISON</span>
  </span>;
}
