/**
 * 操作音效的小合成器：点按钮、选场次、开门、敲蛋……每一下的声音，全部是用 Web Audio 现场合成的，不带任何录音。
 *
 * 用法：const box = SfxKit.create(音频上下文)；box.play("tap") 就是放一下，名字见下面 SOUNDS 里的键。
 * 大一点的声音（开门、彩蛋裂开、荧光棒亮起来……）放的时候返回 true，调用的人好让背景音乐让一下路。
 *
 * 一个声音是怎么来的（所以不是干巴巴的"哔"一声）：
 *   1. 碰到的那一下：几毫秒到几十毫秒的噪声，像指节碰到木头、纸、金属的那一下；
 *   2. 身体：一个音高在滑的波（正弦、三角波、锯齿），底下再垫一层 150 赫兹上下的低音，手机的小喇叭也听得见；
 *   3. 尾巴：整个合成器的输出先过一道软削波（像小功放，声音圆、也不破音）、一道压缩，再分一路进一间小房间的混响，最后过一道限幅。
 * 每个声音多响是照着一张"响度表"一个个量出来的（见下面的 LEVEL），比背景音乐略响一点，连着点也不会一下子炸一下。
 * 有音高的声音都在 C 大调五声音阶里，连着响、和背景音乐一起响都不打架。
 */
const SfxKit = (() => {
  /** 软削波的曲线：小的稍微放大一点，大的压扁，最尖的地方到不了满刻度 */
  function softCurve(amount) {
    const n = 1024;
    const curve = new Float32Array(n);
    const top = Math.tanh(amount);
    for (let i = 0; i < n; i += 1) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * amount) / top;
    }
    return curve;
  }

  /** 两秒长的噪声，循环着用。白噪声是沙沙的；粉红噪声低的多、高的少，像风声、纸声，没那么刺 */
  function noiseBuffer(ctx, pink) {
    const length = Math.round(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (!pink) {
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return buffer;
    }
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  /**
   * 一间小房间的混响：0.8 秒越来越轻的噪声，左右两个声道各是各的（声音就有了一点宽度）；
   * 头十几毫秒空着，紧跟着稀稀拉拉几下早期反射。最后把总的能量归一，尾巴不会盖过正声
   */
  function roomBuffer(ctx) {
    const rate = ctx.sampleRate;
    const length = Math.round(rate * 0.8);
    const buffer = ctx.createBuffer(2, length, rate);
    let energy = 0;
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let soft = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        soft = soft * 0.55 + (Math.random() * 2 - 1) * 0.45;
        data[i] = i < rate * 0.014 ? 0 : soft * Math.pow(1 - t, 2.8);
        energy += data[i] * data[i];
      }
      [[0.017, 0.9], [0.024, 0.6], [0.033, 0.45], [0.046, 0.3]].forEach(([sec, level], k) => {
        const at = Math.round(rate * (sec + (ch ? 0.0011 * (k % 2 ? 1 : -1) : 0)));
        for (let n = 0; n < 14; n += 1) data[at + n] += (Math.random() * 2 - 1) * level * (1 - n / 14);
      });
    }
    const scale = 1 / Math.sqrt(energy / 2 || 1);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i += 1) data[i] *= scale;
    }
    return buffer;
  }

  /**
   * 最外面的一道保险：到 -3.6 分贝以前原样通过，再往上的软软地压住，最高到 -1.3 分贝。
   * 限幅器对头一两毫秒的尖峰拦不完全（手机的小喇叭一破音就很刺），所以最后再过这一道
   */
  function ceilingCurve() {
    const n = 4097;
    const curve = new Float32Array(n);
    const knee = 0.66;
    const room = 0.22;
    for (let i = 0; i < n; i += 1) {
      const x = Math.abs((i / (n - 1)) * 2 - 1);
      const y = x <= knee ? x : knee + room * Math.tanh((x - knee) / room);
      curve[i] = i < (n - 1) / 2 ? -y : y;
    }
    return curve;
  }

  /** 包络：attack 秒从 0 冲到 level，停 hold 秒，再一路衰减到 length 秒（最后留一小段直直落到 0，不留尾巴） */
  function envelope(param, t, attack, hold, length, level) {
    const a = Math.max(0.0005, Math.min(attack, length * 0.6));
    const end = t + length;
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(level, t + a);
    const h = Math.max(0, Math.min(hold, length - a - 0.01));
    if (h > 0) param.setValueAtTime(level, t + a + h);
    param.exponentialRampToValueAtTime(Math.max(0.00001, level * 0.001), end);
    param.linearRampToValueAtTime(0, end + 0.008);
  }

  /** 把一串节点首尾相接、最后一个接到这一下自己的软削波上；放完了整串拆掉。extra 是不在这一串里、但也要一起拆的 */
  function finish(s, source, chain, extra) {
    let prev = source;
    for (const node of chain) {
      prev.connect(node);
      prev = node;
    }
    prev.connect(s.drive);
    source.addEventListener("ended", () => {
      for (const node of [source, ...chain, ...(extra || [])]) node.disconnect();
    });
  }

  /** 声道位置：pan 是 -1（最左）到 1（最右）；浏览器不支持立体声声像的时候就直接出声 */
  function panNode(s, pan) {
    if (!pan || typeof s.ctx.createStereoPanner !== "function") return null;
    const node = s.ctx.createStereoPanner();
    node.pan.value = Math.max(-1, Math.min(1, pan));
    return node;
  }

  const jitter = (hz) => hz * (1 + (Math.random() - 0.5) * 0.006);

  /**
   * 一个音：从 hz 出发，glide 秒（不说就是响多久滑多久）滑到 hzTo（0 是不滑）。
   * tone / toneTo：过一道低通，滤波器的频率也能滑（音色暗一点、圆一点）；vib：一边响一边发抖（{ hz, depth }，弹簧那种）；
   * pan：偏左还是偏右
   */
  function tone(s, o) {
    const { ctx } = s;
    const t = s.now + (o.at || 0);
    const length = o.length || 0.1;
    const level = o.level || 0.1;
    const osc = ctx.createOscillator();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.hz, t);
    if (o.hzTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.hzTo), t + (o.glide || length));
    const gain = ctx.createGain();
    envelope(gain.gain, t, o.attack || 0.004, o.hold || 0, length, level);
    const chain = [];
    const extra = [];
    let head = osc;
    if (o.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = o.vib.hz || 16;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(o.hz * (o.vib.depth || 0.05), t);
      depth.gain.exponentialRampToValueAtTime(o.hz * 0.001, t + length);
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + length + 0.03);
      extra.push(lfo, depth);
    }
    if (o.tone) {
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.Q.value = 0.6;
      lowpass.frequency.setValueAtTime(o.tone, t);
      if (o.toneTo) lowpass.frequency.exponentialRampToValueAtTime(o.toneTo, t + length);
      osc.connect(lowpass);
      head = lowpass;
      chain.push(lowpass);
    }
    head.connect(gain);
    chain.push(gain);
    const pan = panNode(s, o.pan);
    if (pan) chain.push(pan);
    finish(s, osc, chain, extra);
    osc.start(t);
    osc.stop(t + length + 0.03);
  }

  /**
   * 一阵沙沙声 / 风声：噪声过一遍滤波器，滤波器的频率从 hz 滑到 hzTo（0 是不滑）。
   * type 是滤波器的种类（bandpass 带通 / highpass 高通 / lowpass 低通），q 越大越"窄"；pink 用粉红噪声；pan 偏左还是偏右
   */
  function hiss(s, o) {
    const { ctx } = s;
    if (!s.white) {
      s.white = noiseBuffer(ctx, false);
      s.pink = noiseBuffer(ctx, true);
    }
    const t = s.now + (o.at || 0);
    const length = o.length || 0.1;
    const level = o.level || 0.1;
    const src = ctx.createBufferSource();
    src.buffer = o.pink ? s.pink : s.white;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type || "bandpass";
    filter.Q.value = o.q == null ? 1 : o.q;
    filter.frequency.setValueAtTime(o.hz || 1000, t);
    if (o.hzTo) filter.frequency.exponentialRampToValueAtTime(Math.max(30, o.hzTo), t + length);
    const gain = ctx.createGain();
    envelope(gain.gain, t, o.attack || 0.003, o.hold || 0, length, level);
    const chain = [filter, gain];
    const pan = panNode(s, o.pan);
    if (pan) chain.push(pan);
    finish(s, src, chain);
    src.start(t, Math.random() * 1.5);
    src.stop(t + length + 0.03);
  }

  /** 钟琴 / 铃铛那样的一个音：基音之外还有几根越亮、消失得越快的泛音（每一次的音高差几个音分，连着响不觉得是同一个录音） */
  function bell(s, o) {
    const level = o.level || 0.1;
    const length = o.length || 0.4;
    const hz = jitter(o.hz);
    [[1, 1, 1], [2, 0.36, 0.5], [2.76, 0.2, 0.3], [5.4, 0.08, 0.14]].forEach(([ratio, mix, len]) => {
      tone(s, { hz: hz * ratio, length: length * len, level: level * mix, at: o.at, attack: 0.002, pan: o.pan });
    });
  }

  /** 沉沉的一下：音高掉下去的低音（鼓面、门板、地板），前面带一点碰到的声音。手机小喇叭听得见的那部分在 150 赫兹上下，所以从这里起 */
  function thump(s, o) {
    const level = o.level || 0.4;
    tone(s, { hz: o.hz || 150, hzTo: o.hzTo || 48, length: o.length || 0.2, level, at: o.at, attack: 0.003 });
    hiss(s, { hz: 1500, q: 1, length: 0.014, level: level * 0.35, at: o.at });
  }

  /** 每一个声音。返回 true 的是大声音 */
  const SOUNDS = {
    // 普通按钮：指节敲了一下木头或纸板——碰到的那一下 + 一点共鸣
    tap: (s) => {
      hiss(s, { hz: 4600, q: 1.3, length: 0.012, level: 0.5 });
      tone(s, { hz: 1180, hzTo: 940, length: 0.06, level: 0.42, attack: 0.0015 });
      tone(s, { hz: 250, hzTo: 210, length: 0.055, level: 0.3, attack: 0.0015 });
    },
    // 选中：两个亮亮的音往上（C → E）
    select: (s) => {
      hiss(s, { hz: 5200, q: 1.4, length: 0.01, level: 0.35 });
      bell(s, { hz: 1046.5, length: 0.2, level: 0.3 });
      bell(s, { hz: 1318.5, length: 0.3, level: 0.3, at: 0.055 });
    },
    // 取消：两个音往下（E → C）
    deselect: (s) => {
      hiss(s, { hz: 4800, q: 1.4, length: 0.01, level: 0.3 });
      bell(s, { hz: 1318.5, length: 0.18, level: 0.28 });
      bell(s, { hz: 1046.5, length: 0.26, level: 0.28, at: 0.05 });
    },
    // 翻到下一页 / 换一张纸：一阵风从左吹到右，底下垫一点低音
    whoosh: (s) => {
      hiss(s, { pink: true, hz: 380, hzTo: 3400, q: 0.9, length: 0.36, level: 0.9, attack: 0.13 });
      hiss(s, { hz: 6200, hzTo: 9500, q: 0.7, length: 0.2, level: 0.1, attack: 0.07, at: 0.08, pan: 0.4 });
      tone(s, { hz: 196, hzTo: 392, type: "triangle", length: 0.18, level: 0.1, attack: 0.05, tone: 1400, pan: -0.3 });
    },
    // 卡片翻面：纸"沙"的一下，跟上轻轻的第二天
    flip: (s) => {
      hiss(s, { pink: true, type: "highpass", hz: 2200, length: 0.075, level: 1.0, attack: 0.002 });
      hiss(s, { hz: 1500, hzTo: 2800, q: 1, length: 0.055, level: 0.5, at: 0.03 });
      tone(s, { hz: 170, hzTo: 105, length: 0.05, level: 0.14, at: 0.03 });
    },
    // 机械的一下（把手按下去）
    click: (s) => {
      hiss(s, { hz: 4300, q: 2, length: 0.012, level: 0.9 });
      tone(s, { hz: 260, hzTo: 120, type: "square", length: 0.03, level: 0.22, attack: 0.001, tone: 1900 });
      hiss(s, { hz: 1250, q: 1.2, length: 0.035, level: 0.4, at: 0.004 });
    },
    // 中途松手，把手弹回去：嘣——
    spring: (s) => {
      hiss(s, { hz: 3000, q: 1.6, length: 0.014, level: 0.4 });
      tone(s, { hz: 520, hzTo: 290, type: "triangle", length: 0.36, level: 0.4, attack: 0.003, vib: { hz: 19, depth: 0.07 }, tone: 2600 });
      tone(s, { hz: 1040, hzTo: 580, length: 0.2, level: 0.1, vib: { hz: 19, depth: 0.07 } });
    },
    // 锁舌弹开：木头"咔"的一声，沉沉的
    knock: (s) => {
      hiss(s, { hz: 1150, q: 2.4, length: 0.03, level: 1.0 });
      tone(s, { hz: 225, hzTo: 100, length: 0.09, level: 0.7, attack: 0.001 });
      tone(s, { hz: 680, hzTo: 600, length: 0.045, level: 0.16, attack: 0.001 });
      thump(s, { hz: 140, hzTo: 46, length: 0.2, level: 0.5 });
    },
    // 门板一路转过去：又低又长的风 + 吱吱呀呀的几下（门开多久，声音就拖多久）
    door: (s, ms) => {
      const length = Math.min(1.5, Math.max(0.3, ((ms || 1200) / 1000) * 0.62));
      hiss(s, { pink: true, hz: 240, hzTo: 1000, q: 0.8, length, level: 0.8, attack: 0.09 });
      tone(s, { hz: 78, hzTo: 124, type: "sawtooth", length: length * 0.9, level: 0.3, attack: 0.1, tone: 560, toneTo: 340 });
      tone(s, { hz: 48, hzTo: 62, length, level: 0.45, attack: 0.14 });
      for (let i = 0; i < 6; i += 1) hiss(s, { hz: 720 + i * 110, q: 6, length: 0.05, level: 0.3, at: 0.08 + (i * (length - 0.2)) / 6 });
      return true;
    },
    // 停在这一天：一串往上亮的钟琴，从左到右，后面跟着一点碎光
    sparkle: (s) => {
      [1046.5, 1318.5, 1568, 2093].forEach((hz, i) => bell(s, { hz, length: 0.9 - i * 0.08, level: 0.32, at: i * 0.07, pan: -0.4 + i * 0.26 }));
      [2637, 3136, 3520].forEach((hz, i) => tone(s, { hz, length: 0.5, level: 0.07, at: 0.32 + i * 0.05, pan: 0.35 - i * 0.35 }));
      return true;
    },
    // 抽到了不起的东西：一串钟琴往上，底下垫一个和弦
    win: (s) => {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((hz, i) => bell(s, { hz, length: 0.8, level: 0.32, at: i * 0.075, pan: -0.45 + i * 0.22 }));
      [523.25, 659.25, 783.99].forEach((hz, i) => {
        tone(s, { hz, type: "triangle", length: 0.9, level: 0.1, at: 0.3, attack: 0.08, hold: 0.2, tone: 2200, pan: -0.3 + i * 0.3 });
      });
      hiss(s, { pink: true, hz: 5000, hzTo: 9000, q: 0.6, length: 0.6, level: 0.12, attack: 0.2, at: 0.3 });
      return true;
    },
    // 弹出一张卡：泡泡破了一下
    pop: (s) => {
      hiss(s, { hz: 2900, q: 1.6, length: 0.014, level: 0.6 });
      tone(s, { hz: 380, hzTo: 1250, length: 0.08, level: 0.5, attack: 0.002 });
      tone(s, { hz: 165, hzTo: 110, length: 0.05, level: 0.2 });
    },
    // 收起来：软软的"噗"
    shut: (s) => {
      tone(s, { hz: 640, hzTo: 300, length: 0.09, level: 0.4 });
      hiss(s, { type: "lowpass", hz: 1600, hzTo: 500, q: 0.7, length: 0.07, level: 0.6 });
      tone(s, { hz: 130, hzTo: 80, length: 0.06, level: 0.25 });
    },
    // 敲蛋：轻敲的那一下。n ≥ 3 是蛋壳整个炸开，碎壳噼里啪啦掉下来
    // （彩蛋现在是敲一下：按下去先来一声轻的，蛋猛摇、裂纹透光，紧接着炸开来一声重的）
    crack: (s, n) => {
      if (n >= 3) {
        hiss(s, { pink: true, hz: 3200, hzTo: 420, q: 0.8, length: 0.42, level: 1.2, attack: 0.002 });
        hiss(s, { hz: 7000, hzTo: 3000, q: 0.8, length: 0.16, level: 0.4 });
        thump(s, { hz: 150, hzTo: 40, length: 0.4, level: 0.9 });
        for (let i = 0; i < 9; i += 1) hiss(s, { hz: 2400 + Math.random() * 3600, q: 5, length: 0.03, level: 0.22, at: 0.12 + Math.random() * 0.4 });
        return true;
      }
      hiss(s, { hz: 2400 - n * 500, hzTo: 650, q: 1, length: 0.06, level: 0.9 });
      tone(s, { hz: 320, hzTo: 170, length: 0.06, level: 0.45, attack: 0.001 });
      thump(s, { hz: 150, hzTo: 60, length: 0.1, level: 0.5 });
    },
    // 贴照片：快门两下，中间过片
    photo: (s) => {
      [0, 0.075].forEach((at) => {
        hiss(s, { hz: 5400, q: 2.4, length: 0.012, level: 0.9, at });
        hiss(s, { hz: 2300, q: 1.5, length: 0.03, level: 0.5, at: at + 0.003 });
        tone(s, { hz: 220, hzTo: 125, type: "square", length: 0.022, level: 0.18, attack: 0.001, at, tone: 2000 });
      });
      tone(s, { hz: 98, hzTo: 108, type: "sawtooth", length: 0.09, level: 0.1, at: 0.02, attack: 0.02, tone: 900 });
    },
    // 摇盲盒：三下沙锤，里面的小东西碰来碰去
    shake: (s) => {
      [0, 0.16, 0.32].forEach((at, i) => {
        hiss(s, { pink: true, hz: 900 + i * 200, hzTo: 2600, q: 0.9, length: 0.12, level: 0.7, at });
        [1318.5, 1760, 2093].forEach((hz) => tone(s, { hz: jitter(hz), length: 0.07, level: 0.09, at: at + Math.random() * 0.03 }));
        tone(s, { hz: 150, hzTo: 100, length: 0.05, level: 0.2, at });
      });
    },
    // 荧光棒蓄力（1.15 秒，和页面上蓄力的动画一样长）：越升越高的嗡嗡声，哒哒声越来越密
    charge: (s) => {
      tone(s, { hz: 110, hzTo: 640, type: "sawtooth", length: 1.15, level: 0.22, attack: 0.24, tone: 300, toneTo: 2600 });
      hiss(s, { pink: true, hz: 300, hzTo: 2000, q: 0.8, length: 1.15, level: 0.3, attack: 0.4 });
      let at = 0.06;
      for (let i = 0; at < 1.1; i += 1) {
        hiss(s, { hz: 1900 + i * 40, q: 3, length: 0.018, level: 0.3 + i * 0.02, at });
        at += 0.17 * Math.pow(0.91, i);
      }
    },
    // 啪地亮到头：低音的一下 + 冲出去的风 + 白光 + 一串钟琴
    burst: (s) => {
      thump(s, { hz: 170, hzTo: 36, length: 0.5, level: 1.1 });
      hiss(s, { pink: true, hz: 420, hzTo: 5200, q: 0.7, length: 0.5, level: 1.1, attack: 0.004 });
      hiss(s, { hz: 9000, hzTo: 13000, q: 0.7, length: 0.22, level: 0.3 });
      [523.25, 783.99, 1046.5, 1568].forEach((hz, i) => bell(s, { hz, length: 1.3 - i * 0.12, level: 0.36, at: 0.05 + i * 0.055, pan: -0.45 + i * 0.3 }));
      tone(s, { hz: 1046.5, length: 1.2, level: 0.06, at: 0.1, attack: 0.1 });
      tone(s, { hz: 1568, length: 1.1, level: 0.05, at: 0.1, attack: 0.1 });
      return true;
    },
    // 时光机出发：一路往上冲，到了"叮"一下
    launch: (s) => {
      tone(s, { hz: 220, hzTo: 1760, type: "triangle", length: 0.6, level: 0.3, attack: 0.05, tone: 800, toneTo: 6000 });
      hiss(s, { pink: true, hz: 300, hzTo: 4200, q: 0.9, length: 0.6, level: 0.7, attack: 0.1 });
      tone(s, { hz: 46, hzTo: 92, length: 0.6, level: 0.45, attack: 0.1 });
      bell(s, { hz: 2637, length: 0.5, level: 0.2, at: 0.58 });
      return true;
    },
    // 滑条 / 一步步调年份：很轻的一下；连着拖的时候不用每一格都响
    slide: (s) => {
      if (s.now - s.lastSlide < 0.07) return;
      s.lastSlide = s.now;
      hiss(s, { hz: 6200, q: 2.2, length: 0.008, level: 0.35 });
      tone(s, { hz: 2300, hzTo: 2000, length: 0.022, level: 0.14, attack: 0.001 });
    },
  };

  /**
   * 每一个声音过了软削波以后再放大多少倍。短声音（点一下、翻一下）本身没多少能量，要多放大才听得见；
   * 这些数是照着一张"响度表"一个个量出来的（点一下大约 −17 LUFS，荧光棒亮到头大约 −7 LUFS，背景音乐大约 −11），
   * 改了声音的样子或者下面那几道处理以后要重新量。
   * 第一版实际听着偏响，所以整个乘了 0.6（小了约 4.4 分贝）：点一下大约 −21 LUFS，荧光棒亮到头大约 −11，和背景音乐差不多响
   */
  const LEVEL = {
    tap: 3.02,
    select: 0.49,
    deselect: 0.49,
    whoosh: 0.79,
    flip: 1.33,
    click: 9.9,
    spring: 0.72,
    knock: 1.33,
    door: 1.16,
    sparkle: 0.51,
    win: 0.51,
    pop: 3.41,
    shut: 1.89,
    crack: 3.16,
    crack3: 2.59,
    photo: 1.78,
    shake: 0.91,
    charge: 0.93,
    burst: 0.59,
    launch: 1.0,
    slide: 4.7,
  };

  /**
   * 造一台合成器：所有的声音都从 input 进来，过上面说的那几道（压缩 → 混响 → 限幅），直接出到音频上下文上。
   * levels 是临时换掉某个声音的放大倍数用的（校准音量的时候用），不说就用 LEVEL 表
   */
  function create(ctx, { reverb = 0.4, levels } = {}) {
    const input = ctx.createGain();
    // 所有的一下共用一条软削波曲线，但每一下自己过一遍：放大的倍数在它后面，短声音放大很多倍也不会被压得失真
    const curve = softCurve(1.25);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 10;
    comp.ratio.value = 2.5;
    comp.attack.value = 0.008;
    comp.release.value = 0.12;
    // 最后一道限幅：正声和混响合在一起，最响也只到 -2 分贝上下；再过一道保险，尖峰到不了满刻度
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -2;
    limit.knee.value = 2;
    limit.ratio.value = 12;
    limit.attack.value = 0.001;
    limit.release.value = 0.08;
    const safe = ctx.createWaveShaper();
    safe.curve = ceilingCurve();
    safe.oversample = "2x";
    input.connect(comp);
    comp.connect(limit);
    if (reverb > 0 && typeof ctx.createConvolver === "function") {
      const room = ctx.createConvolver();
      room.buffer = roomBuffer(ctx);
      const wet = ctx.createGain();
      wet.gain.value = reverb;
      comp.connect(room);
      room.connect(wet);
      wet.connect(limit);
    }
    limit.connect(safe);
    safe.connect(ctx.destination);
    const gainOf = levels ? Object.assign({}, LEVEL, levels) : LEVEL;
    const s = { ctx, drive: input, now: 0, white: null, pink: null, lastSlide: -1 };
    return {
      ctx,
      /** 放一个声音；arg 是带参数的那几个用的（门开多久、敲第几下）。大的声音返回 true */
      play(name, arg) {
        const sound = SOUNDS[name] || SOUNDS.tap;
        // 这一下自己的软削波和小总线（只管这一下的音量）；放完（连混响的尾巴一起）就都拆掉
        const drive = ctx.createWaveShaper();
        drive.curve = curve;
        drive.oversample = "4x";
        const bus = ctx.createGain();
        bus.gain.value = gainOf[name === "crack" && arg >= 3 ? "crack3" : name] || 1;
        drive.connect(bus);
        bus.connect(input);
        setTimeout(() => {
          drive.disconnect();
          bus.disconnect();
        }, 4000);
        s.drive = drive;
        s.now = ctx.currentTime + 0.004;
        return sound(s, arg) === true;
      },
    };
  }

  return { create };
})();
