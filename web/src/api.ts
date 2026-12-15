export type Offering = {
  serviceId: number;
  serviceName: string;
  minutes: number;
  price: number;
  professionalId: number;
  professionalName: string;
};
export type Catalog = {
  name: string;
  zoneId: string;
  offerings: Offering[];
  showcase?: boolean;
};
export type Slot = { start: string; end: string };
export type Availability = { date: string; zoneId: string; slots: Slot[] };
export type Session = {
  accessToken: string;
  refreshToken: string;
  role: string;
};
export type Booking = {
  id: number;
  professionalId: number;
  serviceId: number;
  startsAt: string;
  endsAt: string;
  bookedPrice: number;
  status: string;
};
export type Receipt = {
  id: number;
  business: string;
  service: string;
  professional: string;
  start: string;
  end: string;
  price: number;
  zone: string;
};
export class ApiError extends Error {
  status: number;
  constructor(status: number) {
    super("Falha na requisição");
    this.status = status;
  }
}
const pages = import.meta.env?.MODE === "pages";
const apiOrigin = pages ? import.meta.env.VITE_API_ORIGIN || "" : "";
if (apiOrigin && !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(apiOrigin))
  throw new Error("Origem inválida para a API da demonstração.");
export const sharedDemoAvailable = Boolean(apiOrigin);
const params = pages ? new URLSearchParams(location.search) : null;
// Never change storage during a booking or send local reservations to the server.
export const remoteDemo =
  sharedDemoAvailable &&
  params?.get("online") === "1" &&
  params.get("local") !== "1";
export const localDemo = pages && !remoteDemo;

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
  if (localDemo) {
    const { demoRequest } = await import("./pages");
    return demoRequest(url, init) as T;
  }
  const response = await fetch(apiOrigin + url, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.json();
}
export const endpoint = (slug: string) =>
  "/api/businesses/" + encodeURIComponent(slug);
export function post<T>(url: string, body: unknown, token?: string) {
  return request<T>(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
}
export const money = (price: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    price,
  );
export function clockTime(instant: string, zone: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(instant));
}
export function businessDate(instant: Date, zone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}
export function addDays(date: string, days: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function dateLabel(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("pt-BR", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(date + "T12:00:00Z"));
}
export const cleanName = (name: string) => name.replace(/\s*\(demo\)$/i, "");
