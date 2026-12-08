import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();

  const data: Record<string, unknown> = {};

  if (body.name !== undefined) data.name = body.name;
  if (body.address !== undefined) data.address = body.address;
  if (body.phone !== undefined) data.phone = body.phone;
  if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl;
  if (body.bannerUrl !== undefined) data.bannerUrl = body.bannerUrl;
  if (body.sortOrder !== undefined) data.sortOrder = body.sortOrder;
  if (body.isActive !== undefined) data.isActive = body.isActive;
  if (body.latitude !== undefined) data.latitude = body.latitude;
  if (body.longitude !== undefined) data.longitude = body.longitude;
  if (body.groupTiers !== undefined) data.groupTiers = body.groupTiers;
  if (body.groupDiscount !== undefined) data.groupDiscount = body.groupDiscount;
  if (body.groupTarget !== undefined) data.groupTarget = body.groupTarget;
  if (body.groupWindowMins !== undefined) data.groupWindowMins = body.groupWindowMins;
  if (body.deliveryFee !== undefined) data.deliveryFee = body.deliveryFee;
  if (body.freeDeliveryMin !== undefined) data.freeDeliveryMin = body.freeDeliveryMin;

  const restaurant = await prisma.restaurant.update({
    where: { id },
    data,
  });

  return NextResponse.json({ success: true, data: restaurant });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  await prisma.restaurant.update({
    where: { id },
    data: { isActive: false },
  });

  return NextResponse.json({ success: true });
}
