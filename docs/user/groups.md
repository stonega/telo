# 群组与话题

将机器人关联到群组后，成员可以在群内提问、总结和安排定时报告。群组加入、消息可见性、收集许可与工作区成员权限分别管理。

## Link a group

A workspace can connect multiple Telegram groups. Each group can belong to only
one workspace. Repeat these steps for each group; **New** remains available after
linking. Generate a fresh command for every additional group.

1. Add your bot to the intended Telegram group.
2. In the admin panel, open **Groups & Members → Groups → New** and copy the complete command.
3. Send `/link@your_bot TOKEN` in that group within ten minutes, using an active
   workspace member account that is also a Telegram group administrator.
4. Wait for **Group linked**. The panel updates automatically while the dialog is
   open, or when you return to the page. Test `/ask@your_bot hi` in the group.

The workspace's deployment operator can generate the token without verifying a
personal Telegram identity. Workspace owner/admin panel accounts can also generate
it. A token links one group once; it does not grant membership or an admin role.
Invite the person sending it through **Groups & Members** first if needed.

Generating another command invalidates the previous one. The token also stops
working after expiry, bot replacement or loss of its issuer's permissions. Share
it only with the intended group administrator. Anonymous administrators and bot
senders cannot link groups. Collection and visibility are managed separately for
each group through its Edit dialog. Unlinking one group leaves the other groups
connected. Check and relink after a group migration or bot removal.

The Groups table shows each group's name and ID, link status, Telegram visibility
and message collection setting. Open the pencil icon in its **Actions** column
to manage that group. On narrow screens, scroll the table horizontally to reach
the remaining columns.

Verified workspace owner/admin members can instead ask “Help me link a Telegram group” in private chat. Open the returned invitation link and choose the group; Telegram supplies the linking payload automatically. The same group-admin and membership checks apply, without typing a command.

## Bind a repository for feedback

A group can share any set of active repositories connected to the workspace.
All selected repositories are peers. The binding tells Telo where to look for
feedback and which projects can receive changes.

1. Select repositories in the [GitHub plugin](github.md).
2. Open **Groups & Members → Groups**, choose the group's pencil icon and find
   **Repository feedback**.
3. Check the repositories you want. Search keeps earlier selections. Choose
   **Save changes** and verify the names in the group row.

The list applies to every Topic. A single repository is selected automatically.
With several, name the target in your request, for example “@your_bot open an
issue in example/web about the missing icon.” A unique short name also works.
A new request with no clear target needs clarification before a write.
Continuing an existing task keeps its target. Personal selections and automatic
GitHub actions cannot override the group list.

You can bind public and private repositories together. To query a private
repository, the requester needs current read access through a linked GitHub
account. [Submitting an issue](#submit-feedback-without-a-workspace-account)
is a separate, write-only action.
**Everyone in the group can see replies, including people without GitHub access.**
Choose a group whose entire audience may receive that information.

An active member with verified GitHub write access can send an actionable bug
report or feature request such as “@your_bot the next-page button in example/web
repeats page one. Please fix it.” Say “analyze only” to request investigation
without changes. Binding a repository does not grant write access.

The bot investigates the repository and checks correctness, security, privacy,
destructive effects and product fit before implementing feedback. Harmful or
clearly counterproductive suggestions are rejected with a reason. Consequential
uncertainty pauses for clarification, and answers are checked again. A failed or
unverified risk check cannot authorize implementation. Model review can miss risks;
review the resulting PR before merging. Checked implementations open a PR; merging
and deployment retain their existing explicit approvals. See [Codex](codex.md).

Uncheck all repositories and choose **Save changes** to remove the entire list.
This restores personal selection among accessible public repositories. Changes
to the binding invalidate older group work. Relinking clears the list. If a
bound repository becomes unavailable, fix the connection or remove that entry
and save again. A scheduled GitHub report must fit inside the group list and
its approved sources. Review suspended reports after changing the list.

## Submit feedback without a workspace account

Anyone in a linked Telegram group with a bound repository can explicitly ask
the bot to file an issue, including people who have never joined Telo. This
works with message collection off. The GitHub App must be able to create issues.

1. Mention the bot or reply to it. With one bound repository, try
   “@your_bot Open an issue: Login times out”. With several, give one target
   such as “@your_bot Open an issue in example/web: Login times out”.
   Put details on subsequent lines of that same message.
2. Check the title and details on the group card. Only your current message
   supplies the issue text. Attachments, quoted messages and chat history are
   excluded. Avoid secrets and personal data.
3. Choose **Submit issue** within 15 minutes or **Cancel**. Only you can
   confirm in the original group and Topic. This guest flow always asks for
   confirmation, including when automatic writes are enabled for members.
4. The bot posts the outcome in the same Topic. A public issue gets a link.
   For a private repository, the receipt confirms submission without a link.
   If the outcome is uncertain, ask a maintainer to check before trying again.

The bot must be able to verify Telegram membership. People with disabled
workspace accounts cannot use this route. It grants no workspace membership,
repository browsing, coding or other bot tools. Workspace members can continue
using the usual [GitHub actions](github.md).

One person can have one pending issue in a group. The group accepts up to
three drafts per person and 20 total in ten minutes, counting cancellations.
The bot checks matching titles and details for the same repository in this
group over the last 24 hours, ignoring case and whitespace differences.

## Edit the default group instruction

In Admin, open **Groups & Members → Groups**, choose the group's pencil icon
and edit **Default group instruction**. Enter up to 2,000 characters and choose
**Save changes**. Reopen the editor to review the saved text. Clear the field
and save to remove it. This works without a GitHub connection or a repository.

The instruction applies to new interactive requests in every Topic of this
group, alongside workspace instructions. It does not affect other groups,
private chats, permissions or approved schedules. Saving settings changes
stops earlier group work.

## Delegate group management

**Allow Telegram admins to manage this group** starts off. Enabling it lets
active workspace members who currently own or administer this Telegram group
replace or clear the group instruction
and change message collection. Only workspace administrators can change the
allowed list or delegate management. GitHub permissions are checked separately.

For example, ask “Use concise replies as the rule for this group only.” Review the complete change and
confirm from the requesting account in the same Topic within ten minutes.
Delegated changes require a fresh Telegram role check at the request and again
at confirmation. If verification fails, the change is refused. A group role
does not permit publishing global skills or changing workspace instructions.

When Telo receives a departure or removal event, it blocks that person's work
in this group while preserving their workspace account, direct messages and
other groups. A new membership event allows new work. Cancelled work stays
cancelled. Removing the bot deactivates the group until it is linked again.

## 在群里提问

- `/ask@your_bot 请总结本话题的结论`
- `@your_bot 这个 PR 的主要变化是什么？`
- Reply 一条机器人消息继续讨论，或 Reply 群友的消息并 `@your_bot` 让机器人结合该消息正文与附件作答（原消息仅作为参考内容，不会赋予原发送者工作区权限）。

将 `your_bot` 替换为实际用户名。Telegram 隐私模式可能导致普通 @提及无法送达；优先使用带机器人用户名的命令或 Reply。群内交互式回答默认会直接 Reply 触发消息，方便在活跃群聊中区分对象。

### Enable direct @mentions without making the bot an administrator

The **Group @mentions** guide on **Groups & Members** is available before
and after linking. The bot can remain a regular group member:

1. Open **@BotFather** and send `/setprivacy`.
2. Select your bot and choose **Disable**.
3. Remove the bot from the group, then add it again.
4. Use **Groups & Members → Groups → New** and send the new `/link` command in the group. Wait
   for **Group linked**, then open the group row's pencil icon (**Edit**), choose
   **Recheck bot visibility** and test
   `@your_bot hi` with your actual bot username.

Removing the bot marks the saved Telo group link inactive. Re-adding it in
Telegram does not restore that link; relinking is required even if privacy mode
is already disabled. Inactive group rows show this reminder.

Making the bot a group administrator is an alternative. Message collection is
not required for direct mentions. While privacy mode is enabled, use
`/ask@your_bot hi` or reply to a bot message. See
[Telegram's privacy-mode guide](https://core.telegram.org/bots/features#privacy-mode).
The person sending the group-link command must still be a Telegram group
administrator and an active workspace member.

机器人不会回应其他机器人的命令、机器人作者的消息、匿名发送者或无关群消息。能看到群内机器人回复，不代表已经成为工作区成员。

## Topic 与自然追问

Discussions stay within the current group and Topic. Unbound groups keep personal
repository choices per Topic. Bound groups share one list of equally ranked repositories
across all Topics. Replying to a retained bot answer joins that public discussion.

明确提问得到回答后，在 Telegram 能送达普通消息的前提下，同一成员可在约五分钟内用“再详细点”“换成英文”等清楚追问继续（也支持附带简短说明文字的截图/文件追问），无需重新 @。其他成员发言不会接管你的讨论。指向别人或无关的消息会结束自动关注。

答案还在生成时、`/recap` 之后、超过窗口或机器人无法判断对象时，重新显式提问或 Reply。群组回答只发送最终结果，不显示私聊式实时预览；若群内处理超过数秒，机器人可能会在触发消息上轻点一个 `👀` 表情表示正在处理（不代表审批或完成）。群内审批按钮点击后会自动同步状态并移除按钮，避免重复操作。

## Use forwarded messages as references

Send `@your_bot save this` (or another clear request), then forward the text,
photo or document within one minute from the same account in the same group and
Topic. When Telegram delivers the forward, the assistant checks whether it supplies
the reference for your request, including while the earlier answer is still being
generated. An answer already in progress may arrive first. Unrelated forwards stay
silent; a forward alone does not start a group conversation.

You can also reply to the forwarded message with `@your_bot save this` or
`/ask@your_bot summarize this`. The reply includes the forwarded content even if
ordinary message collection was disabled. Mentions and commands inside the original
forward are quoted content. The original sender receives no workspace permissions.
Saving still follows your workspace permissions and any required approvals.

## Manage group message collection

Linking or relinking a group enables received-message collection by default.
The link dialog explains this before you send the command, and Telo records
the verified group administrator and time. Collected messages can include people
who are not workspace members and can be used for group context, interactive history
lookups in the same group/Topic, and recaps.
Let group members know the purpose and retention period.

Telegram must deliver the messages first. Disable privacy mode and re-add the bot,
or make it a group administrator, then relink and open the group row's **Edit**
dialog to choose **Recheck bot visibility**.
This refreshes visibility without changing your collection choice. Telo cannot
read messages from before the bot joined or messages Telegram never delivered.

In **Groups & Members**, open the group row's pencil icon (**Edit**) and choose
**Disable message collection**, or ask “Disable message collection in this group” as a workspace administrator or delegated group administrator, to stop collecting future ordinary messages.
Directed requests still work. Existing retained data follows the retention policy;
turning collection off does not delete it. Choose **Enable message collection** or
ask “Enable message collection in this group” to turn it back on. Existing groups keep their saved collection
choice until you change it or relink; the new default does not override an opt-out.

## 总结与权限边界

`/recap` 总结当前授权消息。明确“最近七天”“只总结这个 Topic”“列出决策和阻塞”等要求，有助于限定范围。定期总结见 [定时任务与报告](workflows.md)。

Everyone in the group can see group replies. Private chat history stays
separate. Use private chat for sensitive questions. A [bound repository](#bind-a-repository-for-feedback)
can supply interactive answers to the whole group. [Private repository reports](workflows.md)
require a workspace owner or admin as the workflow owner.

共享记忆以群和 Topic 隔离，不会因为用户在私聊讲过同一件事就自动公开。详见 [记忆与隐私](memory-and-privacy.md)。
