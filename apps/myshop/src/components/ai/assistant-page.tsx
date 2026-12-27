import * as React from "react";
import { Bot, Send, Sparkles, UserRound } from "lucide-react";
import { callMethod } from "@/lib/call-method";
import PageContainer from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Message = { role: "user" | "assistant"; content: string };

export default function AIAssistantPage() {
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [input, setInput] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState("");

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const message = input.trim();
    if (!message || pending) return;
    setInput("");
    setError("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setPending(true);
    try {
      const result = await callMethod<{ answer: string }>("ai.assistant.ask", { message });
      setMessages((current) => [...current, { role: "assistant", content: result.answer }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to contact the AI assistant.");
    } finally {
      setPending(false);
    }
  }

  return (
    <PageContainer pageTitle="AI Assistant" pageDescription="Ask questions about operational data you are permitted to access.">
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4">
        <div className="flex items-start gap-3 rounded-lg border bg-card p-4 text-sm">
          <Sparkles className="mt-0.5 size-5 shrink-0 text-primary" />
          <p className="text-muted-foreground">This assistant is read-only. It can look up permitted lot and stock information, but cannot change ERP records. Verify important figures in the ERP.</p>
        </div>
        <div className="flex min-h-[360px] flex-1 flex-col gap-4 rounded-lg border bg-card p-4">
          {messages.length === 0 ? (
            <div className="m-auto max-w-md py-12 text-center">
              <Bot className="mx-auto mb-3 size-10 text-primary" />
              <h2 className="font-semibold">How can I help?</h2>
              <p className="mt-1 text-sm text-muted-foreground">Ask for a lot's current stock balance or available lots in your permitted factory.</p>
            </div>
          ) : messages.map((message, index) => (
            <div key={index} className={`flex gap-3 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                {message.role === "user" ? <UserRound className="size-4" /> : <Bot className="size-4 text-primary" />}
              </div>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${message.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{message.content}</div>
            </div>
          ))}
          {pending && <div className="text-sm text-muted-foreground">Checking permitted ERP data…</div>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <form onSubmit={sendMessage} className="flex items-end gap-2 rounded-lg border bg-card p-2">
          <Textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask about lots or stock…" rows={2} maxLength={4000} className="max-h-40 min-h-12 resize-y border-0 shadow-none focus-visible:ring-0" />
          <Button type="submit" disabled={pending || !input.trim()} size="icon" aria-label="Send message"><Send className="size-4" /></Button>
        </form>
      </div>
    </PageContainer>
  );
}
