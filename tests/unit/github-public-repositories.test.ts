import { expect, test } from "bun:test";
import {
  namedPublicRepository,
  PublicGitHubRepositories,
  publicRepositoryMentioned,
} from "../../src/github/public-repositories.ts";

const name = "example/library";
const sha = "a".repeat(40);
const repository = {
  id: 123,
  full_name: "Example/Library",
  default_branch: "stable/v1",
  private: false,
  visibility: "public",
  disabled: false,
};

test("literal repository evidence accepts GitHub URLs and rejects substrings and other origins", () => {
  expect(namedPublicRepository("https://github.com/Example/Library.git")).toBe(
    name,
  );
  expect(publicRepositoryMentioned("让 Codex 读 example/library。", name)).toBe(
    true,
  );
  expect(publicRepositoryMentioned("Read example/library.", name)).toBe(true);
  expect(
    publicRepositoryMentioned(
      "See https://github.com/example/library/blob/main/README.md",
      name,
    ),
  ).toBe(true);
  for (const text of [
    "example/library-next",
    "https://evil.test/example/library",
    "https://github.com.evil.test/example/library",
    "https://evil.test/?q=example/library",
    "git@github.com:other/example/library",
  ])
    expect(publicRepositoryMentioned(text, name)).toBe(false);
  expect(() =>
    namedPublicRepository("https://github.com/example/.."),
  ).toThrow();
});

test("anonymous public GitHub lookup pins the default branch and rechecks stable ID", async () => {
  const requests: string[] = [];
  let id = repository.id;
  const github = new PublicGitHubRepositories((async (input, init) => {
    requests.push(String(input));
    expect(new Headers(init?.headers).has("authorization")).toBe(false);
    expect(init?.redirect).toBe("manual");
    return Response.json(
      requests.length === 2 ? { sha } : { ...repository, id },
    );
  }) as typeof fetch);
  expect(await github.pin(name)).toEqual({
    repositoryId: repository.id,
    repository: repository.full_name,
    ref: repository.default_branch,
    sha,
  });
  await github.current(repository.full_name, repository.id);
  id += 1;
  await expect(github.current(name, repository.id)).rejects.toThrow(
    "coding_public_repository_unavailable",
  );
  expect(requests).toEqual([
    "https://api.github.com/repos/example/library",
    "https://api.github.com/repos/Example/Library/commits/stable%2Fv1",
    "https://api.github.com/repos/example/library",
    "https://api.github.com/repos/example/library",
  ]);
});

test("unknown, internal, private, redirected and disabled repositories never reach commit lookup", async () => {
  for (const result of [
    new Response(null, { status: 404 }),
    new Response(null, { status: 302 }),
    Response.json({ ...repository, private: true }),
    Response.json({ ...repository, visibility: "internal" }),
    Response.json({ ...repository, visibility: undefined }),
    Response.json({ ...repository, disabled: true }),
    Response.json({ ...repository, full_name: "other/library" }),
  ]) {
    let calls = 0;
    const github = new PublicGitHubRepositories((async () => {
      calls++;
      return result;
    }) as unknown as typeof fetch);
    await expect(github.pin(name)).rejects.toThrow(
      "coding_public_repository_unavailable",
    );
    expect(calls).toBe(1);
  }
  const limited = new PublicGitHubRepositories(
    (async () =>
      new Response(null, { status: 429 })) as unknown as typeof fetch,
  );
  await expect(limited.pin(name)).rejects.toThrow(
    "coding_public_github_unavailable",
  );
});
