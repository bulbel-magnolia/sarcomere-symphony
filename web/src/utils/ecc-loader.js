import Papa from 'papaparse';

/**
 * 加载离散事件 csv: 行 → 对象数组
 * 返回: [{ mode, time, type, value, pitch }, ...]
 */
export async function loadEvents(url) {
  const res  = await fetch(url);
  const text = await res.text();
  const { data } = Papa.parse(text, {
    header:         true,
    dynamicTyping:  true,
    skipEmptyLines: true,
  });
  return data;
}

/**
 * 加载时序 csv: 行式数据转列式 (列名 → 数组),
 * 这样 useFrame 可以 O(1) 索引列, 不需要每帧建对象.
 * 返回: { t: [...], Ca_normal: [...], tension_normal: [...], ... }
 */
export async function loadTimeseries(url) {
  const res  = await fetch(url);
  const text = await res.text();
  const { data, meta } = Papa.parse(text, {
    header:         true,
    dynamicTyping:  true,
    skipEmptyLines: true,
  });
  const cols = {};
  meta.fields.forEach((f) => {
    cols[f] = data.map((row) => row[f]);
  });
  return cols;
}
