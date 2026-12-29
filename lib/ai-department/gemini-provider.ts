import { GoogleGenAI, type Content, type Part, type Tool as GeminiTool } from "@google/genai";
import type { AiContentBlock, AiMessage, AiTool, AiFunctionTool } from "@/lib/ai-department/types";

/**
 * Gemini-only provider adapter. It translates the persisted conversation and
 * tool-call format used by the orchestrator into Gemini API requests.
 *
 * This is deliberately not a full multi-provider abstraction — it converts
 * only what AI_DEPARTMENT_TOOLS and the orchestrator's own delegate_to_agent
 * tool actually use (JSON-Schema function tools, Google Search grounding,
 * and plain text/function-call/function-result turns).
 */

export type ModelResponse = {
  content: AiContentBlock[];
  stop_reason: "tool_use" | "end_turn";
};

export type CreateMessageParams = {
  max_tokens: number;
  system: string;
  messages: AiMessage[];
  tools: AiTool[];
};

let genAI: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!genAI) genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return genAI;
}

function toGeminiTools(tools: AiTool[]): GeminiTool[] {
  const functionDeclarations: { name: string; description?: string; parametersJsonSchema?: unknown }[] = [];
  let hasWebSearch = false;

  for (const tool of tools) {
    if ("type" in tool && typeof tool.type === "string" && tool.type.startsWith("web_search")) {
      hasWebSearch = true;
      continue;
    }
    const t = tool as AiFunctionTool;
    functionDeclarations.push({
      name: t.name,
      description: t.description,
      parametersJsonSchema: t.input_schema,
    });
  }

  const geminiTools: GeminiTool[] = [];
  if (functionDeclarations.length > 0) {
    geminiTools.push({ functionDeclarations });
  } else if (hasWebSearch) {
    // Gemini does not allow Google Search grounding and custom function
    // declarations in the same request. Keep persistence tools available;
    // callGemini adds an explicit system note so the model does not pretend
    // it searched when this combination forced search off.
    geminiTools.push({ googleSearch: {} });
  }
  return geminiTools;
}

/** Persisted tool_result blocks reference tool_use_id, not the tool's
 * name — Gemini's functionResponse needs the name instead, so this scans
 * every prior tool_use block in the conversation to resolve one to the
 * other before converting message history. */
function buildToolNameById(messages: AiMessage[]): Map<string, string> {
  const byId = new Map<string, string>();
  for (const message of messages) {
    if (!Array.isArray(message.content)) continue;
    for (const block of message.content) {
      if (block.type === "tool_use") byId.set(block.id, block.name);
    }
  }
  return byId;
}

function toGeminiContents(messages: AiMessage[]): Content[] {
  const toolNameById = buildToolNameById(messages);
  // Older transcripts were saved before thought signatures were preserved.
  // Remove those unmatched historical calls and their results from the API
  // replay; they already ran and must not poison new turns.
  const unsignedToolUseIds = new Set(
    messages.flatMap((message) =>
      message.role === "assistant" && Array.isArray(message.content)
        ? message.content
            .filter((block) => block.type === "tool_use" && !block.thoughtSignature)
            .map((block) => (block as { id: string }).id)
        : [],
    ),
  );
  const contents: Content[] = [];

  for (const message of messages) {
    const role = message.role === "assistant" ? "model" : "user";

    if (typeof message.content === "string") {
      contents.push({ role, parts: [{ text: message.content }] });
      continue;
    }

    const parts: Part[] = [];
    for (const block of message.content) {
      if (block.type === "text") {
        parts.push({
          text: block.text,
          ...(block.thought ? { thought: true } : {}),
          ...(block.thoughtSignature ? { thoughtSignature: block.thoughtSignature } : {}),
        });
      } else if (block.type === "tool_use") {
        if (unsignedToolUseIds.has(block.id)) continue;
        parts.push({
          functionCall: { name: block.name, args: block.input as Record<string, unknown> },
          thoughtSignature: block.thoughtSignature,
        });
      } else if (block.type === "tool_result") {
        if (unsignedToolUseIds.has(block.tool_use_id)) continue;
        const name = toolNameById.get(block.tool_use_id) ?? "unknown_function";
        const resultText = block.content;
        parts.push({
          functionResponse: {
            name,
            response: block.is_error ? { error: resultText } : { output: resultText },
          },
        });
      }
      // thinking/redacted_thinking blocks: Gemini has no equivalent, dropped.
    }
    if (parts.length > 0) contents.push({ role, parts });
  }

  return contents;
}

function fromGeminiResponse(response: {
  candidates?: { content?: Content; finishReason?: string }[];
}): ModelResponse {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const content: AiContentBlock[] = [];
  let toolCallCount = 0;

  for (const part of parts) {
    if (part.text) {
      content.push({
        type: "text",
        text: part.text,
        ...(part.thought ? { thought: true } : {}),
        ...(part.thoughtSignature ? { thoughtSignature: part.thoughtSignature } : {}),
      });
    } else if (part.functionCall) {
      toolCallCount++;
      content.push({
        type: "tool_use",
        id: `gemini_${part.functionCall.name ?? "call"}_${Date.now()}_${toolCallCount}`,
        name: part.functionCall.name ?? "",
        input: part.functionCall.args ?? {},
        ...(part.thoughtSignature ? { thoughtSignature: part.thoughtSignature } : {}),
      });
    }
  }

  if (content.length === 0) {
    const finishReason = response.candidates?.[0]?.finishReason;
    throw new Error(
      finishReason
        ? `Gemini matn qaytarmadi (finishReason: ${finishReason}). Qisqaroq topshiriq yuboring.`
        : "Gemini bo‘sh javob qaytardi. Qayta yuboring.",
    );
  }

  return {
    content,
    stop_reason: toolCallCount > 0 ? "tool_use" : "end_turn",
  };
}

async function callGemini(params: CreateMessageParams): Promise<ModelResponse> {
  if (!process.env.GEMINI_API_KEY) throw new Error("AI yordamchi uchun Railway Variables’da GEMINI_API_KEY sozlanmagan.");
  const ai = getGenAI();
  const primaryModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const fallbackModel = primaryModel === "gemini-3.5-flash-lite" ? "gemini-3.6-flash" : "gemini-3.5-flash-lite";
  const models = [...new Set([primaryModel, fallbackModel])];
  const tools = toGeminiTools(params.tools);
  const hasSearch = params.tools.some(
    (tool) => "type" in tool && typeof tool.type === "string" && tool.type.startsWith("web_search"),
  );
  const hasCustomFunctions = params.tools.some(
    (tool) => !("type" in tool && typeof tool.type === "string" && tool.type.startsWith("web_search")),
  );
  const searchCapabilityNote =
    hasSearch && hasCustomFunctions
      ? "\n\n=== GEMINI PROVIDER LIMIT ===\nUshbu so‘rovda saqlash/yangilash funksiyalari ham bor. Gemini API qidiruvni bu funksiyalar bilan birga yoqmaydi, shu sabab bu chaqiruvda jonli web qidiruv mavjud emas. Joriy fakt, raqobatchi yoki trendni qidirgan deb da’vo qilma va manbasiz yangilikni fakt sifatida bermagin; keyingi so‘rovda faqat qidiruv kerak bo‘lsa, uni alohida tekshirish zarurligini aniq ayt.\n"
      : "";

  let lastError: unknown;
  for (let index = 0; index < models.length; index++) {
    const model = models[index];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: toGeminiContents(params.messages),
        config: {
          systemInstruction: `${params.system}${searchCapabilityNote}`,
          tools: tools.length > 0 ? tools : undefined,
          maxOutputTokens: params.max_tokens,
          httpOptions: { timeout: 15_000 },
        },
      });
      return fromGeminiResponse(response);
    } catch (error) {
      lastError = error;
    const detail = error instanceof Error ? error.message : "noma’lum xato";
    if (/api key|api_key|x-api-key|unauthorized|permission denied/i.test(detail)) {
      throw new Error("Gemini API kaliti yaroqsiz yoki ruxsatsiz. Railway Variables’dagi GEMINI_API_KEY qiymatini tekshiring; kalitni chatga yubormang.");
    }
      const status = typeof error === "object" && error !== null && "status" in error
        ? Number((error as { status?: unknown }).status)
        : NaN;
      const retryable = [404, 429, 500, 502, 503, 504].includes(status);
      if (!retryable || index === models.length - 1) throw error;
      console.warn(`[ai-department] Gemini ${model} returned ${status}; trying ${models[index + 1]}.`);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Gemini javob bermadi.");
}

/**
 * Calls Gemini and returns the two fields the orchestration loops consume.
 */
export async function createGeminiMessage(params: CreateMessageParams): Promise<ModelResponse> {
  return callGemini(params);
}
