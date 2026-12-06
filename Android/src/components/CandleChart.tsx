import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { TERMINAL_THEME, sma, ema, vwap, type Candle } from "../shared";

const C = TERMINAL_THEME.colors;

type Props = {
  candles: Candle[];
  showSma20?: boolean;
  showEma50?: boolean;
  showVwap?: boolean;
  height?: number;
  currencySymbol?: string;
};

/**
 * 100% offline, zero-CDN, HiDPI HTML5 Canvas candlestick chart with volume,
 * SMA/EMA/VWAP overlays, and interactive touch crosshair OHLC legend.
 * Never depends on external scripts (unpkg/jsdelivr), so charts load instantly.
 */
export function CandleChart({
  candles,
  showSma20 = true,
  showEma50 = false,
  showVwap = false,
  height = 280,
  currencySymbol = "₹",
}: Props) {
  const html = useMemo(() => {
    const visible = candles.slice(-90);
    const smaData = showSma20 ? sma(candles, 20) : [];
    const emaData = showEma50 ? ema(candles, 50) : [];
    const vwapData = showVwap ? vwap(candles) : [];

    const payload = JSON.stringify({
      candles: visible,
      sma: smaData,
      ema: emaData,
      vwap: vwapData,
      ccy: currencySymbol,
      colors: {
        bg: C.panel,
        grid: "#161E2B",
        text: C.textSecondary,
        up: C.up,
        down: C.down,
        amber: C.amber,
        blue: C.accentBlue,
        purple: C.accentPurple,
        border: C.border,
      },
    });

    return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
  html, body { margin:0; padding:0; width:100%; height:100%; background:${C.panel}; overflow:hidden; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
  #legend {
    position: absolute; top: 6px; left: 10px; right: 64px; z-index: 2;
    font-size: 10px; color: ${C.textSecondary}; font-family: monospace;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none;
  }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<div id="legend"></div>
<canvas id="c"></canvas>
<script>
(function() {
  const DATA = ${payload};
  const candles = DATA.candles || [];
  const canvas = document.getElementById('c');
  const legend = document.getElementById('legend');
  const ctx = canvas.getContext('2d');
  let activeIdx = candles.length - 1;

  const mapByTime = (arr) => {
    const m = new Map();
    for (const p of arr) m.set(p.time, p.value);
    return m;
  };
  const smaMap = mapByTime(DATA.sma);
  const emaMap = mapByTime(DATA.ema);
  const vwapMap = mapByTime(DATA.vwap);

  function fmtDate(ts) {
    const d = new Date(ts * 1000);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }
  function fmtPrice(v) {
    if (v == null || !isFinite(v)) return '—';
    return DATA.ccy + (Math.abs(v) >= 1000 ? v.toFixed(1) : v.toFixed(2));
  }

  function updateLegend(idx) {
    const c = candles[idx];
    if (!c) return;
    const isUp = c.close >= c.open;
    const col = isUp ? DATA.colors.up : DATA.colors.down;
    legend.innerHTML =
      '<span style="color:#94A3B8">' + fmtDate(c.time) + '</span> ' +
      'O <b style="color:' + col + '">' + fmtPrice(c.open) + '</b> ' +
      'H <b style="color:' + col + '">' + fmtPrice(c.high) + '</b> ' +
      'L <b style="color:' + col + '">' + fmtPrice(c.low) + '</b> ' +
      'C <b style="color:' + col + '">' + fmtPrice(c.close) + '</b>';
  }

  function draw(hoverIdx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = DATA.colors.bg;
    ctx.fillRect(0, 0, W, H);
    if (!candles.length) return;

    const padL = 8, padR = 58, padT = 26, padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const priceH = plotH * 0.78;
    const volTop = padT + priceH + 8;
    const volH = plotH - priceH - 8;

    let minP = Infinity, maxP = -Infinity, maxV = 0;
    for (const c of candles) {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (c.volume > maxV) maxV = c.volume;
    }
    const rangeP = (maxP - minP) || 1;
    minP -= rangeP * 0.05;
    maxP += rangeP * 0.05;

    const xOf = (i) => padL + ((i + 0.5) / candles.length) * plotW;
    const yOf = (p) => padT + (1 - (p - minP) / (maxP - minP)) * priceH;

    // Horizontal grid & price labels
    ctx.strokeStyle = DATA.colors.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = DATA.colors.text;
    ctx.font = '10px monospace';
    ctx.textAlign = 'left';
    for (let g = 0; g <= 4; g++) {
      const y = padT + (g / 4) * priceH;
      const val = maxP - (g / 4) * (maxP - minP);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(fmtPrice(val), W - padR + 4, y + 3);
    }

    // X-axis date ticks
    ctx.textAlign = 'center';
    const stepIdx = Math.max(1, Math.floor(candles.length / 4));
    for (let i = 0; i < candles.length; i += stepIdx) {
      const x = xOf(i);
      ctx.fillText(fmtDate(candles[i].time), x, H - 6);
    }

    // Volume bars
    const barW = Math.max(1.5, Math.min(7, (plotW / candles.length) * 0.65));
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (!maxV || !c.volume) continue;
      const h = (c.volume / maxV) * volH;
      const x = xOf(i);
      ctx.fillStyle = c.close >= c.open ? 'rgba(0,208,156,0.28)' : 'rgba(255,77,94,0.28)';
      ctx.fillRect(x - barW / 2, volTop + volH - h, barW, h);
    }

    // Candlesticks
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const x = xOf(i);
      const isUp = c.close >= c.open;
      const col = isUp ? DATA.colors.up : DATA.colors.down;
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, yOf(c.high));
      ctx.lineTo(x, yOf(c.low));
      ctx.stroke();

      const yOpen = yOf(c.open);
      const yClose = yOf(c.close);
      const top = Math.min(yOpen, yClose);
      const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
      ctx.fillRect(x - barW / 2, top, barW, bodyH);
    }

    // Overlay lines (SMA, EMA, VWAP)
    function drawOverlay(map, color) {
      if (!map.size) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < candles.length; i++) {
        const v = map.get(candles[i].time);
        if (v == null || !isFinite(v)) continue;
        const x = xOf(i), y = yOf(v);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    drawOverlay(smaMap, DATA.colors.amber);
    drawOverlay(emaMap, DATA.colors.blue);
    drawOverlay(vwapMap, DATA.colors.purple);

    // Last price dashed line
    const last = candles[candles.length - 1];
    if (last) {
      const yLast = yOf(last.close);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = last.close >= last.open ? DATA.colors.up : DATA.colors.down;
      ctx.beginPath(); ctx.moveTo(padL, yLast); ctx.lineTo(W - padR, yLast); ctx.stroke();
      ctx.restore();
    }

    // Touch crosshair
    if (hoverIdx != null && hoverIdx >= 0 && hoverIdx < candles.length) {
      const c = candles[hoverIdx];
      const cx = xOf(hoverIdx);
      const cy = yOf(c.close);
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = 'rgba(245,166,35,0.65)';
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, H - padB); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, cy); ctx.lineTo(W - padR, cy); ctx.stroke();
      ctx.restore();
    }
    updateLegend(hoverIdx != null ? hoverIdx : candles.length - 1);
  }

  function idxFromX(clientX) {
    const padL = 8, padR = 58;
    const plotW = Math.max(1, window.innerWidth - padL - padR);
    const ratio = (clientX - padL) / plotW;
    return Math.max(0, Math.min(candles.length - 1, Math.floor(ratio * candles.length)));
  }

  canvas.addEventListener('touchstart', (e) => {
    if (e.touches[0]) { activeIdx = idxFromX(e.touches[0].clientX); draw(activeIdx); }
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches[0]) { activeIdx = idxFromX(e.touches[0].clientX); draw(activeIdx); }
  }, { passive: true });
  canvas.addEventListener('touchend', () => draw(null), { passive: true });

  window.addEventListener('resize', () => draw(null));
  draw(null);
})();
</script>
</body>
</html>`;
  }, [candles, showSma20, showEma50, showVwap, currencySymbol]);

  return (
    <View style={[styles.wrap, { height }]}>
      <WebView
        originWhitelist={["*"]}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
    backgroundColor: C.panel,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  webview: {
    flex: 1,
    backgroundColor: C.panel,
  },
});
