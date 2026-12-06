import { describe, it, expect } from "vitest";
import { parseNSEBhavcopyCsv, computeDriftPercent } from "./integrity.js";

describe("NSE Bhavcopy CSV parser", () => {
  it("parses UDiFF Bhavcopy format and keeps EQ series only", () => {
    const csv = [
      "TradDt,TckrSymb,SctySrs,OpnPric,HghPric,LwPric,ClsPric,PrvsClsgPric,TtlTradgVol",
      "2026-12-02,RELIANCE,EQ,2940.0,2985.5,2925.0,2972.4,2935.0,8123456",
      "2026-12-02,RELIANCE,BE,2940.0,2950.0,2930.0,2945.0,2935.0,1000",
      "2026-12-02,TCS,EQ,4110.0,4150.0,4090.0,4135.25,4102.0,2450112",
    ].join("\n");

    const map = parseNSEBhavcopyCsv(csv);
    expect(map.size).toBe(2);
    expect(map.get("RELIANCE.NS")).toMatchObject({
      symbol: "RELIANCE.NS",
      series: "EQ",
      close: 2972.4,
      prevClose: 2935.0,
      volume: 8123456,
    });
    expect(map.get("TCS.NS")?.close).toBe(4135.25);
  });

  it("parses legacy NSE Bhavcopy format", () => {
    const csv = [
      "SYMBOL,SERIES,OPEN,HIGH,LOW,CLOSE,PREVCLOSE,TOTTRDQTY,TIMESTAMP",
      "INFY,EQ,1850,1880,1840,1872.5,1845,5100000,02-DEC-2026",
    ].join("\n");

    const map = parseNSEBhavcopyCsv(csv);
    expect(map.get("INFY.NS")?.close).toBe(1872.5);
    expect(map.get("INFY.NS")?.tradeDate).toBe("02-DEC-2026");
  });
});

describe("computeDriftPercent", () => {
  it("computes accurate percentage drift between two prices", () => {
    expect(computeDriftPercent(100.25, 100)).toBe(0.25);
    expect(computeDriftPercent(99.5, 100)).toBe(0.5);
    expect(computeDriftPercent(null, 100)).toBeNull();
    expect(computeDriftPercent(100, 0)).toBeNull();
  });
});
