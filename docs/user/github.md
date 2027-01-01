# 连接和使用 GitHub

连接分为两层：管理员为工作区安装 GitHub App 并选择仓库；成员验证自己的 GitHub 身份。工作区连接不会替成员完成账号验证。

## 管理员：连接仓库

1. 在首次设置点击 **Connect GitHub**，或打开 **Settings → GitHub**。
2. 首次使用时创建 GitHub App。默认是个人所有；如需组织所有，在 GitHub 设置中选择 **Create GitHub App → Organization** 并填写组织名。
3. 核对 App 名称和安装范围。个人所有的 App 需要安装到组织时，创建时允许安装到其他 GitHub 账号。
4. 到 GitHub 确认创建，再完成用户授权和安装。组织可能要求 owner 审批。
5. 在 GitHub 选择目标仓库并返回。首次设置会尝试连接唯一可用的 installation；存在多个时，到 GitHub 设置中明确选择 installation 和仓库，再点击 **Connect selected repositories**。
6. 确认面板列出正确仓库。

新建 App 的凭据由 Telo 加密保存，无需下载图标、手工粘贴私钥或创建个人访问令牌。授权流程十分钟有效，保持同一个登录浏览器和站点地址；过期后从面板重新开始。

GitHub 的 **Authorized GitHub Apps** 仅表示身份授权；**Installed GitHub Apps** 才表示 App 已安装。两个步骤均完成后才有仓库访问。

### App 权限与仓库变更

完整工作流使用 Contents、Issues、Pull requests、Repository creation 的读写权限和 Metadata 只读权限；成员目录还使用组织 Members 只读权限。新 App 会预填这些权限。

已有 App 增加权限后，需要在 GitHub installation 接受新权限，组织可能需要 owner 批准。仅在 Telo 重新连接不能授予缺失权限。

仓库重命名会按已选仓库的数字身份更新。开启 **All repositories (auto-sync)** 模式的工作区会自动同步 GitHub App 可访问的新建或新增仓库（通过后台定期同步、GitHub Webhook、以及打开面板刷新），并触发已绑定成员的权限刷新；仅选择指定仓库的工作区仍保持已选范围，不会自动加入其他仓库。

在管理面板的 **Settings → GitHub** 中，可以随时点击 **Sync repositories** 立即同步、点击 **Auto-sync all repositories** / **Use selected only** 切换同步模式，或点击 **Change repositories** 重新选择仓库。工作区管理员也可以在 Telegram 机器人私聊中直接让机器人同步工作区仓库或开启“所有仓库自动同步”。GitHub 中的 **All repositories** 会授权其范围内的仓库，选择前确认符合预期。

## 成员：验证自己的账号

1. Join the workspace, then ask “Connect my GitHub account” in the bot's private chat.
2. 打开授权链接，在 GitHub 确认账号和授权。
3. 返回原 Telegram 私聊，核对显示的 GitHub 登录名并点击 **Connect account**。

仅浏览器授权不会完成绑定。无需另建面板账号。With multiple workspaces, ask to switch to the intended workspace first；同一 GitHub 身份在一个工作区只能关联一个成员。

Ask “Refresh my GitHub permissions” to sync immediately; the worker also refreshes periodically. Ask “Disconnect my GitHub account” to remove your connection and invalidate pending work. Disconnecting does not restore wider access.

连接后的读取需要 GitHub 读权限，Codex 修改仓库需要已验证的写权限。GitHub admin 身份不会提升工作区角色，管理员代选的 GitHub 资料也不能替代本人验证。

[Public code investigations](codex.md#investigate-public-github-code) do not
require a GitHub account link or App installation.

## 查询仓库、Issue 和 PR

Ask “Help me choose a repository”, or name `owner/repository` in each request.

- “列出 example/app 本周合并的 PR，附日期和链接。”
- “example/app 的 Issue #42 现在是什么状态？”
- “比较 PR #12 和 #15 的代码改动、审查意见和未解决问题。”
- “Show the current stars, forks and watchers for example/app, with its link and retrieval time.”

Repository statistics use the connected GitHub App's existing Metadata read
permission. Watchers are users subscribed to repository notifications. The
report provides current totals; historical counts and daily changes require
separate verified evidence. These queries also work in repository schedules.

GitHub 连接本身支持元数据、PR 改动及审查记录查询，不要求启动 Code Truth。理解仓库中更广泛的源码，使用 [Code Truth](code-truth.md)。分页、缺失补丁或截断会限制结论，可以要求继续查询并说明覆盖范围。

For private repositories, link your GitHub account and keep its read permission
current, even if you own or administer the workspace. Without a prior link,
only explicitly public repositories are available through the workspace connection.
If you lose access, Telo also checks earlier answers before using them in a
follow-up or delivering a queued reply.

Use private chat for a private repository, or ask a workspace administrator
to [bind it to a group](groups.md#bind-a-repository-for-feedback) whose entire
audience can see its contents. Group reads require current access through
the requester's linked GitHub account. PR actions retain their own write and
approval checks. See [scheduled reports](workflows.md) for publication rules.

## 创建 Issue

例如：“在 example/app 创建登录超时问题的 Issue，复现步骤是……”。

For workspace members, supervised mode shows the repository, title and body.
Choose **Approve** within 15 minutes or **Reject**. Check-in and Full auto
can submit issues automatically. In a group with a bound repository, people
without workspace accounts can [submit feedback](groups.md#submit-feedback-without-a-workspace-account)
with a separate confirmation. This grants no repository read access.

标题最多 256 字符、正文最多 3,000 字符，当前不包含标签和指派人。以 App 身份发布，可能通知仓库订阅者。结果未知时先查 GitHub，避免重复创建。

## 合并或关闭 PR

例如：“将 example/app 的 PR #12 用 squash 合并”，或“关闭 PR #15”。

提案会显示 PR、目标分支、操作；合并还显示当前 head commit 和 merge/squash/rebase 方法。每个 PR 单独由请求本人确认。请求者需满足工作区角色或已验证 GitHub 写权限条件；已绑定账号还必须通过当前上游权限检查。

合并前 PR 发生变化会使提案失效，需要重新检查。不会自动绕过 GitHub 分支规则；草稿 PR、merge queue 等情况可能需要 GitHub 自己的流程。关闭不会合并或删除分支。

Codex 创建 PR 不代表授权合并。使用消息上的 **Review / Merge** 会打开 GitHub 页面，不会仅因点击链接而执行合并。

## 创建新仓库

例如：“创建一个名为 new-service 的私有仓库，初始化 README”，或“创建一个公开仓库 docs-site”。

请求者必须先在机器人私聊中验证自己的 GitHub 账号（`/github`），并在十五分钟内本人点击 **Approve** 确认仓库归属、名称、可见性（默认 `private`）及初始化选项。私有或内部仓库需在私聊中发起。

- **个人账号连接**：仅该个人 GitHub 账号本人可在该账号下创建新仓库（支持 `private` / `public`）；工作区其他成员（含工作区管理员）不可代建。
- **GitHub 组织连接**：使用请求者本人的已验证 GitHub 账号在组织下创建，遵循组织本身的权限设置（组织 owner、成员建库权限及公开/私有/内部可见性限制等）。

新建 GitHub App 会预填 **Repository permissions → Repository creation: Read and write** 权限；已有 App 需在 GitHub App 设置中补充 **Repository creation: Read and write**（或 **Administration: Read and write**）并在对应 installation 接受权限更新。开启“所有仓库自动同步”的工作区会在创建成功后立即将该仓库纳入工作区连接列表；仅选择指定仓库的工作区保持原选择并在消息中返回新仓库链接。

## 开发与审查

[Codex](codex.md) 用于实现修改并生成 PR；[Review Bot](review-bot.md) 用于自动审查和同一 PR 上的明确修复。它们均需额外启用。权限失败见 [排障指南](troubleshooting.md)。

### Codex execution environment

Deployment operators can select Docker, OpenSandbox or **Native VPS** under
**Plugins → Codex → Runtime → Edit**. Native VPS uses the Codex CLI and development
tools installed on a dedicated host and executes trusted repositories with its
service user's permissions. It requires a prepared host service; saving the option
does not install it. Provider/ChatGPT sign-in, repository permissions, progress,
Stop and PR publication use the existing Codex settings and task flow. Docker
remains the default. Runtime changes wait for retained tasks to be cleaned up.

## Personal repository notifications

See [GitHub notifications](github-notifications.md) to receive private Telegram
notifications for new PRs and issues, manage subscriptions and configure delivery.
