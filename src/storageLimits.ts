export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const MAX_HISTORY_DAYS = 20 * 366 + 1;

export function historyCutoff(today: string) {
  const year = Number(today.slice(0, 4)) - 20;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return `${year.toString().padStart(4, '0')}${!leap && today.endsWith('-02-29') ? '-02-28' : today.slice(4)}`;
}

export function byteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (code >= 0x10000) i++;
  }
  return bytes;
}
