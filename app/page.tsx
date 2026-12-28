import Image from "next/image";
import Link from "next/link";
import { GithubIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/mode-toggle";

const REPO_URL = "https://github.com/SWARAJCHATTARAJ/SONGI";

const SECTIONS = [
  {
    title: "Start from a sentence",
    body: "Describe the job and Songi drafts the agents and wires the graph. It is an ordinary workflow afterwards, so you can edit any part of it.",
  },
  {
    title: "Branch, loop, wait for a person",
    body: "Routers, supervisors, parallel branches and bounded loops, plus nodes for Slack, email, Sheets and HTTP. An approval node checkpoints the run in Postgres until you answer.",
  },
  {
    title: "See what happened",
    body: "Replies and tool calls stream per node while the canvas highlights the path. Each run keeps a timeline with inputs, outputs, tokens and timing.",
  },
  {
    title: "Run it without you",
    body: "Publish a version, then trigger it from a secret webhook URL or a cron schedule in your timezone.",
  },
  {
    title: "Give it your documents",
    body: "Upload text, Markdown or PDF files for pgvector search, and decide how much of a conversation each agent remembers.",
  },
  {
    title: "Keep keys out of reach",
    body: "Credentials are encrypted with AES-256-GCM, outbound requests are checked for SSRF, and every run has rate limits and hard caps.",
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b-[3px] border-outline bg-panel">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo href="/" />
          <div className="flex items-center gap-2.5">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "ghost" })}
            >
              <AppIcon icon={GithubIcon} className="size-4" />
              <span className="sr-only sm:not-sr-only">Source</span>
            </a>
            <ModeToggle />
            <Link href="/login" className={buttonVariants()}>
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6">
        <section className="pt-12 sm:pt-20">
          <h1 className="max-w-2xl text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl">
            Build agent workflows on a canvas, then watch them run.
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted-foreground sm:text-lg">
            Songi (সঙ্গী, “friend” in Bengali) is a visual builder for teams of
            AI agents. Connect them, hand them tools and documents, and follow
            every step of a run.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/login" className={buttonVariants({ size: "lg" })}>
              Sign in with GitHub
            </Link>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Read the code
            </a>
          </div>
          <Screenshot
            src="/screenshots/builder.png"
            alt="A support triage workflow routing a billing question to a specialist agent, with the streamed reply in the chat panel"
            priority
          />
        </section>

        <dl className="grid gap-x-12 gap-y-8 py-16 sm:grid-cols-2">
          {SECTIONS.map((section) => (
            <div key={section.title} className="border-t-2 border-outline pt-4">
              <dt className="text-lg font-extrabold">{section.title}</dt>
              <dd className="mt-1.5 text-sm text-muted-foreground">
                {section.body}
              </dd>
            </div>
          ))}
        </dl>

        <section className="pb-16">
          <h2 className="text-2xl tracking-tight">How it is built</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            The canvas is checked against Zod schemas and graph rules, compiled
            into a LangGraph workflow and streamed back over server-sent events.
            It runs on Next.js, PostgreSQL with pgvector, Prisma and Better
            Auth, with models from Groq or NVIDIA NIM.
          </p>
          <Screenshot
            src="/screenshots/runs.png"
            alt="Run history showing the status, duration and token use of each node in a run"
            className="aspect-[12/5] object-cover object-top"
          />
        </section>
      </main>

      <footer className="border-t-[3px] border-outline">
        <p className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
          Built by{" "}
          <a
            href="https://swarajchattaraj.tech"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-foreground underline underline-offset-4"
          >
            Swaraj Chattaraj
          </a>
        </p>
      </footer>
    </div>
  );
}

function Screenshot({
  src,
  alt,
  priority,
  className = "h-auto",
}: {
  src: string;
  alt: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className="mt-10 overflow-hidden rounded-card border-[3px] border-outline bg-panel shadow-hard">
      <Image
        src={src}
        alt={alt}
        width={1440}
        height={900}
        priority={priority}
        sizes="(min-width: 1024px) 976px, 100vw"
        className={`w-full ${className}`}
      />
    </div>
  );
}
