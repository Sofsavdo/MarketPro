import { listConversations } from "@/lib/ai-department/chat-actions";
import { getAiProviderStatus } from "@/lib/ai-department/data-actions";
import { AiChat } from "@/components/admin/ai-chat";

export default async function AiDepartmentChatPage() {
  const [conversations, providerStatus] = await Promise.all([listConversations(), getAiProviderStatus()]);

  return <AiChat initialConversations={conversations} providerStatus={providerStatus} />;
}
