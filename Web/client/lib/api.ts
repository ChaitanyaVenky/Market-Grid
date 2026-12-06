import {
  createApiClient,
  fmt as sharedFmt,
  fmtBig as sharedFmtBig,
  pctClass as sharedPctClass,
  fmtISTTime,
  currencyPrefix,
} from "@openterminal/shared";

export type {
  Quote,
  Candle,
  MarketRow,
  MacroData,
  RecapData,
  NewsItem,
  SearchResult,
  IntegrityStatus,
  EnabledMarkets,
  MarketRegion,
} from "@openterminal/shared";

const client = createApiClient({ getBaseUrl: () => "" });

export const apiGet = client.get;
export const apiPost = client.post;
export const apiDelete = client.del;

export const fmt = sharedFmt;
export const fmtBig = sharedFmtBig;
export const pctClass = sharedPctClass;
export { fmtISTTime, currencyPrefix };
