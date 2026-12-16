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

  // Handle Paystack return — verify commitment
  useEffect(() => {
    const commitRef = searchParams.get("commitment_ref");
    if (!commitRef || !groupBuys.length) return;
    const activeBuy = groupBuys.find(b => b.status === "OPEN" && new Date(b.deadline) > new Date());
    if (!activeBuy) return;

    async function verify() {
      try {
        await fetch(`/api/group-orders/${activeBuy!.id}/verify-commitment?reference=${commitRef}`);
        // Refresh data to show updated commitment count
        loadData();
        // Clean URL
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

        {/* ── Invite code — compact inline ── */}
        <div className="flex items-center gap-3 mb-5 card-enter card-enter-2 p-3 rounded-[12px]" style={{ background: "var(--sand)" }}>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.1em]" style={{ color: "var(--text-muted)" }}>Invite code</p>
            <p className="text-[15px] font-extrabold tracking-[0.06em]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{gang.inviteCode}</p>
          </div>
          <button
            type="button"
            onClick={() => { navigator.clipboard.writeText(gang.inviteCode); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
            className="h-[32px] px-3.5 rounded-[8px] text-[11px] font-bold press-feedback shrink-0"
            style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }}
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>

        {/* ── Discount Unlock Tracker (single card — shows live status when active) ── */}
        {(() => {
          const activeBuy = activeBuys.length > 0 ? activeBuys[0] : null;
          const commitments = activeBuy ? activeBuy.paidMemberCount : 0;
          const currentTierDiscount = activeBuy ? activeBuy.currentDiscount : 0;
          const nextTier = commitments < 3 ? { min: 3, discount: 30 } : commitments < 5 ? { min: 5, discount: 40 } : commitments < 10 ? { min: 10, discount: 50 } : null;
          const needed = nextTier ? nextTier.min - commitments : 0;
          const progress = Math.min(100, (commitments / 10) * 100);
          const barColor = commitments >= 10 ? "var(--emerald)" : commitments >= 5 ? "var(--coral)" : commitments >= 3 ? "#D4A24E" : "var(--coral)";
          const milestones = [
            { pos: 30, min: 3, discount: 30, color: "#D4A24E" },
            { pos: 50, min: 5, discount: 40, color: "var(--coral)" },
            { pos: 100, min: 10, discount: 50, color: "var(--emerald)" },
          ];

          return (
            <div className="mb-5 card-enter card-enter-3">
              {/* Restaurant card — only when group buy is active */}
              {activeBuy && (
                <Link href={`/store/${activeBuy.id}`} className="block rounded-[16px] overflow-hidden mb-3 press-feedback" style={{ background: "var(--card)", border: "1px solid var(--emerald)" }}>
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
                      <span className="text-[9px] font-bold text-white tabular-nums">{commitments}/{activeBuy.restaurantTarget || 10}</span>
                      <span className="text-[9px] font-bold tabular-nums" style={{ color: "var(--emerald)" }}>{timeLeft(activeBuy.deadline)}</span>
                    </div>
                  </div>
                  <div className="p-3">
                    <p className="text-[15px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{activeBuy.restaurantName}</p>
                    <p className="text-[11px] mt-0.5" style={{ color: "var(--emerald)" }}>
                      {commitments > 0 && currentTierDiscount > 0 ? `${currentTierDiscount}% off unlocked` : "Filling up"} &middot; {commitments} {commitments === 1 ? "commitment" : "commitments"}
                    </p>
                  </div>
                </Link>
              )}

              {/* Tracker card */}
              <div className="rounded-[16px] overflow-hidden" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
              <div className="px-4 py-2.5" style={{ background: activeBuy ? (activeBuy.status === "CLOSED" ? "var(--emerald)" : "var(--coral)") : "var(--coral)" }}>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: "white" }}>
                  {!activeBuy ? "Discount Unlock Tracker" : activeBuy.status === "CLOSED" ? `${commitments} joined \u2014 ${currentTierDiscount}% off locked` : "Commitments open"}
                </p>
              </div>

              <div className="px-4 pt-4 pb-5">
                {/* Unified 10-column grid: track + avatars + labels all aligned */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: "0", alignItems: "center" }}>
                  {/* Row 1: Progress track segments with dots */}
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const slot = idx + 1;
                    const isFilled = slot <= commitments;
                    const isMilestone = slot === 3 || slot === 5 || slot === 10;
                    const dotColor = isFilled
                      ? (slot <= 3 ? "#D4A24E" : slot <= 5 ? "var(--coral)" : "var(--emerald)")
                      : "var(--border)";
                    return (
                      <div key={`track-${idx}`} className="flex items-center justify-center" style={{ height: "12px", position: "relative" }}>
                        {/* Track line segment */}
                        {idx > 0 && (
                          <div className="absolute left-0 right-1/2 top-[4px] h-[3px]" style={{ background: slot <= commitments ? barColor : "var(--border)" }} />
                        )}
                        {idx < 9 && (
                          <div className="absolute left-1/2 right-0 top-[4px] h-[3px]" style={{ background: slot < commitments ? barColor : "var(--border)" }} />
                        )}
                        {/* Dot */}
                        <div
                          className="rounded-full"
                          style={{
                            width: isMilestone ? "10px" : "6px",
                            height: isMilestone ? "10px" : "6px",
                            background: dotColor,
                            position: "relative",
                            zIndex: 1,
                            transition: "background 300ms ease-out",
                          }}
                        />
                      </div>
                    );
                  })}

                  {/* Row 2: Avatar circles */}
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const slot = idx + 1;
                    const isFilled = slot <= commitments;
                    const isMilestone = slot === 3 || slot === 5 || slot === 10;
                    const milestoneColor = slot === 3 ? "#D4A24E" : slot === 5 ? "var(--coral)" : slot === 10 ? "var(--emerald)" : "";
                    return (
                      <div key={`avatar-${idx}`} className="flex justify-center" style={{ paddingTop: "6px" }}>
                        <div
                          className="w-[28px] h-[28px] rounded-full flex items-center justify-center"
                          style={{
                            background: isFilled ? (slot <= 3 ? "rgba(212,162,78,0.15)" : slot <= 5 ? "var(--coral-soft)" : "var(--emerald-soft)") : "var(--sand)",
                            border: isMilestone && !isFilled ? `1.5px dashed ${milestoneColor}` : isFilled ? "none" : "1px solid var(--border)",
                            transition: "background 300ms ease-out",
                          }}
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={isFilled ? (slot <= 3 ? "#D4A24E" : slot <= 5 ? "var(--coral)" : "var(--emerald)") : "var(--text-muted)"} strokeWidth="1.5" strokeLinecap="round" style={{ opacity: isFilled ? 1 : 0.4 }}>
                            <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" />
                          </svg>
                        </div>
                      </div>
                    );
                  })}

                  {/* Row 3: Labels — discount % under milestones, position numbers */}
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const slot = idx + 1;
                    const isMilestone = slot === 3 || slot === 5 || slot === 10;
                    const milestoneColor = slot === 3 ? "#D4A24E" : slot === 5 ? "var(--coral)" : slot === 10 ? "var(--emerald)" : "";
                    const discount = slot === 3 ? "30%" : slot === 5 ? "40%" : slot === 10 ? "50%" : "";
                    return (
                      <div key={`label-${idx}`} className="flex flex-col items-center" style={{ paddingTop: "2px" }}>
                        {isMilestone ? (
                          <span className="text-[9px] font-extrabold tabular-nums" style={{ color: commitments >= slot ? milestoneColor : "var(--text-muted)" }}>
                            {discount}
                          </span>
                        ) : slot === 1 ? (
                          <span className="text-[9px] font-bold tabular-nums" style={{ color: "var(--text-secondary)" }}>
                            {commitments}/10
                          </span>
                        ) : (
                          <span className="text-[9px]" style={{ color: "transparent" }}>&nbsp;</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* CTA */}
                <div className="mt-5 text-center">
                  <p className="text-[14px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                    {activeBuy
                      ? (commitments >= 10 ? "Maximum discount unlocked!" : `${needed} more to unlock ${nextTier?.discount}% off`)
                      : "Start a group buy to unlock discounts"
                    }
                  </p>
                  {nextTier && (
                    <p className="text-[12px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      Invite {needed} more {needed === 1 ? "friend" : "friends"} to unlock <strong>{nextTier.discount}% off</strong>!
                    </p>
                  )}
                </div>
              </div>
            </div>
            </div>
          );
        })()}

        {/* ── Action button — 5 states ── */}
        {(() => {
          const activeBuy = activeBuys.length > 0 ? activeBuys[0] : null;
          const isTimerDone = activeBuy ? new Date(activeBuy.deadline) <= new Date() : false;
          const isClosed = activeBuy?.status === "CLOSED";
          const discount = activeBuy?.currentDiscount || 0;

          // State 1: No active buy → Start one
          if (!activeBuy) {
            return (
              <button
                type="button"
                onClick={openStorePicker}
                disabled={committing}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-between px-5 text-[15px] font-bold text-white press-feedback disabled:opacity-50 mb-5 card-enter card-enter-4"
                style={{ background: "var(--coral)" }}
              >
                <span>{committing ? "Starting\u2026" : "Start a group buy"}</span>
                <span className="text-[12px] font-medium opacity-80">{"\u20A6"}1,000 commitment</span>
              </button>
            );
          }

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
                <span>{committing ? "Joining\u2026" : "Commit to this order"}</span>
                <span className="text-[12px] font-medium opacity-80">{"\u20A6"}1,000</span>
              </button>
            );
          }

          // State 3: Timer running, user committed → Waiting
          if (!isTimerDone && activeBuy.myCommitment) {
            return (
              <div className="rounded-[12px] p-4 mb-5 text-center card-enter card-enter-4" style={{ background: "var(--emerald-soft)", border: "1px solid var(--emerald)" }}>
                <p className="text-[14px] font-bold" style={{ color: "var(--emerald)" }}>
                  You&apos;re in! Waiting for timer to end...
                </p>
                <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>
                  {activeBuy.paidMemberCount} {activeBuy.paidMemberCount === 1 ? "person" : "people"} committed so far &middot; {discount > 0 ? `${discount}% off` : "need more people"}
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
                  router.push(`/store/${activeBuy.id}`);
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
                {discount === 0 ? "Not enough people joined" : "Timer ended"}
              </p>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>
                {discount === 0
                  ? `Only ${activeBuy.paidMemberCount} committed. Commitment fees will be refunded.`
                  : "You didn\u2019t commit to this group buy"}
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

        {/* ── Members ── */}
        <div className="mb-5 card-enter card-enter-4">
          <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
            Members ({gang.members.length})
          </h3>
          <div className="flex flex-col gap-1.5">
            {gang.members.map((m) => (
              <div key={m.id} className="flex items-center gap-3 p-3 rounded-[12px]" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                <div
                  className="w-[34px] h-[34px] rounded-full flex items-center justify-center text-[13px] font-bold shrink-0"
                  style={{ background: "var(--coral-soft)", color: "var(--coral)" }}
                >
                  {m.firstName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold truncate" style={{ color: "var(--text)" }}>{m.firstName}</p>
                </div>
                {m.role === "ADMIN" && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0" style={{ background: "var(--sand)", color: "var(--text-muted)" }}>
                    Admin
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* ── Leave group ── */}
        <button
          type="button"
          onClick={async () => {
            if (!confirm("Leave this group?")) return;
            try {
              const res = await fetch(`/api/gangs/${gangId}/leave`, { method: "POST" });
              const data = await res.json();
              if (data.success) {
                router.push("/group/create");
              } else {
                alert(data.error || "Couldn\u2019t leave");
              }
            } catch {
              alert("Something went wrong");
            }
          }}
          className="text-[12px] font-bold press-feedback mb-6"
          style={{ color: "var(--text-muted)" }}
        >
          Leave group
        </button>

        {/* ── Featured stores — horizontal scroll ── */}
        <FeaturedStores />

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

function FeaturedStores() {
  const [stores, setStores] = useState<{ id: string; name: string; imageUrl: string | null; bannerUrl: string | null; address: string | null; groupDiscount: number; groupTarget: number; groupWindowMins: number }[]>([]);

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
        Featured stores
      </h3>
      <div className="flex flex-col gap-4">
        {stores.slice(0, 6).map((store) => (
          <Link key={store.id} href={`/store/${store.id}`} className="press-feedback block">
            <div className="relative rounded-[16px] overflow-hidden" style={{ height: store.bannerUrl ? "140px" : "90px", background: "var(--sand)" }}>
              {store.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={store.bannerUrl} alt={store.name} className="w-full h-full object-cover" loading="lazy" />
              ) : store.imageUrl ? (
                <div className="w-full h-full flex items-center justify-center" style={{ background: "var(--emerald)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={store.imageUrl} alt="" className="w-[48px] h-[48px] rounded-full object-cover" style={{ border: "3px solid rgba(255,255,255,0.3)" }} />
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center" style={{ background: "var(--coral)" }}>
                  <span className="text-[28px] font-extrabold text-white" style={{ opacity: 0.4 }}>{store.name.charAt(0)}</span>
                </div>
              )}
              {store.bannerUrl && store.imageUrl && (
                <div className="absolute bottom-3 left-3 w-[40px] h-[40px] rounded-[12px] overflow-hidden" style={{ border: "3px solid white" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={store.imageUrl} alt="" className="w-full h-full object-cover" />
                </div>
              )}
              {store.groupDiscount > 0 && (
                <div className="absolute bottom-2 right-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full" style={{ background: "rgba(0,0,0,0.7)" }}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></svg>
                  <span className="text-[9px] font-bold text-white tabular-nums">{store.groupTarget}+ people</span>
                  <span className="text-[9px] font-bold tabular-nums" style={{ color: "var(--emerald)" }}>{store.groupWindowMins}m</span>
                </div>
              )}
            </div>
            <div className="pt-2.5 pb-1">
              <h3 className="text-[16px] font-extrabold tracking-[-0.02em]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{store.name}</h3>
              {store.groupDiscount > 0 && (
                <p className="text-[11px] mt-0.5 mb-2.5" style={{ color: "var(--text-muted)" }}>{store.groupDiscount}% off with {store.groupTarget}+ people</p>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  fetch("/api/group-orders/commit", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ restaurantId: store.id }),
                  })
                    .then(r => r.json())
                    .then(d => {
                      if (d.success) window.location.href = d.data.authorizationUrl;
                      else alert(d.error || "Something went wrong");
                    })
                    .catch(() => alert("Couldn\u2019t connect"));
                }}
                className="w-full h-[40px] rounded-[10px] flex items-center justify-between px-4 text-[13px] font-bold text-white press-feedback"
                style={{ background: "var(--coral)" }}
              >
                <span>Start group buy</span>
                <span className="text-[11px] font-medium opacity-80">{"\u20A6"}1,000</span>
              </button>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
