"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_TF_VISIBILITY,
  type IndicatorConfig,
  type IndicatorSource,
  type LinePattern,
  type SmoothingType,
} from "../../lib/proIndicators";

const SWATCHES = [
  "#14B8A6",
  "#38BDF8",
  "#F59E0B",
  "#A855F7",
  "#F43F5E",
  "#10B981",
  "#FB923C",
  "#F472B6",
  "#818CF8",
  "#FACC15",
];

const SOURCES: Array<{ value: IndicatorSource; label: string }> = [
  { value: "close", label: "Close" },
  { value: "open", label: "Open" },
  { value: "high", label: "High" },
  { value: "low", label: "Low" },
  { value: "hl2", label: "HL2 (H+L)/2" },
  { value: "hlc3", label: "HLC3 (H+L+C)/3" },
  { value: "ohlc4", label: "OHLC4" },
  { value: "volume", label: "Volume" },
];

const SMOOTHING_OPTIONS: SmoothingType[] = ["None", "SMA", "EMA", "RMA", "WMA"];
const LENGTH_PRESETS = [9, 14, 20, 21, 50, 100, 200];

export default function IndicatorSettingsModal({
  config,
  title,
  onSave,
  onReset,
  onAddDuplicateEma,
  onCreateAlert,
  onClose,
}: {
  config: IndicatorConfig;
  title: string;
  onSave: (next: IndicatorConfig) => void;
  onReset: () => void;
  onAddDuplicateEma?: (length: number, currentDraft: IndicatorConfig) => void;
  onCreateAlert?: (cfg: IndicatorConfig) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"inputs" | "style" | "visibility">("inputs");
  const [draft, setDraft] = useState<IndicatorConfig>({
    ...config,
    tfVisibility: config.tfVisibility ?? DEFAULT_TF_VISIBILITY,
  });

  useEffect(() => {
    setDraft({
      ...config,
      tfVisibility: config.tfVisibility ?? DEFAULT_TF_VISIBILITY,
    });
  }, [config.instanceId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const isMa = ["EMA", "SMA", "HMA"].includes(draft.baseType);
  const isBoll = draft.baseType === "BOLL";
  const isRsi = draft.baseType === "RSI";
  const isSuperTrend = draft.baseType === "SUPERTREND";
  const hasLength = isMa || isBoll || isRsi || isSuperTrend || ["CCI", "ATR", "MFI", "STOCH_RSI", "KELTNER", "DONCHIAN"].includes(draft.baseType);

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] rounded-2xl bg-[var(--panel)] border border-[var(--border-bright)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] bg-[var(--panel-2)]">
          <div>
            <div className="font-display font-bold text-[15px] text-[var(--text)] flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: draft.color }} />
              <span>{title} Settings</span>
            </div>
            <div className="text-[11px] text-[var(--text-dim)] mt-0.5">
              Customize inputs, plot styling &amp; timeframe visibility
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* 3 Tabs: Inputs · Style · Visibility */}
        <div className="flex border-b border-[var(--border)] px-4 pt-2 gap-1 bg-[var(--panel)]">
          {(["inputs", "style", "visibility"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-2 text-[12.5px] font-semibold capitalize border-b-2 transition-colors cursor-pointer ${
                tab === t
                  ? "border-[var(--amber)] text-[var(--amber)]"
                  : "border-transparent text-[var(--text-dim)] hover:text-[var(--text)]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-[12.5px]">
          {tab === "inputs" && (
            <>
              {hasLength && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-[var(--text)]">Length (Period)</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={draft.length}
                      onChange={(e) =>
                        setDraft({ ...draft, length: Math.max(1, Math.min(500, Number(e.target.value) || 1)) })
                      }
                      className="w-24 font-mono text-right"
                    />
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[11px] text-[var(--text-dim)] mr-1">Quick presets:</span>
                    {LENGTH_PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setDraft({ ...draft, length: p })}
                        className={`px-2 py-0.5 rounded-md font-mono text-[11px] border cursor-pointer ${
                          draft.length === p
                            ? "bg-[var(--amber-soft)] border-[var(--amber)] text-[var(--amber)] font-bold"
                            : "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(isMa || isBoll || isRsi) && (
                <div className="flex items-center justify-between gap-3">
                  <label className="font-semibold text-[var(--text)]">Source</label>
                  <select
                    value={draft.source}
                    onChange={(e) => setDraft({ ...draft, source: e.target.value as IndicatorSource })}
                    className="w-48"
                  >
                    {SOURCES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(isMa || isRsi) && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <label className="font-semibold text-[var(--text)]">Smoothing Method</label>
                    <select
                      value={draft.smoothing}
                      onChange={(e) => setDraft({ ...draft, smoothing: e.target.value as SmoothingType })}
                      className="w-48"
                    >
                      {SMOOTHING_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  {draft.smoothing !== "None" && (
                    <div className="flex items-center justify-between gap-3">
                      <label className="font-semibold text-[var(--text)]">Smoothing Length</label>
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={draft.smoothingLength}
                        onChange={(e) =>
                          setDraft({ ...draft, smoothingLength: Math.max(1, Number(e.target.value) || 14) })
                        }
                        className="w-24 font-mono text-right"
                      />
                    </div>
                  )}
                </>
              )}

              {isBoll && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <label className="font-semibold text-[var(--text)]">StdDev Multiplier</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0.2}
                      max={10}
                      value={draft.stdDev ?? 2}
                      onChange={(e) => setDraft({ ...draft, stdDev: Math.max(0.2, Number(e.target.value) || 2) })}
                      className="w-24 font-mono text-right"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <label className="font-semibold text-[var(--text)]">Basis Moving Average</label>
                    <select
                      value={draft.basisMa ?? "SMA"}
                      onChange={(e) =>
                        setDraft({ ...draft, basisMa: e.target.value as "SMA" | "EMA" | "RMA" | "WMA" })
                      }
                      className="w-48"
                    >
                      <option value="SMA">SMA</option>
                      <option value="EMA">EMA</option>
                      <option value="RMA">RMA</option>
                      <option value="WMA">WMA</option>
                    </select>
                  </div>
                </>
              )}

              {isSuperTrend && (
                <div className="flex items-center justify-between gap-3">
                  <label className="font-semibold text-[var(--text)]">ATR Multiplier</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    max={10}
                    value={draft.mult ?? 3}
                    onChange={(e) => setDraft({ ...draft, mult: Math.max(0.5, Number(e.target.value) || 3) })}
                    className="w-24 font-mono text-right"
                  />
                </div>
              )}

              {isRsi && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">Overbought Level</span>
                    <input
                      type="number"
                      value={draft.upperBand ?? 70}
                      onChange={(e) => setDraft({ ...draft, upperBand: Number(e.target.value) || 70 })}
                      className="w-full font-mono text-right"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[var(--text-secondary)]">Oversold Level</span>
                    <input
                      type="number"
                      value={draft.lowerBand ?? 30}
                      onChange={(e) => setDraft({ ...draft, lowerBand: Number(e.target.value) || 30 })}
                      className="w-full font-mono text-right"
                    />
                  </label>
                </div>
              )}

              {draft.baseType === "EMA" && onAddDuplicateEma && (
                <div className="p-3 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[12px] text-[var(--text)]">Need Multi-EMA Ribbon?</div>
                    <div className="text-[11px] text-[var(--text-dim)]">
                      Add another independent EMA line (e.g. 9, 21, 50, 200)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAddDuplicateEma(
                        draft.length === 20 ? 50 : draft.length === 50 ? 200 : 20,
                        draft
                      );
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--amber-soft)] text-[var(--amber)] border border-[var(--amber)]/40 font-semibold text-[11.5px] hover:bg-[var(--amber)] hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    + Add EMA
                  </button>
                </div>
              )}

              {onCreateAlert && (
                <div className="p-3 rounded-xl bg-[var(--panel-2)] border border-[var(--border)] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[12px] text-[var(--text)]">Intercept Notification</div>
                    <div className="text-[11px] text-[var(--text-dim)]">
                      Notify me when price touches or crosses this plot
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSave(draft);
                      onCreateAlert(draft);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--up-soft)] text-[var(--up)] border border-[var(--up)]/35 font-semibold text-[11.5px] cursor-pointer shrink-0"
                  >
                    + Set Alert
                  </button>
                </div>
              )}
            </>
          )}

          {tab === "style" && (
            <>
              <div className="space-y-2">
                <label className="font-semibold text-[var(--text)] block">Plot Color</label>
                <div className="flex items-center gap-2 flex-wrap">
                  {SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setDraft({ ...draft, color: hex })}
                      className={`w-7 h-7 rounded-lg border-2 transition-transform cursor-pointer ${
                        draft.color.toLowerCase() === hex.toLowerCase()
                          ? "border-white scale-110 shadow-md"
                          : "border-transparent opacity-80 hover:opacity-100"
                      }`}
                      style={{ background: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={draft.color.startsWith("#") ? draft.color : "#14b8a6"}
                    onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                    className="w-8 h-8 rounded cursor-pointer !p-0.5 bg-[var(--panel-2)] border border-[var(--border)]"
                    title="Custom color"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="font-semibold text-[var(--text)]">Line Width</label>
                <div className="inline-flex p-0.5 rounded-lg bg-[var(--panel-2)] border border-[var(--border)]">
                  {([1, 2, 3, 4] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setDraft({ ...draft, lineWidth: w })}
                      className={`px-3 py-1 rounded-md font-mono text-[11.5px] cursor-pointer ${
                        draft.lineWidth === w
                          ? "bg-[var(--amber)] text-white font-bold"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {w}px
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="font-semibold text-[var(--text)]">Line Pattern</label>
                <div className="inline-flex p-0.5 rounded-lg bg-[var(--panel-2)] border border-[var(--border)]">
                  {(["solid", "dashed", "dotted"] as LinePattern[]).map((pat) => (
                    <button
                      key={pat}
                      type="button"
                      onClick={() => setDraft({ ...draft, lineStyle: pat })}
                      className={`px-3 py-1 rounded-md text-[11.5px] capitalize cursor-pointer ${
                        draft.lineStyle === pat
                          ? "bg-[var(--amber)] text-white font-semibold"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {pat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-[var(--text)]">Opacity</label>
                  <span className="font-mono text-[11.5px] text-[var(--amber)]">{draft.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={draft.opacity}
                  onChange={(e) => setDraft({ ...draft, opacity: Number(e.target.value) })}
                  className="w-full accent-[var(--amber)] cursor-pointer"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-[var(--panel-2)] cursor-pointer">
                  <span className="text-[var(--text)]">Show Last Value on Price Scale</span>
                  <input
                    type="checkbox"
                    checked={draft.showLastValue}
                    onChange={(e) => setDraft({ ...draft, showLastValue: e.target.checked })}
                    className="accent-[var(--amber)] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between py-1.5 px-3 rounded-xl bg-[var(--panel-2)] cursor-pointer">
                  <span className="text-[var(--text)]">Show Horizontal Price Line</span>
                  <input
                    type="checkbox"
                    checked={draft.showPriceLine}
                    onChange={(e) => setDraft({ ...draft, showPriceLine: e.target.checked })}
                    className="accent-[var(--amber)] w-4 h-4"
                  />
                </label>
              </div>
            </>
          )}

          {tab === "visibility" && (
            <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[var(--text)]">Plot Offset (in bars)</div>
                  <div className="text-[11px] text-[var(--text-dim)]">Shifts visual plot right (+) or left (−)</div>
                </div>
                <input
                  type="number"
                  min={-50}
                  max={50}
                  value={draft.offset}
                  onChange={(e) =>
                    setDraft({ ...draft, offset: Math.max(-50, Math.min(50, Number(e.target.value) || 0)) })
                  }
                  className="w-24 font-mono text-right"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="font-semibold text-[var(--text)]">Decimal Precision</label>
                <select
                  value={String(draft.precision)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      precision: e.target.value === "auto" ? "auto" : Number(e.target.value),
                    })
                  }
                  className="w-40"
                >
                  <option value="auto">Automatic</option>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((d) => (
                    <option key={d} value={d}>
                      {d} decimals
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between py-2 px-3 rounded-xl bg-[var(--panel-2)] cursor-pointer">
                <span className="text-[var(--text)] font-medium">Show Values in Chart Legend</span>
                <input
                  type="checkbox"
                  checked={draft.showInLegend}
                  onChange={(e) => setDraft({ ...draft, showInLegend: e.target.checked })}
                  className="accent-[var(--amber)] w-4 h-4"
                />
              </label>

              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                  Show on Intervals
                </div>
                {(
                  [
                    ["seconds", "Seconds (1s)"],
                    ["minutes", "Minutes (1m – 45m)"],
                    ["hours", "Hours (1h – 4h)"],
                    ["days", "Days (1D)"],
                    ["weeksMonths", "Weeks & Months (1W / 1M)"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between py-1.5 px-3 rounded-lg hover:bg-[var(--panel-2)] cursor-pointer"
                  >
                    <span className="text-[var(--text-secondary)]">{label}</span>
                    <input
                      type="checkbox"
                      checked={draft.tfVisibility[key]}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          tfVisibility: { ...draft.tfVisibility, [key]: e.target.checked },
                        })
                      }
                      className="accent-[var(--amber)] w-4 h-4"
                    />
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--border)] bg-[var(--panel-2)]">
          <button
            type="button"
            onClick={onReset}
            className="text-[12px] text-[var(--text-dim)] hover:text-[var(--down)] font-medium cursor-pointer"
          >
            Reset Defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl bg-[var(--panel)] border border-[var(--border)] text-[12px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="px-4 py-1.5 rounded-xl bg-[var(--amber)] hover:bg-[var(--amber-hover)] text-white text-[12px] font-semibold cursor-pointer"
            >
              Apply
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
