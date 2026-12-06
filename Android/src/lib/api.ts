import { createApiClient } from "../shared";
import { useMobileTerminal } from "../store/terminal";

const client = createApiClient({
  getBaseUrl: () => useMobileTerminal.getState().apiBaseUrl,
  getApiKey: () => useMobileTerminal.getState().apiKey || undefined,
});

export const apiGet = client.get;
export const apiPost = client.post;
export const apiPut = client.put;
export const apiDelete = client.del;
