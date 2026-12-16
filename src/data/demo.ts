/**
 * Демо-данные. ВСЕ люди, компании, телефоны и адреса — вымышленные.
 * Пока база данных не подключена, страницы берут данные отсюда.
 * Тот же набор загружается в базу скриптом `npm run db:seed`.
 */
import type { Locale } from "@/i18n/routing";

export type Localized = Record<Locale, string>;
export const pick = (value: Localized, locale: string) => value[locale as Locale] ?? value.ru;

export type DepartmentId = "dev" | "design" | "pm";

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
  assigneeLogin: string | null;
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

/** Люди для npm run db:seed: 1 админ и 5 сотрудников. Все вымышленные. */
export type SeedPerson = {
  login: string;
  role: "admin" | "employee";
  firstName: string;
  lastName: string;
  position: string;
  department: DepartmentId;
  workplace: string;
  phone: string;
};

const phone = (n: number) => `+998 90 000-00-${String(n).padStart(2, "0")}`;

export const seedPeople: SeedPerson[] = [
  { login: "admin", role: "admin", firstName: "Дилноза", lastName: "Юсупова", position: "Офис-менеджер", department: "pm", workplace: "P-1", phone: phone(1) },
  { login: "timur", role: "employee", firstName: "Тимур", lastName: "Каримов", position: "Frontend-разработчик", department: "dev", workplace: "D-1", phone: phone(2) },
  { login: "malika", role: "employee", firstName: "Малика", lastName: "Азизова", position: "Дизайнер", department: "design", workplace: "G-1", phone: phone(3) },
  { login: "jasur", role: "employee", firstName: "Жасур", lastName: "Рахимов", position: "Backend-разработчик", department: "dev", workplace: "D-2", phone: phone(4) },
  { login: "anna", role: "employee", firstName: "Анна", lastName: "Ким", position: "UI/UX-дизайнер", department: "design", workplace: "G-2", phone: phone(5) },
  { login: "aziz", role: "employee", firstName: "Азиз", lastName: "Набиев", position: "Мобильный разработчик", department: "dev", workplace: "D-3", phone: phone(6) },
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
    assigneeLogin: "jasur",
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
    assigneeLogin: "malika",
    due: "2026-12-28",
  },
  {
    id: "r3",
    number: 1026,
    clientId: "c3",
    title: { ru: "Фотосъёмка каталога в шоуруме", uz: "Shourumda katalog suratga olish" },
    status: "in_progress",
    priority: "normal",
    assigneeLogin: "anna",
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
    assigneeLogin: null,
    due: "2027-01-10",
  },
  {
    id: "r5",
    number: 1028,
    clientId: "c5",
    title: { ru: "Мобильное приложение: запись на занятия", uz: "Mobil ilova: darslarga yozilish" },
    status: "new",
    priority: "high",
    assigneeLogin: "aziz",
    due: "2027-01-20",
  },
  {
    id: "r6",
    number: 1023,
    clientId: "c1",
    title: { ru: "Логотип и фирменный стиль", uz: "Logotip va firma uslubi" },
    status: "done",
    priority: "normal",
    assigneeLogin: "malika",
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

export const clientById = (id: string) => clients.find((c) => c.id === id);
