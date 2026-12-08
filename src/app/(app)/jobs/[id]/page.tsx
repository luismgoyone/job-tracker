import { notFound } from "next/navigation";
import { Suspense } from "react";

import { JobEditor } from "@/components/job-editor";
import { LoadError } from "@/components/load-error";
import { getJob } from "@/lib/jobs/repo";
import { requireOwner } from "@/lib/require-owner";

type Props = { params: Promise<{ id: string }> };

export default function JobPage({ params }: Props) {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Loading your Sheet…</p>}>
      <JobData params={params} />
    </Suspense>
  );
}

async function JobData({ params }: Props) {
  await requireOwner();
  const { id } = await params;
  let detail;
  try {
    detail = await getJob(id);
  } catch (error) {
    console.error("Failed to read the Sheet", error);
    return <LoadError />;
  }
  if (!detail) notFound();
  const { job, timeline } = detail;

  const facts = [
    ["Company", job.company],
    ["Source", job.source],
    ["Work type", job.workType],
    ["Location", job.location],
    ["Salary (as posted)", job.salary],
    [
      job.status === "Needs you" || job.status === "Saved" ? "Added on" : "Applied on",
      job.appliedOn,
    ],
    ["Applied by", job.appliedBy],
    ["Last update", job.lastUpdate],
  ].filter(([, v]) => v);

  return (
    <article className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        <header className="space-y-2">
          <p className="text-sm text-neutral-500">{job.company}</p>
          <h1 className="text-2xl font-semibold tracking-tight">{job.role || "(no role)"}</h1>
          {job.url && (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-sm text-blue-700 underline dark:text-blue-400"
            >
              Open original posting
            </a>
          )}
        </header>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-neutral-500">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {job.status === "Needs you" && job.needsYouReason && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm [overflow-wrap:anywhere] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            Needs you: {job.needsYouReason}
          </p>
        )}
        <section aria-labelledby="posting" className="space-y-2">
          <h2 id="posting" className="text-sm font-semibold">
            Saved posting
          </h2>
          {job.description ? (
            <div
              data-description
              className="rounded-lg border border-neutral-200 p-4 text-sm leading-relaxed whitespace-pre-wrap dark:border-neutral-700"
            >
              {job.description}
            </div>
          ) : (
            <p className="text-sm text-neutral-500">No posting text saved yet.</p>
          )}
        </section>
        {job.answersGiven && (
          <section aria-labelledby="answers" className="space-y-2">
            <h2 id="answers" className="text-sm font-semibold">
              Answers given
            </h2>
            <div className="rounded-lg border border-neutral-200 p-4 text-sm whitespace-pre-wrap dark:border-neutral-700">
              {job.answersGiven}
            </div>
          </section>
        )}
      </div>
      <aside className="space-y-8">
        <JobEditor key={job.id} id={job.id} status={job.status} notes={job.notes} />
        <section aria-labelledby="timeline-heading" className="space-y-2">
          <h2 id="timeline-heading" className="text-sm font-semibold">
            Timeline
          </h2>
          {timeline.length ? (
            <ol
              aria-label="Timeline"
              className="space-y-2 border-l border-neutral-200 pl-4 text-sm dark:border-neutral-700"
            >
              {timeline.map((e, i) => (
                <li key={i}>
                  <span className="text-xs text-neutral-500 tabular-nums">{e.date}</span>{" "}
                  <span>{e.event}</span>{" "}
                  <span className="text-xs text-neutral-500">· {e.source}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-neutral-500">Nothing yet.</p>
          )}
        </section>
      </aside>
    </article>
  );
}
