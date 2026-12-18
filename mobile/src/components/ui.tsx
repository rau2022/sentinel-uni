// Componentes visuales con el tema de consola CRT (el mismo de la web).
import { useEffect, useRef, type ReactNode } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Animated, Pressable, StyleSheet, Text as RNText, TextInput, View,
  type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { colors, fonts, glow, severityColor } from '../lib/theme';

/** Texto con la fuente del tema. Las negritas usan IBM Plex Mono SemiBold (las fuentes propias no simulan peso). */
export function Text({ style, ...props }: TextProps) {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const bold = flat.fontWeight !== undefined && Number(flat.fontWeight === 'bold' ? 700 : flat.fontWeight) >= 600;
  const { fontWeight: _w, ...rest } = flat;
  return <RNText {...props} style={[{ color: colors.ink, fontFamily: bold ? fonts.monoBold : fonts.mono }, bold ? rest : flat, flat.fontFamily ? { fontFamily: flat.fontFamily } : null]} />;
}

/** Cursor de bloque parpadeante (se apaga con "reducir movimiento" del sistema). */
export function Cursor({ size = 22 }: { size?: number }) {
  const op = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(op, { toValue: 0, duration: 1, delay: 520, useNativeDriver: true }),
      Animated.timing(op, { toValue: 1, duration: 1, delay: 520, useNativeDriver: true }),
    ]));
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => { if (!reduce) loop.start(); });
    return () => loop.stop();
  }, [op]);
  return <Animated.View style={[{ width: size * 0.45, height: size * 0.8, backgroundColor: colors.accent, marginLeft: 4, opacity: op }, glow()]} />;
}

/** Marca ">_ sentineluni" con cursor. */
export function Brand({ size = 34 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityLabel="SentinelUNI">
      <Text style={{ fontFamily: fonts.crt, fontSize: size, color: colors.accentDim, marginRight: 8 }}>&gt;_</Text>
      <Text style={[{ fontFamily: fonts.crt, fontSize: size, color: colors.accent, textShadowColor: 'rgba(61,255,148,.6)', textShadowRadius: 8 }]}>sentineluni</Text>
      <Cursor size={size} />
    </View>
  );
}

/** Panel de terminal con esquinas marcadas. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[s.card, style]}>
      <View style={[s.corner, { top: -1, left: -1, borderRightWidth: 0, borderBottomWidth: 0 }]} />
      <View style={[s.corner, { bottom: -1, right: -1, borderLeftWidth: 0, borderTopWidth: 0 }]} />
      {children}
    </View>
  );
}

export function Badge({ label, color }: { label: string; color?: string }) {
  const c = color ?? severityColor(label);
  const crit = label === 'Crítica';
  return (
    <View style={[s.badge, { borderColor: c }, crit && { backgroundColor: 'rgba(255,61,113,.12)' }]}>
      <Text style={[s.badgeText, { color: c }]}>{label}</Text>
    </View>
  );
}

export function Button({ title, onPress, busy, kind = 'primary', disabled }: {
  title: string; onPress: () => void; busy?: boolean; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean;
}) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={busy || disabled}
      style={({ pressed }) => [
        s.button,
        primary ? [s.buttonPrimary, glow()] : s.buttonGhost,
        kind === 'danger' && { borderColor: colors.crit },
        (pressed || busy || disabled) && { opacity: 0.6 },
      ]}
    >
      {busy ? <ActivityIndicator color={primary ? colors.onAccent : colors.accent} />
        : <Text style={[s.buttonText, { color: primary ? colors.onAccent : kind === 'danger' ? colors.crit : colors.accent }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#3f6b55" selectionColor={colors.accent} cursorColor={colors.accent}
        style={[s.input, props.multiline && { minHeight: 90, textAlignVertical: 'top' }]} {...props} />
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }}
      style={[s.chip, selected && { borderColor: colors.accent, backgroundColor: 'rgba(61,255,148,.1)' }]}>
      <Text style={{ color: selected ? colors.accent : colors.ink, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export const ErrorText = ({ text }: { text: string }) => (text ? <Text style={s.error}>! {text}</Text> : null);
export const Muted = ({ children }: { children: ReactNode }) => <Text style={s.muted}>{children}</Text>;
export const Title = ({ children }: { children: ReactNode }) => <Text style={s.title}>{children}</Text>;
/** Encabezado de sección con prompt "> " como en la web. */
export const Heading = ({ children }: { children: ReactNode }) => (
  <Text style={s.heading}><Text style={{ color: colors.accentDim, fontFamily: fonts.monoBold }}>&gt; </Text>{children}</Text>
);

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  card: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 2, padding: 14, gap: 8 },
  corner: { position: 'absolute', width: 10, height: 10, borderWidth: 1, borderColor: colors.accentDim },
  badge: { borderWidth: 1, borderRadius: 2, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '600' },
  button: { borderRadius: 2, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', borderWidth: 1 },
  buttonPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  buttonGhost: { backgroundColor: 'transparent', borderColor: colors.lineHi },
  buttonText: { fontWeight: '600', fontSize: 15 },
  label: { color: colors.muted, fontSize: 13 },
  input: { backgroundColor: '#020a06', color: colors.ink, borderColor: colors.line, borderWidth: 1, borderRadius: 2, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, fontFamily: fonts.mono },
  chip: { borderWidth: 1, borderColor: colors.line, borderRadius: 2, paddingHorizontal: 12, paddingVertical: 6 },
  error: { color: colors.crit, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 13 },
  title: { color: '#e8fff1', fontSize: 15, fontWeight: '600' },
  heading: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  mono: { fontFamily: fonts.mono, color: colors.muted, fontSize: 12 },
});
