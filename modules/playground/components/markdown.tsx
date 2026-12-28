import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// react-markdown ignores raw HTML, so model output cannot inject markup.
const components: Components = {
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="font-bold underline underline-offset-2"
    >
      {children}
    </a>
  ),
  // Remote images in model output could be used to track or leak data.
  img: ({ alt }) => <span>{alt}</span>,
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-2 border-ink-dark px-2 py-1 text-left">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-2 border-ink-dark px-2 py-1 align-top">{children}</td>
  ),
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 [&_blockquote]:border-l-4 [&_blockquote]:border-ink-dark [&_blockquote]:pl-3 [&_code]:font-mono [&_code]:text-[0.85em] [&_h1]:text-lg [&_h2]:text-base [&_h3]:text-sm [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-control [&_pre]:border-2 [&_pre]:border-ink-dark [&_pre]:p-2 [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
