import { z } from "zod";
import { Fault, requireThat } from "../domain.ts";

export const publicRepositoryName = z
  .string()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/[a-z0-9_.-]{1,100}$/i)
  .refine((name) => !/\/\.{1,2}$/.test(name));
export const publicCommitSha = z.string().regex(/^[0-9a-f]{40}$/);

export function namedPublicRepository(value: string) {
  const raw = value.trim();
  const url = /^https:\/\/github\.com\/([^/?#]+\/[^/?#]+)(?:[/?#]|$)/i.exec(
    raw,
  );
  const name = publicRepositoryName.safeParse(
    url ? url[1]?.replace(/\.git$/i, "") : raw,
  );
  requireThat(name.success, "coding_public_repository_unverified", 409);
  return name.data.toLowerCase();
}

/** Only literal human inputs can name a source, not links returned by tools. */
export function publicRepositoryMentioned(text: string, name: string) {
  let linked = false;
  const plain = text.replace(/https?:\/\/[^\s<>"`\])，。；！？]+/gi, (url) => {
    const match = /^https:\/\/github\.com\/([^/?#]+\/[^/?#]+)(?:[/?#]|$)/i.exec(
      url.replace(/[.,;!?]+$/, ""),
    );
    if (match?.[1]?.replace(/\.git$/i, "").toLowerCase() === name)
      linked = true;
    return " ";
  });
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (
    linked ||
    new RegExp(
      `(?<![\\w./@-])${escaped}(?:\\.git)?(?=$|[^\\w./-]|[.](?:\\s|$))`,
      "i",
    ).test(plain)
  );
}

const metadata = z.object({
  id: z.number().int().positive(),
  full_name: publicRepositoryName,
  default_branch: z
    .string()
    .min(1)
    .max(255)
    .refine((ref) => ref !== "." && ref !== ".."),
  private: z.literal(false),
  visibility: z.literal("public"),
  disabled: z.literal(false),
});
type PublicRepository = z.infer<typeof metadata>;
export type PublicRepositoryPin = {
  repositoryId: number;
  repository: string;
  ref: string;
  sha: string;
};

/** Fixed GitHub origin, anonymous requests, no installation or user credential fallback. */
export class PublicGitHubRepositories {
  constructor(private transport: typeof fetch = fetch) {}

  private async request<T>(
    path: string,
    schema: z.ZodType<T>,
    signal?: AbortSignal,
  ) {
    try {
      const response = await this.transport(
        `https://api.github.com/repos/${path}`,
        {
          headers: {
            accept: "application/vnd.github+json",
            "user-agent": "Telo",
          },
          redirect: "manual",
          signal: signal
            ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
            : AbortSignal.timeout(10000),
        },
      );
      if (
        response.status === 429 ||
        response.status >= 500 ||
        (response.status === 403 &&
          (response.headers.get("x-ratelimit-remaining") === "0" ||
            response.headers.has("retry-after")))
      )
        throw new Fault("coding_public_github_unavailable", 503);
      if (!response.ok)
        throw new Fault("coding_public_repository_unavailable", 409);
      const result = schema.safeParse(await response.json());
      requireThat(result.success, "coding_public_repository_unavailable", 409);
      return result.data;
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof Fault) throw error;
      throw new Fault("coding_public_github_unavailable", 503);
    }
  }

  private async repository(
    name: string,
    signal?: AbortSignal,
  ): Promise<PublicRepository> {
    const repository = await this.request(
      namedPublicRepository(name),
      metadata,
      signal,
    );
    requireThat(
      repository.full_name.toLowerCase() === name.toLowerCase(),
      "coding_public_repository_unavailable",
      409,
    );
    return repository;
  }

  async pin(name: string, signal?: AbortSignal): Promise<PublicRepositoryPin> {
    const repo = await this.repository(name, signal);
    const { sha } = await this.request(
      `${repo.full_name}/commits/${encodeURIComponent(repo.default_branch)}`,
      z.object({ sha: publicCommitSha }),
      signal,
    );
    return {
      repositoryId: repo.id,
      repository: repo.full_name,
      ref: repo.default_branch,
      sha,
    };
  }

  async current(name: string, id: number) {
    const repo = await this.repository(name);
    requireThat(repo.id === id, "coding_public_repository_unavailable", 409);
  }
}
