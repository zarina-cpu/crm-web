/**
 * MCP-сервер «Офис-CRM». Запуск: npm run mcp
 * Без секретного ключа (MCP_API_KEY в .env.local) не запускается и никого не пускает:
 * каждый запрос должен нести заголовок `Authorization: Bearer <ключ>`.
 */
import { createServer } from "node:http";
import { config } from "dotenv";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isUsableKey, keyIsValid, MIN_KEY_LENGTH } from "./auth";

config({ path: ".env.local" });

const PORT = Number(process.env.MCP_PORT ?? 3333);
const KEY = process.env.MCP_API_KEY;

if (!isUsableKey(KEY)) {
  console.error(
    `MCP-сервер не запущен: в .env.local не задан секретный ключ MCP_API_KEY (не короче ${MIN_KEY_LENGTH} символов).\n` +
      "Впишите свой ключ в строку MCP_API_KEY= и запустите снова. Без ключа сервер никого не пускает.",
  );
  process.exit(1);
}

type Data = typeof import("./data");

function text(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

/** Любая ошибка превращается в понятное сообщение; технические подробности остаются в журнале сервера. */
function fail(message: string) {
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

function buildServer(data: Data) {
  const server = new McpServer({ name: "office-crm", version: "1.0.0" });

  function tool<S extends z.ZodRawShape>(
    name: string,
    description: string,
    shape: S,
    run: (args: z.infer<z.ZodObject<S>>) => Promise<unknown>,
  ) {
    server.registerTool(name, { description, inputSchema: shape }, (async (args: unknown) => {
      try {
        const parsed = z.object(shape).parse(args);
        await data.logAgentCall(name, parsed).catch(() => undefined);
        return text(await run(parsed));
      } catch (error) {
        if (error instanceof data.AgentError) return fail(error.message);
        if (error instanceof z.ZodError) {
          return fail(
            `Неверные параметры: ${error.issues.map((i) => `${i.path.join(".") || "значение"} — ${i.message}`).join("; ")}.`,
          );
        }
        console.error(`[${name}]`, error instanceof Error ? error.message : error);
        return fail("Не удалось выполнить запрос: сервис данных сейчас недоступен. Попробуйте ещё раз через минуту.");
      }
    }) as never);
  }

  tool(
    "where_is_everyone",
    "Показывает всех активных сотрудников: где сейчас (в офисе / вне офиса / не на работе), причину выхода, рабочее место и, если известно, комнату на плане или точку в городе.",
    {},
    () => data.whereIsEveryone(),
  );

  tool(
    "find_employee",
    "Ищет сотрудника по части имени или фамилии и показывает его статус и положение.",
    { name: z.string().min(2).describe("Часть имени или фамилии, например «Азиз» или «Ким»") },
    ({ name }) => data.findEmployee(name),
  );

  tool(
    "late_employees",
    "Кто опоздал и на сколько минут. По умолчанию — сегодня (по времени Ташкента).",
    { date: z.string().optional().describe("Дата ГГГГ-ММ-ДД; если не указана — сегодня") },
    ({ date }) => data.lateOnDate(date),
  );

  tool(
    "attendance_summary",
    "Сводка прихода и ухода за период: рабочие дни, опоздания, среднее время прихода и ухода, часы в офисе и вне офиса. Период не больше 93 дней.",
    {
      from: z.string().describe("Начало периода, ГГГГ-ММ-ДД"),
      to: z.string().describe("Конец периода, ГГГГ-ММ-ДД"),
      employee: z.string().optional().describe("Часть имени сотрудника; без неё — все"),
    },
    ({ from, to, employee }) => data.attendanceSummary(from, to, employee),
  );

  tool(
    "assign_request",
    "Назначает ещё не назначенную заявку свободному сотруднику, который сейчас в офисе (свободный — без открытых заявок). Это единственный инструмент, который меняет данные; действие записывается в журнал.",
    {
      request_number: z.number().int().positive().describe("Номер заявки, например 1027"),
      employee: z
        .string()
        .optional()
        .describe(
          "Кого назначить (часть имени); он должен быть свободен и в офисе. Без этого выбирается первый свободный.",
        ),
    },
    ({ request_number, employee }) => data.assignRequestToFree(request_number, employee),
  );

  return server;
}

const httpServer = createServer(async (req, res) => {
  const reply = (status: number, message: string) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "WWW-Authenticate": "Bearer" });
    res.end(JSON.stringify({ error: message }));
  };

  // Ключ проверяется первым делом: без него ничего не узнать, даже какие есть адреса.
  if (!keyIsValid(req.headers.authorization, KEY)) {
    return reply(401, "Нужен секретный ключ: заголовок Authorization: Bearer <ключ>.");
  }
  if (!req.url?.startsWith("/mcp")) return reply(404, "Адрес сервера — /mcp.");
  if (req.method !== "POST") return reply(405, "Поддерживается только POST.");

  try {
    const data = await import("./data");
    const server = buildServer(data);
    // Без сеансов: каждый запрос независим, ничего не хранится между вызовами.
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  } catch (error) {
    console.error("[mcp]", error instanceof Error ? error.message : error);
    if (!res.headersSent) reply(500, "Внутренняя ошибка сервера. Попробуйте ещё раз.");
  }
});

// Только этот компьютер: наружу сервер не открыт.
httpServer.listen(PORT, "127.0.0.1", () => {
  console.log(`MCP-сервер Офис-CRM: http://127.0.0.1:${PORT}/mcp (нужен ключ MCP_API_KEY)`);
});
