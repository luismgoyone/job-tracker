/**
 * The one Google account that may use the dashboard. The email must match ALLOWED_EMAIL
 * (any letter case) and Google must say it is verified. With ALLOWED_EMAIL unset, nobody gets in.
 */
export function isAllowedEmail(email: unknown, verified: unknown): boolean {
  const allowed = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  if (!allowed || verified !== true || typeof email !== "string") return false;
  return email.trim().toLowerCase() === allowed;
}
