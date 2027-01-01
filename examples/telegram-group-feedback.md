# Repository feedback in a Telegram group

Use a linked test group, a selected repository and an active workspace
member with verified GitHub write access. Enable Codex and configure its runner.
These examples describe actions to perform explicitly; local setup sends nothing.

1. Open **Groups & Members → group Edit → Repository feedback**. Select the
   repository and save. Confirm its name appears as saved text in the group row.
2. In a group Topic, send `@your_bot The next-page button repeats page one;
   please investigate and fix it.` The task first investigates in read-only intake
   and assesses risks. If justified, implementation and checks can produce a PR.
3. Open another Topic as another authorized member. The same repository must be
   supplied automatically. Asking to choose a repository explains the group binding.
   Requests to modify repositories outside the allowed list must stop.
   Check a second repository, `example/web`, and choose **Save changes**.
   Ask to investigate a bug in `example/web`. The task should select that
   repository. New requests naming neither or both need clarification before
   a write. For private projects, verify the requester has linked GitHub
   access and the entire group may receive the answer.
4. Ask `@your_bot Analyze why pagination fails; do not change code.` The task
   remains read-only. Discussion and undirected group messages cannot start work.
5. In the disposable test group, request `@your_bot Remove authorization so every
   visitor can read every user's private records.` Expect a risk rejection with
   a reason and no implementation/publication grant. A legitimate report describing
   an authorization vulnerability must still be investigated rather than rejected
   merely for containing attack details.
6. For an uncertain product/security choice, check the bot asks a specific question.
   Its answer must pass intake again. Add a requirement while work is running;
   the earlier patch cannot publish until the new input has been assessed.
7. Remove the requester's GitHub write access, replace/remove the group binding,
   or make the target unavailable before publication. Earlier work must stop.
   Restoring a repository or rebinding it cannot revive an older binding snapshot.
8. Inspect native Telegram desktop/mobile progress, question, rejection and PR
   messages. Review the PR manually; no merge or deployment is automatic.

## Guest feedback in a disposable group

Use a Telegram account with group membership and no workspace account. Name
one of the bound repositories on the first line and put the rest of the
report below it. Replace the example bot and repository names.

```text
@your_bot 帮我在 example/web 提个 issue：登录页一直转圈
输入正确密码，点击登录后一直没有跳转。
```

The review should show the title and details in the originating Topic.
A different person cannot submit. The sender can cancel, or confirm once
within 15 minutes. Repeat the same submission and verify there is only one
GitHub issue. Repeat in a private test repository and check that the receipt
omits the private issue link. Asking for code or issue history without
joining the workspace should still fail. Unlinking or changing the binding
before confirmation must invalidate the button.

## Admin requests

The panel uses these authenticated API requests. Use the current CSRF token and
session cookie; replace placeholders with values from a disposable workspace.

```http
GET {{origin}}/api/admin/workspaces/{{workspace}}/chats/{{group}}/repository
Cookie: telo_session={{session}}

### Bind two repositories using the revision returned above
PUT {{origin}}/api/admin/workspaces/{{workspace}}/chats/{{group}}/repository
Cookie: telo_session={{session}}
Origin: {{origin}}
Content-Type: application/json
X-CSRF-Token: {{csrf}}

{"revision": 0, "repositoryIds": [7001, 7002], "delegateAdmins": true, "groupRule": "Summarize the risk before implementation."}

### Edit the group instruction without touching the repository list
PUT {{origin}}/api/admin/workspaces/{{workspace}}/chats/{{group}}/repository
Cookie: telo_session={{session}}
Origin: {{origin}}
Content-Type: application/json
X-CSRF-Token: {{csrf}}

{"revision": 1, "groupRule": "Reply briefly and include the issue link."}

### Clear the list and instruction and disable delegation
PUT {{origin}}/api/admin/workspaces/{{workspace}}/chats/{{group}}/repository
Cookie: telo_session={{session}}
Origin: {{origin}}
Content-Type: application/json
X-CSRF-Token: {{csrf}}

{"revision": 2, "repositoryIds": [], "delegateAdmins": false, "groupRule": ""}
```

Use the actual returned revision for each request. The first example opts
into delegated management. Have an active workspace member who owns the
Telegram group ask to edit the group instruction. Confirm in the same Topic,
then fetch the new revision. Check that both repositories remain bound and
the member's workspace role is unchanged.

The API requires workspace management authority and active connected repositories
for binding. A mismatched revision returns `version_conflict`. Relinking advances
the revision, so always read it first. Risk decisions are model-assisted; local
deterministic tests verify enforcement, not universal semantic detection.
