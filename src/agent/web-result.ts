const guidance: Record<string, string> = {
  web_read_destination_denied:
    "Respect the access restriction. Ask for a public source or pasted text.",
  web_read_unsupported_content:
    "Use a public HTML page or ask for the relevant text.",
  web_read_too_large:
    "Use a smaller public HTML page or ask for the relevant section.",
  web_read_empty: "Try a public page with static text or ask for an excerpt.",
  web_read_timeout:
    "The page timed out. Use another public source or disclose the gap.",
  search_provider_auth_failed:
    "Search credentials need administrator attention. Avoid retrying. Use read_web for known public URLs.",
  search_provider_rate_limited:
    "Avoid immediate retries. Use read_web for known public URLs.",
  search_provider_timeout:
    "Search timed out. Use a known public URL or disclose the gap.",
};

export function webFailure(error: string) {
  return {
    error,
    guidance:
      guidance[error] ??
      "Use another public source or explain what could not be verified.",
  };
}

// A durable 'done' means replayable, including failures saved before guidance existed.
export function webOutcome(name: string, result: unknown) {
  if (name !== "read_web" && name !== "search_tool") return undefined;
  const part = (
    result as { content?: { type: string; text?: string }[] } | undefined
  )?.content?.[0];
  if (part?.type !== "text" || !part.text) return "failed";
  try {
    const data = JSON.parse(part.text);
    if (data.error) return "failed";
    if (name === "read_web")
      return data.url && data.markdown?.trim() ? "evidence" : "empty";
    return Array.isArray(data.results) &&
      data.results.some((item: { url?: string }) => item?.url)
      ? "evidence"
      : "empty";
  } catch {
    return "failed";
  }
}
