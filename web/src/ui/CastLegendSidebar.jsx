import React, { useState } from 'react';

const castEntries = [
  {
    key: 'actin',
    targetKey: 'actin',
    name: '肌动蛋白',
    role: '滑行轨道',
    sound: '贯穿全曲的拨弦底层',
    icon: 'M4 18 C9 8 15 28 20 18 M4 24 C9 14 15 34 20 24',
  },
  {
    key: 'myosin',
    targetKey: 'myosin',
    name: '肌球蛋白',
    role: '动力推进',
    sound: '弓弦的推与拉',
    icon: 'M4 22 H20 M8 22 C8 12 16 12 16 22 M8 22 C8 32 16 32 16 22',
  },
  {
    key: 'calcium',
    targetKey: 'calcium',
    name: 'Ca²⁺ 钙离子',
    role: '兴奋信号',
    sound: '一记短促的金属铃',
    icon: 'M12 8 V30 M5 15 H19 M7 25 C10 20 14 20 17 25',
  },
  {
    key: 'sr',
    targetKey: 'sr_ttubule',
    name: '肌浆网',
    role: '释放与回收',
    sound: '低频呼吸感的 swell',
    icon: 'M5 20 C5 10 19 10 19 20 C19 30 5 30 5 20 Z',
  },
  {
    key: 'ttubule',
    targetKey: 'sr_ttubule',
    name: '横小管',
    role: '信号通道',
    sound: '一道颗粒感的 cue',
    icon: 'M12 6 V34 M7 12 C11 16 13 16 17 12 M7 28 C11 24 13 24 17 28',
  },
  {
    key: 'troponin',
    targetKey: 'troponin',
    name: '肌钙蛋白',
    role: '开关感应器',
    sound: '和弦由暗转亮的瞬间',
    icon: 'M12 10 C15 10 17 13 17 16 C17 19 15 22 12 22 C9 22 7 19 7 16 C7 13 9 10 12 10 Z M12 22 V31',
  },
  {
    key: 'tropomyosin',
    targetKey: 'tropomyosin',
    name: '原肌球蛋白',
    role: '遮挡与让位',
    sound: '声音被打开又被关上',
    icon: 'M5 16 C8 11 16 11 19 16 M5 24 C8 19 16 19 19 24',
  },
  {
    key: 'sarcomere',
    targetKey: 'sarcomere',
    name: '肌节',
    role: '收缩单元',
    sound: '所有声部合成一次完整收缩',
    icon: 'M4 9 V31 M20 9 V31 M4 20 H20 M8 14 L16 26 M16 14 L8 26',
  },
];

// 当前节点说明 — 写成"一句作品级口播", 不再是百科条目
const NODE_INFO = {
  actin:        { name: '肌动蛋白',                role: '等待肌球蛋白拉动的细丝。',                       sound: '贯穿全曲的拨弦底层' },
  myosin:       { name: '肌球蛋白',                role: '反复抓住、拉动、松开。',                         sound: '弓弦的推与拉' },
  troponin:     { name: '肌钙蛋白',                role: '感知 Ca²⁺，让结合位点露出。',                    sound: '和弦由暗转亮的瞬间' },
  tropomyosin:  { name: '原肌球蛋白',              role: '平时遮住轨道，信号到来时移开。',                 sound: '声音被打开又被关上' },
  sr_ttubule:   { name: '三联体 · 横小管 + 肌浆网',  role: '把电信号送进深处，再让 Ca²⁺ 从储库释放出来。',  sound: '颗粒感 cue + 低频呼吸' },
  calcium:      { name: 'Ca²⁺ 钙离子',             role: '它出现时，收缩的开关被打开。',                   sound: '一记短促的金属铃' },
  sarcomere:    { name: '肌节',                    role: '所有声部在这里合成一次收缩。',                   sound: '合奏的合点' },
};

function EtchedIcon({ path }) {
  return (
    <svg className="etched-icon" viewBox="0 0 24 40" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

export default function CastLegendSidebar({ selectedKey, hoveredKey, onHover, onClick }) {
  const [expanded, setExpanded] = useState(false);
  const activeKey = hoveredKey || selectedKey || null;
  const activeInfo = activeKey ? NODE_INFO[activeKey] : null;

  return (
    <aside className={`cast-sidebar ${expanded ? 'expanded' : ''}`}>
      <button
        className="sidebar-tab"
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-label="Toggle cast and legend sidebar"
      >
        演奏声部 ▾
      </button>

      <div className="cast-content">
        <section className="sidebar-section">
          <div className="section-kicker">演奏声部 · CAST</div>
          <h2>演奏声部</h2>
          <div className="cast-list">
            {castEntries.map((entry) => {
              const active = activeKey === entry.targetKey;
              return (
                <article
                  className={`cast-entry ${active ? 'active' : ''}`}
                  key={entry.key}
                  onPointerEnter={() => onHover(entry.targetKey)}
                  onPointerLeave={() => onHover(null)}
                  onClick={() => onClick(entry.targetKey)}
                >
                  <EtchedIcon path={entry.icon} />
                  <div>
                    <h3>{entry.name}</h3>
                    <div className="cast-entry-role">{entry.role}</div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="current-node-panel">
          <div className="current-node-kicker">当前节点 · NOW</div>
          {activeInfo ? (
            <>
              <div className="current-node-name">{activeInfo.name}</div>
              <div className="current-node-role">{activeInfo.role}</div>
              <div className="current-node-sound">{activeInfo.sound}</div>
            </>
          ) : (
            <div className="current-node-empty">
              把光标停在 3D 模型或右侧任一声部上，听它在演奏什么。
            </div>
          )}
        </section>

        <footer className="sidebar-sources">
          <span>Sources / 文献</span>
          <span>Huxley 1957 · Bers 2002 · EMBO Reports 2024</span>
        </footer>
      </div>
    </aside>
  );
}
