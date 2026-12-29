"use server";

import type { AiMessage } from "@/lib/ai-department/types";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createAdminClient } from "@/lib/supabase/server";
import { runOrchestrator, runDirectAgentChat, type SpecialistRun } from "@/lib/ai-department/orchestrator";
import { repairDanglingToolUse } from "@/lib/ai-department/repair";

export type ChatMessage = AiMessage;

/** Every admin chat uses the orchestrator; specialists remain internal implementation details. */
export async function createConversation(): Promise<string> {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("ai_conversations")
    .insert({ messages: [], agent_key: null, channel: "web" })
    .select("id")
    .single();
  if (error) throw error;
  revalidatePath("/admin/ai-department");
  return data.id;
}

export async function listConversations() {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data } = await admin
    .from("ai_conversations")
    .select("id, title, updated_at")
    .eq("channel", "web")
    .is("agent_key", null)
    .order("updated_at", { ascending: false })
    .limit(30);
  return data ?? [];
}

export async function getConversation(id: string) {
  await requireAdmin();
  const admin = await createAdminClient();
  const { data } = await admin.from("ai_conversations").select("*").eq("id", id).maybeSingle();
  if (!data?.processing || Date.now() - new Date(data.updated_at).getTime() < 20 * 60 * 1000) return data;

  const messages = (data.messages as unknown as AiMessage[]) ?? [];
  messages.push({
    role: "assistant",
    content: "Bu topshiriq serverda yakunlanmay qolgan. Xabar saqlangan — davom ettirish uchun qayta yuboring.",
  });
  const { error } = await admin
    .from("ai_conversations")
    .update({ messages: messages as unknown as never, processing: false, live_specialist_runs: [] as unknown as never })
    .eq("id", id)
    .eq("processing", true);
  if (error) throw error;
  return { ...data, messages, processing: false, live_specialist_runs: [] };
}

/**
 * A real turn — the orchestrator delegating to several specialists, each
 * doing its own multi-step research/writing — can take minutes. Running
 * that inside one synchronous request means the browser (or an
 * intermediate proxy) gives up long before it's done, which is exactly
 * what was happening: the client was seeing "An unexpected response was
 * received from the server" after the connection was closed out from
 * under it, even though the server kept working. So `sendChatMessage`
 * only does the fast part synchronously (persist the user's message,
 * mark the conversation as processing) and returns immediately; the
 * actual orchestration runs in the background on this same long-running
 * server process (not a serverless function — the process survives past
 * the request), persisting its own progress via the hooks below. The
 * chat UI polls `getConversation` and renders `live_specialist_runs` /
 * `processing` until the turn finishes.
 */
export async function sendChatMessage(conversationId: string, userText: string): Promise<void> {
  await requireAdmin();
  const admin = await createAdminClient();

  const { data: conversation } = await admin
    .from("ai_conversations")
    .select("*")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conversation) throw new Error("conversation_not_found");

  const messages = (conversation.messages as unknown as AiMessage[]) ?? [];
  repairDanglingToolUse(messages);
  messages.push({ role: "user", content: userText });

  const title = conversation.title ?? userText.slice(0, 60);

  await admin
    .from("ai_conversations")
    .update({ messages: messages as unknown as never, title, processing: true })
    .eq("id", conversationId);

  revalidatePath("/admin/ai-department");

  // Deliberately not awaited — see the doc comment above.
  void runTurnInBackground(admin, conversationId, messages, title, conversation.agent_key);
}

async function runTurnInBackground(
  admin: Awaited<ReturnType<typeof createAdminClient>>,
  conversationId: string,
  messages: AiMessage[],
  title: string,
  agentKey: string | null,
): Promise<void> {
  const liveRuns: SpecialistRun[] = [];
  try {
    if (agentKey) {
      // Direct 1:1 chat — no delegation fan-out, so no live-run hooks needed.
      await runDirectAgentChat(agentKey, messages);
    } else {
      await runOrchestrator(messages, {
        onDelegationStarted: async (msgs) => {
          // Persist the delegation itself immediately — if everything after
          // this crashes, the conversation still shows a (repairable) record
          // that this turn was attempted, instead of vanishing entirely.
          await admin
            .from("ai_conversations")
            .update({ messages: msgs as unknown as never, title, live_specialist_runs: [] as unknown as never })
            .eq("id", conversationId);
        },
        onSpecialistDone: async (run) => {
          liveRuns.push(run);
          await admin
            .from("ai_conversations")
            .update({ live_specialist_runs: liveRuns as unknown as never })
            .eq("id", conversationId);
        },
      });
    }

    await admin
      .from("ai_conversations")
      .update({
        messages: messages as unknown as never,
        title,
        live_specialist_runs: [] as unknown as never,
        processing: false,
      })
      .eq("id", conversationId);
  } catch (err) {
    console.error("[ai-department] turn failed:", err);
    // runOrchestrator mutates `messages` as it goes — if it threw mid-loop
    // (e.g. a specialist's own call failed after the orchestrator's
    // delegation turn was already appended), the array can already end on
    // an assistant message with unresolved tool_use blocks. Pushing a
    // second assistant text turn straight after that is invalid (two
    // assistant turns with no tool_result between them breaks every future
    // request against this conversation, on either provider) — close out
    // any dangling calls first, exactly as done for a fresh user turn.
    repairDanglingToolUse(messages);
    messages.push({
      role: "assistant",
      content: [
        {
          type: "text",
          text: `Xatolik: ${err instanceof Error ? err.message : "noma'lum xatolik"}. Iltimos, qayta urinib ko'ring.`,
        },
      ],
    });
    await admin
      .from("ai_conversations")
      .update({
        messages: messages as unknown as never,
        title,
        live_specialist_runs: [] as unknown as never,
        processing: false,
      })
      .eq("id", conversationId);
  }
}
