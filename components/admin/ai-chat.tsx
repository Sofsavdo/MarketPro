"use client";

import { useState, useTransition, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Send, Plus, Loader2, ChevronDown, Sparkles, Search, Clapperboard, Timer, Bot } from "lucide-react";
import {
  createConversation,
  getConversation,
  sendChatMessage,
  type ChatMessage,
} from "@/lib/ai-department/chat-actions";
import { getAgentNameMap, listAgentsForAdmin } from "@/lib/ai-department/data-actions";

type ConversationSummary = { id: string; title: string | null; agent_key: string | null; updated_at: string };
type AgentOption = { key: string; name: string; role_title: string };
type ProviderStatus = { provider: string; ready: boolean; detail: string };

const QUICK_STARTS = [
  {
    title: "G‘oya topish",
    detail: "Pul va tadbirkorlik bo‘yicha 5 ta farqli mavzu",
    icon: Sparkles,
    prompt:
      "@amaliy.biznes uchun pul va tadbirkorlik bo‘yicha 5 ta bir-biridan farqli qisqa video g‘oyasi ber. Har biriga aniq auditoriya, hook, bitta asosiy xulosa va nima uchun odam saqlashi yoki ulashishini yoz. Takror g‘oyalarni oldin tekshir va natijani bazaga saqla.",
  },
  {
    title: "Video ssenariy",
    detail: "Bitta mavzuni tabiiy 45–60 soniyaga aylantirish",
    icon: Clapperboard,
    prompt:
      "@amaliy.biznes uchun pul yoki tadbirkorlikka oid bitta original 45–60 soniyalik Reels/Shorts ssenariysi yoz. Birinchi jumla aniq qiziqtirsin; keyin bitta real misol, bitta xulosa va tabiiy savol bilan yakunla. Kamera oldida aytishga yengil, sodda o‘zbekcha bo‘lsin. O‘ylab topilgan raqam ishlatma, ssenariyni saqla.",
  },
  {
    title: "Bozorni o‘rganish",
    detail: "Raqib yoki yangilikni manbalari bilan tekshirish",
    icon: Search,
    prompt:
      "O‘zbek tadbirkorlari uchun pul, biznes yoki marketing bo‘yicha hozir dolzarb bo‘lgan bitta mavzuni ishonchli va yangi manbalar bilan tekshir. Fakt, tahlil va taxminni ajrat; havola va sanalarni ber. Keyin shu mavzu uchun ko‘chirmasiz, mahalliy nuqtayi nazardan 3 ta video burchagi taklif qil. Jonli qidiruv mavjud bo‘lmasa, buni boshida ayt.",
  },
  {
    title: "Bugungi kichik qadam",
    detail: "15–30 daqiqada bajariladigan aniq ish",
    icon: Timer,
    prompt:
      "Bugun yangi loyiha boshlamasdan Izdosh yoki Sellzen sotuviga va shaxsiy brendimga foyda beradigan 15–30 daqiqalik bitta aniq vazifa tanla. Mavjud ochiq ishlarni avval tekshir. Vazifa, bajarilganini bilish mezoni va qachon tekshirishni yoz; bazaga takror vazifa yaratma.",
  },
];

type DisplayMessage =
  | { kind: "user"; text: string }
  | { kind: "orchestrator"; text: string }
  | { kind: "direct"; agentName: string; text: string }
  | { kind: "specialist"; agentName: string; text: string; actions: string[] }
  | { kind: "notice"; text: string };

type LiveRun = { agentKey: string; text: string; actions: string[] };

function extractDisplayMessages(
  raw: ChatMessage[],
  liveRuns: LiveRun[],
  processing: boolean,
  agentNames: Record<string, string>,
  directAgentKey: string | null,
): DisplayMessage[] {
  const out: DisplayMessage[] = [];
  for (const message of raw) {
    if (message.role === "user" && typeof message.content === "string") {
      out.push({ kind: "user", text: message.content });
    } else if (message.role === "assistant" && Array.isArray(message.content)) {
      const text = message.content
        .filter((block): block is { type: "text"; text: string } => block.type === "text")
        .map((block) => block.text)
        .join("\n")
        .trim();
      // Reloaded history only has the orchestrator-level transcript — the
      // per-specialist breakdown is live-only (see `live_specialist_runs`),
      // so past turns show just the orchestrator's synthesis.
      if (text) {
        if (directAgentKey) {
          out.push({ kind: "direct", agentName: agentNames[directAgentKey] ?? directAgentKey, text });
        } else {
          out.push({ kind: "orchestrator", text });
        }
      }
    }
  }
  // A non-empty live_specialist_runs means the current turn is either
  // still running (processing=true — each specialist finishing shows up
  // here as it completes) or was cut off before it could finish and fold
  // into `messages` (processing=false — a genuinely stuck/failed turn).
  if (liveRuns.length > 0) {
    for (const run of liveRuns) {
      out.push({
        kind: "specialist",
        agentName: agentNames[run.agentKey] ?? run.agentKey,
        text: run.text,
        actions: run.actions,
      });
    }
    if (!processing) {
      out.push({
        kind: "notice",
        text: "Bu so'rov to'liq tugallanmagan (server uzilib qolgan). Yuqoridagi mutaxassislar ulgurgan ishlar — bazaga saqlangan. Qolganini olish uchun so'rovni qayta yuboring.",
      });
    }
  }
  return out;
}

function SpecialistBubble({ agentName, text, actions }: { agentName: string; text: string; actions: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="max-w-[85%] rounded-xl border border-slate-800 bg-slate-800/60 px-4 py-3">
      <p className="text-xs font-semibold text-amber-400">{agentName}</p>
      <p className="mt-1 text-sm whitespace-pre-wrap break-words text-slate-100">{text}</p>
      {actions.length > 0 && (
        <div className="mt-2">
          <button
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300"
          >
            <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
            {actions.length} ta amal bajardi
          </button>
          {open && (
            <ul className="mt-1 flex flex-col gap-1 border-t border-slate-700 pt-1.5">
              {actions.map((a, i) => (
                <li key={i} className="text-[11px] break-words text-slate-400">
                  · {a}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function AiChat({
  initialConversations,
  providerStatus,
}: {
  initialConversations: ConversationSummary[];
  providerStatus: ProviderStatus;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(initialConversations[0]?.id ?? null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [isPending, startTransition] = useTransition();
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [agentNames, setAgentNames] = useState<Record<string, string>>({});
  const [agentOptions, setAgentOptions] = useState<AgentOption[]>([]);
  const [showAgentPicker, setShowAgentPicker] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollInFlightRef = useRef(false);
  const pollFailuresRef = useRef(0);

  const activeConversation = conversations.find((c) => c.id === activeId);
  const directAgentKey = activeConversation?.agent_key ?? null;

  useEffect(() => {
    getAgentNameMap().then(setAgentNames);
    listAgentsForAdmin().then((rows) =>
      setAgentOptions(rows.filter((r) => r.key !== "orchestrator").map((r) => ({ key: r.key, name: r.name, role_title: r.role_title }))),
    );
  }, []);

  function stopPolling() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  async function refreshConversation(id: string, agentKey: string | null) {
    const conv = await getConversation(id);
    const raw = (conv?.messages as unknown as ChatMessage[]) ?? [];
    const liveRuns = (conv?.live_specialist_runs as unknown as LiveRun[]) ?? [];
    const stillProcessing = conv?.processing ?? false;
    setMessages(extractDisplayMessages(raw, liveRuns, stillProcessing, agentNames, agentKey));
    setProcessing(stillProcessing);
    if (!stillProcessing) stopPolling();
    return stillProcessing;
  }

  // A turn can take minutes (real research, several specialists). The
  // server starts it in the background and returns immediately, so the
  // client polls for progress instead of waiting on one long request —
  // that's what was causing "An unexpected response was received from the
  // server": the browser/proxy was giving up on the connection long before
  // the work finished, even though the server kept going.
  function startPolling(id: string, agentKey: string | null) {
    stopPolling();
    pollFailuresRef.current = 0;
    pollRef.current = setInterval(() => {
      // Skip background tabs and never overlap slow server-action requests.
      if (document.visibilityState !== "visible" || pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      void refreshConversation(id, agentKey)
        .then(() => {
          pollFailuresRef.current = 0;
        })
        .catch(() => {
          pollFailuresRef.current += 1;
          if (pollFailuresRef.current >= 5) {
            stopPolling();
            setMessages((prev) => [
              ...prev,
              { kind: "notice", text: "Serverdan holatni olib bo‘lmadi. Internetni tekshiring va suhbatni qayta oching." },
            ]);
          }
        })
        .finally(() => {
          pollInFlightRef.current = false;
        });
    }, 3000);
  }

  useEffect(() => {
    if (!activeId) return;
    setLoadingHistory(true);
    stopPolling();
    getConversation(activeId)
      .then((conv) => {
        const raw = (conv?.messages as unknown as ChatMessage[]) ?? [];
        const liveRuns = (conv?.live_specialist_runs as unknown as LiveRun[]) ?? [];
        const stillProcessing = conv?.processing ?? false;
        setMessages(extractDisplayMessages(raw, liveRuns, stillProcessing, agentNames, directAgentKey));
        setProcessing(stillProcessing);
        if (stillProcessing) startPolling(activeId, directAgentKey);
      })
      .catch(() => {
        setMessages([{ kind: "notice", text: "Suhbatni yuklab bo‘lmadi. Internetni tekshirib, sahifani qayta oching." }]);
      })
      .finally(() => setLoadingHistory(false));
    return () => stopPolling();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, agentNames]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleNewChat(agentKey: string | null) {
    stopPolling();
    setShowAgentPicker(false);
    const id = await createConversation(agentKey);
    setConversations((prev) => [
      { id, title: null, agent_key: agentKey, updated_at: new Date().toISOString() },
      ...prev,
    ]);
    setActiveId(id);
    setMessages([]);
    setProcessing(false);
  }

  function handleSend() {
    const text = input.trim();
    if (!text) return;

    let conversationId = activeId;
    setInput("");
    setMessages((prev) => [...prev, { kind: "user", text }]);

    const agentKey = conversationId ? (conversations.find((c) => c.id === conversationId)?.agent_key ?? null) : null;

    startTransition(async () => {
      try {
        if (!conversationId) {
          conversationId = await createConversation();
          setActiveId(conversationId);
          setConversations((prev) => [
            { id: conversationId!, title: null, agent_key: null, updated_at: new Date().toISOString() },
            ...prev,
          ]);
        }
        await sendChatMessage(conversationId, text);
        setProcessing(true);
        startPolling(conversationId, agentKey);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          { kind: "orchestrator", text: `Xatolik: ${err instanceof Error ? err.message : "noma'lum"}` },
        ]);
      }
    });
  }

  function chooseQuickStart(prompt: string) {
    setInput(prompt);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        role="status"
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
          providerStatus.ready
            ? "border-emerald-500/20 bg-emerald-500/[0.06]"
            : "border-amber-500/25 bg-amber-500/[0.07]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className={`rounded-lg p-2 ${providerStatus.ready ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">AI provider · {providerStatus.provider}</p>
            <p className={`text-xs ${providerStatus.ready ? "text-emerald-200/70" : "text-amber-200/80"}`}>{providerStatus.detail}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Bu kalit sozlamasini ko‘rsatadi, API’ga jonli sinov yubormaydi.</p>
          </div>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${providerStatus.ready ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-200"}`}>
          {providerStatus.ready ? "Kalit sozlangan" : "Sozlash kerak"}
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="flex min-w-0 flex-col gap-2">
        <div className="relative">
          <Button
            size="sm"
            onClick={() => setShowAgentPicker((v) => !v)}
            className="w-full justify-start gap-2"
          >
            <Plus className="h-4 w-4" /> Yangi suhbat
          </Button>
          {showAgentPicker && (
            <div className="absolute z-10 mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-1 shadow-xl">
              <button
                onClick={() => handleNewChat(null)}
                className="w-full rounded-md px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800"
              >
                Bosh mutaxassis <span className="text-slate-500">(hammasiga taqsimlaydi)</span>
              </button>
              <div className="my-1 border-t border-slate-800" />
              {agentOptions.map((a) => (
                <button
                  key={a.key}
                  onClick={() => handleNewChat(a.key)}
                  className="w-full rounded-md px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800"
                >
                  {a.name} <span className="text-slate-500">— {a.role_title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between px-1 pt-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Suhbatlar</p>
          <span className="text-[11px] text-slate-600">oxirgi {conversations.length}</span>
        </div>
        <div className="flex max-h-44 min-w-0 flex-col gap-1 overflow-y-auto pr-1 lg:max-h-[48vh]">
          {conversations.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-800 px-3 py-4 text-xs leading-5 text-slate-500">
              Hozircha suhbat yo‘q. Yuqoridagi namunadan boshlang yoki yangi suhbat oching.
            </p>
          ) : conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveId(c.id)}
              className={`truncate rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                c.id === activeId ? "bg-amber-500/15 text-amber-400" : "text-slate-400 hover:bg-slate-800"
              }`}
            >
              <span className="block truncate">{c.title || "Yangi suhbat"}</span>
              {c.agent_key && (
                <span className="block truncate text-[11px] text-slate-500">
                  {agentNames[c.agent_key] ?? c.agent_key}
                </span>
              )}
            </button>
          ))}
        </div>
      </aside>

      <section className="flex h-[72dvh] min-h-[440px] min-w-0 flex-col rounded-xl border border-slate-800 bg-slate-900 lg:min-h-[560px]">
        <div className="flex-1 overflow-y-auto p-4">
          {loadingHistory ? (
            <p className="text-sm text-slate-500">Yuklanmoqda...</p>
          ) : messages.length === 0 ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center py-3">
              <div className="mb-5 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-semibold text-white">Bugun nimadan boshlaymiz?</h2>
                <p className="mt-1 text-sm text-slate-400">Vazifani tanlang — so‘rov tayyor bo‘ladi. Yuborishdan oldin o‘zingiz tahrir qilishingiz mumkin.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {QUICK_STARTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    disabled={!providerStatus.ready || isPending || processing}
                    onClick={() => chooseQuickStart(item.prompt)}
                    className="group rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-left transition hover:border-amber-400/35 hover:bg-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-100">
                      <item.icon className="h-4 w-4 text-amber-300" /> {item.title}
                    </span>
                    <span className="block text-xs leading-5 text-slate-500">{item.detail}</span>
                  </button>
                ))}
              </div>
              {!providerStatus.ready && <p className="mt-3 text-center text-xs text-amber-200/80">Avval Railway’da AI provider kalitini sozlang.</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {messages.map((m, i) => {
                if (m.kind === "user") {
                  return (
                    <div
                      key={i}
                      className="ml-auto max-w-[85%] rounded-xl bg-amber-500 px-4 py-2.5 text-sm whitespace-pre-wrap break-words text-slate-950"
                    >
                      {m.text}
                    </div>
                  );
                }
                if (m.kind === "specialist") {
                  return <SpecialistBubble key={i} agentName={m.agentName} text={m.text} actions={m.actions} />;
                }
                if (m.kind === "direct") {
                  return (
                    <div key={i} className="max-w-[85%]">
                      <p className="mb-1 text-[11px] font-medium text-amber-400">{m.agentName}</p>
                      <div className="rounded-xl border border-slate-800 bg-slate-800/60 px-4 py-2.5 text-sm whitespace-pre-wrap break-words text-slate-100">
                        {m.text}
                      </div>
                    </div>
                  );
                }
                if (m.kind === "notice") {
                  return (
                    <div
                      key={i}
                      className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs break-words text-amber-300"
                    >
                      {m.text}
                    </div>
                  );
                }
                return (
                  <div key={i} className="max-w-[85%]">
                    <p className="mb-1 text-[11px] font-medium text-slate-500">Bosh mutaxassis — xulosa</p>
                    <div className="rounded-xl bg-slate-800 px-4 py-2.5 text-sm whitespace-pre-wrap break-words text-slate-100">
                      {m.text}
                    </div>
                  </div>
                );
              })}
              {(isPending || processing) && (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mutaxassislar ishlamoqda... (bu bir necha daqiqa
                  davom etishi mumkin — sahifani yopmasangiz ham bo&apos;ladi, natija shu yerda paydo bo&apos;ladi)
                </div>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="flex items-end gap-2 border-t border-slate-800 p-3">
          <textarea
            ref={textareaRef}
            value={input}
            disabled={!providerStatus.ready}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Xabar yozing..."
            rows={2}
            className="flex-1 resize-none rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
          />
          <Button size="icon" onClick={handleSend} disabled={!providerStatus.ready || isPending || processing || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </section>
      </div>
    </div>
  );
}
