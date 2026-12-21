import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { TERMINAL_THEME, fmt, type Quote } from "../shared";
import { FONTS } from "../lib/fonts";

const C = TERMINAL_THEME.colors;

export function Card({
  children,
  style,
  padded = true,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  padded?: boolean;
}) {
  return <View style={[styles.card, padded && styles.cardPad, style]}>{children}</View>;
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSub}>{subtitle}</Text> : null}
      </View>
      {right ? <View>{right}</View> : null}
    </View>
  );
}

export function TerminalPanel({
  title,
  subtitle,
  right,
  children,
  style,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[{ marginBottom: 18 }, style]}>
      <SectionHeader title={title} subtitle={subtitle} right={right} />
      <Card>{children}</Card>
    </View>
  );
}

export function SegmentControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ key: T; label: string }>;
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View style={styles.segmentTrack}>
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            style={[styles.segmentItem, active && styles.segmentItemActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TickerAvatar({
  symbol,
  accent = C.amber,
}: {
  symbol: string;
  accent?: string;
}) {
  const clean = symbol.replace(/^\^/, "").replace(/\.(NS|BO)$/i, "");
  const initials = clean.slice(0, 2).toUpperCase();
  return (
    <View style={[styles.avatar, { borderColor: `${accent}44`, backgroundColor: `${accent}16` }]}>
      <Text style={[styles.avatarText, { color: accent }]}>{initials}</Text>
    </View>
  );
}

export function FlashText({
  value,
  color = C.text,
  style,
  children,
}: {
  value: number | null | undefined;
  color?: string;
  style?: any;
  children: React.ReactNode;
}) {
  const prev = useRef(value);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (prev.current !== value && prev.current !== undefined) {
      anim.setValue(1);
      Animated.timing(anim, {
        toValue: 0,
        duration: 420,
        useNativeDriver: false,
      }).start();
    }
    prev.current = value;
  }, [value, anim]);

  const backgroundColor = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgba(245,176,65,0)", "rgba(245,176,65,0.22)"],
  });

  return (
    <Animated.View style={{ backgroundColor, borderRadius: 4 }}>
      <Text style={[styles.mono, { color, fontVariant: ["tabular-nums"] }, style]}>
        {children}
      </Text>
    </Animated.View>
  );
}

export function ChangePill({
  value,
  compact = false,
}: {
  value: number | null | undefined;
  compact?: boolean;
}) {
  const valid = value !== null && value !== undefined && isFinite(value);
  const isUp = valid && value >= 0;
  const bg = !valid ? C.panelElevated : isUp ? C.upSoft : C.downSoft;
  const fg = !valid ? C.textDim : isUp ? C.up : C.down;

  return (
    <View style={[styles.pill, { backgroundColor: bg }, compact && styles.pillCompact]}>
      <Text style={[styles.pillText, { color: fg, fontVariant: ["tabular-nums"] }]}>
        {valid ? `${isUp ? "+" : ""}${fmt(value)}%` : "—"}
      </Text>
    </View>
  );
}

export function IndexHeroCard({
  label,
  price,
  changePercent,
  currency,
  onPress,
}: {
  label: string;
  price: number | null;
  changePercent: number | null;
  currency?: string | null;
  onPress: () => void;
}) {
  const valid = changePercent !== null && isFinite(changePercent);
  const isUp = valid && changePercent >= 0;
  const topAccent = !valid ? C.border : isUp ? C.up : C.down;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}>
      <View style={[styles.heroTopSheen, { backgroundColor: `${topAccent}55` }]} />
      <View style={styles.heroHeaderRow}>
        <Text style={styles.heroLabel} numberOfLines={1}>
          {label}
        </Text>
        <View style={[styles.heroTrendBadge, { backgroundColor: !valid ? C.panelElevated : isUp ? C.upSoft : C.downSoft }]}>
          <Ionicons
            name={!valid ? "remove" : isUp ? "trending-up" : "trending-down"}
            size={13}
            color={!valid ? C.textDim : isUp ? C.up : C.down}
          />
        </View>
      </View>
      <FlashText value={price} style={styles.heroPrice}>
        {fmt(price, 2, currency)}
      </FlashText>
      <View style={{ marginTop: 10, alignSelf: "flex-start" }}>
        <ChangePill value={changePercent} compact />
      </View>
    </Pressable>
  );
}

export function ProvenanceBadge({ quote }: { quote: Quote }) {
  const label =
    quote.feedType === "live"
      ? "Live Feed"
      : quote.feedType === "eod"
      ? "Official Close"
      : quote.feedType === "delayed"
      ? "15m Delayed"
      : "Indicative";

  const color =
    quote.feedType === "live" ? C.up : quote.feedType === "delayed" ? C.amber : C.textSecondary;

  return (
    <View style={styles.badge}>
      <Ionicons name="shield-checkmark" size={12} color={color} />
      <Text style={styles.badgeText}>
        {quote.exchange ?? "NSE"} · {label}
        {quote.exchangeTime ? ` · ${quote.exchangeTime}` : ""}
      </Text>
    </View>
  );
}

export function TermButton({
  label,
  active,
  variant = "default",
  icon,
  onPress,
}: {
  label: string;
  active?: boolean;
  variant?: "default" | "primary" | "ghost";
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  if (variant === "primary") {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
      >
        {icon ? <Ionicons name={icon} size={15} color="#06080C" /> : null}
        <Text style={styles.primaryBtnText}>{label}</Text>
      </Pressable>
    );
  }
  if (variant === "ghost") {
    return (
      <Pressable onPress={onPress} style={styles.ghostBtn}>
        {icon ? <Ionicons name={icon} size={14} color={C.amber} /> : null}
        <Text style={styles.ghostBtnText}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.btn,
        active && { borderColor: C.amber, backgroundColor: C.amberSoft },
      ]}
    >
      {icon ? <Ionicons name={icon} size={13} color={active ? C.amber : C.textSecondary} /> : null}
      <Text style={[styles.btnText, active && { color: C.amber }]}>{label}</Text>
    </Pressable>
  );
}

export function SettingsRow({
  icon,
  iconColor = C.amber,
  title,
  subtitle,
  right,
  onPress,
  isLast = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  isLast?: boolean;
}) {
  const rowContent = (
    <>
      <View style={[styles.settingsIconBox, { backgroundColor: `${iconColor}1A` }]}>
        <Ionicons name={icon} size={17} color={iconColor} />
      </View>
      <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
        <Text style={styles.settingsTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.settingsSub}>{subtitle}</Text> : null}
      </View>
      {right !== undefined ? (
        right
      ) : onPress ? (
        <Ionicons name="chevron-forward" size={16} color={C.textDim} />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.settingsRow,
          !isLast && styles.settingsDivider,
          pressed && { backgroundColor: C.rowHover },
        ]}
      >
        {rowContent}
      </Pressable>
    );
  }

  return (
    <View style={[styles.settingsRow, !isLast && styles.settingsDivider]}>
      {rowContent}
    </View>
  );
}

export function pctColor(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(n)) return C.textDim;
  return n >= 0 ? C.up : C.down;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    overflow: "hidden",
  },
  cardPad: {
    padding: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontFamily: FONTS.semibold,
    color: C.text,
    fontSize: 15,
    letterSpacing: -0.2,
  },
  sectionSub: {
    fontFamily: FONTS.regular,
    color: C.textDim,
    fontSize: 11,
    marginTop: 2,
  },
  segmentTrack: {
    flexDirection: "row",
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentItemActive: {
    backgroundColor: C.amber,
  },
  segmentText: {
    fontFamily: FONTS.medium,
    color: C.textSecondary,
    fontSize: 12,
  },
  segmentTextActive: {
    fontFamily: FONTS.bold,
    color: "#080B12",
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  avatarText: {
    fontFamily: FONTS.monoBold,
    fontSize: 12,
  },
  mono: {
    fontFamily: FONTS.mono,
    fontSize: 13,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    minWidth: 68,
    alignItems: "center",
  },
  pillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    minWidth: 58,
    borderRadius: 999,
  },
  pillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
  },
  heroCard: {
    width: 158,
    backgroundColor: C.panel,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    padding: 14,
    marginRight: 10,
    overflow: "hidden",
  },
  heroTopSheen: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 2,
  },
  heroTrendBadge: {
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.85,
  },
  heroHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  heroLabel: {
    fontFamily: FONTS.medium,
    color: C.textSecondary,
    fontSize: 12,
    flex: 1,
    marginRight: 4,
  },
  heroPrice: {
    fontFamily: FONTS.monoBold,
    color: C.text,
    fontSize: 16,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 6,
  },
  badgeText: {
    fontFamily: FONTS.medium,
    fontSize: 10,
    color: C.textSecondary,
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: C.panelElevated,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  btnText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: C.textSecondary,
  },
  ghostBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  ghostBtnText: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    color: C.amber,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: C.amber,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: "#06080C",
  },
  settingsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  settingsDivider: {
    borderBottomWidth: 1,
    borderColor: C.rowDivider,
  },
  settingsIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  settingsTitle: {
    fontFamily: FONTS.medium,
    color: C.text,
    fontSize: 14,
  },
  settingsSub: {
    fontFamily: FONTS.regular,
    color: C.textDim,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 16,
  },
});
