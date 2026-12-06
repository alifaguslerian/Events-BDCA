import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const eventStatusEnum = pgEnum("event_status", [
  "DRAFT",
  "OPEN",
  "CLOSED",
  "COMPLETED",
  "CANCELLED",
]);

export const audienceTypeEnum = pgEnum("audience_type", [
  "CAMPUS_ONLY",
  "PUBLIC",
]);

export const userRoleEnum = pgEnum("user_role", ["SUPER_ADMIN", "COMMITTEE"]);

export type EventStatus = (typeof eventStatusEnum.enumValues)[number];
export type AudienceType = (typeof audienceTypeEnum.enumValues)[number];
export type UserRole = (typeof userRoleEnum.enumValues)[number];

export interface CustomFieldDefinition {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "url";
  required: boolean;
  options?: string[];
}

export interface CustomAnswerSnapshot {
  fieldId: string;
  label: string;
  value: string;
}

// -----------------------------------------------------------------------------
// Better-Auth Tables
// -----------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique("user_email_unique"),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: userRoleEnum("role").notNull().default("COMMITTEE"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique("session_token_unique"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// -----------------------------------------------------------------------------
// Domain Tables
// -----------------------------------------------------------------------------

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 255 })
      .notNull()
      .unique("events_slug_unique"),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    posterUrl: text("poster_url"),
    posterPublicId: varchar("poster_public_id", { length: 255 }),
    eventDate: timestamp("event_date").notNull(),
    location: varchar("location", { length: 255 }).notNull(),
    audienceType: audienceTypeEnum("audience_type").notNull(),
    status: eventStatusEnum("status").notNull().default("DRAFT"),
    maxQuota: integer("max_quota"),
    customFields: jsonb("custom_fields")
      .$type<CustomFieldDefinition[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    recapSummary: text("recap_summary"),
    materialUrl: text("material_url"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("events_status_date_idx").on(table.status, table.eventDate)],
);

export const participants = pgTable(
  "participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    nim: varchar("nim", { length: 30 }),
    whatsapp: varchar("whatsapp", { length: 25 })
      .notNull()
      .unique("participants_whatsapp_unique"),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    institution: varchar("institution", { length: 255 }),
    prodi: varchar("prodi", { length: 150 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("participants_nim_unique")
      .on(table.nim)
      .where(sql`${table.nim} IS NOT NULL`),
  ],
);

export const eventRegistrations = pgTable(
  "event_registrations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => participants.id, { onDelete: "restrict" }),
    customAnswers: jsonb("custom_answers")
      .$type<CustomAnswerSnapshot[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    registeredAt: timestamp("registered_at").defaultNow().notNull(),
  },
  (table) => [
    unique("event_registrations_event_participant_unique").on(
      table.eventId,
      table.participantId,
    ),
    index("event_registrations_participant_id_idx").on(table.participantId),
  ],
);

export const eventDocumentations = pgTable(
  "event_documentations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    imageUrl: text("image_url").notNull(),
    imagePublicId: varchar("image_public_id", { length: 255 }).notNull(),
    caption: varchar("caption", { length: 255 }),
    sortOrder: integer("sort_order").notNull().default(0),
    uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  },
  (table) => [index("event_documentations_event_id_idx").on(table.eventId)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 50 }).notNull(),
    entityId: varchar("entity_id", { length: 100 }).notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("audit_logs_actor_id_idx").on(table.actorId),
    index("audit_logs_created_at_idx").on(table.createdAt),
  ],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: varchar("key", { length: 255 }).primaryKey(),
    count: integer("count").notNull().default(0),
    resetAt: timestamp("reset_at").notNull(),
  },
  (table) => [index("rate_limits_reset_at_idx").on(table.resetAt)],
);

// -----------------------------------------------------------------------------
// Drizzle Relations
// -----------------------------------------------------------------------------

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  auditLogs: many(auditLogs),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const eventsRelations = relations(events, ({ many }) => ({
  registrations: many(eventRegistrations),
  documentations: many(eventDocumentations),
}));

export const participantsRelations = relations(participants, ({ many }) => ({
  registrations: many(eventRegistrations),
}));

export const eventRegistrationsRelations = relations(
  eventRegistrations,
  ({ one }) => ({
    event: one(events, {
      fields: [eventRegistrations.eventId],
      references: [events.id],
    }),
    participant: one(participants, {
      fields: [eventRegistrations.participantId],
      references: [participants.id],
    }),
  }),
);

export const eventDocumentationsRelations = relations(
  eventDocumentations,
  ({ one }) => ({
    event: one(events, {
      fields: [eventDocumentations.eventId],
      references: [events.id],
    }),
  }),
);

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(user, {
    fields: [auditLogs.actorId],
    references: [user.id],
  }),
}));
