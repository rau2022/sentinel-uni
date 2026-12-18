// Radar de amenazas: cada incidente abierto es un punto. Cuanto más cerca del centro, más grave.
// El barrido "ilumina" cada punto al pasar; los Críticos laten. Datos reales de Incident Service.
import { useEffect, useMemo, useRef } from 'react';
import { api, usePolling, type Incident, type Severity } from '@sentinel/shared';

const RING: Partial<Record<Severity, number>> = { 'Crítica': 0.28, Alta: 0.48, Media: 0.66, Baja: 0.84, Info: 0.84, Pendiente: 0.94 };
const COLOR: Partial<Record<Severity, string>> = {
  'Crítica': '255,61,113', Alta: '255,181,71', Media: '230,242,90', Baja: '61,255,148', Info: '61,220,255', Pendiente: '111,156,132',
};
const LEGEND: Array<[Severity, string]> = [['Crítica', 'sev-crit'], ['Alta', 'sev-high'], ['Media', 'sev-med'], ['Baja', 'sev-low']];

/** Ángulo estable por incidente (hash del ID): el punto no salta entre actualizaciones. */
function angleOf(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 3600) / 3600 * Math.PI * 2;
}

export function ThreatRadar({ title }: { title: string }) {
  const { data } = usePolling(() => api<Incident[]>('/incidents'), 5000, ['sentinel:incidents-changed']);
  const open = useMemo(() => (data ?? []).filter((i) => i.status !== 'Resuelto'), [data]);
  const blips = useMemo(() => open.map((i) => ({ a: angleOf(i.id), r: RING[i.severity] ?? 0.9, c: COLOR[i.severity] ?? COLOR.Pendiente!, crit: i.severity === 'Crítica' })), [open]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const blipsRef = useRef(blips);
  blipsRef.current = blips;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 240;
    el.width = size * dpr; el.height = size * dpr;
    ctx.scale(dpr, dpr);
    const cx = size / 2, cy = size / 2, R = size / 2 - 6;
    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const sweep = reduce ? -Math.PI / 2 : ((now - start) / 3200) * Math.PI * 2 - Math.PI / 2;
      ctx.clearRect(0, 0, size, size);
      // Retícula: anillos de severidad y ejes
      ctx.strokeStyle = 'rgba(61,255,148,.16)'; ctx.lineWidth = 1;
      for (const k of [0.28, 0.48, 0.66, 0.84, 1]) { ctx.beginPath(); ctx.arc(cx, cy, R * k, 0, Math.PI * 2); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
      // Haz del barrido con estela
      if (!reduce) {
        for (let i = 0; i < 24; i++) {
          const a0 = sweep - (i + 1) * 0.035, a1 = sweep - i * 0.035;
          ctx.fillStyle = `rgba(61,255,148,${0.16 * (1 - i / 24)})`;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1); ctx.closePath(); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(61,255,148,.85)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(sweep), cy + R * Math.sin(sweep)); ctx.stroke();
      }
      // Puntos: brillan justo después de que pasa el haz
      for (const b of blipsRef.current) {
        const x = cx + R * b.r * Math.cos(b.a), y = cy + R * b.r * Math.sin(b.a);
        const since = ((sweep - b.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const glow = reduce ? 1 : Math.max(0.35, 1 - since / (Math.PI * 1.6));
        ctx.fillStyle = `rgba(${b.c},${glow})`;
        ctx.shadowColor = `rgba(${b.c},.9)`; ctx.shadowBlur = 10 * glow;
        ctx.beginPath(); ctx.arc(x, y, b.crit ? 4.5 : 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        if (b.crit && !reduce) {
          const p = ((now - start) % 1400) / 1400;
          ctx.strokeStyle = `rgba(${b.c},${0.7 * (1 - p)})`; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(x, y, 5 + p * 14, 0, Math.PI * 2); ctx.stroke();
        }
      }
      // Centro
      ctx.fillStyle = 'rgba(61,255,148,.9)'; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    if (reduce) draw(start); else raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [reduce(blips)]);

  const counts = LEGEND.map(([s, cls]) => [s, cls, open.filter((i) => i.severity === s).length] as const);
  const summary = `${open.length} incidentes abiertos: ` + counts.map(([s, , n]) => `${n} ${s}`).join(', ');
  return (
    <section className="panel radar-panel">
      <h2>{title}</h2>
      <canvas ref={canvas} className="radar" role="img" aria-label={summary} />
      <div className="radar-legend" aria-hidden="true">
        {counts.map(([s, cls, n]) => <span key={s}><b className={cls}>{n}</b> {s.toLowerCase()}</span>)}
      </div>
    </section>
  );
}

/** Con movimiento reducido el radar se redibuja cuando cambian los datos; animado, el bucle ya los lee. */
function reduce(blips: unknown[]) {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? blips : 0;
}
