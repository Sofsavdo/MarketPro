import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, type Content, type Part, type Tool as GeminiTool } from "@google/genai";

/**
 * Provider adapter: uses Gemini directly when explicitly selected, or as a
 * fallback when the Anthropic API is unavailable (out of credit, overloaded,
 * rate-limited). It translates enough of the request/response shape that the
 * orchestrator/specialist loops in orchestrator.ts don't need to know which
 * provider actually answered. It engages when GEMINI_API_KEY is set, either
 * as the selected provider or as a fallback. With no Gemini key, Anthropic
 * failures surface directly.
 *
 * This is deliberately not a full multi-provider abstraction — it converts
 * only what AI_DEPARTMENT_TOOLS and the orchestrator's own delegate_to_agent
 * tool actually use (JSON-Schema function tools, Anthropic's hosted
 * web_search, plain text/tool_use/tool_result turns). Thinking blocks are
 * dropped on the way in (Gemini has no equivalent) and never produced on the
 * way out.
 */

export type ModelResponse = {
  content: Anthropic.ContentBlock[];
  stop_reason: Anthropic.Message["stop_reason"];
};

export type CreateMessageParams = {
  model: string;
  max_tokens: number;
  system: string;
  messages: Anthropic.MessageParam[];
  tools: Anthropic.ToolUnion[];
  thinking?: Anthropic.ThinkingConfigParam;
  output_config?: Anthropic.MessageCreateParams["output_config"];
};

function shouldFallbackToGemini(err: unknown): boolean {
  if (err instanceof Anthropic.APIError) {
    // A bad/missing Anthropic key should not block the department when the
    // workspace has a separately configured Gemini key. This is especially
    // useful when Gemini is the intended provider and Anthropic is optional.
    if (err.status === 401) return true;
    // "credit balance too low" is a 400 invalid_request_error — the one
    // case this fallback exists for in the first place.
    if (err.status === 400 && /credit balance/i.test(err.message)) return true;
    if (err.status === 429) return true;
    if (err.status === 529) return true;
    if (typeof err.status === "number" && err.status >= 500) return true;
    return false;
  }
  // Network-level failures (fetch throwing, DNS, timeout) never reach the
  // API at all, so there's no status to check — worth failing over too.
  return true;
}

let genAI: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!genAI) genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return genAI;
}

function toGeminiTools(tools: Anthropic.ToolUnion[]): GeminiTool[] {
  const functionDeclarations: { name: string; description?: string; parametersJsonSchema?: unknown }[] = [];
  let hasWebSearch = false;

  for (const tool of tools) {
    if ("type" in tool && typeof tool.type === "string" && tool.type.startsWith("web_search")) {
      hasWebSearch = true;
      continue;
    }
    const t = tool as Anthropic.Tool;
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

/** Anthropic's tool_result blocks reference tool_use_id, not the tool's
 * name — Gemini's functionResponse needs the name instead, so this scans
 * every prior tool_use block in the conversation to resolve one to the
 * other before converting message history. */
function buildToolNameById(messages: Anthropic.MessageParam[]): Map<string, string> {
  const byId = new Map<string, string>();
  for (const message of messages) {
    if (!Array.isArray(message.content)) continue;
    for (const block of message.content) {
      if (block.type === "tool_use") byId.set(block.id, block.name);
    }
  }
  return byId;
}

function toGeminiContents(messages: Anthropic.MessageParam[]): Content[] {
  const toolNameById = buildToolNameById(messages);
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
        parts.push({ text: block.text });
      } else if (block.type === "tool_use") {
        parts.push({ functionCall: { name: block.name, args: block.input as Record<string, unknown> } });
      } else if (block.type === "tool_result") {
        const name = toolNameById.get(block.tool_use_id) ?? "unknown_function";
        const resultText =
          typeof block.content === "string"
            ? block.content
            : (block.content ?? [])
                .map((c) => (c.type === "text" ? c.text : ""))
                .join("\n");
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
  candidates?: { content?: Content }[];
}): ModelResponse {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const content: Anthropic.ContentBlock[] = [];
  let toolCallCount = 0;

  for (const part of parts) {
    if (part.text) {
      content.push({ type: "text", text: part.text, citations: null } as Anthropic.TextBlock);
    } else if (part.functionCall) {
      toolCallCount++;
      content.push({
        type: "tool_use",
        id: `gemini_${part.functionCall.name ?? "call"}_${Date.now()}_${toolCallCount}`,
        name: part.functionCall.name ?? "",
        input: part.functionCall.args ?? {},
      } as Anthropic.ToolUseBlock);
    }
  }

  return {
    content,
    stop_reason: toolCallCount > 0 ? "tool_use" : "end_turn",
  };
}

async function callGemini(params: CreateMessageParams): Promise<ModelResponse> {
  if (!process.env.GEMINI_API_KEY) throw new Error("AI provayder sozlanmagan. Railway Variables’da GEMINI_API_KEY yoki amaldagi ANTHROPIC_API_KEY kiriting.");
  const ai = getGenAI();
  // Keep this default aligned with the supported model for the configured
  // Gemini API key; override it in Railway with GEMINI_MODEL if needed.
  const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";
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

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: toGeminiContents(params.messages),
      config: {
        systemInstruction: `${params.system}${searchCapabilityNote}`,
        tools: tools.length > 0 ? tools : undefined,
        maxOutputTokens: params.max_tokens,
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "noma’lum xato";
    if (/api key|api_key|x-api-key|unauthorized|permission denied/i.test(detail)) {
      throw new Error("Gemini API kaliti yaroqsiz yoki ruxsatsiz. Railway Variables’dagi GEMINI_API_KEY qiymatini tekshiring; kalitni chatga yubormang.");
    }
    throw error;
  }

  return fromGeminiResponse(response);
}

/**
 * Drop-in replacement for `anthropic.messages.create(...)` in
 * orchestrator.ts — tries Anthropic first and only reaches for Gemini on a
 * failure worth failing over (see shouldFallbackToGemini). Returns just the
 * two fields callers actually read (`content`, `stop_reason`), so the
 * calling loop doesn't need to know which provider answered.
 */
export async function createMessageWithFallback(
  anthropic: Anthropic | null,
  params: CreateMessageParams,
): Promise<ModelResponse> {
  const preferredProvider = (
    process.env.AI_DEPARTMENT_PROVIDER ?? (anthropic ? "anthropic" : "gemini")
  ).toLowerCase();
  if (preferredProvider === "gemini") return callGemini(params);
  if (preferredProvider !== "anthropic") {
    throw new Error("AI_DEPARTMENT_PROVIDER qiymati 'anthropic' yoki 'gemini' bo‘lishi kerak.");
  }
  if (!anthropic) {
    throw new Error("Anthropic client sozlanmagan. AI_DEPARTMENT_PROVIDER yoki API kalitini tekshiring.");
  }
  try {
    const response = await anthropic.messages.create({
      model: params.model,
      max_tokens: params.max_tokens,
      system: params.system,
      messages: params.messages,
      tools: params.tools,
      thinking: params.thinking,
      output_config: params.output_config,
    } as Anthropic.MessageCreateParamsNonStreaming);
    return { content: response.content, stop_reason: response.stop_reason };
  } catch (err) {
    if (err instanceof Anthropic.APIError && err.status === 401 && !process.env.GEMINI_API_KEY) {
      throw new Error("Anthropic API key yaroqsiz (401). Railway Variables’da amaldagi ANTHROPIC_API_KEY yoki GEMINI_API_KEY kiriting; keyin redeploy qiling.");
    }
    if (!process.env.GEMINI_API_KEY || !shouldFallbackToGemini(err)) throw err;
    console.error(
      "[ai-department] Anthropic call failed, falling back to Gemini:",
      err instanceof Error ? err.message : err,
    );
    try {
      return await callGemini(params);
    } catch (fallbackError) {
      if (fallbackError instanceof Error && fallbackError.message.startsWith("Gemini API kaliti")) throw fallbackError;
      if (err instanceof Anthropic.APIError && err.status === 401) {
        throw new Error("Anthropic API key yaroqsiz (401), Gemini zaxira ulanishi ham javob bermadi. Railway Variables’da GEMINI_API_KEY’ni tekshiring yoki amaldagi ANTHROPIC_API_KEY ulang.");
      }
      throw fallbackError;
    }
  }
}
