import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentTier, getNextTier, getCurrentDiscount } from "@/lib/group-tiers";

// GET /api/group-orders/by-code/[code] — get group details by invite code
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  const group = await prisma.groupOrder.findUnique({
    where: { inviteCode: code },
    include: {
      restaurant: { select: { id: true, name: true, address: true, imageUrl: true, bannerUrl: true, groupDiscount: true } },
      coordinator: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
      members: {
        include: {
          user: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!group) {
    return NextResponse.json({ success: false, error: "Group not found" }, { status: 404 });
  }

  const paidCount = group.members.filter(m => m.paymentStatus === "PAID" || m.paymentStatus === "SUCCESS").length;
  const currentTier = getCurrentTier(paidCount);
  const nextTier = getNextTier(paidCount);
  const discount = getCurrentDiscount(paidCount);

  return NextResponse.json({
    success: true,
    data: {
      id: group.id,
      inviteCode: group.inviteCode,
      status: group.status,
      deadline: group.deadline,
      minSize: group.minSize,
      createdAt: group.createdAt,
      restaurant: group.restaurant,
      coordinator: {
        id: group.coordinator.id,
        name: `${group.coordinator.firstName || ""} ${group.coordinator.lastName || ""}`.trim(),
        avatarUrl: group.coordinator.avatarUrl,
      },
      members: group.members.map(m => ({
        id: m.id,
        userId: m.user.id,
        name: `${m.user.firstName || ""} ${m.user.lastName || ""}`.trim(),
        avatarUrl: m.user.avatarUrl,
        itemCount: Array.isArray(m.items) ? (m.items as unknown[]).length : 0,
        subtotal: m.subtotal,
        discountPct: m.discountPct,
        paymentStatus: m.paymentStatus,
        paidAt: m.paidAt,
      })),
      paidCount,
      totalMembers: group.members.length,
      currentDiscount: discount,
      currentTier: currentTier ? { min: currentTier.min, discount: currentTier.discount } : null,
      nextTier: nextTier ? { min: nextTier.min, discount: nextTier.discount, spotsNeeded: nextTier.min - paidCount } : null,
    },
  });
}
