/**
 * Демо-данные. ВСЕ люди, компании, телефоны и адреса — вымышленные.
 * Пока база данных не подключена, страницы берут данные отсюда.
 * Тот же набор загружается в базу скриптом `npm run db:seed`.
 */
import type { ExitReason, Status } from "@/lib/attendance";
import type { Locale } from "@/i18n/routing";

export type Localized = Record<Locale, string>;
export const pick = (value: Localized, locale: string) => value[locale as Locale] ?? value.ru;

export type DepartmentId = "dev" | "design" | "pm";

export type DemoEmployee = {
  id: string;
  name: Localized;
  position: Localized;
  department: DepartmentId;
  phone: string;
  email: string;
  workplace: string | null;
  status: Status;
  reason?: ExitReason;
  requestId?: string;
  /** Время последней смены статуса, "ЧЧ:ММ" по Ташкенту. */
  since?: string;
  /** Первый приход сегодня, "ЧЧ:ММ:СС" по Ташкенту. */
  checkIn?: string;
  /** Последняя точка, только для статуса `out`. */
  location?: { lat: number; lng: number; at: string };
};

export type DemoClient = {
  id: string;
  name: string;
  contact: Localized;
  phone: string;
  address: Localized;
  lat: number;
  lng: number;
};

export type RequestStatus = "new" | "in_progress" | "done" | "cancelled";

export type DemoRequest = {
  id: string;
  number: number;
  clientId: string;
  title: Localized;
  status: RequestStatus;
  priority: "low" | "normal" | "high";
  assigneeId: string | null;
  due: string;
  lat?: number;
  lng?: number;
};

export type Workplace = {
  code: string;
  zone: DepartmentId;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Zone = {
  id: DepartmentId | "meeting" | "kitchen";
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Демо-«сегодня»: понедельник. Все времена ниже — для этой даты. */
export const DEMO_DATE = "2026-12-14";

const phone = (n: number) => `+998 90 000-00-${String(n).padStart(2, "0")}`;

export const employees: DemoEmployee[] = [
  {
    id: "e1",
    name: { ru: "Тимур Каримов", uz: "Timur Karimov" },
    position: { ru: "Frontend-разработчик", uz: "Frontend-dasturchi" },
    department: "dev",
    phone: phone(1),
    email: "timur.karimov@example.com",
    workplace: "D-1",
    status: "in",
    since: "08:52",
    checkIn: "08:52:14",
  },
  {
    id: "e2",
    name: { ru: "Малика Азизова", uz: "Malika Azizova" },
    position: { ru: "Дизайнер", uz: "Dizayner" },
    department: "design",
    phone: phone(2),
    email: "malika.azizova@example.com",
    workplace: "G-1",
    status: "in",
    since: "09:12",
    checkIn: "09:12:40",
  },
  {
    id: "e3",
    name: { ru: "Жасур Рахимов", uz: "Jasur Rahimov" },
    position: { ru: "Backend-разработчик", uz: "Backend-dasturchi" },
    department: "dev",
    phone: phone(3),
    email: "jasur.rahimov@example.com",
    workplace: "D-2",
    status: "out",
    reason: "task",
    requestId: "r1",
    since: "11:20",
    checkIn: "08:58:02",
    location: { lat: 41.2995, lng: 69.2401, at: "12:05" },
  },
  {
    id: "e4",
    name: { ru: "Дилноза Юсупова", uz: "Dilnoza Yusupova" },
    position: { ru: "Менеджер проектов", uz: "Loyiha menejeri" },
    department: "pm",
    phone: phone(4),
    email: "dilnoza.yusupova@example.com",
    workplace: "P-1",
    status: "in",
    since: "08:40",
    checkIn: "08:40:31",
  },
  {
    id: "e5",
    name: { ru: "Анна Ким", uz: "Anna Kim" },
    position: { ru: "UI/UX-дизайнер", uz: "UI/UX-dizayner" },
    department: "design",
    phone: phone(5),
    email: "anna.kim@example.com",
    workplace: "G-2",
    status: "out",
    reason: "lunch",
    since: "12:55",
    checkIn: "09:03:47",
    location: { lat: 41.3142, lng: 69.2851, at: "13:00" },
  },
  {
    id: "e6",
    name: { ru: "Шерзод Тошматов", uz: "Sherzod Toshmatov" },
    position: { ru: "Тимлид", uz: "Jamoa yetakchisi" },
    department: "dev",
    phone: phone(6),
    email: "sherzod.toshmatov@example.com",
    workplace: "D-3",
    status: "in",
    since: "08:30",
    checkIn: "08:30:09",
  },
  {
    id: "e7",
    name: { ru: "Нилуфар Хасанова", uz: "Nilufar Hasanova" },
    position: { ru: "Аккаунт-менеджер", uz: "Akkaunt-menejer" },
    department: "pm",
    phone: phone(7),
    email: "nilufar.hasanova@example.com",
    workplace: "P-2",
    status: "out",
    reason: "task",
    requestId: "r3",
    since: "10:45",
    checkIn: "09:20:55",
    location: { lat: 41.3275, lng: 69.3317, at: "12:02" },
  },
  {
    id: "e8",
    name: { ru: "Андрей Пак", uz: "Andrey Pak" },
    position: { ru: "DevOps-инженер", uz: "DevOps-muhandis" },
    department: "dev",
    phone: phone(8),
    email: "andrey.pak@example.com",
    workplace: "D-4",
    status: "off",
  },
  {
    id: "e9",
    name: { ru: "Гулнора Мирзаева", uz: "Gulnora Mirzayeva" },
    position: { ru: "Иллюстратор", uz: "Illyustrator" },
    department: "design",
    phone: phone(9),
    email: "gulnora.mirzayeva@example.com",
    workplace: "G-3",
    status: "in",
    since: "09:05",
    checkIn: "09:05:59",
  },
  {
    id: "e10",
    name: { ru: "Бобур Алимов", uz: "Bobur Alimov" },
    position: { ru: "QA-инженер", uz: "QA-muhandis" },
    department: "dev",
    phone: phone(10),
    email: "bobur.alimov@example.com",
    workplace: "D-5",
    status: "off",
  },
  {
    id: "e11",
    name: { ru: "Елена Цой", uz: "Yelena Tsoy" },
    position: { ru: "Контент-менеджер", uz: "Kontent-menejer" },
    department: "pm",
    phone: phone(11),
    email: "elena.tsoy@example.com",
    workplace: "P-3",
    status: "out",
    reason: "personal",
    since: "11:50",
    checkIn: "08:57:20",
    location: { lat: 41.2856, lng: 69.2034, at: "12:01" },
  },
  {
    id: "e12",
    name: { ru: "Азиз Набиев", uz: "Aziz Nabiyev" },
    position: { ru: "Мобильный разработчик", uz: "Mobil dasturchi" },
    department: "dev",
    phone: phone(12),
    email: "aziz.nabiyev@example.com",
    workplace: "D-6",
    status: "in",
    since: "09:06",
    checkIn: "09:06:00",
  },
];

export const clients: DemoClient[] = [
  {
    id: "c1",
    name: "Bahor Media",
    contact: { ru: "Рустам Олимов", uz: "Rustam Olimov" },
    phone: phone(51),
    address: { ru: "Ташкент, Чиланзар, ул. Демо, 12", uz: "Toshkent, Chilonzor, Demo koʻchasi, 12" },
    lat: 41.2995,
    lng: 69.2401,
  },
  {
    id: "c2",
    name: "Oqtosh Savdo",
    contact: { ru: "Севара Ахмедова", uz: "Sevara Ahmedova" },
    phone: phone(52),
    address: { ru: "Ташкент, Юнусабад, ул. Примерная, 7", uz: "Toshkent, Yunusobod, Namuna koʻchasi, 7" },
    lat: 41.3651,
    lng: 69.2878,
  },
  {
    id: "c3",
    name: "Nurli Mebel",
    contact: { ru: "Отабек Юлдашев", uz: "Otabek Yoʻldoshev" },
    phone: phone(53),
    address: { ru: "Ташкент, Мирзо-Улугбек, ул. Тестовая, 3", uz: "Toshkent, Mirzo Ulugʻbek, Test koʻchasi, 3" },
    lat: 41.3275,
    lng: 69.3317,
  },
  {
    id: "c4",
    name: "Yashil Vodiy Agro",
    contact: { ru: "Камола Исмоилова", uz: "Kamola Ismoilova" },
    phone: phone(54),
    address: { ru: "Ташкент, Сергели, ул. Выдуманная, 21", uz: "Toshkent, Sergeli, Toʻqima koʻchasi, 21" },
    lat: 41.2271,
    lng: 69.2215,
  },
  {
    id: "c5",
    name: "Kamalak Kids",
    contact: { ru: "Фаррух Назаров", uz: "Farrux Nazarov" },
    phone: phone(55),
    address: { ru: "Ташкент, Яккасарай, ул. Образцовая, 9", uz: "Toshkent, Yakkasaroy, Namunaviy koʻcha, 9" },
    lat: 41.2889,
    lng: 69.2603,
  },
];

export const requests: DemoRequest[] = [
  {
    id: "r1",
    number: 1024,
    clientId: "c1",
    title: { ru: "Настроить сервер и почту", uz: "Server va pochtani sozlash" },
    status: "in_progress",
    priority: "high",
    assigneeId: "e3",
    due: "2026-12-15",
    lat: 41.2995,
    lng: 69.2401,
  },
  {
    id: "r2",
    number: 1025,
    clientId: "c2",
    title: { ru: "Редизайн интернет-магазина", uz: "Internet-doʻkon redizayni" },
    status: "in_progress",
    priority: "normal",
    assigneeId: "e2",
    due: "2026-12-28",
  },
  {
    id: "r3",
    number: 1026,
    clientId: "c3",
    title: { ru: "Фотосъёмка каталога в шоуруме", uz: "Shourumda katalog suratga olish" },
    status: "in_progress",
    priority: "normal",
    assigneeId: "e7",
    due: "2026-12-14",
    lat: 41.3275,
    lng: 69.3317,
  },
  {
    id: "r4",
    number: 1027,
    clientId: "c4",
    title: { ru: "Лендинг для новой линейки продуктов", uz: "Yangi mahsulotlar uchun lending" },
    status: "new",
    priority: "low",
    assigneeId: null,
    due: "2027-01-10",
  },
  {
    id: "r5",
    number: 1028,
    clientId: "c5",
    title: { ru: "Мобильное приложение: запись на занятия", uz: "Mobil ilova: darslarga yozilish" },
    status: "new",
    priority: "high",
    assigneeId: "e12",
    due: "2027-01-20",
  },
  {
    id: "r6",
    number: 1023,
    clientId: "c1",
    title: { ru: "Логотип и фирменный стиль", uz: "Logotip va firma uslubi" },
    status: "done",
    priority: "normal",
    assigneeId: "e9",
    due: "2026-12-10",
  },
];

/** Схема офиса 1000×600. */
export const zones: Zone[] = [
  { id: "dev", x: 30, y: 30, w: 450, h: 290 },
  { id: "design", x: 510, y: 30, w: 460, h: 290 },
  { id: "pm", x: 30, y: 350, w: 450, h: 220 },
  { id: "meeting", x: 510, y: 350, w: 220, h: 220 },
  { id: "kitchen", x: 760, y: 350, w: 210, h: 220 },
];

const desk = (code: string, zone: DepartmentId, x: number, y: number): Workplace => ({
  code,
  zone,
  x,
  y,
  w: 110,
  h: 70,
});

export const workplaces: Workplace[] = [
  desk("D-1", "dev", 70, 90),
  desk("D-2", "dev", 200, 90),
  desk("D-3", "dev", 330, 90),
  desk("D-4", "dev", 70, 210),
  desk("D-5", "dev", 200, 210),
  desk("D-6", "dev", 330, 210),
  desk("G-1", "design", 550, 90),
  desk("G-2", "design", 690, 90),
  desk("G-3", "design", 830, 90),
  desk("G-4", "design", 690, 210),
  desk("P-1", "pm", 70, 400),
  desk("P-2", "pm", 200, 400),
  desk("P-3", "pm", 330, 400),
  desk("P-4", "pm", 200, 485),
];

export const departmentName: Record<DepartmentId, Localized> = {
  dev: { ru: "Разработка", uz: "Dasturlash" },
  design: { ru: "Дизайн", uz: "Dizayn" },
  pm: { ru: "Менеджмент", uz: "Menejment" },
};

export const employeeById = (id: string | null | undefined) => employees.find((e) => e.id === id);
export const clientById = (id: string) => clients.find((c) => c.id === id);
export const requestById = (id: string | undefined) => requests.find((r) => r.id === id);
