/** Схема базы данных. Описание полей — SPEC.md, раздел 1. */
import {
  boolean,
  customType,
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
import { sql } from "drizzle-orm";

export const roleEnum = pgEnum("role", ["admin", "employee"]);
export const localeEnum = pgEnum("locale", ["ru", "uz"]);
export const statusEnum = pgEnum("employee_status", ["off", "out", "in"]);
export const exitReasonEnum = pgEnum("exit_reason", ["lunch", "task", "personal"]);
export const eventTypeEnum = pgEnum("attendance_event_type", ["check_in", "exit", "return", "day_end", "auto_close"]);
export const requestStatusEnum = pgEnum("request_status", ["new", "assigned", "in_progress", "done"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const departments = pgTable("departments", {
  id: id(),
  nameRu: text("name_ru").notNull(),
  nameUz: text("name_uz").notNull(),
});

/** Двоичные данные (картинка плана офиса). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/**
 * Рабочее место на плане. x и y — центр метки в долях картинки (0…1),
 * поэтому метка остаётся на своём месте при любом размере картинки на экране.
 */
export const workplaces = pgTable("workplaces", {
  id: id(),
  /** Номер места, например «01». */
  code: text("code").notNull().unique(),
  /** Номер компьютера, например «ПК-01». */
  computerCode: text("computer_code"),
  x: real("x").notNull(),
  y: real("y").notNull(),
});

/** Картинка плана офиса: одна запись на весь офис. */
export const officePlan = pgTable("office_plan", {
  id: id(),
  image: bytea("image").notNull(),
  mime: text("mime").notNull(),
  /** Размер картинки в пикселях: нужен только для пропорций на экране. */
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Прямоугольная зона на плане (кухня, переговорная…); границы — в долях картинки (0…1). */
export const officeZones = pgTable("office_zones", {
  id: id(),
  kind: text("kind").notNull(),
  /** Своё название; если пусто — показывается название вида зоны. */
  name: text("name"),
  x: real("x").notNull(),
  y: real("y").notNull(),
  w: real("w").notNull(),
  h: real("h").notNull(),
});

export const employees = pgTable(
  "employees",
  {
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
    /** За этим сотрудником админ следит в реальном времени по геопозиции телефона (не больше одного). */
    tracked: boolean("tracked").notNull().default(false),
    /** Когда сотрудник сам разрешил слежение; пусто — слежение не работает. */
    trackingConsentAt: timestamp("tracking_consent_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("employees_one_tracked_idx")
      .on(t.tracked)
      .where(sql`${t.tracked}`),
  ],
);

/* ───────────── Вход в систему (таблицы Better Auth) ─────────────
 * Пароль хранится только в виде хеша (scrypt) в account.password — открытым текстом никогда.
 */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Логин для входа (плагин username). */
  username: text("username").unique(),
  displayUsername: text("display_username"),
  role: roleEnum("role").notNull().default("employee"),
  employeeId: uuid("employee_id").references(() => employees.id, { onDelete: "set null" }),
  locale: localeEnum("locale").notNull().default("ru"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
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
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    /** Хеш пароля (scrypt). */
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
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

/** Заявка: клиент, описание, статус, ответственный и срок. Адрес для выезда берётся у клиента. */
export const requests = pgTable(
  "requests",
  {
    id: id(),
    number: integer("number").notNull().unique(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id),
    description: text("description").notNull(),
    status: requestStatusEnum("status").notNull().default("new"),
    assigneeId: uuid("assignee_id").references(() => employees.id, { onDelete: "set null" }),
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
    createdBy: text("created_by").references(() => user.id),
    correctedBy: text("corrected_by").references(() => user.id),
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

/**
 * Общее место для положений: последняя известная точка каждого сотрудника.
 * Сюда пишут имитация, датчики в офисе и телефоны. space = "office" — x, y в долях плана (0…1);
 * space = "city" — lat, lng. Точки вне рабочего дня и вне нужного статуса сервер отбрасывает.
 */
export const livePositions = pgTable("live_positions", {
  employeeId: uuid("employee_id")
    .primaryKey()
    .references(() => employees.id, { onDelete: "cascade" }),
  space: text("space").$type<"office" | "city">().notNull(),
  x: doublePrecision("x"),
  y: doublePrecision("y"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  /** Кто прислал: simulation, phone, sensor. */
  source: text("source").notNull(),
  accuracyM: real("accuracy_m"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: id(),
  userId: text("user_id").references(() => user.id),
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
