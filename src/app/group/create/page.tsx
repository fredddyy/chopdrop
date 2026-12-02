"use client";

import { Suspense, useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BottomNav } from "@/components/bottom-nav";
import { GROUP_TIERS } from "@/lib/group-tiers";

/* ═══════════════════════════════════════════
   Types
   ═══════════════════════════════════════════ */
interface Gang {
  id: string;
  name: string;
  emoji: string;
  motto: string | null;
  campus: string | null;
  inviteCode: string;
  creatorName: string;
  memberCount: number;
  myRole: string;
}

interface ActiveGroupBuy {
  id: string;
  restaurantName: string;
  restaurantImage: string | null;
  coordinatorName: string;
  memberCount: number;
  paidMemberCount: number;
  currentDiscount: number;
  status: string;
  deadline: string;
  inviteCode: string;
}

interface GroupStats {
  totalSaved: number;
  totalSpent: number;
  ordersCount: number;
  groupsCreated: number;
  totalCommitments: number;
}

function formatNaira(kobo: number): string {
  return "\u20A6" + (kobo / 100).toLocaleString();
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
   Skeleton
   ═══════════════════════════════════════════ */
function GroupPageSkeleton() {
  return (
    <main className="flex-1 max-w-[428px] mx-auto w-full min-h-screen" style={{ background: "var(--bg)" }}>
      <div className="px-5 pt-6">
        <div className="h-7 w-[40%] rounded-[8px] mb-2" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
        <div className="h-4 w-[65%] rounded-[6px] mb-6" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "80ms" }} />
        <div className="h-[100px] w-full rounded-[16px] mb-3" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "160ms" }} />
        <div className="h-[100px] w-full rounded-[16px] mb-3" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "240ms" }} />
        <div className="h-[100px] w-full rounded-[16px]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: "320ms" }} />
      </div>
      <BottomNav />
    </main>
  );
}

export default function GroupPage() {
  return (
    <Suspense fallback={<GroupPageSkeleton />}>
      <GroupHubInner />
    </Suspense>
  );
}

/* ═══════════════════════════════════════════
   Group Hub
   ═══════════════════════════════════════════ */
function GroupHubInner() {
  const router = useRouter();
  const [gangs, setGangs] = useState<Gang[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [stats, setStats] = useState<GroupStats | null>(null);

  // Active group buys per gang: gangId -> ActiveGroupBuy[]
  const [gangBuys, setGangBuys] = useState<Record<string, ActiveGroupBuy[]>>({});

  // Create group sheet
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupEmoji, setGroupEmoji] = useState("");
  const [groupCampus, setGroupCampus] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const createSheetRef = useRef<HTMLDivElement>(null);

  // Join group sheet
  const [joinSheetOpen, setJoinSheetOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [joinPreview, setJoinPreview] = useState<{ id: string; name: string; emoji: string; memberCount: number } | null>(null);
  const joinSheetRef = useRef<HTMLDivElement>(null);

  // Celebration after creating
  const [celebration, setCelebration] = useState<{ name: string; inviteCode: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Load user's gangs + stats
  useEffect(() => {
    async function load() {
      try {
        const [gangsRes, statsRes] = await Promise.all([
          fetch("/api/gangs?mine=true"),
          fetch("/api/group-orders/stats"),
        ]);
        const gangsData = await gangsRes.json();
        const statsData = await statsRes.json();
        if (gangsData.success) {
          setGangs(gangsData.data || []);
          setIsAuthenticated(true);
        }
        if (statsData.success) setStats(statsData.data);
      } catch {
        // not authenticated
      }
      setLoading(false);
    }
    load();
  }, []);

  // Load active group buys for each gang
  useEffect(() => {
    if (gangs.length === 0) return;
    async function loadBuys() {
      const results: Record<string, ActiveGroupBuy[]> = {};
      await Promise.all(
        gangs.map(async (gang) => {
          try {
            const res = await fetch(`/api/group-orders?gangId=${gang.id}`);
            const data = await res.json();
            if (data.success) {
              const active = (data.data || []).filter(
                (o: ActiveGroupBuy) => o.status === "OPEN" && new Date(o.deadline) > new Date()
              );
              if (active.length > 0) results[gang.id] = active;
            }
          } catch { /* skip */ }
        })
      );
      setGangBuys(results);
    }
    loadBuys();
  }, [gangs]);

  // Close sheets on backdrop click
  useEffect(() => {
    if (!createSheetOpen && !joinSheetOpen) return;
    function handleClick(e: MouseEvent) {
      if (createSheetOpen && createSheetRef.current && !createSheetRef.current.contains(e.target as Node)) {
        setCreateSheetOpen(false);
      }
      if (joinSheetOpen && joinSheetRef.current && !joinSheetRef.current.contains(e.target as Node)) {
        setJoinSheetOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [createSheetOpen, joinSheetOpen]);

  // Create a new group
  async function handleCreateGroup() {
    if (!groupName.trim()) { setCreateError("Give your group a name"); return; }
    if (creating) return;
    setCreating(true);
    setCreateError("");
    try {
      const res = await fetch("/api/gangs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: groupName.trim(),
          emoji: groupEmoji || undefined,
          campus: groupCampus.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCreateSheetOpen(false);
        setCelebration({ name: data.data.name, inviteCode: data.data.inviteCode });
        // Refresh gangs list
        setGangs(prev => [{
          id: data.data.id, name: data.data.name, emoji: data.data.emoji,
          motto: data.data.motto, campus: data.data.campus,
          inviteCode: data.data.inviteCode, creatorName: "You", memberCount: 1, myRole: "ADMIN",
        }, ...prev]);
        setGroupName("");
        setGroupEmoji("");
        setGroupCampus("");
      } else {
        setCreateError(data.error || "Something went wrong");
      }
    } catch {
      setCreateError("Couldn\u2019t reach ChopDrop. Check your connection.");
    }
    setCreating(false);
  }

  // Look up invite code
  async function handleLookupCode() {
    if (!inviteCode.trim()) return;
    setJoinError("");
    setJoinPreview(null);
    try {
      const res = await fetch(`/api/gangs/invite/${inviteCode.trim()}`);
      const data = await res.json();
      if (data.success) {
        setJoinPreview(data.data);
      } else {
        setJoinError(data.error || "Invalid invite code");
      }
    } catch {
      setJoinError("Couldn\u2019t look up that code");
    }
  }

  // Join a group
  async function handleJoinGroup() {
    if (!joinPreview) return;
    if (joining) return;
    setJoining(true);
    setJoinError("");
    try {
      const res = await fetch(`/api/gangs/${joinPreview.id}/join`, { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setJoinSheetOpen(false);
        setInviteCode("");
        setJoinPreview(null);
        // Refresh gangs
        const refreshRes = await fetch("/api/gangs?mine=true");
        const refreshData = await refreshRes.json();
        if (refreshData.success) setGangs(refreshData.data || []);
      } else {
        setJoinError(data.error || "Couldn\u2019t join");
      }
    } catch {
      setJoinError("Something went wrong");
    }
    setJoining(false);
  }

  const shareUrl = celebration ? `${typeof window !== "undefined" ? window.location.origin : ""}/group/join/${celebration.inviteCode}` : "";

  if (loading) return <GroupPageSkeleton />;

  const emojiOptions = ["\uD83C\uDF5B", "\uD83C\uDF55", "\uD83C\uDF54", "\uD83E\uDD57", "\uD83C\uDF7D\uFE0F", "\uD83C\uDF75", "\uD83C\uDF89", "\uD83D\uDE80", "\u26BD", "\uD83D\uDCAA"];

  /* ═══════════════════════════════════════════
     RENDER
     ═══════════════════════════════════════════ */
  return (
    <main className="flex-1 max-w-[428px] mx-auto w-full min-h-screen pb-28" style={{ background: "var(--bg)" }}>
      <div className="px-5 pt-6">

        {/* ── Header ── */}
        <div className="mb-5 card-enter card-enter-1">
          <h1 className="text-[24px] font-extrabold leading-tight" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
            Your Groups
          </h1>
          <p className="text-[13px] mt-1" style={{ color: "var(--text-secondary)" }}>
            Rally your people. Start a group buy, chop cheaper.
          </p>
        </div>

        {/* ── Savings card — only if user has group order history ── */}
        {stats && stats.ordersCount > 0 && (
          <div className="rounded-[16px] p-4 mb-5 card-enter card-enter-2" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
            <div className="flex items-center gap-4">
              {/* Total saved */}
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em]" style={{ color: "var(--emerald)" }}>
                  You&apos;ve saved
                </p>
                <p className="text-[22px] font-extrabold tabular-nums leading-tight" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                  {formatNaira(stats.totalSaved)}
                </p>
              </div>
              {/* Divider */}
              <div className="w-[1px] h-[36px]" style={{ background: "var(--border)" }} />
              {/* Stats grid */}
              <div className="flex gap-4">
                <div className="text-center">
                  <p className="text-[18px] font-extrabold tabular-nums" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                    {stats.ordersCount}
                  </p>
                  <p className="text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                    {stats.ordersCount === 1 ? "order" : "orders"}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-[18px] font-extrabold tabular-nums" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                    {stats.groupsCreated}
                  </p>
                  <p className="text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                    created
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Action buttons: Create + Join ── */}
        <div className="flex gap-3 mb-6 card-enter card-enter-3">
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) { router.push("/login"); return; }
              setCreateSheetOpen(true);
            }}
            className="flex-1 h-[50px] rounded-[12px] flex items-center justify-center gap-2 text-[14px] font-bold press-feedback"
            style={{ background: "var(--coral)", color: "white" }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            Create group
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isAuthenticated) { router.push("/login"); return; }
              setJoinSheetOpen(true);
            }}
            className="flex-1 h-[50px] rounded-[12px] flex items-center justify-center gap-2 text-[14px] font-bold press-feedback"
            style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" /></svg>
            Join group
          </button>
        </div>

        {/* ═══════════════════════════════════
           Empty state — no groups yet
           ═══════════════════════════════════ */}
        {gangs.length === 0 && (
          <div className="card-enter card-enter-4">
            {/* Explanation card */}
            <div className="rounded-[16px] p-5 mb-5" style={{ background: "var(--sand)" }}>
              <h3 className="text-[16px] font-extrabold mb-2" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                How groups work
              </h3>
              <div className="flex flex-col gap-3">
                {[
                  { icon: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM22 11h-6M19 8v6", label: "Create a group for your office, floor, or crew" },
                  { icon: "M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8M16 6l-4-4-4 4M12 2v13", label: "Share the invite link on WhatsApp" },
                  { icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2", label: "Anyone in the group can start a group buy at any store" },
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <div className="w-[32px] h-[32px] rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
                    </div>
                    <p className="text-[13px] font-medium pt-1" style={{ color: "var(--text-secondary)" }}>{item.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Tier preview */}
            <div className="rounded-[16px] p-4 mb-5" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-2.5" style={{ color: "var(--text-muted)" }}>
                Group buy discounts
              </p>
              <div className="flex flex-col gap-2">
                {GROUP_TIERS.map((tier, i) => (
                  <div key={tier.min} className="flex items-center justify-between">
                    <span className="text-[13px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      {tier.min}+ people order
                    </span>
                    <span className="text-[14px] font-extrabold tabular-nums" style={{ color: i === 2 ? "var(--emerald)" : i === 1 ? "var(--coral)" : "#D4A24E" }}>
                      {tier.discount}% off
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] mt-3" style={{ color: "var(--text-muted)" }}>
                Your \u20A62,000 lunch becomes \u20A61,000 when 10 people order together
              </p>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════
           Your groups list
           ═══════════════════════════════════ */}
        {gangs.length > 0 && (
          <div className="flex flex-col gap-3 mb-6">
            {gangs.map((gang, i) => {
              const activeBuys = gangBuys[gang.id] || [];
              const firstBuyCode = activeBuys.length > 0 ? activeBuys[0].inviteCode : null;
              return (
                <div
                  key={gang.id}
                  className={`rounded-[16px] overflow-hidden press-feedback block card-enter card-enter-${Math.min(i + 3, 8)}`}
                  style={{ background: "var(--card)", border: "1px solid var(--border)", cursor: "pointer" }}
                  onClick={() => {
                    if (firstBuyCode) {
                      router.push(`/group/${firstBuyCode}`);
                    }
                    // No active buy — card is informational for now
                  }}
                >
                  <div className="p-4">
                    {/* Gang header */}
                    <div className="flex items-start justify-between mb-1">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="text-[24px] shrink-0">{gang.emoji || "\uD83D\uDC65"}</span>
                        <div className="min-w-0">
                          <p className="text-[16px] font-extrabold truncate" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                            {gang.name}
                          </p>
                          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                            {gang.memberCount} {gang.memberCount === 1 ? "member" : "members"}{gang.campus ? ` \u00B7 ${gang.campus}` : ""}
                          </p>
                        </div>
                      </div>
                      {firstBuyCode && (
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" className="shrink-0 mt-1"><path d="m9 18 6-6-6-6" /></svg>
                      )}
                    </div>

                    {/* Active group buy badge */}
                    {activeBuys.length > 0 && (
                      <div className="mt-3 flex flex-col gap-2">
                        {activeBuys.map((buy) => (
                          <Link
                            key={buy.id}
                            href={`/group/${buy.inviteCode}`}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-3 p-2.5 rounded-[12px] press-feedback"
                            style={{ background: "var(--emerald-soft)" }}
                          >
                            <div className="pool-dot shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-bold truncate" style={{ color: "var(--text)" }}>
                                {buy.restaurantName}
                              </p>
                              <p className="text-[11px]" style={{ color: "var(--emerald)" }}>
                                {buy.currentDiscount > 0 ? `${buy.currentDiscount}% off` : "Filling up"} &middot; {buy.memberCount} {buy.memberCount === 1 ? "order" : "orders"} &middot; {timeLeft(buy.deadline)}
                              </p>
                            </div>
                            <span className="text-[12px] font-extrabold shrink-0 tabular-nums" style={{ color: "var(--emerald)" }}>
                              {buy.currentDiscount > 0 ? `-${buy.currentDiscount}%` : ""}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* No active buys — subtle prompt */}
                    {activeBuys.length === 0 && (
                      <p className="text-[11px] mt-2" style={{ color: "var(--text-muted)" }}>
                        No active group buy
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* ═══════════════════════════════════
         Create Group Sheet
         ═══════════════════════════════════ */}
      {createSheetOpen && (
        <div className="fixed inset-0 z-[60]" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div
            ref={createSheetRef}
            className="absolute bottom-0 left-0 right-0 max-w-[428px] mx-auto rounded-t-[20px] sheet-enter"
            style={{ background: "var(--bg)", maxHeight: "85vh", overflowY: "auto" }}
          >
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-[36px] h-[4px] rounded-full" style={{ background: "var(--border)" }} />
            </div>
            <div className="px-5 pb-8">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-[20px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                    Create a group
                  </h2>
                  <p className="text-[12px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                    For your office floor, department, or squad
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setCreateSheetOpen(false); setCreateError(""); }}
                  className="w-[32px] h-[32px] rounded-full flex items-center justify-center press-feedback"
                  style={{ background: "var(--sand)" }}
                  aria-label="Close"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </div>

              {/* Group name */}
              <label className="text-[11px] font-extrabold uppercase tracking-[0.12em] mb-2 block" style={{ color: "var(--text-muted)" }}>
                Group name
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. 3rd Floor Lunch Crew"
                maxLength={40}
                autoComplete="off"
                className="w-full h-[48px] rounded-[12px] px-4 text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)] mb-4"
                style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }}
              />

              {/* Emoji picker */}
              <label className="text-[11px] font-extrabold uppercase tracking-[0.12em] mb-2 block" style={{ color: "var(--text-muted)" }}>
                Pick an emoji
              </label>
              <div className="flex gap-2 flex-wrap mb-4">
                {emojiOptions.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setGroupEmoji(e)}
                    className="w-[40px] h-[40px] rounded-[10px] flex items-center justify-center text-[20px] press-feedback"
                    style={{
                      background: groupEmoji === e ? "var(--coral-soft)" : "var(--card)",
                      border: groupEmoji === e ? "1.5px solid var(--coral)" : "1px solid var(--border)",
                    }}
                  >
                    {e}
                  </button>
                ))}
              </div>

              {/* Campus / location */}
              <label className="text-[11px] font-extrabold uppercase tracking-[0.12em] mb-2 block" style={{ color: "var(--text-muted)" }}>
                Location <span style={{ color: "var(--text-muted)", fontWeight: 500, textTransform: "none", letterSpacing: "normal" }}>(optional)</span>
              </label>
              <input
                type="text"
                value={groupCampus}
                onChange={(e) => setGroupCampus(e.target.value)}
                placeholder="e.g. Victoria Island, Ikeja"
                maxLength={60}
                autoComplete="off"
                className="w-full h-[48px] rounded-[12px] px-4 text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)] mb-5"
                style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }}
              />

              {createError && (
                <div className="mb-4 p-3 rounded-[12px] flex items-center gap-2" style={{ background: "var(--coral-soft)" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
                  <p className="text-[12px] font-bold" style={{ color: "var(--coral)" }}>{createError}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleCreateGroup}
                disabled={creating || !groupName.trim()}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-between px-5 text-[15px] font-bold text-white press-feedback disabled:opacity-50"
                style={{ background: "var(--coral)" }}
              >
                <span>{creating ? "Creating\u2026" : "Create group"}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════
         Join Group Sheet
         ═══════════════════════════════════ */}
      {joinSheetOpen && (
        <div className="fixed inset-0 z-[60]" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div
            ref={joinSheetRef}
            className="absolute bottom-0 left-0 right-0 max-w-[428px] mx-auto rounded-t-[20px] sheet-enter"
            style={{ background: "var(--bg)" }}
          >
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-[36px] h-[4px] rounded-full" style={{ background: "var(--border)" }} />
            </div>
            <div className="px-5 pb-8">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-[20px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                    Join a group
                  </h2>
                  <p className="text-[12px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                    Paste the invite code from your colleague
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setJoinSheetOpen(false); setJoinError(""); setJoinPreview(null); setInviteCode(""); }}
                  className="w-[32px] h-[32px] rounded-full flex items-center justify-center press-feedback"
                  style={{ background: "var(--sand)" }}
                  aria-label="Close"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </div>

              {/* Code input */}
              <div className="flex gap-2 mb-4">
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => { setInviteCode(e.target.value); setJoinPreview(null); setJoinError(""); }}
                  placeholder="Enter invite code"
                  autoComplete="off"
                  className="flex-1 h-[48px] rounded-[12px] px-4 text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                  style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }}
                />
                <button
                  type="button"
                  onClick={handleLookupCode}
                  disabled={!inviteCode.trim()}
                  className="h-[48px] px-4 rounded-[12px] text-[13px] font-bold press-feedback disabled:opacity-40"
                  style={{ background: "var(--sand)", color: "var(--text)" }}
                >
                  Look up
                </button>
              </div>

              {/* Preview card */}
              {joinPreview && (
                <div className="rounded-[14px] p-4 mb-4" style={{ background: "var(--sand)" }}>
                  <div className="flex items-center gap-3">
                    <span className="text-[28px]">{joinPreview.emoji}</span>
                    <div>
                      <p className="text-[15px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                        {joinPreview.name}
                      </p>
                      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                        {joinPreview.memberCount} {joinPreview.memberCount === 1 ? "member" : "members"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {joinError && (
                <div className="mb-4 p-3 rounded-[12px] flex items-center gap-2" style={{ background: "var(--coral-soft)" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
                  <p className="text-[12px] font-bold" style={{ color: "var(--coral)" }}>{joinError}</p>
                </div>
              )}

              {joinPreview && (
                <button
                  type="button"
                  onClick={handleJoinGroup}
                  disabled={joining}
                  className="w-full h-[50px] rounded-[12px] flex items-center justify-center text-[15px] font-bold text-white press-feedback disabled:opacity-50"
                  style={{ background: "var(--coral)" }}
                >
                  {joining ? "Joining\u2026" : `Join ${joinPreview.name}`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════
         Celebration — group created
         ═══════════════════════════════════ */}
      {celebration && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="w-full max-w-[428px] rounded-t-[20px] sheet-enter" style={{ background: "var(--bg)" }}>
            <div className="px-5 pt-6 pb-8">
              <div className="flex items-center justify-center w-[56px] h-[56px] rounded-full mx-auto mb-4 celebrate" style={{ background: "var(--emerald)" }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><path d="m5 12 4 4L19 6" /></svg>
              </div>
              <h2 className="text-[22px] font-extrabold text-center" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                {celebration.name} is live!
              </h2>
              <p className="text-[13px] text-center mt-1.5 mb-5" style={{ color: "var(--text-secondary)" }}>
                Share the invite code so your people can join.
              </p>

              <div className="rounded-[14px] p-3.5 mb-4" style={{ background: "var(--sand)" }}>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] mb-1" style={{ color: "var(--text-muted)" }}>Invite code</p>
                <p className="text-[18px] font-extrabold tracking-[0.1em]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                  {celebration.inviteCode}
                </p>
              </div>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Join my group "${celebration.name}" on ChopDrop! Use invite code: ${celebration.inviteCode} \u2014 or open ${shareUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-[50px] rounded-[12px] flex items-center justify-center gap-2.5 text-[15px] font-bold text-white press-feedback mb-3"
                style={{ background: "#25D366" }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
                Drop in the group chat
              </a>

              <button
                type="button"
                onClick={() => { navigator.clipboard.writeText(celebration.inviteCode); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-center gap-2 text-[15px] font-bold press-feedback mb-3"
                style={{ background: "var(--card)", color: "var(--text)", border: "1px solid var(--border)" }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></svg>
                {copied ? "Copied!" : "Copy invite code"}
              </button>

              <button
                type="button"
                onClick={() => setCelebration(null)}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-center text-[15px] font-bold press-feedback"
                style={{ background: "var(--coral)", color: "white" }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </main>
  );
}
