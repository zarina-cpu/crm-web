/**
 * Имитация движения сотрудников.
 *
 *   npm run sim:on       включить (работает в фоне)
 *   npm run sim:off      выключить
 *   npm run sim:status   узнать, включена ли
 *
 * Каждые 3 секунды: сотрудники «в офисе» ходят по плану (свое место → комнаты → обратно),
 * «вне офиса» едут по городу к адресу заявки или гуляют по случайному маршруту.
 * Все точки уходят в общее место — POST /api/positions (ключ POSITIONS_API_KEY из .env.local).
 * Настоящие датчики и телефоны шлют туда же, в том же формате.
 *
 * Параметры `on`: --url http://localhost:3001 (адрес сайта, по умолчанию SIM_BASE_URL или :3000),
 *                 --no-setup (не менять статусы сотрудников, двигать только тех, кто уже в офисе/вне офиса).
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, openSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

const ROOT = process.cwd();
const ENV_FILE = resolve(ROOT, ".env.local");
const PID_FILE = resolve(ROOT, ".sim.pid");
const LOG_FILE = resolve(ROOT, ".sim.log");
const TICK_MS = 3000;

config({ path: ENV_FILE });

type Pid = { pid: number; url: string; startedAt: string };

function readPid(): Pid | null {
  if (!existsSync(PID_FILE)) return null;
  try {
    const data = JSON.parse(readFileSync(PID_FILE, "utf8")) as Pid;
    process.kill(data.pid, 0); // бросит ошибку, если процесса нет
    return data;
  } catch {
    unlinkSync(PID_FILE);
    return null;
  }
}

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1]?.startsWith("--") ? "" : (process.argv[i + 1] ?? "");
}

/** Ключ для общего места положений создаётся один раз и хранится только в .env.local. */
function ensureKey(): string {
  if (process.env.POSITIONS_API_KEY && process.env.POSITIONS_API_KEY.length >= 16) return process.env.POSITIONS_API_KEY;
  const key = randomBytes(24).toString("hex");
  const prev = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  writeFileSync(ENV_FILE, `${prev}${prev.endsWith("\n") || prev === "" ? "" : "\n"}POSITIONS_API_KEY=${key}\n`);
  process.env.POSITIONS_API_KEY = key;
  console.log("Создан ключ POSITIONS_API_KEY в .env.local. Перезапустите сайт (npm run dev), чтобы он его увидел.");
  return key;
}

async function on() {
  const running = readPid();
  if (running) return console.log(`Имитация уже включена (процесс ${running.pid}, сайт ${running.url}).`);
  ensureKey();
  const url = flag("url") || process.env.SIM_BASE_URL || "http://localhost:3000";
  const out = openSync(LOG_FILE, "w");
  const args = [resolve(ROOT, "node_modules/tsx/dist/cli.mjs"), "scripts/simulate.ts", "run", "--url", url];
  if (process.argv.includes("--no-setup")) args.push("--no-setup");
  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    detached: true,
    stdio: ["ignore", out, out],
    windowsHide: true,
  });
  child.unref();
  if (!child.pid) throw new Error("Не удалось запустить процесс имитации");
  writeFileSync(PID_FILE, JSON.stringify({ pid: child.pid, url, startedAt: new Date().toISOString() } satisfies Pid));
  console.log(`Имитация включена (процесс ${child.pid}). Точки уходят на ${url}/api/positions каждые 3 секунды.`);
  console.log("Журнал: .sim.log. Выключить: npm run sim:off");
}

async function off() {
  const running = readPid();
  if (running) {
    try {
      process.kill(running.pid);
    } catch {
      /* уже остановлен */
    }
    unlinkSync(PID_FILE);
    console.log(`Имитация выключена (процесс ${running.pid}).`);
  } else {
    console.log("Имитация и так выключена.");
  }
  // Убираем точки, присланные имитацией, чтобы не висели «призраки».
  const { getDb } = await import("../src/db");
  const { livePositions } = await import("../src/db/schema");
  const { eq } = await import("drizzle-orm");
  await getDb().delete(livePositions).where(eq(livePositions.source, "simulation"));
  process.exit(0);
}

function status() {
  const running = readPid();
  if (!running) return console.log("Имитация выключена.");
  console.log(`Имитация включена: процесс ${running.pid}, сайт ${running.url}, с ${running.startedAt}.`);
  if (existsSync(LOG_FILE)) {
    const lines = readFileSync(LOG_FILE, "utf8").trim().split("\n");
    console.log(`Последняя строка журнала: ${lines.at(-1) ?? "—"}`);
  }
}

/* ───────────────────────── рабочий процесс ───────────────────────── */

const log = (msg: string) => appendFileSync(LOG_FILE, `${new Date().toISOString()} ${msg}\n`);

async function run() {
  const url = (flag("url") || "http://localhost:3000").replace(/\/$/, "");
  const key = process.env.POSITIONS_API_KEY;
  if (!key) throw new Error("Нет POSITIONS_API_KEY в .env.local");

  const { getDb } = await import("../src/db");
  const s = await import("../src/db/schema");
  const { and, eq, inArray } = await import("drizzle-orm");
  const { recordAttendance } = await import("../src/features/attendance/service");
  const { moveToward, stepOfficeWalker, stepWanderer } = await import("../src/features/simulation/movement");
  const { DEFAULT_OFFICE } = await import("../src/lib/office-settings");
  const db = getDb();

  /** Статусы: чтобы было кого двигать, «пришедшие» отмечаются как при настоящем приходе. */
  async function setupStatuses() {
    const list = await db
      .select()
      .from(s.employees)
      .where(eq(s.employees.isActive, true))
      .orderBy(s.employees.lastName);
    const open = await db
      .select({ id: s.requests.id, assigneeId: s.requests.assigneeId })
      .from(s.requests)
      .where(inArray(s.requests.status, ["new", "assigned", "in_progress"]));
    for (const [i, e] of list.entries()) {
      if (e.status !== "off") continue;
      const opts = { geofence: false, actorUserId: null };
      await recordAttendance(e.id, { type: "check_in" }, opts);
      if (i % 3 === 2) {
        const mine = open.find((r) => r.assigneeId === e.id);
        await recordAttendance(
          e.id,
          mine ? { type: "exit", reason: "task", requestId: mine.id } : { type: "exit", reason: "personal" },
          opts,
        );
      }
    }
  }
  if (!process.argv.includes("--no-setup")) await setupStatuses();

  const [plan] = await db
    .select({ width: s.officePlan.width, height: s.officePlan.height })
    .from(s.officePlan)
    .limit(1);
  const places = await db.select().from(s.workplaces);
  const zones = (await db.select().from(s.officeZones)).map((z) => ({ x: z.x, y: z.y, w: z.w, h: z.h }));
  const aspect = plan ? plan.width / plan.height : 16 / 9;
  const rowY = places.length ? places.reduce((a, p) => a + p.y, 0) / places.length : 0.6;
  const [office] = await db.select().from(s.office).limit(1);
  const center = office ? { lat: office.lat, lng: office.lng } : DEFAULT_OFFICE.center;

  type Office = {
    kind: "office";
    w: { pos: { x: number; y: number }; path: { x: number; y: number }[]; dwell: number };
  };
  type City = {
    kind: "city";
    pos: { lat: number; lng: number };
    heading: number;
    target: { lat: number; lng: number } | null;
    dwell: number;
  };
  const walkers = new Map<string, Office | City>();
  const rng = Math.random;
  log(`старт: сайт ${url}, мест ${places.length}, зон ${zones.length}`);

  async function tick() {
    const people = await db
      .select()
      .from(s.employees)
      .where(and(eq(s.employees.isActive, true), inArray(s.employees.status, ["in", "out"])));
    const taskTargets = new Map<string, { lat: number; lng: number }>();
    const open = await db
      .select({ assigneeId: s.requests.assigneeId, lat: s.clients.lat, lng: s.clients.lng })
      .from(s.requests)
      .innerJoin(s.clients, eq(s.clients.id, s.requests.clientId))
      .where(inArray(s.requests.status, ["assigned", "in_progress", "new"]));
    for (const r of open)
      if (r.assigneeId && r.lat != null && r.lng != null) taskTargets.set(r.assigneeId, { lat: r.lat, lng: r.lng });

    const batch: object[] = [];
    const alive = new Set<string>();
    for (const e of people) {
      alive.add(e.id);
      const kind = e.status === "in" ? "office" : "city";
      let w = walkers.get(e.id);
      if (!w || w.kind !== kind) {
        if (kind === "office") {
          const home = places.find((p) => p.id === e.workplaceId) ?? places[Math.floor(rng() * places.length)];
          const pos = home ? { x: home.x, y: home.y } : { x: 0.5, y: rowY };
          w = { kind: "office", w: { pos, path: [], dwell: 0 } };
        } else {
          const target = e.statusReason === "task" ? (taskTargets.get(e.id) ?? null) : null;
          w = { kind: "city", pos: { ...center }, heading: rng() * Math.PI * 2, target, dwell: 0 };
        }
        walkers.set(e.id, w);
      }

      if (w.kind === "office") {
        const home = places.find((p) => p.id === e.workplaceId);
        w.w = stepOfficeWalker(
          w.w,
          { home: home ? { x: home.x, y: home.y } : w.w.pos, zones, rowY, aspect, step: 0.07 },
          rng,
        );
        batch.push({ employeeId: e.id, source: "simulation", space: "office", x: w.w.pos.x, y: w.w.pos.y });
      } else {
        if (w.target) {
          const m = moveToward(w.pos, w.target, 220);
          w.pos = m.pos;
          if (m.arrived) {
            w.target = null;
            w.dwell = 15; // 45 секунд на месте у клиента, потом гуляем рядом
          }
        } else if (w.dwell > 0) {
          w.dwell--;
          w.pos = { lat: w.pos.lat + (rng() - 0.5) * 0.00004, lng: w.pos.lng + (rng() - 0.5) * 0.00004 };
        } else {
          const next = stepWanderer({ pos: w.pos, heading: w.heading }, center, 2500, 90, rng);
          w.pos = next.pos;
          w.heading = next.heading;
        }
        batch.push({ employeeId: e.id, source: "simulation", space: "city", lat: w.pos.lat, lng: w.pos.lng });
      }
    }
    for (const id of walkers.keys()) if (!alive.has(id)) walkers.delete(id);
    if (batch.length === 0) return log("никого нет в офисе и вне офиса — нечего двигать");

    const res = await fetch(`${url}/api/positions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ positions: batch }),
    });
    const body = await res.text();
    log(`отправлено ${batch.length}: ${res.status} ${body}`);
  }

  for (;;) {
    try {
      await tick();
    } catch (error) {
      log(`ошибка: ${error instanceof Error ? error.message : String(error)}`);
    }
    await new Promise((r) => setTimeout(r, TICK_MS));
  }
}

const command = process.argv[2];
if (command === "on") void on();
else if (command === "off") void off();
else if (command === "status") status();
else if (command === "run") void run();
else console.log("Команды: on | off | status (или npm run sim:on / sim:off / sim:status)");
