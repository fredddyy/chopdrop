"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Users2, Share2, Copy, Check, ChevronLeft, ShoppingBag } from "lucide-react";
import { BottomNav } from "@/components/bottom-nav";
import { GROUP_TIERS } from "@/lib/group-tiers";

function fp(kobo: number): string { return "\u20A6" + Math.round(kobo / 100).toLocaleString(); }

interface GroupMember {
  id: string; userId: string; name: string; avatarUrl: string | null;
  itemCount: number; subtotal: number; discountPct: number;
  paymentStatus: string; paidAt: string | null;
}

interface GroupData {
  id: string; inviteCode: string; status: string; deadline: string; minSize: number; createdAt: string;
  restaurant: { id: string; name: string; address: string; imageUrl: string | null; bannerUrl: string | null };
  coordinator: { id: string; name: string; avatarUrl: string | null };
  members: GroupMember[];
  paidCount: number; totalMembers: number; currentDiscount: number;
  currentTier: { min: number; discount: number } | null;
  nextTier: { min: number; discount: number; spotsNeeded: number } | null;
}

const AVATAR_BG = ["#E84C3D", "#F39C12", "#3498DB", "#1ABC9C", "#9B59B6", "#E67E22", "#2ECC71"];

export default function GroupLobbyPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const [group, setGroup] = useState<GroupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [tierToast, setTierToast] = useState("");

  // Get current user ID
  useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then(d => {
      if (d.success && d.data?.id) setUserId(d.data.id);
    }).catch(() => {});
  }, []);

  // Fetch group data
  function fetchGroup() {
    fetch(`/api/group-orders/by-code/${code}`).then(r => r.json()).then(d => {
      if (d.success) {
        const prev = group;
        setGroup(d.data);
        // Tier upgrade toast
        if (prev && d.data.currentDiscount > prev.currentDiscount) {
          setTierToast(`Unlocked ${d.data.currentDiscount}% off!`);
          setTimeout(() => setTierToast(""), 3000);
        }
      } else {
        setError(d.error || "Group not found");
      }
    }).catch(() => setError("Network error")).finally(() => setLoading(false));
  }

  useEffect(() => { fetchGroup(); }, [code]);

  // Auto-refresh every 5s
  useEffect(() => {
    const iv = setInterval(fetchGroup, 5000);
    return () => clearInterval(iv);
  }, [code]);

  // Handle Paystack return
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reference") || params.get("trxref")) {
      // Confirm payment
      fetch(`/api/group-orders/by-code/${code}/checkout`, { method: "PATCH" })
        .then(r => r.json())
        .then(d => { if (d.success) fetchGroup(); })
        .catch(() => {});
      // Clean URL
      window.history.replaceState({}, "", `/group/${code}`);
    }
  }, [code]);

  // Countdown timer
  useEffect(() => {
    if (!group?.deadline) return;
    const deadline = new Date(group.deadline).getTime();
    const tick = () => setTimeLeft(Math.max(0, Math.floor((deadline - Date.now()) / 1000)));
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [group?.deadline]);

  async function handleJoin() {
    setJoining(true);
    const res = await fetch(`/api/group-orders/by-code/${code}/join`, { method: "POST" }).then(r => r.json()).catch(() => ({ success: false }));
    if (res.success) fetchGroup();
    else if (res.error) setError(res.error);
    setJoining(false);
  }

  async function handleShare() {
    const url = `${window.location.origin}/group/${code}`;
    const text = group ? `Join my group order at ${group.restaurant.name} on ChopDrop! Save up to 50%.` : "Join my group order on ChopDrop!";
    if (navigator.share) {
      try { await navigator.share({ title: "ChopDrop Group Order", text, url }); } catch {}
    } else {
      try { await navigator.clipboard.writeText(`${text} ${url}`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
    }
  }

  if (loading) {
    return (
      <main className="flex-1 max-w-[480px] mx-auto w-full pb-24" style={{ background: "var(--bg)" }}>
        <div className="h-[56px]" />
        <div className="mx-5 rounded-[16px]" style={{ height: "140px", background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
        <div className="px-5 mt-4 space-y-3">
          <div className="h-6 rounded-lg w-[50%]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
          <div className="h-20 rounded-[14px]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
          <div className="h-16 rounded-[14px]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
        </div>
        <BottomNav />
      </main>
    );
  }

  if (error || !group) {
    return (
      <main className="flex-1 max-w-[480px] mx-auto w-full pb-24" style={{ background: "var(--bg)" }}>
        <div className="py-20 text-center px-8">
          <h2 className="text-[17px] font-extrabold mb-1" style={{ color: "var(--text)" }}>Group not found</h2>
          <p className="text-[13px] mb-4" style={{ color: "var(--text-muted)" }}>{error || "This group may have expired."}</p>
          <Link href="/home" className="h-11 px-6 rounded-[12px] text-[13px] font-bold text-white inline-flex items-center" style={{ background: "var(--coral)" }}>Go home</Link>
        </div>
        <BottomNav />
      </main>
    );
  }

  const isMember = userId ? group.members.some(m => m.userId === userId) : false;
  const myMember = userId ? group.members.find(m => m.userId === userId) : null;
  const isPaid = myMember && (myMember.paymentStatus === "PAID" || myMember.paymentStatus === "SUCCESS");
  const hasItems = myMember && myMember.itemCount > 0;
  const isCreator = userId === group.coordinator.id;
  const isExpired = timeLeft <= 0 && group.status === "OPEN";
  const isFilled = group.paidCount >= group.minSize;
  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;

  return (
    <main className="flex-1 max-w-[480px] mx-auto w-full pb-40" style={{ background: "var(--bg)" }}>

      {/* Header */}
      <div className="sticky top-0 z-30 px-5 h-[56px] flex items-center justify-between" style={{ background: "var(--bg)" }}>
        <button type="button" onClick={() => router.back()} className="w-9 h-9 rounded-full flex items-center justify-center press-feedback" style={{ background: "var(--sand)" }}>
          <ChevronLeft size={18} style={{ color: "var(--text)" }} />
        </button>
        <div className="text-center">
          <p className="text-[10px] font-extrabold tracking-[0.05em] uppercase" style={{ color: "var(--coral)" }}>Group Order</p>
          <p className="text-[13px] font-bold truncate max-w-[200px]" style={{ color: "var(--text)" }}>{group.restaurant.name}</p>
        </div>
        <button type="button" onClick={handleShare} className="w-9 h-9 rounded-full flex items-center justify-center press-feedback" style={{ background: "var(--sand)" }}>
          <Share2 size={16} style={{ color: "var(--text)" }} />
        </button>
      </div>

      {/* Restaurant banner */}
      <div className="mx-5 rounded-[16px] overflow-hidden" style={{ height: "120px", background: "var(--sand)" }}>
        {group.restaurant.bannerUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={group.restaurant.bannerUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-[32px] font-extrabold" style={{ color: "var(--text-muted)", opacity: 0.15 }}>{group.restaurant.name.charAt(0)}</span>
          </div>
        )}
      </div>

      {/* Tier card */}
      <div className="px-5 mt-4">
        <div className="rounded-[16px] p-4" style={{ background: "var(--sand)" }}>
          {/* Current tier */}
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-[18px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: group.currentDiscount > 0 ? "var(--emerald)" : "var(--text)" }}>
                {group.currentDiscount > 0 ? `${group.currentDiscount}% off` : "No discount yet"}
              </p>
              <p className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                {group.paidCount} of {group.minSize} paid {isFilled ? "· Discount locked!" : ""}
              </p>
            </div>
            {/* Timer */}
            {timeLeft > 0 ? (
              <div className="flex items-center gap-0.5">
                {[{ val: mins, unit: "m" }, { val: secs, unit: "s" }].map((seg, si) => (
                  <div key={si} className="flex items-center">
                    {si > 0 && <span className="text-[8px] font-bold mx-0.5" style={{ color: "var(--coral)" }}>:</span>}
                    <span className="text-[13px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-[5px]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--coral)", background: "var(--coral-soft)" }}>
                      {String(seg.val).padStart(2, "0")}
                    </span>
                    <span className="text-[7px] font-bold ml-0.5" style={{ color: "var(--coral)" }}>{seg.unit}</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-[12px] font-bold" style={{ color: isExpired ? "var(--coral)" : "var(--emerald)" }}>
                {isExpired ? "Expired" : "Closed"}
              </span>
            )}
          </div>

          {/* Next tier progress */}
          {group.nextTier && timeLeft > 0 && (
            <div>
              <div className="h-[6px] rounded-full overflow-hidden mb-1.5" style={{ background: "var(--border)" }}>
                <div className="h-full rounded-full" style={{
                  width: `${Math.round((group.paidCount / group.nextTier.min) * 100)}%`,
                  background: "var(--coral)",
                  transition: "width 300ms ease-out",
                }} />
              </div>
              <p className="text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                {group.nextTier.spotsNeeded} more {group.nextTier.spotsNeeded === 1 ? "person" : "people"} to unlock {group.nextTier.discount}% off
              </p>
            </div>
          )}

          {/* Tier ladder */}
          <div className="flex gap-2 mt-3">
            {GROUP_TIERS.map(tier => {
              const reached = group.paidCount >= tier.min;
              return (
                <div key={tier.min} className="flex-1 rounded-[8px] py-1.5 text-center" style={{
                  background: reached ? "var(--emerald-soft)" : "var(--card)",
                  border: reached ? "1px solid var(--emerald)" : "1px solid var(--border)",
                }}>
                  <p className="text-[12px] font-extrabold" style={{ color: reached ? "var(--emerald)" : "var(--text-muted)" }}>{tier.discount}%</p>
                  <p className="text-[8px] font-medium" style={{ color: reached ? "var(--emerald)" : "var(--text-muted)" }}>{tier.min}+ ppl</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Members list */}
      <div className="px-5 mt-4">
        <h3 className="text-[14px] font-extrabold mb-3" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>
          Members ({group.totalMembers})
        </h3>
        <div className="space-y-2">
          {group.members.map((m, i) => {
            const paid = m.paymentStatus === "PAID" || m.paymentStatus === "SUCCESS";
            const isMe = m.userId === userId;
            return (
              <div key={m.id} className="flex items-center gap-3 py-2.5" style={{ borderBottom: i < group.members.length - 1 ? "1px solid var(--border)" : "none" }}>
                <div className="w-[36px] h-[36px] rounded-full flex items-center justify-center text-[12px] font-bold shrink-0 overflow-hidden"
                  style={{ background: AVATAR_BG[i % AVATAR_BG.length], color: "white" }}>
                  {m.avatarUrl ? <img src={m.avatarUrl} alt="" className="w-full h-full object-cover" /> : m.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-bold truncate" style={{ color: "var(--text)" }}>{m.name}{isMe ? " (you)" : ""}</p>
                    {m.userId === group.coordinator.id && (
                      <span className="text-[8px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "var(--coral-soft)", color: "var(--coral)" }}>Creator</span>
                    )}
                  </div>
                  <p className="text-[10px] font-medium" style={{ color: "var(--text-muted)" }}>
                    {paid ? `${m.itemCount} item${m.itemCount !== 1 ? "s" : ""} · ${fp(m.subtotal)}` : m.itemCount > 0 ? "Checking out..." : "Browsing menu..."}
                  </p>
                </div>
                <span className="text-[9px] font-bold px-2 py-1 rounded-full shrink-0" style={{
                  background: paid ? "var(--emerald-soft)" : "var(--sand)",
                  color: paid ? "var(--emerald)" : "var(--text-muted)",
                }}>
                  {paid ? "Paid" : "Pending"}
                </span>
              </div>
            );
          })}
          {/* Invite more slot */}
          {timeLeft > 0 && group.status === "OPEN" && (
            <button type="button" onClick={handleShare} className="flex items-center gap-3 py-2.5 w-full press-feedback">
              <div className="w-[36px] h-[36px] rounded-full flex items-center justify-center shrink-0" style={{ background: "var(--sand)", border: "1.5px dashed var(--text-muted)" }}>
                <Users2 size={14} style={{ color: "var(--text-muted)" }} />
              </div>
              <p className="text-[12px] font-bold" style={{ color: "var(--coral)" }}>+ Invite more friends</p>
            </button>
          )}
        </div>
      </div>

      {/* Share section */}
      {timeLeft > 0 && group.status === "OPEN" && (
        <div className="px-5 mt-4">
          <div className="flex gap-2">
            <button type="button" onClick={() => {
              const url = `${window.location.origin}/group/${code}`;
              const text = `Join my group order at ${group.restaurant.name} on ChopDrop! Save up to 50%. ${url}`;
              window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
            }}
              className="flex-1 h-[44px] rounded-[12px] flex items-center justify-center gap-2 text-[13px] font-bold text-white press-feedback"
              style={{ background: "#25D366" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" /><path d="M12 2C6.477 2 2 6.477 2 12c0 1.89.525 3.66 1.438 5.168L2 22l4.832-1.438A9.955 9.955 0 0 0 12 22c5.523 0 10-4.477 10-10S17.523 2 12 2z" /></svg>
              WhatsApp
            </button>
            <button type="button" onClick={async () => {
              await navigator.clipboard.writeText(`${window.location.origin}/group/${code}`);
              setCopied(true); setTimeout(() => setCopied(false), 2000);
            }}
              className="flex-1 h-[44px] rounded-[12px] flex items-center justify-center gap-2 text-[13px] font-bold press-feedback"
              style={{ background: "var(--sand)", color: "var(--text)" }}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copied!" : "Copy link"}
            </button>
          </div>
        </div>
      )}

      {/* Tier toast */}
      {tierToast && (
        <div className="fixed z-[100] left-0 right-0 bottom-[140px] px-5 celebrate">
          <div className="max-w-[480px] mx-auto flex items-center justify-center gap-2 rounded-lg px-4 py-3" style={{ background: "var(--emerald)" }}>
            <span className="text-[13px] font-bold text-white">{tierToast}</span>
          </div>
        </div>
      )}

      {/* Copied toast */}
      {copied && !tierToast && (
        <div className="fixed z-[100] left-0 right-0 bottom-[140px] px-5 celebrate">
          <div className="max-w-[480px] mx-auto flex items-center justify-center gap-2 rounded-lg px-4 py-3" style={{ background: "var(--emerald)" }}>
            <Check size={14} stroke="white" />
            <span className="text-[13px] font-bold text-white">Link copied</span>
          </div>
        </div>
      )}

      {/* Sticky CTA */}
      <div className="fixed bottom-[60px] left-0 right-0 z-50 px-5 pt-3 pb-3" style={{ background: "var(--bg)", borderTop: "1px solid var(--border)" }}>
        <div className="max-w-[480px] mx-auto">
          {!isMember && timeLeft > 0 && group.status === "OPEN" ? (
            <button type="button" onClick={handleJoin} disabled={joining}
              className="w-full h-[50px] rounded-[12px] flex items-center justify-center gap-2 text-[14px] font-bold text-white press-feedback disabled:opacity-50"
              style={{ background: "var(--coral)" }}>
              <Users2 size={18} />
              {joining ? "Joining..." : "Join this group"}
            </button>
          ) : isMember && !isPaid && timeLeft > 0 ? (
            <Link href={`/store/${group.restaurant.id}?group=${code}`}
              className="w-full h-[50px] rounded-[12px] flex items-center justify-center gap-2 text-[14px] font-bold text-white press-feedback"
              style={{ background: "var(--coral)" }}>
              <ShoppingBag size={18} />
              {hasItems ? "Checkout" : "Browse menu & order"}
            </Link>
          ) : isPaid ? (
            <div className="text-center">
              <p className="text-[14px] font-bold" style={{ color: "var(--emerald)" }}>You&apos;re in! {isFilled ? "Discount locked." : "Waiting for more friends."}</p>
              <p className="text-[11px] font-medium mt-0.5" style={{ color: "var(--text-muted)" }}>
                {isFilled ? `Everyone saves ${group.currentDiscount}%` : `Share to unlock bigger discounts`}
              </p>
            </div>
          ) : isExpired ? (
            <div className="text-center">
              <p className="text-[14px] font-bold" style={{ color: isFilled ? "var(--emerald)" : "var(--coral)" }}>
                {isFilled ? "Group confirmed!" : "Group didn't fill — refund processing"}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <BottomNav />
    </main>
  );
}
