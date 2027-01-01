import React from "react";

export interface InlineMarkdownHelpers {
  renderPlainSegment?: (text: string, keyPrefix: string) => React.ReactNode;
  isDark?: boolean;
}

/**
 * Safely parses paired inline Markdown formatting (**bold**, *italic*, ~~strike~~, `code`)
 * into React nodes without dangerouslySetInnerHTML.
 * Only strictly paired delimiters are formatted; unmatched delimiters remain literal text.
 */
export function renderPairedInlineMarkdown(
  text: string,
  options: InlineMarkdownHelpers = {},
  keyPrefix = "md"
): React.ReactNode[] {
  if (!text) return [];
  const { renderPlainSegment, isDark = false } = options;

  const nodes: React.ReactNode[] = [];
  // Match paired: **bold**, ~~strike~~, `code`, or *italic* (non-space boundary inside *...*)
  const tokenRegex =
    /(\*\*([^\n*][^\n]*?[^\n*]|[^\s*])\*\*|~~([^\n~][^\n]*?[^\n~]|[^\s~])~~|`([^\n`]+)`|\*([^\s*\n](?:[^\n*]*?[^\s*\n])?)\*)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index);
      nodes.push(
        renderPlainSegment ? (
          <React.Fragment key={`${keyPrefix}-p-${idx++}`}>
            {renderPlainSegment(plain, `${keyPrefix}-ps-${idx}`)}
          </React.Fragment>
        ) : (
          <React.Fragment key={`${keyPrefix}-p-${idx++}`}>{plain}</React.Fragment>
        )
      );
    }

    if (match[2] !== undefined) {
      // **bold** (allow nested hashtags/@mentions inside)
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-extrabold">
          {renderPlainSegment
            ? renderPlainSegment(match[2], `${keyPrefix}-bs-${idx}`)
            : match[2]}
        </strong>
      );
    } else if (match[3] !== undefined) {
      // ~~strike~~
      nodes.push(
        <del key={`${keyPrefix}-s-${idx++}`} className="line-through opacity-75">
          {renderPlainSegment
            ? renderPlainSegment(match[3], `${keyPrefix}-ss-${idx}`)
            : match[3]}
        </del>
      );
    } else if (match[4] !== undefined) {
      // `code`
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className={`px-1.5 py-0.5 rounded-md font-mono text-[0.88em] ${
            isDark
              ? "bg-white/15 text-emerald-200 border border-white/15"
              : "bg-slate-100 text-slate-800 border border-slate-200/80"
          }`}
        >
          {match[4]}
        </code>
      );
    } else if (match[5] !== undefined) {
      // *italic*
      nodes.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {renderPlainSegment
            ? renderPlainSegment(match[5], `${keyPrefix}-is-${idx}`)
            : match[5]}
        </em>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    nodes.push(
      renderPlainSegment ? (
        <React.Fragment key={`${keyPrefix}-t-${idx++}`}>
          {renderPlainSegment(tail, `${keyPrefix}-ts-${idx}`)}
        </React.Fragment>
      ) : (
        <React.Fragment key={`${keyPrefix}-t-${idx++}`}>{tail}</React.Fragment>
      )
    );
  }

  return nodes;
}

/**
 * Renders structured AI insight / summary text with headings (# / ## / ### with trailing space),
 * bullet / numbered lists, and paired inline Markdown (**bold**, *italic*, ~~strike~~, `code`).
 */
export function renderRichAiText(text: string, isDark = false): React.ReactNode {
  if (!text) return null;
  const lines = text.split(/\r?\n/);

  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, lineIdx) => {
        const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const sizeClass =
            level === 1 ? "text-sm font-black" : level === 2 ? "text-[13px] font-extrabold" : "text-xs font-bold";
          return (
            <div key={lineIdx} className={`${sizeClass} pt-0.5`}>
              {renderPairedInlineMarkdown(headingMatch[2], { isDark }, `ai-h-${lineIdx}`)}
            </div>
          );
        }

        const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={lineIdx} className="flex items-start gap-1.5 pl-1">
              <span className="font-bold opacity-60 select-none">•</span>
              <span className="flex-1 min-w-0">
                {renderPairedInlineMarkdown(bulletMatch[1], { isDark }, `ai-b-${lineIdx}`)}
              </span>
            </div>
          );
        }

        const numberedMatch = line.match(/^\s*(\d+[.)])\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={lineIdx} className="flex items-start gap-1.5 pl-1">
              <span className="font-bold opacity-70 tabular-nums shrink-0">{numberedMatch[1]}</span>
              <span className="flex-1 min-w-0">
                {renderPairedInlineMarkdown(numberedMatch[2], { isDark }, `ai-n-${lineIdx}`)}
              </span>
            </div>
          );
        }

        if (!line.trim()) {
          return <div key={lineIdx} className="h-1.5" aria-hidden="true" />;
        }

        return (
          <div key={lineIdx}>
            {renderPairedInlineMarkdown(line, { isDark }, `ai-l-${lineIdx}`)}
          </div>
        );
      })}
    </div>
  );
}
