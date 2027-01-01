import { requireThat } from "../domain.ts";

export function validateInstruction(body: string) {
  requireThat(body.trim() && body.length <= 4000, "invalid_instruction");
  requireThat(
    !/-----BEGIN .*PRIVATE KEY-----|sk-[A-Za-z0-9]{20,}|\d{8,}:[A-Za-z0-9_-]{30,}/.test(
      body,
    ),
    "instruction_contains_secret",
  );
}
