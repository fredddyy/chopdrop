import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUserFromCookie } from "@/lib/user-auth";
import { initializeTransaction } from "@/lib/paystack";
import { COMMITMENT_FEE, GROUP_WINDOW_MINS } from "@/lib/group-tiers";
import { nanoid } from "nanoid";

// POST /api/group-orders/commit
// Mode 1: { gangId, deliveryAddress? } — Start a new group buy for the gang
// Mode 2: { groupOrderId }             — Commit to an existing group buy
export async function POST(request: NextRequest) {
  const user = await getUserFromCookie();
  if (!user) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const body = await request.json();
  const { gangId, groupOrderId, restaurantId, deliveryAddress, returnTo } = body;

  const origin = request.headers.get("origin") || request.nextUrl.origin;

  // ═══ MODE 1: Start a new group buy at a specific store ═══
  if (gangId && restaurantId && !groupOrderId) {
    // Verify restaurant exists
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, name: true, groupWindowMins: true },
    });
    if (!restaurant) return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });

    // Verify gang exists and user is a member
    const membership = await prisma.gangMember.findUnique({
      where: { gangId_userId: { gangId, userId: user.id } },
      include: { gang: { select: { id: true, name: true, deliveryAddress: true } } },
    });
    if (!membership) return NextResponse.json({ success: false, error: "You're not in this group" }, { status: 403 });

    // Prevent duplicate active group buys at the same store in same gang
    const existing = await prisma.groupOrder.findFirst({
      where: { gangId, restaurantId, status: "OPEN", deadline: { gt: new Date() } },
    });
    if (existing) {
      return NextResponse.json({ success: false, error: "There's already an active group buy at this store" }, { status: 400 });
    }

    const inviteCode = nanoid(6).toUpperCase();
    const windowMins = restaurant.groupWindowMins || GROUP_WINDOW_MINS;
    const deadline = new Date(Date.now() + windowMins * 60 * 1000);
    const commitRef = `commit_${inviteCode}_${user.id.slice(0, 6)}_${Date.now()}`;

    const address = deliveryAddress || membership.gang.deliveryAddress || "";

    const result = await prisma.$transaction(async (tx) => {
      const groupOrder = await tx.groupOrder.create({
        data: {
          restaurantId,
          coordinatorId: user.id,
          gangId,
          inviteCode,
          deliveryAddress: address,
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

    const callbackUrl = `${origin}/group/gang/${gangId}?commitment_ref=${commitRef}`;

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

  // ═══ MODE 2: Start a store-level group buy (no gang needed) ═══
  if (restaurantId && !gangId && !groupOrderId) {
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, name: true, groupWindowMins: true },
    });
    if (!restaurant) return NextResponse.json({ success: false, error: "Store not found" }, { status: 404 });

    // Check if there's already an active group buy at this store (join it instead)
    const existing = await prisma.groupOrder.findFirst({
      where: { restaurantId, status: "OPEN", deadline: { gt: new Date() } },
    });
    if (existing) {
      // Auto-join the existing one
      let member = await prisma.groupOrderMember.findUnique({
        where: { groupOrderId_userId: { groupOrderId: existing.id, userId: user.id } },
      });
      if (member?.commitmentPaid) {
        return NextResponse.json({ success: false, error: "You've already committed to this store's group buy" }, { status: 400 });
      }
      const commitRef = `commit_${existing.inviteCode}_${user.id.slice(0, 6)}_${Date.now()}`;
      if (!member) {
        member = await prisma.groupOrderMember.create({
          data: { groupOrderId: existing.id, userId: user.id, commitmentRef: commitRef },
        });
      } else {
        await prisma.groupOrderMember.update({
          where: { id: member.id },
          data: { commitmentRef: commitRef },
        });
      }
      const callbackUrl = returnTo ? `${origin}${returnTo}?commitment_ref=${commitRef}` : `${origin}/store/${restaurantId}?commitment_ref=${commitRef}`;
      const paystack = await initializeTransaction({
        email: user.email, amount: COMMITMENT_FEE, reference: commitRef, callbackUrl,
      });
      return NextResponse.json({
        success: true,
        data: { groupOrderId: existing.id, authorizationUrl: paystack.data.authorization_url, reference: commitRef },
      });
    }

    // No active buy — create a new store-level group buy
    const inviteCode = nanoid(6).toUpperCase();
    const windowMins = restaurant.groupWindowMins || GROUP_WINDOW_MINS;
    const deadline = new Date(Date.now() + windowMins * 60 * 1000);
    const commitRef = `commit_${inviteCode}_${user.id.slice(0, 6)}_${Date.now()}`;

    const result = await prisma.$transaction(async (tx) => {
      const groupOrder = await tx.groupOrder.create({
        data: {
          restaurantId,
          coordinatorId: user.id,
          inviteCode,
          deadline,
          minSize: 3,
          status: "OPEN",
        },
      });
      await tx.groupOrderMember.create({
        data: { groupOrderId: groupOrder.id, userId: user.id, commitmentRef: commitRef },
      });
      return groupOrder;
    });

    const callbackUrl = `${origin}/store/${restaurantId}?commitment_ref=${commitRef}`;
    const paystack = await initializeTransaction({
      email: user.email, amount: COMMITMENT_FEE, reference: commitRef, callbackUrl,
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

  // ═══ MODE 3: Commit to an existing group buy by ID ═══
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

  return NextResponse.json({ success: false, error: "Provide restaurantId (to start/join a store buy), gangId + restaurantId (gang buy), or groupOrderId (join existing)" }, { status: 400 });
}
