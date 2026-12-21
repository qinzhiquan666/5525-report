/**
 * 长图生成：用浏览器自带的画布，把报告画成一张竖版图片。
 * 不依赖任何第三方库，断网或在微信内置浏览器里也能用。
 * 版式和报告页面一致：夜里的蓝海上，贴着一张张贴了胶带的纸页；
 * 皇冠 logo、纸飞机、五个球的矢量路径在 data-art.js 里，专辑封面、荧光棒、合影、红色敞篷车是真实图片（加载不出来时自动省略）。
 * 歌单唱片行在长图里只放数据，不画那一架子唱片；最末尾的二维码是用 qrcode.js 现场编出来的，指向这个网页自己的网址。
 */
const Poster = (() => {
  const WIDTH = 750; // 逻辑宽度
  const MAX_SCALE = 2; // 最大的放大倍数
  const MAX_PIXELS = 13000000; // 整张图最多这么多像素，避免超出手机画布的上限
  const PAD = 52; // 页边距
  const CARD_PAD = 40; // 卡片内边距
  const FONT = '"PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const FONT_ROUND = '"Arial Rounded MT Bold","Varela Round","Baloo 2","Microsoft YaHei","PingFang SC",sans-serif'; // 署名第一行的 bilibili
  const NO_LINE_HEAD = "，。！？、；：）》」』”’…"; // 不能出现在行首的标点
  const NO_LINE_END = "（《「『“‘×"; // 不能出现在行尾的标点（× 也不行："×2"不能拆开）

  const COL = {
    ink: "#0b2a5e",
    dim: "#43597f",
    faint: "#7d8bac",
    accent: "#0b63d8",
    gold: "#ffc93c",
    card: "#fffdf4",
    line: "rgba(11,42,94,0.16)",
    edge: "rgba(11,42,94,0.34)",
    track: "rgba(11,42,94,0.12)",
  };
  // 每张卡片贴的胶带颜色，和页面上一致
  const TAPES = ["rgba(176,226,110,0.86)", "rgba(126,206,255,0.86)", "rgba(255,219,96,0.9)", "rgba(255,166,198,0.86)"];

  /** 画笔：包装文字、自动换行、圆角矩形。dry 为 true 时只测量、不落笔 */
  class Pen {
    constructor(ctx) {
      this.c = ctx;
      this.dry = false;
    }

    font(size, weight = 400, family = FONT) {
      return `${weight} ${size}px ${family}`;
    }

    measure(str, size, weight = 400, family) {
      this.c.font = this.font(size, weight, family);
      return this.c.measureText(str).width;
    }

    /** 在基线 y 处写一行字，返回文字宽度。glow 为 true 时字外面有一圈光 */
    text(str, x, y, o = {}) {
      const c = this.c;
      const size = o.size || 28;
      const weight = o.weight || 400;
      c.font = this.font(size, weight, o.family);
      c.textBaseline = "alphabetic";
      const width = c.measureText(str).width;
      const startX = o.align === "center" ? x - width / 2 : o.align === "right" ? x - width : x;
      if (!this.dry) {
        if (o.gradient) {
          const g = c.createLinearGradient(startX, y - size * 0.8, startX + width, y);
          o.gradient.forEach((color, i) => g.addColorStop(i / (o.gradient.length - 1), color));
          c.fillStyle = g;
        } else {
          c.fillStyle = o.color || COL.ink;
        }
        if (o.glow) {
          c.shadowColor = o.glowColor || "rgba(90,180,255,0.95)";
          c.shadowBlur = size * 0.5;
        }
        c.globalAlpha = o.alpha == null ? 1 : o.alpha;
        c.fillText(str, startX, y);
        c.globalAlpha = 1;
        c.shadowBlur = 0;
        c.shadowColor = "rgba(0,0,0,0)";
      }
      return width;
    }

    /** 按宽度拆行：逐字测量，并避免标点出现在行首或行尾 */
    wrap(str, max, size, weight = 400) {
      const lines = [];
      let line = "";
      for (const ch of String(str)) {
        if (ch === "\n") {
          lines.push(line);
          line = "";
        } else if (line && this.measure(line + ch, size, weight) > max) {
          // 行首不能是收尾标点、行尾不能是开头括号：把最后一个字一起带到下一行
          const carry = NO_LINE_HEAD.includes(ch) || NO_LINE_END.includes(line[line.length - 1]);
          if (carry && line.length > 1) {
            lines.push(line.slice(0, -1));
            line = line.slice(-1) + ch;
          } else {
            lines.push(line);
            line = ch;
          }
        } else {
          line += ch;
        }
      }
      if (line) lines.push(line);
      return lines;
    }

    /** 自动换行的一段文字，返回"下一行基线"的位置 */
    paragraph(str, x, y, max, o = {}, lineHeight = 1.7) {
      const size = o.size || 28;
      const lines = this.wrap(str, max, size, o.weight);
      lines.forEach((line, i) => this.text(line, x, y + i * size * lineHeight, o));
      return y + lines.length * size * lineHeight;
    }

    /** 从"下一行基线"退回到这段文字的实际底边要减掉的量 */
    tail(size, lineHeight = 1.7) {
      return size * lineHeight - size * 0.24;
    }

    /** 圆角矩形的路径 */
    roundRect(x, y, w, h, r) {
      const c = this.c;
      const radius = Math.min(r == null ? 28 : r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + radius, y);
      c.arcTo(x + w, y, x + w, y + h, radius);
      c.arcTo(x + w, y + h, x, y + h, radius);
      c.arcTo(x, y + h, x, y, radius);
      c.arcTo(x, y, x + w, y, radius);
      c.closePath();
    }

    box(x, y, w, h, o = {}) {
      if (this.dry) return;
      const c = this.c;
      this.roundRect(x, y, w, h, o.r);
      if (o.shadow) {
        c.shadowColor = "rgba(3,18,56,0.3)";
        c.shadowBlur = 26;
        c.shadowOffsetY = 10;
      }
      c.fillStyle = o.fill || COL.card;
      c.fill();
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      c.shadowColor = "rgba(0,0,0,0)";
      if (o.stroke) {
        c.strokeStyle = o.stroke;
        c.lineWidth = 1.5;
        c.stroke();
      }
    }

    /** 画一张图片；round 为 true 时裁成圆形 */
    image(img, x, y, w, h, o = {}) {
      if (this.dry || !img) return;
      const c = this.c;
      c.save();
      if (o.round) {
        this.roundRect(x, y, w, h, w / 2);
        c.clip();
      }
      if (o.r) {
        this.roundRect(x, y, w, h, o.r);
        c.clip();
      }
      c.drawImage(img, x, y, w, h);
      c.restore();
    }

    line(x1, y1, x2, y2, color, width = 1) {
      if (this.dry) return;
      const c = this.c;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }

    dashed(x1, y1, x2, y2, color) {
      if (this.dry) return;
      const c = this.c;
      c.save();
      c.setLineDash([8, 8]);
      this.line(x1, y1, x2, y2, color, 2);
      c.restore();
    }

    /** 自动换行的一排排胶囊标签，返回内容底边 */
    pills(items, x, y, max, o = {}) {
      const size = o.size || 26;
      const weight = o.weight || 700;
      const padX = o.padX == null ? 22 : o.padX;
      const h = o.height || Math.round(size * 2.1);
      const gap = 14;
      const rows = [[]];
      let cx = x;
      items.forEach((item) => {
        const w = this.measure(item, size, weight) + padX * 2;
        if (cx + w > x + max && rows[rows.length - 1].length) {
          rows.push([]);
          cx = x;
        }
        rows[rows.length - 1].push({ item, x: cx, w });
        cx += w + gap;
      });
      rows.forEach((row, i) => {
        row.forEach(({ item, x: px, w }) => {
          const py = y + i * (h + gap);
          this.box(px, py, w, h, { r: h / 2, fill: o.fill, stroke: o.stroke });
          this.text(item, px + w / 2, py + h / 2 + size * 0.36, { size, weight, color: o.color, align: "center" });
        });
      });
      return y + rows.length * h + (rows.length - 1) * gap;
    }

    /** 条形码：一串粗细不一的竖线 */
    barcode(x, y, w, h) {
      if (this.dry) return;
      const rand = seededRandom(5525);
      const c = this.c;
      let cx = x;
      c.fillStyle = COL.ink;
      while (cx < x + w) {
        const bar = 2 + Math.floor(rand() * 5);
        c.fillRect(cx, y, Math.min(bar, x + w - cx), h);
        cx += bar + 2 + Math.floor(rand() * 4);
      }
    }

    /** 贴在卡片顶上的胶带 */
    tape(x, y, color, angle) {
      if (this.dry) return;
      const c = this.c;
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.fillStyle = color;
      c.fillRect(-48, -13, 96, 26);
      c.fillStyle = "rgba(255,255,255,0.36)";
      for (let sx = -48; sx < 48; sx += 16) c.fillRect(sx, -13, 8, 26);
      c.restore();
    }
  }

  /** 文字太长就截断，后面补省略号 */
  function fit(p, str, max, size, weight = 400) {
    if (p.measure(str, size, weight) <= max) return str;
    let out = str;
    while (out.length > 1 && p.measure(`${out}…`, size, weight) > max) out = out.slice(0, -1);
    return `${out}…`;
  }

  /** 卡片标题：蓝色小方块里是编号，后面是标题，歌名垫着一条黄色 */
  function sectionTitle(p, x, y, no, key, text) {
    const badge = 40;
    p.box(x, y - 28, badge, badge, { r: 11, fill: COL.accent });
    p.text(no, x + badge / 2, y + 1, { size: 20, weight: 900, color: "#fff", align: "center" });
    const cx = x + badge + 14 + p.text(text, x + badge + 14, y, { size: 28, weight: 800 });
    const song = SECTION_SONGS.useSongTitles ? SECTION_SONGS[key] : "";
    if (song) {
      const label = `《${song}》`;
      const w = p.measure(label, 24, 700);
      p.box(cx + 12, y - 25, w + 24, 37, { r: 5, fill: "rgba(255,201,60,0.6)" });
      p.text(label, cx + 24, y, { size: 24, weight: 700, color: "#1a1400" });
    }
  }

  /** 皇冠 MAYDAY logo，画在 (x, y)，宽 w，单色 */
  function logo(p, x, y, w, color) {
    if (p.dry) return;
    Art.draw(p.c, "logo", x, y, w, { color });
  }

  /** 「我想回到____那一天。」纸飞机贴纸，画在 (x, y)，宽 w，转 angle 度 */
  function plane(p, x, y, w, angle) {
    if (p.dry) return;
    const c = p.c;
    const h = Art.height("plane", w);
    c.save();
    c.translate(x + w / 2, y + h / 2);
    c.rotate((angle * Math.PI) / 180);
    Art.draw(c, "plane", -w / 2, -h / 2, w, { edge: 9, ink: "#22364a" });
    c.restore();
  }

  /** 贴纸：先在图片四周垫一圈白边，再把图片画上去 */
  function sticker(p, img, x, y, w, h, scale) {
    if (p.dry || !img) return;
    const c = p.c;
    c.save();
    c.shadowColor = "#ffffff";
    c.shadowBlur = 0;
    [[3, 0], [-3, 0], [0, 3], [0, -3], [2.2, 2.2], [-2.2, 2.2], [2.2, -2.2], [-2.2, -2.2]].forEach(([ox, oy]) => {
      c.shadowOffsetX = ox * scale;
      c.shadowOffsetY = oy * scale;
      c.drawImage(img, x, y, w, h);
    });
    c.restore();
    c.drawImage(img, x, y, w, h);
  }

  /** 粉色任意门：门板朝右边打开，门洞里贴着这一站的官方海报（img 加载不到就只剩一团光），顶上是那一天的日期 */
  function pinkDoor(p, x, y, w, date, img) {
    const c = p.c;
    const h = w * 1.45;
    const corniceH = w * 0.1;
    const plinthH = w * 0.12;
    const frameX = x + w * 0.04;
    const frameW = w * 0.92;
    const frameY = y + corniceH - 1;
    const frameH = h - corniceH - plinthH + 2;
    const innerX = frameX + frameW * 0.105;
    const innerW = frameW * 0.79;
    const innerY = frameY + 5;
    const innerH = frameH - 10;
    const glow = c.createRadialGradient(x + w / 2, innerY + innerH / 2, 0, x + w / 2, innerY + innerH / 2, innerH * 0.62);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.35, "#cdeeff");
    glow.addColorStop(0.75, "#5fb0ff");
    glow.addColorStop(1, "#2a7cf0");
    // 地上的影子
    const shadow = c.createRadialGradient(x + w / 2, y + h - 3, 0, x + w / 2, y + h - 3, w * 0.6);
    shadow.addColorStop(0, "rgba(2,8,31,0.35)");
    shadow.addColorStop(1, "rgba(2,8,31,0)");
    p.box(x - w * 0.2, y + h - 14, w * 1.4, 20, { r: 10, fill: shadow });
    // 打开的门板：铰链在右边，斜斜地立在门框外
    p.box(innerX + innerW - 2, innerY + innerH * 0.03, w * 0.26, innerH * 0.94, { r: 3, fill: "#c9237a" });
    p.box(innerX + innerW + w * 0.2, innerY + innerH * 0.06, w * 0.06, innerH * 0.88, { r: 2, fill: "#a8175e" });
    p.box(x, y, w, corniceH, { r: 4, fill: "#e9338f" });
    p.box(x + 2, y + corniceH * 0.55, w - 4, corniceH * 0.45, { r: 2, fill: "#c9237a" });
    p.box(frameX, frameY, frameW, frameH, { r: 3, fill: "#d62c82" });
    p.box(innerX, innerY, innerW, innerH, { r: 2, fill: glow });
    p.box(x + 1, y + h - plinthH, w - 2, plinthH, { r: 3, fill: "#dc2c84" });
    const cx = innerX + innerW / 2;
    if (!date) return;
    if (img && !p.dry) {
      // 海报铺满门洞：按"盖满"裁，不变形
      c.save();
      p.roundRect(innerX, innerY, innerW, innerH, 2);
      c.clip();
      const want = innerW / innerH;
      const [sw, sh, sx0, sy0] = img.width / img.height > want ? [img.height * want, img.height, (img.width - img.height * want) / 2, 0] : [img.width, img.width / want, 0, (img.height - img.width / want) * 0.25];
      c.drawImage(img, sx0, sy0, sw, sh, innerX, innerY, innerW, innerH);
      // 日期底下垫一条渐隐的深色带
      const band = c.createLinearGradient(0, innerY, 0, innerY + innerH * 0.42);
      band.addColorStop(0, "rgba(2,8,31,0.82)");
      band.addColorStop(1, "rgba(2,8,31,0)");
      c.fillStyle = band;
      c.fillRect(innerX, innerY, innerW, innerH * 0.42);
      c.restore();
      p.text(date.slice(0, 4), cx, innerY + 24, { size: 15, weight: 900, color: "#fff", align: "center" });
      p.text(date.slice(5).replace("-", "."), cx, innerY + 50, { size: 27, weight: 900, color: "#fff", align: "center" });
      return;
    }
    p.text(date.slice(0, 4), cx, innerY + innerH * 0.42, { size: 24, weight: 900, color: "#fff", align: "center", glow: true });
    p.text(date.slice(5).replace("-", "."), cx, innerY + innerH * 0.6, { size: 44, weight: 900, color: "#fff", align: "center", glow: true });
  }

  /** "第一次到场"这样的一行：小标签，日期大字，下面是星期、城市和场馆。返回下一行基线 */
  function row(p, x, y, w, label, date, detail) {
    p.text(label, x, y, { size: 24, color: COL.faint });
    p.text(fmtDate(date), x, y + 62, { size: 44, weight: 900 });
    return p.paragraph(detail, x, y + 104, w, { size: 28, weight: 600 }, 1.6);
  }

  /** 四条属性条，返回内容底边 */
  function bars(p, x, y, w, traits) {
    const step = 58;
    const trackX = x + 150;
    const trackW = w - 150 - 60;
    TRAITS.forEach((trait, i) => {
      const by = y + i * step;
      const value = traits[trait.id];
      p.text(trait.label, x, by, { size: 26, color: COL.dim });
      p.box(trackX, by - 19, trackW, 14, { r: 7, fill: COL.track });
      p.box(trackX, by - 19, Math.max(14, (trackW * value) / 100), 14, { r: 7, fill: COL.accent });
      p.text(String(value), x + w, by, { size: 26, weight: 700, align: "right" });
    });
    return y + TRAITS.length * step - 30;
  }

  /**
   * 偏好清单：两项并排一格一格地排（最后一项落单的话独占一行）。每一格上面是项目名，中间是答案，下面一行小字；有小图的贴在格子右上角。
   * 返回内容底边
   */
  function prefTiles(p, x, y, w, items, images) {
    const gap = 16;
    const pad = 20;
    const tileW = (w - gap) / 2;
    const alone = items.length % 2 === 1 ? items.length - 1 : -1;
    let top = y;
    for (let i = 0; i < items.length; i += 2) {
      const count = alone === i ? 1 : 2;
      const tw = count === 1 ? w : tileW;
      // 这一对里的每一格要多高（同一行的两格一样高）
      const layout = [];
      for (let k = 0; k < count; k += 1) {
        const item = items[i + k];
        const img = images[`pref${i + k}`];
        // 荧光棒又细又长，贴在格子里的右边，字要给它让一点地方
        const stick = item.thumb === "stick";
        const room = tw - pad * 2 - (stick ? 28 : 0);
        // 答案太长就先缩小字号，放不下的再换行
        let valueSize = 32;
        while (valueSize > 20 && p.measure(item.value, valueSize, 700) > room) valueSize -= 2;
        const valueLines = p.wrap(item.value, room, valueSize, 700);
        const noteLines = item.note ? p.wrap(item.note, room, 20) : [];
        const valueBottom = 30 + 40 + (valueLines.length - 1) * valueSize * 1.25 + 8;
        const noteBottom = noteLines.length ? valueBottom + 32 + (noteLines.length - 1) * 29 + 8 : 0;
        const height = pad + Math.max(valueBottom, noteBottom) + pad;
        layout.push({ item, img, stick, valueSize, valueLines, noteLines, valueBottom, height });
      }
      const height = Math.max(...layout.map((one) => one.height));
      layout.forEach((one, k) => {
        const tx = x + k * (tileW + gap);
        p.box(tx, top, tw, height, { r: 18, fill: "rgba(11,42,94,0.04)", stroke: COL.line });
        p.text(one.item.label, tx + pad, top + pad + 18, { size: 22, color: COL.faint });
        if (one.img) {
          // 小图像贴纸一样探出格子右上角一点，下面的字可以用整行
          if (one.stick) p.image(one.img, tx + tw - pad - 18, top + pad + 26, 18, (18 * 760) / 150, { r: 7 });
          else p.image(one.img, tx + tw - pad - 40, top - 12, 46, 46, { round: one.item.round, r: one.item.round ? 0 : 9 });
        }
        one.valueLines.forEach((line, li) => p.text(line, tx + pad, top + pad + 30 + 40 + li * one.valueSize * 1.25, { size: one.valueSize, weight: 700 }));
        one.noteLines.forEach((line, li) => p.text(line, tx + pad, top + pad + one.valueBottom + 32 + li * 29, { size: 20, color: COL.dim }));
      });
      top += height + gap;
    }
    return top - gap + 8;
  }

  /**
   * 票根墙：去过的每一场是一张小票根（日期、星期、城市），按时间一行一行排；换了一个场馆，中间隔开一点。
   * 改过期的场次日期后面带一个 ＊。返回底边
   */
  function stubGrid(p, x, y, w, shows) {
    const cw = 96;
    const ch = 84;
    const gap = 8;
    const stopGap = 22;
    let cx = x;
    let row = 0;
    let moved = 0;
    shows.forEach((show, i) => {
      const newStop = i > 0 && show.stop.id !== shows[i - 1].stop.id;
      const extra = newStop ? stopGap - gap : 0;
      // 这一张放不下了才换行
      if (i && cx + extra + cw > x + w) {
        row += 1;
        cx = x;
      } else {
        cx += extra;
      }
      const top = y + row * (ch + gap);
      const rescheduled = show.planned !== show.date;
      if (rescheduled) moved += 1;
      if (!p.dry) {
        p.roundRect(cx, top, cw, ch, 12);
        p.c.fillStyle = "rgba(11,42,94,0.04)";
        p.c.fill();
        p.c.strokeStyle = COL.edge;
        p.c.lineWidth = 1.5;
        if (rescheduled) p.c.setLineDash([6, 5]);
        p.c.stroke();
        p.c.setLineDash([]);
      }
      p.text(`${fmtShort(show.date)}${rescheduled ? "＊" : ""}`, cx + cw / 2, top + 37, { size: 27, weight: 900, align: "center" });
      p.text(fit(p, `周${weekdayOf(show.date)} · ${show.stop.city}`, cw - 10, 16, 600), cx + cw / 2, top + 65, { size: 16, weight: 600, color: COL.dim, align: "center" });
      cx += cw + gap;
    });
    const bottom = y + (row + 1) * ch + row * gap;
    if (!moved) return bottom;
    return p.paragraph("＊ 改过期的场次，写的是改期以后的日期。", x, bottom + 36, w, { size: 20, color: COL.faint }, 1.5) - p.tail(20, 1.5);
  }

  /**
   * 一枚邮票：白边、四边一圈齿孔、微微转一点。里面是寄件人贴的照片（img）；
   * 没贴照片就是纸飞机和 5525，和网页上明信片的那一格一样
   */
  function stampArt(p, img, x, y, w, h, angle) {
    if (p.dry) return;
    const c = p.c;
    c.save();
    c.translate(x + w / 2, y + h / 2);
    c.rotate((angle * Math.PI) / 180);
    const left = -w / 2;
    const top = -h / 2;
    p.roundRect(left, top, w, h, 4);
    c.save();
    c.shadowColor = "rgba(11,42,94,0.26)";
    c.shadowBlur = 10;
    c.shadowOffsetY = 4;
    c.fillStyle = "#fffef9";
    c.fill();
    c.restore();
    c.strokeStyle = "rgba(11,99,216,0.24)";
    c.lineWidth = 1;
    c.stroke();
    c.save();
    p.roundRect(left + 8, top + 8, w - 16, h - 16, 2);
    c.clip();
    if (img) {
      // 照片是正方形的，照原样贴上去
      const side = Math.min(img.width, img.height);
      c.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, left + 8, top + 8, w - 16, h - 16);
    } else {
      Art.draw(c, "plane", left + 18, top + 16, w - 36, { edge: 9, ink: "#22364a" });
      p.text("5525", 0, top + h - 17, { size: 18, weight: 900, color: COL.accent, align: "center", family: FONT_ROUND });
    }
    c.restore();
    // 齿孔：四边一圈小圆点，颜色和底下的纸一样
    c.fillStyle = COL.card;
    const step = 13;
    const dot = (px, py) => {
      c.beginPath();
      c.arc(px, py, 3.4, 0, Math.PI * 2);
      c.fill();
    };
    for (let dx = step / 2; dx < w; dx += step) {
      dot(left + dx, top);
      dot(left + dx, top + h);
    }
    for (let dy = step / 2; dy < h; dy += step) {
      dot(left, top + dy);
      dot(left + w, top + dy);
    }
    c.restore();
  }

  /** 金色的边框：给藏着彩蛋的那一张卡用（和网页上那一页的金边一样） */
  function goldFrame(p, x, y, w, h) {
    if (p.dry) return;
    const c = p.c;
    c.save();
    p.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, 25);
    c.strokeStyle = "#e0a900";
    c.lineWidth = 5;
    c.stroke();
    p.roundRect(x + 11, y + 11, w - 22, h - 22, 18);
    c.strokeStyle = "rgba(240, 184, 0, 0.6)";
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }

  let tapeIndex = 0;

  /**
   * 一张卡片：先量出内容高度，再画底、胶带和标题，最后画内容。
   * body(p, x, y, w) 负责画内容，并返回内容底边；
   * 整个函数返回卡片底边（含下内边距）的 y，下一张卡片从这之后开始
   */
  function card(p, x, y, w, no, key, title, body, opts = {}) {
    const ix = x + CARD_PAD;
    const iw = w - CARD_PAD * 2;
    const iy = y + CARD_PAD + 64;
    const dry = p.dry;
    p.dry = true;
    const bottom = body(p, ix, iy, iw);
    p.dry = dry;
    // 测试的时候用：window.__posterBoxes 是个数组的话，把每张卡片的位置记进去
    if (dry && Array.isArray(window.__posterBoxes)) window.__posterBoxes.push({ no, key, y, h: bottom - y + CARD_PAD });
    p.box(x, y, w, bottom - y + CARD_PAD, { shadow: true });
    if (opts.gold) goldFrame(p, x, y, w, bottom - y + CARD_PAD);
    p.tape(x + w / 2, y, opts.tape || TAPES[tapeIndex % TAPES.length], (tapeIndex % 2 ? 1 : -1) * 0.06);
    tapeIndex += 1;
    sectionTitle(p, ix, y + CARD_PAD + 24, pad2(no), key, title);
    body(p, ix, iy, iw);
    return bottom + CARD_PAD;
  }

  function paintBackground(ctx, scale) {
    const h = ctx.canvas.height / scale;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#041034");
    g.addColorStop(0.5, "#082a7c");
    g.addColorStop(1, "#1450c0");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WIDTH, h);

    [
      [WIDTH * 0.78, 150, 520, "rgba(90,170,255,0.4)"],
      [WIDTH * 0.5, h - 260, 520, "rgba(111,227,255,0.2)"],
    ].forEach(([gx, gy, gr, color]) => {
      const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      rg.addColorStop(0, color);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, WIDTH, h);
    });

    const rand = seededRandom(5525);
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 190; i += 1) {
      ctx.globalAlpha = rand() * 0.6 + 0.15;
      ctx.beginPath();
      ctx.arc(rand() * WIDTH, rand() * h, rand() * 1.6 + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** 署名两行：第一行是小电视 + bilibili，第二行是 ID；返回第二行的基线 */
  function authorLines(p, cx, y, color, size, iconColor) {
    const word = AUTHOR.platform || "bilibili";
    const iconW = Math.round(size * 1.16);
    const gap = Math.round(size * 0.28);
    const wordW = p.measure(word, size, 800, FONT_ROUND);
    const startX = cx - (iconW + gap + wordW) / 2;
    Art.draw(p.c, "bili", startX, y - size * 0.93, iconW, { color: iconColor || color });
    p.text(word, startX + iconW + gap, y, { size, weight: 800, color, family: FONT_ROUND });
    const next = y + Math.round(size * 1.5);
    p.text(AUTHOR.handle || AUTHOR.name, cx, next, { size, weight: 600, color, align: "center" });
    return next;
  }

  /**
   * 长图末尾的二维码：指向这个网页自己的网址，别人扫一下就能进来填自己的报告。
   * 网址用 data-site.js 里的 SITE_URL；那里没写，就用当前页面的网址（不带 ? 和 # 后面的东西）。
   * 直接双击打开的网页（file://）没有网址，返回 null，长图里就不画二维码
   */
  function pageQr() {
    const here = window.location;
    const url = SITE_URL || (/^https?:$/.test(here.protocol) ? here.origin + here.pathname : "");
    if (!url) return null;
    const text = String(url).trim();
    return QRCode.encode(text, "Q") || QRCode.encode(text, "M") || QRCode.encode(text, "L");
  }

  /** 把二维码画成 size 见方的一块：四边留 4 格白边，黑格用报告里的墨色 */
  function drawQr(p, x, y, size, qr) {
    if (p.dry) return;
    const c = p.c;
    const quiet = 4;
    const unit = size / (qr.size + quiet * 2);
    c.fillStyle = COL.ink;
    for (let r = 0; r < qr.size; r += 1) {
      for (let col = 0; col < qr.size; col += 1) {
        if (qr.dark(r, col)) c.fillRect(x + (col + quiet) * unit, y + (r + quiet) * unit, unit + 0.05, unit + 0.05);
      }
    }
  }

  /** 长图最末尾的一张白色小卡片：左边是二维码，右边写着扫出来是什么、网址是多少。返回底边 */
  function qrCard(p, x, y, w, qr) {
    const size = 208;
    const pad = 28;
    const textX = x + pad + size + 34;
    const textW = w - (textX - x) - pad;
    const height = size + pad * 2;
    if (!p.dry) {
      p.box(x, y, w, height, { r: 22, fill: "#ffffff", shadow: true });
      drawQr(p, x + pad, y + pad, size, qr);
    }
    let ty = p.paragraph("扫一扫，生成\n你的 5525 大报告", textX, y + pad + 34, textW, { size: 32, weight: 900, color: COL.ink }, 1.35);
    ty -= p.tail(32, 1.35);
    ty = p.paragraph("选去过的场次、答几道题，就有属于你自己的一份", textX, ty + 30, textW, { size: 23, color: COL.dim }, 1.55);
    ty -= p.tail(23, 1.55);
    // 网址写小一点：放不下就先一 号一号地缩小（最小 14），实在还放不下才截断
    let urlSize = 19;
    while (urlSize > 14 && p.measure(qr.text, urlSize) > textW) urlSize -= 1;
    p.text(fit(p, qr.text, textW, urlSize), textX, Math.max(ty + 32, y + height - pad - 4), { size: urlSize, color: COL.faint });
    return y + height;
  }

  /** 画完整张海报，返回内容底边 */
  function draw(ctx, report, dry, scale, images) {
    const p = new Pen(ctx);
    p.dry = dry;
    tapeIndex = 0;
    const w = WIDTH - PAD * 2;
    const x = PAD;
    if (!dry) paintBackground(ctx, scale);

    const first = report.firstShow;
    const last = report.lastShow;
    const has = report.showCount > 0;
    const qr = pageQr();
    const range = !has
      ? `${fmtDate(TOUR.startDate)} — ${fmtDate(TOUR.endDate)}`
      : first.date === last.date
        ? fmtDate(first.date)
        : `${fmtDate(first.date)} — ${fmtDate(last.date)}`;

    /* 票面：左边正文，右边存根 */
    let y = 96;
    const ticketH = 440;
    const stubW = 168;
    const mainW = w - stubW;
    p.box(x, y, w, ticketH, { r: 26, shadow: true });
    p.dashed(x + mainW, y + 24, x + mainW, y + ticketH - 24, COL.edge);
    // 纸飞机贴在存根右上角，探出票面一点
    plane(p, x + w - 184, y - 84, 176, -8);

    const ix = x + 44;
    logo(p, ix, y + 24, 84, COL.ink);
    p.text(TOUR.title, ix + 104, y + 70, { size: 24, weight: 700, color: COL.accent });
    p.text(TOUR.subtitle, ix + 104, y + 102, { size: 22, color: COL.dim });
    // 署名太长就缩小字号
    const head = report.nickname ? `${report.nickname} 的` : "我的";
    let headSize = 36;
    while (headSize > 22 && p.measure(head, headSize, 600) > mainW - 88) headSize -= 2;
    p.text(head, ix, y + 166, { size: headSize, weight: 600 });
    p.text("5525", ix, y + 272, { size: 118, weight: 900, gradient: ["#1fb5f3", "#0b63d8", "#083a8a"] });
    p.text("大报告", ix, y + 330, { size: 52, weight: 900 });
    p.text(range, ix, y + 374, { size: 26, color: COL.dim });
    p.text(`ADMIT ONE · NO. ${report.ticketNo}`, ix, y + 408, { size: 20, color: COL.faint });
    // 寄件人贴了照片的话，像一枚邮票贴在票面右边
    if (images.stamp) stampArt(p, images.stamp, x + mainW - 44 - 104, y + 186, 104, 124, 2.5);

    const sx = x + mainW;
    // 存根：上面是 5525，中间贴着五个球（和网页上的票根一样），底下是编号和条形码
    p.text("5525", sx + stubW / 2, y + 66, { size: 46, weight: 900, color: COL.accent, align: "center" });
    const sb = 44;
    const sbGap = 7;
    const row1 = ["yellow", "green", "pink"];
    const row2 = ["red", "blue"];
    if (!p.dry) {
      row1.forEach((key, i) => Art.draw(p.c, `ball:${key}`, sx + (stubW - (row1.length * sb + (row1.length - 1) * sbGap)) / 2 + i * (sb + sbGap), y + 92, sb, { edge: 16 }));
      row2.forEach((key, i) => Art.draw(p.c, `ball:${key}`, sx + (stubW - (row2.length * sb + (row2.length - 1) * sbGap)) / 2 + i * (sb + sbGap), y + 92 + sb + sbGap, sb, { edge: 16 }));
    }
    p.text(`NO. ${report.ticketNo}`, sx + stubW / 2, y + 236, { size: 22, weight: 700, align: "center" });
    p.barcode(sx + 24, y + 258, stubW - 48, 128);
    y += ticketH + 80;

    /* 四格数据 */
    const tiles = [
      { value: String(report.showCount), unit: "场", label: "到场场次" },
      { value: String(report.cityCount), unit: "城", label: "踏足城市" },
      { value: fmtNum(report.distance), unit: "km", label: "跨越里程" },
      { value: `Lv.${report.level}`, unit: "", label: "五迷等级" },
    ];
    const tileGap = 14;
    const tileH = 156;
    const tileW = (w - tileGap * 3) / 4;
    p.box(x, y, w, tileH, { fill: COL.card, shadow: true });
    tiles.forEach((tile, i) => {
      const left = x + i * (tileW + tileGap);
      if (i) p.line(left - tileGap / 2, y + 30, left - tileGap / 2, y + tileH - 30, COL.line, 1);
      // 数值太长就缩小字号，保证放得下
      let size = 46;
      while (p.measure(tile.value, size, 900) + (tile.unit ? p.measure(tile.unit, 22, 700) + 6 : 0) > tileW - 16) size -= 2;
      const vw = p.measure(tile.value, size, 900);
      const uw = tile.unit ? p.measure(tile.unit, 22, 700) + 6 : 0;
      const startX = left + tileW / 2 - (vw + uw) / 2;
      p.text(tile.value, startX, y + 72, { size, weight: 900 });
      if (tile.unit) p.text(tile.unit, startX + vw + 6, y + 72, { size: 22, weight: 700, color: COL.accent });
      p.text(tile.label, left + tileW / 2, y + 122, { size: 22, color: COL.dim, align: "center" });
    });
    y += tileH + 34;

    /* 红色敞篷车：沿着一条虚线的马路，开向下面的报告 */
    p.dashed(x, y + 92, x + w - 40, y + 92, "rgba(255,255,255,0.4)");
    sticker(p, images.car, x + w - 214, y - 14, 214, 126.7, scale);
    y += 150;

    /* 01 票根墙：去过的每一场都在——一张一个小票根，按时间排，一眼看全 */
    y = card(p, x, y, w, 1, "stubs", "你的票根墙", (p, ix, iy, iw) => {
      if (!report.showCount) {
        p.box(ix, iy, iw, 150, { r: 16, fill: "rgba(11,42,94,0.04)", stroke: COL.line });
        p.text("下一次，一定到场", ix + iw / 2, iy + 68, { size: 32, weight: 900, color: COL.dim, align: "center" });
        p.text("NO.000   ·   ADMIT ONE", ix + iw / 2, iy + 112, { size: 18, color: COL.faint, align: "center" });
        return iy + 150;
      }
      p.text(`${report.showCount} 张票根 · ${report.stubGroups.length} 个场馆 · ${report.cityCount} 座城市`, ix, iy + 26, { size: 26, weight: 700, color: COL.dim });
      return stubGrid(p, ix, iy + 52, iw, report.picked);
    });

    /* 02 歌单唱片行：长图里只放一句话和一条进度条——这一巡现场唱过多少首、自己点亮了多少首（一张一张的唱片在网页里） */
    const lib = report.library;
    y = card(p, x, y + 28, w, 2, "heard", "你的歌单唱片行", (p, ix, iy, iw) => {
      let cy = p.paragraph(lib.summary.headline, ix, iy + 36, iw, { size: 34, weight: 900 }, 1.5);
      cy -= p.tail(34, 1.5);
      // 进度条：这一巡的曲目，现场听过了几首
      const barY = cy + 64;
      p.text(`现场听过 ${lib.heardCount} 首 · 一共 ${lib.total} 首`, ix, barY - 14, { size: 26, weight: 700, color: COL.dim });
      p.text(`${lib.percent}%`, ix + iw, barY - 12, { size: 32, weight: 900, color: COL.accent, align: "right" });
      if (!p.dry) {
        p.roundRect(ix, barY, iw, 18, 9);
        p.c.fillStyle = "#fff";
        p.c.fill();
        p.c.strokeStyle = COL.line;
        p.c.lineWidth = 1.5;
        p.c.stroke();
        if (lib.percent > 0) {
          p.c.save();
          p.roundRect(ix, barY, iw, 18, 9);
          p.c.clip();
          const g = p.c.createLinearGradient(ix, 0, ix + iw, 0);
          g.addColorStop(0, "#1fb5f3");
          g.addColorStop(0.55, "#0b63d8");
          g.addColorStop(1, "#e0559b");
          p.c.fillStyle = g;
          p.c.fillRect(ix, barY, Math.max(18, (iw * lib.percent) / 100), 18);
          p.c.restore();
        }
      }
      const note = has
        ? "安可、点歌、嘉宾环节唱过的都算。点亮了的唱片在网页版的报告里，点开一张能看到它是在哪几场听到的。"
        : "下一场到场，把它们一首一首点亮。一张一张的唱片在网页版的报告里。";
      return p.paragraph(note, ix, barY + 18 + 46, iw, { size: 22, color: COL.faint }, 1.6) - p.tail(22, 1.6);
    });

    /* 03 老头球盲盒 */
    const bb = report.blindbox;
    y = card(p, x, y + 28, w, 3, "blindbox", "你的老头球", (p, ix, iy, iw) => {
      let cy = iy + 14;
      if (!bb.kept.length) {
        cy = p.paragraph("这一次没有抽老头球盲盒。回去答题的时候抽一组，六个球会一起带进报告里。", ix, cy, iw, { size: 30 });
        return cy - p.tail(30) + 6;
      }
      p.text(fit(p, bb.headline, iw, 40, 900), ix, cy + 30, { size: 40, weight: 900 });
      cy = p.paragraph(bb.line, ix, cy + 84, iw, { size: 28 }, 1.7);
      cy -= p.tail(28);
      // 六个球排成一排，隐藏款外面一圈金光
      const size = Math.min(112, (iw - 5 * 14) / 6);
      const top = cy + 30;
      if (!p.dry) {
        bb.kept.forEach((ball, i) => {
          const bx = ix + i * (size + 14);
          if (ball.hidden) {
            p.c.fillStyle = "rgba(255, 200, 60, 0.4)";
            p.c.beginPath();
            p.c.arc(bx + size / 2, top + size / 2, size / 2 + 14, 0, Math.PI * 2);
            p.c.fill();
          }
          Art.draw(p.c, `grand:${ball.key}`, bx, top, size, {});
          p.text(ball.name, bx + size / 2, top + size + 30, { size: 22, weight: 700, align: "center", color: ball.hidden ? "#b86a00" : COL.dim });
          if (ball.hidden || ball.rare) {
            p.text(ball.hidden ? "隐藏款" : "稀有款", bx + size / 2, top + size + 52, { size: 18, weight: 700, align: "center", color: ball.hidden ? "#b86a00" : "#c2417f" });
          }
        });
      }
      return top + size + (bb.kept.some((ball) => ball.hidden || ball.rare) ? 78 : 56);
    });

    /* 04 足迹 + 任意门 */
    const door = report.doorShow;
    y = card(p, x, y + 28, w, 4, "footprint", "你的 5525 足迹", (p, ix, iy, iw) => {
      let cy = iy + 10;
      if (!first) {
        cy = p.paragraph("这一次你没能到场，但 925 天、162 场，你一场都没缺席。下一次，现场见。", ix, cy, iw, { size: 30 });
        cy -= p.tail(30);
      } else {
        cy = row(p, ix, cy, iw, "第一次到场", first.date, `周${weekdayOf(first.date)} · ${first.stop.city} · ${first.stop.venue}`);
        if (first.date !== last.date) {
          cy = row(p, ix, cy + 12, iw, "最近一次到场", last.date, `周${weekdayOf(last.date)} · ${last.stop.city} · ${last.stop.venue}`);
        }
        p.text(`那是 5525 的第 ${first.no} 场，起跑后的第 ${first.day} 天`, ix, cy + 6, { size: 26, color: COL.dim });
        cy = p.pills(report.cities.map((c) => `${c.name} ×${c.count}`), ix, cy + 44, iw, {
          size: 26,
          color: COL.accent,
          fill: "rgba(11,99,216,0.1)",
          stroke: "rgba(11,99,216,0.4)",
        });
        // 整轮巡演的时间轴：去过的每一场是一个亮点
        const ty = cy + 56;
        p.box(ix, ty - 2, iw, 4, { r: 2, fill: COL.track });
        report.picked.forEach((show) => {
          p.box(ix + ((show.no - 1) / 161) * iw - 5, ty - 5, 10, 10, { r: 5, fill: COL.accent });
        });
        p.text("2023.12 台中起跑", ix, ty + 34, { size: 20, color: COL.faint });
        p.text("2026.07 台北收官", ix + iw, ty + 34, { size: 20, color: COL.faint, align: "right" });
        cy = ty + 34 + 12;
      }
      if (!door) return cy;
      // 任意门：左边是字，右边是那扇粉色的门
      p.dashed(ix, cy + 22, ix + iw, cy + 22, COL.line);
      const doorW = 136;
      const doorH = doorW * 1.45;
      const top = cy + 56;
      const textW = iw - doorW - 36;
      pinkDoor(p, ix + iw - doorW, top, doorW, door.date, images.doorPoster);
      p.text("如果有一道任意门", ix, top + 22, { size: 24, color: COL.faint });
      let ty = top + 78;
      p.text(fmtDate(door.date), ix, ty, { size: 44, weight: 900 });
      ty = p.paragraph(`${door.stop.city} · ${door.stop.venue}`, ix, ty + 50, textW, { size: 28, weight: 600 }, 1.5);
      ty = p.paragraph(`5525 的第 ${door.no} 场 · ${report.doorAttended ? "那天你在场" : "那天你不在，这一次算是回去了"}`, ix, ty + 12, textW, { size: 24, color: COL.dim }, 1.5);
      // 门里的寄语
      const ny = Math.max(ty - p.tail(24, 1.5), top + doorH) + 36;
      p.dashed(ix, ny - 18, ix + iw, ny - 18, COL.line);
      p.text(report.doorNote.head, ix, ny + 14, { size: 24, weight: 700, color: "#b51c6a" });
      return p.paragraph(report.doorNote.lines.join(" "), ix, ny + 56, iw, { size: 26, color: COL.dim }, 1.6);
    });

    /* 05 称号 + 徽章 */
    y = card(p, x, y + 28, w, 5, "title", "你的歌迷称号", (p, ix, iy, iw) => {
      let cy = p.paragraph(report.era.prefix, ix, iy + 10, iw, { size: 28, weight: 600, color: COL.accent }, 1.5);
      cy += 52;
      cy = p.paragraph(report.title.name, ix, cy, iw, { size: 72, weight: 900, gradient: ["#1fb5f3", "#0b63d8"] }, 1.25);
      cy = p.pills([`五迷等级 Lv.${report.level} · ${report.levelName}`], ix, cy - 22, iw, {
        size: 26,
        fill: COL.gold,
        color: "#1a1400",
      });
      cy = p.paragraph(report.title.desc, ix, cy + 58, iw, { size: 30 }, 1.7);
      cy = bars(p, ix, cy + 30, iw, report.traits);
      const earned = report.badges.filter((badge) => badge.earned).map((badge) => `★ ${badge.name}`);
      p.text(`点亮了 ${report.earned} / ${report.badges.length} 枚徽章`, ix, cy + 56, { size: 24, color: COL.faint });
      if (!earned.length) return cy + 56 + 10;
      return p.pills(earned, ix, cy + 78, iw, {
        size: 21,
        padX: 16,
        color: "#a06a00",
        fill: "rgba(255,207,92,0.22)",
        stroke: "rgba(214,160,30,0.6)",
      });
    });

    /* 06 偏好清单 + 安可歌单 */
    y = card(p, x, y + 28, w, 6, "prefs", "我的偏好清单", (p, ix, iy, iw) => {
      let cy = prefTiles(p, ix, iy + 20, iw, report.prefs, images);
      if (!report.setlist.length) {
        cy = p.paragraph("安可歌单：你一首都没点，把位置留给了全场的大合唱。", ix, cy + 46, iw, { size: 28 }, 1.7);
        return cy - p.tail(28);
      }
      p.line(ix, cy + 20, ix + iw, cy + 20, COL.line, 1);
      p.text("安可歌单", ix, cy + 74, { size: 26, color: COL.faint });
      const rowH = 108;
      report.setlist.forEach((song, i) => {
        const top = cy + 100 + i * rowH;
        // 一首一行：一条浅色的圆角带子，左边封面，右边是编号、歌名和收录的专辑
        p.box(ix, top, iw, 92, { r: 16, fill: "rgba(11,42,94,0.05)", stroke: COL.line });
        if (images[`song${i}`]) p.image(images[`song${i}`], ix + 14, top + 14, 64, 64, { r: 10 });
        else {
          p.box(ix + 14, top + 14, 64, 64, { r: 10, fill: COL.accent });
          logo(p, ix + 30, top + 30, 32, "#fff");
        }
        p.text(pad2(i + 1), ix + 118, top + 58, { size: 26, weight: 700, color: COL.accent, align: "right" });
        p.text(`《${song.label}》`, ix + 140, top + 52, { size: 32, weight: 700 });
        const info = songInfo(song.label) || {};
        p.text(fit(p, [info.album, info.year].filter(Boolean).join(" · ") || song.album, iw - 156, 22), ix + 140, top + 80, { size: 22, color: COL.dim });
      });
      return cy + 100 + report.setlist.length * rowH - (rowH - 92) + 4;
    });

    /* 07 关键词 + 留言 + 安可彩蛋 */
    y = card(p, x, y + 28, w, 7, "keywords", "我的 5525 关键词", (p, ix, iy, iw) => {
      let cy = p.pills(report.keywords, ix, iy + 10, iw, { size: 36, height: 80, padX: 30, fill: COL.gold, color: "#1a1400" });
      cy = p.paragraph(report.sentence, ix, cy + 52, iw, { size: 32 }, 1.8);
      cy -= p.tail(32, 1.8);
      // 留言像一张明信片：右上角贴着寄件人的照片（没贴就是纸飞机和 5525），下面靠右是署名
      if (report.message || report.stamp) {
        const size = 30;
        const lineHeight = 1.7;
        const lh = size * lineHeight;
        const pad = 28;
        const stampW = 104;
        const stampH = stampW * 1.2;
        const textW = iw - pad * 2 - stampW - 16;
        const lines = report.message ? p.wrap(report.message, textW, size, 600) : [];
        const contentH = lines.length ? (lines.length - 1) * lh + 40 + 44 : 36 * 2;
        const boxH = Math.max(pad * 2 + contentH, pad * 2 + stampH - 12);
        const top = cy + 20;
        p.box(ix, top, iw, boxH, { r: 22, fill: "rgba(31,181,243,0.08)", stroke: "rgba(11,99,216,0.3)" });
        stampArt(p, images.stamp, ix + iw - pad - stampW + 6, top + pad - 8, stampW, stampH, 3);
        lines.forEach((line, i) => p.text(line, ix + pad, top + pad + 30 + i * lh, { size, weight: 600, color: COL.accent }));
        if (lines.length) {
          p.text(`—— ${report.signature}`, ix + pad + textW, top + pad + 30 + (lines.length - 1) * lh + 44, { size: 24, weight: 600, color: COL.dim, align: "right" });
        } else {
          p.text("TO: 五月天", ix + pad, top + pad + 28, { size: 22, color: COL.dim });
          p.text(`FROM: ${report.signature}`, ix + pad, top + pad + 62, { size: 22, weight: 700 });
        }
        cy = top + boxH;
      }
      p.dashed(ix, cy + 22, ix + iw, cy + 22, COL.line);
      // 点过"听一条冷知识"的话，便签上是那一条；没点的话，是围着这份报告收尾的三句话
      const fact = Boolean(report.triviaShown);
      p.text(fact ? `安可彩蛋 ·《${SECTION_SONGS.useSongTitles ? SECTION_SONGS.encore : "5525"}》` : "安可 · 把这份报告收个尾", ix, cy + 70, { size: 26, weight: 700, color: "#a06a00" });
      let ty = cy + 124;
      (fact ? [report.trivia] : report.encore).forEach((line, i) => {
        ty = p.paragraph(line, ix, ty, iw, fact || i ? { size: 28 } : { size: 32, weight: 700 }, 1.7);
        ty += 14;
      });
      return ty - 14 - p.tail(28, 1.7);
    });

    /* 08 隐藏彩蛋：只有选了 2025 年 12 月 6 日广州场的人才有。蛋糕和网页上是同一张图（js/data-cake.js 里抠出来的玩偶），下面是敲开以后的寄语 */
    if (report.birthday && report.birthdayNote) {
      const cake = images.birthdayCake;
      const cakeW = 300;
      const cakeH = cake && cake.naturalHeight ? (cakeW * cake.naturalHeight) / cake.naturalWidth : (cakeW * 909) / 616;
      y = card(p, x, y + 28, w, 8, "encore", "12 月 6 日 · 你敲开的隐藏彩蛋", (p, ix, iy, iw) => {
        let cy = p.paragraph("这一颗彩蛋，只留给那晚在广州大湾区的人。敲开以后，是蛋糕，和写给那晚在场的你的几句话。", ix, iy + 10, iw, { size: 28 }, 1.7);
        cy -= p.tail(28);
        if (cake) {
          p.image(cake, ix + (iw - cakeW) / 2, cy + 26, cakeW, cakeH);
          cy += 26 + cakeH;
        }
        // 寄语写在一张黄便签上：先量好每一句占几行，再画底、写抬头和每一句
        const pad = 28;
        const size = 27;
        const lineHeight = 1.65;
        const gap = size * 0.5;
        const headH = 54;
        const wrapped = report.birthdayNote.lines.map((line) => p.wrap(line, iw - pad * 2, size, 600));
        const bodyH = wrapped.reduce((sum, rows) => sum + (rows.length - 1) * size * lineHeight + size * 0.24, 0) + (wrapped.length - 1) * (gap + size * 0.8);
        const top = cy + 30;
        p.box(ix, top, iw, pad * 2 + headH + bodyH, { r: 20, fill: "#fff6c9" });
        p.text(report.birthdayNote.head, ix + pad, top + pad + 18, { size: 22, weight: 800, color: "#a06a00" });
        let ty = top + pad + headH;
        wrapped.forEach((rows) => {
          p.paragraph(rows.join("\n"), ix + pad, ty, iw - pad * 2, { size, weight: 600, color: COL.ink }, lineHeight);
          ty += (rows.length - 1) * size * lineHeight + size * 0.24 + gap + size * 0.8;
        });
        return top + pad * 2 + headH + bodyH;
      }, { gold: true, tape: "rgba(255, 206, 64, 0.95)" });
    }

    /* 页脚：五个人站在一片光里 */
    y += 20;
    if (images.band) {
      const bw = 440;
      const bh = (bw * 600) / 854;
      floorGlow(ctx, x + w / 2, y + bh - 6, 300, dry);
      p.image(images.band, x + (w - bw) / 2, y, bw, bh);
      y += bh - 14;
    }
    // 脚边排着五个球：玛莎、石头、阿信、怪兽、冠佑
    const ballW = 64;
    const ballGap = 18;
    ["yellow", "green", "pink", "red", "blue"].forEach((key, i) => {
      Art.draw(ctx, `ball:${key}`, x + w / 2 - (5 * ballW + 4 * ballGap) / 2 + i * (ballW + ballGap), y, ballW);
    });
    y += ballW + 30;
    p.line(x, y, x + w, y, "rgba(255,255,255,0.2)", 1.5);
    y += 46;
    const stats = `${TOUR.totalShows} 场 · ${TOUR.totalCities} 个城市 · ${TOUR.totalDays} 天 · ${fmtNum(TOUR.attendees)} 人次`;
    let statsSize = 24;
    while (p.measure(stats, statsSize) > w) statsSize -= 2;
    p.text(stats, x + w / 2, y, { size: statsSize, color: "rgba(238,243,255,0.8)", align: "center" });
    y += 40;
    // 页脚：结尾再署一次名（和封面票面上是同一个人）
    y = authorLines(p, x + w / 2, y + 48, "rgba(238,243,255,0.88)", 22, "#ffffff");
    // 居中的段落要给它中心点的位置
    y = p.paragraph("歌迷自制，非官方出品 · 演唱会数据整理自公开资料 · 图片、海报和歌词片段版权归原作者所有", x + w / 2, y + 44, w, { size: 20, color: "rgba(238,243,255,0.55)", align: "center" }, 1.6);
    // 最末尾：一个二维码，扫一下就能打开这个网页、填自己的报告（直接双击打开的网页没有网址，就不画）
    if (qr) {
      y += 34;
      y = qrCard(p, x, y, w, qr) + 44;
    }
    // 整张长图只在最末尾署一次：这个应用是谁做的（淡淡的一行，但看得清）
    p.text(CREDIT.text, x + w / 2, y + 2, { size: 18, color: "rgba(238,243,255,0.5)", align: "center" });
    return y - p.tail(20, 1.6) + 84;
  }

  /** 地上的一团椭圆光：把画布竖着压扁以后再画圆形渐变 */
  function floorGlow(ctx, cx, cy, r, dry) {
    if (dry) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.22);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, "rgba(160,220,255,0.55)");
    g.addColorStop(1, "rgba(160,220,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }

  const rows2 = (n) => Math.max(0, n - 1);

  /** 预先加载图片；加载不出来就当作没有，画的时候跳过 */
  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      const done = (ok) => resolve(ok ? img : null);
      const timer = setTimeout(() => done(false), 5000);
      img.onload = () => {
        clearTimeout(timer);
        done(true);
      };
      img.onerror = () => {
        clearTimeout(timer);
        done(false);
      };
      img.src = imgSrc(src);
    });
  }

  /** 这张海报要用到的图片 */
  function imageSources(report) {
    const list = { band: "images/band.webp", car: "images/car.webp" };
    report.prefs.forEach((item, i) => {
      if (item.image) list[`pref${i}`] = item.image;
    });
    report.setlist.forEach((song, i) => {
      if (song.cover) list[`song${i}`] = song.cover;
    });
    if (report.doorShow) list.doorPoster = posterOf(report.doorShow.stop.id).file;
    return list;
  }

  /** 生日蛋糕：和网页上同一张图（js/data-cake.js 里的 data:image 地址，不读本地文件，双击打开网页时也画得上）；变不成就当没有，长图里只写寄语 */
  function loadCake() {
    return typeof CAKE_IMAGE === "string" ? loadImage(CAKE_IMAGE) : Promise.resolve(null);
  }

  /** 生成海报，返回 { url: 图片地址, width, height: 像素尺寸 } */
  async function render(report) {
    // 直接双击打开网页（file://）时，把本地图片画进画布会让整张图导不出来，所以只在网站地址下用真实图片
    const sources = window.location.protocol === "file:" ? {} : imageSources(report);
    const keys = Object.keys(sources);
    const loaded = await Promise.all(keys.map((key) => loadImage(sources[key])));
    const images = {};
    keys.forEach((key, i) => {
      images[key] = loaded[i];
    });
    // 蛋糕是嵌在页面里的图片，不读本地文件，双击打开网页时也画得上
    if (report.birthday) images.birthdayCake = await loadCake();
    if (report.stamp) images.stamp = await loadImage(report.stamp);

    const scratch = document.createElement("canvas").getContext("2d");
    const height = Math.ceil(draw(scratch, report, true, 1, images));
    // 内容很长时降低放大倍数，保证整张图的像素数不超限
    const scale = Math.min(MAX_SCALE, Math.sqrt(MAX_PIXELS / (WIDTH * height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(WIDTH * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    draw(ctx, report, false, scale, images);
    const url = canvas.toDataURL("image/jpeg", 0.9);
    canvas.width = 1;
    canvas.height = 1;
    return { url, width: Math.round(WIDTH * scale), height: Math.round(height * scale) };
  }

  return { render };
})();
