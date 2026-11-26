import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, MessageCircle, RotateCcw, SendHorizontal, X } from "lucide-react";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
};

const INITIAL_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! What can I help you with today? Ask me about Muffinns Caffee & Grill, Muffinns Sweets & Bakers, or Papa's Kitchen.",
};

const SUGGESTED_PROMPTS = [
  "Lahore & Bahawalpur locations?",
  "Cafe & Grill menu & prices",
  "Fresh muffins & sweets info",
  "How do I book a table?",
];

function formatMessageText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const segments = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {segments.map((seg, segIdx) => {
          if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
            return (
              <strong key={segIdx} className="font-semibold">
                {seg.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={segIdx}>{seg}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export default function MuffinnsChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
      inputRef.current?.focus();
    }
  }, [isOpen, messages, isLoading]);

  const resetChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    setMessages([INITIAL_MESSAGE]);
    setInput("");
    inputRef.current?.focus();
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    const assistantId = `assistant-${Date.now()}`;
    setMessages(nextHistory);
    setInput("");
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== "welcome" && !m.isError)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ messages: apiMessages }),
        signal: controller.signal,
      });

      const contentType = res.headers.get("content-type") || "";

      if (contentType.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulated = "";
        let messageCreated = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const evt of events) {
            const line = evt
              .split("\n")
              .find((l) => l.startsWith("data: "));
            if (!line) continue;

            const payload = line.slice(6).trim();
            if (payload === "[DONE]") break;

            let parsed: { delta?: string; error?: string } | null = null;
            try {
              parsed = JSON.parse(payload) as { delta?: string; error?: string };
            } catch {
              continue;
            }

            if (parsed.error) {
              throw new Error(parsed.error);
            }

            if (parsed.delta) {
              accumulated += parsed.delta;
              if (!messageCreated) {
                messageCreated = true;
                setIsLoading(false);
                setMessages((prev) => [
                  ...prev,
                  { id: assistantId, role: "assistant", content: accumulated },
                ]);
              } else {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, content: accumulated } : m
                  )
                );
              }
            }
          }
        }

        if (!messageCreated) {
          throw new Error("Unable to reach Muffinns Assistant right now.");
        }
      } else {
        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!res.ok || !data.reply) {
          throw new Error(data.error || "Unable to reach Muffinns Assistant right now.");
        }
        setMessages((prev) => [
          ...prev,
          { id: assistantId, role: "assistant", content: data.reply! },
        ]);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const errMsg =
        err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== assistantId),
        {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: errMsg,
          isError: true,
        },
      ]);
    } finally {
      abortRef.current = null;
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const showSuggestions = messages.length === 1 && !isLoading;

  return (
    <div
      id="muffinns-chatbot-root"
      style={{
        fontFamily: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
      className="fixed bottom-[16px] right-[12px] sm:bottom-[20px] sm:right-[20px] z-[10000] flex flex-col items-end"
    >
      {isOpen && (
        <section
          aria-label="Muffinns Chat"
          className="mb-[12px] flex h-[min(580px,calc(100dvh-96px))] w-[calc(100vw-24px)] sm:w-[400px] flex-col overflow-hidden rounded-[16px] border border-[#e4e4e7] bg-white text-[#18181b] shadow-[0_12px_40px_rgba(0,0,0,0.16)]"
        >
          {/* Header */}
          <header className="flex items-center justify-between border-b border-[#f1f1f3] bg-white px-[16px] py-[13px]">
            <div className="flex items-center gap-[10px]">
              <img
                src="/assets/aistudio/muffinns_cafe_grill_emblem_transparent.png"
                alt="Muffinns"
                className="h-[34px] w-[34px] flex-shrink-0 rounded-full border border-[#e4e4e7] bg-[#8f1d28] object-cover"
              />
              <span className="text-[15px] font-semibold leading-none text-[#18181b]">
                Muffinns
              </span>
            </div>

            <div className="flex items-center gap-[4px]">
              <button
                type="button"
                onClick={resetChat}
                title="Reset chat"
                aria-label="Reset chat"
                className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px] border-0 bg-transparent text-[#71717a] transition-colors hover:bg-[#f4f4f5] hover:text-[#18181b] cursor-pointer"
              >
                <RotateCcw className="h-[16px] w-[16px]" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close chat"
                aria-label="Close chat"
                className="flex h-[32px] w-[32px] items-center justify-center rounded-[8px] border-0 bg-transparent text-[#71717a] transition-colors hover:bg-[#f4f4f5] hover:text-[#18181b] cursor-pointer"
              >
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>
          </header>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto bg-white px-[16px] py-[16px] space-y-[12px]">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-[14px] px-[14px] py-[10px] text-[14px] leading-[1.5] ${
                      isUser
                        ? "rounded-tr-[4px] bg-[#18181b] text-white"
                        : msg.isError
                          ? "rounded-tl-[4px] border border-[#fecaca] bg-[#fef2f2] text-[#991b1b]"
                          : "rounded-tl-[4px] bg-[#f4f4f5] text-[#18181b]"
                    }`}
                  >
                    {formatMessageText(msg.content)}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-[5px] rounded-[14px] rounded-tl-[4px] bg-[#f4f4f5] px-[14px] py-[12px]">
                  <span className="h-[6px] w-[6px] animate-bounce rounded-full bg-[#71717a] [animation-delay:-0.25s]" />
                  <span className="h-[6px] w-[6px] animate-bounce rounded-full bg-[#71717a] [animation-delay:-0.12s]" />
                  <span className="h-[6px] w-[6px] animate-bounce rounded-full bg-[#71717a]" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Starter Suggestions */}
          {showSuggestions && (
            <div className="flex flex-wrap gap-[6px] bg-white px-[16px] pb-[10px]">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-[10px] border border-[#e4e4e7] bg-white px-[11px] py-[6px] text-[12px] font-medium text-[#27272a] transition-colors hover:bg-[#f4f4f5] cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-[8px] border-t border-[#f1f1f3] bg-white px-[14px] py-[10px]"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message..."
              aria-label="Message Muffinns"
              disabled={isLoading}
              className="flex-1 border-0 bg-transparent px-[4px] py-[6px] text-[14px] text-[#18181b] placeholder-[#a1a1aa] outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              className="flex h-[32px] w-[32px] flex-shrink-0 items-center justify-center rounded-[8px] border-0 bg-transparent text-[#18181b] transition-opacity disabled:text-[#a1a1aa] hover:bg-[#f4f4f5] cursor-pointer disabled:cursor-not-allowed"
            >
              <SendHorizontal className="h-[18px] w-[18px]" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? "Close Muffinns chat" : "Open Muffinns chat"}
        aria-expanded={isOpen}
        className="flex h-[54px] w-[54px] items-center justify-center rounded-full border-0 bg-[#18181b] text-white shadow-[0_8px_24px_rgba(0,0,0,0.22)] transition-transform duration-100 hover:scale-105 active:scale-95 cursor-pointer"
      >
        {isOpen ? (
          <ChevronDown className="h-[22px] w-[22px]" />
        ) : (
          <MessageCircle className="h-[22px] w-[22px]" />
        )}
      </button>
    </div>
  );
}
