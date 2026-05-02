import React, { useMemo } from 'react';

const W = 960;
const H = 156;
const T_END = 60;
const SUBSAMPLE = 12;

const PAD_LEFT = 12;
const PAD_RIGHT = 12;

/* Top band: tempo marks (italic) + rehearsal letters (boxes) */
const TEMPO_BASELINE = 14;   // tempo italic text baseline
const TEMPO_RULE_Y   = 22;   // thin underline beneath tempo text
const SECTION_RECT_Y = 28;   // A/B/C/D rectangle top
const SECTION_RECT_H = 18;
const DIVIDER_Y      = 56;

/* Bottom band: curves */
const CURVE_TOP    = 70;
const CURVE_BOTTOM = 146;
const CURVE_MID    = (CURVE_TOP + CURVE_BOTTOM) / 2;

const tempoMarks = [
  { start: 0,  end: 5,  label: 'Largo · 缓起' },
  { start: 5,  end: 30, label: 'Allegro · 激活' },
  { start: 30, end: 45, label: 'Sostenuto · 张力维持' },
  { start: 45, end: 60, label: 'Diminuendo · 舒张' },
];

const rehearsalLetters = [
  { sec: 5,  letter: 'A' },
  { sec: 15, letter: 'B' },
  { sec: 30, letter: 'C' },
  { sec: 45, letter: 'D' },
];

function xForTime(sec) {
  return PAD_LEFT + (sec / T_END) * (W - PAD_LEFT - PAD_RIGHT);
}

function smoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q${points[i].x.toFixed(1)},${points[i].y.toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L${last.x.toFixed(1)},${last.y.toFixed(1)}`;
  return d;
}

export default function TimelineDisplay({ timeseries, mode, time, onSeek }) {
  const score = useMemo(() => {
    if (!timeseries) return null;
    const tArr = timeseries.t;
    const ca = timeseries[`Ca_${mode}`];
    const tension = timeseries[`tension_${mode}`];
    if (!tArr || !ca || !tension) return null;

    /* Ca curve: top half of curve area; Tension: bottom half — gives them clear vertical separation */
    const caTop = CURVE_TOP + 4;
    const caBot = CURVE_MID - 4;
    const tnTop = CURVE_MID + 4;
    const tnBot = CURVE_BOTTOM - 4;

    const caPoints = [];
    const tensionPoints = [];
    for (let i = 0; i < tArr.length; i += SUBSAMPLE) {
      const x = xForTime(tArr[i]);
      const caV  = Math.min((ca[i] || 0) / 2.5, 1);
      const tenV = Math.min(tension[i] || 0, 1);
      caPoints.push({ x, y: caBot - caV * (caBot - caTop) });
      tensionPoints.push({ x, y: tnBot - tenV * (tnBot - tnTop) });
    }

    return {
      caPath: smoothPath(caPoints),
      tensionPath: smoothPath(tensionPoints),
      ca,
      tArr,
    };
  }, [timeseries, mode]);

  if (!score) return null;

  const cursorX = Math.max(PAD_LEFT, Math.min(xForTime(time), W - PAD_RIGHT));
  const idx = Math.max(
    0,
    Math.min(Math.floor((time / T_END) * (score.ca.length - 1)), score.ca.length - 1)
  );
  const caV = Math.min((score.ca[idx] || 0) / 2.5, 1);
  const cursorCaY = (CURVE_MID - 4) - caV * ((CURVE_MID - 4) - (CURVE_TOP + 4));

  const handleSeek = (e) => {
    if (!onSeek) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const percent = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(percent * T_END);
  };

  return (
    <div className="timeline-display">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        width="100%"
        height={H}
        onClick={handleSeek}
        role="img"
        aria-label="Clickable score strip timeline"
      >
        {/* ============ TOP BAND: tempo marks ============ */}
        <g className="tempo-marks">
          {tempoMarks.map((mark) => {
            const x1 = xForTime(mark.start);
            const x2 = xForTime(mark.end);
            const cx = (x1 + x2) / 2;
            const active = time >= mark.start && time < mark.end;
            return (
              <g key={mark.start} className={`tempo-mark ${active ? 'active' : ''}`}>
                <line
                  className="tempo-mark-rule"
                  x1={x1 + 6}
                  y1={TEMPO_RULE_Y}
                  x2={x2 - 6}
                  y2={TEMPO_RULE_Y}
                />
                <text x={cx} y={TEMPO_BASELINE} textAnchor="middle">
                  {mark.label}
                </text>
              </g>
            );
          })}
        </g>

        {/* ============ Rehearsal letters A/B/C/D ============ */}
        <g className="rehearsal-letters">
          {rehearsalLetters.map(({ sec, letter }, i) => {
            const x = xForTime(sec);
            const nextSec = rehearsalLetters[i + 1]?.sec ?? T_END;
            const active = time >= sec && time < nextSec;
            return (
              <g
                key={letter}
                className={`rehearsal-letter ${active ? 'active' : ''}`}
                transform={`translate(${x - 11} ${SECTION_RECT_Y})`}
              >
                <rect width="22" height={SECTION_RECT_H} rx="2" />
                <text x="11" y="13">{letter}</text>
              </g>
            );
          })}
        </g>

        {/* ============ Band divider ============ */}
        <line
          className="timeline-band-divider"
          x1={PAD_LEFT}
          y1={DIVIDER_Y}
          x2={W - PAD_RIGHT}
          y2={DIVIDER_Y}
        />

        {/* ============ BOTTOM BAND: curves + legend ============ */}
        {/* baseline for visual reference */}
        <line
          className="score-baseline"
          x1={PAD_LEFT}
          y1={CURVE_MID}
          x2={W - PAD_RIGHT}
          y2={CURVE_MID}
        />

        {/* legend — between divider and curve top, right-aligned */}
        <g className="legend" transform={`translate(${W - PAD_RIGHT - 200} ${DIVIDER_Y + 10})`}>
          <rect className="legend-swatch-ca" x="0" y="-3" width="14" height="3" rx="1.5" />
          <text x="20" y="3">Ca²⁺</text>
          <rect className="legend-swatch-tension" x="78" y="-3" width="14" height="3" rx="1.5" />
          <text x="98" y="3">Tension · 张力</text>
        </g>

        {/* curves */}
        <path className="score-curve score-curve-ca" d={score.caPath} />
        <path className="score-curve score-curve-tension" d={score.tensionPath} />

        {/* ============ Baton / playhead — spans both bands ============ */}
        <text className="baton-triangle" x={cursorX} y={6}>▼</text>
        <line
          className="baton-line"
          x1={cursorX}
          y1={10}
          x2={cursorX}
          y2={CURVE_BOTTOM + 4}
        />
        <circle className="baton-dot" cx={cursorX} cy={cursorCaY} r="4" />
      </svg>
    </div>
  );
}
