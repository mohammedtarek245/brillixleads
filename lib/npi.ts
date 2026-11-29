/** NPI numbers carry a Luhn check digit over "80840" + the first nine
 *  digits. Checking it locally rejects typos in a CSV before the row ever
 *  reaches the database. */

export function npiCheckDigit(nineDigits: string): number {
  const base = `80840${nineDigits}`;
  let sum = 0;
  for (let i = base.length - 1, alt = true; i >= 0; i--, alt = !alt) {
    let d = Number(base[i]);
    if (Number.isNaN(d)) return -1;
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidNpi(value: string): boolean {
  const npi = value.trim();
  if (!/^\d{10}$/.test(npi)) return false;
  return npiCheckDigit(npi.slice(0, 9)) === Number(npi[9]);
}

export const EMAIL_RE = /^[^\s@]+@[^\s@.]+\.[^\s@]{2,}$/;
