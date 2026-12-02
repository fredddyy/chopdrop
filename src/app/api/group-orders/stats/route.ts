import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromCookie } from "@/lib/user-auth";

// GET /api/group-orders/stats — user's group order savings & earnings
export async function GET() {
  const user = await getUserFromCookie();
  if (!user) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  // All memberships where user actually paid
  const memberships = await prisma.groupOrderMember.findMany({
    where: { userId: user.id, paymentStatus: "SUCCESS" },
    select: { subtotal: true, discountPct: true, groupOrderId: true },
  });

  // Calculate total savings: for each order, savings = subtotal * discountPct / (100 - discountPct)
  // Because subtotal is already the discounted amount paid, the original would be subtotal / (1 - discount/100)
  let totalSaved = 0;
  let totalSpent = 0;
  let ordersCount = memberships.length;

  for (const m of memberships) {
    if (m.discountPct > 0 && m.subtotal > 0) {
      const originalPrice = Math.round(m.subtotal / (1 - m.discountPct / 100));
      totalSaved += originalPrice - m.subtotal;
    }
    totalSpent += m.subtotal;
  }

  // Creator cashback: count group orders where user is coordinator and had successful members
  const createdOrders = await prisma.groupOrder.findMany({
    where: { coordinatorId: user.id },
    select: {
      id: true,
      members: {
        where: { paymentStatus: "SUCCESS" },
        select: { id: true },
      },
    },
  });

  const groupsCreated = createdOrders.length;
  const totalCommitments = createdOrders.reduce((sum, o) => sum + o.members.length, 0);

  return NextResponse.json({
    success: true,
    data: {
      totalSaved,       // kobo — total discount savings
      totalSpent,       // kobo — total paid across all group orders
      ordersCount,      // number of group orders participated in
      groupsCreated,    // number of group orders coordinated
      totalCommitments, // total members across groups they created
    },
  });
}
