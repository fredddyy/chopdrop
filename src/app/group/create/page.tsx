"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BottomNav } from "@/components/bottom-nav";
import { GROUP_TIERS } from "@/lib/group-tiers";

/* ═══════════════════════════════════════════
   Types
   ═══════════════════════════════════════════ */
interface GroupOrder {
  id: string;
  restaurantName: string;
  coordinatorName: string;
  memberCount: number;
  status: string;
  deadline: string;
  deliveryAddress: string;
  inviteCode: string;
  myPaymentStatus?: string;
  mySubtotal?: number;
}

interface Store {
  id: string;
  name: string;
  imageUrl: string | null;
  heroImage: string | null;
  address: string | null;
}

function formatNaira(kobo: number): string {
  return "₦" + (kobo / 100).toLocaleString();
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

/* ═══════════════════════════════════════════
   Skeleton loader
   ═══════════════════════════════════════════ */
function GroupPageSkeleton() {
  return (
    <main className="flex-1 max-w-[428px] mx-auto w-full min-h-screen" style={{ background: "var(--bg)" }}>
      <div className="px-5 pt-6">
        <div className="h-7 w-[45%] rounded-[8px] mb-2" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
        <div className="h-4 w-[70%] rounded-[6px] mb-6" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "80ms" }} />
        <div className="h-[140px] w-full rounded-[16px] mb-4" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "160ms" }} />
        <div className="h-[140px] w-full rounded-[16px] mb-4" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "240ms" }} />
      </div>
      <BottomNav />
    </main>
  );
}

/* ═══════════════════════════════════════════
   Main export
   ═══════════════════════════════════════════ */
export default function GroupPage() {
  return (
    <Suspense fallback={<GroupPageSkeleton />}>
      <GroupHubInner />
    </Suspense>
  );
}

/* ═══════════════════════════════════════════
   Group Hub — the actual page
   ═══════════════════════════════════════════ */
function GroupHubInner() {
  const router = useRouter();
  const [groups, setGroups] = useState<GroupOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<Store[]>([]);
  const [storesLoading, setStoresLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Bottom sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [storeSearch, setStoreSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const sheetRef = useRef<HTMLDivElement>(null);

  // Fetch user's groups
  useEffect(() => {
    async function loadGroups() {
      try {
        const res = await fetch("/api/group-orders?mine=true");
        const data = await res.json();
        if (data.success) {
          setGroups(data.data || []);
          setIsAuthenticated(true);
        }
      } catch {
        // Not authenticated or error — show empty state
      }
      setLoading(false);
    }
    loadGroups();
  }, []);

  // Fetch stores for creation sheet
  const loadStores = useCallback(() => {
    setStoresLoading(true);
    fetch("/api/stores?category=Food")
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setStores(d.data || []);
        setStoresLoading(false);
      })
      .catch(() => setStoresLoading(false));
  }, []);

  useEffect(() => { loadStores(); }, [loadStores]);

  // Close sheet on backdrop click
  useEffect(() => {
    if (!sheetOpen) return;
    function handleClick(e: MouseEvent) {
      if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
        setSheetOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [sheetOpen]);

  // Create group order
  async function handleCreateGroup() {
    if (!selectedStoreId) { setCreateError("Pick a store first"); return; }
    setCreating(true);
    setCreateError("");
    try {
      const res = await fetch("/api/group-orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId: selectedStoreId }),
      });
      const data = await res.json();
      if (data.success) {
        router.push(`/group/${data.data.inviteCode}`);
      } else {
        setCreateError(data.error || "Something went wrong");
      }
    } catch {
      setCreateError("Couldn\u2019t reach ChopDrop. Check your connection.");
    }
    setCreating(false);
  }

  // Separate active vs past groups
  const activeGroups = groups.filter((g) => g.status === "OPEN" && new Date(g.deadline) > new Date());
  const pastGroups = groups.filter((g) => g.status !== "OPEN" || new Date(g.deadline) <= new Date());

  const filteredStores = stores.filter((s) =>
    !storeSearch || s.name.toLowerCase().includes(storeSearch.toLowerCase())
  );

  if (loading) return <GroupPageSkeleton />;

  /* ═══════════════════════════════════════════
     RENDER
     ═══════════════════════════════════════════ */
  return (
    <main className="flex-1 max-w-[428px] mx-auto w-full min-h-screen pb-28" style={{ background: "var(--bg)" }}>
      <div className="px-5 pt-6">

        {/* ── Page Header ── */}
        <div className="mb-6 card-enter card-enter-1">
          <h1 className="text-[24px] font-extrabold leading-tight" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
            Group Orders
          </h1>
          <p className="text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>
            Order together, save together. Up to 50% off.
          </p>
        </div>

        {/* ═══════════════════════════════════
           STATE 1: No active groups — CTA + How it works
           ═══════════════════════════════════ */}
        {activeGroups.length === 0 && (
          <>
            {/* Hero CTA card */}
            <div className="rounded-[16px] p-5 mb-5 card-enter card-enter-2" style={{ background: "var(--coral)", position: "relative", overflow: "hidden" }}>
              <div style={{ position: "relative", zIndex: 1 }}>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] mb-1" style={{ color: "rgba(255,255,255,0.7)" }}>
                  Start saving
                </p>
                <h2 className="text-[20px] font-extrabold text-white leading-tight" style={{ fontFamily: "'Bricolage Grotesque', sans-serif" }}>
                  Create a group order
                </h2>
                <p className="text-[13px] mt-1.5 mb-4" style={{ color: "rgba(255,255,255,0.85)" }}>
                  Pick a store, invite friends or colleagues, and everyone gets a discount the more people that join.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) { router.push("/login"); return; }
                    setSheetOpen(true);
                  }}
                  className="h-[44px] px-6 rounded-[12px] text-[14px] font-bold press-feedback"
                  style={{ background: "white", color: "var(--coral)" }}
                >
                  Start a group
                </button>
              </div>
              {/* Decorative circles */}
              <div style={{ position: "absolute", top: -20, right: -20, width: 100, height: 100, borderRadius: "50%", background: "rgba(255,255,255,0.08)" }} />
              <div style={{ position: "absolute", bottom: -30, right: 40, width: 80, height: 80, borderRadius: "50%", background: "rgba(255,255,255,0.05)" }} />
            </div>

            {/* How it works — tier ladder */}
            <div className="mb-6 card-enter card-enter-3">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
                How it works
              </h3>
              <div className="flex flex-col gap-3">
                {GROUP_TIERS.map((tier, i) => (
                  <div
                    key={tier.min}
                    className="flex items-center gap-3 rounded-[14px] p-3.5"
                    style={{ background: "var(--card)", border: "1px solid var(--border)" }}
                  >
                    {/* Step number */}
                    <div
                      className="w-[36px] h-[36px] rounded-full flex items-center justify-center shrink-0 text-[14px] font-extrabold"
                      style={{
                        background: i === 0 ? "var(--coral-soft)" : i === 1 ? "#FEF9EF" : "var(--emerald-soft)",
                        color: i === 0 ? "var(--coral)" : i === 1 ? "#B8860B" : "var(--emerald)",
                      }}
                    >
                      {tier.min}+
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-bold" style={{ color: "var(--text)" }}>
                        {tier.discount}% off everything
                      </p>
                      <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {tier.min}+ people &middot; Creator earns {formatNaira(tier.cashback)}
                      </p>
                    </div>
                    {/* Discount badge */}
                    <span
                      className="text-[13px] font-extrabold tabular-nums shrink-0"
                      style={{ color: "var(--emerald)" }}
                    >
                      -{tier.discount}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Steps */}
            <div className="mb-6 card-enter card-enter-4">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
                3 simple steps
              </h3>
              <div className="flex flex-col gap-2.5">
                {[
                  { step: "1", title: "Pick a store", desc: "Choose any restaurant or vendor" },
                  { step: "2", title: "Share the link", desc: "Send to colleagues via WhatsApp" },
                  { step: "3", title: "Everyone orders & saves", desc: "More people = bigger discount" },
                ].map((s) => (
                  <div key={s.step} className="flex items-start gap-3">
                    <div
                      className="w-[28px] h-[28px] rounded-full flex items-center justify-center shrink-0 text-[12px] font-extrabold mt-0.5"
                      style={{ background: "var(--sand)", color: "var(--text-secondary)" }}
                    >
                      {s.step}
                    </div>
                    <div>
                      <p className="text-[14px] font-bold" style={{ color: "var(--text)" }}>{s.title}</p>
                      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ═══════════════════════════════════
           STATE 2: Active groups
           ═══════════════════════════════════ */}
        {activeGroups.length > 0 && (
          <>
            {/* Quick create button */}
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="w-full h-[50px] rounded-[12px] flex items-center justify-center gap-2 text-[15px] font-bold press-feedback mb-5 card-enter card-enter-2"
              style={{ background: "var(--coral)", color: "white" }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
              New group order
            </button>

            {/* Active groups list */}
            <div className="mb-6">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3 head-enter" style={{ color: "var(--text-muted)" }}>
                Your active groups
              </h3>
              <div className="flex flex-col gap-3">
                {activeGroups.map((group, i) => (
                  <Link
                    key={group.id}
                    href={`/group/${group.inviteCode}`}
                    className={`rounded-[16px] p-4 press-feedback block card-enter card-enter-${Math.min(i + 3, 8)}`}
                    style={{ background: "var(--card)", border: "1px solid var(--border)" }}
                  >
                    <div className="flex items-start justify-between mb-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-[16px] font-extrabold truncate" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                          {group.restaurantName}
                        </p>
                        <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                          by {group.coordinatorName}
                        </p>
                      </div>
                      {/* Timer */}
                      <span
                        className="text-[11px] font-bold shrink-0 px-2 py-1 rounded-full"
                        style={{ background: "var(--coral-soft)", color: "var(--coral)" }}
                      >
                        {timeLeft(group.deadline)}
                      </span>
                    </div>

                    {/* Members & tier info */}
                    <div className="flex items-center gap-3">
                      {/* Member avatars placeholder */}
                      <div className="flex -space-x-2">
                        {Array.from({ length: Math.min(group.memberCount, 5) }).map((_, j) => (
                          <div
                            key={j}
                            className="w-[26px] h-[26px] rounded-full flex items-center justify-center text-[10px] font-bold"
                            style={{
                              background: ["var(--coral-soft)", "var(--emerald-soft)", "#FEF9EF", "var(--sand)", "#F0EFFF"][j % 5],
                              color: ["var(--coral)", "var(--emerald)", "#B8860B", "var(--text-secondary)", "#6366F1"][j % 5],
                              border: "2px solid var(--card)",
                            }}
                          >
                            {j + 1}
                          </div>
                        ))}
                        {group.memberCount > 5 && (
                          <div
                            className="w-[26px] h-[26px] rounded-full flex items-center justify-center text-[9px] font-bold"
                            style={{ background: "var(--sand)", color: "var(--text-muted)", border: "2px solid var(--card)" }}
                          >
                            +{group.memberCount - 5}
                          </div>
                        )}
                      </div>
                      <span className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                        {group.memberCount} {group.memberCount === 1 ? "person" : "people"}
                      </span>
                    </div>

                    {/* Tier progress bar */}
                    <div className="mt-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold" style={{ color: "var(--text-muted)" }}>
                          Group progress
                        </span>
                        <span className="text-[11px] font-extrabold tabular-nums" style={{ color: "var(--emerald)" }}>
                          {group.memberCount >= 10 ? "50%" : group.memberCount >= 5 ? "40%" : group.memberCount >= 3 ? "30%" : "0%"} off
                        </span>
                      </div>
                      <div className="h-[6px] rounded-full overflow-hidden" style={{ background: "var(--sand)" }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, (group.memberCount / 10) * 100)}%`,
                            background: group.memberCount >= 10 ? "var(--emerald)" : group.memberCount >= 5 ? "var(--coral)" : group.memberCount >= 3 ? "#D4A24E" : "var(--text-muted)",
                            transition: "width 500ms cubic-bezier(0.16, 1, 0.3, 1)",
                          }}
                        />
                      </div>
                      {/* Tier markers */}
                      <div className="flex justify-between mt-1">
                        {GROUP_TIERS.map((tier) => (
                          <span
                            key={tier.min}
                            className="text-[9px] font-bold"
                            style={{ color: group.memberCount >= tier.min ? "var(--emerald)" : "var(--text-muted)" }}
                          >
                            {tier.min}+ = {tier.discount}%
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ═══════════════════════════════════
           Past groups (collapsed section)
           ═══════════════════════════════════ */}
        {pastGroups.length > 0 && (
          <PastGroupsSection groups={pastGroups} />
        )}

        {/* ═══════════════════════════════════
           Nearby stores — always visible
           ═══════════════════════════════════ */}
        <div className={`mb-6 card-enter card-enter-${activeGroups.length > 0 ? "5" : "5"}`}>
          <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
            Popular stores
          </h3>
          {storesLoading ? (
            <div className="flex gap-2.5 overflow-hidden">
              {[0, 1, 2].map((i) => (
                <div key={i} className="shrink-0 w-[130px] h-[130px] rounded-[16px]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i * 80}ms` }} />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto hide-scrollbar">
              <div className="flex gap-2.5 w-max pb-1">
                {stores.slice(0, 10).map((store) => (
                  <button
                    key={store.id}
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) { router.push("/login"); return; }
                      setSelectedStoreId(store.id);
                      setStoreSearch(store.name);
                      setSheetOpen(true);
                    }}
                    className="shrink-0 w-[130px] rounded-[16px] overflow-hidden press-feedback text-left"
                    style={{ background: "var(--card)", border: "1px solid var(--border)" }}
                  >
                    <div className="h-[80px]" style={{ background: "var(--sand)" }}>
                      {(store.heroImage || store.imageUrl) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={store.heroImage || store.imageUrl || ""} alt={store.name} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[20px] font-extrabold" style={{ color: "var(--text-muted)", opacity: 0.15 }}>
                          {store.name.charAt(0)}
                        </div>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-[12px] font-bold truncate" style={{ color: "var(--text)" }}>{store.name}</p>
                      <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>Tap to start group</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>

      {/* ═══════════════════════════════════
         Bottom sheet — Create group order
         ═══════════════════════════════════ */}
      {sheetOpen && (
        <div className="fixed inset-0 z-[60]" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div
            ref={sheetRef}
            className="absolute bottom-0 left-0 right-0 max-w-[428px] mx-auto rounded-t-[20px] sheet-enter"
            style={{ background: "var(--bg)", maxHeight: "85vh", overflowY: "auto" }}
          >
            {/* Sheet handle */}
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-[36px] h-[4px] rounded-full" style={{ background: "var(--border)" }} />
            </div>

            <div className="px-5 pb-8">
              {/* Sheet header */}
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-[20px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                    New group order
                  </h2>
                  <p className="text-[12px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                    Pick a store to order from
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setSheetOpen(false); setCreateError(""); }}
                  className="w-[32px] h-[32px] rounded-full flex items-center justify-center press-feedback"
                  style={{ background: "var(--sand)" }}
                  aria-label="Close"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </div>

              {/* Store search */}
              <div className="relative mb-4">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" className="absolute left-3.5 top-1/2 -translate-y-1/2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                <input
                  type="text"
                  value={storeSearch}
                  onChange={(e) => { setStoreSearch(e.target.value); setSelectedStoreId(""); }}
                  placeholder="Search stores..."
                  autoComplete="off"
                  className="w-full h-[48px] rounded-[12px] pl-10 pr-4 text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                  style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }}
                />
              </div>

              {/* Store list */}
              <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto mb-4">
                {filteredStores.slice(0, 12).map((store) => {
                  const isSelected = selectedStoreId === store.id;
                  return (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => { setSelectedStoreId(store.id); setStoreSearch(store.name); }}
                      className="w-full text-left flex items-center gap-3 p-3 rounded-[12px] press-feedback"
                      style={{
                        background: isSelected ? "var(--coral-soft)" : "var(--card)",
                        border: isSelected ? "1.5px solid var(--coral)" : "1px solid var(--border)",
                        transition: "border-color 150ms ease-out, background 150ms ease-out",
                      }}
                    >
                      <div className="w-[44px] h-[44px] rounded-[10px] shrink-0 overflow-hidden" style={{ background: "var(--sand)" }}>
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
                      {isSelected && (
                        <div className="w-[22px] h-[22px] rounded-full flex items-center justify-center shrink-0" style={{ background: "var(--coral)" }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round"><path d="m5 12 4 4L19 6" /></svg>
                        </div>
                      )}
                    </button>
                  );
                })}
                {filteredStores.length === 0 && !storesLoading && (
                  <p className="text-center text-[13px] py-6" style={{ color: "var(--text-muted)" }}>
                    No stores found
                  </p>
                )}
              </div>

              {/* Tier reminder */}
              <div className="flex items-center gap-2.5 p-3 rounded-[12px] mb-4" style={{ background: "var(--emerald-soft)" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" strokeWidth="2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
                <p className="text-[12px] font-medium" style={{ color: "var(--emerald)" }}>
                  3+ people = 30% off &middot; 5+ = 40% &middot; 10+ = 50% off
                </p>
              </div>

              {/* Error */}
              {createError && (
                <div className="mb-4 p-3 rounded-[12px] flex items-center gap-2" style={{ background: "var(--coral-soft)", border: "1px solid var(--coral)" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
                  <p className="text-[12px] font-bold" style={{ color: "var(--coral)" }}>{createError}</p>
                </div>
              )}

              {/* CTA */}
              <button
                type="button"
                onClick={handleCreateGroup}
                disabled={creating || !selectedStoreId}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-between px-5 text-[15px] font-bold text-white press-feedback disabled:opacity-50"
                style={{ background: "var(--coral)", transition: "opacity 150ms ease-out" }}
              >
                <span>{creating ? "Creating\u2026" : "Create & share link"}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </main>
  );
}

/* ═══════════════════════════════════════════
   Past groups — collapsible section
   ═══════════════════════════════════════════ */
function PastGroupsSection({ groups }: { groups: GroupOrder[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? groups : groups.slice(0, 2);

  return (
    <div className="mb-6">
      <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
        Past orders
      </h3>
      <div className="flex flex-col gap-2">
        {shown.map((group) => (
          <Link
            key={group.id}
            href={`/group/${group.inviteCode}`}
            className="flex items-center gap-3 p-3 rounded-[14px] press-feedback"
            style={{ background: "var(--card)", border: "1px solid var(--border)" }}
          >
            <div
              className="w-[36px] h-[36px] rounded-full flex items-center justify-center shrink-0"
              style={{
                background: group.status === "COMPLETED" ? "var(--emerald-soft)" : "var(--sand)",
                color: group.status === "COMPLETED" ? "var(--emerald)" : "var(--text-muted)",
              }}
            >
              {group.status === "COMPLETED" ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="m5 12 4 4L19 6" /></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold truncate" style={{ color: "var(--text)" }}>
                {group.restaurantName}
              </p>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {group.memberCount} {group.memberCount === 1 ? "person" : "people"} &middot; {group.status === "COMPLETED" ? "Completed" : group.status === "EXPIRED" ? "Expired" : "Closed"}
              </p>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" className="shrink-0"><path d="m9 18 6-6-6-6" /></svg>
          </Link>
        ))}
      </div>
      {groups.length > 2 && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="text-[12px] font-bold mt-2 press-feedback"
          style={{ color: "var(--coral)" }}
        >
          {expanded ? "Show less" : `See all ${groups.length} past orders`}
        </button>
      )}
    </div>
  );
}
