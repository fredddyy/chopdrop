import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromCookie } from "@/lib/user-auth";
import { initializeTransaction } from "@/lib/paystack";
import { COMMITMENT_FEE, GROUP_WINDOW_MINS } from "@/lib/group-tiers";
import { nanoid } from "nanoid";

// POST /api/group-orders/commit
// Two modes:
//   { restaurantId, gangId } — Start a new group buy (creates GroupOrder + pays commitment)
//   { groupOrderId }         — Join an existing group buy (pays commitment)
export async function POST(request: NextRequest) {
  const user = await getUserFromCookie();
  if (!user) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const body = await request.json();
  const { restaurantId, gangId, groupOrderId } = body;

  const origin = request.headers.get("origin") || request.nextUrl.origin;

  // ═══ MODE 1: Start a new group buy ═══
  if (restaurantId) {
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, name: true },
    });
    if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });

    // Prevent duplicate active group buys for same restaurant in same gang
    if (gangId) {
      const existing = await prisma.groupOrder.findFirst({
        where: { gangId, restaurantId, status: "OPEN", deadline: { gt: new Date() } },
      });
      if (existing) {
        return NextResponse.json({ success: false, error: "There's already an active group buy at this restaurant" }, { status: 400 });
      }
    }

    const inviteCode = nanoid(6).toUpperCase();
    const deadline = new Date(Date.now() + GROUP_WINDOW_MINS * 60 * 1000);
    const commitRef = `commit_${inviteCode}_${user.id.slice(0, 6)}_${Date.now()}`;

    // Create group order + member in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const groupOrder = await tx.groupOrder.create({
        data: {
          restaurantId,
          coordinatorId: user.id,
          gangId: gangId || null,
          inviteCode,
          deadline,
          minSize: 3,
          status: "OPEN",
        },
      });

      await tx.groupOrderMember.create({
        data: {
          groupOrderId: groupOrder.id,
          userId: user.id,
          commitmentRef: commitRef,
        },
      });

      return groupOrder;
    });

    // Initialize Paystack payment for commitment fee
    const callbackUrl = gangId
      ? `${origin}/group/gang/${gangId}?commitment_ref=${commitRef}`
      : `${origin}/group/${result.inviteCode}?commitment_ref=${commitRef}`;

    const paystack = await initializeTransaction({
      email: user.email,
      amount: COMMITMENT_FEE,
      reference: commitRef,
      callbackUrl,
    });

    return NextResponse.json({
      success: true,
      data: {
        groupOrderId: result.id,
        inviteCode: result.inviteCode,
        authorizationUrl: paystack.data.authorization_url,
        reference: commitRef,
      },
    });
  }

  // ═══ MODE 2: Join an existing group buy ═══
  if (groupOrderId) {
    const groupOrder = await prisma.groupOrder.findUnique({
      where: { id: groupOrderId },
      include: { gang: { select: { id: true } } },
    });

    if (!groupOrder) return NextResponse.json({ success: false, error: "Group buy not found" }, { status: 404 });
    if (groupOrder.status !== "OPEN") return NextResponse.json({ success: false, error: "This group buy is no longer open" }, { status: 400 });
    if (new Date(groupOrder.deadline) <= new Date()) return NextResponse.json({ success: false, error: "This group buy has expired" }, { status: 400 });

    // Find or create member
    let member = await prisma.groupOrderMember.findUnique({
      where: { groupOrderId_userId: { groupOrderId, userId: user.id } },
    });

    if (member?.commitmentPaid) {
      return NextResponse.json({ success: false, error: "You've already committed to this group buy" }, { status: 400 });
    }

    const commitRef = `commit_${groupOrder.inviteCode}_${user.id.slice(0, 6)}_${Date.now()}`;

    if (!member) {
      member = await prisma.groupOrderMember.create({
        data: { groupOrderId, userId: user.id, commitmentRef: commitRef },
      });
    } else {
      await prisma.groupOrderMember.update({
        where: { id: member.id },
        data: { commitmentRef: commitRef },
      });
    }

    const gangId2 = groupOrder.gang?.id;
    const callbackUrl = gangId2
      ? `${origin}/group/gang/${gangId2}?commitment_ref=${commitRef}`
      : `${origin}/group/${groupOrder.inviteCode}?commitment_ref=${commitRef}`;

    const paystack = await initializeTransaction({
      email: user.email,
      amount: COMMITMENT_FEE,
      reference: commitRef,
      callbackUrl,
    });

    return NextResponse.json({
      success: true,
      data: {
        groupOrderId: groupOrder.id,
        authorizationUrl: paystack.data.authorization_url,
        reference: commitRef,
      },
    });
  }

  return NextResponse.json({ success: false, error: "Provide restaurantId (to start) or groupOrderId (to join)" }, { status: 400 });
}
