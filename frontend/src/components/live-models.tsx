"use client";

import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";

// Each model decision is a named route on the API; this groups them by the module that uses them.
const GROUPS: { module: string; routes: { route: string; job: string }[] }[] = [
  {
    module: "Ask",
    routes: [
      { route: "ask.plan", job: "Plans the searches" },
      { route: "ask.answer", job: "Writes the cited answer" },
      { route: "ask.claims", job: "Splits the answer into claims" },
    ],
  },
  {
    module: "Write",
    routes: [
      { route: "research.agent", job: "Picks the sources" },
      { route: "writer.outline", job: "Outlines the article" },
      { route: "writer.section", job: "Drafts each section" },
      { route: "writer.editor", job: "Checks the reading level" },
    ],
  },
  { module: "Chat", routes: [{ route: "chat.supervisor", job: "Runs the conversation and its tools" }] },
  { module: "Fact-checking", routes: [{ route: "judge.grounding", job: "Checks every claim" }] },
  {
    module: "Evals",
    routes: [
      { route: "evals.questions", job: "Writes test questions" },
      { route: "evals.grader", job: "Grades answers" },
    ],
  },
];

function provider(model: string): string {
  if (model.startsWith("claude")) return "Anthropic";
  if (model.startsWith("gpt") || /^o\d/.test(model)) return "OpenAI";
  if (model === "fake") return "Offline fake";
  return "Local";
}

/** The models serving each route right now, read from the API's health check. */
export function LiveModels() {
  const health = useApi("health", (s) => api.health(s));

  if (health.status === "loading") return <p className="text-sm text-muted">Asking the API which models are running…</p>;
  if (health.status === "error") {
    return (
      <p className="text-sm text-muted">
        The API isn’t reachable right now, so the live model list can’t be shown. If the demo has been idle, it may be
        waking up: try again in a minute.
      </p>
    );
  }

  const { models, offline, judge } = health.data;
  return (
    <div className="space-y-4">
      {offline && (
        <p role="status" className="rounded-md border border-warn/40 bg-warn-soft px-3.5 py-2.5 text-sm">
          <span className="font-semibold">Offline mode.</span> No model keys are set, so deterministic fakes answer.
          The flow is real; the answers are not.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {GROUPS.map((group) => (
          <div key={group.module} className="rounded-lg border border-rule bg-surface p-4">
            <h3 className="mb-2 font-serif text-lg font-semibold">{group.module}</h3>
            <ul className="space-y-1.5 text-sm">
              {group.routes.map(({ route, job }) => {
                const model = models[route];
                return (
                  <li key={route} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span>
                      {job} <span className="font-mono text-xs text-faint">{route}</span>
                    </span>
                    <span className="font-mono text-xs">
                      {model ? (
                        <>
                          {model} <span className="text-muted">· {provider(model)}</span>
                        </>
                      ) : (
                        <span className="text-muted">not configured</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {judge && (
        <p className="text-sm text-muted">
          Fact-checking backend in use: <span className="font-mono text-xs text-ink">{judge}</span>. It always runs on a
          different model from the one that writes.
        </p>
      )}
    </div>
  );
}
