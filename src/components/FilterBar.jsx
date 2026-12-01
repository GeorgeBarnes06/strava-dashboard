import { useState } from 'react';
import { DISTANCE_PRESETS, DATE_RANGES } from '../lib/stats.js';
import { unitToMeters, UNITS } from '../lib/units.js';

export default function FilterBar({ distance, onDistanceChange, rangeId, onRangeChange, unit }) {
  const [customOpen, setCustomOpen] = useState(distance?.id === 'custom');
  const [customValue, setCustomValue] = useState('');

  function applyCustom(e) {
    e.preventDefault();
    const value = parseFloat(customValue);
    if (!(value > 0)) return;
    onDistanceChange({ id: 'custom', label: `${value} ${UNITS[unit].label}`, meters: unitToMeters(value, unit) });
  }

  return (
    <section className="filter-bar" aria-label="Filters">
      <div className="filter-group">
        <span className="filter-label" id="distance-label">
          Distance
        </span>
        <div className="chip-row" role="group" aria-labelledby="distance-label">
          <button
            className={`chip${!distance && !customOpen ? ' is-selected' : ''}`}
            aria-pressed={!distance && !customOpen}
            onClick={() => {
              setCustomOpen(false);
              onDistanceChange(null);
            }}
          >
            All runs
          </button>
          {DISTANCE_PRESETS.map((p) => (
            <button
              key={p.id}
              className={`chip${distance?.id === p.id ? ' is-selected' : ''}`}
              aria-pressed={distance?.id === p.id}
              onClick={() => {
                setCustomOpen(false);
                onDistanceChange(p);
              }}
            >
              {p.label}
            </button>
          ))}
          <button
            className={`chip${customOpen ? ' is-selected' : ''}`}
            aria-pressed={customOpen}
            onClick={() => setCustomOpen(true)}
          >
            Custom
          </button>
          {customOpen && (
            <form className="custom-distance" onSubmit={applyCustom}>
              <label className="visually-hidden" htmlFor="custom-distance">
                Custom distance in {UNITS[unit].label}
              </label>
              <input
                id="custom-distance"
                type="number"
                inputMode="decimal"
                min="0.1"
                step="0.1"
                placeholder={`e.g. 8 ${UNITS[unit].label}`}
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                autoFocus
              />
              <button type="submit" className="btn btn--primary btn--small">
                Apply
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="filter-group">
        <label className="filter-label" htmlFor="date-range">
          Period
        </label>
        <select id="date-range" className="select" value={rangeId} onChange={(e) => onRangeChange(e.target.value)}>
          {DATE_RANGES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}
