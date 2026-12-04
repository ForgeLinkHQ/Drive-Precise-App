/** "ab12 cde" → "AB12CDE" */
export function normaliseReg(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

/** UK registrations are 2–7 letters/digits with at least one digit. The DVLA is the real judge. */
export function isPlausibleReg(reg: string): boolean {
  return /^[A-Z0-9]{2,7}$/.test(reg) && /\d/.test(reg);
}
