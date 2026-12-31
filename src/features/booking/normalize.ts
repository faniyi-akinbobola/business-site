/** Normalize customer identifiers so hold limits cannot be bypassed by formatting. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Normalize Nigerian phone numbers to +234XXXXXXXXXX. Returns null if invalid. */
export function normalizePhone(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  let national: string;
  if (digits.startsWith("+234")) national = digits.slice(4);
  else if (digits.startsWith("234")) national = digits.slice(3);
  else if (digits.startsWith("0")) national = digits.slice(1);
  else national = digits.replace(/^\+/, "");
  if (!/^[789]\d{9}$/.test(national)) return null;
  return `+234${national}`;
}
