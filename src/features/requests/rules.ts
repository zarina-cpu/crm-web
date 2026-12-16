/** Правила статусов заявки: чистые функции, чтобы их можно было проверить тестами. */
export const REQUEST_STATUSES = ["new", "assigned", "in_progress", "done"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export type RequestRuleError = "assigneeRequired";

/**
 * Приводит пару «статус + исполнитель» в согласованный вид:
 * - есть исполнитель, статус «новая» → «назначена»;
 * - нет исполнителя, статус «назначена» → «новая»;
 * - «в работе» без исполнителя невозможна — ошибка.
 * «Выполнена» может быть с исполнителем или без (старые заявки).
 */
export function normalizeRequest(
  status: RequestStatus,
  assigneeId: string | null,
): { ok: true; status: RequestStatus } | { ok: false; error: RequestRuleError } {
  if (assigneeId && status === "new") return { ok: true, status: "assigned" };
  if (!assigneeId && status === "assigned") return { ok: true, status: "new" };
  if (!assigneeId && status === "in_progress") return { ok: false, error: "assigneeRequired" };
  return { ok: true, status };
}

/** Какие статусы может выставить исполнитель на своей заявке: только шаг вперёд. */
export function employeeCanMove(from: RequestStatus, to: RequestStatus): boolean {
  return (from === "assigned" && to === "in_progress") || (from === "in_progress" && to === "done");
}

export const isOpen = (status: RequestStatus) => status !== "done";
