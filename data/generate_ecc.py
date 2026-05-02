"""
ECC (Excitation-Contraction Coupling) 简化数学模拟 — Day 1
生成驱动 sonification 的时序数据和事件列表。

模型层级（按生理学顺序）:
  1. 动作电位(AP)序列: 频率随时间从静息→单次→强直→恢复
  2. Ca²⁺ 动力学: 每次 AP 触发一次 Ca²⁺ 双指数脉冲, SERCA 速率决定回收
  3. troponin-Ca 结合: Hill 方程 (n=4)
  4. 张力: activation × low-pass 平滑(模拟肌肉机械响应延迟)
  5. 横桥循环频率: 与激活度成正比, 触发 motif

四种病理模式 (只改少量参数, 共用同一段代码):
  - normal:       基线
  - brody:        SERCA2 缺陷, Ca²⁺ 回收 5 倍慢
  - mh:           RyR1 突变, Ca²⁺ 释放 3 倍幅度
  - myotonia:     Cl⁻ 通道病, AP 不停

输出:
  - ecc_timeseries.csv: t, Ca_*, act_*, tension_*, xb_* (每 1 ms 采样)
  - ecc_events.csv:     mode, time, type, value, pitch (离散事件)

参考:
  Huxley AF (1957). Muscle structure and theories of contraction.
                    Prog Biophys Biophys Chem 7:255-318.
  Bers DM (2002).   Cardiac excitation-contraction coupling.
                    Nature 415:198-205.
"""
import numpy as np
import pandas as pd
from pathlib import Path

# ============== 全局配置 ==============
# DT 5 ms: 12 000 行 ≈ 1.4 MB csv (1 ms 时是 7 MB, 浏览器首屏慢)
# 5 ms 对张力曲线可视化足够, 因为肌肉机械响应时间常数 ~80 ms
# 注意: web/src/scene/SarcomereScene.jsx 里的 DT_MS 常量必须与此一致
DT     = 0.005        # 时间步长 5 ms
T_END  = 60.0         # 总时长 60 s
TIME   = np.arange(0, T_END, DT)
N      = len(TIME)

OUT_DIR = Path(__file__).parent

# ============== 病理模式参数 ==============
# 通过调这几个参数, 让同一段代码生成 4 种生理状态。
# 数值不追求严格的实测生理值, 但保留相对关系——这样听感上的差异是可信的。
MODES = {
    "normal": {
        "ca_release_amp": 1.0,    # 每次 AP 释放的相对量
        "serca_rate":     1.0,    # Ca²⁺ 回收速率
        "ap_cutoff_at":   50.0,   # AP 在第 50 s 停止
        "tetanus_cap":    30.0,   # 强直顶峰 Hz
    },
    "brody": {                    # SERCA2 缺陷 → 放松困难
        "ca_release_amp": 1.0,
        "serca_rate":     0.2,    # 5 倍慢
        "ap_cutoff_at":   50.0,
        "tetanus_cap":    30.0,
    },
    "mh": {                       # 恶性高热 RyR1 突变
        "ca_release_amp": 3.0,    # 单次释放 3 倍
        "serca_rate":     0.5,
        "ap_cutoff_at":   50.0,
        "tetanus_cap":    30.0,
    },
    "myotonia": {                 # Cl⁻/Na⁺ 通道病, AP 不停
        "ca_release_amp": 1.0,
        "serca_rate":     1.0,
        "ap_cutoff_at":   T_END,  # 全程 AP
        "tetanus_cap":    50.0,   # 频率更高
    },
}


# ============== 1. AP 序列 ==============
def generate_ap_train(mode):
    """
    生成动作电位时刻序列。
    频率曲线分四段, 模拟实验生理学典型的 'twitch → summation → tetanus → relaxation'。
    """
    cfg = MODES[mode]
    times = []
    t = 5.0          # 前 5 s 静息(给 sonification 一个 "出场" 缓冲)

    while t < cfg["ap_cutoff_at"]:
        if   t < 15:   f = 1.0                                          # 单次抽搐 1 Hz
        elif t < 30:   f = 1.0 + (t - 15) / 15 * (cfg["tetanus_cap"] - 1.0)  # 加和 → 强直
        elif t < 45:   f = cfg["tetanus_cap"]                           # 强直平台
        elif t < cfg["ap_cutoff_at"]:
            f = max(1.0, cfg["tetanus_cap"] * (1 - (t - 45) / 5))       # 衰减
        else:
            f = 0
        if f <= 0:
            t += 0.1
            continue
        times.append(t)
        t += 1.0 / f
    return np.array(times)


# ============== 2. Ca²⁺ 动力学 ==============
def ca_pulse(dt_arr, amp, tau_rise=0.005, tau_decay=0.05):
    """单次 AP 引起的 Ca²⁺ 释放: 双指数(快上升, 慢衰减)。"""
    out = np.zeros_like(dt_arr)
    mask = dt_arr >= 0
    out[mask] = amp * (1 - np.exp(-dt_arr[mask] / tau_rise)) \
                    *      np.exp(-dt_arr[mask] / tau_decay)
    return out


def compute_ca_trace(ap_times, mode):
    """累积所有 AP 触发的 Ca²⁺ 释放, SERCA 速率决定衰减常数。"""
    cfg = MODES[mode]
    ca = np.zeros_like(TIME)
    tau_decay = 0.05 / max(cfg["serca_rate"], 0.05)
    for ap_t in ap_times:
        ca += ca_pulse(TIME - ap_t, cfg["ca_release_amp"],
                       tau_rise=0.005, tau_decay=tau_decay)
    return np.clip(ca, 0, 5.0)


# ============== 3. 激活度 (Hill 方程) ==============
def hill_activation(ca, n=4, k=0.6):
    """troponin C 结合 Ca²⁺ 的协同效应, Hill 系数 n=4 是教科书经典值。"""
    return ca**n / (k**n + ca**n)


# ============== 4. 张力 (低通平滑模拟机械响应延迟) ==============
def smooth(x, window=80):
    """移动平均: 80 ms 窗模拟肌肉收缩的机械时间常数。"""
    kernel = np.ones(window) / window
    return np.convolve(x, kernel, mode='same')


# ============== 5. 横桥循环频率 ==============
def compute_xb_freq(activation, base=5.0):
    """激活越高, 横桥循环越快 (基础 5 Hz 是骨骼肌典型值)。"""
    return activation * base


# ============== 工具: Ca 浓度 → 音高 ==============
def ca_to_pitch(ca):
    """线性映射到 C 大调音阶, 让听觉直觉感受 Ca²⁺ 浓度。"""
    pitches = ["C4", "D4", "E4", "G4", "A4",
               "C5", "D5", "E5", "G5", "A5", "C6"]
    idx = int(min(ca / 2.0, 1.0) * (len(pitches) - 1))
    return pitches[idx]


# ============== 主流程 ==============
def main():
    timeseries = {"t": TIME}
    all_events = []

    for mode in MODES:
        print(f"[{mode:>10}] computing...", end=" ")
        ap_times = generate_ap_train(mode)
        ca       = compute_ca_trace(ap_times, mode)
        act      = hill_activation(ca)
        tension  = smooth(act, window=80)
        xb_freq  = compute_xb_freq(act)

        timeseries[f"Ca_{mode}"]      = ca
        timeseries[f"act_{mode}"]     = act
        timeseries[f"tension_{mode}"] = tension
        timeseries[f"xb_{mode}"]      = xb_freq

        # ---- 离散事件 ----
        # AP 事件: 给鼓点
        for ap_t in ap_times:
            all_events.append({
                "mode": mode, "time": float(ap_t),
                "type": "AP", "value": 1.0, "pitch": "C2",
            })

        # Ca²⁺ 峰事件: 检测局部峰值, 强制最小间隔 300 ms
        # (强直时最多 ~3.3 铃/秒, 听感稀疏不糊)
        last_bell      = -1.0
        MIN_BELL_GAP   = 0.30   # 秒
        detect_step    = int(0.02 / DT)  # 每 20 ms 检测一次
        for i in range(detect_step, N - detect_step, detect_step):
            if ca[i] <= 0.3:
                continue
            # 局部峰值: ca[i] > 邻居 (在 detect_step 步长上)
            is_peak = ca[i] >= ca[i - detect_step] and ca[i] >= ca[i + detect_step]
            if not is_peak:
                continue
            # 最小间隔节流
            if TIME[i] - last_bell < MIN_BELL_GAP:
                continue
            all_events.append({
                "mode": mode, "time": float(TIME[i]),
                "type": "Ca_peak", "value": float(ca[i]),
                "pitch": ca_to_pitch(ca[i]),
            })
            last_bell = TIME[i]

        # 横桥 motif 事件: 仅 normal 模式预生成 (其他模式由前端实时算可避免冗余)
        if mode == "normal":
            t_motif = 5.0
            while t_motif < T_END - 0.5:
                idx  = int(t_motif / DT)
                freq = xb_freq[idx]
                if freq < 0.5:
                    t_motif += 0.1
                    continue
                all_events.append({
                    "mode": mode, "time": float(t_motif),
                    "type": "xb_motif", "value": float(freq),
                    "pitch": "C4",
                })
                t_motif += 1.0 / freq

        # 阶段标记: 给 phase pad 和弦, 也给可视化作时间锚点
        for t_phase, label in [
            (5.0,  "rest_to_twitch"),
            (15.0, "twitch_to_summation"),
            (30.0, "tetanus_begin"),
            (45.0, "tetanus_decay"),
        ]:
            all_events.append({
                "mode": mode, "time": float(t_phase),
                "type": "phase", "value": 0, "pitch": label,
            })
        print(f"{len(ap_times):>4} APs, peak [Ca]={ca.max():.2f}, peak T={tension.max():.2f}")

    # ---- 写文件 ----
    df_ts = pd.DataFrame(timeseries)
    df_ev = pd.DataFrame(all_events).sort_values(["mode", "time"]).reset_index(drop=True)

    # 主目录
    df_ts.to_csv(OUT_DIR / "ecc_timeseries.csv", index=False, float_format="%.4f")
    df_ev.to_csv(OUT_DIR / "ecc_events.csv",     index=False, float_format="%.4f")
    print(f"\n[OK] {len(df_ts):>5} timesteps -> ecc_timeseries.csv")
    print(f"[OK] {len(df_ev):>5} events    -> ecc_events.csv")

    # 同时复制到 web/public/data/ 供前端 fetch
    web_data = OUT_DIR.parent / "web" / "public" / "data"
    web_data.mkdir(parents=True, exist_ok=True)
    df_ts.to_csv(web_data / "ecc_timeseries.csv", index=False, float_format="%.4f")
    df_ev.to_csv(web_data / "ecc_events.csv",     index=False, float_format="%.4f")
    print(f"[OK] copied to web/public/data/")


if __name__ == "__main__":
    main()
