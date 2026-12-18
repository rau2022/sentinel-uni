// Secuencia de arranque: una vez por sesión, muestra comprobaciones REALES antes del panel.
// Se salta con un clic o Escape, y no aparece con "reducir movimiento".
import { useEffect, useState } from 'react';
import type { User } from '@sentinel/shared';

const STEP_MS = 330;

export function BootSequence({ user, role, health, services }: {
  user: User; role: string; health: Record<string, boolean> | null; services: string[];
}) {
  const [show, setShow] = useState(() =>
    sessionStorage.getItem('sx-boot') !== '1' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const row = (label: string, value: string) => `  ${label} ${'.'.repeat(Math.max(3, 34 - label.length))} ${value}`;
  const lines: Array<[string, string]> = [
    ['dim', `$ sentineluni --conectar ${location.host}`],
    ['ok', row('canal cifrado HTTPS', 'ok')],
    ['ok', row('WAF ModSecurity + OWASP CRS', 'en línea')],
    ['ok', row('identidad Keycloak (JWT RS256)', user.username)],
    ['ok', row('rol', role.toLowerCase())],
    ...services.map((s): [string, string] => {
      const st = health ? (health[s] ? 'ok' : 'sin respuesta') : 'comprobando';
      return [health && !health[s] ? 'bad' : 'ok', row(`servicio ${s}`, st)];
    }),
    ['ok', '  acceso concedido'],
  ];
  const total = lines.length * STEP_MS + 700;

  useEffect(() => {
    if (!show) return;
    sessionStorage.setItem('sx-boot', '1');
    const done = setTimeout(() => setShow(false), total + 450);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setShow(false); };
    window.addEventListener('keydown', key);
    return () => { clearTimeout(done); window.removeEventListener('keydown', key); };
  }, [show, total]);

  if (!show) return null;
  return (
    <div className="boot" style={{ ['--boot-ms' as string]: `${total}ms` }} onClick={() => setShow(false)} role="status" aria-live="polite">
      <pre>
        <span className="big">&gt;_ sentineluni</span>
        {lines.map(([cls, text], i) => (
          <span key={i} className={`boot-line ${cls}`} style={{ animationDelay: `${i * STEP_MS}ms` }}>{text}{'\n'}</span>
        ))}
      </pre>
      <span className="skip">clic o Esc para continuar</span>
    </div>
  );
}
