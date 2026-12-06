import { describe, it, expect, vi, afterEach } from "vitest";
import { isIndianSymbol, activeIndiaProviderMode } from "./india.js";
import { indiaMarketScan, toTVExchange } from "./tradingview.js";

describe("India symbol detection & TradingView mapping", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.INDIA_DATA_PROVIDER;
  });

  it("identifies NSE, BSE, and Indian indices correctly", () => {
    expect(isIndianSymbol("RELIANCE.NS")).toBe(true);
    expect(isIndianSymbol("TCS.BO")).toBe(true);
    expect(isIndianSymbol("^NSEI")).toBe(true);
    expect(isIndianSymbol("^BSESN")).toBe(true);
    expect(isIndianSymbol("^INDIAVIX")).toBe(true);
    expect(isIndianSymbol("USDINR=X")).toBe(true);
    expect(isIndianSymbol("AAPL")).toBe(false);
    expect(isIndianSymbol("BTC")).toBe(false);
  });

  it("maps NSE and BSE exchanges properly for TradingView", () => {
    expect(toTVExchange("NSE", "RELIANCE.NS")).toBe("NSE");
    expect(toTVExchange("BSE", "TCS.BO")).toBe("BSE");
    expect(toTVExchange("NASDAQ", "AAPL")).toBe("NASDAQ");
  });

  it("defaults India provider mode to public and accepts truedata", () => {
    expect(activeIndiaProviderMode()).toBe("public");
    process.env.INDIA_DATA_PROVIDER = "truedata";
    expect(activeIndiaProviderMode()).toBe("truedata");
  });

  it("parses indiaMarketScan rows into .NS symbols with INR currency", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            {
              s: "NSE:RELIANCE",
              d: ["Reliance Industries Ltd", 2950.5, 1.45, 2e13, "Energy Minerals", 9100000, "NSE"],
            },
            {
              s: "NSE:TCS",
              d: ["Tata Consultancy Services", 4120.0, -0.35, 1.5e13, "Technology Services", 2300000, "NSE"],
            },
          ],
        }),
        { status: 200 }
      )
    );

    const rows = await indiaMarketScan(10);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      symbol: "RELIANCE.NS",
      name: "Reliance Industries Ltd",
      currency: "INR",
      exchange: "NSE",
      country: "India",
    });
  });
});
