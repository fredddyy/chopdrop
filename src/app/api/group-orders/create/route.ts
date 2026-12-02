import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { nanoid } from "nanoid";
import { GROUP_WINDOW_MINS, GROUP_MIN_SIZE } from "@/lib/group-tiers";

// POST /api/group-orders/create — create a group order for a restaurant
export async function POST(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get("chopdrop-user-token")?.value;
  if (!token) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
  const user = verifyToken(token);
  if (!user) return NextResponse.json({ success: false, error: "Invalid token" }, { status: 401 });

  const body = await request.json();
  const { restaurantId } = body as { restaurantId: string };

  if (!restaurantId) {
    return NextResponse.json({ success: false, error: "restaurantId required" }, { status: 400 });
  }

  // Verify restaurant exists
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { id: true, name: true },
  });
  if (!restaurant) {
    return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  }

  // Check if user already has an active group for this restaurant
  const existingGroup = await prisma.groupOrder.findFirst({
    where: {
      coordinatorId: user.id,
      restaurantId,
      status: "OPEN",
      deadline: { gt: new Date() },
    },
  });
  if (existingGroup) {
    return NextResponse.json({
      success: true,
      data: { inviteCode: existingGroup.inviteCode, groupOrderId: existingGroup.id, deadline: existingGroup.deadline, existing: true },
    });
  }

  const inviteCode = nanoid(6).toUpperCase();
  const deadline = new Date(Date.now() + GROUP_WINDOW_MINS * 60 * 1000);

  const groupOrder = await prisma.groupOrder.create({
    data: {
      restaurantId,
      coordinatorId: user.id,
      inviteCode,
      deadline,
      minSize: GROUP_MIN_SIZE,
      status: "OPEN",
    },
  });

  // Add creator as first member
  await prisma.groupOrderMember.create({
    data: {
      groupOrderId: groupOrder.id,
      userId: user.id,
    },
  });

  return NextResponse.json({
    success: true,
    data: {
      inviteCode: groupOrder.inviteCode,
      groupOrderId: groupOrder.id,
      deadline: groupOrder.deadline,
      restaurantName: restaurant.name,
    },
  });
}
