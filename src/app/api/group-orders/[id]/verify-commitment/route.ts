import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyTransaction } from "@/lib/paystack";
import { COMMITMENT_FEE } from "@/lib/group-tiers";

// GET /api/group-orders/[id]/verify-commitment?reference=commit_xxx
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const reference = request.nextUrl.searchParams.get("reference");

  if (!reference) {
    return NextResponse.json({ success: false, error: "reference is required" }, { status: 400 });
  }

  const member = await prisma.groupOrderMember.findFirst({
    where: { groupOrderId: id, commitmentRef: reference },
  });

  if (!member) {
    return NextResponse.json({ success: false, error: "Commitment not found" }, { status: 404 });
  }

  // Already verified — idempotent
  if (member.commitmentPaid) {
    return NextResponse.json({ success: true, data: { alreadyPaid: true } });
  }

  // Verify with Paystack
  const verification = await verifyTransaction(reference);
  if (verification.data.status !== "success") {
    return NextResponse.json({ success: false, error: "Payment not confirmed" }, { status: 400 });
  }

  if (verification.data.amount !== COMMITMENT_FEE) {
    return NextResponse.json({ success: false, error: "Amount mismatch" }, { status: 400 });
  }

  await prisma.groupOrderMember.update({
    where: { id: member.id },
    data: { commitmentPaid: true },
  });

  return NextResponse.json({ success: true, data: { commitmentPaid: true } });
}
