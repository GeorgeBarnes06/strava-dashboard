import { useMemo, useState } from 'react';
import { formatDate, formatDistance, formatDuration, formatPace, paceSeconds, UNITS } from '../lib/units.js';

const COLUMNS = [
  { id: 'date', label: 'Date', get: (a) => new Date(a.startDate).getTime() },
  { id: 'name', label: 'Run', get: (a) => a.name.toLowerCase() },
  { id: 'distance', label: 'Distance', get: (a) => a.distance, numeric: true },
  { id: 'time', label: 'Time', get: (a) => a.movingTime, numeric: true },
  { id: 'pace', label: 'Pace', get: (a, unit) => paceSeconds(a, unit), numeric: true },
  { id: 'hr', label: 'Avg HR', get: (a) => a.averageHeartrate ?? -1, numeric: true },
];

const PAGE = 25;

export default function RunTable({ runs, unit, onSelect, defaultSort = { id: 'date', dir: 'desc' }, bestId, caption }) {
  const [sort, setSort] = useState(defaultSort);
  const [limit, setLimit] = useState(PAGE);

  const sorted = useMemo(() => {
    const col = COLUMNS.find((c) => c.id === sort.id);
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...runs].sort((a, b) => {
      const va = col.get(a, unit);
      const vb = col.get(b, unit);
      return va < vb ? -dir : va > vb ? dir : 0;
    });
  }, [runs, sort, unit]);

  function toggleSort(id) {
    setSort((s) =>
      s.id === id ? { id, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { id, dir: id === 'pace' || id === 'time' || id === 'name' ? 'asc' : 'desc' }
    );
  }

  return (
    <div className="table-card">
      <table className="run-table">
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th
                key={c.id}
                scope="col"
                className={c.numeric ? 'num' : undefined}
                aria-sort={sort.id === c.id ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
              >
                <button className="th-btn" onClick={() => toggleSort(c.id)}>
                  {c.id === 'pace' ? `Pace (${UNITS[unit].paceLabel})` : c.label}
                  <span className="sort-arrow" aria-hidden="true">
                    {sort.id === c.id ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, limit).map((a) => (
            <tr key={a.id} onClick={() => onSelect(a)} className="run-row">
              <td>{formatDate(a.startDate)}</td>
              <td className="run-name">
                <button className="link-btn" onClick={(e) => (e.stopPropagation(), onSelect(a))}>
                  {a.name}
                </button>
                {a.id === bestId && <span className="badge badge--pb">Fastest</span>}
                {a.isRace && <span className="badge">Race</span>}
              </td>
              <td className="num">{formatDistance(a.distance, unit)}</td>
              <td className="num">{formatDuration(a.movingTime)}</td>
              <td className="num">{formatPace(paceSeconds(a, unit), unit, { withUnit: false })}</td>
              <td className="num">{a.averageHeartrate ? Math.round(a.averageHeartrate) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length > limit && (
        <div className="table-footer">
          <button className="btn btn--ghost" onClick={() => setLimit((l) => l + PAGE * 2)}>
            Show more ({sorted.length - limit} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
