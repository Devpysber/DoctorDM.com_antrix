/** Only allow same-site relative redirects after login (no open redirects). */
export function safeNext(value: string | string[] | undefined, fallback = '/account/'): string {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.startsWith('/') && !v.startsWith('//') && !v.includes('\\') ? v : fallback;
}
