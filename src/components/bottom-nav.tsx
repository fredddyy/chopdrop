"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/lib/cart";

function formatNaira(kobo: number): string { return "₦" + (kobo / 100).toLocaleString(); }

export function BottomNav() {
  const pathname = usePathname();
  const cart = useCart();

  const links = [
    { href: "/home", label: "Home", icon: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5", match: ["/home", "/menu", "/product"], count: 0 },
    { href: "/group/create", label: "Group", icon: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 7a4 4 0 100 8 4 4 0 000-8zM22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75", match: ["/group"], count: 0 },
    { href: "/orders", label: "Activity", icon: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2", count: 0 },
    { href: "/account", label: "Me", icon: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 3a4 4 0 100 8 4 4 0 000-8z", count: 0 },
  ];

  const isCartPage = pathname === "/cart";
  const isProductPage = pathname.startsWith("/product/");
  const isStorePage = pathname.startsWith("/store/");
  const isChopPage = pathname.startsWith("/chop/");
  const hideCartBar = isCartPage || isProductPage || isStorePage || isChopPage;

  return (
    <>
      {/* Floating cart bar — hidden on pages with their own sticky CTA */}
      {cart.totalItems > 0 && !hideCartBar && (
        <Link href="/cart" className="fixed bottom-[72px] left-4 right-4 z-50 md:hidden max-w-[480px] mx-auto sheet-enter">
          <div className="h-[48px] rounded-[12px] flex items-center justify-between px-5 press-feedback" style={{ background: "#1C1C1E" }}>
            <div className="flex items-center gap-2">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><path d="M6 7h12l1 14H5L6 7Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg>
              <span className="text-[13px] font-bold text-white">Checkout</span>
            </div>
            <div className="text-right">
              <span key={cart.totalItems} className="text-[14px] font-extrabold text-white tabular-nums pop" style={{ fontFamily: "'Bricolage Grotesque', sans-serif" }}>{formatNaira(cart.subtotal)}</span>
              <span className="text-[9px] font-medium text-white/60 block leading-none">{cart.totalItems} {cart.totalItems === 1 ? "item" : "items"}</span>
            </div>
          </div>
        </Link>
      )}
    <nav className="fixed bottom-0 left-0 right-0 z-50 md:hidden" style={{ background: "rgba(255,255,255,0.95)", backdropFilter: "blur(12px)", borderTop: "1px solid var(--border)" }}>
      <div className="max-w-lg mx-auto grid grid-cols-4 py-2 px-4">
        {links.map((link) => {
          const active = link.match
            ? link.match.some(m => pathname === m || pathname.startsWith(m + "/"))
            : pathname === link.href || pathname.startsWith(link.href + "/");
          return (
            <Link
              key={link.href}
              href={link.href}
              className="relative flex flex-col items-center gap-1 py-1 transition-colors"
              style={{ color: active ? "var(--text)" : "var(--text-muted)" }}
            >
              {active && (
                <span className="absolute -top-2 w-6 h-[2px] rounded-full" style={{ background: "var(--coral)" }} />
              )}
              <svg
                width="22" height="22" viewBox="0 0 24 24"
                fill={active ? "var(--coral)" : "none"}
                stroke={active ? "var(--coral)" : "currentColor"}
                strokeWidth={active ? "0" : "1.6"}
                strokeLinecap="round" strokeLinejoin="round"
                style={{ transition: "transform 150ms ease-out", transform: active ? "scale(1.1)" : "scale(1)" }}
              >
                <path d={link.icon} />
              </svg>
              <span className={`text-[11px] ${active ? "font-bold" : "font-medium"}`} style={{ transition: "color 150ms ease-out" }}>
                {link.label}
              </span>
              {link.count > 0 && (
                <span key={link.count} className="absolute -top-0.5 right-1/2 translate-x-4 min-w-[18px] h-[18px] text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 pop" style={{ background: "var(--coral)" }}>
                  {link.count}
                </span>
              )}
            </Link>
          );
        })}
      </div>
      <div className="h-[env(safe-area-inset-bottom)]" />
    </nav>
    </>
  );
}
