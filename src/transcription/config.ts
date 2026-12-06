import { z } from "zod";

export const transcriptionTypes = [
  "openai",
  "groq",
  "deepgram",
  "elevenlabs",
  "gemini",
] as const;
export type TranscriptionType = (typeof transcriptionTypes)[number];

export const transcriptionProviderIdSchema = z.uuid();

export const transcriptionLabels: Record<TranscriptionType, string> = {
  openai: "OpenAI",
  groq: "Groq",
  deepgram: "Deepgram",
  elevenlabs: "ElevenLabs",
  gemini: "Gemini",
};

export const transcriptionDefaultModels: Record<TranscriptionType, string> = {
  openai: "gpt-4o-mini-transcribe",
  groq: "whisper-large-v3-turbo",
  deepgram: "nova-3",
  elevenlabs: "scribe_v2",
  gemini: "gemini-3.5-transcribe",
};

export const transcriptionModelSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^\S+$/);

export interface TranscriptionProvider {
  id: string;
  operatorId: string;
  version: number;
  name: string;
  type: TranscriptionType;
  model?: string;
  credential?: string;
}

export type TranscriptionProviderView = Omit<
  TranscriptionProvider,
  "operatorId" | "credential"
> & {
  apiKeyConfigured: boolean;
};

export interface TranscriptionCatalog {
  version: number;
  providers: TranscriptionProviderView[];
}

export const transcriptionInput = z
  .object({
    version: z.number().int().positive(),
    id: transcriptionProviderIdSchema.optional(),
    name: z.string().trim().min(1).max(100),
    type: z.enum(transcriptionTypes),
    model: transcriptionModelSchema.nullable().optional(),
    apiKey: z.string().trim().min(1).max(8192).optional(),
  })
  .strict();

export interface TranscriptionPin {
  id: string;
  operatorId: string;
  version: number;
  type: TranscriptionType;
  model?: string;
  chatRevision: number;
}
