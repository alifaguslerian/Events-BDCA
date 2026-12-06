"use client";

import { Settings2, Users } from "lucide-react";
import * as React from "react";
import {
  type EditableEventData,
  EventForm,
} from "@/components/admin/event-form";
import {
  EventRegistrantsTable,
  type SerializedRegistrantRow,
} from "@/components/admin/event-registrants-table";
import { cn } from "@/lib/utils";

type DetailTab = "registrants" | "settings";

interface EventDetailTabsProps {
  event: EditableEventData;
  registrants: SerializedRegistrantRow[];
}

export function EventDetailTabs({ event, registrants }: EventDetailTabsProps) {
  const [activeTab, setActiveTab] = React.useState<DetailTab>("registrants");

  return (
    <div className="space-y-6">
      {/* Clean 2-Tab Bar */}
      <div
        role="tablist"
        aria-label="Bagian kelola event"
        className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] pb-px"
      >
        <button
          type="button"
          role="tab"
          id="tab-registrants"
          aria-selected={activeTab === "registrants"}
          aria-controls="panel-registrants"
          onClick={() => setActiveTab("registrants")}
          className={cn(
            "inline-flex min-h-[44px] cursor-pointer items-center gap-2 border-b-2 px-4 text-sm font-semibold transition-colors",
            activeTab === "registrants"
              ? "border-[var(--accent-deep)] text-[var(--accent-deep)]"
              : "border-transparent text-[var(--muted-ink)] hover:text-[var(--ink)]",
          )}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span className="tabular-nums">Pendaftar ({registrants.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-settings"
          aria-selected={activeTab === "settings"}
          aria-controls="panel-settings"
          onClick={() => setActiveTab("settings")}
          className={cn(
            "inline-flex min-h-[44px] cursor-pointer items-center gap-2 border-b-2 px-4 text-sm font-semibold transition-colors",
            activeTab === "settings"
              ? "border-[var(--accent-deep)] text-[var(--accent-deep)]"
              : "border-transparent text-[var(--muted-ink)] hover:text-[var(--ink)]",
          )}
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          <span>Pengaturan Event</span>
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === "registrants" ? (
        <div
          id="panel-registrants"
          role="tabpanel"
          aria-labelledby="tab-registrants"
        >
          <EventRegistrantsTable
            eventId={event.id}
            maxQuota={event.maxQuota}
            initialRegistrants={registrants}
          />
        </div>
      ) : (
        <div
          id="panel-settings"
          role="tabpanel"
          aria-labelledby="tab-settings"
        >
          <EventForm mode="edit" initialEvent={event} />
        </div>
      )}
    </div>
  );
}
