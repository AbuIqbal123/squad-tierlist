"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { squad } from "@/data/squad";
import {
  getTierlistById,
  normalizeTierlist,
  updateTierlist,
} from "@/lib/tierlists";
import type { TierKey, Tierlist } from "@/lib/types";

const tierOrder: TierKey[] = ["S", "A", "B", "C", "Z", "unranked"];
const tierLabels: Record<TierKey, string> = {
  S: "S",
  A: "A",
  B: "B",
  C: "C",
  Z: "Z",
  unranked: "Unranked",
};

const tierColors: Record<TierKey, string> = {
  S: "bg-[#ff6b6b]",
  A: "bg-[#ffa94d]",
  B: "bg-[#ffd43b]",
  C: "bg-[#69db7c]",
  Z: "bg-[#38d9a9]",
  unranked: "bg-[var(--panel-strong)]",
};

type SaveState = "Saved" | "Saving..." | "Error";

export default function TierlistEditorPage() {
  const params = useParams();
  const id = params?.id as string;
  const [tierlist, setTierlist] = useState<Tierlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("Saved");
  const [activeId, setActiveId] = useState<string | null>(null);
  const hasLoaded = useRef(false);
  const saveTimeout = useRef<number | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor)
  );

  const authorOptions = useMemo(() => squad.map((member) => member.name), []);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const { data, error: loadError } = await getTierlistById(id);
      if (active && loadError) {
        setError("Failed to load tierlist.");
      }
      if (active && data) {
        setTierlist(normalizeTierlist(data as Tierlist));
      }
      if (active) {
        setLoading(false);
      }
    };

    if (id) {
      load();
    }

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!tierlist) {
      return;
    }
    if (!hasLoaded.current) {
      hasLoaded.current = true;
      return;
    }

    if (saveTimeout.current) {
      window.clearTimeout(saveTimeout.current);
    }

    saveTimeout.current = window.setTimeout(async () => {
      const { error } = await updateTierlist(tierlist.id, {
        title: tierlist.title,
        authors: tierlist.authors,
        tiers: tierlist.tiers,
      });
      setSaveState(error ? "Error" : "Saved");
    }, 400);

    return () => {
      if (saveTimeout.current) {
        window.clearTimeout(saveTimeout.current);
      }
    };
  }, [tierlist]);

  const markSaving = () => setSaveState("Saving...");

  const toggleAuthor = (name: string) => {
    if (!tierlist) {
      return;
    }
    markSaving();
    setTierlist({
      ...tierlist,
      authors: tierlist.authors.includes(name)
        ? tierlist.authors.filter((author) => author !== name)
        : [...tierlist.authors, name],
    });
  };

  const getContainer = (idValue: string): TierKey | null => {
    if (idValue.startsWith("container-")) {
      return idValue.replace("container-", "") as TierKey;
    }
    if (!tierlist) {
      return null;
    }
    return tierOrder.find((tier) => tierlist.tiers[tier].includes(idValue)) || null;
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!tierlist || !over) {
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;
    const from = getContainer(activeId);
    const to = getContainer(overId);

    if (!from || !to || from === to) {
      return;
    }

    markSaving();

    const fromItems = tierlist.tiers[from];
    const toItems = tierlist.tiers[to];
    const overIndex = toItems.indexOf(overId);

    const nextTiers = { ...tierlist.tiers };
    nextTiers[from] = fromItems.filter((item) => item !== activeId);
    const insertIndex = overId.startsWith("container-") || overIndex === -1
      ? toItems.length
      : overIndex;
    nextTiers[to] = [
      ...toItems.slice(0, insertIndex),
      activeId,
      ...toItems.slice(insertIndex),
    ];

    setTierlist({
      ...tierlist,
      tiers: nextTiers,
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!tierlist || !over) {
      return;
    }

    const activeId = active.id as string;
    const overId = over.id as string;
    const from = getContainer(activeId);
    const to = getContainer(overId);

    if (!from || !to) {
      return;
    }

    if (from === to) {
      const items = tierlist.tiers[from];
      const oldIndex = items.indexOf(activeId);
      const newIndex = items.indexOf(overId);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        markSaving();
        const updated = arrayMove(items, oldIndex, newIndex);
        setTierlist({
          ...tierlist,
          tiers: { ...tierlist.tiers, [from]: updated },
        });
      }
      return;
    }
  };

  const membersById = useMemo(() => {
    return squad.reduce<Record<string, string>>((acc, member) => {
      acc[member.id] = member.name;
      return acc;
    }, {});
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--text-muted)]">
        Loading tierlist...
      </div>
    );
  }

  if (!tierlist) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--text-muted)]">
        Tierlist not found.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <Link
        href="/tierlists"
        className="text-xs uppercase tracking-[0.3em] text-[var(--text-muted)] transition hover:text-[var(--accent)]"
      >
        Back to tierlists
      </Link>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-2 text-sm text-[var(--text-muted)]">
              Title
              <input
                className="border border-[var(--border)] bg-[var(--navy)] px-4 py-3 text-base text-[var(--text)] outline-none transition focus:border-[var(--accent)]"
                value={tierlist.title}
                onChange={(event) => {
                  markSaving();
                  setTierlist({ ...tierlist, title: event.target.value });
                }}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {authorOptions.map((name) => {
                const selected = tierlist.authors.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => toggleAuthor(name)}
                    className={`border px-3 py-2 text-xs transition ${
                      selected
                        ? "border-[var(--accent)] bg-[rgba(255,122,26,0.15)] text-[var(--text)]"
                        : "border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
          {error ? (
            <div className="text-sm text-[var(--accent)]">{error}</div>
          ) : null}
          {saveState === "Error" ? (
            <div className="text-sm text-[var(--accent)]">
              Autosave failed. Check connection.
            </div>
          ) : null}
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--panel)] p-6">
        <DndContext
          sensors={sensors}
          collisionDetection={(args) => {
            const pointer = pointerWithin(args);
            if (pointer.length) {
              return pointer;
            }
            return rectIntersection(args);
          }}
          onDragStart={(event) => setActiveId(event.active.id as string)}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="space-y-2">
            {(["S", "A", "B", "C", "Z"] as TierKey[]).map((tier) => (
              <TierRow
                key={tier}
                tier={tier}
                label={tierLabels[tier]}
                members={tierlist.tiers[tier]}
                membersById={membersById}
              />
            ))}
          </div>

          <div className="mt-6">
            <div className="mb-3 text-xs uppercase tracking-[0.3em] text-[var(--text-muted)]">
              Unranked Pool
            </div>
            <TierPool
              members={tierlist.tiers.unranked}
              membersById={membersById}
            />
          </div>
          <DragOverlay>
            {activeId ? (
              <MemberCard name={membersById[activeId] || activeId} active />
            ) : null}
          </DragOverlay>
        </DndContext>
      </section>
    </div>
  );
}

function TierRow({
  tier,
  label,
  members,
  membersById,
}: {
  tier: TierKey;
  label: string;
  members: string[];
  membersById: Record<string, string>;
}) {
  return (
    <div className="flex flex-col overflow-hidden border border-[var(--border)] bg-[var(--navy)] md:flex-row">
      <div
        className={`flex w-full items-center justify-center px-6 py-4 text-lg font-semibold text-[#141414] md:w-24 ${
          tierColors[tier]
        }`}
      >
        {label}
      </div>
      <div className="flex-1 p-3">
        <TierDropzone tier={tier} members={members} membersById={membersById} />
      </div>
    </div>
  );
}

function TierPool({
  members,
  membersById,
}: {
  members: string[];
  membersById: Record<string, string>;
}) {
  return (
    <TierDropzone tier="unranked" members={members} membersById={membersById} />
  );
}

function TierDropzone({
  tier,
  members,
  membersById,
}: {
  tier: TierKey;
  members: string[];
  membersById: Record<string, string>;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `container-${tier}` });

  return (
    <SortableContext items={members} strategy={rectSortingStrategy}>
      <div
        ref={setNodeRef}
        className={`min-h-[72px] border border-[var(--border)] bg-[#121212] p-3 ${
          isOver ? "outline outline-1 outline-[var(--accent)]" : ""
        }`}
        id={`container-${tier}`}
      >
        <div className="flex flex-wrap gap-3">
          {members.map((memberId) => (
            <SortableMember key={memberId} id={memberId} name={membersById[memberId]} />
          ))}
        </div>
      </div>
    </SortableContext>
  );
}

function SortableMember({ id, name }: { id: string; name: string }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <MemberCard name={name} dragging={isDragging} />
    </div>
  );
}

function MemberCard({
  name,
  dragging,
  active,
}: {
  name: string;
  dragging?: boolean;
  active?: boolean;
}) {
  const initials = name
    ? name
        .split(" ")
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "??";

  return (
    <div
      className={`flex h-16 w-16 flex-col items-center justify-center border border-[var(--border)] bg-[#1a1a1a] text-xs font-semibold uppercase text-[var(--text)] transition ${
        dragging
          ? "opacity-40"
          : "hover:border-[var(--accent)] hover:text-[var(--accent)]"
      } ${active ? "border-[var(--accent)]" : ""}`}
    >
      <span className="text-sm">{initials}</span>
      <span className="mt-1 max-w-[60px] truncate text-[9px] font-medium normal-case text-[var(--text-muted)]">
        {name}
      </span>
    </div>
  );
}
