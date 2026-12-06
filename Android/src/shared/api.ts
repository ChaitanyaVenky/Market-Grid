export type ApiClientConfig = {
  getBaseUrl: () => string;
  getApiKey?: () => string | null | undefined;
};

export function createApiClient(config: ApiClientConfig) {
  const buildHeaders = (json = false): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (json) headers["Content-Type"] = "application/json";
    const key = config.getApiKey?.();
    if (key) headers["x-api-key"] = key;
    return headers;
  };

  const url = (path: string) => `${config.getBaseUrl().replace(/\/+$/, "")}${path}`;

  return {
    async get<T>(path: string): Promise<T> {
      const res = await fetch(url(path), { headers: buildHeaders(false) });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      return res.json() as Promise<T>;
    },

    async post<T>(path: string, body: unknown): Promise<T> {
      const res = await fetch(url(path), {
        method: "POST",
        headers: buildHeaders(true),
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      return res.json() as Promise<T>;
    },

    async put<T>(path: string, body: unknown): Promise<T> {
      const res = await fetch(url(path), {
        method: "PUT",
        headers: buildHeaders(true),
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      return res.json() as Promise<T>;
    },

    async del(path: string): Promise<void> {
      const res = await fetch(url(path), {
        method: "DELETE",
        headers: buildHeaders(false),
      });
      if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);
    },
  };
}
