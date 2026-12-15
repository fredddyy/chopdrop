"use client";

import { useState, useEffect } from "react";
import { useCart } from "@/lib/cart";
import { getCustomerProfile, saveCustomerProfile } from "@/lib/customer";
import { formatNaira } from "@/lib/utils";
import { BottomNav } from "@/components/bottom-nav";
import Link from "next/link";

type FulfillmentMode = "office" | "delivery";

export default function CartPage() {
  const cart = useCart();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [officeId, setOfficeId] = useState<string | undefined>();
  const [officeName, setOfficeName] = useState("");
  const [collectionPoint, setCollectionPoint] = useState("");
  const [fulfillment, setFulfillment] = useState<FulfillmentMode>("office");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [codeLoading, setCodeLoading] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [editContact, setEditContact] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderingClosed, setOrderingClosed] = useState(false);
  const [isFirstOrder, setIsFirstOrder] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [poolData, setPoolData] = useState<{ officeOrderCount: number; meals: Record<string, { poolPrice: number; basePrice: number; savings: number }> }>({ officeOrderCount: 0, meals: {} });
  const [creditBalance, setCreditBalance] = useState(0);
  const [deliveryPref, setDeliveryPref] = useState<{ option: "pickup" | "delivery"; lat: number; lng: number; fee: number } | null>(null);
  const [realDeliveryFee, setRealDeliveryFee] = useState<number | null>(null);
  const [deliveryToggle, setDeliveryToggle] = useState<"pickup" | "delivery">("pickup");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [chopLoading, setChopLoading] = useState(false);
  const [restaurantInfo, setRestaurantInfo] = useState<Record<string, { groupTarget: number; groupDiscount: number; groupWindowMins: number; groupTiers: Array<{ min: number; discount: number }>; deliveryFee: number; groupDeliveryPct: number; poolMemberCount: number }>>({});
  const [infoLoaded, setInfoLoaded] = useState(false);

  // Group buy context from localStorage (post-timer ordering)
  const [groupBuyCtx, setGroupBuyCtx] = useState<{ groupOrderId: string; inviteCode: string; discount: number; commitmentPaid: boolean; deliveryAddress: string } | null>(null);
  // Commit store context (pre-commitment from store page "Join & save")
  const [commitStore, setCommitStore] = useState<{ restaurantId: string; name: string; discount: number; minPeople: number; windowMins: number } | null>(null);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("chopdrop-active-group-buy");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.commitmentPaid) setGroupBuyCtx(parsed);
      }
      const commitRaw = localStorage.getItem("chopdrop-commit-store");
      if (commitRaw && !raw) {
        setCommitStore(JSON.parse(commitRaw));
      }
    } catch {}
  }, []);

  // Fetch group order info + pool data for restaurants in cart
  useEffect(() => {
    const restIds = [...new Set(cart.items.map(i => i.restaurantId).filter(Boolean))] as string[];
    if (restIds.length === 0) return;
    Promise.all(restIds.map(async (rid) => {
      const [storeRes, poolRes] = await Promise.all([
        fetch(`/api/stores/${rid}`).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`/api/pools?productId=`).then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      if (!storeRes?.success) return null;
      const d = storeRes.data;
      const tiers = Array.isArray(d.groupTiers) ? d.groupTiers : [];
      return {
        id: rid, name: d.name,
        groupTarget: d.groupTarget || 0, groupDiscount: d.groupDiscount || 0, groupWindowMins: d.groupWindowMins || 0,
        groupTiers: tiers, deliveryFee: d.deliveryFee || 50000, groupDeliveryPct: d.groupDeliveryPct ?? 25,
        poolMemberCount: 0, // will be updated from pool data
      };
    })).then(results => {
      const info: Record<string, typeof results[0] & Record<string, unknown>> = {};
      for (const r of results) {
        if (!r) continue;
        info[r.id] = r as typeof results[0] & Record<string, unknown>;
        if (r.name) info[r.name] = info[r.id];
      }
      setRestaurantInfo(info as Record<string, { groupTarget: number; groupDiscount: number; groupWindowMins: number; groupTiers: Array<{ min: number; discount: number }>; deliveryFee: number; groupDeliveryPct: number; poolMemberCount: number }>);
      setInfoLoaded(true);
    });
  }, [cart.items.length]);

  // Load delivery preference
  useEffect(() => {
    try {
      const stored = localStorage.getItem("chopdrop-delivery-pref");
      if (stored) {
        const pref = JSON.parse(stored);
        setDeliveryPref(pref);
        setDeliveryToggle(pref.option || "pickup");
      }
    } catch {}
  }, []);

  // Reset loading state when page is restored from back-forward cache (after Paystack cancel)
  useEffect(() => {
    setLoading(false);
    const handlePageShow = (e: PageTransitionEvent) => { if (e.persisted) setLoading(false); };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, []);

  // Restore cart from backup if empty (user returned from failed Paystack payment)
  useEffect(() => {
    if (cart.items.length === 0) {
      try {
        const backup = sessionStorage.getItem("chopdrop-cart-backup");
        if (backup) {
          const items = JSON.parse(backup);
          for (const item of items) cart.addItem(item);
          sessionStorage.removeItem("chopdrop-cart-backup");
        }
      } catch {}
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch delivery estimate
  useEffect(() => {
    if (deliveryToggle !== "delivery" || cart.items.length === 0) { setRealDeliveryFee(null); return; }
    let lat: number | undefined, lng: number | undefined;
    if (deliveryPref?.lat && deliveryPref?.lng) { lat = deliveryPref.lat; lng = deliveryPref.lng; }
    else {
      try {
        const stored = localStorage.getItem("chopdrop-customer");
        if (stored) { const p = JSON.parse(stored); if (p.latitude && p.longitude) { lat = p.latitude; lng = p.longitude; } }
      } catch {}
    }
    if (!lat || !lng) return;
    const productId = cart.items[0].dailyMenuId.replace("instant-", "");
    fetch(`/api/delivery-estimate?productId=${productId}&lat=${lat}&lng=${lng}`)
      .then(r => r.json()).then(d => { if (d.success) setRealDeliveryFee(d.data.fullFee); }).catch(() => {});
  }, [deliveryToggle, cart.items, deliveryPref]);

  useEffect(() => {
    const profile = getCustomerProfile();
    if (profile) {
      setDeliveryAddress(profile.deliveryAddress || "");
      if (profile.officeId) { setOfficeId(profile.officeId); setOfficeName(profile.officeName || ""); setCollectionPoint(profile.collectionPoint || ""); setFulfillment("office"); }
    }
    fetch("/api/menu/status").then(r => r.json()).then(d => { if (d.allExpired) setOrderingClosed(true); }).catch(() => {});
    fetch("/api/auth/me").then(r => r.json()).then(d => {
      setIsAuthenticated(!!d.success);
      if (d.success && d.data) {
        const u = d.data;
        if (u.firstName) setCustomerName(`${u.firstName} ${u.lastName || ""}`);
        if (u.phone) setCustomerPhone(u.phone);
        if (u.office?.id) { setOfficeId(u.office.id); setOfficeName(u.office.name || ""); setCollectionPoint(u.office.collectionPoint || ""); setFulfillment("office"); }
      } else { setCustomerName(""); setCustomerPhone(""); }
      if (d.success) { fetch("/api/orders/mine").then(r => r.json()).then(od => { if (od.success && (!od.data || od.data.length === 0)) setIsFirstOrder(true); }).catch(() => {}); }
    }).catch(() => setIsAuthenticated(false));
  }, []);

  useEffect(() => {
    if (!officeId) return;
    fetch(`/api/pool-price?officeId=${officeId}`).then(r => r.json()).then(d => { if (d.success && d.data) setPoolData(d.data); }).catch(() => {});
  }, [officeId]);

  useEffect(() => {
    fetch("/api/credits").then(r => r.json()).then(d => { if (d.success && d.data) setCreditBalance(d.data.balance); }).catch(() => {});
  }, []);

  // Calculate delivery and discounts using restaurant settings
  const packCount = Math.max(1, cart.items.filter(i => i.isPackItem).reduce((s, i) => s + i.quantity, 0) || Math.ceil(cart.items.filter(i => !i.isPackItem).length / 3) || 1);
  const serviceFee = packCount * 10000;
  const creditsToApply = 0;

  // Find the first restaurant info for delivery fee
  const firstRestInfo = Object.values(restaurantInfo)[0];
  const baseDeliveryFee = realDeliveryFee !== null ? realDeliveryFee : (firstRestInfo?.deliveryFee || (deliveryPref?.fee || 50000));

  // Apply group discounts — group buy context takes priority over per-restaurant modes
  const { groupSavings, isGroupMode, groupMemberCount, groupDeliveryFee } = (() => {
    // Group buy discount pool — applies to ALL items regardless of restaurant
    if (groupBuyCtx) {
      const discount = groupBuyCtx.discount || 0;
      const savings = Math.round(cart.subtotal * discount / 100);
      // Free delivery when using group address
      return { groupSavings: savings, isGroupMode: true, groupMemberCount: 3, groupDeliveryFee: 0 };
    }

    // Fallback: per-restaurant group mode (legacy)
    let savings = 0;
    let isGroup = false;
    const memberCount = 3;
    let groupDelFee = baseDeliveryFee;

    const restaurants = new Map<string, number>();
    for (const item of cart.items) {
      const key = item.restaurantName || "unknown";
      restaurants.set(key, (restaurants.get(key) || 0) + item.price * item.quantity);
    }
    for (const [restName, restSubtotal] of restaurants) {
      const restId = Object.keys(restaurantInfo).find(rid => {
        return restaurantInfo[rid] && cart.items.some(i => i.restaurantName === restName);
      }) || "";
      const mode = cart.checkoutModes[restId] || cart.checkoutModes[restName] || "solo";
      const info = restId ? restaurantInfo[restId] : null;
      if (mode === "group" && info) {
        isGroup = true;
        const discount = info.groupDiscount || 30;
        savings += Math.round(restSubtotal * discount / 100);
        groupDelFee = Math.round(baseDeliveryFee / memberCount / 1000) * 1000;
      }
    }
    savings = Math.round(savings / 100) * 100;
    return { groupSavings: savings, isGroupMode: isGroup, groupMemberCount: memberCount, groupDeliveryFee: groupDelFee };
  })();

  const commitmentCredit = groupBuyCtx ? 100000 : 0; // ₦1,000 commitment applied
  const deliveryFee = isGroupMode ? groupDeliveryFee : baseDeliveryFee;
  const deliverySavings = isGroupMode ? baseDeliveryFee - deliveryFee : 0;
  const totalSavings = groupSavings + deliverySavings + commitmentCredit;
  const orderTotal = Math.max(0, cart.subtotal - groupSavings + deliveryFee + serviceFee - commitmentCredit);
  const portionCount = cart.items.reduce((s, i) => s + i.quantity, 0);

  async function handleConnectOffice() {
    if (!codeInput.trim()) return;
    setCodeLoading(true); setCodeError("");
    try {
      const res = await fetch(`/api/offices/lookup?code=${encodeURIComponent(codeInput.trim())}`);
      const data = await res.json();
      if (data.success) {
        setOfficeId(data.data.id); setOfficeName(data.data.name); setCollectionPoint(data.data.collectionPoint); setFulfillment("office"); setCodeInput("");
        const profile = getCustomerProfile();
        if (profile) saveCustomerProfile({ ...profile, officeId: data.data.id, officeName: data.data.name, officeCode: data.data.code, collectionPoint: data.data.collectionPoint });
      } else { setCodeError(data.error || "Office not found"); }
    } catch { setCodeError("Network error"); }
    setCodeLoading(false);
  }

  function validateBeforePay(): boolean {
    if (!customerName.trim() || !customerPhone.trim()) { setError("Name and phone required"); setEditContact(true); return false; }
    const phoneClean = customerPhone.trim().replace(/\s/g, "");
    if (!/^(\+?234|0)\d{10}$/.test(phoneClean)) { setError("Enter a valid Nigerian phone number (e.g. 08012345678)"); setEditContact(true); return false; }
    if (cart.items.length === 0) return false;
    if (deliveryToggle === "delivery" && !deliveryAddress.trim()) { setError("Enter a delivery address"); return false; }
    return true;
  }

  async function handleChop() {
    if (isAuthenticated === false) { window.location.href = "/auth?returnTo=/cart"; return; }
    if (!validateBeforePay()) return;
    setChopLoading(true); setError(null);
    try {
      // Fetch product details for chop-eligible items
      const chopItems: Array<{ productId: string; quantity: number; retailPrice: number; groupPrice: number; name: string; imageUrl: string | null }> = [];
      for (const item of cart.items) {
        const pid = item.dailyMenuId.replace("instant-", "");
        const res = await fetch(`/api/products/${pid}`);
        const json = await res.json();
        if (json.success && json.data && json.data.retailPrice > json.data.groupPrice) {
          chopItems.push({ productId: pid, quantity: item.quantity, retailPrice: json.data.retailPrice, groupPrice: json.data.groupPrice, name: item.name, imageUrl: item.imageUrl });
        }
      }
      if (chopItems.length === 0) { setError("No items eligible for Price Chop"); setChopLoading(false); return; }
      const res = await fetch("/api/chop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: chopItems }) });
      const json = await res.json();
      if (json.success) {
        cart.clearCart();
        window.location.href = `/chop/${json.data.shareCode}`;
      } else { setError(json.error || "Failed to create chop session"); }
    } catch { setError("Network error"); }
    setChopLoading(false);
  }

  async function handleCommit() {
    if (!commitStore) return;
    setError(null); setLoading(true);
    try {
      const res = await fetch("/api/group-orders/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId: commitStore.restaurantId }),
      });
      const data = await res.json();
      if (data.success) {
        localStorage.removeItem("chopdrop-commit-store");
        window.location.href = data.data.authorizationUrl;
      } else {
        setError(data.error || "Something went wrong");
      }
    } catch {
      setError("Network error. Check your connection.");
    }
    setLoading(false);
  }

  async function handlePay() {
    setError(null); setLoading(true); setConfirmOpen(false);
    saveCustomerProfile({ name: customerName.trim(), phone: customerPhone.trim(), email: "", deliveryAddress: deliveryAddress.trim(), preferredFulfillment: "DELIVERY", officeId, officeName, collectionPoint });
    try {
      const items = cart.items.map(i => ({ productId: i.dailyMenuId, name: i.name, quantity: i.quantity, price: i.price, imageUrl: i.imageUrl }));

      // ═══ Group buy checkout — route through group order API ═══
      if (groupBuyCtx) {
        const res = await fetch(`/api/group-orders/by-code/${groupBuyCtx.inviteCode}/checkout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        });
        const data = await res.json();
        if (!data.success) { setError(data.error || "Something went wrong"); setLoading(false); return; }
        if (data.data.authorizationUrl) {
          localStorage.setItem("chopdrop-clear-cart-on-success", "true");
          window.location.href = data.data.authorizationUrl;
        } else if (orderTotal === 0) {
          cart.clearCart();
          localStorage.removeItem("chopdrop-active-group-buy");
          window.location.href = "/orders";
        } else { setError("Payment failed. Try again."); setLoading(false); }
        return;
      }

      // ═══ Normal solo checkout ═══
      const primaryProductId = items[0].productId.replace("instant-", "");
      const payload: Record<string, unknown> = { items, deliveryOption: deliveryToggle, clientTotal: orderTotal };

      if (isGroupMode) {
        payload.groupDiscount = true;
        localStorage.setItem("chopdrop-pending-group", JSON.stringify({ productId: primaryProductId, minSize: 3, quantity: items[0].quantity }));
      }
      if (deliveryToggle === "delivery" && deliveryPref?.lat && deliveryPref?.lng) {
        payload.lat = deliveryPref.lat; payload.lng = deliveryPref.lng;
      } else if (deliveryToggle === "delivery") {
        try {
          const stored = localStorage.getItem("chopdrop-customer");
          if (stored) { const p = JSON.parse(stored); if (p.latitude && p.longitude) { payload.lat = p.latitude; payload.lng = p.longitude; } }
        } catch {}
      }
      const res = await fetch("/api/orders/instant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!data.success) { setError(data.error || "Something went wrong"); setLoading(false); return; }
      if (data.data.authorizationUrl) {
        localStorage.setItem("chopdrop-clear-cart-on-success", "true");
        window.location.href = data.data.authorizationUrl;
      } else if (orderTotal === 0) {
        cart.clearCart();
        window.location.href = `/order/confirmation/${data.data.orderCode || "success"}`;
      } else { setError("Payment failed. Try again."); setLoading(false); }
    } catch { setError("Network error. Check your connection and try again."); setLoading(false); }
  }

  function cleanName(name: string): string {
    return name.replace(/^(Small|Regular|Large|XL)\s*(VM\s*[-–]\s*)?/i, "");
  }

  return (
    <main className="flex-1 max-w-[428px] mx-auto w-full pb-48" style={{ background: "var(--bg)" }}>
      {/* Header */}
      <div className="px-5 pt-6 pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-[20px] font-extrabold tracking-[-0.02em]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>Checkout</h1>
          <p className="text-[12px] mt-0.5" style={{ color: "var(--text-muted)" }}>{portionCount} item{portionCount !== 1 ? "s" : ""} · {infoLoaded ? formatNaira(orderTotal) : "..."}</p>
        </div>
        <Link href="/home" className="text-[13px] font-bold" style={{ color: "var(--coral)" }}>+ Add more</Link>
      </div>

      {cart.items.length === 0 ? (
        <div className="flex flex-col items-center py-16 px-6">
          <div className="w-16 h-16 rounded-[16px] flex items-center justify-center mb-4" style={{ background: "var(--sand)" }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" strokeLinecap="round"><path d="M6 7h12l1 14H5L6 7Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg>
          </div>
          <h2 className="text-[18px] font-extrabold mb-1" style={{ color: "var(--text)" }}>Your plate is empty</h2>
          <p className="text-[14px] mb-6" style={{ color: "var(--text-muted)" }}>Browse meals and add something tasty</p>
          <Link href="/discover" className="h-[50px] px-6 rounded-[12px] text-[14px] font-bold text-white inline-flex items-center" style={{ background: "var(--coral)" }}>Browse deals</Link>
        </div>
      ) : (
        <div className="px-5 space-y-3">
          {/* ═══ ITEMS — grouped by restaurant ═══ */}
          {(() => {
            // Group items by restaurant
            const restaurants = new Map<string, typeof cart.items>();
            for (const item of cart.items) {
              const key = item.restaurantId || item.restaurantName || "Other";
              if (!restaurants.has(key)) restaurants.set(key, []);
              restaurants.get(key)!.push(item);
            }

            const packedIds = [...new Set(cart.items.filter(i => i.packId).map(i => i.packId!))];
            const unpackedItems = cart.items.filter(i => !i.packId);

            const renderItem = (item: typeof cart.items[0], showBorder: boolean) => (
              <div key={item.dailyMenuId} className={`flex items-center gap-3 py-3 ${showBorder ? "border-t" : ""}`} style={{ borderColor: "var(--border)" }}>
                <div className="w-10 h-10 rounded-[10px] overflow-hidden shrink-0" style={{ background: "var(--sand)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {item.imageUrl ? <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" /> : (
                    <div className="w-full h-full flex items-center justify-center">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5"><path d="M6 7h12l1 14H5L6 7Z" /></svg>
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-[13px] font-bold leading-tight" style={{ color: item.isPackItem ? "var(--text-secondary)" : "var(--text)" }}>{cleanName(item.name)}</h3>
                  {item.restaurantName && !item.isPackItem && <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>{item.restaurantName}</p>}
                  <span className="text-[13px] font-extrabold tabular-nums" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{formatNaira(item.price * item.quantity)}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" aria-label={item.quantity === 1 ? "Remove item" : "Decrease quantity"} onClick={() => cart.changeQuantity(item.dailyMenuId, -1)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center press-feedback"
                    style={{ background: "var(--sand)" }}>
                    {item.quantity === 1 ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14H6L5 6" /></svg>
                    ) : (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="M5 12h14" /></svg>
                    )}
                  </button>
                  <span key={item.quantity} className="text-[13px] font-bold tabular-nums w-5 text-center pop" style={{ color: "var(--text)" }}>{item.quantity}</span>
                  <button type="button" aria-label="Increase quantity" onClick={() => cart.addItem(item)}
                    className="w-10 h-10 rounded-[12px] flex items-center justify-center press-feedback" style={{ background: "var(--sand)" }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                  </button>
                </div>
              </div>
            );

            return (
              <>
                {packedIds.map((packId, packIdx) => {
                  const packItems = cart.items.filter(i => i.packId === packId && !i.isPackItem);
                  const packContainer = cart.items.find(i => i.packId === packId && i.isPackItem);
                  const packTotal = packItems.reduce((s, i) => s + i.price * i.quantity, 0) + (packContainer ? packContainer.price * packContainer.quantity : 0);
                  return (
                    <section key={packId} className="rounded-[16px] overflow-hidden" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                      <div className="px-4 py-2.5 flex items-center justify-between" style={{ background: "var(--sand)" }}>
                        <div className="flex items-center gap-2">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2" strokeLinecap="round"><path d="M6 7h12l1 14H5L6 7Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg>
                          <span className="text-[13px] font-bold" style={{ color: "var(--text)" }}>Pack {packIdx + 1}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-[13px] font-extrabold tabular-nums" style={{ color: "var(--text)" }}>{formatNaira(packTotal)}</span>
                          <button type="button" onClick={() => cart.removePack(packId)} className="text-[11px] font-bold press-feedback" style={{ color: "var(--coral)" }}>Remove</button>
                        </div>
                      </div>
                      <div className="px-4">
                        {packItems.map((item, idx) => renderItem(item, idx > 0))}
                        {packContainer && renderItem(packContainer, packItems.length > 0)}
                        {!packContainer && (
                          <div className="py-2.5 flex items-center gap-1.5" style={{ borderTop: packItems.length > 0 ? "1px solid var(--border)" : "none" }}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--coral)" strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>
                            <span className="text-[12px] font-semibold" style={{ color: "var(--coral)" }}>No pack selected. Add a pack size</span>
                          </div>
                        )}
                      </div>
                    </section>
                  );
                })}
                {/* Items grouped by restaurant */}
                {Array.from(restaurants.entries()).map(([restKey, restItems]) => {
                  const restUnpacked = restItems.filter(i => !i.packId);
                  if (restUnpacked.length === 0) return null;
                  const restName = restItems[0]?.restaurantName || restKey;
                  const restId = restItems[0]?.restaurantId || restKey;
                  const restSubtotal = restUnpacked.reduce((s, i) => s + i.price * i.quantity, 0);
                  const groupInfo = restaurantInfo[restId] || restaurantInfo[restName];
                  const chosenMode = cart.checkoutModes[restId] || cart.checkoutModes[restName] || "solo";
                  // Calculate tier-based discount for this group
                  let displayTiers = groupInfo?.groupTiers || [];
                  if (displayTiers.length === 0 && groupInfo?.groupDiscount) {
                    const maxD = groupInfo.groupDiscount;
                    displayTiers = [
                      { min: 3, discount: Math.round(maxD / 3) },
                      { min: 5, discount: Math.round(maxD * 2 / 3) },
                      { min: groupInfo.groupTarget || 10, discount: maxD },
                    ];
                  }
                  let tierDiscount = 0;
                  for (const t of displayTiers) { if (groupMemberCount >= t.min) tierDiscount = t.discount; }
                  const effectiveDiscount = tierDiscount;
                  const hasGroup = chosenMode === "group" && groupInfo && effectiveDiscount > 0;
                  return (
                    <section key={restKey} className="rounded-[16px] overflow-hidden" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                      <div className="px-4 pt-3 pb-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[14px] font-bold truncate" style={{ color: "var(--text)" }}>{restName}</span>
                          {hasGroup && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ml-2" style={{ background: "rgba(34,197,94,0.1)", color: "var(--emerald)" }}>
                              -{effectiveDiscount}%
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="px-4">
                        {restUnpacked.map((item, idx) => renderItem(item, idx > 0))}
                      </div>
                    </section>
                  );
                })}
              </>
            );
          })()}

          {/* ═══ NOT AUTHENTICATED ═══ */}
          {isAuthenticated === false && (
            <section className="rounded-[16px] p-6 text-center" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
              <h2 className="text-[17px] font-extrabold mb-1" style={{ color: "var(--text)" }}>Log in to checkout</h2>
              <p className="text-[14px] mb-5" style={{ color: "var(--text-secondary)" }}>Verify your phone to complete your order</p>
              <a href="/auth?returnTo=/cart" className="w-full h-[50px] rounded-[12px] text-[15px] font-bold text-white flex items-center justify-center" style={{ background: "var(--coral)" }}>
                Log in with phone number
              </a>
            </section>
          )}

          {/* ═══ CONTACT EDITING (shown when validation fails) ═══ */}
          {editContact && isAuthenticated && (
            <section className="rounded-[16px] p-4" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] mb-3" style={{ color: "var(--coral)" }}>Your details</p>
              <div className="space-y-3">
                <div>
                  <label htmlFor="cart-name" className="text-[12px] font-bold block mb-1" style={{ color: "var(--text)" }}>Name</label>
                  <input id="cart-name" type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Your name"
                    className="w-full h-[44px] px-3.5 rounded-[12px] text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                    style={{ background: "var(--sand)", color: "var(--text)", border: "1px solid var(--border)" }} />
                </div>
                <div>
                  <label htmlFor="cart-phone" className="text-[12px] font-bold block mb-1" style={{ color: "var(--text)" }}>Phone</label>
                  <input id="cart-phone" type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="08012345678" autoComplete="tel"
                    className="w-full h-[44px] px-3.5 rounded-[12px] text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                    style={{ background: "var(--sand)", color: "var(--text)", border: "1px solid var(--border)" }} />
                </div>
              </div>
            </section>
          )}

          {/* ═══ DELIVERY ═══ */}
          <section className="rounded-[16px] p-4" data-delivery-section style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
            {deliveryAddress.trim() ? (
              /* ── Address set — show as confirmed info ── */
              <>
                <div className="flex items-start gap-3">
                  <div className="w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: "var(--emerald-soft)" }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" strokeWidth="2" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold leading-snug" style={{ color: "var(--text)" }}>{deliveryAddress}</p>
                    <p className="text-[11px] mt-0.5" style={{ color: groupBuyCtx && deliveryFee === 0 ? "var(--emerald)" : "var(--text-muted)" }}>
                      {groupBuyCtx && deliveryFee === 0 ? "Free delivery \u2014 group address" : deliveryFee > 0 ? `Delivery fee: ${formatNaira(deliveryFee)}` : "Delivery"}
                    </p>
                  </div>
                  <button type="button" onClick={() => setDeliveryAddress("")} className="text-[12px] font-bold press-feedback shrink-0 mt-0.5" style={{ color: "var(--coral)" }}>
                    Change
                  </button>
                </div>
              </>
            ) : (
              /* ── No address — prompt to add one ── */
              <>
                <div className="flex items-center gap-1.5 mb-2.5">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>
                  <p className="text-[12px] font-bold" style={{ color: "var(--text-secondary)" }}>Where should we deliver?</p>
                </div>
                <input type="text" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Enter your delivery address"
                  aria-label="Delivery address" autoComplete="street-address"
                  className="w-full h-[44px] pl-3.5 pr-4 rounded-[12px] text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--coral)]"
                  style={{ background: "var(--sand)", color: "var(--text)" }} />
                <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>We need your address to calculate delivery</p>
              </>
            )}
          </section>

          {/* ═══ ORDER SUMMARY ═══ */}
          {!infoLoaded ? (
            <section className="rounded-[16px] p-4" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
              <div className="space-y-3">
                {[65, 50, 40, 45].map((w, i) => (
                  <div key={i} className="flex justify-between items-center">
                    <div className="h-4 rounded-lg" style={{ width: `${w}%`, background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i * 80}ms` }} />
                    <div className="h-4 rounded-lg w-[20%]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite", animationDelay: `${i * 80 + 40}ms` }} />
                  </div>
                ))}
                <div className="h-px" style={{ background: "var(--border)" }} />
                <div className="flex justify-between items-center">
                  <div className="h-5 rounded-lg w-[25%]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
                  <div className="h-6 rounded-lg w-[30%]" style={{ background: "var(--sand)", animation: "pulse 1.5s ease-in-out infinite" }} />
                </div>
              </div>
            </section>
          ) : (
          <section className="rounded-[16px] p-4" style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
            <div className="space-y-2.5 text-[13px]">
              <div className="flex justify-between items-center">
                <span className="font-medium" style={{ color: "var(--text-muted)" }}>Subtotal ({portionCount} {portionCount !== 1 ? "items" : "item"})</span>
                <span className="font-bold tabular-nums" style={{ color: "var(--text)" }}>{formatNaira(cart.subtotal)}</span>
              </div>
              {groupSavings > 0 && (
                <div className="flex justify-between items-center">
                  <span className="font-semibold" style={{ color: "var(--emerald)" }}>Group discount ({isGroupMode ? `${groupMemberCount} people` : ""})</span>
                  <span className="font-bold tabular-nums" style={{ color: "var(--emerald)" }}>&minus;{formatNaira(groupSavings)}</span>
                </div>
              )}
              <div className="flex justify-between items-start">
                <div>
                  <span className="font-medium" style={{ color: "var(--text-muted)" }}>Delivery</span>
                  {deliveryFee > 0 && isGroupMode && (
                    <p className="text-[10px] font-medium mt-0.5" style={{ color: "var(--emerald)" }}>Split between {groupMemberCount} people</p>
                  )}
                </div>
                <span className="font-bold tabular-nums" style={{ color: deliveryFee === 0 ? "var(--emerald)" : "var(--text)" }}>{deliveryFee === 0 ? "Free" : formatNaira(deliveryFee)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-medium" style={{ color: "var(--text-muted)" }}>Service fee</span>
                <span className="font-bold tabular-nums" style={{ color: "var(--text)" }}>{formatNaira(serviceFee)}</span>
              </div>
              {/* Pool savings callout */}
              {cart.items.some(item => {
                const key = item.realDailyMenuId || item.dailyMenuId;
                return poolData?.meals?.[key]?.savings > 0;
              }) && (() => {
                const totalSaved = cart.items.reduce((sum, item) => {
                  const key = item.realDailyMenuId || item.dailyMenuId;
                  const pool = poolData?.meals?.[key];
                  return sum + (pool ? pool.savings * item.quantity : 0);
                }, 0);
                return totalSaved > 0 ? (
                  <div className="flex items-center gap-2 p-3 rounded-[12px]" style={{ background: "var(--emerald-soft)" }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" strokeWidth="2.5" strokeLinecap="round"><path d="m5 12 4 4L19 6" /></svg>
                    <span className="text-[13px] font-bold" style={{ color: "var(--emerald)" }}>Saving {formatNaira(totalSaved)} with pool pricing</span>
                  </div>
                ) : null;
              })()}
              <div className="flex justify-between items-center pt-3 mt-1" style={{ borderTop: "1.5px solid var(--border)" }}>
                <span className="text-[14px] font-extrabold" style={{ color: "var(--text)" }}>Total</span>
                <span key={orderTotal} className="text-[22px] font-extrabold tabular-nums pop" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{formatNaira(orderTotal)}</span>
              </div>
            </div>
          </section>
          )}
        </div>
      )}

      {/* ═══ STICKY CTA ═══ */}
      {cart.items.length > 0 && (
        <div className="fixed bottom-[52px] left-0 right-0 z-40 px-5 py-4" style={{ background: "var(--bg)", borderTop: "1px solid var(--border)" }}>
          <div className="max-w-[428px] mx-auto">
            {orderingClosed ? (
              <div className="text-center">
                <p className="text-[13px] mb-3" style={{ color: "var(--text-muted)" }}>Orders open at 7:00 AM. Your cart is saved.</p>
                <Link href="/discover" className="w-full h-[50px] rounded-[12px] text-[14px] font-bold flex items-center justify-center" style={{ background: "var(--sand)", color: "var(--text)" }}>
                  Back to menu
                </Link>
              </div>
            ) : (
              <>
                {error && <div className="text-[12px] font-bold p-2.5 rounded-[10px] mb-2 text-center" style={{ background: "var(--coral-soft)", color: "var(--coral)" }}>{error}</div>}
                {commitStore ? (
                  /* Commitment mode — pay ₦1k to join group buy */
                  <button type="button"
                    onClick={() => {
                      if (isAuthenticated === false) { window.location.href = "/auth?returnTo=/cart"; return; }
                      handleCommit();
                    }}
                    disabled={loading}
                    className="w-full h-[50px] rounded-[12px] flex items-center justify-between px-5 text-[15px] font-bold text-white press-feedback disabled:opacity-50"
                    style={{ background: "var(--emerald)" }}>
                    <div>
                      <span className="block">{loading ? "Connecting\u2026" : "Pay \u20A61,000 commitment"}</span>
                      <span className="text-[10px] font-medium block opacity-70">{commitStore.minPeople} people = {commitStore.discount}% off</span>
                    </div>
                    <span className="font-extrabold tabular-nums text-[16px]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif" }}>{"\u20A6"}1,000</span>
                  </button>
                ) : (
                  /* Normal checkout */
                  <button type="button"
                    onClick={() => {
                      if (isAuthenticated === false) { window.location.href = "/auth?returnTo=/cart"; return; }
                      if (!validateBeforePay()) return;
                      setConfirmOpen(true);
                    }}
                    disabled={loading}
                    className="w-full h-[50px] rounded-[12px] flex items-center justify-between px-5 text-[15px] font-bold text-white press-feedback disabled:opacity-50"
                    style={{ background: isAuthenticated === false ? "var(--dark)" : "var(--coral)" }}>
                    <div>
                      <span className="block">{loading ? "Processing\u2026" : isAuthenticated === false ? "Log in to pay" : isGroupMode ? "Pay · Group order" : "Pay now"}</span>
                      {isGroupMode && totalSavings > 0 && <span className="text-[10px] font-medium block opacity-70">Saving {formatNaira(totalSavings)}</span>}
                    </div>
                    <span className="font-extrabold tabular-nums text-[16px]" style={{ fontFamily: "'Bricolage Grotesque', sans-serif" }}>{formatNaira(orderTotal)}</span>
                  </button>
                )}
                <div className="flex items-center justify-center gap-3 mt-2">
                  <div className="flex items-center gap-1">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" strokeWidth="2.5" strokeLinecap="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
                    <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Money-back guarantee</span>
                  </div>
                  <span className="text-[11px]" style={{ color: "var(--border)" }}>·</span>
                  <div className="flex items-center gap-1">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" strokeWidth="2.5" strokeLinecap="round"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                    <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Paystack secured</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ═══ PAYMENT CONFIRMATION SHEET ═══ */}
      {confirmOpen && (
        <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Confirm payment" onClick={() => setConfirmOpen(false)}>
          <div className="absolute inset-0 backdrop-enter" style={{ background: "rgba(0,0,0,0.4)" }} />
          <div className="absolute bottom-0 left-0 right-0 sheet-enter" onClick={(e) => e.stopPropagation()}>
            <div className="max-w-[428px] mx-auto rounded-t-[22px] px-5 pt-5 pb-8" style={{ background: "var(--card)" }}>
              <div className="w-10 h-1 rounded-full mx-auto mb-5" style={{ background: "var(--border)" }} />
              <h3 className="text-[18px] font-extrabold" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>Confirm your order</h3>

              <div className="mt-4 rounded-[12px] p-4" style={{ background: "var(--sand)" }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>Items</span>
                  <span className="text-[13px] font-bold" style={{ color: "var(--text)" }}>{portionCount} item{portionCount !== 1 ? "s" : ""}</span>
                </div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>Delivery</span>
                  <span className="text-[13px] font-bold" style={{ color: deliveryFee === 0 ? "var(--emerald)" : "var(--text)" }}>{deliveryFee === 0 ? "Pickup (free)" : formatNaira(deliveryFee)}</span>
                </div>
                <div className="h-px my-2" style={{ background: "var(--border)" }} />
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-extrabold" style={{ color: "var(--text)" }}>You pay</span>
                  <span className="text-[20px] font-extrabold tabular-nums" style={{ fontFamily: "'Bricolage Grotesque', sans-serif", color: "var(--text)" }}>{formatNaira(orderTotal)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-3">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--emerald)" strokeWidth="2" strokeLinecap="round" className="shrink-0"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
                <p className="text-[12px] font-bold" style={{ color: "var(--emerald)" }}>Secured by Paystack. Money-back guarantee.</p>
              </div>

              <button type="button" disabled={loading} onClick={handlePay}
                className="w-full h-[50px] rounded-[12px] flex items-center justify-center text-[15px] font-bold text-white press-feedback mt-5 disabled:opacity-50"
                style={{ background: "var(--coral)" }}>
                {loading ? "Processing\u2026" : `Pay ${formatNaira(orderTotal)}`}
              </button>
              <button type="button" onClick={() => setConfirmOpen(false)} className="w-full h-[44px] flex items-center justify-center text-[13px] font-bold press-feedback mt-2" style={{ color: "var(--text-muted)" }}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNav />
    </main>
  );
}
