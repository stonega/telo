const omission = "\n\n[… middle omitted …]\n\n";

/** Keep introductory context and give conclusions twice as much space. */
export function excerpt(text: string, limit: number) {
  if (text.length <= limit) return { text, truncated: false };
  const budget = limit - omission.length;
  if (budget < 3) throw new RangeError("excerpt_limit_too_small");
  let end = Math.floor(budget / 3);
  let start = text.length - (budget - end);

  // A partial chat citation could accidentally absorb another source ID.
  for (const match of text.matchAll(/\[source:[^[\]\r\n]+\]/g)) {
    const after = match.index + match[0].length;
    if (match.index < end && end < after) end = match.index;
    if (match.index < start && start < after) start = after;
    if (match.index >= start) break;
  }
  if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end--;
  if (/[\uDC00-\uDFFF]/.test(text.charAt(start))) start++;
  return {
    text: text.slice(0, end) + omission + text.slice(start),
    truncated: true,
  };
}
