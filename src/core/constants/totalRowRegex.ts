/**
 * Regex baris rekap / catatan kaki sesuai PRD Bagian 7.1.
 * Baris dengan kode sektor/subsektor valid dari katalog dikecualikan.
 */
export const TOTAL_ROW_REGEX = new RegExp(
  '\\b(?:total|sub[\\s_-]?total|jumlah|grand[\\s_]*total)\\b' +
    '|produk\\s+domestik\\s+regional\\s+bruto' +
    '|gross\\s+regional\\s+domestic\\s+product' +
    '|total\\s+pdrb' +
    '|^\\s*pdrb\\s*$' +
    '|^\\s*catatan\\b',
  'i'
);

export function isTotalOrNoteRow(label: string, hasValidCatalogCode = false): boolean {
  if (hasValidCatalogCode) return false;
  return TOTAL_ROW_REGEX.test(label.trim());
}
