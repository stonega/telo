import { type Delivery, type Deployment, requireThat } from "../domain.ts";
import type { SetupService } from "../setup/service.ts";

export async function verifyGroupReporter(
  setup: SetupService,
  deployment: Deployment,
  item: Delivery,
) {
  let verified = false;
  try {
    const client = await setup.client(deployment);
    const member = await client.call<{
      status: string;
      is_member?: boolean;
      user?: { id: number; is_bot: boolean };
    }>("getChatMember", {
      chat_id: Number(item.chatId),
      user_id: Number(item.actor),
    });
    verified =
      String(member.user?.id) === item.actor &&
      member.user?.is_bot === false &&
      (["creator", "administrator", "member"].includes(member.status) ||
        (member.status === "restricted" && member.is_member === true));
  } catch {
    // A failed lookup grants no publishing authority.
  }
  requireThat(verified, "group_issue_membership_required", 403);
}
