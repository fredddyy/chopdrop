import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { refundTransaction } from "@/lib/paystack";
import { parseGroupTiers, getGroupDiscount } from "@/lib/group-tier-pricing";

/**
 * GET /api/cron/close-group-buys
 *
 * Runs periodically to close expired group buys.
 * For each OPEN group order past its deadline:
 *
 * 1. Count commitments (commitmentPaid = true)
 * 2. Look up store's tier config
 * 3. If tier met (discount > 0):
 *    → Set status to CLOSED (members can now order at discount)
 * 4. If tier NOT met (discount = 0):
 *    → Set status to EXPIRED
 *    → Refund all commitment fees via Paystack
 */
export async function GET() {
  try {
    const now = new Date();

    const orders = await prisma.groupOrder.findMany({
      where: {
        status: "OPEN",
        deadline: { lt: now },
      },
      include: {
        restaurant: { select: { name: true, groupTiers: true, groupTarget: true, groupDiscount: true } },
        members: {
          select: { id: true, userId: true, commitmentPaid: true, commitmentRef: true },
        },
      },
    });

    if (orders.length === 0) {
      return NextResponse.json({ success: true, message: "No expired group buys", closed: 0, expired: 0 });
    }

    let closed = 0;
    let expired = 0;
    let refunded = 0;
    const errors: string[] = [];

    for (const order of orders) {
      const committedMembers = order.members.filter(m => m.commitmentPaid);
      const commitmentCount = committedMembers.length;

      // Check if any tier is met
      const tiers = parseGroupTiers(order.restaurant?.groupTiers);
      const fallbackTier = order.restaurant ? [{ min: order.restaurant.groupTarget || 3, discount: order.restaurant.groupDiscount || 0 }] : [];
      const effectiveTiers = tiers.length > 0 ? tiers : fallbackTier;
      const { discount } = getGroupDiscount(effectiveTiers, commitmentCount);

      if (discount > 0) {
        // Tier met — close the order, members can now place food orders
        await prisma.groupOrder.update({
          where: { id: order.id },
          data: { status: "CLOSED" },
        });
        closed++;
      } else {
        // Tier not met — expire and refund all commitment fees
        await prisma.groupOrder.update({
          where: { id: order.id },
          data: { status: "CANCELLED" },
        });

        // Refund each committed member's ₦1k
        for (const member of committedMembers) {
          if (member.commitmentRef) {
            try {
              await refundTransaction(member.commitmentRef);
              refunded++;
            } catch (err) {
              errors.push(`Refund failed for member ${member.id}: ${String(err)}`);
            }
          }
        }
        expired++;
      }
    }

    return NextResponse.json({
      success: true,
      message: `Closed ${closed}, expired ${expired}, refunded ${refunded} commitments`,
      closed,
      expired,
      refunded,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
