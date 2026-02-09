import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { normalizeDescription } from '@/lib/utils';
import { z } from 'zod';

const aliasSchema = z.object({
  merchantId: z.string().min(1, 'Merchant ID is required'),
  rawDescription: z.string().min(1, 'Description is required'),
  applyToExisting: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = aliasSchema.parse(body);

    const normalizedDesc = normalizeDescription(validated.rawDescription);

    // Check if alias already exists
    const existing = await prisma.merchantAlias.findUnique({
      where: { rawDescription: validated.rawDescription },
    });

    if (existing) {
      // Update existing alias to new merchant
      const alias = await prisma.merchantAlias.update({
        where: { id: existing.id },
        data: { merchantId: validated.merchantId },
        include: { merchant: { select: { id: true, name: true } } },
      });

      // Update existing transactions if requested
      if (validated.applyToExisting) {
        await prisma.transaction.updateMany({
          where: { rawDescription: validated.rawDescription },
          data: { merchantId: validated.merchantId },
        });
      }

      return NextResponse.json({ alias, updated: true });
    }

    // Create new alias
    const alias = await prisma.merchantAlias.create({
      data: {
        merchantId: validated.merchantId,
        rawDescription: validated.rawDescription,
        normalizedDescription: normalizedDesc,
      },
      include: { merchant: { select: { id: true, name: true } } },
    });

    // Apply to existing transactions with matching description
    if (validated.applyToExisting !== false) {
      const result = await prisma.transaction.updateMany({
        where: { rawDescription: validated.rawDescription },
        data: { merchantId: validated.merchantId },
      });

      return NextResponse.json({ 
        alias, 
        created: true,
        transactionsUpdated: result.count,
      });
    }

    return NextResponse.json({ alias, created: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      );
    }
    console.error('Create alias error:', error);
    return NextResponse.json(
      { error: 'Failed to create alias' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const merchantId = searchParams.get('merchantId');

    const where = merchantId ? { merchantId } : {};

    const aliases = await prisma.merchantAlias.findMany({
      where,
      include: {
        merchant: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ aliases });
  } catch (error) {
    console.error('Get aliases error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch aliases' },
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
      return NextResponse.json({ error: 'Alias ID required' }, { status: 400 });
    }

    await prisma.merchantAlias.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete alias error:', error);
    return NextResponse.json(
      { error: 'Failed to delete alias' },
      { status: 500 }
    );
  }
}
