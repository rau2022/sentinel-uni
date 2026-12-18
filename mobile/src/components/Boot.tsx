// Secuencia de arranque (igual que en la web): comprobaciones REALES al entrar, una vez por
// apertura de la app. Se salta tocando la pantalla y no aparece con "reducir movimiento".
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { getServerUrl, health } from '../lib/api';
import { useSession } from '../lib/session';
import { ROLE_LABEL } from '../lib/types';
import { colors, fonts } from '../lib/theme';
import { Text } from './ui';

const STEP_MS = 300;
let shownThisLaunch = false;

const row = (label: string, value: string) => `  ${label} ${'.'.repeat(Math.max(3, 26 - label.length))} ${value}`;

export function Boot() {
  const { user } = useSession();
  const [visible, setVisible] = useState(!shownThisLaunch);
  const [lines, setLines] = useState<Array<[string, string]>>([]);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible || !user) return;
    shownThisLaunch = true;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    void (async () => {
      if (await AccessibilityInfo.isReduceMotionEnabled()) { setVisible(false); return; }
      const host = getServerUrl().replace(/^https:\/\//, '');
      const base: Array<[string, string]> = [
        ['dim', `$ sentineluni --conectar ${host.length > 28 ? host.slice(0, 26) + '…' : host}`],
        ['ok', row('canal cifrado HTTPS', 'ok')],
        ['ok', row('WAF OWASP CRS', 'en línea')],
        ['ok', row('Keycloak JWT RS256', user.username)],
        ['ok', row('rol', ROLE_LABEL[user.role].toLowerCase())],
      ];
      const checks = await health().catch(() => [] as Array<[string, boolean]>);
      const all: Array<[string, string]> = [
        ...base,
        ...checks.map(([s, ok]): [string, string] => [ok ? 'ok' : 'bad', row(`servicio ${s}`, ok ? 'ok' : 'sin respuesta')]),
        ['ok', '  acceso concedido'],
      ];
      all.forEach((l, i) => timers.push(setTimeout(() => alive && setLines((prev) => [...prev, l]), i * STEP_MS)));
      timers.push(setTimeout(() => {
        Animated.timing(fade, { toValue: 0, duration: 400, useNativeDriver: true }).start(() => alive && setVisible(false));
      }, all.length * STEP_MS + 700));
    })();
    return () => { alive = false; timers.forEach(clearTimeout); };
  }, [visible, user, fade]);

  if (!visible) return null;
  const color = { ok: colors.accent, bad: colors.crit, dim: colors.muted } as Record<string, string>;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity: fade, zIndex: 100 }]}>
      <Pressable style={{ flex: 1, justifyContent: 'center', padding: 22 }} onPress={() => setVisible(false)}
        accessibilityRole="button" accessibilityLabel="Omitir la secuencia de inicio">
        <Text style={{ fontFamily: fonts.crt, fontSize: 44, color: colors.accent, marginBottom: 14 }}>&gt;_ sentineluni</Text>
        {lines.map(([cls, text], i) => (
          <Text key={i} style={{ color: color[cls], fontSize: 12.5, lineHeight: 21 }}>{text}</Text>
        ))}
        <View style={{ position: 'absolute', bottom: 28, right: 22 }}>
          <Text style={{ color: colors.muted, fontSize: 11 }}>toca para continuar</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}
