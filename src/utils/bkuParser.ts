export interface ParsedBku {
  prefix: string;
  num: number;
  suffix: string;
  padLength: number;
}

/**
 * Parses a BKU or Juknis receipt number into prefix, integer, suffix, and pad length.
 * Examples:
 * - "KW-11-007"   -> { prefix: "KW-11-", num: 7, suffix: "", padLength: 3 }
 * - "NT-08-003"   -> { prefix: "NT-08-", num: 3, suffix: "", padLength: 3 }
 * - "BPN-11-001"  -> { prefix: "BPN-11-", num: 1, suffix: "", padLength: 3 }
 * - "BKU 05"      -> { prefix: "BKU ", num: 5, suffix: "", padLength: 2 }
 * - "05/BKU/2026" -> { prefix: "", num: 5, suffix: "/BKU/2026", padLength: 2 }
 */
export function parseBkuNumber(nomorBukti: string): ParsedBku | null {
  if (!nomorBukti || typeof nomorBukti !== 'string') return null;
  const trimmed = nomorBukti.trim();
  if (!trimmed) return null;

  // Prioritaskan format Juknis Dinas: [PREFIX]-[MM]-[NNN] (mis. KW-11-007, BPN-08-001)
  const dinasMatch = trimmed.match(/^([A-Za-z0-9]+-\d{2}-)(\d+)(.*)$/);
  if (dinasMatch) {
    const num = parseInt(dinasMatch[2], 10);
    if (!isNaN(num)) {
      return {
        prefix: dinasMatch[1],
        num,
        suffix: dinasMatch[3] || '',
        padLength: dinasMatch[2].length,
      };
    }
  }

  // Fallback untuk format lama (BKU 05, KW-005, 05/BKU/2026, dll.)
  const match = trimmed.match(/^(.*?)(\d+)(.*)$/);
  if (!match) return null;

  const prefix = match[1];
  const numStr = match[2];
  const suffix = match[3];
  const num = parseInt(numStr, 10);

  if (isNaN(num)) return null;

  return {
    prefix,
    num,
    suffix,
    padLength: numStr.length,
  };
}

/**
 * Format BKU / Juknis number with prefix and padding
 */
export function formatBkuNumber(
  num: number,
  prefix: string = 'KW-',
  padLength: number = 3,
  suffix: string = ''
): string {
  const pad = Math.max(padLength, 1);
  const numStr = String(num).padStart(pad, '0');
  return `${prefix}${numStr}${suffix}`;
}
