// MICROFRONTEND Auditoría (1/2): indicadores calculados por Audit Service (Redis).
import { useEffect, useRef, useState } from 'react';
import { api, usePolling, type AuditStats, type MfeProps } from '@sentinel/shared';

export default function AuditKpis(_props: MfeProps) {
  const { data } = usePolling(() => api<AuditStats>('/audit/stats'), 5000, ['sentinel:incidents-changed']);
  const s = data;
  return (
    <section className="kpis" aria-label="Indicadores">
      <Kpi label="Incidentes reportados" value={s?.byType.IncidentCreated ?? 0} />
      <Kpi label="Críticos" value={s?.bySeverity['Crítica'] ?? 0} tone="sev-crit" />
      <Kpi label="Altos" value={s?.bySeverity.Alta ?? 0} tone="sev-high" />
      <Kpi label="Cambios de estado" value={s?.byType.IncidentStatusChanged ?? 0} />
      <Kpi label="Eventos en el bus" value={s?.totalEvents ?? 0} />
    </section>
  );
}

/** El número "salta" cuando cambia (no en la primera carga). */
function Kpi({ label, value, tone = '' }: { label: string; value: number; tone?: string }) {
  const prev = useRef(value);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (value !== prev.current) { prev.current = value; setBump((b) => b + 1); }
  }, [value]);
  return (
    <div className={`kpi panel ${tone} ${bump ? 'bump' : ''}`}>
      <span className="kpi-value" key={bump}>{String(value).padStart(2, '0')}</span>
      <span className="kpi-label">{label}</span>
    </div>
  );
}
