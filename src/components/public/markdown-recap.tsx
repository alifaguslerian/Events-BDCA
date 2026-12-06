import ReactMarkdown from "react-markdown";

interface MarkdownRecapProps {
  content: string;
}

function safeUrlTransform(url: string): string {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return trimmed;
    }
  } catch {
    // Reject relative/malformed/javascript: URLs
  }
  return "";
}

/**
 * Safe Markdown renderer for post-event recap_summary.
 * Raw HTML is disabled by default in react-markdown (zero XSS), and links are
 * strictly restricted to http/https URLs.
 */
export function MarkdownRecap({ content }: MarkdownRecapProps) {
  return (
    <div className="space-y-3 break-words text-sm leading-relaxed text-[var(--muted-ink)] sm:text-base">
      <ReactMarkdown
        urlTransform={safeUrlTransform}
        disallowedElements={["img"]}
        components={{
          h1: ({ children }) => (
            <h3 className="pt-1 font-display text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">
              {children}
            </h3>
          ),
          h2: ({ children }) => (
            <h3 className="pt-1 font-display text-base font-bold tracking-[-0.02em] text-[var(--ink)]">
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h4 className="pt-1 font-display text-sm font-bold text-[var(--ink)] sm:text-base">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1.5 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1.5 pl-5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--ink)]">
              {children}
            </strong>
          ),
          a: ({ href, children }) =>
            href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--accent-brand)] underline decoration-[var(--accent-brand)]/40 underline-offset-2 [overflow-wrap:anywhere] hover:text-[var(--accent-deep)]"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
