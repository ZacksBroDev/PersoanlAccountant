import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { z } from 'zod';

const budgetSchema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Month must be in YYYY-MM format'),
  plannedAmount: z.number().positive('Amount must be positive'),
  notes: z.string().max(500).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month'); // YYYY-MM format
    const categoryId = searchParams.get('categoryId');

    const where: Record<string, unknown> = {};

    if (month) {
      where.month = new Date(month + '-01');
    }
    if (categoryId) {
      where.categoryId = categoryId;
    }

    const budgets = await prisma.budget.findMany({
      where,
      include: {
        category: {
          select: { id: true, name: true, color: true, isIncome: true },
        },
      },
      orderBy: [{ month: 'desc' }, { category: { name: 'asc' } }],
    });

    return NextResponse.json({
      budgets: budgets.map((b) => ({
        ...b,
        plannedAmount: Number(b.plannedAmount),
        month: b.month.toISOString().slice(0, 7), // Return as YYYY-MM
      })),
    });
  } catch (error) {
    console.error('Get budgets error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch budgets' },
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
    const validated = budgetSchema.parse(body);

    const monthDate = new Date(validated.month + '-01');

    // Upsert budget
    const budget = await prisma.budget.upsert({
      where: {
        categoryId_month: {
          categoryId: validated.categoryId,
          month: monthDate,
        },
      },
      create: {
        categoryId: validated.categoryId,
        month: monthDate,
        plannedAmount: validated.plannedAmount,
        notes: validated.notes || null,
      },
      update: {
        plannedAmount: validated.plannedAmount,
        notes: validated.notes || null,
      },
      include: {
        category: {
          select: { id: true, name: true, color: true, isIncome: true },
        },
      },
    });

    return NextResponse.json({
      budget: {
        ...budget,
        plannedAmount: Number(budget.plannedAmount),
        month: budget.month.toISOString().slice(0, 7),
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      );
    }
    console.error('Create budget error:', error);
    return NextResponse.json(
      { error: 'Failed to create budget' },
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
      return NextResponse.json({ error: 'Budget ID required' }, { status: 400 });
    }

    await prisma.budget.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete budget error:', error);
    return NextResponse.json(
      { error: 'Failed to delete budget' },
      { status: 500 }
    );
  }
}
