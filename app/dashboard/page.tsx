"use client";

import { useEffect, useMemo, useState } from "react";
import { squad } from "@/data/squad";
import { getTierlists, normalizeTierlist } from "@/lib/tierlists";
import type { TierKey, Tierlist } from "@/lib/types";

const tierOrder: TierKey[] = ["S", "A", "B", "C", "Z", "unranked"];
const rankedTiers: TierKey[] = ["S", "A", "B", "C", "Z"];
const tierScore: Record<TierKey, number> = {
  S: 5,
  A: 4,
  B: 3,
  C: 2,
  Z: 1,
  unranked: 0,
};

type MemberStats = {
  id: string;
  name: string;
  counts: Record<TierKey, number>;
  rankedIn: number;
  unrankedIn: number;
};

type AuthorStats = {
  name: string;
  tierlistsCreated: number;
  rankedGiven: number;
  unrankedGiven: number;
  memberBreakdown: Record<string, Record<TierKey, number>>;
};

type AuthorPair = {
  a: string;
  b: string;
  similarity: number;
};

export default function DashboardPage() {
  const [tierlists, setTierlists] = useState<Tierlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"matrix" | "similarity" | "bias">("matrix");

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data, error: loadError } = await getTierlists();
      if (active && loadError) {
        setError("Failed to load dashboard data.");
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

  const stats = useMemo(() => {
    const membersById = squad.reduce<Record<string, string>>((acc, member) => {
      acc[member.id] = member.name;
      return acc;
    }, {});

    const memberStats: Record<string, MemberStats> = {};
    squad.forEach((member) => {
      memberStats[member.id] = {
        id: member.id,
        name: member.name,
        counts: {
          S: 0,
          A: 0,
          B: 0,
          C: 0,
          Z: 0,
          unranked: 0,
        },
        rankedIn: 0,
        unrankedIn: 0,
      };
    });

    const authorStats: Record<string, AuthorStats> = {};

    tierlists.forEach((tierlist) => {
      const rankedSet = new Set<string>();
      const unrankedSet = new Set<string>(tierlist.tiers?.unranked || []);

      rankedTiers.forEach((tier) => {
        (tierlist.tiers?.[tier] || []).forEach((memberId) => {
          rankedSet.add(memberId);
        });
      });

      rankedSet.forEach((memberId) => {
        if (memberStats[memberId]) {
          memberStats[memberId].rankedIn += 1;
        }
      });
      unrankedSet.forEach((memberId) => {
        if (memberStats[memberId]) {
          memberStats[memberId].unrankedIn += 1;
        }
      });

      tierOrder.forEach((tier) => {
        (tierlist.tiers?.[tier] || []).forEach((memberId) => {
          if (memberStats[memberId]) {
            memberStats[memberId].counts[tier] += 1;
          }
        });
      });

      (tierlist.authors || []).forEach((author) => {
        if (!authorStats[author]) {
          authorStats[author] = {
            name: author,
            tierlistsCreated: 0,
            rankedGiven: 0,
            unrankedGiven: 0,
            memberBreakdown: {},
          };
        }

        authorStats[author].tierlistsCreated += 1;

        tierOrder.forEach((tier) => {
          (tierlist.tiers?.[tier] || []).forEach((memberId) => {
            if (!authorStats[author].memberBreakdown[memberId]) {
              authorStats[author].memberBreakdown[memberId] = {
                S: 0,
                A: 0,
                B: 0,
                C: 0,
                Z: 0,
                unranked: 0,
              };
            }
            authorStats[author].memberBreakdown[memberId][tier] += 1;
            if (tier === "unranked") {
              authorStats[author].unrankedGiven += 1;
            } else {
              authorStats[author].rankedGiven += 1;
            }
          });
        });
      });
    });

    const memberList = Object.values(memberStats);
    const authorList = Object.values(authorStats).sort(
      (a, b) => b.tierlistsCreated - a.tierlistsCreated
    );

    const globalMemberAvg: Record<string, number> = {};
    memberList.forEach((member) => {
      const total = tierOrder.reduce(
        (sum, tier) => sum + member.counts[tier],
        0
      );
      const weighted = tierOrder.reduce(
        (sum, tier) => sum + member.counts[tier] * tierScore[tier],
        0
      );
      globalMemberAvg[member.id] = total ? weighted / total : 0;
    });

    const authorMemberAvg: Record<string, Record<string, number>> = {};
    authorList.forEach((author) => {
      authorMemberAvg[author.name] = {};
      squad.forEach((member) => {
        const breakdown = author.memberBreakdown[member.id];
        if (!breakdown) {
          authorMemberAvg[author.name][member.id] = 0;
          return;
        }
        const total = tierOrder.reduce(
          (sum, tier) => sum + breakdown[tier],
          0
        );
        const weighted = tierOrder.reduce(
          (sum, tier) => sum + breakdown[tier] * tierScore[tier],
          0
        );
        authorMemberAvg[author.name][member.id] = total ? weighted / total : 0;
      });
    });

    const authorPairs: AuthorPair[] = [];
    for (let i = 0; i < authorList.length; i += 1) {
      for (let j = i + 1; j < authorList.length; j += 1) {
        const a = authorList[i].name;
        const b = authorList[j].name;
        const diffs = squad.map((member) => {
          const aScore = authorMemberAvg[a]?.[member.id] ?? 0;
          const bScore = authorMemberAvg[b]?.[member.id] ?? 0;
          return Math.abs(aScore - bScore);
        });
        const avgDiff = diffs.length
          ? diffs.reduce((sum, value) => sum + value, 0) / diffs.length
          : 0;
        const similarity = Math.max(0, 1 - avgDiff / 5);
        authorPairs.push({ a, b, similarity });
      }
    }

    return {
      membersById,
      memberList,
      authorList,
      globalMemberAvg,
      authorMemberAvg,
      authorPairs,
    };
  }, [tierlists]);

  const mostUnrankedAuthors = useMemo(() => {
    return [...stats.authorList]
      .sort((a, b) => b.unrankedGiven - a.unrankedGiven)
      .slice(0, 3);
  }, [stats.authorList]);

  const sortedMembers = useMemo(() => {
    return [...stats.memberList].sort(
      (a, b) => b.rankedIn - a.rankedIn
    );
  }, [stats.memberList]);

  const similarityByAuthor = useMemo(() => {
    const map: Record<string, { most: AuthorPair[]; least: AuthorPair[] }> = {};
    stats.authorList.forEach((author) => {
      const related = stats.authorPairs.filter(
        (pair) => pair.a === author.name || pair.b === author.name
      );
      const normalized = related.map((pair) => {
        const other = pair.a === author.name ? pair.b : pair.a;
        return { ...pair, a: author.name, b: other };
      });
      const most = [...normalized]
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 3);
      const least = [...normalized]
        .sort((a, b) => a.similarity - b.similarity)
        .slice(0, 3);
      map[author.name] = { most, least };
    });
    return map;
  }, [stats.authorList, stats.authorPairs]);

  const biasByAuthor = useMemo(() => {
    const map: Record<string, { high: [string, number][]; low: [string, number][] }> =
      {};
    stats.authorList.forEach((author) => {
      const deltas = squad.map((member) => {
        const authorAvg = stats.authorMemberAvg[author.name]?.[member.id] ?? 0;
        const globalAvg = stats.globalMemberAvg[member.id] ?? 0;
        return [member.name, authorAvg - globalAvg] as [string, number];
      });
      const high = [...deltas].sort((a, b) => b[1] - a[1]).slice(0, 3);
      const low = [...deltas].sort((a, b) => a[1] - b[1]).slice(0, 3);
      map[author.name] = { high, low };
    });
    return map;
  }, [stats.authorList, stats.authorMemberAvg, stats.globalMemberAvg]);

  if (loading) {
    return (
      <div className="border border-[var(--border)] bg-[var(--panel)] p-6 text-sm text-[var(--text-muted)]">
        Loading dashboard...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="border border-[var(--border)] bg-[var(--panel)] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Dashboard</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Statistics for being picked, picking, and author relationships.
            </p>
          </div>
          <span className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
            {tierlists.length} tierlists tracked
          </span>
        </div>
        {mostUnrankedAuthors.length ? (
          <div className="flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
            <span className="uppercase tracking-[0.2em]">Most unranked:</span>
            {mostUnrankedAuthors.map((author) => (
              <span key={author.name} className="border border-[var(--border)] px-3 py-1">
                {author.name} ({author.unrankedGiven})
              </span>
            ))}
          </div>
        ) : null}
        {error ? (
          <div className="mt-3 text-sm text-[var(--accent)]">{error}</div>
        ) : null}
      </section>

      <section className="border border-[var(--border)] bg-[var(--panel)] p-6">
        <h3 className="mb-4 text-lg font-semibold">Being picked</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
                <th className="border-b border-[var(--border)] py-2">Member</th>
                <th className="border-b border-[var(--border)] py-2">Ranked in</th>
                <th className="border-b border-[var(--border)] py-2">Unranked in</th>
                {rankedTiers.map((tier) => (
                  <th key={tier} className="border-b border-[var(--border)] py-2">
                    {tier}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedMembers.map((member) => (
                <tr key={member.id} className="border-b border-[var(--border)]">
                  <td className="py-3 font-medium text-[var(--text)]">
                    {member.name}
                  </td>
                  <td className="py-3 text-[var(--text)]">{member.rankedIn}</td>
                  <td className="py-3 text-[var(--text-muted)]">
                    {member.unrankedIn}
                  </td>
                  {rankedTiers.map((tier) => (
                    <td key={tier} className="py-3 text-[var(--text)]">
                      {member.counts[tier]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--panel)] p-6">
        <h3 className="mb-4 text-lg font-semibold">Picking</h3>
        <div className="flex flex-col gap-4">
          {stats.authorList.length === 0 ? (
            <div className="text-sm text-[var(--text-muted)]">
              No author stats yet. Create a tierlist first.
            </div>
          ) : (
            stats.authorList.map((author) => (
              <details key={author.name} className="border border-[var(--border)]">
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--text)]">
                  {author.name} · {author.tierlistsCreated} tierlists · {author.rankedGiven} ranked · {author.unrankedGiven} unranked
                </summary>
                <div className="overflow-x-auto border-t border-[var(--border)] p-4">
                  <table className="w-full min-w-[700px] border-collapse text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
                        <th className="border-b border-[var(--border)] py-2">Member</th>
                        {tierOrder.map((tier) => (
                          <th key={tier} className="border-b border-[var(--border)] py-2">
                            {tier}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {squad.map((member) => {
                        const breakdown = author.memberBreakdown[member.id] || {
                          S: 0,
                          A: 0,
                          B: 0,
                          C: 0,
                          Z: 0,
                          unranked: 0,
                        };
                        return (
                          <tr key={member.id} className="border-b border-[var(--border)]">
                            <td className="py-3 font-medium text-[var(--text)]">
                              {member.name}
                            </td>
                            {tierOrder.map((tier) => (
                              <td key={tier} className="py-3 text-[var(--text)]">
                                {breakdown[tier]}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            ))
          )}
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--panel)] p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h3 className="text-lg font-semibold">Author relationships</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("matrix")}
              className={`border px-3 py-1 text-xs uppercase tracking-[0.2em] ${
                tab === "matrix"
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--text-muted)]"
              }`}
            >
              Matrix
            </button>
            <button
              type="button"
              onClick={() => setTab("similarity")}
              className={`border px-3 py-1 text-xs uppercase tracking-[0.2em] ${
                tab === "similarity"
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--text-muted)]"
              }`}
            >
              Similarity
            </button>
            <button
              type="button"
              onClick={() => setTab("bias")}
              className={`border px-3 py-1 text-xs uppercase tracking-[0.2em] ${
                tab === "bias"
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--text-muted)]"
              }`}
            >
              Bias
            </button>
          </div>
        </div>

        {tab === "matrix" ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-xs">
              <thead>
                <tr className="text-left uppercase tracking-[0.2em] text-[var(--text-muted)]">
                  <th className="border-b border-[var(--border)] py-2">Author</th>
                  {squad.map((member) => (
                    <th key={member.id} className="border-b border-[var(--border)] py-2">
                      {member.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.authorList.map((author) => (
                  <tr key={author.name} className="border-b border-[var(--border)]">
                    <td className="py-2 text-sm font-semibold text-[var(--text)]">
                      {author.name}
                    </td>
                    {squad.map((member) => {
                      const score = stats.authorMemberAvg[author.name]?.[member.id] ?? 0;
                      const alpha = Math.min(0.7, score / 6);
                      return (
                        <td
                          key={member.id}
                          className="py-2 text-center text-[var(--text)]"
                          style={{ background: `rgba(255, 122, 26, ${alpha})` }}
                        >
                          {score.toFixed(2)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {tab === "similarity" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {stats.authorList.map((author) => (
              <div key={author.name} className="border border-[var(--border)] p-4">
                <h4 className="mb-3 text-sm font-semibold text-[var(--text)]">
                  {author.name}
                </h4>
                <div className="grid gap-3 text-sm">
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
                      Most similar
                    </div>
                    {similarityByAuthor[author.name]?.most?.map((pair) => (
                      <div key={pair.b} className="text-[var(--text)]">
                        {pair.b}: {(pair.similarity * 100).toFixed(0)}%
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
                      Most different
                    </div>
                    {similarityByAuthor[author.name]?.least?.map((pair) => (
                      <div key={pair.b} className="text-[var(--text)]">
                        {pair.b}: {(pair.similarity * 100).toFixed(0)}%
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === "bias" ? (
          <div className="grid gap-4 md:grid-cols-2">
            {stats.authorList.map((author) => (
              <div key={author.name} className="border border-[var(--border)] p-4">
                <h4 className="mb-3 text-sm font-semibold text-[var(--text)]">
                  {author.name}
                </h4>
                <div className="grid gap-3 text-sm">
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
                      Favorites
                    </div>
                    {biasByAuthor[author.name]?.high?.map(([name, delta]) => (
                      <div key={name} className="text-[var(--text)]">
                        {name}: +{delta.toFixed(2)}
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
                      Toughest
                    </div>
                    {biasByAuthor[author.name]?.low?.map(([name, delta]) => (
                      <div key={name} className="text-[var(--text)]">
                        {name}: {delta.toFixed(2)}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
