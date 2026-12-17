"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { BottomNav } from "@/components/bottom-nav";
import { GROUP_TIERS } from "@/lib/group-tiers";

interface Store {
  id: string;
  name: string;
  imageUrl: string | null;
  heroImage: string | null;
  address: string | null;
}

interface GangDetail {
  id: string;
  name: string;
  emoji: string;
  motto: string | null;
  campus: string | null;
  deliveryAddress: string | null;
  whatsappLink: string | null;
  inviteCode: string;
  creatorName: string;
  createdAt: string;
  members: { id: string; userId: string; firstName: string; role: string; joinedAt: string }[];
}

interface GroupBuy {
  id: string;
  restaurantName: string;
  restaurantImage: string | null;
  restaurantBanner: string | null;
  restaurantTarget: number;
  restaurantWindowMins: number;
  coordinatorName: string;
  memberCount: number;
  paidMemberCount: number;
  currentDiscount: number;
  status: string;
  deadline: string;
  deliveryAddress: string;
  inviteCode: string;
  myCommitment: boolean;
  myPaymentStatus: string | null;
}

function timeLeft(deadline: string): string {
  const diff = new Date(deadline).getTime() - Date.now();
  if (diff <= 0) return "Expired";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins} min left`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m left` : `${hrs}h left`;
}

export default function GangDetailPage() {
  return (
    <Suspense fallback={<div className="flex-1 max-w-[428px] mx-auto w-full min-h-screen" style={{ background: "var(--bg)" }} />}>
      <GangDetailInner />
    </Suspense>
  );
}

function GangDetailInner() {
  const params = useParams();
  const router = useRouter();
  const gangId = params.id as string;

  const searchParams = useSearchParams();
  const [gang, setGang] = useState<GangDetail | null>(null);
  const [groupBuys, setGroupBuys] = useState<GroupBuy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Commitment flow
  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState("");

  // Store picker for starting a group buy
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  const [stores, setStores] = useState<Store[]>([]);
  const [storesLoading, setStoresLoading] = useState(false);
  const [storeSearch, setStoreSearch] = useState("");
  const storePickerRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async () => {
    try {
      const [gangRes, buysRes] = await Promise.all([
        fetch(`/api/gangs/${gangId}`),
        fetch(`/api/group-orders?gangId=${gangId}`),
      ]);
      const gangData = await gangRes.json();
      const buysData = await buysRes.json();
      if (gangData.success) setGang(gangData.data);
      else setError(gangData.error || "Group not found");
      if (buysData.success) setGroupBuys(buysData.data || []);
    } catch {
      setError("Couldn\u2019t load group details");
    }
    setLoading(false);
  }, [gangId]);

  useEffect(() => { loadData(); }, [loadData]);

  // Poll for updates every 10s when there's an active buy
  useEffect(() => {
    const hasActive = groupBuys.some(b => b.status === "OPEN" || b.status === "CLOSED");
    if (!hasActive) return;
    const iv = setInterval(() => loadData(), 10000);
    return () => clearInterval(iv);
  }, [groupBuys, loadData]);

  // Handle Paystack return — verify commitment
  useEffect(() => {
    const commitRef = searchParams.get("commitment_ref");
    if (!commitRef) return;

    async function verify() {
      try {
        // Try all group orders for this gang to find the one with this commitment
        const res = await fetch(`/api/group-orders?gangId=${gangId}`);
        const data = await res.json();
        if (data.success) {
          for (const order of data.data || []) {
            await fetch(`/api/group-orders/${order.id}/verify-commitment?reference=${commitRef}`).catch(() => {});
          }
        }
        loadData();
        window.history.replaceState({}, "", window.location.pathname);
      } catch { /* silent */ }
    }
    verify();
  }, [searchParams, groupBuys, loadData]);

  // Auto-close expired OPEN group buys
  useEffect(() => {
    const expiredOpen = groupBuys.find(b => b.status === "OPEN" && new Date(b.deadline) <= new Date());
    if (!expiredOpen) return;
    fetch(`/api/group-orders/${expiredOpen.id}/close`, { method: "POST" })
      .then(r => r.json())
      .then(d => { if (d.success) loadData(); })
      .catch(() => {});
  }, [groupBuys, loadData]);

  // Open store picker
  function openStorePicker() {
    setStorePickerOpen(true);
    if (stores.length === 0) {
      setStoresLoading(true);
      fetch("/api/stores?category=Food")
        .then(r => r.json())
        .then(d => { if (d.success) setStores(d.data || []); })
        .catch(() => {})
        .finally(() => setStoresLoading(false));
    }
  }

  // Start a group buy at a specific store
  async function handleStartGroupBuy(restaurantId: string) {
    if (committing) return;
    setCommitting(true);
    setCommitError("");
    setStorePickerOpen(false);
    try {
      const res = await fetch("/api/group-orders/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gangId, restaurantId }),
      });
      const data = await res.json();
      if (data.success) {
        window.location.href = data.data.authorizationUrl;
      } else {
        setCommitError(data.error || "Something went wrong");
      }
    } catch {
      setCommitError("Couldn\u2019t reach ChopDrop");
    }
    setCommitting(false);
  }

  // Close store picker on backdrop click
  useEffect(() => {
    if (!storePickerOpen) return;
    function handleClick(e: MouseEvent) {
      if (storePickerRef.current && !storePickerRef.current.contains(e.target as Node)) setStorePickerOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [storePickerOpen]);

  const filteredStores = stores.filter(s => !storeSearch || s.name.toLowerCase().includes(storeSearch.toLowerCase()));

  // Commit to an existing group buy
  async function handleCommitToGroupBuy(groupOrderId: string) {
    if (committing) return;
    setCommitting(true);
    setCommitError("");
    try {
      const res = await fetch("/api/group-orders/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupOrderId }),
      });
      const data = await res.json();
      if (data.success) {
        window.location.href = data.data.authorizationUrl;
      } else {
        setCommitError(data.error || "Something went wrong");
      }
    } catch {
      setCommitError("Couldn\u2019t reach ChopDrop");
    }
    setCommitting(false);
  }


  // Show OPEN (timer running) and CLOSED (timer done, ordering phase) buys
  const activeBuys = groupBuys.filter((b) => b.status === "OPEN" || b.status === "CLOSED");

  if (loading) {
    return (
      <main className="flex-1 max-w-[428px] mx-auto w-full min-h-screen" style={{ background: "var(--bg)" }}>
        <div className="px-5 pt-6">
          <div className="h-8 w-[30%] rounded-[8px] mb-2" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
          <div className="h-5 w-[50%] rounded-[6px] mb-6" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "80ms" }} />
          <div className="h-[120px] w-full rounded-[16px] mb-4" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "160ms" }} />
          <div className="h-[80px] w-full rounded-[16px]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "240ms" }} />
        </div>
        <BottomNav />
      </main>
    );
  }

  if (error || !gang) {
    return (
      <main className="flex-1 max-w-[428px] mx-auto w-full min-h-screen" style={{ background: "var(--bg)" }}>
        <div className="px-5 pt-6 text-center">
          <p className="text-[16px] font-bold mt-20" style={{ color: "var(--text)" }}>Group not found</p>
          <p className="text-[13px] mt-1 mb-4" style={{ color: "var(--text-muted)" }}>{error}</p>
          <button type="button" onClick={() => router.push("/group/create")} className="text-[14px] font-bold press-feedback" style={{ color: "var(--coral)" }}>
            Back to groups
          </button>
        </div>
        <BottomNav />
      </main>
    );
  }

  return (
    <main className="flex-1 max-w-[428px] mx-auto w-full min-h-screen pb-28" style={{ background: "var(--bg)" }}>
      <div className="px-5 pt-4">

        {/* ── Header — back, emoji, name, actions ── */}
        <div className="flex items-center gap-3 mb-5 card-enter card-enter-1">
          <button type="button" onClick={() => router.push("/group/create")} aria-label="Back" className="w-[36px] h-[36px] rounded-full flex items-center justify-center press-feedback shrink-0" style={{ background: "var(--sand)" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          {/* Emoji avatar */}
          <div className="w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0" style={{ background: "var(--sand)", border: "2px solid var(--border)" }}>
            <span className="text-[24px]">{gang.emoji || "\uD83D\uDC65"}</span>
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[20px] font-extrabold truncate leading-tight" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
              {gang.name}
            </h1>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.1em] px-2 py-0.5 rounded-full" style={{ background: "var(--sand)", color: "var(--text-muted)" }}>
                {gang.members.length} {gang.members.length === 1 ? "member" : "members"}
              </span>
              {gang.campus && <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>{gang.campus}</span>}
            </div>
          </div>
          {/* Share button */}
          <button
            type="button"
            onClick={() => { navigator.clipboard.writeText(gang.inviteCode); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
            aria-label="Share invite code"
            className="w-[36px] h-[36px] rounded-full flex items-center justify-center press-feedback shrink-0"
            style={{ background: "var(--sand)" }}
          >
            {copied ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" strokeWidth="2.5" strokeLinecap="round"><path d="m5 12 4 4L19 6" /></svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13" /></svg>
            )}
          </button>
        </div>


        {/* ── Active group buy card (when one is running) ── */}
        {(() => {
          const activeBuy = activeBuys.length > 0 ? activeBuys[0] : null;
          const commitments = activeBuy ? activeBuy.paidMemberCount : 0;
          const currentTierDiscount = activeBuy ? activeBuy.currentDiscount : 0;
          if (!activeBuy) return null;

          return (
            <div className="mb-5 card-enter card-enter-3">
              {/* Restaurant card — only when group buy is active */}
              {activeBuy && (
                <div className="rounded-[16px] overflow-hidden mb-3" style={{ background: "var(--card)", border: "1px solid var(--emerald)" }}>
                  <div className="relative" style={{ height: activeBuy.restaurantBanner ? "120px" : "70px", background: "var(--sand)" }}>
                    {activeBuy.restaurantBanner ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={activeBuy.restaurantBanner} alt={activeBuy.restaurantName} className="w-full h-full object-cover" />
                    ) : activeBuy.restaurantImage ? (
                      <div className="w-full h-full flex items-center justify-center" style={{ background: "var(--emerald)" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={activeBuy.restaurantImage} alt="" className="w-[48px] h-[48px] rounded-full object-cover" style={{ border: "3px solid rgba(255,255,255,0.3)" }} />
                      </div>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center" style={{ background: "var(--emerald)" }}>
                        <span className="text-[24px] font-extrabold text-white" style={{ opacity: 0.4 }}>{activeBuy.restaurantName.charAt(0)}</span>
                      </div>
                    )}
                    {/* Logo overlay */}
                    {activeBuy.restaurantBanner && activeBuy.restaurantImage && (
                      <div className="absolute bottom-2 left-3 w-[38px] h-[38px] rounded-[10px] overflow-hidden" style={{ border: "3px solid white" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={activeBuy.restaurantImage} alt="" className="w-full h-full object-cover" />
                      </div>
                    )}
                    {/* Timer + people badge — bottom right */}
                    <div className="absolute bottom-2 right-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full" style={{ background: "rgba(0,0,0,0.7)" }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></svg>
                      <span className="text-[9px] font-bold text-white tabular-nums">{commitments}/3</span>
                      <span className="text-[9px] font-bold tabular-nums" style={{ color: "var(--emerald)" }}>{timeLeft(activeBuy.deadline)}</span>
                    </div>
                  </div>
                  <div className="p-3">
                    <p className="text-[15px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{activeBuy.restaurantName}</p>
                    <p className="text-[11px] mt-0.5" style={{ color: "var(--emerald)" }}>
                      {commitments > 0 && currentTierDiscount > 0 ? `${currentTierDiscount}% off unlocked` : "Filling up"} &middot; {commitments} {commitments === 1 ? "commitment" : "commitments"}
                    </p>
                  </div>
                </div>
              )}

            </div>
          );
        })()}

        {/* ── Action button — 5 states ── */}
        {(() => {
          const activeBuy = activeBuys.length > 0 ? activeBuys[0] : null;
          const isTimerDone = activeBuy ? new Date(activeBuy.deadline) <= new Date() : false;
          const isClosed = activeBuy?.status === "CLOSED";
          const discount = activeBuy?.currentDiscount || 0;

          // No active buy → no action button (users start from store cards below)
          if (!activeBuy) return null;

          // State 2: Timer running, user hasn't committed → Commit
          if (!isTimerDone && !activeBuy.myCommitment) {
            return (
              <button
                type="button"
                onClick={() => handleCommitToGroupBuy(activeBuy.id)}
                disabled={committing}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-between px-5 text-[15px] font-bold text-white press-feedback disabled:opacity-50 mb-5 card-enter card-enter-4"
                style={{ background: "var(--emerald)" }}
              >
                <span>{committing ? "Joining\u2026" : `Commit to ${activeBuy.restaurantName}`}</span>
                <span className="text-[12px] font-medium opacity-80">{"\u20A6"}1,000</span>
              </button>
            );
          }

          // State 3: Timer running, user committed → Waiting
          if (!isTimerDone && activeBuy.myCommitment) {
            return (
              <div className="rounded-[12px] p-4 mb-5 text-center card-enter card-enter-4" style={{ background: "var(--emerald-soft)", border: "1px solid var(--emerald)" }}>
                <p className="text-[14px] font-bold" style={{ color: "var(--emerald)" }}>
                  You&apos;re committed to {activeBuy.restaurantName}
                </p>
                <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>
                  {activeBuy.paidMemberCount} of 3 needed &middot; {discount > 0 ? `${discount}% off so far` : `${3 - activeBuy.paidMemberCount} more to unlock 30% off`} &middot; {timeLeft(activeBuy.deadline)}
                </p>
              </div>
            );
          }

          // State 4: Timer done, tier met (CLOSED), user committed → Order now
          if ((isTimerDone || isClosed) && activeBuy.myCommitment && discount > 0) {
            return (
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem("chopdrop-active-group-buy", JSON.stringify({
                    groupOrderId: activeBuy.id,
                    inviteCode: activeBuy.inviteCode,
                    discount,
                    commitmentPaid: true,
                    deliveryAddress: activeBuy.deliveryAddress,
                  }));
                  router.push("/home");
                }}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-between px-5 text-[15px] font-bold text-white press-feedback mb-5 card-enter card-enter-4"
                style={{ background: "var(--coral)" }}
              >
                <span>Order from {activeBuy.restaurantName} &mdash; {discount}% off</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
              </button>
            );
          }

          // State 5: Timer done, tier NOT met or not committed → show result
          return (
            <div className="rounded-[12px] p-4 mb-5 text-center card-enter card-enter-4" style={{ background: "var(--coral-soft)" }}>
              <p className="text-[14px] font-bold" style={{ color: "var(--coral)" }}>
                {discount === 0 ? "Group buy didn\u2019t fill" : "You missed this one"}
              </p>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>
                {discount === 0
                  ? `${activeBuy.paidMemberCount} of 3 committed. {"\u20A6"}1,000 will be refunded.`
                  : `${activeBuy.restaurantName} had ${discount}% off. Start a new one below.`}
              </p>
            </div>
          );
        })()}

        {commitError && (
          <div className="mb-5 p-3 rounded-[12px] flex items-center gap-2" style={{ background: "var(--coral-soft)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
            <p className="text-[12px] font-bold" style={{ color: "var(--coral)" }}>{commitError}</p>
          </div>
        )}

        {/* ── Tier cards + explainer — only when no active buy ── */}
        {activeBuys.length === 0 && (
          <div className="card-enter card-enter-4">
            <div className="grid grid-cols-3 gap-2 mb-5">
              {[
                { people: "3+", discount: "30%", color: "#D4A24E", bg: "#FEF9EF", border: "#D4A24E" },
                { people: "5+", discount: "40%", color: "var(--coral)", bg: "var(--coral-soft)", border: "var(--coral)" },
                { people: "10+", discount: "50%", color: "var(--emerald)", bg: "var(--emerald-soft)", border: "var(--emerald)" },
              ].map((tier, i) => (
                <div key={i} className="rounded-[14px] p-3 flex flex-col items-center text-center" style={{ background: tier.bg, border: `1.5px solid ${tier.border}` }}>
                  <p className="text-[22px] font-extrabold tabular-nums leading-none" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: tier.color }}>{tier.discount}</p>
                  <p className="text-[9px] font-extrabold mt-0.5" style={{ color: tier.color }}>off</p>
                  <p className="text-[10px] font-medium mt-1.5" style={{ color: "var(--text-muted)" }}>if {tier.people} buy</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Store cards — hidden when active buy exists ── */}
        {activeBuys.length === 0 && <FeaturedStores gangId={gangId} />}

        {/* ── Members + invite code ── */}
        <div className="mb-4 card-enter card-enter-5">
          <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
            Members ({gang.members.length})
          </h3>
          {/* Inline member avatars */}
          <div className="flex items-center gap-2 mb-3">
            <div className="flex -space-x-2">
              {gang.members.slice(0, 6).map((m, j) => (
                <div key={m.id} className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[11px] font-bold"
                  style={{ background: ["#E84C3D", "#F39C12", "#3498DB", "#1ABC9C", "#9B59B6", "#D4A24E"][j % 6], border: "2px solid var(--bg)", color: "white" }}>
                  {m.firstName.charAt(0).toUpperCase()}
                </div>
              ))}
              {gang.members.length > 6 && (
                <div className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[9px] font-bold"
                  style={{ background: "var(--sand)", border: "2px solid var(--bg)", color: "var(--text-muted)" }}>
                  +{gang.members.length - 6}
                </div>
              )}
            </div>
            <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              {gang.members.map(m => m.firstName).slice(0, 3).join(", ")}{gang.members.length > 3 ? ` +${gang.members.length - 3}` : ""}
            </span>
          </div>

          {/* Invite code — compact row */}
          <div className="flex items-center gap-2 p-2.5 rounded-[10px]" style={{ background: "var(--sand)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round"><path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" /></svg>
            <span className="text-[12px] font-medium flex-1" style={{ color: "var(--text-secondary)" }}>Invite: <strong style={{ color: "var(--text)", letterSpacing: "0.04em" }}>{gang.inviteCode}</strong></span>
            <button type="button" onClick={() => { navigator.clipboard.writeText(gang.inviteCode); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
              className="text-[11px] font-bold press-feedback" style={{ color: "var(--coral)" }}>
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
        </div>

        {/* Leave group */}
        <button
          type="button"
          onClick={async () => {
            if (!confirm("Leave this group?")) return;
            try {
              const res = await fetch(`/api/gangs/${gangId}/leave`, { method: "POST" });
              const data = await res.json();
              if (data.success) { router.push("/group/create"); }
              else { alert(data.error || "Couldn\u2019t leave"); }
            } catch { alert("Something went wrong"); }
          }}
          className="text-[11px] font-medium press-feedback mb-6"
          style={{ color: "var(--text-muted)" }}
        >
          Leave group
        </button>

      </div>

      {/* ═══ Store Picker Sheet ═══ */}
      {storePickerOpen && (
        <div className="fixed inset-0 z-[60]" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div ref={storePickerRef} className="absolute bottom-0 left-0 right-0 max-w-[428px] mx-auto rounded-t-[20px] sheet-enter" style={{ background: "var(--bg)", maxHeight: "80vh", overflowY: "auto" }}>
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-[36px] h-[4px] rounded-full" style={{ background: "var(--border)" }} />
            </div>
            <div className="px-5 pb-8">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-[18px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>Pick a store</h2>
                  <p className="text-[12px]" style={{ color: "var(--text-secondary)" }}>Everyone in the group orders from this store</p>
                </div>
                <button type="button" onClick={() => setStorePickerOpen(false)} className="w-[32px] h-[32px] rounded-full flex items-center justify-center press-feedback" style={{ background: "var(--sand)" }} aria-label="Close">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </div>
              <div className="relative mb-4">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" className="absolute left-3.5 top-1/2 -translate-y-1/2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                <input type="text" value={storeSearch} onChange={(e) => setStoreSearch(e.target.value)} placeholder="Search stores..." autoComplete="off"
                  className="w-full h-[48px] rounded-[12px] pl-10 pr-4 text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                  style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }} />
              </div>
              {storesLoading ? (
                <div className="flex flex-col gap-2">{[0,1,2].map(i => <div key={i} className="h-[56px] rounded-[12px]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i*80}ms` }} />)}</div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[320px] overflow-y-auto">
                  {filteredStores.slice(0, 15).map((store) => (
                    <button key={store.id} type="button" onClick={() => handleStartGroupBuy(store.id)} disabled={committing}
                      className="w-full text-left flex items-center gap-3 p-3 rounded-[12px] press-feedback"
                      style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                      <div className="w-[42px] h-[42px] rounded-[10px] shrink-0 overflow-hidden" style={{ background: "var(--sand)" }}>
                        {(store.heroImage || store.imageUrl) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={store.heroImage || store.imageUrl || ""} alt={store.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[14px] font-bold" style={{ color: "var(--text-muted)", opacity: 0.3 }}>{store.name.charAt(0)}</div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold truncate" style={{ color: "var(--text)" }}>{store.name}</p>
                        {store.address && <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>{store.address}</p>}
                      </div>
                      <span className="text-[11px] font-bold shrink-0" style={{ color: "var(--coral)" }}>{"\u20A6"}1k</span>
                    </button>
                  ))}
                  {filteredStores.length === 0 && !storesLoading && (
                    <p className="text-center text-[13px] py-6" style={{ color: "var(--text-muted)" }}>No stores found</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </main>
  );
}

function FeaturedStores({ gangId }: { gangId: string }) {
  const [stores, setStores] = useState<{ id: string; name: string; imageUrl: string | null; bannerUrl: string | null; address: string | null; groupDiscount: number; groupTarget: number; groupWindowMins: number }[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    fetch("/api/stores?category=Food")
      .then(r => r.json())
      .then(d => { if (d.success) setStores(d.data || []); })
      .catch(() => {});
  }, []);

  if (stores.length === 0) return null;

  return (
    <div className="mb-5 card-enter card-enter-5">
      <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
        Pick a store
      </h3>
      <div className="flex flex-col gap-4">
        {stores.slice(0, 6).map((store) => {
          const isExpanded = expandedId === store.id;
          return (
          <div key={store.id} className="rounded-[16px] overflow-hidden" style={{ background: "var(--card)", border: isExpanded ? "1px solid var(--coral)" : "1px solid var(--border)", transition: "border-color 200ms ease-out" }}>
            {/* Banner */}
            <Link href={`/store/${store.id}`} className="block relative press-feedback" style={{ height: store.bannerUrl ? "130px" : "80px", background: "var(--sand)" }}>
              {store.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={store.bannerUrl} alt={store.name} className="w-full h-full object-cover" loading="lazy" />
              ) : store.imageUrl ? (
                <div className="w-full h-full flex items-center justify-center" style={{ background: "var(--emerald)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={store.imageUrl} alt="" className="w-[44px] h-[44px] rounded-full object-cover" style={{ border: "3px solid rgba(255,255,255,0.3)" }} />
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center" style={{ background: "var(--coral)" }}>
                  <span className="text-[24px] font-extrabold text-white" style={{ opacity: 0.4 }}>{store.name.charAt(0)}</span>
                </div>
              )}
              {store.bannerUrl && store.imageUrl && (
                <div className="absolute bottom-2.5 left-3 w-[36px] h-[36px] rounded-[10px] overflow-hidden" style={{ border: "2.5px solid white" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={store.imageUrl} alt="" className="w-full h-full object-cover" />
                </div>
              )}
            </Link>

            {/* Card body */}
            <div className="p-3.5">
              <Link href={`/store/${store.id}`} className="press-feedback">
                <h3 className="text-[15px] font-extrabold tracking-[-0.02em]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{store.name}</h3>
              </Link>

              {!isExpanded ? (
                /* Collapsed — tap to expand */
                <button
                  type="button"
                  onClick={() => setExpandedId(store.id)}
                  className="w-full h-[38px] rounded-[10px] flex items-center justify-between px-4 mt-2 text-[12px] font-bold text-white press-feedback"
                  style={{ background: "var(--coral)" }}
                >
                  <span>Start group buy</span>
                  <span className="text-[11px] font-medium opacity-80">{"\u20A6"}1,000</span>
                </button>
              ) : (
                /* Expanded — commitment details */
                <div className="mt-3">
                  {/* How it works */}
                  <div className="rounded-[10px] p-3 mb-3" style={{ background: "var(--sand)" }}>
                    <div className="flex flex-col gap-1.5">
                      <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                        <strong style={{ color: "var(--text)" }}>1.</strong> You pay {"\u20A6"}1,000 commitment now
                      </p>
                      <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                        <strong style={{ color: "var(--text)" }}>2.</strong> Timer starts ({store.groupWindowMins || 25} min)
                      </p>
                      <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                        <strong style={{ color: "var(--text)" }}>3.</strong> Group members commit to {store.name}
                      </p>
                      <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                        <strong style={{ color: "var(--text)" }}>4.</strong> 3+ people = everyone gets up to 50% off
                      </p>
                    </div>
                  </div>

                  {/* Commitment info */}
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-[13px] font-bold" style={{ color: "var(--text)" }}>{"\u20A6"}1,000 commitment</p>
                      <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>Credited to your order. Refunded if group doesn&apos;t fill.</p>
                    </div>
                  </div>

                  {/* Pay button */}
                  <button
                    type="button"
                    disabled={paying}
                    onClick={async () => {
                      setPaying(true);
                      try {
                        const res = await fetch("/api/group-orders/commit", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ gangId, restaurantId: store.id, returnTo: `/group/gang/${gangId}` }),
                        });
                        const data = await res.json();
                        if (data.success) window.location.href = data.data.authorizationUrl;
                        else { alert(data.error || "Something went wrong"); setPaying(false); }
                      } catch { alert("Couldn\u2019t connect"); setPaying(false); }
                    }}
                    className="w-full h-[44px] rounded-[10px] flex items-center justify-center gap-2 text-[14px] font-bold text-white press-feedback disabled:opacity-50"
                    style={{ background: "var(--coral)" }}
                  >
                    {paying ? "Connecting\u2026" : `Pay ${"\u20A6"}1,000 \u00B7 Start`}
                  </button>

                  {/* Cancel */}
                  <button
                    type="button"
                    onClick={() => setExpandedId(null)}
                    className="w-full text-center mt-2 text-[12px] font-medium press-feedback py-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
