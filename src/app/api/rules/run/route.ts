import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { runRulesOnAllTransactions } from '@/lib/rules-engine';
import { z } from 'zod';

const runOptionsSchema = z.object({
  onlyUnmatched: z.boolean().optional(),
  clearExisting: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const options = runOptionsSchema.parse(body);

    const result = await runRulesOnAllTransactions(user.id, options);

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('Run rules error:', error);
    return NextResponse.json(
      { error: 'Failed to run rules' },
      { status: 500 }
    );
  }
}
