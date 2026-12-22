"use client";

import { useEffect, useRef, useState } from "react";
import { Conversation } from "@elevenlabs/client";
import { Button } from "@/components/ui/button";
import { getSimulatorSession } from "@/lib/call-center/actions";

type Line = { id: number; who: "agent" | "user" | "tool" | "system"; text: string };
type ActiveConversation = Awaited<ReturnType<typeof Conversation.startSession>>;

const inputCls =
  "mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500";

/**
 * Admin-panel "test call": a live voice session (microphone + speaker) with
 * the organization's real ElevenLabs agent — the same prompt, voice, tools
 * and post-call analysis a phone call gets. The session is flagged
 * is_test, so the payment-link tool sends nothing and the result never
 * touches a lead; the AI's analysis still shows up under "So'nggi
 * qo'ng'iroqlar" (marked SINOV) once ElevenLabs finishes it.
 */
export function CallCenterSimulator() {
  const [name, setName] = useState("Aziz");
  const [course, setCourse] = useState("Uzum Market");
  const [status, setStatus] = useState<"idle" | "connecting" | "connected">("idle");
  const [mode, setMode] = useState<"speaking" | "listening">("listening");
  const [lines, setLines] = useState<Line[]>([]);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const conversationRef = useRef<ActiveConversation | null>(null);
  const nextId = useRef(0);
  const logRef = useRef<HTMLDivElement | null>(null);

  const push = (who: Line["who"], text: string) =>
    setLines((prev) => [...prev, { id: nextId.current++, who, text }]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines]);

  useEffect(() => {
    return () => {
      void conversationRef.current?.endSession();
    };
  }, []);

  async function start() {
    setError(null);
    setLines([]);
    setConversationId(null);
    setStatus("connecting");
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setStatus("idle");
      setError("Mikrofonga ruxsat berilmadi. Brauzer sozlamalarida mikrofonni yoqing.");
      return;
    }

    const session = await getSimulatorSession();
    if (!session.ok) {
      setStatus("idle");
      setError(session.error);
      return;
    }

    const trimmedName = name.trim();
    const trimmedCourse = course.trim();
    try {
      conversationRef.current = await Conversation.startSession({
        signedUrl: session.signedUrl,
        dynamicVariables: {
          is_test: "1",
          lead_id: "",
          lead_name: trimmedName,
          lead_name_greeting: trimmedName ? `, ${trimmedName.split(" ")[0]}` : "",
          course_interest: trimmedCourse,
          organization_name: "Izdosh Academy",
          opening_line: trimmedCourse
            ? `Siz "${trimmedCourse}" kursiga qiziqish bildirgan ekansiz, bir-ikki daqiqa gaplashsak bo'ladimi?`
            : "Siz kurslarimizga qiziqish bildirgan ekansiz, bir-ikki daqiqa gaplashsak bo'ladimi?",
        },
        onConnect: ({ conversationId: id }) => {
          setStatus("connected");
          setConversationId(id);
          push("system", "Qo'ng'iroq ulandi. Gapiring — Dilnoza eshityapti.");
        },
        onDisconnect: (details) => {
          setStatus("idle");
          conversationRef.current = null;
          push(
            "system",
            details.reason === "agent"
              ? "Agent qo'ng'iroqni tugatdi."
              : details.reason === "error"
                ? `Aloqa uzildi: ${details.message}`
                : "Qo'ng'iroq tugatildi.",
          );
        },
        onMessage: ({ message, role }) => {
          if (message) push(role === "agent" ? "agent" : "user", message);
        },
        onModeChange: ({ mode: m }) => setMode(m),
        onAgentToolRequest: (req) => {
          const toolName = (req as { tool_name?: string }).tool_name ?? "vosita";
          push("tool", `Vosita chaqirildi: ${toolName}`);
        },
        onError: (message) => setError(message),
      });
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : "Sessiyani boshlab bo'lmadi");
    }
  }

  async function stop() {
    await conversationRef.current?.endSession();
  }

  function sendTyped() {
    const text = typed.trim();
    if (!text || !conversationRef.current) return;
    conversationRef.current.sendUserMessage(text);
    push("user", `${text} (yozma)`);
    setTyped("");
  }

  return (
    <div className="rounded-lg border border-slate-800 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <label className="block text-xs text-slate-500">Sinov mijoz ismi</label>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} disabled={status !== "idle"} />
        </div>
        <div className="w-48">
          <label className="block text-xs text-slate-500">Qiziqqan kurs</label>
          <input value={course} onChange={(e) => setCourse(e.target.value)} className={inputCls} disabled={status !== "idle"} />
        </div>
        {status === "idle" ? (
          <Button type="button" onClick={start}>Sinov qo&apos;ng&apos;irog&apos;ini boshlash</Button>
        ) : (
          <Button type="button" variant="outline" onClick={stop} disabled={status === "connecting"}>
            {status === "connecting" ? "Ulanmoqda…" : "Qo'ng'iroqni tugatish"}
          </Button>
        )}
        {status === "connected" && (
          <span className="text-xs text-slate-400">
            {mode === "speaking" ? "Dilnoza gapiryapti…" : "Sizni tinglayapti…"}
          </span>
        )}
      </div>

      <p className="mt-2 text-xs text-slate-500">
        Haqiqiy qo&apos;ng&apos;iroqdagi agentning o&apos;zi: bir xil ovoz, ssenariy, narxlar va tahlil. Faqat SMS
        yuborilmaydi va lidlar o&apos;zgarmaydi. Sinov ElevenLabs daqiqalarini sarflaydi.
      </p>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      <div ref={logRef} className="mt-3 max-h-80 space-y-1 overflow-y-auto rounded-lg bg-slate-900/60 p-3 text-sm">
        {lines.length === 0 && <p className="text-slate-500">Suhbat matni shu yerda chiqadi.</p>}
        {lines.map((l) => (
          <p
            key={l.id}
            className={
              l.who === "agent"
                ? "text-amber-300"
                : l.who === "user"
                  ? "text-white"
                  : l.who === "tool"
                    ? "text-sky-400"
                    : "text-slate-500"
            }
          >
            {l.who === "agent" ? <b>Dilnoza: </b> : l.who === "user" ? <b>Siz: </b> : null}
            {l.text}
          </p>
        ))}
      </div>

      {status === "connected" && (
        <div className="mt-2 flex gap-2">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendTyped()}
            placeholder="Yoki yozib yuboring…"
            className={inputCls}
          />
          <Button type="button" variant="outline" onClick={sendTyped}>Yuborish</Button>
        </div>
      )}

      {conversationId && status === "idle" && (
        <p className="mt-2 text-xs text-slate-500">
          AI tahlili (natija, kurs, qayta qo&apos;ng&apos;iroq vaqti) bir-ikki daqiqada pastdagi &quot;So&apos;nggi
          qo&apos;ng&apos;iroqlar&quot; ro&apos;yxatida SINOV belgisi bilan chiqadi — sahifani yangilang.
        </p>
      )}
    </div>
  );
}
