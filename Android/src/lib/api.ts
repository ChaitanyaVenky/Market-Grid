import { standaloneRequest } from "./standaloneEngine";

export function apiGet<T>(path: string): Promise<T> {
  return standaloneRequest<T>("GET", path);
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
  return standaloneRequest<T>("POST", path, body);
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return standaloneRequest<T>("PUT", path, body);
}

export function apiDelete<T = void>(path: string): Promise<T> {
  return standaloneRequest<T>("DELETE", path);
}
