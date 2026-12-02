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

        {/* ── Back + Header ── */}
        <div className="flex items-center gap-3 mb-5 card-enter card-enter-1">
          <button type="button" onClick={() => router.push("/group/create")} aria-label="Back" className="w-10 h-10 rounded-full flex items-center justify-center press-feedback shrink-0" style={{ background: "var(--sand)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[28px]">{gang.emoji || "\uD83D\uDC65"}</span>
              <h1 className="text-[22px] font-extrabold truncate" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                {gang.name}
              </h1>
            </div>
            <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
              {gang.members.length} {gang.members.length === 1 ? "member" : "members"}{gang.campus ? ` \u00B7 ${gang.campus}` : ""}
            </p>
          </div>
        </div>

        {/* ── Invite code card ── */}
        <div className="rounded-[16px] p-4 mb-5 card-enter card-enter-2" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] mb-0.5" style={{ color: "var(--text-muted)" }}>Invite code</p>
              <p className="text-[18px] font-extrabold tracking-[0.08em]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
                {gang.inviteCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => { navigator.clipboard.writeText(gang.inviteCode); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
              className="h-[36px] px-4 rounded-[10px] text-[12px] font-bold press-feedback"
              style={{ background: "var(--sand)", color: "var(--text)" }}
            >
              {copied ? "Copied!" : "Copy"}
            </button>
          </div>
          {gang.whatsappLink && (
            <a href={gang.whatsappLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 mt-2 text-[12px] font-bold press-feedback" style={{ color: "#25D366" }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="#25D366"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
              WhatsApp group
            </a>
          )}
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

        {/* ── Tier tracker — 10 avatar slots with milestone discounts ── */}
        <div className="rounded-[16px] p-4 mb-5 card-enter card-enter-3" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] mb-3" style={{ color: "var(--text-muted)" }}>
            {activeBuys.length > 0 ? "Group buy progress" : "Start a group buy to unlock discounts"}
          </p>
          {/* 10 avatar circles */}
          <div className="flex items-end justify-between">
            {Array.from({ length: 10 }).map((_, idx) => {
              const slot = idx + 1;
              const isMilestone = slot === 3 || slot === 5 || slot === 10;
              const discount = slot === 3 ? "30%" : slot === 5 ? "40%" : slot === 10 ? "50%" : null;
              // Determine fill state based on active buy commitments
              const commitments = activeBuys.length > 0 ? activeBuys[0].paidMemberCount : 0;
              const isFilled = slot <= commitments;
              return (
                <div key={idx} className="flex flex-col items-center" style={{ width: "32px" }}>
                  <div
                    className="w-[28px] h-[28px] rounded-full flex items-center justify-center text-[11px] font-bold"
                    style={{
                      background: isFilled
                        ? slot <= 3 ? "#D4A24E" : slot <= 5 ? "var(--coral)" : "var(--emerald)"
                        : "var(--sand)",
                      color: isFilled ? "white" : "var(--text-muted)",
                      border: isMilestone && !isFilled ? "1.5px dashed var(--border)" : "none",
                      transition: "background 300ms ease-out",
                    }}
                  >
                    {isFilled ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round"><path d="m5 12 4 4L19 6" /></svg>
                    ) : (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                    )}
                  </div>
                  {isMilestone && (
                    <span
                      className="text-[10px] font-extrabold mt-1 tabular-nums"
                      style={{ color: isFilled ? (slot <= 3 ? "#D4A24E" : slot <= 5 ? "var(--coral)" : "var(--emerald)") : "var(--text-muted)" }}
                    >
                      {discount}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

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
