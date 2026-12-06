import { z } from "zod";

export const createCommitteeUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama minimal 2 karakter.")
      .max(120, "Nama maksimal 120 karakter."),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Format alamat email tidak valid.")
      .max(255, "Alamat email maksimal 255 karakter."),
    password: z
      .string()
      .min(8, "Kata sandi minimal 8 karakter.")
      .max(128, "Kata sandi maksimal 128 karakter."),
  })
  .strict();

export type CreateCommitteeUserInput = z.infer<typeof createCommitteeUserSchema>;

export const updateAdminUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama minimal 2 karakter.")
      .max(120, "Nama maksimal 120 karakter.")
      .optional(),
    isActive: z.boolean().optional(),
    role: z.enum(["COMMITTEE", "SUPER_ADMIN"]).optional(),
    newPassword: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter.")
      .max(128, "Kata sandi baru maksimal 128 karakter.")
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.isActive !== undefined ||
      data.role !== undefined ||
      data.newPassword !== undefined,
    "Minimal satu perubahan (nama, status aktif, atau kata sandi baru) wajib dikirim.",
  );

export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;

export const correctParticipantSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Nama lengkap minimal 2 karakter.")
      .max(255, "Nama lengkap maksimal 255 karakter."),
    whatsapp: z
      .string()
      .trim()
      .min(1, "Nomor WhatsApp wajib diisi.")
      .max(30, "Nomor WhatsApp terlalu panjang."),
    email: z
      .string()
      .trim()
      .max(255, "Alamat email maksimal 255 karakter.")
      .refine(
        (value) => value === "" || z.string().email().safeParse(value).success,
        "Format alamat email tidak valid.",
      )
      .optional()
      .default(""),
    nim: z.string().max(30, "NIM maksimal 30 karakter.").nullable().optional(),
    institution: z
      .string()
      .max(255, "Nama instansi maksimal 255 karakter.")
      .nullable()
      .optional(),
    prodi: z
      .string()
      .max(150, "Nama program studi maksimal 150 karakter.")
      .nullable()
      .optional(),
    reason: z
      .string()
      .trim()
      .max(300, "Alasan koreksi maksimal 300 karakter.")
      .nullable()
      .optional(),
  })
  .strict();

export type CorrectParticipantInput = z.infer<typeof correctParticipantSchema>;

export const auditLogQuerySchema = z.object({
  action: z.string().trim().max(100).optional(),
  entityType: z.string().trim().max(50).optional(),
  actorId: z.string().trim().max(100).optional(),
  search: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type AuditLogQueryInput = z.infer<typeof auditLogQuerySchema>;
