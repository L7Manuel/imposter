import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Lightbulb,
  Lock,
  Radio,
  ShieldAlert,
  Vote,
  Wrench,
  X,
} from "lucide-react";
import type { OnlineRoomView } from "@/lib/room-server";
import {
  ROOM_SABOTAGES,
  ROOM_SABOTAGE_KINDS,
  ROOM_TASKS,
  type RoomSabotageKind,
  type RoomTaskKind,
} from "@/data/tasks";
import { shuffle } from "@/lib/shuffle";

export interface TaskPanelProps {
  room: OnlineRoomView;
  soundEnabled: boolean;
  playPop: (sound: boolean) => void;
  onSubmitTask: (task: RoomTaskKind) => void;
  onPickSabotage: (sabotage: RoomSabotageKind) => void;
  onCallMeeting: () => void;
}

const PAD_COLORS = ["bg-sky-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500"];

function SequenceTask({ onDone }: { onDone: () => void }) {
  const [sequence] = useState(() =>
    Array.from({ length: 4 }, () => Math.floor(Math.random() * PAD_COLORS.length)),
  );
  const [phase, setPhase] = useState<"show" | "input">("show");
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setPhase("input"), 2400);
    return () => clearTimeout(t);
  }, []);

  const tap = (idx: number) => {
    if (phase !== "input") return;
    if (sequence[step] !== idx) {
      setStep(0);
      return;
    }
    if (step + 1 >= sequence.length) onDone();
    else setStep(step + 1);
  };

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-muted-foreground">
        {phase === "show"
          ? "Memoriza la secuencia de colores..."
          : `Repite la secuencia (${step}/${sequence.length})`}
      </p>
      <div className="flex items-center justify-center gap-2">
        {sequence.map((pad, i) => (
          <span
            key={i}
            className={`h-6 w-6 rounded-full ${phase === "show" ? PAD_COLORS[pad] : "bg-white/15"}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {PAD_COLORS.map((color, idx) => (
          <button
            key={idx}
            type="button"
            disabled={phase !== "input"}
            onClick={() => tap(idx)}
            className={`${color} h-12 rounded-xl transition active:scale-95 disabled:opacity-50 cursor-pointer`}
          />
        ))}
      </div>
    </div>
  );
}

const MEMORY_PAIRS = ["A", "B", "C"];

function MemoryTask({ onDone }: { onDone: () => void }) {
  const [cards] = useState(() => shuffle([...MEMORY_PAIRS, ...MEMORY_PAIRS]));
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [locked, setLocked] = useState(false);

  const flip = (idx: number) => {
    if (locked || flipped.includes(idx) || matched.includes(idx)) return;
    const next = [...flipped, idx];
    setFlipped(next);
    if (next.length < 2) return;
    const a = next[0]!;
    const b = next[1]!;
    if (cards[a] === cards[b]) {
      const nextMatched = [...matched, a, b];
      setMatched(nextMatched);
      setFlipped([]);
      if (nextMatched.length >= cards.length) onDone();
    } else {
      setLocked(true);
      setTimeout(() => {
        setFlipped([]);
        setLocked(false);
      }, 650);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-muted-foreground">
        Encuentra las parejas ({matched.length / 2}/{MEMORY_PAIRS.length})
      </p>
      <div className="grid grid-cols-3 gap-2">
        {cards.map((letter, idx) => {
          const open = flipped.includes(idx) || matched.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => flip(idx)}
              className={`flex h-14 items-center justify-center rounded-xl border text-lg font-bold transition cursor-pointer ${
                open
                  ? "bg-accent/20 border-accent/50 text-accent"
                  : "bg-white/10 border-white/15 text-transparent"
              }`}
            >
              {open ? letter : "?"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ValvesTask({ onDone }: { onDone: () => void }) {
  const [values] = useState(() => shuffle([12, 47, 83]));
  const [step, setStep] = useState(0);

  const tap = (value: number) => {
    const expected = [...values].sort((x, y) => x - y)[step];
    if (value !== expected) {
      setStep(0);
      return;
    }
    if (step + 1 >= values.length) onDone();
    else setStep(step + 1);
  };

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-muted-foreground">
        Abre de menor a mayor ({step}/{values.length})
      </p>
      <div className="grid grid-cols-3 gap-2">
        {values.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => tap(value)}
            className="rounded-xl bg-white/10 border border-white/15 py-3 text-xs font-bold text-foreground transition hover:bg-white/15 active:scale-95 cursor-pointer"
          >
            {value} PSI
          </button>
        ))}
      </div>
    </div>
  );
}

export function TaskPanel({
  room,
  soundEnabled,
  playPop,
  onSubmitTask,
  onPickSabotage,
  onCallMeeting,
}: TaskPanelProps) {
  const [openTask, setOpenTask] = useState<RoomTaskKind | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!room.sabotageKind) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [room.sabotageKind]);

  const isImpostor = room.selfIsImpostor;
  const remainingMs =
    room.sabotageKind && room.sabotageEndsAt ? Math.max(0, room.sabotageEndsAt - now) : 0;
  const sabotageActive = room.sabotageKind !== null && remainingMs > 0;
  const sabotageMeta = room.sabotageKind ? ROOM_SABOTAGES[room.sabotageKind] : null;
  const lightsDown = sabotageActive && room.sabotageKind === "lights";
  const commsDown = sabotageActive && room.sabotageKind === "comms";
  const doorsLocked = sabotageActive && room.sabotageKind === "doors" && !isImpostor;

  const total = Math.max(1, room.taskGoal);
  const percent = Math.min(100, Math.round((room.taskCompleted / total) * 100));

  const handleTaskDone = () => {
    if (!openTask) return;
    playPop(soundEnabled);
    onSubmitTask(openTask);
    setOpenTask(null);
  };

  return (
    <section className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent">
          <Wrench size={13} /> Protocolo Tareas
        </span>
        <span className="text-[11px] font-bold text-foreground tabular-nums">
          {room.taskCompleted}/{room.taskGoal} reparadas
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>

      {isImpostor ? (
        <p className="flex items-center gap-1.5 text-[11px] text-destructive font-semibold">
          <ShieldAlert size={12} /> Tus tareas son falsas: ninguna suma al medidor.
        </p>
      ) : room.hasPro && room.taskVictoryEnabled ? (
        <p className="text-[11px] text-primary font-semibold">
          Reparen todas las tareas para ganar sin pasar por la votación.
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          En PRO: 3 tareas por jugador y victoria por tareas sin votar.
        </p>
      )}

      {sabotageActive && sabotageMeta && (
        <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-400/40 p-2.5">
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-300" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-amber-300">
              Sabotaje: {sabotageMeta.title} ({Math.ceil(remainingMs / 1000)} s)
            </p>
            <p className="text-[11px] text-foreground/80 leading-relaxed">
              {sabotageMeta.description}
            </p>
          </div>
        </div>
      )}

      {openTask ? (
        <div className="rounded-xl bg-black/40 border border-accent/30 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-foreground">{ROOM_TASKS[openTask].title}</p>
            <button
              type="button"
              onClick={() => {
                playPop(soundEnabled);
                setOpenTask(null);
              }}
              className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 text-muted-foreground hover:text-foreground transition cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
          {openTask === "sequence" && <SequenceTask onDone={handleTaskDone} />}
          {openTask === "memory" && <MemoryTask onDone={handleTaskDone} />}
          {openTask === "valves" && <ValvesTask onDone={handleTaskDone} />}
        </div>
      ) : (
        <div className="space-y-1.5">
          {room.myTasks.map((kind) => {
            const done = room.myTasksDone.includes(kind);
            const blocked = !done && (doorsLocked || commsDown);
            return (
              <button
                key={kind}
                type="button"
                disabled={done || blocked}
                onClick={() => {
                  playPop(soundEnabled);
                  setOpenTask(kind);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                  done
                    ? "bg-emerald-500/10 border-emerald-500/30"
                    : blocked
                      ? "bg-white/5 border-white/10 opacity-60"
                      : "bg-white/10 border-white/15 hover:border-accent/40 active:scale-[0.99]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {done ? (
                    <Check size={14} className="shrink-0 text-emerald-400" />
                  ) : (
                    <Wrench size={14} className="shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-foreground">
                      {ROOM_TASKS[kind].title}
                      {isImpostor && (
                        <span className="ml-1 text-[9px] font-bold uppercase text-destructive">
                          falsa
                        </span>
                      )}
                    </span>
                    <span className="block text-[10px] text-muted-foreground truncate">
                      {lightsDown
                        ? "A oscuras: no puedes leer las indicaciones."
                        : ROOM_TASKS[kind].description}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-accent">
                  {done
                    ? "Reparada"
                    : doorsLocked
                      ? "Sellada"
                      : commsDown
                        ? "Sin señal"
                        : "Reparar"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {isImpostor && room.hasPro && !room.sabotageKind && !openTask && (
        <div className="rounded-xl bg-destructive/10 border border-destructive/30 p-3 space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-destructive">
            <ShieldAlert size={12} /> Sabotaje secreto (una vez por ronda)
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {ROOM_SABOTAGE_KINDS.map((kind) => {
              const meta = ROOM_SABOTAGES[kind];
              const Icon = kind === "lights" ? Lightbulb : kind === "comms" ? Radio : Lock;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    playPop(soundEnabled);
                    onPickSabotage(kind);
                  }}
                  className="flex flex-col items-center gap-1 rounded-xl bg-white/5 border border-white/10 px-2 py-2.5 text-[10px] font-bold text-foreground transition hover:border-destructive/50 active:scale-95 cursor-pointer"
                >
                  <Icon size={15} className="text-destructive" />
                  <span className="text-center leading-tight">{meta.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isImpostor && !room.hasPro && (
        <p className="text-[10px] text-muted-foreground">
          Los sabotajes son exclusivos de Party Pass PRO.
        </p>
      )}

      {!openTask && !room.meetingUsedByMe && (
        <button
          type="button"
          onClick={() => {
            playPop(soundEnabled);
            onCallMeeting();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400/15 border border-amber-400/40 py-2.5 text-[11px] font-bold text-amber-300 transition hover:bg-amber-400/25 active:scale-95 cursor-pointer"
        >
          <Vote size={13} /> Reunión de Emergencia (salta a votación)
        </button>
      )}
    </section>
  );
}
