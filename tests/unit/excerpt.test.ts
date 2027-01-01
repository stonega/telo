import { expect, test } from "bun:test";
import { excerpt } from "../../src/agent/excerpt.ts";

test("short and exact-length references pass through unchanged", () => {
  const text = "Question and answer [source:bot:101:113]";
  expect(excerpt(text, text.length)).toEqual({ text, truncated: false });
});

test("both cuts keep Unicode pairs and source citations intact", () => {
  const limit = 120;
  const gap = "\n\n[… middle omitted …]\n\n";
  const head = Math.floor((limit - gap.length) / 3);
  const tail = limit - gap.length - head;
  const prefix = "a".repeat(head - 1);
  const suffix = "z".repeat(tail - 1);
  for (const boundary of ["🙂", "[source:bot:101:113]"]) {
    const long = prefix + boundary + "x".repeat(120) + boundary + suffix;
    expect(excerpt(long, limit)).toEqual({
      text: prefix + gap + suffix,
      truncated: true,
    });
  }
});
