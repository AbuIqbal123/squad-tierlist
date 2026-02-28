"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { squad } from "@/data/squad";
import {
  createTierlist,
  emptyTiers,
  getTierlists,
  normalizeTierlist,
} from "@/lib/tierlists";
import type { Tierlist } from "@/lib/types";

type CreateState = {
  title: string;
  authors: string[];
};

export default function TierlistsPage() {
  const router = useRouter();
  const [tierlists, setTierlists] = useState<Tierlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState<CreateState>({
    title: "",
    authors: [],
  });
  const [formError, setFormError] = useState<string | null>(null);

  const authorOptions = useMemo(() => squad.map((member) => member.name), []);

  useEffect(() => {
    let active = true;

    const load = async () => {
      const { data, error: loadError } = await getTierlists();
      if (active && loadError) {
        setError("Failed to load tierlists.");
      }
      if (active && data) {
        setTierlists((data as Tierlist[]).map(normalizeTierlist));
      }
      if (active) {
        setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, []);

  const toggleAuthor = (name: string) => {
    setForm((prev) => {
      const exists = prev.authors.includes(name);
      return {
        ...prev,
        authors: exists
          ? prev.authors.filter((author) => author !== name)
          : [...prev.authors, name],
      };
    });
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.title.trim()) {
      setFormError("Please enter a title.");
      return;
    }
    setCreating(true);
    setFormError(null);

    const memberIds = squad.map((member) => member.id);
    const { data, error } = await createTierlist({
      title: form.title.trim(),
      authors: form.authors,
      tiers: emptyTiers(memberIds),
    });

    if (error || !data) {
      setFormError("Failed to create tierlist.");
      setCreating(false);
      return;
    }

    router.push(`/tierlists/${data.id}`);
  };

  const formatDate = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "";
    }
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = String(date.getFullYear());
    return `${day}-${month}-${year}`;
  };

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-semibold">All tierlists</h2>
          <span className="text-sm text-[var(--text-muted)]">
            {loading ? "Loading..." : `${tierlists.length} total`}
          </span>
        </div>
        {error ? (
          <div className="mb-4 border border-[var(--border)] bg-[#151515] px-4 py-3 text-sm text-[var(--text-muted)]">
            {error}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowModal(true);
          }}
          className="mb-6 bg-[var(--accent)] px-5 py-3 text-xs font-semibold uppercase tracking-[0.25em] text-[#120a02] shadow-[0_0_18px_rgba(255,122,26,0.35)] transition hover:bg-[var(--accent-strong)]"
        >
          Create new tierlist
        </button>
        {tierlists.length === 0 && !loading ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] px-6 py-10 text-center text-sm text-[var(--text-muted)]">
            No tierlists yet. Create your first one above.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {tierlists.map((tierlist) => (
              <Link
                key={tierlist.id}
                href={`/tierlists/${tierlist.id}`}
                className="group rounded-2xl border border-[var(--border)] bg-[var(--navy)] p-5 transition hover:border-[var(--accent)]"
              >
                <div className="flex flex-col gap-2">
                  <h3 className="text-lg font-semibold text-[var(--text)]">
                    {tierlist.title}
                  </h3>
                  <p className="text-sm text-[var(--text-muted)]">
                    {tierlist.authors?.length
                      ? tierlist.authors.join(", ")
                      : "No authors listed"}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Open tierlist</span>
                  <span className="transition group-hover:text-[var(--accent)]">
                    {tierlist.updated_at
                      ? `Updated ${formatDate(tierlist.updated_at)}`
                      : "Updated just now"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {showModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold">Create new tierlist</h2>
                <p className="text-sm text-[var(--text-muted)]">
                  Add a title and pick the authors who made this ranking.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  setFormError(null);
                }}
                className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)] hover:text-[var(--accent)]"
              >
                Close
              </button>
            </div>
            <form className="flex flex-col gap-6" onSubmit={handleCreate}>
              <label className="flex flex-col gap-2 text-sm">
                <span className="text-[var(--text-muted)]">Title</span>
                <input
                  className="border border-[var(--border)] bg-[var(--navy)] px-4 py-3 text-base text-[var(--text)] outline-none transition focus:border-[var(--accent)]"
                  value={form.title}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, title: event.target.value }))
                  }
                  placeholder="Friday night ranking"
                />
              </label>
              {formError ? (
                <div className="text-sm text-[var(--accent)]">{formError}</div>
              ) : null}
              <div className="flex flex-col gap-3">
                <span className="text-sm text-[var(--text-muted)]">Authors</span>
                <div className="flex flex-wrap gap-2">
                  {authorOptions.map((name) => {
                    const selected = form.authors.includes(name);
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
              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={creating}
                  className="bg-[var(--accent)] px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#120a02] transition hover:bg-[var(--accent-strong)] disabled:opacity-60"
                >
                  {creating ? "Creating..." : "Create tierlist"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setFormError(null);
                  }}
                  className="border border-[var(--border)] px-6 py-3 text-xs uppercase tracking-[0.2em] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
