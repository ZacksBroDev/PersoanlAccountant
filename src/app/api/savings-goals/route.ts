import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { validateSession } from "@/lib/auth";
import { z } from "zod";

const goalSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  targetAmount: z.number().positive("Target must be positive"),
  currentAmount: z.number().min(0).optional(),
  deadline: z.string().nullable().optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  icon: z.string().max(50).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

const contributionSchema = z.object({
  goalId: z.string().min(1),
  amount: z.number().positive("Amount must be positive"),
  note: z.string().max(200).nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const includeCompleted = searchParams.get("includeCompleted") === "true";

    const where: Record<string, unknown> = { userId: user.id };
    if (!includeCompleted) {
      where.isCompleted = false;
    }

    const goals = await prisma.savingsGoal.findMany({
      where,
      include: {
        contributions: {
          orderBy: { contributedAt: "desc" },
          take: 5,
        },
        _count: { select: { contributions: true } },
      },
      orderBy: [
        { isCompleted: "asc" },
        { deadline: "asc" },
        { createdAt: "desc" },
      ],
    });

    return NextResponse.json({
      goals: goals.map((g) => ({
        ...g,
        targetAmount: Number(g.targetAmount),
        currentAmount: Number(g.currentAmount),
        percentComplete:
          Number(g.targetAmount) > 0
            ? Math.min(
                100,
                Math.round(
                  (Number(g.currentAmount) / Number(g.targetAmount)) * 100,
                ),
              )
            : 0,
        contributions: g.contributions.map((c) => ({
          ...c,
          amount: Number(c.amount),
        })),
      })),
    });
  } catch (error) {
    console.error("Get savings goals error:", error);
    return NextResponse.json(
      { error: "Failed to fetch savings goals" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // Check if this is a contribution or a new goal
    if (body.goalId) {
      // Adding a contribution
      const validated = contributionSchema.parse(body);

      // Verify goal ownership
      const goal = await prisma.savingsGoal.findFirst({
        where: { id: validated.goalId, userId: user.id },
      });

      if (!goal) {
        return NextResponse.json({ error: "Goal not found" }, { status: 404 });
      }

      // Create contribution and update goal
      const [contribution, updatedGoal] = await prisma.$transaction(
        async (tx) => {
          const contrib = await tx.savingsContribution.create({
            data: {
              goalId: validated.goalId,
              amount: validated.amount,
              note: validated.note || null,
            },
          });

          const newAmount = Number(goal.currentAmount) + validated.amount;
          const isNowComplete = newAmount >= Number(goal.targetAmount);

          const updated = await tx.savingsGoal.update({
            where: { id: validated.goalId },
            data: {
              currentAmount: newAmount,
              isCompleted: isNowComplete,
              completedAt: isNowComplete ? new Date() : null,
            },
          });

          return [contrib, updated];
        },
      );

      return NextResponse.json({
        contribution: { ...contribution, amount: Number(contribution.amount) },
        goal: {
          ...updatedGoal,
          targetAmount: Number(updatedGoal.targetAmount),
          currentAmount: Number(updatedGoal.currentAmount),
        },
      });
    } else {
      // Creating a new goal
      const validated = goalSchema.parse(body);

      const goal = await prisma.savingsGoal.create({
        data: {
          userId: user.id,
          name: validated.name,
          targetAmount: validated.targetAmount,
          currentAmount: validated.currentAmount || 0,
          deadline: validated.deadline ? new Date(validated.deadline) : null,
          color: validated.color || "#10b981",
          icon: validated.icon || null,
          notes: validated.notes || null,
        },
      });

      return NextResponse.json({
        goal: {
          ...goal,
          targetAmount: Number(goal.targetAmount),
          currentAmount: Number(goal.currentAmount),
          percentComplete: 0,
        },
      });
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0].message },
        { status: 400 },
      );
    }
    console.error("Create savings goal error:", error);
    return NextResponse.json(
      { error: "Failed to create savings goal" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json({ error: "Goal ID required" }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.savingsGoal.findFirst({
      where: { id, userId: user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }

    const validated = goalSchema.partial().parse(updates);

    const goal = await prisma.savingsGoal.update({
      where: { id },
      data: {
        ...(validated.name && { name: validated.name }),
        ...(validated.targetAmount !== undefined && {
          targetAmount: validated.targetAmount,
        }),
        ...(validated.currentAmount !== undefined && {
          currentAmount: validated.currentAmount,
        }),
        ...(validated.deadline !== undefined && {
          deadline: validated.deadline ? new Date(validated.deadline) : null,
        }),
        ...(validated.color && { color: validated.color }),
        ...(validated.icon !== undefined && { icon: validated.icon || null }),
        ...(validated.notes !== undefined && {
          notes: validated.notes || null,
        }),
      },
    });

    return NextResponse.json({
      goal: {
        ...goal,
        targetAmount: Number(goal.targetAmount),
        currentAmount: Number(goal.currentAmount),
      },
    });
  } catch (error) {
    console.error("Update savings goal error:", error);
    return NextResponse.json(
      { error: "Failed to update savings goal" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Goal ID required" }, { status: 400 });
    }

    // Verify ownership
    const existing = await prisma.savingsGoal.findFirst({
      where: { id, userId: user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Goal not found" }, { status: 404 });
    }

    await prisma.savingsGoal.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete savings goal error:", error);
    return NextResponse.json(
      { error: "Failed to delete savings goal" },
      { status: 500 },
    );
  }
}
