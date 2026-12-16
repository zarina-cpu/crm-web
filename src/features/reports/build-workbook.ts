import ExcelJS from "exceljs";
import { departmentName, pick } from "@/data/demo";
import type { ExitReason } from "@/lib/attendance";
import type { ReportDay } from "./demo-days";

type Labels = { t: (key: string) => string; reason: (reason: ExitReason) => string };

const RED = "FFFDE2E2";
const YELLOW = "FFFFF4CC";
const HEADER = "FF4F46E5";

/** Минуты → доля суток (так Excel хранит время). */
const asTime = (minutes: number) => minutes / 1440;
const asDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

function styleSheet(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER } };
  header.alignment = { vertical: "middle", wrapText: true };
  header.height = 30;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };

  // Ширина колонок по самому длинному значению.
  sheet.columns.forEach((column) => {
    let max = 8;
    column.eachCell?.({ includeEmpty: false }, (cell) => {
      const text = cell.numFmt && typeof cell.value === "number" ? "00:00" : String(cell.value ?? "");
      max = Math.max(max, Math.min(text.length + 2, 40));
    });
    column.width = max;
  });
}

function fill(row: ExcelJS.Row, argb: string) {
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
  });
}

export async function buildWorkbook(days: ReportDay[], { t, reason }: Labels, locale: string): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Office-CRM";
  wb.created = new Date();

  const sumExit = (d: ReportDay, reason: ExitReason) =>
    d.exits.filter((e) => e.reason === reason).reduce((s, e) => s + e.returned - e.left, 0);

  // ── Лист «Дни» ──
  const daysSheet = wb.addWorksheet(t("days"));
  daysSheet.columns = [
    { header: t("date"), key: "date", style: { numFmt: "dd.mm.yyyy" } },
    { header: t("employee"), key: "employee" },
    { header: t("department"), key: "department" },
    { header: t("checkIn"), key: "checkIn", style: { numFmt: "hh:mm" } },
    { header: t("checkOut"), key: "checkOut", style: { numFmt: "hh:mm" } },
    { header: t("late"), key: "late" },
    { header: t("lateMinutes"), key: "lateMinutes" },
    { header: t("inOffice"), key: "inOffice", style: { numFmt: "[h]:mm" } },
    { header: t("outOffice"), key: "outOffice", style: { numFmt: "[h]:mm" } },
    { header: t("lunch"), key: "lunch", style: { numFmt: "[h]:mm" } },
    { header: t("task"), key: "task", style: { numFmt: "[h]:mm" } },
    { header: t("personal"), key: "personal", style: { numFmt: "[h]:mm" } },
    { header: t("note"), key: "note" },
  ];
  for (const d of days) {
    const row = daysSheet.addRow({
      date: asDate(d.date),
      employee: pick(d.employee.name, locale),
      department: pick(departmentName[d.employee.department], locale),
      checkIn: asTime(d.checkIn),
      checkOut: d.checkOut === null ? "—" : asTime(d.checkOut),
      late: d.isLate ? t("yes") : t("no"),
      lateMinutes: d.lateMinutes,
      inOffice: asTime(d.inOffice),
      outOffice: asTime(d.outOffice),
      lunch: asTime(sumExit(d, "lunch")),
      task: asTime(sumExit(d, "task")),
      personal: asTime(sumExit(d, "personal")),
      note: d.autoClosed ? t("noCheckout") : "",
    });
    if (d.isLate) fill(row, RED);
    else if (d.autoClosed) fill(row, YELLOW);
  }
  if (days.length > 0) {
    const last = days.length + 1;
    const total = daysSheet.addRow({ date: t("total") });
    total.font = { bold: true };
    for (const col of ["G", "H", "I", "J", "K", "L"]) {
      total.getCell(col).value = { formula: `SUBTOTAL(9,${col}2:${col}${last})` };
    }
    total.getCell("A").numFmt = "@";
  }
  styleSheet(daysSheet);

  // ── Лист «Итоги» ──
  const totalsSheet = wb.addWorksheet(t("totals"));
  totalsSheet.columns = [
    { header: t("employee"), key: "employee" },
    { header: t("department"), key: "department" },
    { header: t("workDays"), key: "workDays" },
    { header: t("lateCount"), key: "lateCount" },
    { header: t("lateSum"), key: "lateSum" },
    { header: t("avgCheckIn"), key: "avgCheckIn", style: { numFmt: "hh:mm" } },
    { header: t("hoursIn"), key: "hoursIn", style: { numFmt: "[h]:mm" } },
    { header: t("hoursOut"), key: "hoursOut", style: { numFmt: "[h]:mm" } },
    { header: t("taskCount"), key: "taskCount" },
    { header: t("missingCheckouts"), key: "missing" },
  ];
  const byEmployee = Map.groupBy(days, (d) => d.employee.id);
  for (const list of byEmployee.values()) {
    const e = list[0].employee;
    totalsSheet.addRow({
      employee: pick(e.name, locale),
      department: pick(departmentName[e.department], locale),
      workDays: list.length,
      lateCount: list.filter((d) => d.isLate).length,
      lateSum: list.reduce((s, d) => s + d.lateMinutes, 0),
      avgCheckIn: asTime(Math.round(list.reduce((s, d) => s + d.checkIn, 0) / list.length)),
      hoursIn: asTime(list.reduce((s, d) => s + d.inOffice, 0)),
      hoursOut: asTime(list.reduce((s, d) => s + d.outOffice, 0)),
      taskCount: list.reduce((s, d) => s + d.exits.filter((x) => x.reason === "task").length, 0),
      missing: list.filter((d) => d.autoClosed).length,
    });
  }
  styleSheet(totalsSheet);

  // ── Лист «Выходы» ──
  const exitsSheet = wb.addWorksheet(t("exits"));
  exitsSheet.columns = [
    { header: t("date"), key: "date", style: { numFmt: "dd.mm.yyyy" } },
    { header: t("employee"), key: "employee" },
    { header: t("left"), key: "left", style: { numFmt: "hh:mm" } },
    { header: t("returned"), key: "returned", style: { numFmt: "hh:mm" } },
    { header: t("duration"), key: "duration", style: { numFmt: "[h]:mm" } },
    { header: t("reason"), key: "reason" },
    { header: t("request"), key: "request" },
  ];
  for (const d of days) {
    for (const x of d.exits) {
      exitsSheet.addRow({
        date: asDate(d.date),
        employee: pick(d.employee.name, locale),
        left: asTime(x.left),
        returned: asTime(x.returned),
        duration: asTime(x.returned - x.left),
        reason: reason(x.reason),
        request: x.requestNumber ? `#${x.requestNumber}` : "",
      });
    }
  }
  styleSheet(exitsSheet);

  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
