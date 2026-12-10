"use client";

import React, { useState } from "react";
import { Check, Copy, Eye } from "lucide-react";
import { isRenderableLanguage } from "@/components/LivePreviewCanvas";

interface MarkdownContentProps {
  content: string;
  onOpenPreview?: (language: string, code: string) => void;
}

interface Block {
  type: "code" | "text";
  language?: string;
  content: string;
}

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    blocks.push({
      type: "code",
      language: match[1] || "code",
      content: match[2].replace(/\n$/, ""),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    blocks.push({ type: "text", content: text.slice(lastIndex) });
  }
  return blocks;
}

function renderInline(line: string): React.ReactNode[] {
  const tokens = line.split(
    /(\[[^\]]+\]\(https?:\/\/[^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g
  );
  return tokens.map((tok, i) => {
    const linkMatch = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-300 underline decoration-cyan-400/40 underline-offset-2 hover:text-cyan-200"
        >
          {linkMatch[1]}
        </a>
      );
    }
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[12px] text-cyan-300"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={i} className="italic text-slate-300">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function CodeBlock({
  language,
  code,
  onOpenPreview,
}: {
  language: string;
  code: string;
  onOpenPreview?: (language: string, code: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const liveReady = isRenderableLanguage(language, code);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/10 bg-[#06080d]">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.03] px-3.5 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
          {language}
        </span>
        <div className="flex items-center gap-1.5">
          {onOpenPreview && (
            <button
              type="button"
              onClick={() => onOpenPreview(language, code)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                liveReady
                  ? "border border-cyan-500/35 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                  : "border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {liveReady ? "Élő Előnézet" : "Canvas"}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Másolva</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Másolás</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownContent({ content, onOpenPreview }: MarkdownContentProps) {
  const blocks = parseBlocks(content);

  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-200">
      {blocks.map((block, idx) => {
        if (block.type === "code") {
          return (
            <CodeBlock
              key={idx}
              language={block.language || "code"}
              code={block.content}
              onOpenPreview={onOpenPreview}
            />
          );
        }

        const lines = block.content.split("\n");
        return (
          <div key={idx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;

              if (trimmed.startsWith("### ")) {
                return (
                  <h4 key={lIdx} className="pt-2 text-sm font-semibold text-white">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith("## ")) {
                return (
                  <h3 key={lIdx} className="pt-2 text-base font-semibold text-white">
                    {renderInline(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith("> ")) {
                return (
                  <blockquote
                    key={lIdx}
                    className="border-l-2 border-indigo-400/60 bg-indigo-500/5 py-1.5 pl-3 text-slate-300 rounded-r-lg"
                  >
                    {renderInline(trimmed.slice(2))}
                  </blockquote>
                );
              }
              if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
                return (
                  <div key={lIdx} className="flex gap-2 pl-1">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                    <span>{renderInline(trimmed.slice(2))}</span>
                  </div>
                );
              }
              if (/^\d+\.\s/.test(trimmed)) {
                const match = trimmed.match(/^(\d+\.)\s(.*)$/);
                if (match) {
                  return (
                    <div key={lIdx} className="flex gap-2 pl-1">
                      <span className="font-mono text-xs text-indigo-400 pt-0.5">
                        {match[1]}
                      </span>
                      <span>{renderInline(match[2])}</span>
                    </div>
                  );
                }
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}
