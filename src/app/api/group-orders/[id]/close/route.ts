import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { refundTransaction } from "@/lib/paystack";
import { parseGroupTiers, getGroupDiscount } from "@/lib/group-tier-pricing";

/**
 * POST /api/group-orders/[id]/close
 *
 * Called when a client detects the timer has expired on an OPEN group order.
 * Closes the order if the tier is met (→ CLOSED, members can order).
 * Cancels and refunds if the tier is not met (→ CANCELLED).
 * Idempotent — safe to call multiple times.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const order = await prisma.groupOrder.findUnique({
    where: { id },
    include: {
      restaurant: { select: { groupTiers: true, groupTarget: true, groupDiscount: true } },
      members: { select: { id: true, commitmentPaid: true, commitmentRef: true } },
    },
  });

  if (!order) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

  // Already processed — idempotent
  if (order.status !== "OPEN") {
    return NextResponse.json({ success: true, data: { status: order.status, alreadyClosed: true } });
  }

  // Not yet expired
  if (new Date(order.deadline) > new Date()) {
    return NextResponse.json({ success: false, error: "Timer still running" }, { status: 400 });
  }

  const committedMembers = order.members.filter(m => m.commitmentPaid);
  const commitmentCount = committedMembers.length;

  const tiers = parseGroupTiers(order.restaurant?.groupTiers);
  const fallbackTier = order.restaurant ? [{ min: order.restaurant.groupTarget || 3, discount: order.restaurant.groupDiscount || 0 }] : [];
  const effectiveTiers = tiers.length > 0 ? tiers : fallbackTier;
  const { discount } = getGroupDiscount(effectiveTiers, commitmentCount);

  if (discount > 0) {
    // Tier met — close, members can now order
    await prisma.groupOrder.update({
      where: { id },
      data: { status: "CLOSED" },
    });

    return NextResponse.json({
      success: true,
      data: { status: "CLOSED", discount, commitmentCount },
    });
  }

  // Tier not met — cancel and refund commitments
  await prisma.groupOrder.update({
    where: { id },
    data: { status: "CANCELLED" },
  });

  let refunded = 0;
  for (const member of committedMembers) {
    if (member.commitmentRef) {
      try {
        await refundTransaction(member.commitmentRef);
        refunded++;
      } catch { /* log but don't block */ }
    }
  }

  return NextResponse.json({
    success: true,
    data: { status: "CANCELLED", discount: 0, commitmentCount, refunded },
  });
}
