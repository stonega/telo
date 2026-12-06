import { expect, test } from "bun:test";
import { transcribeAudio } from "../../src/transcription/providers.ts";

const audio = Buffer.from("OggS\0fixture");
const forecast = "天气怎么样？";

test("Gemini sends inline Ogg to a stateless verbatim interaction and reads only model text", async () => {
  const signal = new AbortController().signal;
  const transcript = await transcribeAudio(
    "gemini",
    "fixture-google-key",
    undefined,
    audio,
    signal,
    undefined,
    async (url, request) => {
      expect(url).toBe(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
      );
      expect(request.method).toBe("POST");
      expect(request.redirect).toBe("error");
      expect(new Headers(request.headers).get("x-goog-api-key")).toBe(
        "fixture-google-key",
      );
      expect(new Headers(request.headers).get("authorization")).toBeNull();
      expect(JSON.parse(String(request.body))).toEqual({
        model: "models/gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: audio.toString("base64"),
            mime_type: "audio/ogg",
          },
        ],
        store: false,
        generation_config: {
          transcription_config: { mode: { type: "verbatim" } },
        },
      });
      return Response.json({
        status: "completed",
        steps: [
          {
            type: "user_input",
            content: [{ type: "text", text: "ignored input" }],
          },
          {
            type: "model_output",
            content: [
              { type: "audio", data: "ignored" },
              { type: "text", text: forecast },
            ],
          },
          {
            type: "model_output",
            content: [{ type: "text", text: "Is it going to rain?" }],
          },
        ],
      });
    },
  );
  expect(transcript).toBe(`${forecast}\nIs it going to rain?`);
});

test.each([
  [200, { status: "completed", steps: [] }, "audio_no_speech"],
  [
    200,
    {
      status: "completed",
      steps: [
        { type: "model_output", content: [{ type: "text", text: "  " }] },
      ],
    },
    "audio_no_speech",
  ],
  [
    200,
    {
      status: "failed",
      steps: [
        { type: "model_output", content: [{ type: "text", text: "partial" }] },
      ],
    },
    "audio_transcription_failed",
  ],
  [200, { steps: "unexpected schema" }, "audio_transcription_failed"],
  [
    400,
    {
      error: {
        details: [{ reason: "API_KEY_INVALID" }],
        message: "never expose this",
      },
    },
    "audio_provider_auth_failed",
  ],
  [400, { error: { status: "INVALID_ARGUMENT" } }, "audio_invalid"],
  [
    400,
    { error: { message: "API key not valid. Please pass a valid API key." } },
    "audio_provider_auth_failed",
  ],
  [403, {}, "audio_provider_auth_failed"],
  [429, {}, "audio_provider_rate_limited"],
] as const)(
  "Gemini HTTP %i maps response to a safe transcription outcome",
  async (status, body, code) => {
    await expect(
      transcribeAudio(
        "gemini",
        "fixture-google-key",
        "models/gemini-3.5-transcribe",
        audio,
        undefined,
        undefined,
        async (_url, request) => {
          expect(JSON.parse(String(request.body)).model).toBe(
            "models/gemini-3.5-transcribe",
          );
          return Response.json(body, { status });
        },
      ),
    ).rejects.toMatchObject({ code });
  },
);
