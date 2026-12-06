import type {
  AdminEventListItem,
  EventRegistrantRow,
} from "@/lib/services/events";
import type { RetentionParticipantItem } from "@/lib/services/retention";
import { buildCsv } from "@/lib/utils/csv";

const EXPORT_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

function formatExportTimestamp(date: Date): string {
  return `${EXPORT_DATE_FORMATTER.format(date)} WIB`;
}

/**
 * Builds a safe, UTF-8 BOM CSV for all registrants of a single event,
 * dynamically preserving every custom_answers snapshot column (including legacy
 * fields that may have been removed from event.customFields later).
 */
export function buildEventRegistrantsCsv(
  event: Pick<AdminEventListItem, "customFields">,
  registrants: readonly EventRegistrantRow[],
): string {
  // Collect authoritative current custom fields + any historical snapshot fields.
  const customColumnLabels = new Map<string, string>();
  for (const field of event.customFields ?? []) {
    customColumnLabels.set(field.id, field.label);
  }
  for (const reg of registrants) {
    for (const answer of reg.customAnswers ?? []) {
      if (!customColumnLabels.has(answer.fieldId)) {
        customColumnLabels.set(answer.fieldId, answer.label);
      }
    }
  }

  const customColumnEntries = Array.from(customColumnLabels.entries());

  const headers = [
    "Nama Lengkap",
    "NIM",
    "Email",
    "No. WhatsApp",
    "Program Studi",
    "Instansi",
    "Waktu Daftar",
    ...customColumnEntries.map(([, label]) => label),
  ];

  const rows = registrants.map((reg) => {
    const answerMap = new Map<string, string>();
    for (const answer of reg.customAnswers ?? []) {
      answerMap.set(answer.fieldId, answer.value);
    }

    return [
      reg.fullName,
      reg.nim ?? "",
      reg.email,
      reg.whatsapp,
      reg.prodi ?? "",
      reg.institution ?? "",
      formatExportTimestamp(reg.registeredAt),
      ...customColumnEntries.map(([fieldId]) => answerMap.get(fieldId) ?? ""),
    ];
  });

  return buildCsv(headers, rows);
}

/**
 * Builds a safe, UTF-8 BOM CSV for the filtered Master Participant CRM list.
 */
export function buildRetentionParticipantsCsv(
  participants: readonly RetentionParticipantItem[],
): string {
  const headers = [
    "Nama Lengkap",
    "NIM",
    "No. WhatsApp",
    "Email",
    "Program Studi",
    "Instansi",
    "Total Event Valid",
    "Riwayat Event",
  ];

  const rows = participants.map((p) => [
    p.fullName,
    p.nim ?? "",
    p.whatsapp,
    p.email,
    p.prodi ?? "",
    p.institution ?? "",
    p.totalValidEvents,
    p.events.map((e) => e.title).join(" | "),
  ]);

  return buildCsv(headers, rows);
}
