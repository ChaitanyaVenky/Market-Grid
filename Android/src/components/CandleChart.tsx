import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { TERMINAL_THEME, sma, ema, vwap, type Candle } from "../shared";

const C = TERMINAL_THEME.colors;

type Props = {
  candles: Candle[];
  showSma20?: boolean;
  showEma?: boolean;
  emaLength?: number;
  showVwap?: boolean;
  showVolumeProfile?: boolean;
  isIntraday?: boolean;
  height?: number;
  currencySymbol?: string;
};

/**
 * 100% offline, zero-CDN, HiDPI HTML5 Canvas candlestick chart with volume,
 * configurable EMA/SMA/VWAP overlays, 2-finger pinch-zoom, horizontal pan,
 * and interactive touch crosshair OHLC legend.
 */
export function CandleChart({
  candles,
  showSma20 = true,
  showEma = true,
  emaLength = 20,
  showVwap = false,
  showVolumeProfile = true,
  isIntraday = true,
  height = 290,
  currencySymbol = "₹",
}: Props) {
  const html = useMemo(() => {
    const all = candles.slice(-420);
    const smaData = showSma20 ? sma(all, 20) : [];
    const emaData = showEma ? ema(all, Math.max(2, emaLength)) : [];
    const vwapData = showVwap ? vwap(all) : [];

    const payload = JSON.stringify({
      candles: all,
      sma: smaData,
      ema: emaData,
      emaLen: emaLength,
      vwap: vwapData,
      vp: showVolumeProfile,
      intraday: isIntraday,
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
  #zoombar {
    position: absolute; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 3;
    display: flex; gap: 4px; background: rgba(14,18,27,0.88); border: 1px solid ${C.border};
    border-radius: 999px; padding: 2px 6px;
  }
  #zoombar button {
    background: transparent; border: 0; color: ${C.textSecondary}; font-size: 11px;
    font-family: monospace; padding: 2px 7px; border-radius: 999px;
  }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<div id="legend"></div>
<div id="zoombar">
  <button id="zout">−</button>
  <button id="zin">+</button>
  <button id="zrst">Reset</button>
</div>
<canvas id="c"></canvas>
<script>
(function() {
  const DATA = ${payload};
  const allCandles = DATA.candles || [];
  const canvas = document.getElementById('c');
  const legend = document.getElementById('legend');
  const ctx = canvas.getContext('2d');

  let visibleCount = Math.min(allCandles.length, 80);
  let endOffset = 0; // bars from right
  let priceStretch = 1.0;
  let hoverLocalIdx = null;

  const mapByTime = (arr) => {
    const m = new Map();
    for (const p of arr) m.set(p.time, p.value);
    return m;
  };
  const smaMap = mapByTime(DATA.sma);
  const emaMap = mapByTime(DATA.ema);
  const vwapMap = mapByTime(DATA.vwap);

  function getSlice() {
    const end = Math.max(10, allCandles.length - Math.round(endOffset));
    const start = Math.max(0, end - Math.round(visibleCount));
    return allCandles.slice(start, end);
  }

  function fmtDate(ts) {
    const d = new Date(ts * 1000);
    if (DATA.intraday) {
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }
  function fmtPrice(v) {
    if (v == null || !isFinite(v)) return '—';
    return DATA.ccy + (Math.abs(v) >= 1000 ? v.toFixed(1) : v.toFixed(2));
  }

  function updateLegend(candles, idx) {
    const c = candles[idx];
    if (!c) return;
    const isUp = c.close >= c.open;
    const col = isUp ? DATA.colors.up : DATA.colors.down;
    const ev = emaMap.get(c.time);
    const emaTxt = ev != null ? ' <span style="color:' + DATA.colors.blue + '">EMA' + DATA.emaLen + ' ' + fmtPrice(ev) + '</span>' : '';
    legend.innerHTML =
      '<span style="color:#94A3B8">' + fmtDate(c.time) + '</span> ' +
      'O <b style="color:' + col + '">' + fmtPrice(c.open) + '</b> ' +
      'H <b style="color:' + col + '">' + fmtPrice(c.high) + '</b> ' +
      'L <b style="color:' + col + '">' + fmtPrice(c.low) + '</b> ' +
      'C <b style="color:' + col + '">' + fmtPrice(c.close) + '</b>' + emaTxt;
  }

  function draw() {
    const candles = getSlice();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = DATA.colors.bg;
    ctx.fillRect(0, 0, W, H);
    if (!candles.length) return;

    const padL = 8, padR = 60, padT = 24, padB = 22;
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
    const midP = (minP + maxP) / 2;
    const halfSpan = (((maxP - minP) || 1) * 0.55) * priceStretch;
    minP = midP - halfSpan;
    maxP = midP + halfSpan;

    const xOf = (i) => padL + ((i + 0.5) / candles.length) * plotW;
    const yOf = (p) => padT + (1 - (p - minP) / (maxP - minP)) * priceH;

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

    ctx.textAlign = 'center';
    const stepIdx = Math.max(1, Math.floor(candles.length / 4));
    for (let i = 0; i < candles.length; i += stepIdx) {
      ctx.fillText(fmtDate(candles[i].time), xOf(i), H - 6);
    }

    const barW = Math.max(1.5, Math.min(12, (plotW / candles.length) * 0.66));
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const x = xOf(i);
      const isUp = c.close >= c.open;
      const col = isUp ? DATA.colors.up : DATA.colors.down;

      if (maxV > 0) {
        const vh = (c.volume / maxV) * volH;
        ctx.fillStyle = isUp ? 'rgba(16,185,129,0.22)' : 'rgba(239,68,68,0.22)';
        ctx.fillRect(x - barW / 2, volTop + (volH - vh), barW, vh);
      }

      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, yOf(c.high));
      ctx.lineTo(x, yOf(c.low));
      ctx.stroke();

      const yOpen = yOf(c.open);
      const yClose = yOf(c.close);
      const top = Math.min(yOpen, yClose);
      const bh = Math.max(1.2, Math.abs(yClose - yOpen));
      ctx.fillStyle = col;
      ctx.fillRect(x - barW / 2, top, barW, bh);
    }

    function drawOverlay(map, color) {
      if (!map.size) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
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

    // Visible-Range Volume Profile (VRVP) + POC line
    if (DATA.vp && candles.length >= 4 && maxP > minP) {
      const bins = 16;
      const step = (maxP - minP) / bins;
      const buyB = new Array(bins).fill(0);
      const sellB = new Array(bins).fill(0);
      for (const c of candles) {
        const typ = (c.high + c.low + c.close) / 3;
        const idx = Math.max(0, Math.min(bins - 1, Math.floor((typ - minP) / step)));
        const v = Math.max(0, c.volume || 0);
        const bs = c.close >= c.open ? 0.65 : 0.35;
        buyB[idx] += v * bs;
        sellB[idx] += v * (1 - bs);
      }
      let maxB = 1, pocIdx = 0;
      for (let i = 0; i < bins; i++) {
        const tot = buyB[i] + sellB[i];
        if (tot > maxB) { maxB = tot; pocIdx = i; }
      }
      const maxBarW = Math.min(72, plotW * 0.24);
      const rightEdge = W - padR;
      for (let i = 0; i < bins; i++) {
        const tot = buyB[i] + sellB[i];
        if (tot <= 0) continue;
        const pLo = minP + i * step;
        const pHi = pLo + step;
        const yTop = Math.min(yOf(pHi), yOf(pLo));
        const bh = Math.max(2, Math.abs(yOf(pLo) - yOf(pHi)) - 1);
        const tw = (tot / maxB) * maxBarW;
        const bw = (buyB[i] / tot) * tw;
        const sw = Math.max(0, tw - bw);
        ctx.fillStyle = i === pocIdx ? 'rgba(245,158,11,0.45)' : 'rgba(239,68,68,0.26)';
        ctx.fillRect(rightEdge - tw, yTop, sw, bh);
        ctx.fillStyle = i === pocIdx ? 'rgba(245,158,11,0.72)' : 'rgba(16,185,129,0.34)';
        ctx.fillRect(rightEdge - bw, yTop, bw, bh);
        if (i === pocIdx) {
          const yMid = yOf((pLo + pHi) / 2);
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = '#F59E0B';
          ctx.beginPath(); ctx.moveTo(padL, yMid); ctx.lineTo(rightEdge, yMid); ctx.stroke();
          ctx.restore();
        }
      }
    }

    const last = candles[candles.length - 1];
    if (last) {
      const yLast = yOf(last.close);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = last.close >= last.open ? DATA.colors.up : DATA.colors.down;
      ctx.beginPath(); ctx.moveTo(padL, yLast); ctx.lineTo(W - padR, yLast); ctx.stroke();
      ctx.restore();
    }

    if (hoverLocalIdx != null && hoverLocalIdx >= 0 && hoverLocalIdx < candles.length) {
      const c = candles[hoverLocalIdx];
      const cx = xOf(hoverLocalIdx);
      const cy = yOf(c.close);
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = 'rgba(20,184,166,0.75)';
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, H - padB); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, cy); ctx.lineTo(W - padR, cy); ctx.stroke();
      ctx.restore();
    }
    updateLegend(candles, hoverLocalIdx != null ? hoverLocalIdx : candles.length - 1);
  }

  let pinchDist = null;
  let dragStartX = null;
  let dragStartOffset = 0;
  let axisDragStartY = null;
  let axisStartStretch = 1.0;

  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDist = Math.hypot(dx, dy);
    } else if (e.touches.length === 1) {
      const tx = e.touches[0].clientX;
      if (tx > window.innerWidth - 62) {
        axisDragStartY = e.touches[0].clientY;
        axisStartStretch = priceStretch;
      } else {
        dragStartX = tx;
        dragStartOffset = endOffset;
        const candles = getSlice();
        const plotW = Math.max(1, window.innerWidth - 68);
        hoverLocalIdx = Math.max(0, Math.min(candles.length - 1, Math.floor(((tx - 8) / plotW) * candles.length)));
        draw();
      }
    }
  }, { passive: true });

  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinchDist) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const d = Math.hypot(dx, dy);
      if (d > 10) {
        const scale = pinchDist / d;
        visibleCount = Math.max(16, Math.min(allCandles.length, visibleCount * scale));
        pinchDist = d;
        draw();
      }
    } else if (e.touches.length === 1) {
      if (axisDragStartY !== null) {
        const dy = e.touches[0].clientY - axisDragStartY;
        priceStretch = Math.max(0.35, Math.min(3.0, axisStartStretch * (1 + dy / 180)));
        draw();
      } else if (dragStartX !== null) {
        const dx = e.touches[0].clientX - dragStartX;
        const barsPerPx = visibleCount / Math.max(1, window.innerWidth - 68);
        endOffset = Math.max(0, Math.min(Math.max(0, allCandles.length - 16), dragStartOffset + dx * barsPerPx));
        draw();
      }
    }
  }, { passive: true });

  canvas.addEventListener('touchend', () => {
    pinchDist = null;
    dragStartX = null;
    axisDragStartY = null;
    hoverLocalIdx = null;
    draw();
  }, { passive: true });

  document.getElementById('zin').onclick = () => { visibleCount = Math.max(16, visibleCount * 0.72); draw(); };
  document.getElementById('zout').onclick = () => { visibleCount = Math.min(allCandles.length, visibleCount * 1.35); draw(); };
  document.getElementById('zrst').onclick = () => { visibleCount = Math.min(allCandles.length, 80); endOffset = 0; priceStretch = 1.0; draw(); };

  window.addEventListener('resize', draw);
  draw();
})();
</script>
</body>
</html>`;
  }, [candles, showSma20, showEma, emaLength, showVwap, showVolumeProfile, isIntraday, currencySymbol]);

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
