import React from 'react';

const movements = [
  { key: 'normal',   numeral: 'I',   tempo: 'Allegro Vivace',    zh: '健康' },
  { key: 'brody',    numeral: 'II',  tempo: 'Adagio Lamentoso',  zh: 'Brody 肌病' },
  { key: 'mh',       numeral: 'III', tempo: 'Furioso',           zh: '恶性高热' },
  { key: 'myotonia', numeral: 'IV',  tempo: 'Stretto Bloccato',  zh: '先天性肌强直' },
];

export default function Controls({
  ready, playing, mode, intensity,
  onPlay, onModeChange, onIntensityChange,
}) {
  const playLabel = !ready ? '调音中' : playing ? '■ 暂停演奏' : '▶ 开始演奏';

  return (
    <div className="controls movement-controls">
      <button
        className={`rehearsal-cue ${playing ? 'is-playing' : ''}`}
        onClick={onPlay}
        disabled={!ready}
      >
        {playLabel}
      </button>

      <div className="mode-group" aria-label="Movement Controls">
        {movements.map((movement) => {
          const active = mode === movement.key;
          return (
            <button
              key={movement.key}
              type="button"
              className={`mode-pill ${active ? 'active' : ''}`}
              onClick={() => onModeChange(movement.key)}
            >
              <span className="movement-numeral">{movement.numeral}</span>
              <span className="movement-copy">
                <span className="movement-tempo">{movement.numeral} · {movement.tempo}</span>
                <span className="movement-name">{movement.zh}</span>
              </span>
              {active && playing && (
                <span className="movement-now-tag">正在演奏</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="slider-group">
        <div className="slider-label">
          <span>演奏强度 · Tempo Rubato</span>
        </div>
        <input
          type="range"
          min={0.5}
          max={2.0}
          step={0.05}
          value={intensity}
          onChange={(e) => onIntensityChange(parseFloat(e.target.value))}
          aria-label="Tempo Rubato 演奏强度"
        />
        <span className="slider-value">{intensity.toFixed(2)}×</span>
      </div>

    </div>
  );
}
