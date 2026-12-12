import {
  ApiError,
  endpoint,
  post,
  request,
  type Session,
  dateLabel,
} from "./api";
export type StaffApi = ReturnType<typeof staffApi>;
export function staffApi(slug: string, initial: Session, expire: () => void) {
  let session = initial,
    refresh: Promise<Session> | undefined;
  const url = endpoint(slug);
  return async function call<T>(
    path: string,
    method = "GET",
    body?: unknown,
  ): Promise<T> {
    const send = (token: string) =>
      request<T>(url + path, {
        method,
        body: JSON.stringify(body),
        headers: {
          Authorization: "Bearer " + token,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
      });
    const token = session.accessToken;
    try {
      return await send(token);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) throw e;
      if (token === session.accessToken) {
        refresh ??= post<Session>("/api/auth/refresh", {
          refreshToken: session.refreshToken,
        }).finally(() => {
          refresh = undefined;
        });
        try {
          session = await refresh;
        } catch (error) {
          expire();
          throw error;
        }
      }
      return send(session.accessToken);
    }
  };
}
export const shortDate = (date: string) =>
  dateLabel(date, { day: "2-digit", month: "2-digit" });
export type PanelProps = { api: StaffApi; today: string; zone: string };
export function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.status === 404)
      return "Sua conta não tem acesso a este painel.";
    if (error.status === 400)
      return "Confira os campos e os intervalos informados.";
  }
  return "Não foi possível acessar os dados. Verifique a conexão.";
}
