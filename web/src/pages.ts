// GitHub Pages has no application server. This module only ships in the pages build.
import {
  addDays,
  ApiError,
  businessDate,
  type Booking,
  type Slot,
} from "./api";

const zoneId = "America/Sao_Paulo";
const key = "agendai:barbearia-demo:v1";
const offerings = [
  {
    serviceId: 1,
    serviceName: "Corte",
    minutes: 30,
    price: 45,
    professionalId: 1,
    professionalName: "Alex",
  },
  {
    serviceId: 2,
    serviceName: "Corte e barba",
    minutes: 60,
    price: 70,
    professionalId: 1,
    professionalName: "Alex",
  },
];
const workday = (date: string) => new Date(date + "T12:00Z").getUTCDay() !== 0;
const localDate = (visit: Booking) =>
  businessDate(new Date(visit.startsAt), zoneId);
function offering(id: number) {
  const service = offerings.find((s) => s.serviceId === id);
  if (!service) throw new ApiError(404);
  return service;
}
function visit(
  id: number,
  serviceId: number,
  startsAt: string,
  status: string,
): Booking {
  const service = offering(serviceId);
  return {
    id,
    serviceId,
    professionalId: 1,
    startsAt,
    endsAt: new Date(
      Date.parse(startsAt) + service.minutes * 60000,
    ).toISOString(),
    bookedPrice: service.price,
    status,
  };
}
function seed(today: string) {
  const list: Booking[] = [];
  for (let i = 13; i >= 0; i--) {
    const date = addDays(today, -i);
    if (!workday(date)) continue;
    for (const [hour, service] of [
      [9, 1],
      [11, 2],
      [14, 1],
      [16, 2],
    ]) {
      if (hour === 16 && i % 2) continue;
      const start = new Date(
        date + "T" + String(hour).padStart(2, "0") + ":00:00-03:00",
      ).toISOString();
      const row = visit(
        list.length + 1,
        service,
        start,
        hour === 14 && i % 3 === 0 ? "no_show" : "completed",
      );
      if (Date.parse(row.endsAt) <= Date.now()) list.push(row);
    }
  }
  return list;
}
function slots(date: string, id: number, rows: Booking[]) {
  const length = offering(id).minutes;
  const output: Slot[] = [];
  if (!workday(date)) return output;
  const midnight = Date.parse(date + "T00:00:00-03:00");
  for (const [first, last] of [
    [9, 12],
    [13, 18],
  ]) {
    for (let t = first * 60; t + length <= last * 60; t += 15) {
      const start = midnight + t * 60000,
        end = start + length * 60000;
      if (
        start < Date.now() ||
        rows.some(
          (v) =>
            v.status !== "cancelled" &&
            Date.parse(v.startsAt) < end &&
            Date.parse(v.endsAt) > start,
        )
      )
        continue;
      output.push({
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
      });
    }
  }
  return output;
}
function report(rows: Booking[], from: string, to: string) {
  if (
    !from ||
    !to ||
    from > to ||
    Date.parse(to) - Date.parse(from) > 365 * 86400000
  )
    throw new ApiError(400);
  const days = [];
  let absent = 0,
    completed = 0,
    revenue = 0;
  const sales = offerings.map((o) => ({
    serviceId: o.serviceId,
    name: o.serviceName,
    count: 0,
    revenue: 0,
  }));
  const totals = new Map<string, number>();
  for (const v of rows) {
    const date = localDate(v);
    if (date < from || date > to) continue;
    if (v.status === "no_show") absent++;
    if (v.status !== "completed") continue;
    const service = sales.find((s) => s.serviceId === v.serviceId)!;
    service.count++;
    service.revenue += v.bookedPrice;
    completed++;
    revenue += v.bookedPrice;
    totals.set(date, (totals.get(date) ?? 0) + v.bookedPrice);
  }
  for (let i = 0; i <= 365; i++) {
    const date = addDays(from, i);
    if (date > to) break;
    days.push({ date, revenue: totals.get(date) ?? 0 });
  }
  return {
    revenue,
    completed,
    absent,
    absenceRate: absent
      ? Math.round((absent * 10000) / (completed + absent)) / 100
      : 0,
    days,
    services: sales.filter((s) => s.count).sort((a, b) => b.count - a.count),
  };
}
let memory: Booking[] | undefined;
function save(rows: Booking[]) {
  memory = rows;
  try {
    localStorage.setItem(key, JSON.stringify(rows));
  } catch {
    /* Private browsing may disable storage. */
  }
}
function load() {
  try {
    const value = localStorage.getItem(key);
    if (value) return JSON.parse(value) as Booking[];
  } catch {
    /* Keep the demo usable when browser storage is unavailable. */
  }
  const rows = memory ?? seed(businessDate(new Date(), zoneId));
  save(rows);
  return rows;
}
export function demoRequest(path: string, init?: RequestInit) {
  const { pathname, searchParams: q } = new URL(path, location.origin);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (pathname === "/api/auth/login") {
    const role =
      body.email === "dono@agendai.example"
        ? "owner"
        : body.email === "alex@agendai.example"
          ? "professional"
          : "customer";
    return { role, accessToken: role, refreshToken: "" };
  }
  const route = pathname.replace(/^\/api\/businesses\/barbearia-demo/, "");
  if (route === "/catalog")
    return { name: "Barbearia do Bairro", offerings, zoneId, showcase: true };
  const rows = load();
  const date = q.get("date") ?? "";
  if (route === "/availability")
    return {
      date,
      zoneId,
      slots: slots(date, Number(q.get("serviceId")), rows),
    };
  const role = new Headers(init?.headers)
    .get("Authorization")
    ?.replace("Bearer ", "");
  if (!role) throw new ApiError(401);
  if (route === "/appointments") {
    if (init?.method !== "POST") {
      const offset = Number(q.get("offset") ?? 0);
      return rows.slice(offset, offset + Number(q.get("limit") ?? 100));
    }
    if (role !== "customer") throw new ApiError(403);
    const v = visit(
      Math.max(0, ...rows.map((row) => row.id)) + 1,
      body.serviceId,
      body.startsAt,
      "scheduled",
    );
    if (
      !slots(localDate(v), v.serviceId, rows).some(
        (s) => s.start === v.startsAt,
      )
    )
      throw new ApiError(409);
    save([...rows, v]);
    return v;
  }
  if (role !== "professional" && role !== "owner") throw new ApiError(403);
  if (route === "/staff/agenda") {
    const offset = (new Date(date + "T12:00Z").getUTCDay() + 6) % 7;
    const week = q.get("week") === "true";
    const from = week ? addDays(date, -offset) : date,
      to = week ? addDays(from, 6) : date;
    const visits = rows
      .filter((v) => localDate(v) >= from && localDate(v) <= to)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((v) => ({
        ...v,
        service: offering(v.serviceId).serviceName,
        professional: "Alex",
        customer: "cliente@agendai.example",
      }));
    return { from, to, visits, cancellationNoticeMinutes: 120 };
  }
  if (route === "/staff/report" && role === "owner")
    return report(rows, q.get("from") ?? "", q.get("to") ?? "");
  const match = route.match(/^\/appointments\/(\d+)\/(cancel|status)$/);
  if (match) {
    const row = rows.find((r) => r.id === Number(match[1]));
    if (!row) throw new ApiError(404);
    const target = match[2] === "cancel" ? "cancelled" : body.status;
    const now = Date.now(),
      start = Date.parse(row.startsAt);
    if (
      !["confirmed", "scheduled"].includes(row.status) ||
      !(
        (target === "confirmed" && row.status === "scheduled" && now < start) ||
        (target === "cancelled" && now <= start - 7200000) ||
        (target === "no_show" && now >= start) ||
        (target === "completed" &&
          row.status === "confirmed" &&
          now >= Date.parse(row.endsAt))
      )
    )
      throw new ApiError(409);
    row.status = target;
    save(rows);
    return row;
  }
  throw new ApiError(404);
}
