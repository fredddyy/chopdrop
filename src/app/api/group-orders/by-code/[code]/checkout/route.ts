import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { initializeTransaction } from "@/lib/paystack";
import { getCurrentDiscount, getCurrentTier, getRetroactiveCredit, getCreatorCashback } from "@/lib/group-tiers";

// POST /api/group-orders/by-code/[code]/checkout — pay for member's items
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  const cookieStore = await cookies();
  const token = cookieStore.get("chopdrop-user-token")?.value;
  if (!token) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
  const user = verifyToken(token);
  if (!user) return NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 });

  const body = await request.json();
  const { items } = body as { items: Array<{ productId: string; name: string; quantity: number; price: number; imageUrl?: string | null }> };

  if (!items || items.length === 0) {
    return NextResponse.json({ success: false, error: "No items" }, { status: 400 });
  }

  const group = await prisma.groupOrder.findUnique({
    where: { inviteCode: code },
    include: {
      members: { select: { id: true, userId: true, paymentStatus: true, commitmentPaid: true, subtotal: true, discountPct: true } },
      restaurant: { select: { name: true } },
    },
  });

  if (!group) return NextResponse.json({ success: false, error: "Group not found" }, { status: 404 });
  // CLOSED = timer expired, tier met, members can now order
  // OPEN = timer still running (commitments only, no food orders yet)
  if (group.status === "OPEN") return NextResponse.json({ success: false, error: "Timer is still running. Wait for it to end before ordering." }, { status: 400 });
  if (group.status !== "CLOSED") return NextResponse.json({ success: false, error: "This group buy is no longer accepting orders" }, { status: 400 });

  const member = group.members.find(m => m.userId === user.id);
  if (!member) return NextResponse.json({ success: false, error: "You're not in this group. Join first." }, { status: 400 });
  if (!member.commitmentPaid) return NextResponse.json({ success: false, error: "Pay the \u20A61,000 commitment fee first" }, { status: 400 });
  if (member.paymentStatus === "PAID" || member.paymentStatus === "SUCCESS") {
    return NextResponse.json({ success: false, error: "You already paid for this group order" }, { status: 400 });
  }

  // Calculate totals — commitment fee credited toward order
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const commitmentCount = group.members.filter(m => m.commitmentPaid).length;
  const currentDiscount = getCurrentDiscount(commitmentCount);
  const discountedTotal = Math.round(subtotal * (1 - currentDiscount / 100));
  const serviceFee = 10000; // ₦100
  const commitmentCredit = 100000; // ₦1,000 already paid
  const payAmount = Math.max(0, discountedTotal + serviceFee - commitmentCredit);

  // Save items on the member record
  const reference = `group_${group.inviteCode}_${user.id.slice(0, 6)}_${Date.now()}`;
  await prisma.groupOrderMember.update({
    where: { id: member.id },
    data: {
      items: JSON.parse(JSON.stringify(items)),
      subtotal,
      discountPct: currentDiscount,
      paymentRef: reference,
    },
  });

  // Get user email for Paystack
  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { email: true, phone: true } });
  const email = dbUser?.email || `${dbUser?.phone || "user"}@chopdrop.ng`;

  const origin = request.headers.get("origin") || "https://chopdrop-app.vercel.app";
  const callbackUrl = `${origin}/group/${code}`;

  const paystack = await initializeTransaction({
    email,
    amount: payAmount,
    reference,
    callbackUrl,
  });

  if (!paystack?.data?.authorization_url) {
    return NextResponse.json({ success: false, error: "Payment initialization failed" }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    data: {
      authorizationUrl: paystack.data.authorization_url,
      reference,
      amount: payAmount,
      discount: currentDiscount,
      subtotal,
    },
  });
}

// Handle payment return — called when page detects ?reference= param
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  const cookieStore = await cookies();
  const token = cookieStore.get("chopdrop-user-token")?.value;
  if (!token) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
  const user = verifyToken(token);
  if (!user) return NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 });

  const group = await prisma.groupOrder.findUnique({
    where: { inviteCode: code },
    include: {
      members: { select: { id: true, userId: true, paymentStatus: true, commitmentPaid: true, subtotal: true, discountPct: true } },
    },
  });

  if (!group) return NextResponse.json({ success: false, error: "Group not found" }, { status: 404 });

  const member = group.members.find(m => m.userId === user.id);
  if (!member) return NextResponse.json({ success: false, error: "Not a member" }, { status: 400 });

  // Mark as paid
  await prisma.groupOrderMember.update({
    where: { id: member.id },
    data: { paymentStatus: "PAID", paidAt: new Date() },
  });

  // Check new tier
  const newPaidCount = group.members.filter(m => m.paymentStatus === "PAID" || m.paymentStatus === "SUCCESS").length + 1;
  const newDiscount = getCurrentDiscount(newPaidCount);
  const oldDiscount = getCurrentDiscount(newPaidCount - 1);

  // Retroactive credits if tier upgraded
  if (newDiscount > oldDiscount) {
    const paidMembers = group.members.filter(m => (m.paymentStatus === "PAID" || m.paymentStatus === "SUCCESS") && m.userId !== user.id);
    for (const pm of paidMembers) {
      const credit = getRetroactiveCredit(pm.subtotal, pm.discountPct, newDiscount);
      if (credit > 0) {
        try {
          await prisma.creditWallet.upsert({
            where: { userId: pm.userId },
            update: { balance: { increment: credit } },
            create: { userId: pm.userId, balance: credit },
          });
          const wallet = await prisma.creditWallet.findUnique({ where: { userId: pm.userId } });
          if (wallet) {
            await prisma.creditTransaction.create({
              data: { walletId: wallet.id, amount: credit, type: "CREDIT", description: `Group tier upgrade ${oldDiscount}%→${newDiscount}% for group ${code}` },
            });
          }
          // Update their discount record
          await prisma.groupOrderMember.update({
            where: { id: pm.id },
            data: { discountPct: newDiscount },
          });
        } catch {}
      }
    }

    // Creator cashback
    const previousCashback = oldDiscount > 0 ? (getCurrentTier(newPaidCount - 1)?.cashback || 0) : 0;
    const newCashback = getCreatorCashback(newPaidCount, previousCashback);
    if (newCashback > 0) {
      try {
        await prisma.creditWallet.upsert({
          where: { userId: group.coordinatorId },
          update: { balance: { increment: newCashback } },
          create: { userId: group.coordinatorId, balance: newCashback },
        });
        const wallet = await prisma.creditWallet.findUnique({ where: { userId: group.coordinatorId } });
        if (wallet) {
          await prisma.creditTransaction.create({
            data: { walletId: wallet.id, amount: newCashback, type: "CREDIT", description: `Creator cashback for group ${code} reaching ${newDiscount}% tier` },
          });
        }
      } catch {}
    }
  }

  return NextResponse.json({
    success: true,
    data: { paid: true, newPaidCount, currentDiscount: newDiscount, tierUpgraded: newDiscount > oldDiscount },
  });
}
