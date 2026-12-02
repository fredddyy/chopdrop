import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";

// POST /api/group-orders/by-code/[code]/join — join a group order
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  const cookieStore = await cookies();
  const token = cookieStore.get("chopdrop-user-token")?.value;
  if (!token) return NextResponse.json({ success: false, error: "Log in to join a group" }, { status: 401 });
  const user = verifyToken(token);
  if (!user) return NextResponse.json({ success: false, error: "Log in to join a group" }, { status: 401 });

  const group = await prisma.groupOrder.findUnique({
    where: { inviteCode: code },
    include: { members: { select: { userId: true } } },
  });

  if (!group) {
    return NextResponse.json({ success: false, error: "Group not found" }, { status: 404 });
  }

  if (group.status !== "OPEN") {
    return NextResponse.json({ success: false, error: "This group is no longer accepting members" }, { status: 400 });
  }

  if (group.deadline < new Date()) {
    return NextResponse.json({ success: false, error: "This group has expired" }, { status: 400 });
  }

  // Check if already a member
  if (group.members.some(m => m.userId === user.id)) {
    return NextResponse.json({ success: true, data: { alreadyMember: true } });
  }

  await prisma.groupOrderMember.create({
    data: {
      groupOrderId: group.id,
      userId: user.id,
    },
  });

  return NextResponse.json({ success: true, data: { joined: true } });
}
