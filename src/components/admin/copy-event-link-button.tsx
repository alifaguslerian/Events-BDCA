"use client";

import { Check, Link2 } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

interface CopyEventLinkButtonProps {
  slug: string;
  size?: "sm" | "md";
  className?: string;
}

export function CopyEventLinkButton({
  slug,
  size = "sm",
  className,
}: CopyEventLinkButtonProps) {
  const [copied, setCopied] = React.useState(false);

  async function handleCopy() {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://events.bidarcyberarmy.org";
    const url = `${origin}/events/${slug}`;

    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = url;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border font-semibold transition-colors",
        size === "sm" ? "min-h-[36px] px-2.5 text-xs" : "min-h-[40px] px-3.5 text-xs",
        copied
          ? "border-[#b7e4f2] bg-[#e1f6fc] text-[#076982]"
          : "border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]",
        className,
      )}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tersalin!</span>
        </>
      ) : (
        <>
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Salin Link</span>
        </>
      )}
    </button>
  );
}
