import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { z } from 'zod';

const billSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  amount: z.number().positive('Amount must be positive'),
  frequency: z.enum(['weekly', 'bi-weekly', 'monthly', 'quarterly', 'yearly']),
  dueDay: z.number().min(1).max(31).nullable().optional(),
  categoryId: z.string().nullable().optional(),
  merchantId: z.string().nullable().optional(),
  isAutoPay: z.boolean().optional(),
  reminderDays: z.number().min(0).max(30).optional(),
  notes: z.string().max(500).nullable().optional(),
});

function calculateNextDue(frequency: string, dueDay: number | null, lastPaid: Date | null): Date {
  const now = new Date();
  let nextDue = new Date();

  switch (frequency) {
    case 'weekly':
      // dueDay is 1-7 (Monday-Sunday)
      const targetDay = dueDay || 1;
      const currentDay = now.getDay() || 7; // Convert Sunday from 0 to 7
      let daysUntil = targetDay - currentDay;
      if (daysUntil <= 0) daysUntil += 7;
      nextDue.setDate(now.getDate() + daysUntil);
      break;
      
    case 'bi-weekly':
      nextDue.setDate(now.getDate() + 14);
      break;
      
    case 'monthly':
      const targetDate = dueDay || 1;
      nextDue = new Date(now.getFullYear(), now.getMonth(), targetDate);
      if (nextDue <= now) {
        nextDue.setMonth(nextDue.getMonth() + 1);
      }
      break;
      
    case 'quarterly':
      nextDue = new Date(now.getFullYear(), now.getMonth() + 3, dueDay || 1);
      break;
      
    case 'yearly':
      nextDue = new Date(now.getFullYear() + 1, now.getMonth(), dueDay || 1);
      break;
  }

  return nextDue;
}

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const includeInactive = searchParams.get('includeInactive') === 'true';
    const upcomingDays = parseInt(searchParams.get('upcomingDays') || '30', 10);

    const where: Record<string, unknown> = { userId: user.id };
    if (!includeInactive) {
      where.isActive = true;
    }

    const bills = await prisma.recurringBill.findMany({
      where,
      orderBy: [{ nextDueAt: 'asc' }, { name: 'asc' }],
    });

    const now = new Date();
    const upcomingCutoff = new Date(now.getTime() + upcomingDays * 24 * 60 * 60 * 1000);

    // Calculate status for each bill
    const billsWithStatus = bills.map((bill) => {
      const nextDue = bill.nextDueAt ? new Date(bill.nextDueAt) : null;
      const daysUntilDue = nextDue 
        ? Math.ceil((nextDue.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
        : null;
      
      let status: 'overdue' | 'due-soon' | 'upcoming' | 'paid';
      if (daysUntilDue !== null && daysUntilDue < 0) {
        status = 'overdue';
      } else if (daysUntilDue !== null && daysUntilDue <= bill.reminderDays) {
        status = 'due-soon';
      } else if (daysUntilDue !== null && nextDue! <= upcomingCutoff) {
        status = 'upcoming';
      } else {
        status = 'paid';
      }

      return {
        ...bill,
        amount: Number(bill.amount),
        daysUntilDue,
        status,
      };
    });

    // Calculate monthly total
    const monthlyTotal = bills.reduce((sum, bill) => {
      const amount = Number(bill.amount);
      switch (bill.frequency) {
        case 'weekly': return sum + amount * 4.33;
        case 'bi-weekly': return sum + amount * 2.17;
        case 'monthly': return sum + amount;
        case 'quarterly': return sum + amount / 3;
        case 'yearly': return sum + amount / 12;
        default: return sum + amount;
      }
    }, 0);

    return NextResponse.json({
      bills: billsWithStatus,
      summary: {
        total: bills.length,
        monthlyTotal: Math.round(monthlyTotal * 100) / 100,
        overdue: billsWithStatus.filter((b) => b.status === 'overdue').length,
        dueSoon: billsWithStatus.filter((b) => b.status === 'due-soon').length,
      },
    });
  } catch (error) {
    console.error('Get recurring bills error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch recurring bills' },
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
    const validated = billSchema.parse(body);

    const nextDue = calculateNextDue(validated.frequency, validated.dueDay || null, null);

    const bill = await prisma.recurringBill.create({
      data: {
        userId: user.id,
        name: validated.name,
        amount: validated.amount,
        frequency: validated.frequency,
        dueDay: validated.dueDay || null,
        categoryId: validated.categoryId || null,
        merchantId: validated.merchantId || null,
        isAutoPay: validated.isAutoPay || false,
        reminderDays: validated.reminderDays ?? 3,
        nextDueAt: nextDue,
        notes: validated.notes || null,
      },
    });

    return NextResponse.json({
      bill: { ...bill, amount: Number(bill.amount) },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 }
      );
    }
    console.error('Create recurring bill error:', error);
    return NextResponse.json(
      { error: 'Failed to create recurring bill' },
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
    const { id, markPaid, ...updates } = body;

    if (!id) {
      return NextResponse.json({ error: 'Bill ID required' }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.recurringBill.findFirst({
      where: { id, userId: user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    // Special case: mark as paid
    if (markPaid) {
      const nextDue = calculateNextDue(
        existing.frequency,
        existing.dueDay,
        new Date()
      );

      const bill = await prisma.recurringBill.update({
        where: { id },
        data: {
          lastPaidAt: new Date(),
          nextDueAt: nextDue,
        },
      });

      return NextResponse.json({
        bill: { ...bill, amount: Number(bill.amount) },
      });
    }

    const validated = billSchema.partial().parse(updates);

    // Recalculate next due if frequency or dueDay changed
    let nextDue = existing.nextDueAt;
    if (validated.frequency || validated.dueDay !== undefined) {
      nextDue = calculateNextDue(
        validated.frequency || existing.frequency,
        validated.dueDay !== undefined ? validated.dueDay : existing.dueDay,
        existing.lastPaidAt
      );
    }

    const bill = await prisma.recurringBill.update({
      where: { id },
      data: {
        ...(validated.name && { name: validated.name }),
        ...(validated.amount !== undefined && { amount: validated.amount }),
        ...(validated.frequency && { frequency: validated.frequency }),
        ...(validated.dueDay !== undefined && { dueDay: validated.dueDay }),
        ...(validated.categoryId !== undefined && { categoryId: validated.categoryId || null }),
        ...(validated.merchantId !== undefined && { merchantId: validated.merchantId || null }),
        ...(validated.isAutoPay !== undefined && { isAutoPay: validated.isAutoPay }),
        ...(validated.reminderDays !== undefined && { reminderDays: validated.reminderDays }),
        ...(validated.notes !== undefined && { notes: validated.notes || null }),
        nextDueAt: nextDue,
      },
    });

    return NextResponse.json({
      bill: { ...bill, amount: Number(bill.amount) },
    });
  } catch (error) {
    console.error('Update recurring bill error:', error);
    return NextResponse.json(
      { error: 'Failed to update recurring bill' },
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
      return NextResponse.json({ error: 'Bill ID required' }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.recurringBill.findFirst({
      where: { id, userId: user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }

    await prisma.recurringBill.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete recurring bill error:', error);
    return NextResponse.json(
      { error: 'Failed to delete recurring bill' },
      { status: 500 }
    );
  }
}
