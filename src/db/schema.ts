/** Схема базы данных. Описание полей — SPEC.md, раздел 1. */
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "employee"]);
export const localeEnum = pgEnum("locale", ["ru", "uz"]);
export const statusEnum = pgEnum("employee_status", ["off", "out", "in"]);
export const exitReasonEnum = pgEnum("exit_reason", ["lunch", "task", "personal"]);
export const eventTypeEnum = pgEnum("attendance_event_type", ["check_in", "exit", "return", "day_end", "auto_close"]);
export const requestStatusEnum = pgEnum("request_status", ["new", "in_progress", "done", "cancelled"]);
export const priorityEnum = pgEnum("priority", ["low", "normal", "high"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const departments = pgTable("departments", {
  id: id(),
  nameRu: text("name_ru").notNull(),
  nameUz: text("name_uz").notNull(),
});

export const workplaces = pgTable("workplaces", {
  id: id(),
  code: text("code").notNull().unique(),
  zone: text("zone").notNull(),
  x: real("x").notNull(),
  y: real("y").notNull(),
  width: real("width").notNull(),
  height: real("height").notNull(),
});

export const employees = pgTable("employees", {
  id: id(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  position: text("position").notNull(),
  departmentId: uuid("department_id").references(() => departments.id),
  phone: text("phone"),
  email: text("email"),
  photoUrl: text("photo_url"),
  workplaceId: uuid("workplace_id").references(() => workplaces.id, { onDelete: "set null" }),
  status: statusEnum("status").notNull().default("off"),
  statusReason: exitReasonEnum("status_reason"),
  statusChangedAt: timestamp("status_changed_at", { withTimezone: true }),
  hiredAt: date("hired_at"),
  isActive: boolean("is_active").notNull().default(true),
});

/** Учётные записи. Таблицы сессий Better Auth добавятся при подключении входа. */
export const users = pgTable("users", {
  id: id(),
  login: text("login").notNull().unique(),
  passwordHash: text("password_hash"),
  role: roleEnum("role").notNull().default("employee"),
  employeeId: uuid("employee_id").references(() => employees.id),
  locale: localeEnum("locale").notNull().default("ru"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

/** Офис — одна запись: координаты, геозона и правила рабочего дня. */
export const office = pgTable("office", {
  id: id(),
  name: text("name").notNull(),
  address: text("address"),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  geofenceRadiusM: integer("geofence_radius_m").notNull().default(100),
  workStart: time("work_start").notNull().default("09:00"),
  graceMinutes: smallint("grace_minutes").notNull().default(5),
  weekendDays: smallint("weekend_days").array().notNull().default([6, 0]),
  timezone: text("timezone").notNull().default("Asia/Tashkent"),
  locationIntervalMin: smallint("location_interval_min").notNull().default(5),
});

export const clients = pgTable("clients", {
  id: id(),
  name: text("name").notNull(),
  contactPerson: text("contact_person"),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  note: text("note"),
  createdAt: createdAt(),
});

export const requests = pgTable(
  "requests",
  {
    id: id(),
    number: integer("number").notNull().unique(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    title: text("title").notNull(),
    description: text("description"),
    status: requestStatusEnum("status").notNull().default("new"),
    priority: priorityEnum("priority").notNull().default("normal"),
    assigneeId: uuid("assignee_id").references(() => employees.id, { onDelete: "set null" }),
    address: text("address"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdAt: createdAt(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (t) => [index("requests_assignee_idx").on(t.assigneeId), index("requests_status_idx").on(t.status)],
);

export const workDays = pgTable(
  "work_days",
  {
    id: id(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    date: date("date").notNull(),
    checkInAt: timestamp("check_in_at", { withTimezone: true }).notNull(),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    isLate: boolean("is_late").notNull().default(false),
    lateMinutes: integer("late_minutes").notNull().default(0),
    inOfficeMinutes: integer("in_office_minutes"),
    outOfficeMinutes: integer("out_office_minutes"),
    autoClosed: boolean("auto_closed").notNull().default(false),
  },
  (t) => [uniqueIndex("work_days_employee_date_uq").on(t.employeeId, t.date)],
);

export const attendanceEvents = pgTable(
  "attendance_events",
  {
    id: id(),
    workDayId: uuid("work_day_id")
      .notNull()
      .references(() => workDays.id, { onDelete: "cascade" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    type: eventTypeEnum("type").notNull(),
    reason: exitReasonEnum("reason"),
    requestId: uuid("request_id").references(() => requests.id),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    accuracyM: real("accuracy_m"),
    createdBy: uuid("created_by").references(() => users.id),
    correctedBy: uuid("corrected_by").references(() => users.id),
    correctionNote: text("correction_note"),
  },
  (t) => [index("attendance_events_day_idx").on(t.workDayId)],
);

/** Положение вне офиса: только в открытом рабочем дне и статусе `out`. Хранится 90 дней. */
export const locationPoints = pgTable(
  "location_points",
  {
    id: id(),
    workDayId: uuid("work_day_id")
      .notNull()
      .references(() => workDays.id, { onDelete: "cascade" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    accuracyM: real("accuracy_m"),
  },
  (t) => [index("location_points_employee_at_idx").on(t.employeeId, t.at)],
);

export const auditLog = pgTable("audit_log", {
  id: id(),
  userId: uuid("user_id").references(() => users.id),
  /** Для запросов ИИ-агента — ключ, которым он вошёл. */
  agentTokenId: uuid("agent_token_id"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  before: jsonb("before"),
  after: jsonb("after"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/** Ключи ИИ-агента: храним только хеш, сам ключ — в .env.local у владельца. */
export const agentTokens = pgTable("agent_tokens", {
  id: id(),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  scopes: text("scopes").array().notNull().default(["read"]),
  createdAt: createdAt(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});
