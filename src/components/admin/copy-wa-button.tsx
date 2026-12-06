"use client";

import { Check, Copy } from "lucide-react";
import * as React from "react";

interface CopyWaButtonProps {
  whatsappNumbers: readonly string[];
}

export function CopyWaButton({ whatsappNumbers }: CopyWaButtonProps) {
  const [copiedCount, setCopiedCount] = React.useState<number | null>(null);

  async function handleCopy() {
    if (whatsappNumbers.length === 0) {
      return;
    }

    const uniqueNumbers = Array.from(new Set(whatsappNumbers));
    const text = uniqueNumbers.join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedCount(uniqueNumbers.length);
      setTimeout(() => setCopiedCount(null), 2500);
    } catch {
      // Fallback for non-secure clipboard contexts.
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedCount(uniqueNumbers.length);
      setTimeout(() => setCopiedCount(null), 2500);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={whatsappNumbers.length === 0}
      className="btn-bdca-primary inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-50"
    >
      {copiedCount !== null ? (
        <>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="tabular-nums">Tersalin ({copiedCount} WA)</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="tabular-nums">
            Copy Nomor WA ({whatsappNumbers.length})
          </span>
        </>
      )}
    </button>
  );
}
