import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { normalizeDescription } from '@/lib/utils';
import { merchantSchema } from '@/lib/validations';
import { z } from 'zod';

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';

    const where = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' as const } },
            { normalizedName: { contains: search.toLowerCase() } },
          ],
        }
      : {};

    const merchants = await prisma.merchant.findMany({
      where,
      include: {
        defaultCategory: { select: { id: true, name: true, color: true } },
        _count: { select: { transactions: true, aliases: true } },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ merchants });
  } catch (error) {
    console.error('Get merchants error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch merchants' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = merchantSchema.parse(body);

    const normalizedName = normalizeDescription(validated.name);

    // Check for duplicate
    const existing = await prisma.merchant.findFirst({
      where: {
        OR: [
          { name: validated.name },
          { normalizedName },
        ],
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'A merchant with this name already exists' },
        { status: 409 }
      );
    }

    const merchant = await prisma.merchant.create({
      data: {
        name: validated.name,
        normalizedName,
        defaultCategoryId: validated.defaultCategoryId || null,
        isSubscription: validated.isSubscription || false,
      },
      include: {
        defaultCategory: { select: { id: true, name: true, color: true } },
      },
    });

    return NextResponse.json({ merchant });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      );
    }
    console.error('Create merchant error:', error);
    return NextResponse.json(
      { error: 'Failed to create merchant' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json({ error: 'Merchant ID required' }, { status: 400 });
    }

    const validated = merchantSchema.partial().parse(updates);

    const updateData: Record<string, unknown> = {};
    
    if (validated.name) {
      updateData.name = validated.name;
      updateData.normalizedName = normalizeDescription(validated.name);
    }
    if (validated.defaultCategoryId !== undefined) {
      updateData.defaultCategoryId = validated.defaultCategoryId || null;
    }
    if (validated.isSubscription !== undefined) {
      updateData.isSubscription = validated.isSubscription;
    }

    const merchant = await prisma.merchant.update({
      where: { id },
      data: updateData,
      include: {
        defaultCategory: { select: { id: true, name: true, color: true } },
        _count: { select: { transactions: true, aliases: true } },
      },
    });

    return NextResponse.json({ merchant });
  } catch (error) {
    console.error('Update merchant error:', error);
    return NextResponse.json(
      { error: 'Failed to update merchant' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Merchant ID required' }, { status: 400 });
    }

    await prisma.merchant.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete merchant error:', error);
    return NextResponse.json(
      { error: 'Failed to delete merchant' },
      { status: 500 }
    );
  }
}
