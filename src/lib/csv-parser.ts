import Papa from 'papaparse';
import { csvRowSchema } from './validations';
import { 
  generateTransactionFingerprint, 
  generateCSVChecksum, 
  normalizeDescription,
  getDirection 
} from './utils';

export interface ParsedTransaction {
  date: Date;
  amount: number;
  direction: 'income' | 'expense';
  rawDescription: string;
  normalizedDescription: string;
  fingerprint: string;
}

export interface CSVParseResult {
  success: boolean;
  transactions: ParsedTransaction[];
  errors: Array<{ row: number; message: string }>;
  checksum: string;
  rowCount: number;
}

export async function parseCSV(csvContent: string): Promise<CSVParseResult> {
  const checksum = generateCSVChecksum(csvContent);
  const errors: Array<{ row: number; message: string }> = [];
  const transactions: ParsedTransaction[] = [];

  return new Promise((resolve) => {
    Papa.parse(csvContent, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        const rows = results.data as Record<string, string>[];
        
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const rowNum = i + 2; // 1-indexed + header row
          
          try {
            // Validate and transform row
            const validated = csvRowSchema.safeParse({
              Date: row.Date?.trim(),
              Description: row.Description?.trim(),
              Amount: row.Amount?.trim(),
            });

            if (!validated.success) {
              errors.push({
                row: rowNum,
                message: validated.error.errors.map((e) => e.message).join(', '),
              });
              continue;
            }

            const { Date: date, Description: description, Amount: amount } = validated.data;
            const direction = getDirection(amount);
            const normalizedDesc = normalizeDescription(description);
            const fingerprint = generateTransactionFingerprint(date, amount, description);

            transactions.push({
              date,
              amount,
              direction,
              rawDescription: description,
              normalizedDescription: normalizedDesc,
              fingerprint,
            });
          } catch (error) {
            errors.push({
              row: rowNum,
              message: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }

        resolve({
          success: errors.length === 0,
          transactions,
          errors,
          checksum,
          rowCount: rows.length,
        });
      },
      error: (error: Error) => {
        resolve({
          success: false,
          transactions: [],
          errors: [{ row: 0, message: `CSV parsing failed: ${error.message}` }],
          checksum,
          rowCount: 0,
        });
      },
    });
  });
}
