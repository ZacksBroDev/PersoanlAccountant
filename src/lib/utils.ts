import crypto from 'crypto';

/**
 * Normalize a merchant description for consistent matching
 * - Lowercase
 * - Remove extra whitespace
 * - Strip common noise tokens (card numbers, transaction IDs, dates)
 * - Remove special characters except spaces
 */
export function normalizeDescription(description: string): string {
  let normalized = description.toLowerCase().trim();
  
  // Remove card number suffixes (e.g., "xxxx1234", "card ending 1234")
  normalized = normalized.replace(/\b(card\s*(ending\s*)?\d{4})\b/gi, '');
  normalized = normalized.replace(/\bx{2,}\d{2,4}\b/gi, '');
  
  // Remove transaction IDs and reference numbers
  normalized = normalized.replace(/\b(ref|txn|trans|id|#)\s*[:\s]*[\w-]+/gi, '');
  normalized = normalized.replace(/\b[a-f0-9]{8,}\b/gi, ''); // Hex strings
  
  // Remove dates in various formats
  normalized = normalized.replace(/\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/g, '');
  normalized = normalized.replace(/\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/g, '');
  
  // Remove times
  normalized = normalized.replace(/\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?/gi, '');
  
  // Remove location suffixes (city, state patterns)
  normalized = normalized.replace(/\s+[a-z]{2}\s*\d{5}(-\d{4})?$/i, '');
  
  // Remove common payment processor prefixes
  normalized = normalized.replace(/^(sq\s*\*|tst\s*\*|pos\s*(debit|purchase)?\s*)/i, '');
  normalized = normalized.replace(/^(ach\s*(debit|credit)?\s*)/i, '');
  normalized = normalized.replace(/^(visa\s*|mastercard\s*|amex\s*)/i, '');
  
  // Remove special characters except spaces and alphanumerics
  normalized = normalized.replace(/[^a-z0-9\s]/g, ' ');
  
  // Collapse multiple spaces
  normalized = normalized.replace(/\s+/g, ' ').trim();
  
  return normalized;
}

/**
 * Generate a fingerprint for a transaction for deduplication
 * Uses SHA-256 of normalized fields
 */
export function generateTransactionFingerprint(
  date: Date,
  amount: number,
  rawDescription: string
): string {
  // Use date in ISO format (date only), amount to 2 decimal places, normalized description
  const dateStr = date.toISOString().split('T')[0];
  const amountStr = amount.toFixed(2);
  const normalizedDesc = normalizeDescription(rawDescription);
  
  const data = `${dateStr}|${amountStr}|${normalizedDesc}`;
  
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Generate a checksum for a CSV file
 */
export function generateCSVChecksum(csvContent: string): string {
  return crypto.createHash('sha256').update(csvContent).digest('hex');
}

/**
 * Determine if amount is income or expense
 */
export function getDirection(amount: number): 'income' | 'expense' {
  return amount >= 0 ? 'income' : 'expense';
}

/**
 * Format currency for display
 */
export function formatCurrency(amount: number | string, showSign = false): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(Math.abs(num));
  
  if (showSign && num < 0) {
    return `-${formatted}`;
  }
  return formatted;
}

/**
 * Format date for display
 */
export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Get month key for budgeting (YYYY-MM)
 */
export function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Parse month key to Date (first of month)
 */
export function parseMonthKey(monthKey: string): Date {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(year, month - 1, 1);
}

/**
 * Get the start and end of a month
 */
export function getMonthBounds(date: Date): { start: Date; end: Date } {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

/**
 * Calculate days between two dates
 */
export function daysBetween(date1: Date, date2: Date): number {
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round(Math.abs((date1.getTime() - date2.getTime()) / oneDay));
}

/**
 * Check if two amounts are within a tolerance (for subscription detection)
 */
export function amountsMatch(a: number, b: number, tolerancePercent = 5): boolean {
  if (a === 0 && b === 0) return true;
  if (a === 0 || b === 0) return false;
  
  const diff = Math.abs(a - b);
  const avg = (Math.abs(a) + Math.abs(b)) / 2;
  const percentDiff = (diff / avg) * 100;
  
  return percentDiff <= tolerancePercent;
}
