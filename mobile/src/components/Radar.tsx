// Radar de amenazas (igual que en la web): cada incidente abierto es un punto; más cerca del
// centro = más grave. El haz gira y los Críticos laten. Usa los datos reales de la lista.
import { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import type { Incident } from '../lib/types';
import { colors, severityColor } from '../lib/theme';
import { Text } from './ui';

const RING: Record<string, number> = { 'Crítica': 0.28, Alta: 0.48, Media: 0.66, Baja: 0.84, Info: 0.84, Pendiente: 0.94 };
const LEGEND = [['Crítica', colors.crit], ['Alta', colors.high], ['Media', colors.med], ['Baja', colors.low]] as const;

/** Ángulo estable por incidente (hash del ID): el punto no salta entre actualizaciones. */
function angleOf(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 3600) / 3600 * Math.PI * 2;
}

/** Sector circular (cuña) para el haz. */
function wedge(cx: number, cy: number, r: number, a0: number, a1: number) {
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  return `M${cx},${cy} L${x0},${y0} A${r},${r} 0 0,1 ${x1},${y1} Z`;
}

function Pulse({ x, y }: { x: number; y: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => { if (!reduce) loop.start(); });
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute', left: x - 10, top: y - 10, width: 20, height: 20, borderRadius: 10, borderWidth: 1.2, borderColor: colors.crit,
      opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
      transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2] }) }],
    }} />
  );
}

export function Radar({ incidents, size = 220 }: { incidents: Incident[]; size?: number }) {
  const open = useMemo(() => incidents.filter((i) => i.status !== 'Resuelto'), [incidents]);
  const c = size / 2, R = size / 2 - 4;
  const blips = open.map((i) => {
    const a = angleOf(i.id), r = R * (RING[i.severity] ?? 0.9);
    return { id: i.id, x: c + r * Math.cos(a), y: c + r * Math.sin(a), color: severityColor(i.severity), crit: i.severity === 'Crítica' };
  });

  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: true }));
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => { if (!reduce) loop.start(); });
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const counts = LEGEND.map(([s, col]) => ({ s, col, n: open.filter((i) => i.severity === s).length }));
  const summary = `${open.length} incidentes abiertos: ` + counts.map((x) => `${x.n} ${x.s}`).join(', ');

  return (
    <View style={{ alignItems: 'center', gap: 10 }} accessible accessibilityLabel={summary}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          {[0.28, 0.48, 0.66, 0.84, 1].map((k) => <Circle key={k} cx={c} cy={c} r={R * k} stroke="rgba(61,255,148,.18)" strokeWidth={1} fill="none" />)}
          <Line x1={c - R} y1={c} x2={c + R} y2={c} stroke="rgba(61,255,148,.18)" />
          <Line x1={c} y1={c - R} x2={c} y2={c + R} stroke="rgba(61,255,148,.18)" />
          {blips.map((b) => <Circle key={`g${b.id}`} cx={b.x} cy={b.y} r={b.crit ? 8 : 6.5} fill={b.color} opacity={0.18} />)}
          {blips.map((b) => <Circle key={b.id} cx={b.x} cy={b.y} r={b.crit ? 4.5 : 3.5} fill={b.color} />)}
          <Circle cx={c} cy={c} r={2} fill={colors.accent} />
        </Svg>
        {/* Haz giratorio (capa aparte: gira con el driver nativo, sin redibujar el SVG) */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, transform: [{ rotate }] }}>
          <Svg width={size} height={size}>
            {Array.from({ length: 18 }, (_, i) => (
              <Path key={i} d={wedge(c, c, R, -Math.PI / 2 - (i + 1) * 0.045, -Math.PI / 2 - i * 0.045)} fill={`rgba(61,255,148,${(0.16 * (1 - i / 18)).toFixed(3)})`} />
            ))}
            <Line x1={c} y1={c} x2={c} y2={c - R} stroke="rgba(61,255,148,.85)" strokeWidth={1.5} />
          </Svg>
        </Animated.View>
        {blips.filter((b) => b.crit).map((b) => <Pulse key={`p${b.id}`} x={b.x} y={b.y} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        {counts.map((x) => (
          <Text key={x.s} style={{ color: colors.muted, fontSize: 12 }}>
            <Text style={{ color: x.col, fontWeight: '600' }}>{x.n}</Text> {x.s.toLowerCase()}
          </Text>
        ))}
      </View>
    </View>
  );
}
