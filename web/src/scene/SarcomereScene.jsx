import React, { useEffect, useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom, Noise, Vignette } from '@react-three/postprocessing';
import * as Tone from 'tone';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

/**
 * 肌节 3D 场景 — 展览级科学舞台装置
 *
 * X 轴 = 肌节长轴, Z 线在 x = ±2.7
 *
 *           ┃ Z 线 ┃   ←─ actin ─→   myosin + 横桥   ←─ actin ─→   ┃ Z 线 ┃
 *                            ↑                                        ↑
 *                           T 管(垂直)                              T 管(垂直)
 *                          + SR 终池                                + SR 终池
 *
 * 动态映射 (从 timeseries 列实时读):
 *   tension      → actin 滑行距离 + 整体呼吸缩放
 *   xb_freq      → 横桥旋转角速度
 *   Ca           → T 管/SR 发光强度 + 粒子可见性 + troponin 颜色 + tropomyosin 移位 + plinth 光环
 *
 * 时间获取: Tone.getTransport().seconds (60 Hz useFrame)
 *
 * IMPORTANT: DT_MS 必须与 generate_ecc.py 的 DT 一致 (当前 5 ms)
 */

const DT_MS         = 5;
const SARC_HALF_LEN = 2.7;
const MAX_SLIDE     = 0.8;
const N_XB_PAIRS    = 12;
const N_TROPONIN    = 6;

RectAreaLightUniformsLib.init();

const ACTIN_COLOR = new THREE.Color('#D86F45').lerp(new THREE.Color('#a55834'), 0.22);

export default function SarcomereScene({
  timeseries,
  mode,
  selectedKey,
  hoveredKey,
  onElementClick,
  onElementHover,
}) {
  const breathRef       = useRef();
  const myosinCoreRef   = useRef();
  const xbridgeRefs     = useRef([]);
  /* 每 head 独立 ref — 12 对 × 2 head = 24 entries: { group, glow, side, baseX } */
  const myosinHeadRefs  = useRef([]);
  const tTubeRefL       = useRef();
  const tTubeRefR       = useRef();
  const srRefs          = useRef([]);
  const caParticlesRef  = useRef();
  const plinthGlowRef   = useRef();
  const pulseStarts     = useRef({});

  /* Actin 装配 — 每侧两条 (上 y=+0.28, 下 y=-0.28), heads 才能咬合 actin */
  const actinAssemblyRefs = useRef({
    leftTop:  { actin: null, tropomyosin: null, troponins: [], yOffset: +0.28 },
    leftBot:  { actin: null, tropomyosin: null, troponins: [], yOffset: -0.28 },
    rightTop: { actin: null, tropomyosin: null, troponins: [], yOffset: +0.28 },
    rightBot: { actin: null, tropomyosin: null, troponins: [], yOffset: -0.28 },
  });
  const ASSEMBLY_KEYS = ['leftTop', 'leftBot', 'rightTop', 'rightBot'];

  const tensionCol = `tension_${mode}`;
  const xbCol      = `xb_${mode}`;
  const caCol      = `Ca_${mode}`;

  const makePointerHandlers = (key) => ({
    onClick: (event) => {
      event.stopPropagation();
      pulseStarts.current[key] = performance.now();
      onElementClick?.(key);
    },
    onPointerOver: (event) => {
      event.stopPropagation();
      pulseStarts.current[key] = performance.now();
      onElementHover?.(key);
    },
    onPointerOut: (event) => {
      event.stopPropagation();
      onElementHover?.(null);
    },
  });

  useEffect(() => {
    if (selectedKey) pulseStarts.current[selectedKey] = performance.now();
  }, [selectedKey]);

  useEffect(() => {
    if (hoveredKey) pulseStarts.current[hoveredKey] = performance.now();
  }, [hoveredKey]);

  const isHighlighted = (key) => key === hoveredKey || key === selectedKey;

  const getPulseBoost = (key) => {
    /* 持续高亮: hover / 选中 → 强光晕染, Bloom 0.72 阈值会接住 */
    if (isHighlighted(key)) return 1.4;
    /* 否则按 600 ms 衰减的瞬时 pulse */
    const startedAt = pulseStarts.current[key];
    if (!startedAt) return 0;
    const elapsed = performance.now() - startedAt;
    if (elapsed > 600) return 0;
    return 0.3 * (1 - elapsed / 600);
  };

  /* 高亮时整体放大 1.08, 配合辉度让结构 "鼓" 出来 */
  const highlightScaleTarget = (key) => (isHighlighted(key) ? 1.08 : 1.0);
  const lerpUniformScale = (obj, target) => {
    if (!obj) return;
    const next = THREE.MathUtils.lerp(obj.scale.x, target, 0.18);
    obj.scale.set(next, next, next);
  };

  const addPulse = (object, key) => {
    const boost = getPulseBoost(key);
    if (!object || boost <= 0) return;
    if (object.traverse) {
      object.traverse((child) => {
        if (child.material) child.material.emissiveIntensity += boost;
      });
      return;
    }
    if (object.material) object.material.emissiveIntensity += boost;
  };

  const setEmissive = (object, intensity) => {
    if (!object) return;
    if (object.traverse) {
      object.traverse((child) => {
        if (child.material) child.material.emissiveIntensity = intensity;
      });
      return;
    }
    if (object.material) object.material.emissiveIntensity = intensity;
  };

  useFrame(() => {
    if (!timeseries || !timeseries[tensionCol]) return;
    const t   = Tone.getTransport().seconds;
    const idx = Math.min(Math.floor(t * 1000 / DT_MS), timeseries[tensionCol].length - 1);
    if (idx < 0) return;

    const tension = timeseries[tensionCol][idx] || 0;
    const xbFreq  = timeseries[xbCol][idx] || 0;
    const ca      = Math.min(timeseries[caCol][idx] || 0, 3.0);

    const caRatio = Math.min(ca / 1.5, 1.0);

    /* 整体呼吸感 — 1.13× 主角放大 + 基础低频呼吸 + tension 张力膨胀 */
    if (breathRef.current) {
      const breath = Math.sin(t * 0.7) * 0.5 + 0.5;
      const scale = 1.13 * (1.0 + breath * 0.012 + tension * 0.022);
      breathRef.current.scale.setScalar(scale);
    }

    /* 舞台底盘光环 — Ca 浓度联动, 极弱辉光只在张力高时浮现 */
    if (plinthGlowRef.current && plinthGlowRef.current.material) {
      plinthGlowRef.current.material.opacity = 0.08 + caRatio * 0.18;
    }

    ASSEMBLY_KEYS.forEach((key) => {
      const a = actinAssemblyRefs.current[key];
      setEmissive(a.actin, 0.18);
      setEmissive(a.tropomyosin, 0.06);
    });
    setEmissive(myosinCoreRef.current, 0.12);
    xbridgeRefs.current.forEach((r) => setEmissive(r, 0.1));
    setEmissive(caParticlesRef.current, 0.9);

    // 1) 滑行学说: 4 条 actin 同步向中心位移
    //    tropomyosin 跟 actin 滑行 + 受 Ca 调制 "向 myosin 让位"
    //      上侧(y=+0.34): Ca 高时 y 下沉 -> 0.29 (靠近 actin/myosin)
    //      下侧(y=-0.34): Ca 高时 y 上浮 -> -0.29
    const slide = tension * MAX_SLIDE;
    const slideX = { left: -SARC_HALF_LEN + slide, right: +SARC_HALF_LEN - slide };

    ASSEMBLY_KEYS.forEach((key) => {
      const a = actinAssemblyRefs.current[key];
      const x = key.startsWith('left') ? slideX.left : slideX.right;
      const sign = a.yOffset >= 0 ? 1 : -1;
      const tropoBaseY = a.yOffset + sign * 0.06;          /* 默认 ±0.34 */
      const tropoY     = tropoBaseY - sign * caRatio * 0.05; /* Ca 高 → 靠近 actin */

      if (a.actin) a.actin.position.x = x;
      if (a.tropomyosin) {
        a.tropomyosin.position.x = x;
        a.tropomyosin.position.y = tropoY;
      }
      a.troponins.forEach((r) => {
        if (r) r.position.x = (r.userData.baseX || 0) + x;
      });
    });

    // 2) 每 head 独立的横桥循环 (Lymn-Taylor cycle, 24 个 head 各自有相位)
    //    单个 head 在一个完整 cycle 中走过 4 阶段:
    //      detached  [0.00, 0.20)  → 略抬起, glow=0          (等待)
    //      reaching  [0.20, 0.40)  → 弯向 actin, glow 渐起    (接触)
    //      attached  [0.40, 0.55)  → 接触 actin, glow 强      (结合)
    //      stroke    [0.55, 0.75)  → 后摆 (拉动 actin), glow 强 (做工)
    //      release   [0.75, 1.00)  → 弹回, glow 衰减          (松开)
    //
    //    bindStrength (caExposure × phase 衍生) 决定 head 是否进入 cycle 还是停在 detached
    //
    //    mode 行为:
    //      normal   : 干净 cycle
    //      mh       : bind 概率提高 (30% bias), reaching/stroke 更频繁
    //      brody    : recovery 段 release 缓慢 (lerp 系数减半), glow 拖着
    //      myotonia : recovery 段 30% head 卡在 attached/stroke 不释放
    const isMh       = mode === 'mh';
    const isBrody    = mode === 'brody';
    const isMyotonia = mode === 'myotonia';
    const inRecoveryPhase = t > 45;

    /* phase 近似驱动 bindStrength (替代直接用 audio engine 的 currentAudioPhase) */
    const phaseBindStrength =
      t < 5  ? 0.0
    : t < 15 ? 0.28
    : t < 26 ? 0.55
    : t < 30 ? 0.78
    : t < 42 ? 1.0
    : t < 45 ? 0.55
    :          0.18;
    const bindStrength = saturate(phaseBindStrength * (0.4 + caRatio * 0.7));

    /* 每 head 的循环周期 ∝ 1/xbFreq (xbFreq 高则更快) */
    const cycleSpeed = Math.max(xbFreq, 0.6) * 0.6;  /* 0.36 - ~5 cycles/sec */

    myosinHeadRefs.current.forEach((h, i) => {
      if (!h || !h.group) return;
      const sign = h.sign;

      /* 每 head 独立 phaseOffset — 错峰, 避免 24 个齐刷 */
      const offsetSeed = i * 0.83 + Math.sin(i * 1.7) * 0.31;
      const cyclePhase = (t * cycleSpeed + offsetSeed) % 1;

      /* 该 head 是否进入 cycle (vs 停在 detached) — 概率 = bindStrength × bias */
      let bindBias = 1.0;
      if (isMh)                                                bindBias *= 1.32;
      if (isMyotonia && inRecoveryPhase) {
        /* Myotonia: 30% head 强制进入 attached/stroke (卡住) */
        const stuck = (Math.sin(i * 0.91) + 1) * 0.5 < 0.3;
        if (stuck) bindBias = 1.6;
      }
      const headBindable = (bindStrength * bindBias) > ((Math.sin(i * 1.13) + 1) * 0.5) * 0.55;

      let tilt, extend, glowOpacity;
      if (!headBindable) {
        /* Detached — 略抬起, 完全无 glow */
        tilt        = 0.0;
        extend      = 0.05;
        glowOpacity = 0;
      } else if (cyclePhase < 0.20) {
        /* Detached 阶段 (周期内 idle) */
        tilt        = 0.0;
        extend      = 0.04;
        glowOpacity = 0;
      } else if (cyclePhase < 0.40) {
        /* Reaching — 头部弯向 actin, glow 渐起 */
        const r = (cyclePhase - 0.20) / 0.20;
        tilt        = lerp(0.0, -0.18, r);
        extend      = lerp(0.04, -0.01, r);
        glowOpacity = lerp(0, 0.42, r);
      } else if (cyclePhase < 0.55) {
        /* Attached — 接触 actin, glow 强 */
        tilt        = -0.18;
        extend      = -0.02;
        glowOpacity = 0.62;
      } else if (cyclePhase < 0.75) {
        /* Power stroke — 后摆 (拉动 actin), glow 维持 */
        const r = (cyclePhase - 0.55) / 0.20;
        tilt        = lerp(-0.18, +0.32, r);
        extend      = lerp(-0.02, -0.04, r);
        glowOpacity = lerp(0.62, 0.55, r);
      } else {
        /* Release — 头部弹回, glow 衰减 */
        const r = (cyclePhase - 0.75) / 0.25;
        /* Brody recovery: release 减速 (glow 拖着) */
        const releaseRate = (isBrody && inRecoveryPhase) ? r * 0.45 : r;
        tilt        = lerp(+0.32, 0.0, releaseRate);
        extend      = lerp(-0.04, 0.05, releaseRate);
        glowOpacity = lerp(0.55, 0, releaseRate);
      }

      /* Tilt 方向: upper head (sign=+1) 用 tilt 原值; lower (sign=-1) 反向, 看起来对称 */
      const targetRotZ = tilt * sign;
      h.group.rotation.z = THREE.MathUtils.lerp(h.group.rotation.z, targetRotZ, 0.18);
      h.group.position.y = THREE.MathUtils.lerp(h.group.position.y, extend * sign, 0.18);

      if (h.glow && h.glow.material) {
        h.glow.material.opacity = THREE.MathUtils.lerp(h.glow.material.opacity, glowOpacity, 0.22);
      }
    });

    // 3) Ca²⁺ 浓度 → troponin 颜色 + 大小脉动 (遍历 4 套, 共 24 颗)
    const trUnitPulse = 1 + Math.sin(t * 8) * caRatio * 0.15;
    ASSEMBLY_KEYS.forEach((key) => {
      actinAssemblyRefs.current[key].troponins.forEach((r) => {
        if (!r || !r.material) return;
        r.material.color.setRGB(
          0.3725 + caRatio * 0.4157,
          0.6588 - caRatio * 0.0549,
          0.8275 - caRatio * 0.5373,
        );
        r.material.emissive.copy(r.material.color);
        r.material.emissiveIntensity = 0.32 + caRatio * 0.85;
        r.scale.setScalar(trUnitPulse);
      });
    });

    // 4) Ca²⁺ → T 管 / SR 发光
    [tTubeRefL.current, tTubeRefR.current].forEach((r) => {
      if (r && r.material) {
        r.material.emissiveIntensity = 0.4 + caRatio * 1.6;
      }
    });
    /* SERCA 回收脉冲 — D 段 SR 终池呼吸式发光 + 节律性放大, 模拟 Ca²⁺ 被泵回 */
    const recoveryFactor = Math.max(0, Math.min(1, (t - 45) / 5));
    const pumpPhase = recoveryFactor > 0 ? (Math.sin(t * 5) * 0.5 + 0.5) : 0;
    srRefs.current.forEach((r) => {
      if (r && r.material) {
        let intensity = 0.28 + caRatio * 1.3;
        if (recoveryFactor > 0) intensity += recoveryFactor * pumpPhase * 0.7;   /* 泵入辉光 */
        r.material.emissiveIntensity = intensity;
      }
    });

    /* 高亮鼓出 — hover/select 的结构整体平滑放大 1.08 */
    lerpUniformScale(myosinCoreRef.current, highlightScaleTarget('myosin'));
    ASSEMBLY_KEYS.forEach((key) => {
      const a = actinAssemblyRefs.current[key];
      lerpUniformScale(a.actin, highlightScaleTarget('actin'));
      lerpUniformScale(a.tropomyosin, highlightScaleTarget('tropomyosin'));
    });
    lerpUniformScale(tTubeRefL.current, highlightScaleTarget('sr_ttubule'));
    lerpUniformScale(tTubeRefR.current, highlightScaleTarget('sr_ttubule'));
    xbridgeRefs.current.forEach((r) => lerpUniformScale(r, highlightScaleTarget('myosin')));
    /* SR scale = highlight × 泵入呼吸 (recovery 时多一层节律) */
    srRefs.current.forEach((r) => {
      const target = highlightScaleTarget('sr_ttubule') * (1 + recoveryFactor * pumpPhase * 0.14);
      lerpUniformScale(r, target);
    });

    ASSEMBLY_KEYS.forEach((key) => {
      const a = actinAssemblyRefs.current[key];
      addPulse(a.actin, 'actin');
      addPulse(a.tropomyosin, 'tropomyosin');
      a.troponins.forEach((r) => addPulse(r, 'troponin'));
    });
    addPulse(myosinCoreRef.current, 'myosin');
    xbridgeRefs.current.forEach((r) => addPulse(r, 'myosin'));
    addPulse(tTubeRefL.current, 'sr_ttubule');
    addPulse(tTubeRefR.current, 'sr_ttubule');
    srRefs.current.forEach((r) => addPulse(r, 'sr_ttubule'));
    addPulse(caParticlesRef.current, 'calcium');
  });

  return (
    <>
      <Cyclorama />
      <StageLights mode={mode} />
      <StagePlinth glowRef={plinthGlowRef} />
      <OrbitControls
        enablePan={false}
        minDistance={5}
        maxDistance={18}
        enableDamping
        dampingFactor={0.06}
        autoRotate={false}
      />

      <group ref={breathRef} scale={1.13}>
        {/* ============ Z 线 ============ */}
        <ZLine x={-SARC_HALF_LEN - 0.4} />
        <ZLine x={+SARC_HALF_LEN + 0.4} />

        {/* ============ 粗肌丝 myosin (中央) ============ */}
        <mesh
          ref={myosinCoreRef}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
          {...makePointerHandlers('myosin')}
        >
          <cylinderGeometry args={[0.13, 0.13, 2.5, 48]} />
          <meshPhysicalMaterial
            color="#a08055"
            roughness={0.42}
            metalness={0.62}
            clearcoat={0.32}
            clearcoatRoughness={0.38}
            emissive="#3a2c18"
            emissiveIntensity={0.12}
          />
        </mesh>

        {/* ============ 横桥: 12 对 × 2 head = 24 个独立 head, 每个有 stalk + neck + head + binding glow ============ */}
        {Array.from({ length: N_XB_PAIRS }).map((_, i) => {
          const x = -1.05 + (i / (N_XB_PAIRS - 1)) * 2.1;
          return (
            <CrossBridge
              key={`xb-${i}`}
              x={x}
              pairIndex={i}
              groupRef={(r) => (xbridgeRefs.current[i] = r)}
              headRefs={myosinHeadRefs}
              pointerHandlers={makePointerHandlers('myosin')}
            />
          );
        })}

        {/* ============ 细肌丝 actin (4 条: 每侧 上 +0.28 / 下 -0.28, 配合 myosin heads y=±0.30 咬合) ============ */}
        <ActinAssembly assemblyKey="leftTop"  side="left"  yOffset={+0.28} parentRefs={actinAssemblyRefs} makePointerHandlers={makePointerHandlers} />
        <ActinAssembly assemblyKey="leftBot"  side="left"  yOffset={-0.28} parentRefs={actinAssemblyRefs} makePointerHandlers={makePointerHandlers} />
        <ActinAssembly assemblyKey="rightTop" side="right" yOffset={+0.28} parentRefs={actinAssemblyRefs} makePointerHandlers={makePointerHandlers} />
        <ActinAssembly assemblyKey="rightBot" side="right" yOffset={-0.28} parentRefs={actinAssemblyRefs} makePointerHandlers={makePointerHandlers} />

        {/* ============ 三联体: T 管 + SR 终池 ============ */}
        <Triad
          x={-1.5}
          tTubeRef={tTubeRefL}
          srRefs={srRefs}
          idxBase={0}
          pointerHandlers={makePointerHandlers('sr_ttubule')}
        />
        <Triad
          x={+1.5}
          tTubeRef={tTubeRefR}
          srRefs={srRefs}
          idxBase={2}
          pointerHandlers={makePointerHandlers('sr_ttubule')}
        />

        {/* ============ Ca²⁺ 粒子云 ============ */}
        <CaParticles
          ref={caParticlesRef}
          timeseries={timeseries}
          caCol={caCol}
          mode={mode}
          pointerHandlers={makePointerHandlers('calcium')}
        />

        {/* ============ M-line — 肌节中心锚 (myosin 中心标), 极淡暗金 ============ */}
        <MLine />
      </group>

      <EffectComposer multisampling={4}>
        <Bloom intensity={0.5} luminanceThreshold={0.72} luminanceSmoothing={0.36} mipmapBlur />
        <Noise opacity={0.01} />
        <Vignette offset={0.46} darkness={0.3} />
      </EffectComposer>
    </>
  );
}

/* =================== 子组件 =================== */

/**
 * 横桥: 头球 + 桥臂构成一对马达蛋白头部.
 * 上下各一对, 共 4 个 mesh; 整组 ref 由 useFrame 控制 rotation.z + position.y 演动作.
 */
function CrossBridge({ x, pairIndex, groupRef, headRefs, pointerHandlers }) {
  /* 一对横桥 = 上下两个独立 MyosinHead, 每 head 有自己的 group/glow ref, 独立动画 */
  return (
    <group position={[x, 0, 0]} ref={groupRef} {...pointerHandlers}>
      <MyosinHead side="upper" headIndex={pairIndex * 2}     baseX={x} headRefs={headRefs} />
      <MyosinHead side="lower" headIndex={pairIndex * 2 + 1} baseX={x} headRefs={headRefs} />
    </group>
  );
}

/**
 * MyosinHead — 单个肌球蛋白头部
 *   stalk (颈杆)        从 myosin 表面伸出
 *   neckJoint (关节球)  让 head 不像死直柱
 *   head (头球)         真正接触 actin 的部分
 *   bindingGlow         接触点暖金高光, 默认 opacity=0
 *
 * group 整体随 useFrame 动:
 *   rotation.z   控制 reach/stroke 摆动
 *   position.y   控制 extend/retract
 *   bindingGlow.material.opacity 控制结合可见性
 */
function MyosinHead({ side, headIndex, baseX, headRefs }) {
  const sign = side === 'upper' ? 1 : -1;

  /* 注册 ref 到父级数组 */
  const setGroup = (n) => {
    if (!headRefs.current[headIndex]) headRefs.current[headIndex] = {};
    headRefs.current[headIndex].group = n;
    headRefs.current[headIndex].side  = side;
    headRefs.current[headIndex].baseX = baseX;
    headRefs.current[headIndex].sign  = sign;
  };
  const setGlow = (n) => {
    if (!headRefs.current[headIndex]) headRefs.current[headIndex] = {};
    headRefs.current[headIndex].glow = n;
  };

  return (
    <group ref={setGroup}>
      {/* Stalk 颈杆 — 从 myosin 表面 (y=0) 伸到 y=±0.24, 略锥形 */}
      <mesh position={[0, sign * 0.13, 0]} castShadow>
        <cylinderGeometry args={[0.030, 0.044, 0.26, 14]} />
        <meshPhysicalMaterial
          color="#9d7d52"
          roughness={0.42}
          metalness={0.58}
          clearcoat={0.3}
          clearcoatRoughness={0.42}
          emissive="#3a2c18"
          emissiveIntensity={0.1}
        />
      </mesh>
      {/* Neck joint 关节球 — 极小, 让 head 看起来不是死柱 */}
      <mesh position={[0, sign * 0.245, 0]} castShadow>
        <sphereGeometry args={[0.038, 12, 10]} />
        <meshPhysicalMaterial
          color="#a98859"
          roughness={0.36}
          metalness={0.64}
          clearcoat={0.42}
          clearcoatRoughness={0.32}
          emissive="#3a2c18"
          emissiveIntensity={0.1}
        />
      </mesh>
      {/* Head 头球 — 主接触部位 */}
      <mesh position={[0, sign * 0.32, 0]} castShadow>
        <sphereGeometry args={[0.080, 18, 14]} />
        <meshPhysicalMaterial
          color="#b08c5d"
          roughness={0.32}
          metalness={0.7}
          clearcoat={0.46}
          clearcoatRoughness={0.28}
          emissive="#3a2c18"
          emissiveIntensity={0.1}
        />
      </mesh>
      {/* Binding glow — head 顶端暖金辉光, 接触 actin 时点亮 */}
      <mesh ref={setGlow} position={[0, sign * 0.36, 0]}>
        <sphereGeometry args={[0.052, 14, 10]} />
        <meshBasicMaterial
          color="#F4C97A"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/**
 * StageLights — 三层灯 + shadow caster
 *
 *   key   主光       上左暖板   塑造体积
 *   rim   轮廓       后右冷板   勾边/层次
 *   fill  补光       前下暖板   抬暗部
 *   hair  顶部边光   后上暖向   分离背景
 *   foot  脚灯       下方暖光   舞台落地
 *   shadow 投影聚光   上方暖光   castShadow → plinth
 */
function StageLights({ mode }) {
  const keyRef    = useRef();
  const rimRef    = useRef();
  const fillRef   = useRef();
  const footRef   = useRef();
  const shadowRef = useRef();
  const retuneStartRef = useRef(0);

  useEffect(() => {
    retuneStartRef.current = performance.now() / 1000;
  }, [mode]);

  useFrame(() => {
    const elapsed = performance.now() / 1000 - retuneStartRef.current;
    const ramp = Math.max(0, 1 - elapsed / 0.7);
    if (keyRef.current)    keyRef.current.intensity    = 2.8  + ramp * 0.2;
    if (rimRef.current)    rimRef.current.intensity    = 2.05 + ramp * 0.15;
    if (fillRef.current)   fillRef.current.intensity   = 0.85 + ramp * 0.08;
    if (footRef.current)   footRef.current.intensity   = 0.55 + ramp * 0.1;
    if (shadowRef.current) shadowRef.current.intensity = 0.85 + ramp * 0.1;
  });

  return (
    <>
      <ambientLight color="#1a1a22" intensity={0.5} />
      <hemisphereLight color="#F2E8D2" groundColor="#1B1712" intensity={0.4} />

      {/* Key — 上左暖色面光 */}
      <rectAreaLight
        ref={keyRef}
        color="#F4ECD8"
        intensity={2.8}
        position={[-3, 4, 5]}
        rotation={[-0.55, -0.38, -0.15]}
        width={5}
        height={4}
      />

      {/* Rim — 后右冷色面光 (加强, 把肌节从背景里抽出) */}
      <rectAreaLight
        ref={rimRef}
        color="#5FA8D3"
        intensity={2.05}
        position={[4, 2, -3]}
        rotation={[0.42, 0.8, 0.05]}
        width={4}
        height={3}
      />

      {/* Fill — 前下暖色补光 (抬暗部, 不抹平) */}
      <rectAreaLight
        ref={fillRef}
        color="#E2B25A"
        intensity={0.85}
        position={[0, -1.4, 5]}
        rotation={[0.3, 0, 0]}
        width={4}
        height={2}
      />

      {/* Hair / edge — 后上方向光, 把模型从背景里抽出 */}
      <directionalLight position={[0, 4, -4]} intensity={0.9} color="#E6BB68" />

      {/* Foot — 暖金脚灯 (减弱, 圆台不需要被它再点亮) */}
      <pointLight ref={footRef} position={[0, -2, 3]} intensity={0.55} color="#C99A4A" />

      {/* Shadow caster — 顶部投影聚光 (减弱, 投影柔和不抢眼) */}
      <spotLight
        ref={shadowRef}
        position={[-1.5, 6, 2.5]}
        angle={Math.PI / 4.5}
        penumbra={0.85}
        intensity={0.85}
        color="#F4ECD8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0008}
      />

      {/* Hero spot — 中心聚光, 把肌节再往前推一档 */}
      <spotLight
        position={[0, 2.4, 4.5]}
        angle={Math.PI / 5.5}
        penumbra={0.6}
        intensity={1.0}
        color="#F4ECD8"
        target-position={[0, 0, 0]}
      />
    </>
  );
}

/**
 * StagePlinth — 极克制的承托:暗哑黑金 + 仪器刻度细环
 *
 *  设计原则:让圆台 "感觉到" 而不是 "看见", 它只是模型脚下的暗影承托,
 *  不能比肌节本身更抢眼.
 */
function StagePlinth({ glowRef }) {
  return (
    <group position={[0, -1.05, 0]}>
      {/* 外侧极弱辉光 (Ca 联动, 只在张力高时浮现) */}
      <mesh ref={glowRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.32, 2.78, 96]} />
        <meshBasicMaterial color="#7a5f30" transparent opacity={0.12} />
      </mesh>

      {/* 主圆盘 — 极哑光黑金, 只接投影, 不反光 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow>
        <ringGeometry args={[1.78, 2.32, 96]} />
        <meshPhysicalMaterial
          color="#080809"
          roughness={0.62}
          metalness={0.16}
          clearcoat={0.1}
          clearcoatRoughness={0.62}
        />
      </mesh>

      {/* 中心矮圆盘 — 比外环再深一档, 制造层次 */}
      <mesh position={[0, -0.015, 0]} receiveShadow>
        <cylinderGeometry args={[1.78, 1.82, 0.04, 96]} />
        <meshPhysicalMaterial
          color="#060607"
          roughness={0.65}
          metalness={0.14}
          clearcoat={0.08}
          clearcoatRoughness={0.7}
        />
      </mesh>

      {/* 暗金发丝边 — 极细, 像精密仪器 chamfer */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[1.78, 1.792, 96]} />
        <meshBasicMaterial color="#7a5f30" transparent opacity={0.42} />
      </mesh>

      {/* 内圈仪器刻度环 — 比外边更细, 让圆台有 "测量装置" 感 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]}>
        <ringGeometry args={[1.42, 1.428, 64]} />
        <meshBasicMaterial color="#5e4a26" transparent opacity={0.32} />
      </mesh>
    </group>
  );
}

/**
 * Cyclorama — 后景幕布, 提供舞台纵深与暗角渐变
 */
function Cyclorama() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    uniforms: {
      centerColor: { value: new THREE.Color('#27243a') },
      edgeColor:   { value: new THREE.Color('#08080c') },
      bottomColor: { value: new THREE.Color('#16110d') },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 centerColor;
      uniform vec3 edgeColor;
      uniform vec3 bottomColor;
      void main() {
        vec2 centered = vUv - vec2(0.5, 0.55);
        float radial = smoothstep(0.05, 0.72, length(centered));
        vec3 color = mix(centerColor, edgeColor, radial);
        float bottom = smoothstep(0.42, 0.0, vUv.y);
        color = mix(color, bottomColor, bottom * 0.88);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  }), []);

  return (
    <mesh position={[0, 0.3, -5.4]} scale={[14, 8.5, 1]} renderOrder={-10}>
      <planeGeometry args={[1, 1, 1, 1]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

/**
 * M-line — 肌节中心锚点, 极细暗金竖线
 *   解剖学上 M-line 是 myosin 中央的相互锚定结构;
 *   这里只做一根淡薄的视觉标记, 让观众看出肌节有"中心轴"
 */
function MLine() {
  return (
    <mesh position={[0, 0, 0]}>
      <boxGeometry args={[0.018, 0.62, 0.62]} />
      <meshPhysicalMaterial
        color="#C99A4A"
        roughness={0.32}
        metalness={0.7}
        clearcoat={0.42}
        emissive="#3a2c18"
        emissiveIntensity={0.18}
        transparent
        opacity={0.45}
      />
    </mesh>
  );
}

/**
 * Z 线 — 磨砂蓝亚克力展板 + 极细发丝金色边
 *
 *   主体: transmission 0.36 + clearcoat → 像医学展板的半透磨砂玻璃,
 *         边缘有冷光, 表面会被舞台光润色, 不像纯色挡板
 *   端帽: 比之前更窄更哑, 只是发丝级金边, 不抢主结构
 */
function ZLine({ x }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.06, 1.5, 1.5]} />
        <meshPhysicalMaterial
          color="#a8c5d8"
          roughness={0.4}
          metalness={0.05}
          clearcoat={0.55}
          clearcoatRoughness={0.22}
          transmission={0.36}
          thickness={0.32}
          ior={1.42}
          emissive="#3a6b8a"
          emissiveIntensity={0.18}
          transparent
          opacity={0.92}
        />
      </mesh>
      {/* 上端帽 — 极窄暗金切面 */}
      <mesh position={[0, 0.78, 0]} castShadow>
        <boxGeometry args={[0.1, 0.04, 1.6]} />
        <meshPhysicalMaterial
          color="#9d7a3c"
          roughness={0.46}
          metalness={0.55}
          clearcoat={0.36}
          clearcoatRoughness={0.34}
        />
      </mesh>
      {/* 下端帽 */}
      <mesh position={[0, -0.78, 0]} castShadow>
        <boxGeometry args={[0.1, 0.04, 1.6]} />
        <meshPhysicalMaterial
          color="#9d7a3c"
          roughness={0.46}
          metalness={0.55}
          clearcoat={0.36}
          clearcoatRoughness={0.34}
        />
      </mesh>
    </group>
  );
}

/**
 * Actin 装配体: 主轴 + tropomyosin 螺旋 + 6 颗 troponin
 *
 *   actin:        暖色绒面 (sheen + emissive)
 *   tropomyosin:  微透磨砂 (transmission 0.22)
 *   troponin:     凝胶质感 (clearcoat + transmission 0.1)
 *
 * yOffset 决定本装配在 Y 轴的位置 (±0.28),
 * 让 cross-bridge heads (y=±0.30) 视觉上"咬合"在 actin 上.
 *   yOffset > 0  → 上侧装配, tropomyosin 默认 y=+0.34, troponin y=+0.41
 *   yOffset < 0  → 下侧装配, tropomyosin 默认 y=-0.34, troponin y=-0.41
 */
function ActinAssembly({ assemblyKey, side, yOffset, parentRefs, makePointerHandlers }) {
  const baseX = side === 'left' ? -SARC_HALF_LEN : +SARC_HALF_LEN;
  const sign = yOffset >= 0 ? 1 : -1;
  const tropoY = yOffset + sign * 0.06;
  const tnY    = yOffset + sign * 0.13;

  const setActin       = (r) => { parentRefs.current[assemblyKey].actin = r; };
  const setTropomyosin = (r) => { parentRefs.current[assemblyKey].tropomyosin = r; };
  const setTroponin    = (i) => (r) => { parentRefs.current[assemblyKey].troponins[i] = r; };

  return (
    <>
      <mesh
        ref={setActin}
        position={[baseX, yOffset, 0]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        receiveShadow
        {...makePointerHandlers('actin')}
      >
        <cylinderGeometry args={[0.05, 0.05, 1.9, 32]} />
        <meshPhysicalMaterial
          color={ACTIN_COLOR}
          roughness={0.55}
          metalness={0.05}
          clearcoat={0.18}
          clearcoatRoughness={0.55}
          sheen={0.32}
          sheenRoughness={0.4}
          sheenColor={new THREE.Color('#E58465')}
          emissive="#552818"
          emissiveIntensity={0.18}
        />
      </mesh>

      <mesh
        ref={setTropomyosin}
        position={[baseX, tropoY, 0]}
        rotation={[0, 0, Math.PI / 2]}
        {...makePointerHandlers('tropomyosin')}
      >
        <cylinderGeometry args={[0.025, 0.025, 1.85, 20]} />
        <meshPhysicalMaterial
          color="#9a948a"
          roughness={0.4}
          metalness={0.05}
          transmission={0.22}
          thickness={0.4}
          ior={1.4}
          emissive="#2a2522"
          emissiveIntensity={0.06}
        />
      </mesh>

      {Array.from({ length: N_TROPONIN }).map((_, i) => {
        const offset = -0.85 + (i / (N_TROPONIN - 1)) * 1.7;
        return (
          <mesh
            key={`tn-${assemblyKey}-${i}`}
            ref={setTroponin(i)}
            position={[baseX + offset, tnY, 0]}
            userData={{ baseX: offset }}
            castShadow
            {...makePointerHandlers('troponin')}
          >
            <sphereGeometry args={[0.07, 24, 18]} />
            <meshPhysicalMaterial
              color="#5FA8D3"
              roughness={0.18}
              metalness={0.08}
              clearcoat={0.55}
              clearcoatRoughness={0.18}
              transmission={0.1}
              thickness={0.15}
              emissive="#5FA8D3"
              emissiveIntensity={0.32}
            />
          </mesh>
        );
      })}
    </>
  );
}

/**
 * 三联体 — T 管 (磨砂半透) + 两侧 SR 终池 (磨砂金圈)
 */
function Triad({ x, tTubeRef, srRefs, idxBase, pointerHandlers }) {
  return (
    <group position={[x, 0, 0]}>
      {/* T 管 — 磨砂半透圆柱 */}
      <mesh ref={tTubeRef} castShadow {...pointerHandlers}>
        <cylinderGeometry args={[0.05, 0.05, 2.4, 24]} />
        <meshPhysicalMaterial
          color="#bfb6a4"
          roughness={0.32}
          metalness={0.1}
          transmission={0.32}
          thickness={0.5}
          ior={1.4}
          emissive="#5FA8D3"
          emissiveIntensity={0.4}
        />
      </mesh>

      {/* SR 终池 — 磨砂金圈, 双圈夹 T 管 */}
      <mesh
        ref={(r) => (srRefs.current[idxBase] = r)}
        position={[-0.18, 0, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        {...pointerHandlers}
      >
        <torusGeometry args={[0.55, 0.06, 18, 36]} />
        <meshPhysicalMaterial
          color="#C99A4A"
          roughness={0.34}
          metalness={0.1}
          transmission={0.4}
          thickness={0.4}
          ior={1.42}
          emissive="#C99A4A"
          emissiveIntensity={0.38}
          transparent
          opacity={0.85}
        />
      </mesh>
      <mesh
        ref={(r) => (srRefs.current[idxBase + 1] = r)}
        position={[+0.18, 0, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        {...pointerHandlers}
      >
        <torusGeometry args={[0.55, 0.06, 18, 36]} />
        <meshPhysicalMaterial
          color="#C99A4A"
          roughness={0.34}
          metalness={0.1}
          transmission={0.4}
          thickness={0.4}
          ior={1.42}
          emissive="#C99A4A"
          emissiveIntensity={0.38}
          transparent
          opacity={0.85}
        />
      </mesh>
    </group>
  );
}

/**
 * Ca²⁺ 粒子云 — instanced icosahedron, 发光 + toneMapped=false 让亮点穿透色调映射
 *
 * 每个粒子 source (SR 附近) → target (actin troponin 附近)
 * Ca 浓度高 → 粒子位置插值靠近 target, 同时 visScale 放大
 */
const N_PARTICLES = 220;

const CaParticles = React.forwardRef(function CaParticles({ timeseries, caCol, mode, pointerHandlers }, forwardedRef) {
  const meshRef = useRef();

  const seedData = useMemo(() => {
    const out = [];
    for (let i = 0; i < N_PARTICLES; i++) {
      const side    = Math.random() < 0.5 ? -1 : 1;
      const sourceX = side * 1.5 + (Math.random() - 0.5) * 0.4;
      const sourceY = (Math.random() - 0.5) * 1.4;
      const sourceZ = (Math.random() - 0.5) * 1.4;
      const targetX = side * (0.6 + Math.random() * 1.4);
      const targetY = 0.12 + (Math.random() - 0.5) * 0.18;
      const targetZ = (Math.random() - 0.5) * 0.5;
      out.push({
        source: [sourceX, sourceY, sourceZ],
        target: [targetX, targetY, targetZ],
        seed:   Math.random() * 100,
      });
    }
    return out;
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    if (!meshRef.current || !timeseries || !timeseries[caCol]) return;
    const t   = Tone.getTransport().seconds;
    const idx = Math.min(Math.floor(t * 1000 / DT_MS), timeseries[caCol].length - 1);
    if (idx < 0) return;
    const ca       = Math.min(timeseries[caCol][idx] || 0, 3.0);
    const caRatio  = Math.min(ca / 1.5, 1.0);

    /* 模式行为 — Ca²⁺ 粒子的"释放 / 残留 / stutter" */
    const recoveryFactor = Math.max(0, Math.min(1, (t - 45) / 5));
    const isBrody    = mode === 'brody';
    const isMh       = mode === 'mh';
    const isMyotonia = mode === 'myotonia';

    /* MH 整体粒子密度提升 — Ca 失控视觉化 */
    const densityBoost = isMh ? 1.45 : 1.0;

    seedData.forEach((p, i) => {
      const phaseShift = Math.sin(t * 1.5 + p.seed) * 0.12;
      let tPos = Math.max(0, Math.min(1, caRatio + phaseShift));

      /* Brody 残留 — recovery 段 tPos 不完全回到 0, 部分粒子滞留在 actin 一侧 */
      if (isBrody && recoveryFactor > 0) {
        tPos = Math.max(tPos, 0.22 * recoveryFactor);
      }

      /* Myotonia stutter — recovery 段位置乱跳, 像反复被拉回 */
      if (isMyotonia && recoveryFactor > 0) {
        const stutter = Math.sin(t * 6 + p.seed * 1.7);
        if (stutter > 0.55) tPos = Math.min(1, tPos + 0.18);
      }

      const wob = Math.sin(t * 4 + p.seed) * 0.06;
      const x = THREE.MathUtils.lerp(p.source[0], p.target[0], tPos) + wob;
      const y = THREE.MathUtils.lerp(p.source[1], p.target[1], tPos) + wob * 0.7;
      const z = THREE.MathUtils.lerp(p.source[2], p.target[2], tPos);

      dummy.position.set(x, y, z);
      let visScale = ca > 0.05 ? 0.05 + ca * 0.045 : 0;
      visScale *= densityBoost;

      /* Brody 残留可见度 — recovery 段保留最低粒子尺寸 */
      if (isBrody && recoveryFactor > 0 && tPos > 0.05) {
        visScale = Math.max(visScale, 0.06 * recoveryFactor);
      }

      dummy.scale.setScalar(visScale);
      dummy.rotation.set(p.seed + t * 0.6, p.seed * 0.7 + t * 0.4, 0);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={(node) => {
        meshRef.current = node;
        if (typeof forwardedRef === 'function') forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      }}
      args={[null, null, N_PARTICLES]}
      {...pointerHandlers}
    >
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial
        color="#7FCBF0"
        emissive="#7FCBF0"
        emissiveIntensity={1.6}
        transparent
        opacity={0.95}
        toneMapped={false}
      />
    </instancedMesh>
  );
});

/* ============== Helpers ============== */
function saturate(x) { return Math.max(0, Math.min(1, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
