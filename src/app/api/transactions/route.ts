import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { z } from 'zod';

const querySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(50),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  direction: z.enum(['income', 'expense']).optional(),
  merchantId: z.string().optional(),
  categoryId: z.string().optional(),
  uncategorized: z.coerce.boolean().optional(),
  search: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const params = querySchema.parse(Object.fromEntries(searchParams));

    // Get user's account IDs
    const accounts = await prisma.account.findMany({
      where: { userId: user.id },
      select: { id: true },
    });
    const accountIds = accounts.map((a) => a.id);

    // Build where clause
    const where: Record<string, unknown> = {
      accountId: { in: accountIds },
    };

    if (params.startDate) {
      where.date = { ...((where.date as object) || {}), gte: new Date(params.startDate) };
    }
    if (params.endDate) {
      where.date = { ...((where.date as object) || {}), lte: new Date(params.endDate) };
    }
    if (params.direction) {
      where.direction = params.direction;
    }
    if (params.merchantId) {
      where.merchantId = params.merchantId;
    }
    if (params.categoryId) {
      where.categoryId = params.categoryId;
    }
    if (params.uncategorized) {
      where.categoryId = null;
    }
    if (params.search) {
      where.OR = [
        { rawDescription: { contains: params.search, mode: 'insensitive' } },
        { normalizedDescription: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        include: {
          merchant: { select: { id: true, name: true } },
          category: { select: { id: true, name: true, color: true } },
        },
        orderBy: { date: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.transaction.count({ where }),
    ]);

    return NextResponse.json({
      transactions: transactions.map((t) => ({
        ...t,
        amount: Number(t.amount),
      })),
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    });
  } catch (error) {
    console.error('Get transactions error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch transactions' },
      { status: 500 }
    );
  }
}

const updateSchema = z.object({
  merchantId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json({ error: 'Transaction ID required' }, { status: 400 });
    }

    const validated = updateSchema.parse(updates);

    // Verify ownership
    const transaction = await prisma.transaction.findFirst({
      where: {
        id,
        account: { userId: user.id },
      },
    });

    if (!transaction) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }

    const updated = await prisma.transaction.update({
      where: { id },
      data: validated,
      include: {
        merchant: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, color: true } },
      },
    });

    return NextResponse.json({
      transaction: {
        ...updated,
        amount: Number(updated.amount),
      },
    });
  } catch (error) {
    console.error('Update transaction error:', error);
    return NextResponse.json(
      { error: 'Failed to update transaction' },
      { status: 500 }
    );
  }
}
