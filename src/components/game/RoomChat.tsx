import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";

import type { RoomChatMessage } from "@/lib/room-server";

const EMOJIS = ["😂", "😮", "👑", "🔥", "👍", "🤔"];

const ChatMessageRow = React.memo(function ChatMessageRow({
  message,
  isSelf,
}: {
  message: RoomChatMessage;
  isSelf: boolean;
}) {
  return (
    <div
      className={`cv-auto-row rounded-xl border px-2.5 py-1.5 text-xs ${
        isSelf
          ? "border-accent/30 bg-accent/10 text-foreground"
          : "border-white/10 bg-white/5 text-foreground/90"
      }`}
    >
      <span className={`font-bold ${isSelf ? "text-accent" : "text-emerald-300"}`}>
        {isSelf ? "Tú" : message.name}
      </span>
      <span className="ml-1.5 break-words">{message.text}</span>
    </div>
  );
});

export interface RoomChatProps {
  messages: RoomChatMessage[];
  playerId: string;
  /** Devuelve true si el mensaje se envió. */
  onSend: (text: string) => Promise<boolean>;
}

/**
 * Chat de texto de la sala: plegable, con emojis rápidos y contador de no leídos.
 * Sirve de canal alterno cuando el grupo no puede o no quiere usar la voz.
 */
export function RoomChat({ messages, playerId, onSend }: RoomChatProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastSeenRef = useRef(0);

  const unread = open
    ? 0
    : messages.filter((m) => m.at > lastSeenRef.current && m.playerId !== playerId).length;

  useEffect(() => {
    if (!open) return;
    lastSeenRef.current = messages[messages.length - 1]?.at ?? lastSeenRef.current;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [open, messages]);

  const submit = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setSendError(false);
    const ok = await onSend(value);
    setSending(false);
    if (ok) setText("");
    else setSendError(true);
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-white/10 cursor-pointer"
        aria-expanded={open}
      >
        <span className="flex items-center gap-1.5">
          <MessageCircle size={13} className="text-accent" />
          Chat de la sala
          {unread > 0 && (
            <span className="rounded-full bg-accent px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
              {unread}
            </span>
          )}
        </span>
        {open ? <X size={13} /> : <span className="text-[10px] text-muted-foreground">Abrir</span>}
      </button>

      {open && (
        <div className="space-y-2 rounded-xl border border-white/10 bg-black/30 p-2">
          <div ref={listRef} className="flex max-h-36 flex-col gap-1.5 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-muted-foreground">
                Sin mensajes todavía. Escribe el primero.
              </p>
            ) : (
              messages.map((message) => (
                <ChatMessageRow
                  key={message.id}
                  message={message}
                  isSelf={message.playerId === playerId}
                />
              ))
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setText((value) => (value + emoji).slice(0, 200))}
                className="rounded-lg border border-white/10 bg-white/5 px-1.5 py-0.5 text-sm transition hover:bg-white/15 cursor-pointer"
                aria-label={`Añadir ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>

          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={200}
              placeholder="Escribe un mensaje…"
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-accent/50"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="flex shrink-0 items-center justify-center rounded-lg bg-accent px-2.5 py-1.5 text-slate-950 transition hover:brightness-110 active:scale-95 disabled:opacity-40 cursor-pointer"
              aria-label="Enviar mensaje"
            >
              <Send size={13} />
            </button>
          </form>

          {sendError && (
            <p className="text-[10px] font-medium text-rose-300">
              No se pudo enviar. Revisa tu conexión e intenta de nuevo.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
