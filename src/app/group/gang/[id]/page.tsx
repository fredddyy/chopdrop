"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BottomNav } from "@/components/bottom-nav";
import { GROUP_TIERS } from "@/lib/group-tiers";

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
  coordinatorName: string;
  memberCount: number;
  paidMemberCount: number;
  currentDiscount: number;
  status: string;
  deadline: string;
  deliveryAddress: string;
  inviteCode: string;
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
  const params = useParams();
  const router = useRouter();
  const gangId = params.id as string;

  const [gang, setGang] = useState<GangDetail | null>(null);
  const [groupBuys, setGroupBuys] = useState<GroupBuy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function load() {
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
    }
    load();
  }, [gangId]);

  const activeBuys = groupBuys.filter((b) => b.status === "OPEN" && new Date(b.deadline) > new Date());
  const pastBuys = groupBuys.filter((b) => b.status !== "OPEN" || new Date(b.deadline) <= new Date());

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

        {/* ── Active group buys ── */}
        {activeBuys.length > 0 && (
          <div className="mb-5 card-enter card-enter-3">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
              Active group buys
            </h3>
            <div className="flex flex-col gap-3">
              {activeBuys.map((buy) => (
                <Link
                  key={buy.id}
                  href={`/group/${buy.inviteCode}`}
                  className="rounded-[14px] p-4 press-feedback block"
                  style={{ background: "var(--emerald-soft)", border: "1px solid var(--emerald)" }}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-extrabold truncate" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                        {buy.restaurantName}
                      </p>
                      <p className="text-[11px]" style={{ color: "var(--emerald)" }}>
                        Started by {buy.coordinatorName}
                      </p>
                    </div>
                    <span className="text-[11px] font-bold shrink-0 px-2 py-1 rounded-full" style={{ background: "white", color: "var(--emerald)" }}>
                      {timeLeft(buy.deadline)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                      {buy.paidMemberCount} {buy.paidMemberCount === 1 ? "commitment" : "commitments"}
                    </span>
                    <span className="text-[14px] font-extrabold tabular-nums" style={{ color: "var(--emerald)" }}>
                      {buy.currentDiscount > 0 ? `-${buy.currentDiscount}%` : "Filling up"}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* ── Discount Unlock Tracker ── */}
        {(() => {
          const commitments = activeBuys.length > 0 ? activeBuys[0].paidMemberCount : gang.members.length;
          const nextTier = commitments < 3 ? { min: 3, discount: 30 } : commitments < 5 ? { min: 5, discount: 40 } : commitments < 10 ? { min: 10, discount: 50 } : null;
          const needed = nextTier ? nextTier.min - commitments : 0;
          const progress = Math.min(100, (commitments / 10) * 100);

          return (
            <div className="rounded-[16px] overflow-hidden mb-5 card-enter card-enter-3" style={{ background: "linear-gradient(135deg, #FEF2F0 0%, #FEF9EF 50%, #F0FDF4 100%)", border: "1px solid var(--border)" }}>
              {/* Title bar */}
              <div className="px-4 py-2.5" style={{ background: "var(--coral)" }}>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-center" style={{ color: "white" }}>
                  Discount Unlock Tracker
                </p>
              </div>

              <div className="px-4 pt-4 pb-5">
                {/* Progress track with milestone markers */}
                <div className="relative mb-2" style={{ height: "56px" }}>
                  {/* Track line */}
                  <div className="absolute left-0 right-0 top-[18px] h-[4px] rounded-full" style={{ background: "var(--border)" }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${progress}%`,
                        background: commitments >= 10 ? "var(--emerald)" : commitments >= 5 ? "var(--coral)" : commitments >= 3 ? "#D4A24E" : "var(--coral)",
                        transition: "width 600ms cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    />
                  </div>

                  {/* Current position dot */}
                  <div
                    className="absolute top-[12px] w-[16px] h-[16px] rounded-full"
                    style={{
                      left: `calc(${progress}% - 8px)`,
                      background: commitments >= 10 ? "var(--emerald)" : commitments >= 5 ? "var(--coral)" : commitments >= 3 ? "#D4A24E" : "var(--coral)",
                      border: "3px solid white",
                      transition: "left 600ms cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                  />

                  {/* Milestone markers at 30%, 50%, 100% of track */}
                  {[
                    { pos: 30, min: 3, discount: 30, color: "#D4A24E", softBg: "#FEF9EF" },
                    { pos: 50, min: 5, discount: 40, color: "var(--coral)", softBg: "var(--coral-soft)" },
                    { pos: 100, min: 10, discount: 50, color: "var(--emerald)", softBg: "var(--emerald-soft)" },
                  ].map((m) => {
                    const unlocked = commitments >= m.min;
                    return (
                      <div key={m.min} className="absolute flex flex-col items-center" style={{ left: `calc(${m.pos}% - 18px)`, top: 0, width: "36px" }}>
                        {/* Milestone icon */}
                        <div
                          className="w-[36px] h-[36px] rounded-full flex items-center justify-center"
                          style={{
                            background: unlocked ? m.color : m.softBg,
                            border: unlocked ? "none" : `1.5px solid ${m.color}`,
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={unlocked ? "white" : m.color} strokeWidth="1.8" strokeLinecap="round">
                            <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
                          </svg>
                        </div>
                        {/* Discount label */}
                        <span className="text-[10px] font-extrabold mt-0.5 tabular-nums whitespace-nowrap" style={{ color: unlocked ? m.color : "var(--text-muted)" }}>
                          {m.discount}% off
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Position numbers */}
                <div className="flex items-center justify-between mt-1 px-0.5">
                  <span className="text-[11px] font-bold tabular-nums" style={{ color: "var(--text-secondary)" }}>{commitments}/{10}</span>
                  <span className="text-[11px] font-medium tabular-nums" style={{ color: "var(--text-muted)" }}>3</span>
                  <span className="text-[11px] font-medium tabular-nums" style={{ color: "var(--text-muted)" }}>5</span>
                  <span className="text-[11px] font-medium tabular-nums" style={{ color: "var(--text-muted)" }}>10</span>
                </div>

                {/* CTA text */}
                <div className="mt-4 text-center">
                  <p className="text-[14px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                    {activeBuys.length > 0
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
          );
        })()}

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

        {/* ── Past group buys ── */}
        {pastBuys.length > 0 && (
          <div className="mb-5 card-enter card-enter-5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.15em] mb-3" style={{ color: "var(--text-muted)" }}>
              Past group buys
            </h3>
            <div className="flex flex-col gap-2">
              {pastBuys.slice(0, 5).map((buy) => (
                <div key={buy.id} className="flex items-center gap-3 p-3 rounded-[12px]" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                  <div className="w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0" style={{ background: "var(--sand)" }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold truncate" style={{ color: "var(--text)" }}>{buy.restaurantName}</p>
                    <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {buy.memberCount} {buy.memberCount === 1 ? "order" : "orders"} &middot; {buy.currentDiscount > 0 ? `${buy.currentDiscount}% off` : "Did not fill"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
      <BottomNav />
    </main>
  );
}
