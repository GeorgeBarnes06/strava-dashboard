export default function StatTiles({ tiles }) {
  return (
    <dl className="stat-tiles">
      {tiles.filter(Boolean).map((t) => (
        <div key={t.label} className={`stat-tile${t.tone ? ` stat-tile--${t.tone}` : ''}`}>
          <dt>{t.label}</dt>
          <dd>
            <span className="stat-value">{t.value}</span>
            {t.detail && <span className="stat-detail">{t.detail}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
