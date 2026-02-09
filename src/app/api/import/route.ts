import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { validateSession } from '@/lib/auth';
import { parseCSV } from '@/lib/csv-parser';
import { normalizeDescription } from '@/lib/utils';

export async function POST(request: NextRequest) {
  try {
    const { user } = await validateSession();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    if (!file.name.endsWith('.csv')) {
      return NextResponse.json({ error: 'File must be a CSV' }, { status: 400 });
    }

    const csvContent = await file.text();
    
    // Parse CSV
    const parseResult = await parseCSV(csvContent);

    if (parseResult.errors.length > 0 && parseResult.transactions.length === 0) {
      return NextResponse.json({
        error: 'CSV parsing failed',
        errors: parseResult.errors,
      }, { status: 400 });
    }

    // Check if this exact CSV was already imported
    const existingImport = await prisma.import.findFirst({
      where: {
        userId: user.id,
        checksum: parseResult.checksum,
      },
    });

    if (existingImport) {
      return NextResponse.json({
        error: 'This CSV file has already been imported',
        importId: existingImport.id,
        importedAt: existingImport.createdAt,
      }, { status: 409 });
    }

    // Get or create primary account
    let account = await prisma.account.findFirst({
      where: { userId: user.id },
    });

    if (!account) {
      account = await prisma.account.create({
        data: {
          userId: user.id,
          name: 'Primary Account',
          accountType: 'checking',
          currency: 'USD',
        },
      });
    }

    // Create import record
    const importRecord = await prisma.import.create({
      data: {
        userId: user.id,
        filename: file.name,
        checksum: parseResult.checksum,
        rowCount: parseResult.transactions.length,
        rawCsvText: csvContent,
      },
    });

    // Process transactions - batch for speed
    let inserted = 0;
    let skipped = 0;
    const errors: Array<{ row: number; message: string }> = [...parseResult.errors];

    // Get all existing fingerprints in one query
    const existingFingerprints = await prisma.transaction.findMany({
      where: {
        fingerprint: {
          in: parseResult.transactions.map(t => t.fingerprint),
        },
      },
      select: { fingerprint: true },
    });
    const existingSet = new Set(existingFingerprints.map(t => t.fingerprint));

    // Get all merchant aliases in one query
    const aliases = await prisma.merchantAlias.findMany({
      where: {
        rawDescription: {
          in: parseResult.transactions.map(t => t.rawDescription),
        },
      },
    });
    const aliasMap = new Map(aliases.map(a => [a.rawDescription, a.merchantId]));

    // Prepare transactions to insert (filter out duplicates)
    const toInsert = parseResult.transactions
      .map((txn, i) => ({ txn, rowNum: i + 2 }))
      .filter(({ txn }) => !existingSet.has(txn.fingerprint));

    skipped = parseResult.transactions.length - toInsert.length;

    // Batch insert transactions
    const BATCH_SIZE = 50;
    for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
      const batch = toInsert.slice(i, i + BATCH_SIZE);
      
      try {
        await prisma.transaction.createMany({
          data: batch.map(({ txn }) => ({
            accountId: account.id,
            importId: importRecord.id,
            date: txn.date,
            amount: txn.amount,
            direction: txn.direction,
            rawDescription: txn.rawDescription,
            normalizedDescription: txn.normalizedDescription,
            fingerprint: txn.fingerprint,
            merchantId: aliasMap.get(txn.rawDescription) || null,
          })),
          skipDuplicates: true,
        });
        inserted += batch.length;
      } catch (error) {
        // If batch fails, try one by one
        for (const { txn, rowNum } of batch) {
          try {
            await prisma.transaction.create({
              data: {
                accountId: account.id,
                importId: importRecord.id,
                date: txn.date,
                amount: txn.amount,
                direction: txn.direction,
                rawDescription: txn.rawDescription,
                normalizedDescription: txn.normalizedDescription,
                fingerprint: txn.fingerprint,
                merchantId: aliasMap.get(txn.rawDescription) || null,
              },
            });
            inserted++;
          } catch (err) {
            errors.push({
              row: rowNum,
              message: err instanceof Error ? err.message : 'Unknown error',
            });
          }
        }
      }
    }

    // Note: Rules are NOT run during import for performance.
    // Use "Re-run Rules" on the Rules page after import.

    return NextResponse.json({
      success: true,
      importId: importRecord.id,
      summary: {
        totalRows: parseResult.rowCount,
        inserted,
        skipped,
        errors: errors.length,
      },
      errors: errors.slice(0, 10), // Return first 10 errors
    });
  } catch (error) {
    console.error('Import error:', error);
    return NextResponse.json(
      { error: 'Import failed' },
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

    const imports = await prisma.import.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        filename: true,
        rowCount: true,
        createdAt: true,
        _count: {
          select: { transactions: true },
        },
      },
    });

    return NextResponse.json({ imports });
  } catch (error) {
    console.error('Get imports error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch imports' },
      { status: 500 }
    );
  }
}
