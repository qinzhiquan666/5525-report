/**
 * 二维码：把一段文字（一个网址）编成一张二维码的点阵。不依赖任何第三方库，断网也能用。
 * 只做长图末尾那一个二维码用得上的部分：字节模式（文字按 UTF-8 转成字节）、版本 1–10（21×21 到 57×57 格）、四个纠错等级。
 * 做法照着 QR Code 的标准（ISO/IEC 18004）：
 *   文字 → 数据码字（模式 + 字数 + 内容，后面补 terminator 和填充字节）→ 分块，每块算出里德-所罗门纠错码 → 交错成一串码字
 *   → 从右下角起两列一组、上下来回地填进点阵（功能图形占着的格子跳过）→ 八种掩码各试一遍，挑罚分最低的 → 写上格式信息和版本信息
 * 用法：QRCode.encode("https://…", "Q") 得到 { size, version, mask, text, dark(row, col) }；文字太长、版本 10 都放不下时返回 null。
 */
const QRCode = (() => {
  "use strict";

  // 每个版本、每个纠错等级的纠错块，依次是 [块数, 每块一共几个码字, 每块里几个是数据码字]；这一版有两种块时，接着写第二种
  const BLOCKS = {
    1: { L: [1, 26, 19], M: [1, 26, 16], Q: [1, 26, 13], H: [1, 26, 9] },
    2: { L: [1, 44, 34], M: [1, 44, 28], Q: [1, 44, 22], H: [1, 44, 16] },
    3: { L: [1, 70, 55], M: [1, 70, 44], Q: [2, 35, 17], H: [2, 35, 13] },
    4: { L: [1, 100, 80], M: [2, 50, 32], Q: [2, 50, 24], H: [4, 25, 9] },
    5: { L: [1, 134, 108], M: [2, 67, 43], Q: [2, 33, 15, 2, 34, 16], H: [2, 33, 11, 2, 34, 12] },
    6: { L: [2, 86, 68], M: [4, 43, 27], Q: [4, 43, 19], H: [4, 43, 15] },
    7: { L: [2, 98, 78], M: [4, 49, 31], Q: [2, 32, 14, 4, 33, 15], H: [4, 39, 13, 1, 40, 14] },
    8: { L: [2, 121, 97], M: [2, 60, 38, 2, 61, 39], Q: [4, 40, 18, 2, 41, 19], H: [4, 40, 14, 2, 41, 15] },
    9: { L: [2, 146, 116], M: [3, 58, 36, 2, 59, 37], Q: [4, 36, 16, 4, 37, 17], H: [4, 36, 12, 4, 37, 13] },
    10: { L: [2, 86, 68, 2, 87, 69], M: [4, 69, 43, 1, 70, 44], Q: [6, 43, 19, 2, 44, 20], H: [6, 43, 15, 2, 44, 16] },
  };
  // 校正图形（中间的小方块）的中心落在第几行、第几列
  const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  // 格式信息里纠错等级的那两位：L 是 01、M 是 00、Q 是 11、H 是 10
  const LEVEL_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  // 八种掩码：哪些格子的数据要反过来（i 是行，j 是列）
  const MASKS = [
    (i, j) => (i + j) % 2 === 0,
    (i) => i % 2 === 0,
    (i, j) => j % 3 === 0,
    (i, j) => (i + j) % 3 === 0,
    (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0,
    (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0,
    (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0,
    (i, j) => (((i * j) % 3) + ((i + j) % 2)) % 2 === 0,
  ];

  // GF(256) 的指数表和对数表：本原多项式 0x11D，生成元是 2。伽罗瓦域里的加法就是异或，乘法靠这两张表
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (() => {
    let value = 1;
    for (let i = 0; i < 255; i += 1) {
      EXP[i] = value;
      LOG[value] = i;
      value <<= 1;
      if (value & 0x100) value ^= 0x11d;
    }
    for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
  })();

  function gmul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  /** 里德-所罗门纠错码的生成多项式 (x − α^0)(x − α^1)…(x − α^(degree−1))：最低次项排在前面，最高次那一项永远是 1，不写 */
  function rsDivisor(degree) {
    const out = [];
    for (let i = 0; i < degree - 1; i += 1) out.push(0);
    out.push(1);
    let root = 1;
    for (let i = 0; i < degree; i += 1) {
      for (let j = 0; j < out.length; j += 1) {
        out[j] = gmul(out[j], root);
        if (j + 1 < out.length) out[j] ^= out[j + 1];
      }
      root = gmul(root, 2);
    }
    return out;
  }

  /** 一块数据码字除以生成多项式剩下的余数，就是这一块的 degree 个纠错码 */
  function rsRemainder(data, degree) {
    const divisor = rsDivisor(degree);
    const out = divisor.map(() => 0);
    data.forEach((byte) => {
      const factor = byte ^ out.shift();
      out.push(0);
      divisor.forEach((coef, i) => {
        out[i] ^= gmul(coef, factor);
      });
    });
    return out;
  }

  /** 文字转成 UTF-8 的字节（一个码点一个码点地走，emoji 不会被拆成两半） */
  function utf8(str) {
    const out = [];
    for (const ch of String(str)) {
      const cp = ch.codePointAt(0);
      if (cp < 0x80) out.push(cp);
      else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
      else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    }
    return out;
  }

  /** 整张二维码的码字：数据码字按块分好、每块算出纠错码，再交错成一串（先交错数据码字，再交错纠错码） */
  function codewords(bytes, spec, version) {
    const dataCount = spec.reduce((sum, block) => sum + block.count * block.data, 0);
    // 比特流：模式（字节模式是 0100）+ 字数（版本 1–9 用 8 位，10 以上用 16 位）+ 内容；最后补 terminator（最多 4 个 0），再补齐到整字节
    const bits = [];
    const push = (value, length) => {
      for (let i = length - 1; i >= 0; i -= 1) bits.push((value >> i) & 1);
    };
    push(4, 4);
    push(bytes.length, version <= 9 ? 8 : 16);
    bytes.forEach((byte) => push(byte, 8));
    push(0, Math.min(4, dataCount * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    // 剩下的位置用 0xEC、0x11 轮着填满
    for (let i = 0; data.length < dataCount; i += 1) data.push(i % 2 ? 0x11 : 0xec);
    // 分块
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    spec.forEach((block) => {
      for (let i = 0; i < block.count; i += 1) {
        const chunk = data.slice(offset, offset + block.data);
        offset += block.data;
        dataBlocks.push(chunk);
        ecBlocks.push(rsRemainder(chunk, block.total - block.data));
      }
    });
    // 交错：第 i 个码字一轮一轮地取，块短了就跳过
    const out = [];
    const interleave = (lists) => {
      const longest = Math.max(...lists.map((list) => list.length));
      for (let i = 0; i < longest; i += 1) lists.forEach((list) => { if (i < list.length) out.push(list[i]); });
    };
    interleave(dataBlocks);
    interleave(ecBlocks);
    return out;
  }

  /** 格式信息：5 位数据（纠错等级 2 位 + 掩码 3 位）算出 10 位校验，再和 101010000010010 异或 */
  function formatBits(level, mask) {
    const data = (LEVEL_BITS[level] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    return (((data << 10) | rem) ^ 0x5412) & 0x7fff;
  }

  /** 版本信息（版本 7 以上才有）：6 位版本号算出 12 位校验 */
  function versionBits(version) {
    let rem = version;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    return (version << 12) | rem;
  }

  /** 把码字填进点阵：先画功能图形，再填数据、套掩码，最后写格式信息和版本信息。返回一行接一行的一维数组，1 是黑格 */
  function build(version, level, mask, words) {
    const n = 17 + version * 4;
    const dark = new Uint8Array(n * n);
    const fixed = new Uint8Array(n * n); // 功能图形和格式信息占着的格子：数据不放这里，掩码也不套在这里
    const put = (r, c, value) => {
      if (r < 0 || r >= n || c < 0 || c >= n) return;
      dark[r * n + c] = value;
      fixed[r * n + c] = 1;
    };
    // 三个角上的定位图形，连着外面一圈白色的分隔
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(([r0, c0]) => {
      for (let r = -1; r <= 7; r += 1) {
        for (let c = -1; c <= 7; c += 1) {
          const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3)); // 0、1 是中间的方块，2 是白圈，3 是黑框，4 是白边
          put(r0 + r, c0 + c, ring === 0 || ring === 1 || ring === 3 ? 1 : 0);
        }
      }
    });
    // 校正图形：和定位图形重合的那几个不画。要先于时序图形画：版本 7 以上有两个校正图形正好落在时序图形的那一行、那一列上
    const centers = ALIGN[version - 1];
    centers.forEach((r) => centers.forEach((c) => {
      if (fixed[r * n + c]) return;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const ring = Math.max(Math.abs(dr), Math.abs(dc)); // 0 是中心，1 是白圈，2 是黑框
          put(r + dr, c + dc, ring === 1 ? 0 : 1);
        }
      }
    }));
    // 时序图形：黑白相间的一行、一列（校正图形压在上面的格子保持不动）
    for (let i = 8; i < n - 8; i += 1) {
      if (!fixed[i * n + 6]) put(i, 6, i % 2 === 0 ? 1 : 0);
      if (!fixed[6 * n + i]) put(6, i, i % 2 === 0 ? 1 : 0);
    }
    // 格式信息和版本信息的位置先占住
    for (let i = 0; i <= 8; i += 1) {
      if (i !== 6) put(i, 8, 0);
      if (i !== 6) put(8, i, 0);
    }
    for (let i = 0; i < 8; i += 1) {
      put(8, n - 1 - i, 0);
      put(n - 1 - i, 8, 0);
    }
    if (version >= 7) {
      for (let i = 0; i < 6; i += 1) {
        for (let j = 0; j < 3; j += 1) {
          put(i, n - 11 + j, 0);
          put(n - 11 + j, i, 0);
        }
      }
    }
    // 数据：从右下角起，两列一组从右往左，一组里上下来回地走；第 6 列是时序图形，跳过去
    const total = words.length * 8;
    let bit = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < n; step += 1) {
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? n - 1 - step : step;
        for (let j = 0; j < 2; j += 1) {
          const c = right - j;
          if (fixed[r * n + c]) continue;
          let value = 0; // 码字用完以后剩下的格子都是 0
          if (bit < total) {
            value = (words[bit >> 3] >> (7 - (bit & 7))) & 1;
            bit += 1;
          }
          dark[r * n + c] = MASKS[mask](r, c) ? 1 - value : value;
        }
      }
    }
    // 格式信息：左上角一列（第 8 列）和一排（第 8 行），右上角一排，左下角一列；最后是固定的那一格黑
    const fmt = formatBits(level, mask);
    for (let i = 0; i < 15; i += 1) {
      const value = (fmt >> i) & 1;
      put(i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, value);
      put(8, i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i, value);
    }
    put(n - 8, 8, 1);
    // 版本信息：右上角一块 6×3，左下角一块 3×6
    if (version >= 7) {
      const ver = versionBits(version);
      for (let i = 0; i < 18; i += 1) {
        const value = (ver >> i) & 1;
        put(Math.floor(i / 3), (i % 3) + n - 11, value);
        put((i % 3) + n - 11, Math.floor(i / 3), value);
      }
    }
    return dark;
  }

  /** 掩码的罚分，越低越好：同色连成一片、同色的 2×2 方块、长得像定位图形的花纹、黑白比例太偏，都要扣分 */
  function penalty(dark, n) {
    let score = 0;
    const at = (r, c) => dark[r * n + c];
    // 1. 一行、一列里同一种颜色连着 5 格以上
    const runs = (get) => {
      for (let a = 0; a < n; a += 1) {
        let run = 1;
        for (let b = 1; b <= n; b += 1) {
          if (b < n && get(a, b) === get(a, b - 1)) {
            run += 1;
          } else {
            if (run >= 5) score += run - 2;
            run = 1;
          }
        }
      }
    };
    runs((a, b) => at(a, b));
    runs((a, b) => at(b, a));
    // 2. 2×2 的同色方块
    for (let r = 0; r < n - 1; r += 1) {
      for (let c = 0; c < n - 1; c += 1) {
        const value = at(r, c);
        if (at(r, c + 1) === value && at(r + 1, c) === value && at(r + 1, c + 1) === value) score += 3;
      }
    }
    // 3. 1011101 的两头再各接 4 个 0
    const A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    const patterns = (get) => {
      for (let a = 0; a < n; a += 1) {
        for (let b = 0; b + 11 <= n; b += 1) {
          let hitA = true;
          let hitB = true;
          for (let k = 0; k < 11; k += 1) {
            const value = get(a, b + k);
            if (value !== A[k]) hitA = false;
            if (value !== B[k]) hitB = false;
          }
          if (hitA) score += 40;
          if (hitB) score += 40;
        }
      }
    };
    patterns((a, b) => at(a, b));
    patterns((a, b) => at(b, a));
    // 4. 黑白的比例：和一半每差 5% 扣 10 分
    const black = dark.reduce((sum, value) => sum + value, 0);
    score += Math.floor(Math.abs((black * 100) / (n * n) - 50) / 5) * 10;
    return score;
  }

  /**
   * 把文字编成二维码。level 是纠错等级 L / M / Q / H（默认 Q，大约四成的码字用来纠错）；
   * mask 给了 0–7 就固定用这一种掩码，不给就八种都试、挑罚分最低的。
   * 版本取放得下的最小的那个（1–10）。返回 { size: 每边几格, version, mask, text, dark(row, col) }，放不下时返回 null
   */
  function encode(text, level = "Q", mask) {
    if (!Object.prototype.hasOwnProperty.call(LEVEL_BITS, level)) return null;
    const bytes = utf8(text);
    for (let version = 1; version <= 10; version += 1) {
      const table = BLOCKS[version][level];
      const spec = [];
      for (let i = 0; i < table.length; i += 3) spec.push({ count: table[i], total: table[i + 1], data: table[i + 2] });
      const dataCount = spec.reduce((sum, block) => sum + block.count * block.data, 0);
      if (4 + (version <= 9 ? 8 : 16) + bytes.length * 8 > dataCount * 8) continue;
      const words = codewords(bytes, spec, version);
      const n = 17 + version * 4;
      let best = null;
      for (let m = 0; m < 8; m += 1) {
        const dark = build(version, level, m, words);
        const score = penalty(dark, n);
        if (!best || score < best.score) best = { dark, mask: m, score };
        if (mask === m) {
          best = { dark, mask: m, score };
          break;
        }
      }
      return { size: n, version, mask: best.mask, text: String(text), dark: (r, c) => best.dark[r * n + c] === 1 };
    }
    return null;
  }

  return { encode };
})();
