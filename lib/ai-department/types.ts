/** Provider-neutral types for the persisted AI conversation/tool format. */
export type AiTextBlock = { type: "text"; text: string; thought?: boolean; thoughtSignature?: string };
export type AiToolUseBlock = {
  type: "tool_use";
  id: string;
  name: string;
  input: unknown;
  thoughtSignature?: string;
};
export type AiToolResultBlock = {
  type: "tool_result";
  tool_use_id: string;
  content: string;
  is_error?: boolean;
};
export type AiContentBlock = AiTextBlock | AiToolUseBlock | AiToolResultBlock;
export type AiMessage = { role: "user" | "assistant"; content: string | AiContentBlock[] };

export type AiFunctionTool = {
  name: string;
  description?: string;
  input_schema: unknown;
};
export type AiWebSearchTool = {
  type: `web_search_${string}`;
  name: string;
  max_uses?: number;
};
export type AiTool = AiFunctionTool | AiWebSearchTool;
