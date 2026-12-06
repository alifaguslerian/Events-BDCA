"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { CustomFieldDefinition } from "@/db/schema";

interface CustomFieldBuilderProps {
  fields: CustomFieldDefinition[];
  onChange: (nextFields: CustomFieldDefinition[]) => void;
  disabled?: boolean;
}

interface BuilderRow {
  rowKey: string;
  autoId: boolean;
  optionsText: string;
  field: CustomFieldDefinition;
}

function makeFieldId(label: string, fallbackIndex: number): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return slug || `field_${fallbackIndex + 1}`;
}

function parseOptionsText(raw: string): string[] {
  return raw
    .split(",")
    .map((opt) => opt.trim())
    .filter(Boolean);
}

export function CustomFieldBuilder({
  fields,
  onChange,
  disabled = false,
}: CustomFieldBuilderProps) {
  const nextRowCounter = React.useRef(fields.length + 1);

  const [rows, setRows] = React.useState<BuilderRow[]>(() =>
    fields.map((field, index) => ({
      rowKey: `cf_row_${index + 1}`,
      autoId: false,
      optionsText: (field.options ?? []).join(", "),
      field,
    })),
  );

  function commitRows(nextRows: BuilderRow[]) {
    setRows(nextRows);
    onChange(nextRows.map((row) => row.field));
  }

  function handleAddField() {
    const keyNum = nextRowCounter.current;
    nextRowCounter.current += 1;

    const newRow: BuilderRow = {
      rowKey: `cf_row_${keyNum}`,
      autoId: true,
      optionsText: "",
      field: {
        id: `pertanyaan_${keyNum}`,
        label: "",
        type: "text",
        required: false,
      },
    };
    commitRows([...rows, newRow]);
  }

  function handleLabelChange(rowKey: string, nextLabel: string, index: number) {
    commitRows(
      rows.map((row) => {
        if (row.rowKey !== rowKey) {
          return row;
        }
        return {
          ...row,
          field: {
            ...row.field,
            label: nextLabel,
            id: row.autoId ? makeFieldId(nextLabel, index) : row.field.id,
          },
        };
      }),
    );
  }

  function handleTypeChange(
    rowKey: string,
    nextType: CustomFieldDefinition["type"],
  ) {
    commitRows(
      rows.map((row) => {
        if (row.rowKey !== rowKey) {
          return row;
        }
        if (nextType === "select") {
          const existingText = row.optionsText.trim() || "Siap";
          return {
            ...row,
            optionsText: existingText,
            field: {
              ...row.field,
              type: "select",
              options: parseOptionsText(existingText),
            },
          };
        }
        const { options: _removed, ...rest } = row.field;
        void _removed;
        return {
          ...row,
          optionsText: "",
          field: {
            ...rest,
            type: nextType,
          },
        };
      }),
    );
  }

  function handleRequiredChange(rowKey: string, required: boolean) {
    commitRows(
      rows.map((row) =>
        row.rowKey === rowKey
          ? { ...row, field: { ...row.field, required } }
          : row,
      ),
    );
  }

  function handleOptionsTextChange(rowKey: string, rawText: string) {
    commitRows(
      rows.map((row) => {
        if (row.rowKey !== rowKey) {
          return row;
        }
        return {
          ...row,
          optionsText: rawText,
          field: {
            ...row.field,
            options: parseOptionsText(rawText),
          },
        };
      }),
    );
  }

  function handleRemoveField(rowKey: string) {
    commitRows(rows.filter((row) => row.rowKey !== rowKey));
  }

  function handleMoveField(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= rows.length) {
      return;
    }
    const next = [...rows];
    const current = next[index]!;
    next[index] = next[target]!;
    next[target] = current;
    commitRows(next);
  }

  return (
    <div className="space-y-4 rounded-xl border border-[var(--line)] bg-[#f7faff] p-4 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--ink)]">
            Pertanyaan Kustom Pendaftaran
          </h3>
          <p className="text-xs text-[var(--muted-ink)]">
            Perubahan pertanyaan tidak merusak jawaban snapshot pendaftar lama.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddField}
          disabled={disabled}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tambah Pertanyaan</span>
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--line)] bg-white px-4 py-4 text-center text-xs text-[var(--muted-ink)]">
          Belum ada pertanyaan tambahan. Form pendaftaran hanya akan menampilkan
          data inti peserta.
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map((row, index) => {
            const { field } = row;
            return (
              <div
                key={row.rowKey}
                className="space-y-3 rounded-lg border border-[var(--line)] bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--muted-ink)] tabular-nums">
                    Pertanyaan #{index + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveField(index, -1)}
                      disabled={disabled || index === 0}
                      aria-label={`Pindahkan pertanyaan ${index + 1} ke atas`}
                      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--line)] text-[var(--muted-ink)] hover:text-[var(--ink)] disabled:opacity-40"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveField(index, 1)}
                      disabled={disabled || index === rows.length - 1}
                      aria-label={`Pindahkan pertanyaan ${index + 1} ke bawah`}
                      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--line)] text-[var(--muted-ink)] hover:text-[var(--ink)] disabled:opacity-40"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveField(row.rowKey)}
                      disabled={disabled}
                      aria-label={`Hapus pertanyaan ${index + 1}`}
                      className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="space-y-1 sm:col-span-6">
                    <Label htmlFor={`cf-label-${row.rowKey}`}>
                      Label Pertanyaan
                    </Label>
                    <Input
                      id={`cf-label-${row.rowKey}`}
                      value={field.label}
                      onChange={(e) =>
                        handleLabelChange(row.rowKey, e.target.value, index)
                      }
                      placeholder="Contoh: Siap hadir pada tanggal event?"
                      disabled={disabled}
                      required
                      className="min-h-[44px]"
                    />
                  </div>

                  <div className="space-y-1 sm:col-span-3">
                    <Label htmlFor={`cf-type-${row.rowKey}`}>Tipe Input</Label>
                    <Select
                      id={`cf-type-${row.rowKey}`}
                      value={field.type}
                      onChange={(e) =>
                        handleTypeChange(
                          row.rowKey,
                          e.target.value as CustomFieldDefinition["type"],
                        )
                      }
                      disabled={disabled}
                    >
                      <option value="text">Teks Singkat</option>
                      <option value="textarea">Teks Panjang</option>
                      <option value="select">Pilihan (Select)</option>
                      <option value="url">Tautan (URL)</option>
                    </Select>
                  </div>

                  <div className="flex items-end sm:col-span-3">
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) =>
                          handleRequiredChange(row.rowKey, e.target.checked)
                        }
                        disabled={disabled}
                        className="h-4 w-4 rounded border-[var(--line)] accent-[var(--accent-deep)]"
                      />
                      <span>Wajib diisi</span>
                    </label>
                  </div>
                </div>

                {field.type === "select" ? (
                  <div className="space-y-2">
                    <Label htmlFor={`cf-options-${row.rowKey}`}>
                      Daftar Opsi (pisahkan dengan koma)
                    </Label>
                    <Input
                      id={`cf-options-${row.rowKey}`}
                      value={row.optionsText}
                      onChange={(e) =>
                        handleOptionsTextChange(row.rowKey, e.target.value)
                      }
                      placeholder="Contoh: Siap Hadir, Masih Ragu"
                      disabled={disabled}
                      className="min-h-[44px]"
                    />
                    {(field.options?.length ?? 0) > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11px] font-medium text-[var(--muted-ink)]">
                          Preview opsi:
                        </span>
                        {field.options!.map((opt, optIdx) => (
                          <span
                            key={`${opt}-${optIdx}`}
                            className="inline-flex rounded-full border border-[#bfd7fa] bg-[#edf5fd] px-2.5 py-0.5 text-[11px] font-semibold text-[#0c3687]"
                          >
                            {opt}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#b91c1c]">
                        Masukkan minimal 1 opsi pilihan.
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
