import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LiveModels } from "@/components/live-models";
import { ButtonLink, Card, Container, PageHeader, Tag } from "@/components/ui";
import { API_URL } from "@/lib/api";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "What each part of Footnote does, and the AI architecture behind it: retrieval, agents, fact-checking, MCP and evaluation.",
};

type UseCase = {
  title: string;
  who: string;
  what: ReactNode;
  example: string;
  modules: { label: string; href: string }[];
};

const USE_CASES: UseCase[] = [
  {
    title: "Read historical scholars in their own words",
    who: "Students, teachers and curious readers",
    what: "Ask about Ida B. Wells, Carter G. Woodson, W. E. B. Du Bois, Frederick Douglass, Anna Julia Cooper and other Black American scholars, writers and educators. Answers are built from their public-domain books and biographies, every sentence links to the passage it came from, and quotations keep their original wording.",
    example: "What did Ida B. Wells write about the press?",
    modules: [
      { label: "Ask", href: "#ask" },
      { label: "Scholars", href: "#scholars" },
    ],
  },
  {
    title: "Understand current research without the jargon",
    who: "Anyone curious about a field, and practitioners outside it",
    what: "Ask about open-access papers by working researchers, from public health and social work to veterinary science and computer science. You get a plain-language answer that cites the papers it relies on, or a clear statement that the collection doesn’t cover the question.",
    example: "How do older adults prepare for and cope with extreme heat?",
    modules: [{ label: "Ask", href: "#ask" }],
  },
  {
    title: "Turn a scholar’s text into a story for any reader",
    who: "Educators, researchers and science communicators",
    what: "Pick one work, a historical book or a research paper, or a scholar’s whole body of work, and a reader: grade 4, grade 8 or general adult. Agents write a short article from those texts alone, fact-check every claim against them, and hold it until a person approves it.",
    example: "What schooling looked like for Black children before 1861, for grade 4 readers.",
    modules: [
      { label: "Write", href: "#write" },
      { label: "Scholars", href: "#scholars" },
    ],
  },
  {
    title: "Give your AI assistant a source it can cite",
    who: "Developers and teams using AI assistants",
    what: (
      <>
        Connect Claude Code or any MCP client to Footnote. Your assistant can search and read the scholars’ texts,
        each with its licence, or call <code className="font-mono text-xs">ask_corpus</code> for an answer that has
        already been fact-checked.
      </>
    ),
    example: "Use Footnote to find what Carter G. Woodson wrote about education.",
    modules: [
      { label: "Chat", href: "#chat" },
      { label: "MCP", href: "#shared" },
    ],
  },
];

type Step = { title: string; text: ReactNode };

type Module = {
  id: string;
  name: string;
  architecture: string;
  purpose: string;
  flow: string[];
  steps: Step[];
  builtWith: string[];
  routes: string[];
  href: string;
  cta: string;
};

const MODULES: Module[] = [
  {
    id: "ask",
    name: "Ask",
    architecture: "Retrieval agent · LangGraph state machine",
    purpose:
      "Ask a question in plain language. Every sentence of the answer cites the passage it came from, and any claim that can’t be traced to a passage is withheld and shown to you.",
    flow: ["Plan", "Retrieve", "Answer", "Check claims", "Revise once", "Finalize"],
    steps: [
      {
        title: "Plan",
        text: "One model call decides whether the question is in scope, rewrites a follow-up so it stands on its own, and writes one to three search queries: one per part of a comparison.",
      },
      {
        title: "Retrieve",
        text: "Keyword search (BM25) and meaning-based search (embeddings) run over one Pinecone index. Their results are merged by reciprocal rank fusion, and a cross-encoder reranker picks the best eight passages. If the reranker is unavailable, search keeps the merged order instead of failing.",
      },
      {
        title: "Answer",
        text: "The model sees only those passages and cites them by ID: natively on Claude, and on OpenAI through numbered passages that code maps back. A citation that points at no passage is dropped.",
      },
      {
        title: "Check claims",
        text: "The answer is split into atomic claims, and a judge running on a different model checks each one against the passages its sentence cites. It fails closed: a “supported” verdict must quote the passage word for word.",
      },
      {
        title: "Revise, then withhold",
        text: "Failing claims are named back to the writer for one rewrite. Anything still unsupported is removed from the answer and listed as withheld.",
      },
    ],
    builtWith: ["LangGraph", "Pinecone hybrid search", "Reciprocal rank fusion", "Cross-encoder rerank", "Grounding judge"],
    routes: ["ask.plan", "ask.answer", "ask.claims", "judge.grounding"],
    href: "/",
    cta: "Ask a question",
  },
  {
    id: "write",
    name: "Write",
    architecture: "Multi-agent writer · parallel drafting · human approval",
    purpose:
      "Choose a topic, a scholar or a single paper, and a reader: grade 4, grade 8 or general adult. A team of agents writes a short cited article, then waits for a person to approve it.",
    flow: ["Research", "Outline", "Draft sections in parallel", "Level check", "Your review", "Publish"],
    steps: [
      {
        title: "Research",
        text: "A tool-using research agent searches the collection from several angles through Footnote’s own MCP tools, and returns the passages it picked with a reason for each. Starting from one paper limits it to that paper.",
      },
      {
        title: "Outline",
        text: "A title and two to five sections, each bound to the passages it may use.",
      },
      {
        title: "Draft in parallel",
        text: "Sections are written at the same time (LangGraph’s Send). Each runs its own loop: draft, split into claims, judge, and redraft the claims that failed. Anything still unsupported is dropped.",
      },
      {
        title: "Level check",
        text: "A Flesch-Kincaid score and an editor model judge whether the article suits the chosen reader. A misfit goes back for one more round, with the editor’s note.",
      },
      {
        title: "Your review",
        text: "The workflow pauses for a person. The pause is saved in MongoDB, so it survives a server restart. Approve to publish, or send notes for another round.",
      },
    ],
    builtWith: ["LangGraph fan-out (Send)", "interrupt() + MongoDB checkpoints", "MCP tools", "Grounding judge"],
    routes: ["research.agent", "writer.outline", "writer.section", "writer.editor", "judge.grounding"],
    href: "/write",
    cta: "Write an article",
  },
  {
    id: "chat",
    name: "Chat",
    architecture: "Supervisor agent · agents as tools over MCP",
    purpose:
      "Hold an open-ended research conversation. A supervisor agent decides which tools to call, and you watch each call as it happens.",
    flow: ["Your message", "Supervisor decides", "MCP tool calls", "Verified answer"],
    steps: [
      {
        title: "Agents as tools",
        text: (
          <>
            Its tools include <code className="font-mono text-xs">ask_corpus</code>, which runs the whole Ask agent,
            and <code className="font-mono text-xs">start_draft</code>, which runs the writer up to its review pause,
            plus tools to search and read passages.
          </>
        ),
      },
      {
        title: "Everything over MCP",
        text: "The supervisor reaches every tool, the other agents included, through Footnote’s MCP server: exactly the tools Claude Desktop or Claude Code see when they connect.",
      },
      {
        title: "Tool-calling loop",
        text: "On Claude it runs on the SDK’s tool runner; on OpenAI, on a function-calling loop over the same MCP sessions.",
      },
      {
        title: "Grounded by rule",
        text: "It may not state a fact that didn’t come from a tool result, and factual answers come from ask_corpus, which is already fact-checked. Other MCP servers can be attached, but their output is treated as untrusted.",
      },
    ],
    builtWith: ["Tool calling", "MCP client", "Agents as tools", "Live tool trace"],
    routes: ["chat.supervisor"],
    href: "/chat",
    cta: "Open a chat",
  },
  {
    id: "scholars",
    name: "Scholars",
    architecture: "The collection · no model involved",
    purpose:
      "Browse the historical scholars and the authors of the research papers, with the source and licence of every work.",
    flow: ["Browse", "Open a scholar", "Ask about them", "Write from one work"],
    steps: [
      { title: "Works", text: "Each scholar’s page lists their works, each with its licence and a link to its source." },
      { title: "Scoped questions", text: "Questions asked on a scholar’s page are limited to that scholar’s work." },
      { title: "Write from this", text: "Starts an article that may only use that one work." },
      { title: "Storage", text: "Texts and passages live in MongoDB; the passages are indexed in Pinecone for search." },
    ],
    builtWith: ["MongoDB", "Pinecone"],
    routes: [],
    href: "/scholars",
    cta: "Browse scholars",
  },
  {
    id: "evals",
    name: "Evals",
    architecture: "Evaluation harness · release gates",
    purpose: "See how well each part works, measured rather than claimed.",
    flow: ["Write questions", "Review by hand", "Run the suites", "Gate the release"],
    steps: [
      {
        title: "Retrieval",
        text: "Keyword, semantic, hybrid, and hybrid with reranking, compared on recall@5, recall@10, MRR and nDCG@10.",
      },
      {
        title: "Answers",
        text: "The full Ask agent, graded by a separate model on faithfulness, citation precision, relevance and correct abstention.",
      },
      {
        title: "Fact-checking judge",
        text: "The API judge, a base Qwen3-1.7B, the same model fine-tuned with QLoRA, and a cascade of the two, compared on a held-out set split by document.",
      },
      {
        title: "Release gates",
        text: "Only a complete run can update the Evals page, and each suite has minimums a release must meet. No figure is estimated.",
      },
    ],
    builtWith: ["LangSmith experiments", "QLoRA fine-tuning", "Release gates"],
    routes: ["evals.questions", "evals.grader"],
    href: "/evals",
    cta: "See the evals",
  },
  {
    id: "data",
    name: "Data",
    architecture: "Provenance · licences",
    purpose: "What Footnote reads, and on what terms.",
    flow: ["Fetch", "Check the licence", "Chunk", "Index"],
    steps: [
      {
        title: "Licence first",
        text: "Every document’s licence is checked before it is stored. Only US public domain, CC BY, CC BY-SA and CC0 are accepted.",
      },
      { title: "Attribution", text: "Every passage carries its attribution, shown next to it wherever it appears." },
      {
        title: "Sources",
        text: "The public collection is fetched through official APIs and mirrors, honouring robots.txt. The research papers come from a researcher-profile dataset, each licence re-verified.",
      },
    ],
    builtWith: ["Licence checks", "Section-aware chunking"],
    routes: [],
    href: "/data",
    cta: "Open the data card",
  },
];

const SHARED: { title: string; text: ReactNode }[] = [
  {
    title: "The fact-checking judge",
    text: "The model that writes a sentence never grades it. The judge sees only the claim and the passages, runs on a different model, and fails closed. It can run as an API model, as a small model fine-tuned with QLoRA (Qwen3-1.7B, served locally), or as a cascade that sends only uncertain cases to the API model.",
  },
  {
    title: "MCP",
    text: (
      <>
        Footnote is an MCP server, over stdio and HTTP. It offers seven tools (searching and reading passages, listing
        scholars and documents, <code className="font-mono text-xs">ask_corpus</code> and{" "}
        <code className="font-mono text-xs">start_draft</code>), resources for scholars and documents, and a prompt.
        Its own agents are MCP clients of it.
      </>
    ),
  },
  {
    title: "Model routing",
    text: "Every model decision is a named route that can run on Claude or OpenAI, and one setting switches them all. The writer and the judge always run on different models.",
  },
  {
    title: "Cost and safety",
    text: "Every request adds up its own tokens and cost, shown under each answer. Visitors are rate-limited, a daily spending cap protects the public demo, and agent runs can be traced in LangSmith.",
  },
];

const RULE = ["Retrieve passages", "Write with citations", "Split into claims", "Judge on a different model", "Revise once", "Withhold what still fails"];

function Flow({ steps, label }: { steps: string[]; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-y-2 text-sm">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center">
          <span className="rounded-md border border-rule bg-sunk px-2.5 py-1 font-medium">{step}</span>
          {i < steps.length - 1 && (
            <span aria-hidden="true" className="px-1.5 text-faint">
              →
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function ModuleCard({ m }: { m: Module }) {
  return (
    <Card className="scroll-mt-20 p-5 sm:p-6">
      <section id={m.id} aria-labelledby={`${m.id}-title`} className="space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id={`${m.id}-title`} className="font-serif text-2xl font-semibold">
              {m.name}
            </h2>
            <p className="mt-0.5 font-mono text-xs uppercase tracking-[0.1em] text-accent">{m.architecture}</p>
          </div>
          <ButtonLink href={m.href}>{m.cta} →</ButtonLink>
        </header>
        <p className="max-w-3xl">{m.purpose}</p>
        <Flow steps={m.flow} label={`${m.name}: steps`} />
        <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
          {m.steps.map((s) => (
            <div key={s.title}>
              <dt className="font-medium">{s.title}</dt>
              <dd className="text-sm text-muted">{s.text}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2 border-t border-rule pt-3 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-muted">Built with</span>
            {m.builtWith.map((b) => (
              <Tag key={b}>{b}</Tag>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-muted">Model routes</span>
            {m.routes.length ? (
              m.routes.map((r) => (
                <Tag key={r} tone="accent">
                  {r}
                </Tag>
              ))
            ) : (
              <span className="text-muted">none</span>
            )}
          </div>
        </div>
      </section>
    </Card>
  );
}

export default function HowItWorksPage() {
  const toc = [
    { id: "use-cases", label: "Use cases" },
    ...MODULES.map((m) => ({ id: m.id, label: m.name })),
    { id: "shared", label: "Shared building blocks" },
    { id: "models", label: "Models right now" },
  ];
  return (
    <Container>
      <PageHeader eyebrow="How it works" title="How Footnote works">
        Footnote is a set of AI agents over a licensed collection of texts. Each module below does one job. Underneath,
        they share one rule: no sentence reaches you unless it cites a passage, and a separate judge model agrees the
        passage supports it.
      </PageHeader>

      <div className="space-y-10">
        <section id="use-cases" aria-labelledby="use-cases-title" className="scroll-mt-20">
          <h2 id="use-cases-title" className="mb-1 font-serif text-2xl font-semibold">
            What you can do with the scholars’ texts
          </h2>
          <p className="mb-4 max-w-3xl text-muted">
            The collection holds public-domain books and biographies of historical scholars, and openly licensed papers
            by working researchers. These are the ways to use it.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {USE_CASES.map((u) => (
              <Card key={u.title} className="flex flex-col gap-3 p-5">
                <div>
                  <h3 className="font-serif text-lg font-semibold">{u.title}</h3>
                  <p className="font-mono text-xs uppercase tracking-[0.1em] text-accent">{u.who}</p>
                </div>
                <p className="text-sm text-muted">{u.what}</p>
                <p className="rounded-md border border-rule bg-sunk px-3 py-2 text-sm">
                  <span className="mr-1.5 text-xs uppercase tracking-[0.1em] text-muted">Try</span>“{u.example}”
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-1.5 text-sm">
                  <span className="mr-1 text-muted">Uses</span>
                  {u.modules.map((mod) => (
                    <a
                      key={mod.label}
                      href={mod.href}
                      className="inline-flex rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] leading-none text-accent hover:underline"
                    >
                      {mod.label}
                    </a>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </section>

        <Card className="p-5 sm:p-6">
          <h2 className="mb-1 font-serif text-xl font-semibold">The rule every answer follows</h2>
          <p className="mb-4 max-w-3xl text-sm text-muted">
            Writing and checking are done by different models, and anything the checker can’t confirm is taken out and
            shown to you rather than hidden.
          </p>
          <Flow steps={RULE} label="How every answer is checked" />
        </Card>

        <nav aria-label="On this page">
          <ul className="flex flex-wrap gap-2 text-sm">
            {toc.map((t) => (
              <li key={t.id}>
                <a href={`#${t.id}`} className="inline-flex rounded-full border border-rule px-3 py-1 text-muted hover:bg-sunk hover:text-ink">
                  {t.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-6">
          {MODULES.map((m) => (
            <ModuleCard key={m.id} m={m} />
          ))}
        </div>

        <section id="shared" aria-labelledby="shared-title" className="scroll-mt-20">
          <h2 id="shared-title" className="mb-1 font-serif text-2xl font-semibold">
            Shared building blocks
          </h2>
          <p className="mb-4 text-muted">The parts every module relies on.</p>
          <div className="grid gap-4 md:grid-cols-2">
            {SHARED.map((s) => (
              <Card key={s.title} className="p-5">
                <h3 className="mb-1 font-serif text-lg font-semibold">{s.title}</h3>
                <p className="text-sm text-muted">{s.text}</p>
              </Card>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-rule bg-sunk p-4 text-sm">
            <p className="mb-2 font-medium">Connect Footnote to Claude Code over MCP</p>
            <code className="block overflow-x-auto whitespace-pre font-mono text-xs">
              claude mcp add --transport http footnote {API_URL}/mcp
            </code>
          </div>
        </section>

        <section id="models" aria-labelledby="models-title" className="scroll-mt-20">
          <h2 id="models-title" className="mb-1 font-serif text-2xl font-semibold">
            Models running right now
          </h2>
          <p className="mb-4 text-muted">Read live from the API, so this always matches what is answering you.</p>
          <LiveModels />
        </section>

        <p className="text-sm text-muted">
          The full design, with the reasoning behind each choice, is in the{" "}
          <a
            href="https://github.com/supernova2001/footnote/blob/main/docs/architecture.md"
            className="text-ink underline decoration-rule hover:decoration-accent"
          >
            architecture document
          </a>
          , and the code is on{" "}
          <a href="https://github.com/supernova2001/footnote" className="text-ink underline decoration-rule hover:decoration-accent">
            GitHub
          </a>
          .
        </p>
      </div>
    </Container>
  );
}
