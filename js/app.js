/**
 * 页面流程：封面 → 检票（选场次）→ 时光机问答 → 生成中 → 报告 → 保存长图
 * 场次、题目、文案都在 data-*.js 里，这里只管流程和显示。
 *
 * 画面是一条时间线：白天在蓝天白云下检票登机，答题时天色从白天变成黄昏、再变成夜晚，
 * 报告出现在夜里的蓝海上。
 * 五月天的元素：皇冠 MAYDAY logo、纸飞机贴纸、五个球、白兔和卜球、路牌都是照着官方周边描成矢量的（形状在 data-art.js）；
 * 胡萝卜、粉色任意门、冰淇淋巴士、5525 的舞台（桁架、五个球、MAYDAY 大屏、圆形舞台）是用 SVG 和 CSS 画的；
 * 专辑封面、五个人的合影和头像、官方荧光棒、红色敞篷车用的是 images/ 文件夹里的真实图片。
 */
(() => {
  "use strict";

  const app = document.getElementById("app");
  const sky = document.getElementById("sky");
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
  const FONT = '"PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const GLOW_QUESTION = QUESTIONS.find((item) => item.id === "glow"); // 荧光棒的颜色和亮度都在这道题里
  const DEFAULT_STICK_COLOR = (GLOW_QUESTION.colors.find((color) => color.id === GLOW_QUESTION.defaultColor) || GLOW_QUESTION.colors[0]).id;
  const stickSrc = (id) => imgSrc(`images/stick-${id}.webp`); // 官方荧光棒，灯管点亮的版本，一个颜色一张
  // 小图模式的封面：唱片墙、点歌页、安可清单这些地方封面只有指甲盖大，用 images/wall/ 里的缩略图（200px WebP），
  // 全尺寸封面只留给点开唱片的弹层和长图画布。手机上这几页一次要拉一百多张图，全尺寸会拖慢很多
  const thumbSrc = (name) => {
    if (typeof name !== "string" || name.indexOf("images/") !== 0) return name;
    const bare = name.split("?")[0].replace(/^images\//, "images/wall/").replace(/\.(jpg|jpeg|png)$/i, ".webp");
    return `${bare}?v=${ASSET_VERSION}`;
  };
  // 更进一步（v105）：203 张缩略图拼成了 5 张雪碧图（清单在 js/data-wall.js），小图位不再发 200 个请求，
  // 而是画一张 2000×1000 的大图里的某一格——容器都是方形，background-size/position 用百分比就能无失真缩放；
  // 首屏空闲时会把 5 张雪碧图预取完（见 initMusic 后面），翻到唱片墙/点歌页时封面直接从缓存出。
  // 清单里没有的名字（理论上不会有）退回单张缩略图。
  const spriteHtml = (name) => {
    if (typeof name !== "string" || name.indexOf("images/") !== 0) return "";
    const key = name.split("?")[0].split("/").pop().replace(/\.(jpg|jpeg|png|webp)$/i, "");
    const sp = window.WALL_SPRITES;
    const m = sp && sp.map && sp.map[key];
    if (!m || !sp.atlases[m[0]]) return `<img src="${thumbSrc(name)}" alt="" loading="lazy" decoding="async">`;
    const atlas = sp.atlases[m[0]];
    const px = atlas.cols > 1 ? ((m[1] / (atlas.cols - 1)) * 100).toFixed(3) : "0";
    const py = atlas.rows > 1 ? ((m[2] / (atlas.rows - 1)) * 100).toFixed(3) : "0";
    return `<i class="cover-sprite" style="background-image:url('${imgSrc(atlas.src)}');background-size:${atlas.cols * 100}% ${atlas.rows * 100}%;background-position:${px}% ${py}%" aria-hidden="true"></i>`;
  };
  const LETTERS = "ABCDEFGH";
  const LOADING_LINES = ["正在检票…", "正在登机…", "正在飞向那一天…", "正在穿过任意门…", "正在点亮荧光棒…"];
  const DOOR_MAX_ROLLS = 3; // 任意门一共可以开几次（开满以后，就停在最后开到的那一天）
  const DOOR_ANGLE = 118; // 门板打开的角度：开过头一点，斜着立在门框右边，看得到门板的背面
  const DOOR_ANGLE_POSTER = DOOR_ANGLE + 9; // 门洞里贴了海报的时候再多开一点，让海报多露出来一些

  // 每道题放在什么底上：paper 纸片 / sky 直接放在天空上 / film 胶片 / postcard 明信片
  const SKIN = {
    era: "paper",
    album: "paper",
    member: "paper",
    live: "paper",
    glow: "sky",
    day: "paper",
    door: "sky",
    blindbox: "paper",
    setlist: "film",
    message: "postcard",
  };

  // 简笔线条图标，画在 24×24 的格子里
  const ICONS = {
    mic: '<path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z"/><path d="M6 11a6 6 0 0 0 12 0"/><path d="M12 17v4"/><path d="M8.5 21h7"/>',
    guitar: '<circle cx="9" cy="15.5" r="4.5"/><circle cx="12.6" cy="11.2" r="3"/><path d="M14.8 9l4.7-4.7"/><path d="M18 3.8l2.2 2.2"/>',
    bass: '<circle cx="8" cy="16.5" r="4.2"/><circle cx="11" cy="13" r="2.6"/><path d="M13 11l7.5-7.5"/><path d="M18.3 2.8l1.6 1.6M20.3 4.8l1.6 1.6"/>',
    drum: '<ellipse cx="12" cy="8" rx="7" ry="3"/><path d="M5 8v7c0 1.7 3.1 3 7 3s7-1.3 7-3V8"/><path d="M5.5 4.2l4 3.2M18.5 4.2l-4 3.2"/>',
    stick: '<rect x="10.4" y="9" width="3.2" height="12" rx="1.6"/><path d="M12 2v3.5M6.3 4.6l1.8 2.2M17.7 4.6l-1.8 2.2"/>',
    camera: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3z"/>',
    heart: '<path d="M12 20s-7-4.4-7-9.5A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.5C19 15.6 12 20 12 20z"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.5-3.2 2.7-5 5.5-5s5 1.8 5.5 5"/><circle cx="17" cy="9" r="2.3"/><path d="M16.2 14c2.4.3 4 2 4.5 4.5"/>',
    headphones: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.6"/><rect x="17" y="14" width="4" height="6" rx="1.6"/>',
    ticket: '<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M10 6v12" stroke-dasharray="2 2.4"/>',
    umbrella: '<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9z"/><path d="M12 12v6a2 2 0 0 0 4 0"/>',
    star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 5.9L12 16.4 6.7 19.3l1.2-5.9L3.4 9.3l6-.7z"/>',
    note: '<path d="M9 18V5.5L19 3.5V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    noteOff: '<path d="M9 18V5.5L19 3.5V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/><path d="M4 4l16 16"/>',
    chevronLeft: '<path d="M14.5 6L8.5 12l6 6"/>',
    chevronRight: '<path d="M9.5 6l6 6-6 6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  };
  const icon = (name) =>
    `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

  /* ---------- 插画：纸飞机、皇冠 logo、五个球、胡萝卜、任意门、冰淇淋巴士、演唱会现场 ---------- */

  /* ---------- 矢量素材：形状都在 data-art.js 里，这里只管放在哪、多大 ---------- */

  // 五个球：粉 = 阿信，红 = 怪兽，绿 = 石头，黄 = 玛莎，蓝 = 冠佑（键名和 member 那道题的选项 id 对应）
  const BALL_OF = { ashin: "pink", monster: "red", stone: "green", masa: "yellow", ming: "blue" };
  // 排成一排时的先后（和成员卡一致）：玛莎、石头、阿信、怪兽、冠佑
  const BAND = ["masa", "stone", "ashin", "monster", "ming"];
  // 舞台桁架上吊着的五个球，从左到右
  const STAGE_BALLS = ["green", "yellow", "pink", "blue", "red"];

  /** 成员 id 对应的那个球；peek 为 true 时表情往上挪（只探出半个头的时候用） */
  const ballUse = (id, className = "", peek = false) => Art.ball(BALL_OF[id] || id, className, 0, peek);

  /** 皇冠 MAYDAY logo；kind：all（皇冠在上、字母在下）/ crown（只要皇冠）/ word（只要字母） */
  const logoSvg = (className = "", kind = "all") => Art.logo(kind, className);

  /** 纸飞机贴纸：机身上写着「我想回到____那一天。」，机尾印着 25 周年的皇冠 */
  const paperPlaneSvg = (className = "") => Art.plane(className);
  const miniPlane = () => paperPlaneSvg("mini-plane");

  /** bilibili 的小电视图标（署名第一行用的） */
  const biliIcon = (className = "") => Art.bili(className);

  /** 首页的署名（头像 + 作者）：一份放在最底下那条边里，一份放在说明区里给矮屏用，样式里只显示其中一份 */
  const bylineHtml = (extra = "") => `<p class="byline${extra ? ` ${extra}` : ""}"><img src="${imgSrc(AUTHOR.avatar)}" alt="">作者${authorLockup("is-inline")}</p>`;

  /** 作者署名：第一行是小电视 + bilibili，第二行是 ID（is-inline 时并排写在一行里） */
  const authorLockup = (extra = "") => `<span class="bili-lockup${extra ? ` ${extra}` : ""}"><span class="bili-brand">${biliIcon()}<b class="bili-word">${esc(AUTHOR.platform || "bilibili")}</b></span><span class="bili-handle">${esc(AUTHOR.handle || AUTHOR.name)}</span></span>`;

  /** 把一段 <svg> 放进另一个 svg 里：(x, y) 是左上角，w 是宽度，高度按比例算 */
  function place(svg, x, y, w) {
    const box = /viewBox="([^"]+)"/.exec(svg)[1].split(" ");
    return svg.replace("<svg ", `<svg x="${x}" y="${y}" width="${w}" height="${((w * box[3]) / box[2]).toFixed(1)}"`);
  }

  // 胡萝卜：5525 周边里的胡萝卜小朋友，从参考图描成矢量的（坐标在 910×1166 的格子里）
  const CARROT = {
    leaf:
      "M295.9 507.9Q280 506 264.1 507.7L239.3 510.4Q224 512 209.6 506.6L201 503.4Q192 500 184.8 493.7L183.2 492.3Q176 486 172 477.3L168.3 469.5Q162 456 162 441.1L162 435Q162 419 148.7 410.1L127.3 395.9Q114 387 106.8 372.7L101.2 361.3Q94 347 94.6 331L95.4 311Q96 295 103.6 280.9L118.4 253.1Q126 239 138.7 229.2L148.3 221.8Q161 212 176.9 209.9L191.1 208.1Q207 206 217.1 193.6L222.9 186.4Q233 174 246.9 166.1L264 156.3Q275 150 287.6 149.1L290.4 148.9Q303 148 315.2 151.2L333.5 156Q349 160 363.7 153.6L375.7 148.5Q386 144 397.2 144L399.8 144Q411 144 420.9 149.3L433.9 156.4Q448 164 457 177.2L476 204.8Q485 218 491 203.2L500 180.8Q506 166 519.2 156.9L556.8 131.1Q570 122 585.7 119.1L609.3 114.9Q625 112 640.3 116.8L654.7 121.2Q670 126 679.6 138.8L698.4 164.2Q708 177 711.1 192.7L712.9 202.3Q716 218 710.9 233.2L707.1 244.8Q702 260 703.7 275.9L706.4 301.7Q708 317 702.6 331.4L701.4 334.6Q696 349 697.8 364.3L700.2 385.1Q702 401 695.3 415.5L686.7 434.5Q680 449 666.3 457.3L644.2 470.7Q632 478 618 480.7L615 481.3Q601 484 586.9 482.7L568.9 481Q558 480 551.7 489L550.3 491Q544 500 533.1 498.9L499.9 495.6Q484 494 488.3 478.6L492.1 465.1Q496 451 485.6 440.6L482.3 437.3Q473 428 462.6 436.1L460.4 437.9Q450 446 452.3 458.9L455.3 476.2Q458 492 442.2 494.5Z",
    leafDark:
      "M401.1 483.9Q392 476 380.1 474.4L345.9 469.6Q334 468 325.7 459.4L310.4 443.7Q303 436 292.6 433.3L289.1 432.4Q280 430 274.6 422.4L273.4 420.6Q268 413 266.2 403.8L258.3 363.8Q256 352 247.2 343.9L221.3 319.9Q216 315 212.4 308.7L211.6 307.3Q208 301 206.7 293.9L202.1 267.8Q200 256 201.5 244.1L204.5 219.9Q206 208 213 198.2L219 189.8Q226 180 235.9 173.2L257.1 158.8Q267 152 278.9 150.7L291.1 149.3Q303 148 314.6 151L337.4 157Q349 160 360 155.2L375.7 148.5Q386 144 397.2 144L399.8 144Q411 144 421.5 148L425.8 149.7Q437 154 444.9 163L464.1 185Q472 194 475.3 205.5L476.7 210.5Q480 222 471 230L461 239Q452 247 448.2 258.4L439.8 283.6Q436 295 440.3 306.2L453.7 341.8Q458 353 458 365L458 375Q458 387 462.1 398.3L467.9 413.7Q472 425 463.3 433.3L458.7 437.7Q450 446 452.1 457.8L455.9 480.2Q458 492 446.1 493.1Z M400 422.1Q404 415 403.1 406.9L402.9 405.1Q402 397 396.8 390.8L373.7 363.2Q366 354 370.8 343L384.7 311.5Q388 304 388.9 295.9L389.1 294.1Q390 286 386.5 278.6L385.6 276.6Q382 269 375.5 263.6L368.3 257.6Q359 250 347.1 248.7L334.9 247.3Q323 246 313.9 238.2L306.5 231.9Q302 228 296.1 228.9L294.9 229.1Q289 230 287 235.6L285.1 241Q282 250 286.3 258.5L290.6 267.3Q296 278 307.9 279.6L336.6 283.3Q342 284 346.5 287.1L347.5 287.9Q352 291 349.6 295.9L331.3 333.2Q326 344 327.2 355.9L328.8 373.1Q330 385 339.7 392L352.3 401Q362 408 368.7 418L374 426Q378 432 385.2 432.4Z M546.4 413Q538 411 537.1 402.4L536.9 400.6Q536 392 541.3 385.2L574.6 342.5Q582 333 580.5 321.1L575.5 281.9Q574 270 578.9 259.1L583.1 249.9Q588 239 586.5 227.1L585 214.8Q584 207 585.8 199.3L586.2 197.7Q588 190 594.9 186.2L608 178.8Q613 176 617 180.1L618 180.9Q622 185 621.8 190.7L620.4 235Q620 247 615.7 258.2L612.3 266.8Q608 278 612.7 289L617.3 300Q622 311 622 323L622 332.3Q622 342 617.5 350.6L616.5 352.4Q612 361 604.7 367.3L591.1 379.1Q582 387 574.5 396.4Z",
    body:
      "M428 1122.8Q410 1122 392.7 1117.1L328.3 1098.9Q311 1094 295.5 1084.8L269.9 1069.6Q257 1062 245.8 1052.1L243.2 1049.9Q232 1040 222.7 1028.2L213.2 1016.1Q202 1002 195.2 985.3L174.8 934.7Q168 918 165.3 900.2L160.7 870.8Q158 853 158 835L158 802Q158 784 161.1 766.3L166.9 732.7Q170 715 176.8 698.3L181.2 687.7Q188 671 199 656.7L227 620.3Q238 606 251.1 593.7L286.9 560.3Q300 548 315 538L327 530Q342 520 359.2 514.6L381.8 507.4Q399 502 417 500.7L438 499.3Q456 498 474 498.5L510 499.5Q528 500 545.2 505.3L569.8 512.7Q587 518 602.6 526.9L613.4 533.1Q629 542 642.6 553.8L714.4 616.2Q728 628 737.1 643.5L742.9 653.5Q752 669 756.9 686.3L767.1 722.7Q772 740 772.6 758L775.4 850Q776 868 771.2 885.4L760.8 923.6Q756 941 746.5 956.3L713.5 1009.7Q704 1025 691.9 1038.3L686.1 1044.7Q674 1058 658.8 1067.6L638.2 1080.4Q623 1090 606.2 1096.4L586.8 1103.6Q570 1110 552.1 1112.2Z",
    eye:
      "M519 868.7Q512 868 505.8 864.7L499.2 861.3Q493 858 488.1 853.1L486.9 851.9Q482 847 479 840.7L472.8 827.6L468 812Q467 806 466.5 786Q466 779 468.1 772.3L471.9 760.7Q474 754 477.8 748.1L488.2 731.9Q492 726 497.5 721.6L511.5 710.4Q517 706 524 705.4L533 704.6Q540 704 546.3 707.1L553.7 710.9Q560 714 563.7 719.9L568.3 727.1Q572 733 574.1 739.7L577.9 752.3Q580 759 580 766L580 783Q580 790 579.3 797L576.7 823Q576 830 573.4 836.5L572.6 838.5Q570 845 565.2 850.1L560.8 854.9Q556 860 549.6 862.8Z M378 872Q371 872 364.8 868.7L362.2 867.3Q356 864 351.6 858.6L342.4 847.4Q338 842 335 835.7L331 827.3Q328 821 328.4 814L329.6 794Q330 787 332.5 780.5L337.5 767.5Q340 761 343.9 755.2L358.1 733.8Q362 728 368 724.4L376 719.6Q382 716 389 716.5L401 717.5Q408 718 414.1 721.5L422.9 726.5Q429 730 433 735.8L434 737.2Q438 743 439.6 749.8L444.4 769.2Q446 776 446 783L446 805Q446 812 443.5 818.5L438.5 831.5Q436 838 431.6 843.4L422.4 854.6Q418 860 411.5 862.7Z",
    pupil:
      "M387.8 859.5Q382 858 378.3 853.3L373.7 847.7Q370 843 368.4 837.2L365.6 827.8Q364 822 364.4 816L365.6 798Q366 792 367.3 786.1L370.7 770.9Q372 765 374.9 759.8L383.1 745.2Q386 740 391 736.7L393.5 735Q398 732 403.4 732L405 732Q410 732 414.9 732.9L416.1 733.1Q421 734 424.6 737.6L429.8 742.8Q434 747 435.3 752.9L438.7 769.1Q440 775 440 781L440 800Q440 806 437.9 811.6L428.1 838.4Q426 844 421.5 848L414.3 854.3Q410 858 404.6 859.8Z M507.4 856.9Q502 856 497.8 852.5L484.6 841.8Q480 838 478.4 832.2L471.6 808.8Q470 803 470 797L470 780Q470 774 471.8 768.3L474.2 760.7Q476 755 479.5 750.1L482.5 745.9Q486 741 490.9 737.6L494.1 735.4Q499 732 505 732L510 732Q516 732 520.6 735.8L523.4 738.2Q528 742 530.2 747.6L541.8 776.4Q544 782 544 788L544 810Q544 816 542.4 821.8L539.6 832.2Q538 838 534.7 843L533.3 845Q530 850 524.6 852.7Z",
    mouth:
      "M504 948Q501 948 498.2 947.1L461.8 934.9Q459 934 456 934.2L434 935.8Q431 936 428.2 937.1L413.8 942.9Q411 944 408 944L395 944Q392 944 389.6 942.2L376.4 932.8Q374 931 373.5 928L370.5 910Q370 907 371.4 904.4L376.6 894.6Q378 892 380.9 891.4L385.1 890.6Q388 890 390.4 891.8L397.6 897.2Q400 899 401.4 901.6L404.6 907.4Q406 910 409 910L412 910Q415 910 417.7 908.7L437.3 899.3Q440 898 443 897.6L453 896.4Q456 896 458.8 897.2L490.2 910.8Q493 912 496 912L506 912Q509 912 511.8 910.9L516.2 909.1Q519 908 520.9 905.7L534.1 890.3Q536 888 539 888L542 888Q545 888 547 890.3L550 893.7Q552 896 551.8 899L550.2 920Q550 923 548.2 925.4L538.8 937.6Q537 940 534.2 941.1Z",
  };

  /** 胡萝卜小朋友：叶子会摇、会眨眼、会一蹦一蹦 */
  function carrotSvg(className = "", place = "") {
    return `<svg class="carrot ${className}" ${place} viewBox="0 0 910 1166" aria-hidden="true">
      <g class="carrot-hop">
        <g class="carrot-top"><path d="${CARROT.leaf}" fill="#12b900"/><path d="${CARROT.leafDark}" fill="#009126" fill-rule="evenodd"/></g>
        <path d="${CARROT.body}" fill="#ff5500"/>
        <g class="carrot-face"><path d="${CARROT.eye}" fill="#fff"/><path d="${CARROT.pupil}" fill="#194fa4"/><path d="${CARROT.mouth}" fill="#151705"/></g>
      </g>
    </svg>`;
  }


  // 彩色的 MAYDAY：六个字母六种颜色，一个字母一格
  const WORDMARK_COLORS = ["#5bbce6", "#f7d64a", "#f2573f", "#f08bb8", "#2fa866", "#f7d64a"];

  /** 彩色 MAYDAY 字标；outline 为 true 时四周加一圈白边（放在蓝天上用） */
  function wordmarkSvg(className = "", outline = false) {
    const letters = "MAYDAY".split("");
    const row = (body) =>
      letters
        .map(
          (ch, i) =>
            `<text x="${12 + i * 49}" y="70" textLength="44" lengthAdjust="spacingAndGlyphs"${typeof body === "string" ? ` fill="${body}"` : body ? ` fill="${WORDMARK_COLORS[i]}"` : ""}>${ch}</text>`,
        )
        .join("");
    return `<svg class="wordmark ${className}" viewBox="0 0 314 84" role="img" aria-label="MAYDAY">${outline ? `<g class="wm-edge">${row("#fff")}</g>` : ""}${row(true)}</svg>`;
  }

  /** 只定义一次、页面上到处用 <use> 引用的东西：矢量素材（data-art.js）和冰淇淋巴士 */
  const artDefs = () => `${Art.defs()}${iceBusSymbol()}`;

  const busUse = (className = "") => `<svg class="icebus ${className}" viewBox="0 0 236 218" aria-hidden="true"><use href="#icebus"></use></svg>`;

  /** 冰淇淋巴士：粉色车身、蓝白条纹的 ICE CREAM 招牌、车顶一排水果、车尾一束蓝气球和小白兔，轮毂上是皇冠 */
  function iceBusSymbol() {
    const face = (x, y, gap = 5, r = 1.5) => `<circle cx="${x - gap / 2}" cy="${y}" r="${r}" fill="#1f1f1f"/><circle cx="${x + gap / 2}" cy="${y}" r="${r}" fill="#1f1f1f"/><path d="M${x - gap / 2} ${y + 3.4} Q${x} ${y + 5.6} ${x + gap / 2} ${y + 3.4}" stroke="#1f1f1f" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
    const sprinkles = [[30, 166, -30, "#f7d64a"], [74, 150, 40, "#8f6cf0"], [96, 178, -20, "#5fd0f2"], [106, 191, 30, "#ff8fb8"], [62, 187, 10, "#8f6cf0"], [26, 191, -40, "#5fd0f2"], [150, 182, -25, "#f7d64a"], [176, 193, 35, "#8f6cf0"], [204, 185, -15, "#ff8fb8"], [222, 175, 25, "#5fd0f2"], [140, 197, 20, "#ff8fb8"], [198, 198, -30, "#f7d64a"], [88, 194, 15, "#ff8fb8"]]
      .map(([x, y, angle, color]) => `<rect x="${x}" y="${y}" width="5" height="1.9" rx=".95" fill="${color}" transform="rotate(${angle} ${x} ${y})"/>`)
      .join("");
    const balloons = [[21, 15, 10], [35, 10, 11], [54, 15, 12], [16, 33, 13.4], [61, 38, 13.4], [22, 54, 11], [54, 55, 11], [38, 63, 8.5], [35, 30, 18]]
      .map(([cx, cy, r], i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${i % 2 ? "#8fd0f0" : "#a6dcf6"}" stroke="#4aa8dc" stroke-width="1.3"/>`)
      .join("");
    const scallops = ["#f58fb9", "#5fc9ee", "#f58fb9", "#5fc9ee", "#f58fb9", "#5fc9ee"]
      .map((color, i) => `<path d="M${116 + i * 18} 110 H${134 + i * 18} V116 A9 9 0 0 1 ${116 + i * 18} 116 Z" fill="${color}"/>`)
      .join("");
    const wheel = (cx) => `<path d="M${cx - 25} 206 A25 25 0 0 1 ${cx + 25} 206 Z" fill="#e893bd"/>
      <circle cx="${cx}" cy="195" r="21.5" fill="#8a6550"/><circle cx="${cx}" cy="195" r="15.5" fill="#a98470"/>
      <use href="#art-crown" transform="translate(${cx - 7.65} 185.6) scale(${(15.3 / ART.crown.w).toFixed(4)})" fill="none" stroke="#fff" stroke-width="${(44.2 - 18).toFixed(1)}" stroke-linejoin="round"/>`;
    return `<symbol id="icebus" viewBox="0 0 236 218">
      <g>${balloons}<ellipse cx="30" cy="24" rx="5" ry="3" fill="#fff" opacity=".8" transform="rotate(-30 30 24)"/>
        <path d="M35 44 L48 97 M16 46 L48 97 M61 50 L48 97 M22 65 L48 97 M54 66 L48 97 M38 72 L48 97" stroke="#5cb8e8" stroke-width=".9" fill="none"/>
        <path d="M48 97 L39 93 Q35 98 41 101 Z M48 97 L57 93 Q61 98 55 101 Z" fill="#3f9fdc"/></g>
      <g><ellipse cx="9" cy="82" rx="5.5" ry="15" fill="#fff" stroke="#dfe5ec" stroke-width="1.2" transform="rotate(-12 9 82)"/>
        <ellipse cx="29" cy="80" rx="5.5" ry="15" fill="#fff" stroke="#dfe5ec" stroke-width="1.2" transform="rotate(12 29 80)"/>
        <path d="M3 79 L10 83 L6 93 Z" fill="#ff7a1a"/><path d="M3 79 L1 73 M4.5 78 L6 72" stroke="#2ec81a" stroke-width="1.7" stroke-linecap="round"/>
        <circle cx="19" cy="98" r="23" fill="#fff" stroke="#dfe5ec" stroke-width="1.2"/>
        <circle cx="12" cy="96" r="1.9" fill="#2b2b2b"/><circle cx="26" cy="96" r="1.9" fill="#2b2b2b"/>
        <circle cx="7.5" cy="102" r="2.5" fill="#ffc5d6"/><circle cx="30.5" cy="102" r="2.5" fill="#ffc5d6"/>
        <path d="M15.5 101.5 Q17.5 104.5 19.5 101.5 Q21.5 104.5 23.5 101.5" stroke="#2b2b2b" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        <path d="M15 118 Q16 127 21 122 Q24 130 28 124 Q32 131 36 123 Q40 127 39 117 Z" fill="#8a5436"/>
        <circle cx="27" cy="114" r="12.5" fill="#8a5436"/><path d="M18 110 Q22 103 30 104" stroke="#b07a52" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <path d="M17 124 H37 L27 143 Z" fill="#e9c48c" stroke="#c99a5c" stroke-width="1" stroke-linejoin="round"/>
        <path d="M20 126 L31 136 M34 126 L23 136 M19 130 H35 M21.5 134 H32.5" stroke="#c99a5c" stroke-width=".8"/></g>
      <g><circle cx="64" cy="66" r="11" fill="#f6a5c0"/><circle cx="64" cy="66" r="4" fill="#f8bcd6"/>
        <path d="M57 60 l2.6 -1.4 M68 59 l2.4 1.8 M56 70 l2.6 1.4 M70 69 l-2.2 2" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M90 44 Q97 46 96 54 Q104 60 101 70 Q97 80 87 78 Q77 75 78 64 Q80 56 84 52 Q83 46 90 44 Z" fill="#c9d84a"/>${face(91, 65, 7)}
        <g transform="rotate(-30 93 52)"><rect x="87" y="49.5" width="12" height="5" rx="2.5" fill="#f3dcb0"/><rect x="91.5" y="51" width="3" height="2" rx="1" fill="#d9b985"/></g>
        <path d="M142 41 L138 33 M142 41 L146 32 M142 41 L142 31" stroke="#2e9e2e" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="142" cy="60" r="19" fill="#ee2f24"/><path d="M132 45 Q142 38 152 45 Q146 48 142 45 Q138 48 132 45 Z" fill="#3cb83c"/>
        <g fill="none" stroke="#1b1b1b" stroke-width="2"><rect x="127" y="55" width="11.5" height="9.5" rx="2.4"/><rect x="145.5" y="55" width="11.5" height="9.5" rx="2.4"/><path d="M138.5 59 H145.5 M124 58 H127 M159 58 H162"/></g>
        <circle cx="132.7" cy="60" r="1.9" fill="#1b1b1b"/><circle cx="151.3" cy="60" r="1.9" fill="#1b1b1b"/>
        <path d="M135 71 Q142 75.5 149 71" stroke="#1b1b1b" stroke-width="1.7" fill="none" stroke-linecap="round"/>
        <path d="M172 54 Q183 54 183 66 Q183 77 172 77 Q161 77 161 66 Q161 54 172 54 Z" fill="#ffd93b"/>
        <path d="M170 54 Q169 48 165 47 M172 54 Q173 47 171 44 M174 54 Q177 48 180 48" stroke="#ffd93b" stroke-width="2" fill="none" stroke-linecap="round"/>
        <circle cx="167" cy="64" r="2" fill="#1f1f1f"/><circle cx="177" cy="64" r="2" fill="#1f1f1f"/><path d="M169.5 68.5 L172 71.5 L174.5 68.5 Z" fill="#ff9a1f"/>
        <path d="M196 45 L197 37" stroke="#8a5a2b" stroke-width="2" stroke-linecap="round"/><path d="M197 38 Q205 32 209 38 Q204 43 197 38 Z" fill="#2ea22e"/>
        <circle cx="196" cy="60" r="15.5" fill="#5ecb4f"/><ellipse cx="189" cy="53" rx="4.5" ry="2.6" fill="#fff" opacity=".75" transform="rotate(-35 189 53)"/>${face(196, 61, 11, 2.2)}
        <circle cx="229" cy="79" r="4.5" fill="#ff8fb8"/><circle cx="233" cy="72" r="3.4" fill="#ffd93b"/>
        <path d="M210 58 Q222 54 234 58 Q233 74 222 83 Q211 74 210 58 Z" fill="#ee3b2e"/>
        <path d="M212 57 Q222 50 232 57 Q227 60 222 57 Q217 60 212 57 Z" fill="#3cb83c"/>
        <g fill="#ffe9a8"><ellipse cx="216" cy="73" rx="1" ry="1.5"/><ellipse cx="228" cy="73" rx="1" ry="1.5"/><ellipse cx="222" cy="78" rx="1" ry="1.5"/></g>${face(222, 66, 9, 2.1)}</g>
      <path d="M9 112 H224 Q231 112 231 121 V196 Q231 205 222 205 H10 Q1 205 1 196 V125 Q1 112 9 112 Z" fill="#f8bcd6"/>
      <path d="M5 118 H227" stroke="#fdd7e6" stroke-width="2.4" stroke-linecap="round"/>
      ${sprinkles}
      <rect x="31" y="120" width="30" height="37" rx="7" fill="#3f7d5a"/>
      <circle cx="46" cy="130" r="6.4" fill="#8fd23a"/><circle cx="46" cy="143" r="6.4" fill="#8fd23a"/><circle cx="46" cy="150" r="4.6" fill="#8fd23a"/>
      <circle cx="43.6" cy="129" r="1.1" fill="#1f1f1f"/><circle cx="48.4" cy="129" r="1.1" fill="#1f1f1f"/><circle cx="43.6" cy="142" r="1.1" fill="#1f1f1f"/><circle cx="48.4" cy="142" r="1.1" fill="#1f1f1f"/>
      <rect x="68" y="119" width="44" height="38" rx="7" fill="#4d6b3a"/>
      <path d="M78 136 Q82 136 82 141 Q88 145 86 151 Q84 157 77 156 Q70 154 72 146 Q74 142 75 140 Q74 136 78 136 Z" fill="#86b83a"/>
      <path d="M74.5 145 l3 1.2 M81.5 145 l-3 1.2 M76 150 H80" stroke="#1f1f1f" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <path d="M96 128 Q106 126 108 136 Q108 146 99 149 Q90 146 90 136 Q92 128 96 128 Z" fill="#ee2f24"/>
      <path d="M92 128 Q99 122 106 128 Q102 131 99 128 Q96 131 92 128 Z" fill="#3cb83c"/>${face(99, 138, 7, 1.5)}
      <path d="M84 152 Q94 160 108 154 Q110 157 108 158 Q94 165 82 155 Z" fill="#f7cf3a"/>
      <rect x="116" y="114" width="109" height="44" rx="4" fill="#7a5470"/>
      <path d="M124 151 Q121 145 126 142 Q122 137 128 135 Q127 129 133 130 Q138 131 136 137 Q141 141 136 146 Q138 152 132 151 Z" fill="#fffaf2"/>
      <path d="M124 151 H136 L130 161 Z" fill="#e9c48c"/>
      <circle cx="151" cy="151" r="5.2" fill="#a04ad0"/><circle cx="160" cy="149" r="5.2" fill="#b45ad8"/>${face(155.5, 150, 8, 1.2)}
      <circle cx="173" cy="146" r="7.2" fill="#f06aa4"/>${face(173, 146, 5, 1.3)}
      <path d="M190 137 H214 A12 12 0 0 1 190 137 Z" fill="#ee3b4a"/><path d="M190 137 H214" stroke="#5ecb4f" stroke-width="2.6"/>
      <g fill="#2b1b1b"><ellipse cx="197" cy="142" rx=".9" ry="1.4"/><ellipse cx="207" cy="142" rx=".9" ry="1.4"/><ellipse cx="202" cy="146.5" rx=".9" ry="1.4"/></g>
      ${face(202, 132.6, 9, 1.7)}
      <rect x="216" y="139" width="11" height="17" rx="2" fill="#5fd0f2"/><rect x="215" y="137" width="13" height="3" rx="1.5" fill="#f7d64a"/>
      <path d="M224 138 L228 130" stroke="#ff8fb8" stroke-width="1.6" stroke-linecap="round"/>${face(221.5, 147, 5, 1.1)}
      <rect x="113" y="157" width="115" height="7.5" rx="2" fill="#b98552"/><rect x="113" y="157" width="115" height="2.2" rx="1.1" fill="#dba873"/>
      ${scallops}
      <path d="M56 85 Q56 72 70 71 L112 70 Q170 70 229 98 L229 106 Q160 111 78 113 Q52 113 50 100 Q50 89 56 85 Z" fill="url(#bus-stripe)" stroke="#3fa9dd" stroke-width="1.4" stroke-linejoin="round"/>
      <text x="61" y="102" textLength="160" lengthAdjust="spacingAndGlyphs" transform="rotate(-1.5 141 96)" font-family="Arial Black,Arial,Helvetica,sans-serif" font-size="23.5" font-weight="900" fill="#ffe95c" stroke="#fff" stroke-width="5" stroke-linejoin="round" paint-order="stroke">ICE CREAM</text>
      <circle cx="5" cy="163" r="4.2" fill="#ffe36b" stroke="#f7b84a" stroke-width="1.2"/>
      <rect x="15" y="170" width="38" height="11" rx="3" fill="#f06aa4"/>
      <text x="34" y="178.4" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="7.6" font-weight="900" fill="#fff" letter-spacing=".3">2025-2026</text>
      <path d="M18 188 H214" stroke="#8fdcf2" stroke-width="2" stroke-linecap="round"/>
      ${wheel(83)}${wheel(194)}
      <g><path d="M9 135 Q3 124 11 124 Q14 128 12 135 Z M14 135 Q14 121 21 125 Q22 131 16 135 Z" fill="#2ec81a"/>
        <ellipse cx="13" cy="146" rx="10" ry="12.5" fill="#ff6400"/>
        <ellipse cx="9.2" cy="144" rx="3.1" ry="4.3" fill="#fff" transform="rotate(-10 9.2 144)"/><ellipse cx="16.8" cy="144" rx="3.1" ry="4.3" fill="#fff" transform="rotate(10 16.8 144)"/>
        <ellipse cx="9.4" cy="144.6" rx="1.9" ry="2.7" fill="#194fa4"/><ellipse cx="16.6" cy="144.6" rx="1.9" ry="2.7" fill="#194fa4"/>
        <path d="M8 151 Q10 153.5 12 151.5 Q14 149.8 16 152" stroke="#151705" stroke-width="1.5" fill="none" stroke-linecap="round"/></g>
    </symbol>`;
  }

  /**
   * 任意门：沙滩上那扇玫红色的门。门板是真的 3D 转动（铰链在右边、把手在左边），朝观众这边打开，
   * 打开以后看得到门板的背面，露出通往那一天的门洞。open 为 true 时一上来就是开着的；
   * poster 是门洞里贴的海报地址（这一站的官方海报），给了的话日期缩到顶上
   */
  function doorMarkup({ date = "", tag = true, open = false, lock = false, poster = "" } = {}) {
    const [year, day] = date ? [date.slice(0, 4), date.slice(5).replace("-", ".")] : ["", ""];
    return `<div class="pdoor${open ? " is-open" : ""}${poster ? " is-poster" : ""}">
      <i class="pd-light"></i>
      <div class="pd-box">
        <i class="pd-cornice"></i>
        <div class="pd-frame">
          <div class="pd-inside"><img class="pd-poster"${poster ? ` src="${poster}"` : ""} alt="" decoding="async"><span class="pd-date"><b class="pd-year">${year}</b><b class="pd-day">${day}</b></span></div>
          <div class="pd-leaf" ${open ? `style="transform: rotateY(${DOOR_ANGLE}deg)"` : ""}>
            <div class="pd-face pd-front">
              <i class="pd-panel"></i>
              ${tag ? `<span class="pd-tag">${logoSvg("pd-tag-logo", "crown")}任意门</span>` : ""}
              ${lock
                ? `<button type="button" class="pd-knob-btn" aria-label="按住把手不放，拧到底，打开任意门"><svg class="pd-ring" viewBox="0 0 36 36" aria-hidden="true"><circle class="pd-ring-bg" cx="18" cy="18" r="16"/><circle class="pd-ring-fg" cx="18" cy="18" r="16"/></svg><i class="pd-knob"><b class="pd-grip"></b></i></button>`
                : `<i class="pd-knob"></i>`}
            </div>
            <div class="pd-face pd-back"><i class="pd-panel"></i><i class="pd-knob"></i></div>
            <i class="pd-hinge pd-hinge-t"></i><i class="pd-hinge pd-hinge-b"></i>
          </div>
        </div>
        <i class="pd-plinth"></i>
      </div>
      <i class="pd-shadow"></i>
    </div>`;
  }

  /** 门洞里的大字：上面是年份，下面是月日 */
  function doorDate(root, date) {
    const year = root.querySelector(".pd-year");
    const day = root.querySelector(".pd-day");
    if (year) year.textContent = date ? date.slice(0, 4) : "";
    if (day) day.textContent = date ? date.slice(5).replace("-", ".") : "";
  }

  /** 去过哪几场：寄语按这个来分，同一场、不同的人，拿到的寄语不一样 */
  const doorSalt = () => [...state.selected].join(",");

  /** 门开以后，门洞里的海报可以点：点了就跳到一张大卡片，上面是这一天的寄语 */
  function doorCardButton(root, show) {
    const inside = root.querySelector(".pd-inside");
    if (!show || !inside) return;
    inside.dataset.action = "door-card";
    inside.setAttribute("role", "button");
    inside.tabIndex = 0;
    inside.setAttribute("aria-label", "打开门里的寄语");
    // 这一块是现在才变成能点的：给它补上 iPhone 的开关标签（盯着新节点的那个观察者看不到这种变化）
    hapticize(inside);
  }

  /**
   * 门里的大卡片：上面是这一站的官方海报和这一天是哪一场，中间是一张贴在纸上的寄语（和报告结尾的便签一个样子），
   * 下面还是那两个按钮：再开一次 / 就是这一天
   */
  function openDoorCard(show) {
    const words = doorNoteOf(show, state.selected.has(show.id), doorSalt());
    const poster = posterOf(show.stop.id);
    const left = DOOR_MAX_ROLLS - state.doorRolls;
    openModal(`
      <div class="modal-bar">
        <span>门里的寄语</span>
        <button class="link-btn" data-action="close-modal">收起</button>
      </div>
      <div class="modal-body">
        <article class="dcard" aria-label="任意门的寄语">
          <div class="dc-poster">
            <img src="${imgSrc(poster.file)}" alt="" decoding="async">
            <span class="dc-name">${esc(poster.name)}</span>
            <b class="dc-date">${show.date.slice(0, 4)}<i>${show.date.slice(5).replace("-", ".")}</i></b>
          </div>
          <div class="dc-paper">
            ${doorHeadingHtml(show)}
            <div class="dc-note">
              <small>${esc(words.head)}</small>
              ${words.lines.map((line, i) => `<p${i ? "" : ` class="is-main"`}>${esc(line)}</p>`).join("")}
            </div>
          </div>
          <div class="dc-actions">
            ${left > 0 ? `<button class="btn btn-ghost btn-block" data-action="door-again">再开一次（还有 ${left} 次）</button>` : ""}
            <button class="btn btn-primary btn-block" data-action="door-ok">就是这一天</button>
          </div>
        </article>
      </div>`);
  }

  let liveSeq = 0;

  // 观众的几种姿势：手臂是"肩 → 肘 → 手"的折线；stick 是手里荧光棒的位置和倾角，phone 是举起来的手机
  const POSES = [
    { arms: [[-15, 24, -24, 3, -27, -23], [15, 24, 24, 2, 28, -25]], stick: [28, -25, -6] },
    { arms: [[-15, 24, -26, 3, -25, -27]], stick: [-25, -27, 8] },
    { arms: [[15, 24, 23, 0, 19, -21]], phone: [19, -28, -12] },
    { arms: [[-15, 24, -23, 1, -7, -21], [15, 24, 23, 1, 7, -21]] },
    { arms: [[15, 24, 28, 7, 35, -17]], stick: [35, -17, 24] },
    { arms: [[-15, 24, -24, 2, -28, -22]], stick: [-28, -22, -4], phone: [14, 12, 6] },
  ];

  /** 演唱会现场：远处的舞台和一束束灯光、悬在半空的大球、从后往前一层比一层近的观众，举起了一整片荧光棒 */
  function liveSvg() {
    liveSeq += 1;
    const def = (name) => `id="live${liveSeq}-${name}"`;
    const r = (name) => `url(#live${liveSeq}-${name})`;
    const rand = seededRandom(5525);
    const W = 390;
    const f = (n) => n.toFixed(1);
    const range = (a, b) => a + rand() * (b - a);

    // 从舞台往上打的一束束光
    let beams = "";
    ["#9fe4ff", "#5fb0ff", "#ffffff", "#ffe9a8", "#ffffff", "#5fb0ff", "#9fe4ff"].forEach((color, i) => {
      const x = 195 + (i - 3) * 30;
      const tip = 195 + (i - 3) * 78;
      beams += `<path class="beam" style="--d:${(i * 0.41).toFixed(2)}s" d="M${f(x - 6)} 52 L${f(tip - 30)} -40 L${f(tip + 34)} -40 L${f(x + 8)} 52 Z" fill="${color}" opacity=".17"/>`;
    });

    // 最远的那片观众：密密麻麻的小亮点，连成一片蓝海（只有一部分会闪，免得动画太多卡顿）
    let dots = "";
    for (let i = 0; i < 150; i += 1) {
      const depth = rand();
      const size = (1 + depth * 1.3) * range(0.8, 1.15);
      const delay = (-rand() * 3).toFixed(2);
      dots += `<circle${i % 3 === 0 ? ` class="tw" style="--d:${delay}s"` : ""} cx="${f(range(-6, W + 6))}" cy="${f(54 + depth * 20 + range(-2, 2))}" r="${f(size)}" fill="${r("dot")}"/>`;
    }
    let heads = "";
    for (let x = -6; x < W + 8; x += range(8, 11)) {
      heads += `<circle cx="${f(x)}" cy="${f(66 + range(-2.5, 2.5))}" r="${f(range(4.4, 5.6))}" fill="#10307a"/>`;
    }

    // 一排一排的观众：越靠前越大、颜色越深
    const rows = [
      { y: 84, s: 0.42, step: 13, ink: "#123a8c", rim: "rgba(160,215,255,.4)" },
      { y: 101, s: 0.58, step: 18, ink: "#0b2a72", rim: "rgba(160,215,255,.4)" },
      { y: 122, s: 0.78, step: 25, ink: "#061c52", rim: "rgba(165,218,255,.44)" },
      { y: 154, s: 1.06, step: 36, ink: "#03113a", rim: "rgba(175,222,255,.48)" },
      { y: 196, s: 1.5, step: 54, ink: "#01081f", rim: "rgba(185,228,255,.52)" },
    ];
    const bodies = [];
    const sticks = [];
    rows.forEach((row) => {
      let body = "";
      let stick = "";
      for (let x = -30 + range(0, 12); x < W + 30; x += row.step * range(1, 1.5)) {
        const pose = POSES[Math.floor(rand() * POSES.length)];
        const hair = Math.floor(rand() * 5);
        const place = `translate(${f(x)} ${f(row.y + range(-4, 4))}) scale(${f(row.s * range(0.9, 1.1) * (rand() < 0.5 ? -1 : 1))} ${f(row.s * range(0.94, 1.06))})`;
        body += `<g transform="${place}">
          ${hair === 4 ? `<ellipse cy="4" rx="12.6" ry="15" fill="${row.ink}"/>` : ""}
          <path d="${pose.arms.map((arm) => `M${arm[0]} ${arm[1]} L${arm[2]} ${arm[3]} L${arm[4]} ${arm[5]}`).join(" ")}" stroke="${row.ink}" stroke-width="7.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M-36 72 C-33 38 -25 20 -11 16 L-6 10 H6 L11 16 C25 20 33 38 36 72 Z" fill="${row.ink}"/>
          <ellipse rx="10" ry="11" fill="${row.ink}"/>
          ${hair === 1 ? `<circle cy="-12.4" r="4.8" fill="${row.ink}"/>` : ""}
          ${hair === 2 ? `<ellipse cx="9.5" cy="-1" rx="3.7" ry="8.2" fill="${row.ink}" transform="rotate(18 9.5 -1)"/>` : ""}
          ${hair === 3 ? `<path d="M-11.4 -3 A11.4 11.4 0 0 1 11.4 -3 Z" fill="${row.ink}"/><rect x="-13.6" y="-4.8" width="21" height="2.7" rx="1.3" fill="${row.ink}"/>` : ""}
          <path d="M-9.4 -5 A11.6 11.6 0 0 1 9.4 -5" stroke="${row.rim}" stroke-width="1.7" fill="none" stroke-linecap="round"/>
          ${pose.phone ? `<g transform="translate(${pose.phone[0]} ${pose.phone[1]}) rotate(${pose.phone[2]})"><rect x="-4.6" y="-8" width="9.2" height="15.2" rx="1.7" fill="#0b1c48"/><rect x="-3.5" y="-6.9" width="7" height="11.8" rx="1" fill="#d6eeff" opacity=".92"/></g>` : ""}
          ${pose.arms.map((arm) => `<circle cx="${arm[4]}" cy="${arm[5]}" r="3.9" fill="${row.ink}"/>`).join("")}
        </g>`;
        if (pose.stick) {
          const [hx, hy, angle] = pose.stick;
          // 靠前的三排荧光棒会挥动，远处的不动
          const delay = (-rand() * 2.6).toFixed(2);
          stick += `<g transform="${place} translate(${hx} ${hy}) rotate(${angle})"><g${row.s >= 0.78 ? ` class="lstick" style="--d:${delay}s"` : ""}>
            <circle cy="-27" r="27" fill="${r("halo")}"/>
            <rect x="-3.7" y="-50" width="7.4" height="46" rx="3.7" fill="${r("tube")}"/>
            <rect x="-4.3" y="-7" width="8.6" height="30" rx="4" fill="#eef2f7"/></g></g>`;
        }
      }
      bodies.push(body);
      sticks.push(stick);
    });

    // 离镜头最近的几团光：拍糊了的大光斑
    let bokeh = "";
    for (let i = 0; i < 14; i += 1) {
      bokeh += `<circle cx="${f(range(0, W))}" cy="${f(range(104, 196))}" r="${f(range(7, 16))}" fill="${r("dot")}" opacity="${f(range(0.22, 0.48))}"/>`;
    }
    let edgeLights = "";
    for (let x = 52; x < 342; x += 21) {
      edgeLights += `<circle cx="${x}" cy="51.5" r="1.4" fill="#fff"/>`;
    }
    return `<svg class="live" viewBox="0 0 ${W} 200" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <defs>
        <linearGradient ${def("sky")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#123a9a" stop-opacity=".2"/><stop offset=".4" stop-color="#1a55c8" stop-opacity=".36"/><stop offset="1" stop-color="#2a78e6" stop-opacity=".5"/></linearGradient>
        <radialGradient ${def("stage")}><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".28" stop-color="#d6f3ff" stop-opacity=".6"/><stop offset=".6" stop-color="#5fb0ff" stop-opacity=".24"/><stop offset="1" stop-color="#2a7cf0" stop-opacity="0"/></radialGradient>
        <radialGradient ${def("dot")}><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#d8f6ff" stop-opacity=".9"/><stop offset=".62" stop-color="#6cc4ff" stop-opacity=".4"/><stop offset="1" stop-color="#3f9ff0" stop-opacity="0"/></radialGradient>
        <radialGradient ${def("halo")}><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".2" stop-color="#c9f1ff" stop-opacity=".62"/><stop offset=".55" stop-color="#55b4ff" stop-opacity=".24"/><stop offset="1" stop-color="#2a7cf0" stop-opacity="0"/></radialGradient>
        <linearGradient ${def("tube")} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f8ff0"/><stop offset=".3" stop-color="#a8e6ff"/><stop offset=".5" stop-color="#fff"/><stop offset=".7" stop-color="#a8e6ff"/><stop offset="1" stop-color="#2f8ff0"/></linearGradient>
        <radialGradient ${def("orb")} cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#eaf9ff"/><stop offset=".3" stop-color="#6fcbff"/><stop offset=".7" stop-color="#1f74e0"/><stop offset="1" stop-color="#0a3a9a"/></radialGradient>
        <linearGradient ${def("screen")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fc8ff" stop-opacity=".5"/><stop offset="1" stop-color="#1f5fd0" stop-opacity=".16"/></linearGradient>
      </defs>
      <rect width="${W}" height="200" fill="${r("sky")}"/>
      ${beams}
      <rect x="66" y="8" width="258" height="40" rx="10" fill="#0c2c82" opacity=".72"/>
      <rect x="66" y="8" width="258" height="40" rx="10" fill="${r("screen")}"/>
      <rect x="18" y="16" width="14" height="35" rx="2" fill="#0b2a6e"/><rect x="358" y="16" width="14" height="35" rx="2" fill="#0b2a6e"/>
      <g fill="#dff6ff"><circle cx="25" cy="22" r="1.4"/><circle cx="25" cy="31" r="1.4"/><circle cx="365" cy="22" r="1.4"/><circle cx="365" cy="31" r="1.4"/></g>
      <circle cx="195" cy="27" r="40" fill="${r("stage")}"/>
      <circle cx="195" cy="27" r="17" fill="${r("orb")}"/>
      <ellipse cx="195" cy="37" rx="23" ry="4.6" fill="none" stroke="rgba(214,240,255,.6)" stroke-width="1.4" transform="rotate(-12 195 37)"/>
      <ellipse cx="195" cy="52" rx="225" ry="24" fill="${r("stage")}"/>
      <rect x="46" y="50.4" width="298" height="2.2" rx="1.1" fill="#eafaff" opacity=".92"/>${edgeLights}
      <g>${heads}<rect x="0" y="68" width="${W}" height="14" fill="#10307a"/></g>
      ${dots}
      ${rows.map((row, i) => bodies[i] + sticks[i]).join("")}
      ${bokeh}
    </svg>`;
  }

  /**
   * 5525 的舞台（照着舞台的参考图画的，从观众席正面看过去）：
   *   top     黑色的桁架吊着五个球，后面是一整面 LED 墙；两块大屏上是彩色的大字 MAYDAY，上面叠着描白的 25；中间的圆屏里是五个人
   *   bottom  从舞台伸进观众区的跑道，尽头是发着粉光的圆形小舞台，两边是观众举起来的荧光棒
   */
  function stageSvg(part) {
    const r = seededRandom(part === "top" ? 5525 : 5526);
    const f = (n) => n.toFixed(1);
    const range = (a, b) => a + r() * (b - a);
    const washes = STAGE_BALLS.map((key, i) => `<radialGradient id="stg-wash-${i}"><stop offset="0" stop-color="${ART.balls[key].body}" stop-opacity=".95"/><stop offset=".55" stop-color="${ART.balls[key].body}" stop-opacity=".3"/><stop offset="1" stop-color="${ART.balls[key].body}" stop-opacity="0"/></radialGradient>`).join("");

    if (part === "top") {
      const BX = [55, 115, 195, 275, 335];
      // 桁架：上下两根弦杆，中间是斜撑；弦杆中间一排小灯，最顶上还有几颗红灯
      let lattice = "";
      for (let x = 10; x < 380; x += 12) lattice += `M${x} 9.5 L${x + 12} 21.5 M${x + 12} 9.5 L${x} 21.5 `;
      let trussLights = "";
      let redLights = "";
      for (let x = 16, k = 0; x <= 376; x += 10, k += 1) {
        trussLights += `<circle cx="${x}" cy="15.5" r="3.8" fill="#fff" opacity=".18"/><circle cx="${x}" cy="15.5" r="1.25" fill="#fff"/>`;
        if (k % 3 === 1) redLights += `<circle cx="${x}" cy="6.2" r=".9"/>`;
      }
      // LED 墙：一块一块面板拼起来的，每个球后面透出它自己那种颜色的光
      let seams = "M14 45 H376 ";
      for (let x = 14; x <= 376; x += 36) seams += `M${x} 24 V66 `;
      const balls = STAGE_BALLS.map((key, i) => `<g transform="translate(${BX[i]} 49)"><g class="st-ball" style="--d:${(i * 0.37).toFixed(2)}s"><use href="#art-ball-${key}" transform="translate(-17.5 -17.5) scale(0.175)"/></g></g>`).join("");
      // 大屏上的 MAYDAY：六个字母一个一个上渐变色，拉得又高又窄；25 只描一道白边，压在字母中间
      const letterColors = [["#ff3d6e", "#ff8a5c"], ["#ffd23d", "#ff9a3d"], ["#b44cff", "#ff5ccf"], ["#3d8cff", "#7c5cff"], ["#4dffb0", "#3dc8ff"], ["#ff5c8a", "#ff3d5c"]];
      const letterGradients = letterColors.map(([from, to], i) => `<linearGradient id="stg-w${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`).join("");
      const sx = 0.19;
      const sy = 0.85;
      // 六个字母分成 MAY 和 DAY 两半，中间留一个口子给 25，字母一个都不挡
      const half = (x, part) => `<g transform="translate(${f(x - [0, 283][part] * sx)} ${f(73 - (ART.logo.h - ART.logo.wordH) * sy)}) scale(${sx} ${sy})">${ART.logo.letters.slice(part * 3, part * 3 + 3).map((d, k) => `<path d="${d}" fill="url(#stg-w${part * 3 + k})"/>`).join("")}</g>`;
      const letters = (x) => half(x + 7, 0) + half(x + 74, 1);
      const screen = (x) => `M${x + 5} 68 L${x + 113} 68 L${x + 118} 124 L${x} 124 Z`;
      let edge = "";
      for (let x = 30; x <= 360; x += 7.5) edge += `<circle cx="${x}" cy="130" r=".9"/>`;
      // 灯光从桁架往下打
      let beams = "";
      ["#bfe6ff", "#ffffff", "#ffe9a8", "#ffffff", "#ffb8dc", "#ffffff", "#bfe6ff"].forEach((color, i) => {
        const x = 42 + i * 51;
        beams += `<path class="beam" style="--d:${(i * 0.43).toFixed(2)}s" d="M${f(x - 1.5)} 22 L${f(x - 22)} 137 L${f(x + 22)} 137 L${f(x + 1.5)} 22 Z" fill="${color}"/>`;
      });
      return `<svg class="stage stage-live stage-top" viewBox="0 0 390 136" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs>
          <linearGradient id="stg-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040a24"/><stop offset="1" stop-color="#03061a"/></linearGradient>
          <radialGradient id="stg-fire" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="#ffe9b3"/><stop offset=".45" stop-color="#ff9d3c"/><stop offset=".8" stop-color="#d5481f"/><stop offset="1" stop-color="#6e170f"/></radialGradient>
          <radialGradient id="stg-halo"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
          <pattern id="stg-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r=".8" fill="#e6f1ff" opacity=".5"/></pattern>
          <clipPath id="stg-clip-l"><path d="${screen(36)}"/></clipPath>
          <clipPath id="stg-clip-r"><path d="${screen(236)}"/></clipPath>
          <clipPath id="stg-clip-c"><circle cx="195" cy="96" r="28"/></clipPath>
          ${washes}${letterGradients}
        </defs>
        <rect width="390" height="136" fill="url(#stg-sky)"/>
        <rect x="14" y="24" width="362" height="42" rx="1.5" fill="#070c1e"/>
        <rect x="14" y="24" width="362" height="42" fill="url(#stg-dots)"/>
        ${STAGE_BALLS.map((key, i) => `<ellipse cx="${BX[i]}" cy="49" rx="40" ry="29" fill="url(#stg-wash-${i})"/>`).join("")}
        ${beams}
        <path d="${seams}" stroke="#02040c" stroke-width="1.3"/>
        <g fill="none" stroke="#59637f"><path d="M8 9.5 H382 M8 21.5 H382" stroke-width="1.7"/><path d="M8 9.5 V21.5 M382 9.5 V21.5" stroke-width="2.4"/><path d="${lattice}" stroke-width="1" stroke="#454e68"/></g>
        <g fill="#ff4d5a">${redLights}</g>
        ${trussLights}
        ${balls}
        <path d="${screen(36)} ${screen(236)}" fill="#070a16" stroke="#2a3350" stroke-width="1.2" stroke-linejoin="round"/>
        <g clip-path="url(#stg-clip-l)">${letters(36)}<text class="st-25" transform="translate(98 0) scale(0.7 1)" y="106" text-anchor="middle">25</text></g>
        <g clip-path="url(#stg-clip-r)">${letters(236)}<text class="st-25" transform="translate(298 0) scale(0.7 1)" y="106" text-anchor="middle">25</text></g>
        <circle cx="195" cy="96" r="29.6" fill="#05070f"/>
        <circle cx="195" cy="96" r="28" fill="url(#stg-fire)"/>
        <g clip-path="url(#stg-clip-c)"><image href="${imgSrc("images/band.webp")}" x="165" y="77.8" width="60" height="42.2"/></g>
        <circle cx="195" cy="96" r="28" fill="none" stroke="#fff" stroke-opacity=".22"/>
        <rect y="124" width="390" height="12" fill="#04061a"/>
        <rect x="184" y="124" width="22" height="12" fill="#0c1338"/>
        <g fill="#fff" opacity=".85">${edge}</g>
        <g fill="#fff"><circle cx="166" cy="129" r="7" fill="url(#stg-halo)"/><circle cx="166" cy="129" r="2.3"/><circle cx="224" cy="129" r="7" fill="url(#stg-halo)"/><circle cx="224" cy="129" r="2.3"/></g>
      </svg>`;
    }

    // 观众：一排一排的座位，每个人举着一支荧光棒（大部分是蓝的，少数是粉的）；中间是跑道和圆形小舞台，那一条里不放人
    let crowd = "";
    let n = 0;
    for (let row = 0; row < 14; row += 1) {
      const depth = row / 13;
      for (let col = 0; col < 27; col += 1) {
        const y = 7 + row * 8.6 + range(-1.4, 1.4);
        const x = 7 + col * 14.4 + range(-2.2, 2.2);
        if (x > 114 && x < 276) continue;
        const size = (1.7 + depth * 1.5) * range(0.85, 1.15);
        n += 1;
        crowd += `<circle${n % 3 === 0 ? ` class="tw" style="--d:${(-r() * 3).toFixed(2)}s"` : ""} cx="${f(x)}" cy="${f(y)}" r="${f(size)}" fill="${r() < 0.2 ? "url(#stb-pink)" : "url(#stb-dot)"}"/>`;
      }
    }
    // 小舞台四四方方的框、跑道两边、圆形小舞台脚边，都是一粒一粒的小灯
    let frameLights = "";
    for (let y = 26; y <= 108; y += 8.2) frameLights += `<circle cx="126" cy="${f(y)}" r="1.2"/><circle cx="264" cy="${f(y)}" r="1.2"/>`;
    for (let x = 134; x <= 256; x += 8.6) frameLights += `<circle cx="${f(x)}" cy="113" r="1.2"/>`;
    let edge = "";
    for (let k = 0; k <= 11; k += 1) {
      const t = k / 11;
      edge += `<circle cx="${f(189 - 44 * t)}" cy="${f(3 + 78 * t)}" r="1.3"/><circle cx="${f(201 + 44 * t)}" cy="${f(3 + 78 * t)}" r="1.3"/>`;
    }
    let ring = "";
    for (let k = 0; k < 28; k += 1) {
      const a = (k / 28) * Math.PI * 2;
      ring += `<circle cx="${f(195 + Math.cos(a) * 57)}" cy="${f(89 + Math.sin(a) * 24.5)}" r="1.5"/>`;
    }
    return `<svg class="stage stage-live stage-bottom" viewBox="0 0 390 124" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
      <defs>
        <linearGradient id="stb-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050c22" stop-opacity="0"/><stop offset=".14" stop-color="#04081c"/><stop offset="1" stop-color="#020614"/></linearGradient>
        <radialGradient id="stb-dot"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#d8f6ff" stop-opacity=".9"/><stop offset=".62" stop-color="#6cc4ff" stop-opacity=".4"/><stop offset="1" stop-color="#3f9ff0" stop-opacity="0"/></radialGradient>
        <radialGradient id="stb-pink"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#ffe0ef" stop-opacity=".9"/><stop offset=".62" stop-color="#ff9ad0" stop-opacity=".4"/><stop offset="1" stop-color="#ff6fbd" stop-opacity="0"/></radialGradient>
        <radialGradient id="stb-plat" cx=".5" cy=".38" r=".7"><stop offset="0" stop-color="#fffafc"/><stop offset=".5" stop-color="#ffd9ec"/><stop offset="1" stop-color="#ff9fd6"/></radialGradient>
        <radialGradient id="stb-glow"><stop offset="0" stop-color="#ff9fd6" stop-opacity=".5"/><stop offset="1" stop-color="#ff9fd6" stop-opacity="0"/></radialGradient>
        <linearGradient id="stb-run" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101a36"/><stop offset="1" stop-color="#070b18"/></linearGradient>
      </defs>
      <rect width="390" height="124" fill="url(#stb-bg)"/>
      ${crowd}
      <ellipse cx="195" cy="88" rx="150" ry="62" fill="url(#stb-glow)"/>
      <rect x="120" y="14" width="150" height="104" rx="9" fill="#06091a" stroke="#1b2340" stroke-width="1.2"/>
      <path d="M189 0 L201 0 L245 82 L145 82 Z" fill="url(#stb-run)" stroke="rgba(255,255,255,0.5)" stroke-width="1" stroke-linejoin="round"/>
      <g fill="#fff" opacity=".9">${edge}${frameLights}</g>
      <ellipse cx="195" cy="93" rx="60" ry="24" fill="rgba(0,0,0,0.5)"/>
      <ellipse cx="195" cy="89" rx="57" ry="24.5" fill="#2a1022"/>
      <g fill="#ff8fd0">${ring}</g>
      <ellipse cx="195" cy="83" rx="53" ry="22" fill="url(#stb-plat)"/>
      <ellipse cx="195" cy="83" rx="53" ry="22" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.2"/>
    </svg>`;
  }

  /* ---------- 天上的球：每翻一页换一个球 ---------- */

  // 天上只挂这五个球：封面上先是阿信的粉球，之后每翻一页换下一个
  const ORB_ORDER = ["pink", "yellow", "green", "red", "blue"];
  let orbIndex = -1;

  const orbFace = (key) => `<svg class="orb-svg" viewBox="0 0 200 200" aria-hidden="true"><use href="#art-face-${key}"></use></svg>`;

  /** 把 key 那个球挂到天上（天色暗下来它也跟着落下去） */
  function setOrb(key) {
    const sun = sky && sky.querySelector(".sun");
    const art = document.getElementById("orb-art");
    if (!sun || !art) return;
    if (art.dataset.orb === key) return;
    art.dataset.orb = key;
    sun.style.setProperty("--ball", ART.balls[key].body);
    art.innerHTML = orbFace(key);
    // 换上去的时候转着放大进来
    art.classList.remove("is-swap");
    void art.offsetWidth;
    art.classList.add("is-swap");
  }

  /** 翻到下一页：换下一个球 */
  const nextOrb = () => {
    orbIndex = (orbIndex + 1) % ORB_ORDER.length;
    return ORB_ORDER[orbIndex];
  };

  /** 答题页按题号定球，退回上一题时看到的还是同一个球 */
  const orbForQuestion = (index) => {
    orbIndex = (2 + index) % ORB_ORDER.length;
    return ORB_ORDER[orbIndex];
  };

  /** 封面底部：草坡上站着五个人（照片抠出来的，全身都在），脚边排着五个球 */
  function sceneSvg() {
    const balls = BAND.map((id, i) => `<g transform="translate(${99 + i * 58} 220)"><g class="scene-ball" style="--d:${(i * 0.28).toFixed(2)}s"><use href="#art-ball-${BALL_OF[id]}" transform="translate(-27 -27) scale(0.27)"/></g></g>`).join("");
    // 前面这层草坡画两遍：一遍铺满整个宽度（压矮屏幕的时候也不露边），一遍盖住五个人的脚
    const grass = "M0 218 C 70 210, 150 220, 215 216 S 370 208, 430 218 L430 250 L0 250 Z";
    return `<svg class="scene" viewBox="0 0 430 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 134 C 70 112, 150 128, 215 120 S 360 108, 430 128 L430 250 L0 250 Z" fill="url(#g-hill)"/>
      <path d="${grass}" fill="url(#g-grass)"/>
      <g class="scene-folk">
        <image href="${imgSrc("images/band.webp")}" x="74" y="18" width="282" height="198.2"/>
        <path d="${grass}" fill="url(#g-grass)"/>
        ${balls}
      </g>
    </svg>`;
  }

  /** 喵星人：5525 舞台上那个会飞的大猫球 */
  function catSvg() {
    return `<svg class="cat" viewBox="0 0 96 96" aria-hidden="true">
      <path d="M48 28 L48 8" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      <circle cx="48" cy="7" r="4.5" fill="#6fe3ff"/>
      <path d="M21 42 L14 12 L39 27 Z" fill="#fff"/>
      <path d="M75 42 L82 12 L57 27 Z" fill="#fff"/>
      <circle cx="48" cy="56" r="30" fill="#fff"/>
      <circle cx="37" cy="53" r="4" fill="#0b63d8"/>
      <circle cx="59" cy="53" r="4" fill="#0b63d8"/>
      <circle cx="38.4" cy="51.6" r="1.3" fill="#fff"/>
      <circle cx="60.4" cy="51.6" r="1.3" fill="#fff"/>
      <path d="M43 62 Q 48 67 53 62" stroke="#0b63d8" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path d="M13 58 L27 60 M13 68 L27 65 M83 58 L69 60 M83 68 L69 65" stroke="#0b63d8" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }

  /** 诺亚方舟 */
  function arkSvg() {
    return `<svg class="ark" viewBox="0 0 132 72" aria-hidden="true">
      <rect x="40" y="22" width="52" height="18" rx="3" fill="#f3e3bd"/>
      <path d="M35 23 L66 6 L97 23 Z" fill="#c9552b"/>
      <rect x="60" y="28" width="12" height="12" rx="2" fill="#8a5a2b"/>
      <path d="M66 6 L66 2" stroke="#8a5a2b" stroke-width="2"/>
      <path d="M66 2 L78 5 L66 8 Z" fill="#1fb5f3"/>
      <path d="M8 40 L124 40 L110 60 L22 60 Z" fill="#8a5a2b"/>
      <path d="M8 40 L124 40 L121 45 L11 45 Z" fill="#6d4420"/>
      <path d="M4 65 Q 14 60 24 65 T 44 65 T 64 65 T 84 65 T 104 65 T 124 65" stroke="#6fe3ff" stroke-width="3" fill="none" stroke-linecap="round"/>
    </svg>`;
  }

  const state = {
    nickname: "",
    message: "",
    stamp: "", // 寄件人贴的那张照片（data:image 地址，只留在这次答题里，不上传到任何地方）
    selected: new Set(), // 选中的场次 id
    answers: {}, // 题目 id → 选项 id
    query: "",
    year: "all", // 选场次时按年份筛选
    qIndex: 0,
    report: null,
    busy: false,
    eraYear: null, // 入坑年份
    glow: 60, // 荧光棒亮度 0–100
    stickColor: DEFAULT_STICK_COLOR, // 荧光棒的颜色（glow 那道题 colors 里的 id）
    doorShowId: null, // 任意门抽到的那一场
    doorRolls: 0,
    setlist: [], // 点的歌，按点的先后排
    bbDraws: [], // 老头球盲盒：每一抽抽到的六个球（每一项是六个球的 key，按抽的先后排）
    bbLive: null, // 正在往空格里飞的那一抽（落地了几个就先放几个）
    bbPick: 0, // 最后留下了第几抽（bbDraws 里的序号）
    encore: 0, // 安可值 0–100
  };
  const timers = [];

  /* ---------- 小工具 ---------- */

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  /** 换一个按钮上的字。按钮里可能铺着一层看不见的震动标签（iPhone 上用，见后面"震动"一段）：只换字，不碰标签 */
  function setBtnText(btn, text) {
    if (!btn) return;
    const label = btn.querySelector(".haptic-tap");
    if (!label) {
      btn.textContent = text;
      return;
    }
    for (const node of Array.from(btn.childNodes)) {
      if (node !== label) node.remove();
    }
    btn.appendChild(document.createTextNode(text));
  }

  /** 注册一个定时器，离开页面时会统一清掉 */
  function later(fn, ms, repeat = false) {
    const id = repeat ? setInterval(fn, ms) : setTimeout(fn, ms);
    timers.push(id);
    return id;
  }

  function clearTimers() {
    timers.forEach((id) => {
      clearInterval(id);
      clearTimeout(id);
    });
    timers.length = 0;
  }

  /** 数字从 0 滚到目标值 */
  function countUp(el, to, duration = 1100) {
    if (reduceMotion || !to) {
      el.textContent = fmtNum(to);
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      el.textContent = fmtNum(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /**
   * 时光机跳到某一年：step 是一步几年（两头的 ‹ › 是 1 和 -1），或者直接给年份（点刻度上有专辑的那一年）。
   * 比普通按钮震得重一点：一下就是一年
   */
  function jumpTimeMachine(step, e, year) {
    e.haptic = 22;
    const q = QUESTIONS[state.qIndex];
    const range = document.getElementById("tl-range");
    if (!range) return;
    const target = year || Math.max(q.min, Math.min(q.max, Number(range.value) + step));
    // 记下来：接着拖滑条的时候，从这一年往后每滑过一年才震
    range.dataset.lastYear = String(target);
    syncTimeMachine(q, target, true);
    const noteEl = document.getElementById("tl-note");
    if (noteEl) noteEl.textContent = eraNote(q, target);
  }

  /** 荧光棒现在是什么颜色（glow 那道题 colors 里的一项） */
  function stickColor() {
    return GLOW_QUESTION.colors.find((color) => color.id === state.stickColor) || GLOW_QUESTION.colors.find((color) => color.id === GLOW_QUESTION.defaultColor) || GLOW_QUESTION.colors[0];
  }

  /** 一根点亮的官方荧光棒：亮度跟着 --glow 走，光晕跟着 --hue 走（放在按钮里的时候用 span） */
  function stickHtml(className = "", tag = "div") {
    return `<${tag} class="glow-stick ${className}" style="--hue: ${stickColor().hue}deg"><i class="glow-halo" aria-hidden="true"></i><img src="${stickSrc(state.stickColor)}" alt="五月天 5525 官方荧光棒"></${tag}>`;
  }

  /* ---------- 背景：天空 ---------- */

  function paintSky() {
    if (!sky) return;
    const rand = seededRandom(5525);
    // 云只在画面最上面一条里飘，免得挡住下面的字
    const clouds = [[1, 0.62, 58], [6.5, 0.4, 46], [3.5, 0.5, 70], [9, 0.34, 52]]
      .map(([top, scale, time], i) => `<i class="cloud" style="top:${top}%;--s:${scale};--t:${time}s;--d:${-i * 13 - 4}s"></i>`)
      .join("");
    let stars = "";
    for (let i = 0; i < 80; i += 1) {
      const size = rand() * 2 + 1;
      stars += `<i class="star" style="left:${(rand() * 100).toFixed(2)}%;top:${(rand() * 100).toFixed(2)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;opacity:${(rand() * 0.6 + 0.3).toFixed(2)};animation-delay:${(rand() * 3.4).toFixed(2)}s"></i>`;
    }
    sky.innerHTML = `
      <svg class="defs" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          ${artDefs()}
          <pattern id="bus-stripe" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)"><rect width="22" height="22" fill="#55c6f0"/><rect width="9" height="22" fill="#aee9fa"/></pattern>
          <linearGradient id="g-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe58c"/><stop offset="1" stop-color="#8fc44a"/></linearGradient>
          <linearGradient id="g-grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9d65a"/><stop offset="1" stop-color="#5f9e2e"/></linearGradient>
        </defs>
      </svg>
      <div class="sky-dusk"></div>
      <div class="sky-night"></div>
      <div class="stars">${stars}</div>
      <i class="sphere"></i>
      <i class="sun"><span class="orb-art" id="orb-art"></span></i>
      <div class="clouds">${clouds}</div>
      <div class="sky-balls">${BAND.map((id, i) => `<i class="sky-ball" style="--d:${(i * 0.24).toFixed(2)}s">${ballUse(id, "", true)}</i>`).join("")}</div>`;
  }

  /** 天色：dusk（黄昏）和 night（夜晚）各是 0–1 之间的小数 */
  function setSky({ dusk = 0, night = 0 } = {}) {
    if (!sky) return;
    sky.style.setProperty("--o-dusk", dusk.toFixed(3));
    sky.style.setProperty("--o-night", night.toFixed(3));
  }

  /** 答题越往后天越黑：从白天，经过挂着红色星球的黄昏，到满天星星的夜晚 */
  function skyForQuestion(index) {
    const p = QUESTIONS.length > 1 ? index / (QUESTIONS.length - 1) : 0;
    const night = p < 0.5 ? 0 : clamp((p - 0.5) / 0.3, 0, 1);
    const dusk = p < 0.5 ? clamp((p - 0.3) / 0.2, 0, 1) : clamp(1 - (p - 0.5) / 0.3, 0, 1);
    return { dusk, night };
  }

  /* ---------- 页面切换 ---------- */

  // 和 style.css 里 wipe-in / wipe-out 的时长对得上（毫秒）。幕布 280 毫秒盖满；250 毫秒时屏幕其实已经全盖住了
  // （前沿那条亮边比幕布宽出来一截），就在这时候换底下的内容，中间只停三四帧
  const WIPE_COVER_MS = 250;
  const WIPE_LEAVE_MS = 420;
  let wipeEl = null;

  /** 把还挂着的幕布拿掉（紧接着又要换屏的时候） */
  function removeWipe() {
    wipeEl = null;
    app.ownerDocument.querySelectorAll(".wipe").forEach((el) => el.remove());
  }

  /**
   * 换一屏。第一次打开（之前没有别的屏）就是新的一屏自己立上来；
   * 换屏的时候分三步（样式在 style.css 的"换屏"一段）：
   *   1. 点下去，一条亮蓝的前沿带着深蓝的幕布从右边匀速扫进来（0.25 秒）。这一步很轻：旧的一屏原样留在底下，
   *      新的一屏先造好但还不排版（is-covering），所以开头不顿；
   *   2. 幕布盖住了，旧的一屏撤走、新的一屏这时才排版——手机上要花的那一下藏在幕布底下，看不见；
   *   3. 等新的一屏画出来了（过一帧），幕布再带着一条淡蓝的尾巴匀速扫出去（0.4 秒）。
   * 第七轮以前是一点下去就先排版新的一屏、旧的一屏先淡掉，三条彩带里最后一条是纸色的：开头卡一下，中间整屏发白一下
   */
  function show(name, html, { report = false, ready = null } = {}) {
    clearTimers();
    closeModal();
    stopGlide();
    stopPageTilt();
    // 点亮荧光棒那一下铺在整页上的光：定时撤它的那一下被 clearTimers 取消了，这儿直接撤
    document.querySelectorAll(".encore-boom").forEach((el) => el.remove());
    const root = document.documentElement;
    const old = app.querySelector(".screen:not(.is-covering)");
    const wiped = Boolean(old) && !reduceMotion;
    const section = document.createElement("section");
    section.className = "screen is-entering";
    section.innerHTML = html;
    if (wiped) {
      section.className = "screen is-covering";
      // 已经有一块幕布正在盖（刚点过又要换屏）：接着用它；正在往外扫的那块换一块新的
      const existing = document.querySelector(".wipe");
      if (existing && !existing.classList.contains("is-leaving")) {
        wipeEl = existing;
      } else {
        removeWipe();
        wipeEl = document.createElement("div");
        wipeEl.className = "wipe is-covering";
        wipeEl.setAttribute("aria-hidden", "true");
        wipeEl.innerHTML = "<i></i><i></i><i></i>";
        document.body.appendChild(wipeEl);
      }
      app.appendChild(section);
      later(swap, WIPE_COVER_MS);
    } else {
      removeWipe();
      swap();
    }

    function swap() {
      if (wiped) {
        // 旧的一屏撤走，新的一屏落回原来的文档流里，这一下才排版
        if (old && old.isConnected) old.remove();
        app.querySelectorAll(".screen").forEach((el) => {
          if (el !== section) el.remove();
        });
        section.className = "screen is-entering is-wiped";
      } else {
        app.replaceChildren(section);
      }
      root.classList.toggle("report-mode", report);
      root.classList.remove("no-scroll");
      document.body.classList.remove("party", "finale");
      document.body.dataset.screen = name;
      setSky({ night: name === "loading" || report ? 1 : 0 });
      if (name !== "quiz") setOrb(nextOrb());
      window.scrollTo(0, 0);
      // 新的一屏已经换上、落在原来的位置上了：这时候才能量它里面东西的位置、叫醒该出来的东西（ready）。
      // 不能在 show() 一开头就做——那会儿新的一屏还挂在旁边没显示（is-covering），苹果浏览器量它里面什么都是 0
      if (ready) {
        try {
          ready();
        } catch (err) {
          console.error(err);
        }
      }
      const curtain = wipeEl;
      if (!curtain) return;
      // 等一帧：这一帧里新的一屏第一次排版、画出来（幕布还盖着）；下一帧幕布才开始走，而且它的头一帧还看不出来。
      // 排版慢的机器上这一帧会晚到，但幕布一定是等新的一屏画出来了才走，中间不会露出空白
      requestAnimationFrame(() => {
        if (wipeEl !== curtain || !curtain.isConnected) return;
        curtain.className = "wipe is-leaving";
        window.setTimeout(() => {
          if (wipeEl === curtain) wipeEl = null;
          curtain.remove();
        }, WIPE_LEAVE_MS + 80);
      });
    }
  }

  /* ---------- 封面：白天的天空 ---------- */

  function viewIntro() {
    show("intro", `
      <div class="intro">
        <p class="eyebrow">#5525 LIVE TOUR · 回到那一天</p>
        <h1 class="intro-title">我的 <span>5525</span><br>大报告</h1>
        <p class="lead">五月天 25 周年巡回演唱会。选出去过的场次，搭一趟时光机，生成属于你的那份记忆。</p>
        <ul class="pass">
          <li><b data-count="${TOUR.totalShows}">0</b><span>场演出</span></li>
          <li><b data-count="${TOUR.totalCities}">0</b><span>个城市</span></li>
          <li><b data-count="${TOUR.totalDays}">0</b><span>天</span></li>
        </ul>
        <div class="intro-cta">
          <button class="btn btn-gold btn-lg" data-action="start">检票入场</button>
          <span class="deco deco-sign" aria-hidden="true">${Art.sign("is-sticker")}</span>
        </div>
        <div class="intro-foot">
          <p class="fine">大约 3 分钟 · 不用登录 · 答题只留在这台设备上</p>
          <p class="legal-row">歌迷自制，非官方出品 · <button class="link-btn" data-action="about">图片与数据来源</button></p>
          ${bylineHtml("is-inline intro-byline")}
          <span class="deco deco-line" aria-hidden="true">${Art.line("is-sticker")}</span>
        </div>
      </div>
      <span class="logo-sticker intro-logo" aria-hidden="true">${logoSvg("", "all")}</span>
      <span class="deco deco-bunny" aria-hidden="true">${Art.bunny("is-sticker")}</span>
      ${paperPlaneSvg("plane intro-plane")}
      ${sceneSvg()}
      <div class="foot-strip">${bylineHtml()}</div>`);
    app.querySelectorAll("[data-count]").forEach((el) => countUp(el, Number(el.dataset.count)));
  }

  /* ---------- 第一步：检票，选场次 ---------- */

  // 按年份筛选：2023 年只有跨年的那几场，所以和 2024 并成一组
  const YEARS = [...new Set(SHOWS.map((show) => show.date.slice(0, 4)))];
  const yearLabel = (year) => (year === "2023" ? "2023–24" : year);

  function yearsHtml() {
    const items = [["all", "全部"], ...YEARS.map((year) => [year, yearLabel(year)])];
    return items
      .map(([value, label]) => `<button class="year${state.year === value ? " is-on" : ""}" data-action="filter-year" data-year="${value}" aria-pressed="${state.year === value}">${label}</button>`)
      .join("");
  }

  /** 这一座城市的场次在哪几年（按年份筛选时只算选中的那一年）：2024、2024–26 */
  function stopYears(stop) {
    const years = [...new Set(stop.shows.filter((show) => state.year === "all" || show.date.startsWith(state.year)).map((show) => show.date.slice(0, 4)))];
    return years.length > 1 ? `${years[0]}–${years[years.length - 1].slice(2)}` : years[0] || "";
  }

  function chipHtml(show) {
    // 改过期的场次：显示实际演出日期，下面一行标注原定日期
    const moved = show.planned !== show.date;
    const on = state.selected.has(show.id);
    return `<button class="chip${moved ? " is-moved" : ""}" data-action="toggle-show" data-show="${show.id}" aria-pressed="${on}" aria-label="${show.stop.city} ${fmtDate(show.date)}${moved ? `（原定 ${fmtDate(show.planned)}）` : ""}"><b>${stopYears(show.stop).includes("–") ? `<i class="chip-year">${show.date.slice(2, 4)}</i>` : ""}${fmtShort(show.date)}</b><small>${moved ? `原${fmtShort(show.planned)}` : on ? `✓ 周${weekdayOf(show.date)}` : `周${weekdayOf(show.date)}`}</small></button>`;
  }

  function stopMatches(stop) {
    const query = state.query.trim().toLowerCase();
    if (query && !`${stop.city}${stop.venue}`.toLowerCase().includes(query)) return false;
    return state.year === "all" || stop.shows.some((show) => show.date.startsWith(state.year));
  }

  function stopsHtml() {
    const groups = new Map();
    STOPS.forEach((stop) => {
      if (!stopMatches(stop)) return;
      // 按年份筛选时，所有站归到选中的那一年下面
      const year = state.year === "all" ? stop.shows[0].date.slice(0, 4) : state.year;
      if (!groups.has(year)) groups.set(year, []);
      groups.get(year).push(stop);
    });

    const html = [];
    groups.forEach((stops, year) => {
      const last = stops[stops.length - 1];
      const shown = state.year === "all" ? stops.length : stops.reduce((sum, stop) => sum + stop.shows.filter((show) => show.date.startsWith(state.year)).length, 0);
      const range = state.query ? "" : year === "2023" || state.year !== "all" ? `${shown} 场` : `第 ${stops[0].firstNo}–${last.lastNo} 场`;
      html.push(`<h2 class="group-title"><b>${yearLabel(year)}</b><span>${range}</span></h2>`);
      stops.forEach((stop) => {
        html.push(`
          <article class="stop paper no-tape" data-id="${stop.id}">
            <i class="hole"></i>
            <div class="stop-head">
              <div>
                <h3>${esc(stop.city)}${stop.tag ? `<span class="tag">${esc(stop.tag)}</span>` : ""}<small class="stop-year">${stopYears(stop)}</small></h3>
                <p>${esc(stop.venue)} · ${stop.shows.length} 场</p>
              </div>
              <b class="stop-count" id="count-${stop.id}" hidden></b>
              <button class="link-btn" data-action="pick-all" aria-pressed="false">全选</button>
            </div>
            <div class="chips">${stop.shows.map(chipHtml).join("")}</div>
            ${stop.note ? `<p class="stop-note">${esc(stop.note)}</p>` : ""}
            <i class="stop-stamp" hidden>全勤</i>
          </article>`);
      });
    });
    if (html.length) return html.join("");
    return `<p class="empty paper no-tape">${state.query ? "没有找到这个城市，换个关键词试试" : "没有符合条件的场次"}</p>`;
  }

  function syncDock() {
    const count = document.getElementById("pick-count");
    if (!count) return;
    count.textContent = String(state.selected.size);
    setBtnText(document.getElementById("next-btn"), state.selected.size ? "登机" : "一场没去，继续");

    // 底部托盘里摆着最近选的几张票根
    const tray = document.getElementById("tray");
    if (!tray) return;
    const chosen = SHOWS.filter((show) => state.selected.has(show.id));
    tray.hidden = chosen.length === 0;
    tray.innerHTML =
      chosen
        .slice(-3)
        .reverse()
        .map((show) => `<span class="tray-stub"><b>${fmtShort(show.date)}</b>${esc(show.stop.city)}</span>`)
        .join("") + (chosen.length > 3 ? `<span class="tray-more">+${chosen.length - 3}</span>` : "");
  }

  /** 某个城市的场次变化后，刷新它的日期按钮、"全选"、计数和底部托盘 */
  function syncStop(stopEl) {
    const stop = STOPS.find((item) => item.id === stopEl.dataset.id);
    if (!stop) return;
    stopEl.querySelectorAll(".chip").forEach((chip) => {
      chip.setAttribute("aria-pressed", String(state.selected.has(chip.dataset.show)));
    });
    const picked = stop.shows.filter((show) => state.selected.has(show.id)).length;
    const all = picked === stop.shows.length;
    const button = stopEl.querySelector("[data-action='pick-all']");
    setBtnText(button, all ? "取消全选" : "全选");
    button.setAttribute("aria-pressed", String(all));
    const count = stopEl.querySelector(".stop-count");
    if (count) {
      count.textContent = `${picked}/${stop.shows.length}`;
      count.hidden = picked === 0;
    }
    const stamp = stopEl.querySelector(".stop-stamp");
    if (stamp) stamp.hidden = !all;
    syncDock();
  }

  function viewShows() {
    state.query = "";
    show("shows", `
      <header class="head">
        <button class="icon-btn" data-action="back-intro" aria-label="返回封面">←</button>
        <p class="eyebrow">第一步 · 检票</p>
        <h1>你去过哪几场？</h1>
        <p class="lead">5525 一共唱了 ${TOUR.totalShows} 场。点选你在场的日期，可以多选；一场都没去也可以继续。</p>
        <span class="sticker sticker-head" aria-hidden="true">${wordmarkSvg("head-mark", true)}</span>
      </header>
      <div class="pass-wrap">
        <div class="peek-balls" aria-hidden="true">${BAND.map((id) => `<i class="peek">${ballUse(id, "", true)}</i>`).join("")}</div>
        <div class="pass pass-board" aria-hidden="true">
          <div><span>乘客</span><b>WMLS</b></div>
          <div><span>航班</span><b>5525</b></div>
          <div><span>登机口</span><b>任意门</b></div>
          <div><span>座位</span><b>25</b></div>
        </div>
      </div>
      <label class="search paper no-tape">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input id="search" type="search" placeholder="搜索城市或场馆" autocomplete="off">
      </label>
      <div class="years" id="years" aria-label="按年份筛选">${yearsHtml()}</div>
      <div id="stops">${stopsHtml()}</div>
      <div class="dock paper no-tape">
        <div class="tray" id="tray" hidden></div>
        <p class="dock-count">已检票 <b id="pick-count">0</b> 场</p>
        <div class="dock-actions">
          <button class="btn btn-ghost" data-action="clear-picks">清空</button>
          <button class="btn btn-primary" data-action="to-quiz" id="next-btn">登机</button>
        </div>
      </div>`);
    app.querySelectorAll(".stop").forEach(syncStop);
    syncDock();
  }

  /* ---------- 第二步：时光机问答 ---------- */

  function eraNote(q, year) {
    const exact = q.milestones.find((m) => m.year === year);
    if (exact) return exact.note;
    const album = q.milestones.filter((m) => m.album && m.year < year).pop();
    return album ? q.betweenNote.replace("{album}", album.album) : "";
  }

  /** 到这一年为止，入坑几年了 */
  function eraLine(q, year) {
    const end = TOUR.endDate.slice(0, 4);
    const years = Number(end) - year;
    return years > 0 ? `到 ${end} 年，已经同行了 ${years} 年` : "今年刚刚掉进五月天";
  }

  /** 时光机：一块仪表盘，拨动操纵杆（滑块）把年份停在哪一年；四位数字里变了的那一位会翻一下 */
  function timelineHtml(q) {
    const year = state.eraYear || q.default;
    const pct = (y) => ((y - q.min) / (q.max - q.min)) * 100;
    const digits = String(year).split("").map((digit) => `<span class="tm-digit"><i>${digit}</i></span>`).join("");
    return `
      <p class="hint">${esc(q.hint || "")}</p>
      <div class="tm-pick">
        <div class="tm" id="tm" style="--year: ${pct(year).toFixed(2)}%">
          <div class="tm-plate">
            <i class="tm-led"></i><i class="tm-led"></i><i class="tm-led"></i>
            <span class="tm-name">时光机<small>TIME MACHINE</small></span>
            <i class="tm-lamp" aria-hidden="true"></i>
          </div>
          <div class="tm-screen">
            <i class="tm-ring" aria-hidden="true"></i>
            <i class="tm-ring is-far" aria-hidden="true"></i>
            <div class="tm-year" id="tl-year" aria-hidden="true">${digits}</div>
            <p class="tm-era" id="tm-era">${esc(eraLine(q, year))}</p>
          </div>
          <p class="year-note" id="tl-note">${esc(eraNote(q, year))}</p>
          <div class="tm-track">
            <button type="button" class="tm-step" data-action="tm-step" data-step="-1" aria-label="上一年">‹</button>
            <div class="tm-rail">
              <div class="range-wrap">
                <input id="tl-range" type="range" min="${q.min}" max="${q.max}" step="1" value="${year}" aria-label="入坑年份" style="--fill: ${pct(year)}%">
              </div>
              <div class="tl-marks" aria-hidden="true">
                ${q.milestones.map((m) => `<i class="${m.album ? "major" : ""}"${m.album ? ` data-action="tm-year"` : ""} data-year="${m.year}" style="left: ${pct(m.year)}%"></i>`).join("")}
              </div>
              <div class="range-labels"><span>${q.min}</span><span>${q.max}</span></div>
            </div>
            <button type="button" class="tm-step" data-action="tm-step" data-step="1" aria-label="下一年">›</button>
          </div>
        </div>
      </div>
      ${q.footNote ? `<p class="tl-foot">${esc(q.footNote)}</p>` : ""}
      <button class="btn btn-primary btn-block" data-action="timeline-ok">${esc(q.nextLabel || "就是这一年")}</button>`;
  }

  /** 时光机跟着年份走：翻牌、亮度条、刻度上的灯；运转的时候两个圈转得快一点 */
  function syncTimeMachine(q, year, flip) {
    const box = document.getElementById("tm");
    const yearEl = document.getElementById("tl-year");
    if (!box || !yearEl) return;
    const range = document.getElementById("tl-range");
    const pct = ((year - q.min) / (q.max - q.min)) * 100;
    if (range) {
      range.value = String(year);
      range.style.setProperty("--fill", `${pct}%`);
    }
    box.style.setProperty("--year", `${pct.toFixed(2)}%`);
    String(year).split("").forEach((digit, i) => {
      const cell = yearEl.children[i];
      if (!cell) return;
      if (flip && cell.textContent !== digit) {
        cell.classList.remove("is-flip");
        void cell.offsetWidth; // 重新触发一次翻牌动画
        cell.classList.add("is-flip");
      }
      cell.firstElementChild.textContent = digit;
    });
    const eraEl = document.getElementById("tm-era");
    if (eraEl) eraEl.textContent = eraLine(q, year);
    box.querySelectorAll(".tl-marks i").forEach((mark) => mark.classList.toggle("is-on", Number(mark.dataset.year) <= year));
    box.classList.add("is-running");
    later(() => box.classList.remove("is-running"), 460);
    syncRangeTaps(); // iPhone 上滑轨两边铺的那两段标签跟着手柄挪
  }

  function glowHtml(q) {
    const value = state.glow;
    return `
      <p class="hint">${esc(q.hint || "")}</p>
      <div class="glow-pick" id="glow-pick" style="--glow: ${value / 100}">
        ${stickHtml()}
        <div class="glow-value"><b id="glow-num">${value}</b><span>%</span></div>
        <div class="range-wrap">
          <input id="glow-range" type="range" min="0" max="100" step="1" value="${value}" aria-label="荧光棒亮度" style="--fill: ${value}%">
        </div>
        <div class="range-labels"><span>${esc(q.minLabel)}</span><span>${esc(q.maxLabel)}</span></div>
        <p class="year-note" id="glow-note">${esc(GLOW_NOTES.find(([min]) => value >= min)[1])}</p>
        <div class="stick-colors" role="group" aria-label="荧光棒的颜色">
          <span>官方荧光棒有五个颜色，点点看</span>
          ${q.colors.map((color) => `<button class="color-dot${color.id === state.stickColor ? " is-on" : ""}" data-action="stick-color" data-color="${color.id}" style="--c:${color.hex}" aria-pressed="${color.id === state.stickColor}" aria-label="${color.label}"></button>`).join("")}
        </div>
      </div>
      <button class="btn btn-primary btn-block" data-action="glow-ok">就是这亮度</button>`;
  }

  /** 任意门停在哪儿了：这一段结果，门下面和大卡片上用的是同一份 */
  function doorHeadingHtml(show) {
    const attended = state.selected.has(show.id);
    return `
      <p class="label">任意门把你送到了</p>
      <h2>${esc(show.stop.city)} · ${esc(show.stop.venue)}</h2>
      <div class="pill-row">
        <span class="pill">巡演第 ${show.no} 场</span>
        <span class="pill">周${weekdayOf(show.date)}</span>
        <span class="pill ${attended ? "pill-on" : ""}">${attended ? "那天你在场" : "那天你不在"}</span>
      </div>`;
  }

  function doorResultHtml(show) {
    return `${doorHeadingHtml(show)}
      <p class="door-whisper" id="door-whisper">点一下门里的海报，里面还有一句话</p>`;
  }

  function doorHtml(q) {
    const show = SHOWS.find((item) => item.id === state.doorShowId);
    return `
      <p class="hint">${esc(q.hint || "")}</p>
      <div class="door-stage" id="door-stage">
        ${doorMarkup({ date: show ? show.date : "", open: Boolean(show), lock: true })}
        <div class="door-result" id="door-result"></div>
        <div class="door-actions" id="door-actions"></div>
      </div>`;
  }

  /** 根据有没有抽过，刷新任意门的状态、下面的结果和按钮 */
  function renderDoor() {
    const stage = document.getElementById("door-stage");
    const result = document.getElementById("door-result");
    const actions = document.getElementById("door-actions");
    const door = stage && stage.querySelector(".pdoor");
    if (!stage || !door) return;
    const button = door.querySelector(".pd-knob-btn");
    const show = SHOWS.find((item) => item.id === state.doorShowId);
    if (!show) {
      doorDate(door, "");
      door.classList.remove("is-poster");
      const inside = door.querySelector(".pd-inside");
      if (inside) delete inside.dataset.action;
      if (button) button.disabled = false;
      wireKnob(button);
      result.innerHTML = `<p class="door-unknown">按住门上的把手不放，拧到底</p>`;
      actions.innerHTML = `<button class="btn btn-ghost btn-block" data-action="door-open">打开任意门</button>`;
      return;
    }
    doorDate(door, show.date);
    door.classList.add("is-open");
    stage.classList.add("is-open");
    // 门洞里先换上这一站的官方海报；寄语夹在海报后面，再点一下才出来
    const poster = door.querySelector(".pd-poster");
    if (poster) poster.src = imgSrc(posterOf(show.stop.id).file);
    door.classList.add("is-poster");
    if (button) button.disabled = true;
    // 门板停在贴了海报时的角度（正在开门的那一下由 rollDoor 自己转过来，这里写的会被那段动画盖住）
    const leaf = door.querySelector(".pd-leaf");
    if (leaf) {
      leaf.style.transition = "none";
      leaf.style.transform = `rotateY(${leafAngle(door)}deg)`;
    }
    doorCardButton(door, show);
    result.innerHTML = doorResultHtml(show);
    const left = DOOR_MAX_ROLLS - state.doorRolls;
    actions.innerHTML = `
      ${left > 0 ? `<button class="btn btn-ghost" data-action="door-open">再开一次（还有 ${left} 次）</button>` : ""}
      <button class="btn btn-primary btn-block" data-action="door-ok">就是这一天</button>`;
  }

  /** 门板真正停住的角度：门洞里贴着海报的时候，比平常多开一点 */
  const leafAngle = (door) => (door.classList.contains("is-poster") ? DOOR_ANGLE_POSTER : DOOR_ANGLE);

  /**
   * 让门板从 from 度转到 to 度：先推一下，顺势打开，开到头再轻轻弹回来一点，像真的门那样有惯性。
   * 转完了调用 done
   */
  function swingLeaf(leaf, from, to, duration, done) {
    const set = (deg) => {
      leaf.style.transition = "none";
      leaf.style.transform = `rotateY(${deg}deg)`;
    };
    if (reduceMotion || typeof leaf.animate !== "function") {
      set(to);
      later(done, reduceMotion ? 0 : Math.round(duration * 0.4));
      return;
    }
    const opening = to > from;
    // 打开：先往里推一点，一路开过去，轻轻过头再停住；关上：先拉开一点，再合上
    const nudge = opening ? -2.2 : 3.4;
    const over = opening ? 3.8 : -2.6;
    const settle = opening ? -1.4 : 1;
    const anim = leaf.animate(
      [
        { transform: `rotateY(${from}deg)`, easing: "cubic-bezier(0.5, 0, 0.8, 0.5)" },
        { transform: `rotateY(${from + nudge}deg)`, offset: opening ? 0.06 : 0.09, easing: opening ? "cubic-bezier(0.16, 0.72, 0.26, 1)" : "cubic-bezier(0.4, 0, 0.7, 0.5)" },
        { transform: `rotateY(${to + over}deg)`, offset: 0.84, easing: "cubic-bezier(0.4, 0, 0.6, 1)" },
        { transform: `rotateY(${to + settle}deg)`, offset: 0.94, easing: "cubic-bezier(0.4, 0, 0.6, 1)" },
        { transform: `rotateY(${to}deg)` },
      ],
      { duration, fill: "forwards" },
    );
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(guard);
      anim.cancel();
      set(to);
      // 内联的"不要过渡"只管这一次：以后样式表里给门板写的过渡照常起作用
      requestAnimationFrame(() => {
        leaf.style.transition = "";
      });
      window.setTimeout(() => {
        leaf.style.transition = "";
      }, 140);
      done();
    };
    // 页面切到后台的时候动画不走、onfinish 也不会来：到点了就自己停住
    const guard = later(finish, duration + 200);
    anim.onfinish = finish;
  }

  /** 门洞里的日期跳一阵：越跳越慢，像老虎机慢慢停下来，最后停在 final 那一天（一共 duration 毫秒） */
  function spinDates(door, pick, final, duration) {
    const start = performance.now();
    const step = () => {
      const t = (performance.now() - start) / duration;
      if (t >= 1 || !door.isConnected) {
        doorDate(door, final);
        return;
      }
      doorDate(door, pick().date);
      later(step, 52 + 164 * t * t);
    };
    step();
  }

  /* ---------- 任意门的开门 ---------- */

  /** 把手拧到底要按住多久（毫秒）、拧过去多少度 */
  const KNOB_TURN_MS = 820;
  const KNOB_TURN_DEG = -92;
  /** 把手外面那圈进度环的周长（viewBox 36×36，半径 16） */
  const KNOB_RING_LEN = 2 * Math.PI * 16;

  /** 让把手从现在的角度转到 to 度；转完了调用 done */
  function knobTurn(knob, to, duration, easing, done) {
    if (!knob) {
      if (done) done();
      return;
    }
    const from = Number(knob.dataset.deg || 0);
    knob.dataset.deg = String(to);
    if (!duration || reduceMotion || typeof knob.animate !== "function") {
      knob.style.transform = to ? `rotate(${to}deg)` : "";
      if (done) later(done, reduceMotion ? 0 : Math.round(duration * 0.5));
      return;
    }
    const anim = knob.animate(
      [{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }],
      { duration, easing, fill: "forwards" },
    );
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(guard);
      anim.cancel();
      knob.style.transform = to ? `rotate(${to}deg)` : "";
      if (done) done();
    };
    // 页面切到后台的时候动画不走、onfinish 也不会来：到点了就自己停住
    const guard = later(finish, duration + 160);
    anim.onfinish = finish;
  }

  /** 把手外面那圈进度环走到百分之几（0 是空的，100 是走满一圈） */
  function knobRing(button, pct, duration, easing, done) {
    const ring = button && button.querySelector(".pd-ring-fg");
    if (!ring) {
      if (done) done();
      return;
    }
    const raw = parseFloat(ring.style.strokeDashoffset);
    const from = Number.isFinite(raw) ? raw : KNOB_RING_LEN;
    const to = KNOB_RING_LEN * (1 - pct / 100);
    if (!duration || reduceMotion || typeof ring.animate !== "function") {
      ring.style.strokeDashoffset = String(to);
      if (done) done();
      return;
    }
    const anim = ring.animate(
      [{ strokeDashoffset: from }, { strokeDashoffset: to }],
      { duration, easing: easing || "linear", fill: "forwards" },
    );
    anim.onfinish = () => {
      anim.cancel();
      ring.style.strokeDashoffset = String(to);
      if (done) done();
    };
  }

  /**
   * 门把手要按住不放：按下去把手开始拧，外面那圈进度环一格一格走满，走满了门就开。
   * 中途松手，把手弹回原位，下面提醒一句。键盘（回车 / 空格）按一下，把手自己拧到底。
   * 按住拧是慢的那一段；键盘和下面那个按钮走的快一些
   */
  function wireKnob(button) {
    if (!button || button.dataset.wired) return;
    button.dataset.wired = "1";
    const knob = button.querySelector(".pd-knob");
    let turn = null;
    let ringAnim = null;
    let timer = 0;
    let midTimer = 0;
    // 这一下是不是手指（或鼠标）按住的：是的话，拧到底时手指还按在把手上
    let pointerHold = false;

    /** 拧到底：把手停在那儿，门开 */
    const finish = () => {
      if (!button.classList.contains("is-holding")) return;
      window.clearTimeout(timer);
      window.clearTimeout(midTimer);
      button.classList.remove("is-holding");
      if (turn) turn.cancel();
      if (ringAnim) ringAnim.cancel();
      turn = ringAnim = null;
      knobTurn(knob, KNOB_TURN_DEG, 0);
      knobRing(button, 100, 0);
      sfx.knock();
      haptic(40);
      // iPhone：手指还按着。门一开把手就跟着门板转走，趁现在在把手原来的位置留一层开关标签，等手指松开那一下震
      if (pointerHold) hapticCatch(button.getBoundingClientRect());
      rollDoor({ held: true });
    };
    /** 中途松手：弹回去 */
    const release = () => {
      pointerHold = false;
      if (!button.classList.contains("is-holding")) return;
      window.clearTimeout(timer);
      window.clearTimeout(midTimer);
      const progress = turn ? Math.min(1, (turn.currentTime || 0) / KNOB_TURN_MS) : 0;
      if (turn) turn.cancel();
      if (ringAnim) ringAnim.cancel();
      turn = ringAnim = null;
      button.classList.remove("is-holding");
      knobTurn(knob, 0, 460, "cubic-bezier(0.3, 1.4, 0.5, 1)");
      knobRing(button, 0, 340, "ease-out");
      if (progress > 0.06) {
        sfx.spring();
        haptic(16);
        const note = document.querySelector(".door-unknown");
        if (note) {
          note.textContent = progress > 0.62 ? "就差一点了，再按住不放，一直拧到底" : "按住把手不放，拧到底，门才会开";
          note.classList.remove("is-nudge");
          void note.offsetWidth;
          note.classList.add("is-nudge");
        }
      }
    };
    /** 转起来：duration 毫秒拧到底 */
    const go = (duration, easing) => {
      button.classList.add("is-holding");
      sfx.click();
      haptic(20);
      // 拧到一半轻轻震一下，知道它真的在走
      midTimer = later(() => {
        if (button.classList.contains("is-holding")) haptic(15);
      }, duration * 0.5);
      if (!knob || reduceMotion || typeof knob.animate !== "function") {
        timer = later(finish, reduceMotion ? 0 : 240);
        return;
      }
      knob.dataset.deg = "0";
      turn = knob.animate(
        [{ transform: "rotate(0deg)" }, { transform: `rotate(${KNOB_TURN_DEG}deg)` }],
        { duration, easing, fill: "both" },
      );
      turn.onfinish = finish;
      // 万一 onfinish 没来（比如页面在后台），到点了也算拧到底
      timer = later(finish, duration + 160);
      const ring = button.querySelector(".pd-ring-fg");
      if (ring) {
        ring.style.strokeDashoffset = String(KNOB_RING_LEN);
        ringAnim = ring.animate([{ strokeDashoffset: KNOB_RING_LEN }, { strokeDashoffset: 0 }], { duration, easing: "linear", fill: "both" });
      }
    };

    button.addEventListener("pointerdown", (e) => {
      if (state.busy || button.disabled || button.classList.contains("is-holding")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // 手指按下的这一下不拦截：老版本的 iPhone Safari 上这里一拦截，手指松开时那一下 click 就不来了
      // （iPhone 的震动全靠那一下 click）。手指本来就有自己的一套"抓着这个元素不放"，不用再抓一遍
      const finger = e.pointerType === "touch";
      if (!finger) e.preventDefault();
      pointerHold = true;
      if (!finger || !hapticTapMode) {
        try {
          button.setPointerCapture(e.pointerId);
        } catch (err) {
          // 有的浏览器不让抓，松手的事件照样能收到
        }
      }
      go(KNOB_TURN_MS, "cubic-bezier(0.5, 0.05, 0.65, 0.95)");
    });
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
    // 手机上长按会弹出系统菜单，按住把手的时候不要弹
    button.addEventListener("contextmenu", (e) => e.preventDefault());
    button.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (e.repeat || state.busy || button.disabled || button.classList.contains("is-holding")) return;
      pointerHold = false;
      go(560, "cubic-bezier(0.4, 0, 0.5, 1)");
    });
    // 下面那个"打开任意门"的按钮用的也是这一段
    button.autoTurn = () => {
      if (state.busy || button.disabled || button.classList.contains("is-holding")) return;
      pointerHold = false;
      go(560, "cubic-bezier(0.4, 0, 0.5, 1)");
    };
  }

  /** 门还关着：把手自己拧到底再开门；门已经开着（把手看不见）：直接重新开 */
  function turnAndOpen() {
    const button = document.querySelector("#door-stage .pd-knob-btn");
    const door = button && button.closest(".pdoor");
    if (button && !door.classList.contains("is-open") && !door.classList.contains("is-opening")) button.autoTurn();
    else rollDoor();
  }

  /**
   * 开门：把手拧到底 → 门板朝观众这边一路打开，门洞里的日期越跳越慢、停在这一场 →
   * 日期升到顶上，海报从它后面浮上来，下面的结果一项一项出来。
   * 已经开着门的话，先把门合上（把手趁这时弹回原位），门洞里的东西趁门板挡着的时候换掉。
   * held：把手是刚被人按住拧到底的，不用再拧一遍
   */
  function rollDoor({ held = false } = {}) {
    if (state.busy) return;
    const stage = document.getElementById("door-stage");
    const door = stage && stage.querySelector(".pdoor");
    const leaf = door && door.querySelector(".pd-leaf");
    if (!stage || !leaf) return;
    state.busy = true;
    const result = document.getElementById("door-result");
    const actions = document.getElementById("door-actions");
    const button = door.querySelector(".pd-knob-btn");
    const knob = door.querySelector(".pd-knob-btn .pd-knob");
    const pick = () => SHOWS[Math.floor(Math.random() * SHOWS.length)];
    const wasOpen = Boolean(state.doorShowId);
    if (button) button.disabled = true;

    // 1. 门已经开着：先合上（海报和日期都还留在门洞里，被门板一点一点盖住），把手趁这时弹回原位
    const closing = () => {
      result.innerHTML = `<p class="door-unknown">正在打开任意门…</p>`;
      if (wasOpen) {
        knobTurn(knob, 0, 640, "cubic-bezier(0.3, 1.3, 0.5, 1)");
        knobRing(button, 0, 300, "ease-out");
        sfx.door(760);
        swingLeaf(leaf, leafAngle(door), 0, 780, prepare);
      } else prepare();
    };
    // 2. 合上了：换掉门洞里的海报和日期（这时都看不见），再重新开
    const prepare = () => {
      stage.classList.remove("is-open");
      door.classList.remove("is-open", "is-poster");
      doorDate(door, "");
      later(open, wasOpen ? 280 : 60);
    };
    // 3. 开门：先定好停在哪一场，海报趁门还在开的时候就开始加载
    const open = () => {
      if (!door.isConnected) return;
      const show = pick();
      const poster = door.querySelector(".pd-poster");
      if (poster) poster.src = imgSrc(posterOf(show.stop.id).file);
      actions.innerHTML = "";
      if (reduceMotion) {
        leaf.style.transition = "none";
        leaf.style.transform = `rotateY(${DOOR_ANGLE_POSTER}deg)`;
        land(show);
        return;
      }
      // 把手是刚被按住拧到底的，不再拧一遍；别的路径在这里把把手拧过去
      const turnMs = held && !wasOpen ? 40 : 320;
      if (!(held && !wasOpen)) {
        sfx.click();
        knobRing(button, 100, 300);
        knobTurn(knob, KNOB_TURN_DEG, 300, "cubic-bezier(0.35, 0, 0.45, 1)");
      }
      const swing = 1900;
      later(() => {
        if (!door.isConnected) return;
        sfx.knock();
        haptic([30, 40, 60]);
        door.classList.add("is-opening");
        // 门开到两成的时候日期开始跳；门快停的时候，刚好停在最后一场
        later(() => spinDates(door, pick, show.date, swing * 0.75), swing * 0.2);
        sfx.door(swing);
        swingLeaf(leaf, 0, DOOR_ANGLE_POSTER, swing, () => land(show));
      }, turnMs);
    };
    // 4. 门停住了：日期定下来，轻轻亮一下
    const land = (show) => {
      if (!door.isConnected) return;
      doorDate(door, show.date);
      door.classList.remove("is-opening");
      door.classList.add("is-open");
      state.doorShowId = show.id;
      state.doorRolls += 1;
      sfx.sparkle();
      haptic([25, 30, 80]);
      // 5. 日期升到顶上，海报从它后面浮上来；下面的结果一项一项出来
      later(settle, reduceMotion ? 0 : 380);
    };
    const settle = () => {
      if (!door.isConnected) return;
      renderDoor();
      state.busy = false;
    };
    closing();
  }

  function singleHtml(q) {
    const layout = q.layout === "band" ? " band" : q.layout === "grid" ? " grid tiles" : "";
    const options = q.options.map((option, i) => {
      const picked = state.answers[q.id] === option.id;
      let badge;
      let tile = "";
      if (option.photo) {
        // 成员：从上到下是真实照片裁的圆头像（背后垫着他那个球的颜色）、那个球、名字和身份
        tile = " member";
        badge = `<span class="face" style="--c:${option.color}"><img src="${imgSrc(option.photo)}" alt="" loading="lazy"></span><i class="face-ball">${ballUse(option.id)}</i>`;
      } else if (option.cover) {
        // 专辑：真实的专辑封面
        tile = " tile";
        badge = `<span class="cover-art">${spriteHtml(option.cover)}<i class="tick" aria-hidden="true">✓</i></span>`;
      } else if (option.icon) badge = icon(option.icon);
      else badge = `<b aria-hidden="true">${LETTERS[i]}</b>`;
      // 专辑名字太长时，在合适的地方换行（比如"神的孩子都在 / 跳舞"）
      const label = option.cover && option.label.length > 6
        ? `${esc(option.label.slice(0, -2))}<wbr>${esc(option.label.slice(-2))}`
        : esc(option.label);
      // 角色有两个（比如"团长 · 吉他"）时分成两行写
      const note = option.photo ? option.note.split(" · ").join("<br>") : esc(option.note);
      return `<button class="opt${tile}" data-action="answer" data-option="${option.id}" aria-pressed="${picked}">${badge}<span>${label}${option.note ? `<small>${note}</small>` : ""}</span></button>`;
    });
    return `<p class="hint">${esc(q.hint || "")}</p><div class="opts${layout}">${options.join("")}</div>`;
  }

  function multiHtml(q) {
    const options = q.options.map((option) => {
      const at = state.setlist.indexOf(option.id);
      return `<button class="opt song" data-action="toggle-song" data-option="${option.id}" aria-pressed="${at !== -1}">
        <span class="song-cover">${option.cover ? spriteHtml(option.cover) : `<i class="song-blank">${logoSvg("song-blank-logo", "crown")}</i>`}<b aria-hidden="true">${at === -1 ? "♪" : pad2(at + 1)}</b></span>
        <span>《${esc(option.label)}》<small>${esc(option.album)}</small></span>
      </button>`;
    });
    return `
      <p class="hint">${esc(q.hint || "")}</p>
      <label class="search song-find">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input id="song-search" type="search" placeholder="这一卷有 ${q.options.length} 格，打几个字找歌" autocomplete="off" enterkeyhint="search" aria-label="按歌名找一首歌">
        <b id="song-found" hidden>没有找到这首歌</b>
      </label>
      <div class="film">
        <div class="opts grid">${options.join("")}</div>
      </div>
      <p class="hint center" id="setlist-count"></p>
      <button class="btn btn-primary btn-block" data-action="setlist-ok">完成点歌</button>`;
  }

  /**
   * 明信片右上角的那一格：默认贴着纸飞机和 5525；点一下可以自己上传一张照片，
   * 上传了报告里就贴这张（照片只留在这次答题里，不上传到任何地方）
   */
  function stampMarkup() {
    const has = Boolean(state.stamp);
    return `<span class="stamp-slot">
      <label class="postcard-stamp${has ? " has-photo" : ""}" title="${has ? "点了可以换一张" : "点一下，贴一张自己的照片（不传就是纸飞机）"}">
        <input type="file" id="stamp-file" accept="image/*" aria-label="上传一张照片，贴在报告上">
        ${has ? `<img src="${state.stamp}" alt="">` : `${miniPlane()}<b>5525</b>`}
        <small>${has ? "换一张" : "贴照片"}</small>
      </label>
      ${has ? `<button type="button" class="stamp-remove" data-action="stamp-remove" aria-label="取掉这张照片">×</button>` : ""}
    </span>`;
  }

  /** 读进选中的照片：从正中间裁成正方形、缩到 480 像素，转成 data:image 存在 state.stamp 里 */
  function loadStamp(file) {
    if (!file || !/^image\//.test(file.type)) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const side = 480;
        const cut = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = side;
        canvas.height = side;
        canvas.getContext("2d").drawImage(img, (img.naturalWidth - cut) / 2, (img.naturalHeight - cut) / 2, cut, cut, 0, 0, side, side);
        try {
          state.stamp = canvas.toDataURL("image/jpeg", 0.86);
        } catch (err) {
          state.stamp = "";
        }
        sfx.photo();
        haptic(14);
        const slot = document.querySelector(".stamp-slot");
        if (slot) slot.outerHTML = stampMarkup();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function textHtml(q) {
    return `
      <p class="hint">${esc(q.hint || "")}</p>
      <div class="postcard">
        <div class="postcard-top">
          <div class="field">
            <label for="nickname">寄件人（可不填）</label>
            <input id="nickname" maxlength="12" autocomplete="off" placeholder="写在这里，会出现在报告标题上" value="${esc(state.nickname)}">
          </div>
          ${stampMarkup()}
        </div>
        <div class="field">
          <label for="message">${esc(q.placeholder)}</label>
          <textarea id="message" maxlength="${q.maxLength}" placeholder="……">${esc(state.message)}</textarea>
          <span class="counter"><span id="message-count">${state.message.length}</span> / ${q.maxLength}</span>
        </div>
        <p class="postcard-route" aria-hidden="true">TO: 五月天　FROM: <span id="postcard-from">${esc(state.nickname.trim() || "WMLS")}</span></p>
      </div>
      <button class="btn btn-primary btn-block" data-action="generate">生成我的报告</button>`;
  }

  /* ---------- 老头球盲盒 ---------- */

  /** 两组球是不是一模一样（不管顺序） */
  const sameBalls = (a, b) => a.length > 0 && a.length === b.length && a.slice().sort().join() === b.slice().sort().join();

  /** 按权重随机抽一个球（权重在 data-quiz.js 的 BLIND_BALLS 里） */
  function rollBlindBall() {
    const total = BLIND_BALLS.reduce((sum, ball) => sum + ball.weight, 0);
    let roll = Math.random() * total;
    return BLIND_BALLS.find((ball) => {
      roll -= ball.weight;
      return roll < 0;
    }).key;
  }

  /**
   * 深蓝色的盲盒纸盒：顶上一面印着小皇冠，左面是签名，右面是一串五个颜色的珠子。
   * 盒子打开时（svg 上带着 is-open）盖子掀开、里面的球从 .bb-prize 里升出来
   */
  function blindBoxSvg() {
    const beads = ["#f49bc0", "#62d0da", "#f9d95a", "#3cba60", "#ee382e", "#f49bc0", "#62d0da", "#f9d95a", "#3cba60"];
    const edge = "rgba(255,255,255,0.55)";
    const sign = [14, 25, 36, 47, 58].map((x) => `<path d="M${x} 116c3-4 1-9 4-13s0-9 3-12" stroke="${edge}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`).join("");
    const bead = (color, i) => {
      const t = (i + 0.5) / beads.length;
      return `<circle cx="${(97 + 36 * t).toFixed(1)}" cy="${(136 - 64 * t).toFixed(1)}" r="5" fill="${color}" stroke="rgba(255,255,255,0.6)" stroke-width="1"/>`;
    };
    return `<svg class="bb-cube" viewBox="0 -44 150 214" aria-hidden="true">
      <ellipse class="bb-glow" cx="75" cy="44" rx="54" ry="27" fill="#fff3c4"/>
      <path d="M4 46L75 86L75 158L4 118Z" fill="#1a2f6b"/>
      <path d="M75 86L146 46L146 118L75 158Z" fill="#263c85"/>
      ${sign}
      <path d="M97 136L133 72" stroke="rgba(255,255,255,0.25)" stroke-width="1" fill="none"/>
      ${beads.map(bead).join("")}
      <g class="bb-prize"></g>
      <g class="bb-lid">
        <path d="M4 46L75 6L146 46L75 86Z" fill="#33549f" stroke="#0f1d47" stroke-width="1"/>
        <use href="#art-crown" transform="matrix(0.0994 0.056 -0.0994 0.056 78.3 28.4)" fill="#fff"/>
      </g>
    </svg>`;
  }

  /** 一共可以抽几组；抽完以后自己挑一组留下 */
  const BB_DRAWS = 3;

  /** 题目：一个盒子、六个空格，下面是抽过的每一组 */
  function blindboxHtml(q) {
    return `
      <p class="hint">${esc(q.hint)}</p>
      <div class="bb-stage">
        <div class="bb-box" id="bb-box">${blindBoxSvg()}</div>
        <p class="bb-msg" id="bb-msg">${state.bbDraws.length ? "" : "点一下下面的按钮，六个球一口气抽出来"}</p>
      </div>
      <div class="bb-slots" id="bb-slots"></div>
      <div class="bb-row" id="bb-row" hidden></div>
      <button class="btn btn-primary btn-block" data-action="bb-draw" id="bb-go">一口气抽六个</button>
      <div class="bb-actions">
        <button class="btn btn-ghost" data-action="bb-reset" id="bb-reset" hidden>再抽一次</button>
        <button class="btn btn-primary btn-block" data-action="blindbox-ok" id="bb-ok" hidden>就这一组，继续</button>
      </div>`;
  }

  function blindboxSlotHtml(key, i, isNew) {
    const ball = BLIND_BALLS.find((item) => item.key === key);
    const kind = !ball ? "" : ball.hidden ? " is-hidden-prize" : ball.rare ? " is-rare" : "";
    return `<div class="bb-slot${key ? " has-ball is-locked" : ""}${isNew ? " is-new" : ""}${kind}" data-slot="${i}">
      <div class="bb-hole">${
        key ? `${Art.grand(key, "bb-ball", 88)}<span class="bb-check">${icon("check")}</span>` : `<span class="bb-empty">第 ${i + 1} 格</span>`
      }</div>
      <b class="bb-name">${ball ? esc(ball.name) : `第 ${i + 1} 格`}</b>
      ${ball && (ball.hidden || ball.rare) ? `<i class="bb-kind${ball.hidden ? " is-hidden-prize" : ""}">${ball.hidden ? "隐藏款" : "稀有款"}</i>` : ""}
    </div>`;
  }

  /**
   * 按现在的状态重画六个空格、抽过的每一组和下面的按钮。
   * 空格里放的是留下来的那一组（正在抽的那一抽落地了几个就先放几个）；just 是刚刚落下的那个空格（它的球会弹一下）
   */
  function syncBlindbox(just) {
    const list = document.getElementById("bb-slots");
    if (!list) return;
    const kept = state.bbDraws[state.bbPick] || [];
    const shown = state.bbLive ? state.bbLive.concat(Array.from({ length: 6 - state.bbLive.length }, () => "")) : kept;
    list.innerHTML = shown.map((key, i) => blindboxSlotHtml(key, i, i === just)).join("");
    const busy = Boolean(state.bbLive);
    const done = state.bbDraws.length > 0;
    const left = BB_DRAWS - state.bbDraws.length;
    const go = document.getElementById("bb-go");
    const reset = document.getElementById("bb-reset");
    const ok = document.getElementById("bb-ok");
    const row = document.getElementById("bb-row");
    if (go) go.hidden = done;
    if (reset) {
      reset.hidden = !done || left <= 0;
      setBtnText(reset, `再抽一次（还能抽 ${left} 次）`);
      reset.disabled = busy;
    }
    if (ok) {
      ok.hidden = !done;
      ok.disabled = busy;
      setBtnText(ok, state.bbDraws.length > 1 ? `就第 ${state.bbPick + 1} 组，继续` : "就这一组，继续");
    }
    if (row) {
      // 抽过不止一组的时候，每一组缩成一个小胶囊排在这里：点哪个就留下哪组
      row.hidden = state.bbDraws.length < 2;
      row.innerHTML = state.bbDraws
        .map((keys, i) => `<button type="button" class="bb-mini${i === state.bbPick ? " is-keep" : ""}" data-action="bb-pick" data-pick="${i}" aria-pressed="${i === state.bbPick}" aria-label="留下第 ${i + 1} 抽的这一组"><b>第 ${i + 1} 抽</b><span>${keys.map((key) => Art.grand(key, "", 24)).join("")}</span><small>${i === state.bbPick ? "留下这组" : "换成这组"}</small></button>`)
        .join("");
    }
  }

  /** 盒子下面那句话：这一组抽到了什么 */
  function sayBlindResult(keys) {
    const msg = document.getElementById("bb-msg");
    if (!msg) return;
    const of = (key) => BLIND_BALLS.find((item) => item.key === key);
    const hidden = keys.some((key) => of(key).hidden);
    const rare = keys.some((key) => of(key).rare);
    const lead = state.bbDraws.length > 1 ? `第 ${state.bbPick + 1} 抽：` : "";
    msg.className = `bb-msg${hidden ? " is-hidden-prize" : rare ? " is-rare" : ""}`;
    if (hidden) {
      msg.innerHTML = `${lead}隐藏款！<b>菜头粿</b>就在这一组里，今天的运气都用在这里了`;
      sfx.win();
      haptic([0, 80, 50, 160, 50, 80]);
    } else if (rare) {
      msg.innerHTML = `${lead}稀有款！<b>阿信球</b>在第 ${keys.findIndex((key) => of(key).rare) + 1} 格`;
      sfx.win();
      haptic([0, 40, 40, 110]);
    }
    else {
      sfx.pop();
      haptic(18);
      // 同一种球有几个，合在一起数
      const tally = [];
      keys.forEach((key) => {
        const hit = tally.find((item) => item.key === key);
        if (hit) hit.n += 1;
        else tally.push({ key, n: 1 });
      });
      msg.innerHTML = `${lead}抽到了 ${tally.map((item) => `<b>${esc(of(item.key).name)}</b>${item.n > 1 ? ` ×${item.n}` : ""}`).join("、")}，一共 ${tally.length} 种`;
    }
  }

  /** 让一个球从盒子飞进空格 */
  function flyBlindBall(key, from, to, done) {
    const size = 88;
    const start = { x: from.left + from.width / 2 - size / 2, y: from.top + from.height * 0.42 - size / 2 };
    const end = { x: to.left + (to.width - size) / 2, y: to.top + (to.height - size) / 2 };
    const at = (p, scale) => `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${scale})`;
    const fly = document.createElement("div");
    fly.className = "bb-fly";
    fly.innerHTML = Art.grand(key, "", size);
    document.body.appendChild(fly);
    const anim = fly.animate(
      [
        { transform: at(start, 1.15) },
        { transform: at({ x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 34 }, 1.3), offset: 0.45 },
        { transform: at(end, 0.92) },
      ],
      { duration: 640, easing: "cubic-bezier(0.4, 0.05, 0.3, 1)" },
    );
    anim.onfinish = () => {
      fly.remove();
      done();
    };
  }

  // 抽盲盒时的震动。重的那一下（稀有款、隐藏款）要震得完整：接下来这一小段时间里，别的球出球、落地那些轻的都不震，免得把它打断。
  // iPhone 新系统上，拖后一步才发生的震动它不给（只有手指点开关那一下震）——这儿照旧喊，能震的设备都震
  let bbHapticHold = 0;
  function bbHaptic(pattern, strong, hold) {
    if (strong) bbHapticHold = performance.now() + hold;
    else if (performance.now() < bbHapticHold) return;
    haptic(pattern);
  }

  /** 球落进空格那一下：普通的轻震；稀有款重一些，隐藏款最重 */
  function landBlindHaptic(key) {
    const ball = BLIND_BALLS.find((item) => item.key === key);
    if (ball && ball.hidden) bbHaptic([70, 40, 130, 40, 80], true, 1000);
    else if (ball && ball.rare) bbHaptic([35, 30, 80], true, 650);
    else bbHaptic(14);
  }

  /**
   * 一口气抽六个：盒子摇一摇 → 掀开盖子 → 六个球一个接一个飞进空格（前一个还在飞，后一个就出来了）。
   * 一共可以抽 BB_DRAWS 组，每一组都留着，最后自己挑一组带走（不挑就当是最后一组）
   */
  function drawBlindbox(e) {
    if (state.busy || state.bbLive || state.bbDraws.length >= BB_DRAWS) {
      if (e) e.sfxOff = true;
      return;
    }
    const cube = document.querySelector("#bb-box .bb-cube");
    if (!cube) return;
    const prize = cube.querySelector(".bb-prize");
    const instant = reduceMotion || typeof cube.animate !== "function";
    // 新抽的这组要是和前面抽过的哪一组一模一样（哪怕只是换了换位置），就再抽一次：每一抽总得抽出点不一样的东西
    let keys = [];
    for (let tries = 0; tries < 30; tries += 1) {
      keys = Array.from({ length: 6 }, rollBlindBall);
      if (!state.bbDraws.some((set) => sameBalls(set, keys))) break;
    }
    state.busy = true;
    state.bbLive = [];
    syncBlindbox();
    const msg = document.getElementById("bb-msg");
    if (msg) {
      msg.className = "bb-msg";
      msg.textContent = "盒子在摇…";
    }
    cube.classList.remove("is-open", "is-flying");
    prize.innerHTML = "";

    // 一个球落进空格；六个都到了才算这一抽落地
    const settle = (i) => {
      state.bbLive[i] = keys[i];
      landBlindHaptic(keys[i]);
      const last = state.bbLive.length >= keys.length && state.bbLive.every(Boolean);
      syncBlindbox(last ? undefined : i);
      if (!last) return;
      state.bbLive = null;
      state.bbDraws.push(keys);
      state.bbPick = state.bbDraws.length - 1;
      cube.classList.remove("is-open", "is-flying");
      prize.innerHTML = "";
      sayBlindResult(keys);
      syncBlindbox();
      state.busy = false;
    };

    const launch = () => {
      cube.classList.remove("is-shaking");
      keys.forEach((key, i) => {
        if (instant) {
          settle(i);
          return;
        }
        // 前一个球还在飞，后一个就跟着出来
        later(() => {
          const hole = document.querySelector(`.bb-slot[data-slot="${i}"] .bb-hole`);
          if (!hole) {
            settle(i);
            return;
          }
          // 出盒子那一下：普通的轻轻震；稀有款、隐藏款一露头就加重
          const ball = BLIND_BALLS.find((item) => item.key === key);
          if (ball && ball.hidden) bbHaptic([50, 30, 90], true, 900);
          else if (ball && ball.rare) bbHaptic([35, 30, 65], true, 750);
          else bbHaptic(9);
          prize.innerHTML = `<use href="#art-grand-${key}" transform="translate(29 -6) scale(0.46)"/>`;
          cube.classList.add("is-open", "is-flying");
          flyBlindBall(key, cube.getBoundingClientRect(), hole.getBoundingClientRect(), () => settle(i));
        }, i * 150);
      });
    };

    // 1. 摇一摇 2. 掀开盖子 3. 六个球一个接一个飞进空格
    if (instant) launch();
    else {
      cube.classList.add("is-shaking");
      sfx.shake();
      // 摇一下震一下，一共四下，最后一下正好接上盖子掀开
      haptic([0, 18, 96, 18, 96, 18, 96, 18, 96, 18]);
      later(launch, 520);
    }
  }

  /** 每种题型：怎么画，画完之后还要做什么 */
  const RENDER = {
    single: singleHtml,
    timeline: timelineHtml,
    slider: glowHtml,
    door: doorHtml,
    blindbox: blindboxHtml,
    multi: multiHtml,
    text: textHtml,
  };
  const AFTER = {
    door: renderDoor,
    blindbox: syncBlindbox,
    multi: syncSetlist,
  };

  function viewQuiz() {
    state.qIndex = 0;
    show("quiz", `
      <header class="quiz-head">
        <button class="icon-btn" data-action="quiz-back" aria-label="返回上一题">←</button>
        <div class="progress" role="progressbar" aria-label="答题进度" aria-valuemin="0" aria-valuemax="${QUESTIONS.length}" aria-valuenow="1"><i id="progress-bar"></i><span class="progress-bus" id="progress-bus">${busUse()}</span></div>
        <span class="q-count" id="q-count"></span>
      </header>
      <div id="quiz-box"></div>`);
    renderQuestion();
  }

  function renderQuestion(fromLeft = false) {
    const q = QUESTIONS[state.qIndex];
    const skin = SKIN[q.id] || "paper";
    const box = document.getElementById("quiz-box");
    const body = `
        <p class="eyebrow">第二步 · ${state.qIndex + 1} / ${QUESTIONS.length}</p>
        <h1>${esc(q.title)}</h1>
        ${RENDER[q.type](q)}`;
    const anim = fromLeft ? " from-left" : "";
    // 纸片的右上角贴着一架小纸飞机，左边探出来一只胡萝卜（时间轴那题的左下方有字，胡萝卜挪到最底下）
    const sticker = `<span class="sticker pp-sticker sticker-q" aria-hidden="true">${miniPlane()}</span>${carrotSvg(`q-carrot${q.type === "timeline" ? " q-carrot-low" : ""}`)}`;
    const prev = box.querySelector(".q:not(.is-leaving)");
    box.innerHTML =
      skin === "paper" || skin === "postcard"
        ? `<div class="q q--paper${anim}"><div class="paper q-paper tape-${skin === "postcard" ? "pink" : "green"}">${body}${sticker}</div></div>`
        : `<div class="q${anim}">${body}</div>`;

    // 翻页：新的一题从右边翻进来（往回翻是从左边）；旧的那一题先留在上面，朝反方向飞走。
    // 新的一题里的东西一行接一行落下（is-fresh 一会儿就摘掉，之后显示、隐藏东西不会再播一遍）
    const fresh = box.firstElementChild;
    if (fresh && !reduceMotion) {
      if (prev) {
        prev.classList.toggle("to-right", fromLeft);
        prev.classList.add("is-leaving");
        prev.setAttribute("aria-hidden", "true");
        // 这一份要飞走了：里面的 id、动作标记都去掉，再标成 inert（不可点、不可聚焦）。
        // 页面里别的代码按名字找元素时，找到的才是新一题里的，不会找到这一份旧的
        prev.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
        prev.querySelectorAll("[data-action]").forEach((node) => node.removeAttribute("data-action"));
        prev.setAttribute("inert", "");
        box.appendChild(prev);
        window.setTimeout(() => prev.remove(), 520);
      }
      fresh.classList.add("is-fresh");
      window.setTimeout(() => fresh.classList.remove("is-fresh"), 1500);
    }

    const ratio = state.qIndex / (QUESTIONS.length - 1);
    const bar = document.getElementById("progress-bar");
    if (bar) bar.style.width = `${ratio * 100}%`;
    const bus = document.getElementById("progress-bus");
    if (bus) bus.style.left = `${ratio * 100}%`;
    const count = document.getElementById("q-count");
    if (count) count.textContent = `${state.qIndex + 1} / ${QUESTIONS.length}`;
    const progress = app.querySelector(".progress");
    if (progress) progress.setAttribute("aria-valuenow", String(state.qIndex + 1));

    if (AFTER[q.type]) AFTER[q.type](q);
    setSky(skyForQuestion(state.qIndex));
    setOrb(orbForQuestion(state.qIndex));
  }

  function nextQuestion() {
    if (state.qIndex < QUESTIONS.length - 1) {
      state.qIndex += 1;
      renderQuestion();
    } else {
      generate();
    }
  }

  /** 点歌：按点的先后编号，最多点 max 首 */
  function syncSetlist() {
    const q = QUESTIONS[state.qIndex];
    app.querySelectorAll(".opt.song").forEach((el) => {
      const at = state.setlist.indexOf(el.dataset.option);
      el.setAttribute("aria-pressed", String(at !== -1));
      el.querySelector("b").textContent = at === -1 ? "♪" : pad2(at + 1);
    });
    const counter = document.getElementById("setlist-count");
    if (counter) counter.textContent = `已点 ${state.setlist.length} / ${q.max} 首${state.setlist.length >= q.max ? "，想换就先取消一首" : ""}`;
  }

  /** 点歌的胶片有一百多格：在上面那一栏里打几个字，不是这首歌的格子先收起来（歌名、专辑名、原唱都算） */
  function filterSongs(value) {
    const query = value.trim().toLowerCase();
    let shown = 0;
    app.querySelectorAll(".opt.song").forEach((el) => {
      const hit = !query || el.textContent.toLowerCase().includes(query);
      el.hidden = !hit;
      if (hit) shown += 1;
    });
    const none = document.getElementById("song-found");
    if (none) none.hidden = shown > 0;
  }

  /* ---------- 生成中：飞进时光机 ---------- */

  function generate() {
    show("loading", `
      <div class="loading">
        <p class="eyebrow">FLY TO 25TH</p>
        <div class="year-flicker" id="year-flicker" aria-hidden="true">1999</div>
        <div class="ring" aria-hidden="true"></div>
        <p class="lead" id="loading-line">${LOADING_LINES[0]}</p>
        ${carrotSvg("loading-carrot")}
      </div>
      ${paperPlaneSvg("plane loading-plane")}`);
    // 年份像时光机一样一路跳到今年
    const startYear = 1999;
    const endYear = Number(TOUR.endDate.slice(0, 4));
    const steps = Math.max(1, Math.round((reduceMotion ? 150 : 2300) / 55));
    later(() => {
      const el = document.getElementById("year-flicker");
      if (el) el.textContent = String(startYear + Math.floor(Math.random() * (endYear - startYear + 1)));
    }, 55, true);
    LOADING_LINES.slice(1).forEach((line, i) => {
      later(() => {
        const el = document.getElementById("loading-line");
        if (el) el.textContent = line;
      }, (i + 1) * (reduceMotion ? 40 : 470));
    });
    later(viewReport, steps * 55);
  }

  /* ---------- 报告：夜里的蓝海 ---------- */

  /** 章节抬头：编号、标题、配的那首歌。歌名是一个按钮，点一下翻出这一页的寄语（词在 data-results.js 的 PAGE_NOTES 里） */
  function sectionHtml(no, key, text) {
    const song = SECTION_SONGS.useSongTitles ? SECTION_SONGS[key] : "";
    return `<header class="sec"><b>${pad2(no)}</b><span>${esc(text)}</span>${
      song && PAGE_NOTES[key]
        ? `<button type="button" class="song" data-action="page-note" data-key="${key}" aria-haspopup="dialog" aria-label="《${esc(song)}》：翻开这一页的寄语"><i>《${esc(song)}》</i><small>${icon("note")}寄语</small></button>`
        : song ? `<i class="song">《${esc(song)}》</i>` : ""
    }</header>`;
  }

  // 报告的十一个章节（编号、键、标题）在 data-results.js 的 SECTIONS 里

  /** 点章节旁边的那首歌：翻出一张寄语卡 */
  function openPageNote(key) {
    const r = state.report;
    const note = r && r.notes ? r.notes[key] : null;
    const section = SECTIONS.find((item) => item[1] === key);
    if (!note || !section) return;
    // 回到那一天、票根墙：顶上是第一场的官方海报；任意门：门开到的那一场；老头球：留下的那六个球
    let hero = "";
    if (key === "blindbox" && r.blindbox.kept.length) {
      hero = `<div class="nc-balls" aria-hidden="true">${r.blindbox.kept.map((ball, i) => `<i style="--d:${140 + i * 70}ms">${Art.grand(ball.key, "", 76)}</i>`).join("")}</div>`;
    } else if (key === "door" || key === "back" || key === "stubs") {
      const show = key === "door" ? r.doorShow : r.firstShow;
      if (show) {
        const poster = posterOf(show.stop.id);
        hero = `<div class="nc-poster"><img src="${imgSrc(poster.file)}" alt="" decoding="async"><span>${esc(poster.name)}</span><b>${show.date.slice(0, 4)}<i>${show.date.slice(5).replace("-", ".")}</i></b></div>`;
      }
    }
    const member = PAGE_BALLS[key];
    openModal(`
      <div class="modal-bar">
        <span>${pad2(section[0])} · ${esc(section[2])}${note.song ? ` ·《${esc(note.song)}》` : ""}</span>
        <button class="link-btn" data-action="close-modal">收起</button>
      </div>
      <div class="modal-body">
        <article class="ncard" aria-label="${esc(section[2])}的寄语">
          <div class="ncard-inner">
            <div class="ncard-face is-pattern" aria-hidden="true">${logoSvg("nc-logo")}<span class="nc-dots"></span><b>5525</b><small>翻过来，是写给我们的几句话</small></div>
            <div class="ncard-face is-note">
              ${hero}
              ${member ? `<span class="nc-ball" aria-hidden="true">${ballUse(member, "is-sticker")}</span>` : ""}
              <p class="nc-kicker">${esc(section[2])}${note.song ? ` ·《${esc(note.song)}》` : ""}</p>
              <div class="nc-note">
                <small>${esc(note.head)}</small>
                ${note.lines.map((line, i) => `<p${i ? "" : ' class="is-main"'}>${esc(line)}</p>`).join("")}
              </div>
            </div>
          </div>
        </article>
      </div>`);
    // 先让人看清卡片的背面，再翻过来
    const card = document.querySelector(".ncard");
    later(() => card && card.classList.add("is-flipped"), reduceMotion ? 0 : 420);
  }

  // 每张纸上右上角贴的是谁的球（和成员卡一致：粉 = 阿信，红 = 怪兽，绿 = 石头，黄 = 玛莎，蓝 = 冠佑）
  const PAGE_BALLS = { back: "ashin", stubs: "ming", blindbox: "masa", title: "monster", prefs: "stone" };

  /* ---------- 隐藏大彩蛋：金色彩蛋（SVG 画的）+ 蛋糕玩偶（参考图抠出来的图片） ---------- */

  // 蛋壳的轮廓（160 × 200 的格子）
  const EGG_PATH = "M80 6C118 6 148 62 148 116C148 164 118 194 80 194C42 194 12 164 12 116C12 62 42 6 80 6Z";

  /**
   * 一颗金色的彩蛋：上面印着皇冠和 5525，一圈五个颜色的小圆点。
   * 蛋是由左右两半拼起来的（沿着中间一道锯齿线的剪裁），炸开的时候两半各往一边飞。
   * 裂纹有三道：点下去以后一道接一道裂开，底下透出光。
   * 点下去到炸开一共 BD_CHARGE_MS 毫秒：先猛摇、透光、鼓起来（is-charging），再炸开（is-smashed）——
   * 一团白光、两圈冲击波、一道光柱、十来片碎壳、一圈彩纸，蛋糕从底下弹出来。样式里那几段动画的时长是照这个数写的
   */
  const BD_CHARGE_MS = 480;

  function eggSvg() {
    const dots = ["#f49bc0", "#62d0da", "#f9d95a", "#3cba60", "#ee382e", "#f49bc0", "#62d0da", "#f9d95a"]
      .map((color, i) => {
        const t = i / 7;
        return `<circle cx="${(28 + 104 * t).toFixed(1)}" cy="${(166 - Math.sin(t * Math.PI) * 9).toFixed(1)}" r="4.2" fill="${color}" stroke="#fff" stroke-width="1.4"/>`;
      })
      .join("");
    const art = `<g id="bd-egg-art">
        <path d="${EGG_PATH}" fill="url(#bd-egg)"/>
        <ellipse cx="48" cy="52" rx="13" ry="26" fill="#fff" opacity=".5" transform="rotate(-30 48 52)"/>
        ${dots}
        <use href="#art-crown" transform="translate(57 40) scale(0.1637)" fill="#fff"/>
        <text x="80" y="134" text-anchor="middle" font-family="Arial Black,Arial,Helvetica,sans-serif" font-size="25" font-weight="900" fill="#fff" stroke="#e0762a" stroke-width="4" stroke-linejoin="round" paint-order="stroke">5525</text>
      </g>`;
    const zig = "L70 40L92 78L66 118L88 160L78 200";
    const crack = [
      "M80 8L72 30L90 48L74 70L86 92",
      "M118 30L104 52L118 70L102 92L110 118",
      "M36 92L54 104L46 126L68 136L62 160",
    ];
    const lines = crack.map((d) => `<path d="${d}"/>`).join("");
    const confetti = (() => {
      const rand = seededRandom(1206);
      const colors = ["#ff6f91", "#ffd23f", "#5fd0a0", "#5b9df5", "#b48cf2", "#ff9a2e", "#ffffff"];
      return Array.from({ length: 44 }, () => {
        // 大体上朝上呈扇形撒开，左右各一半，远近不一
        const angle = -Math.PI / 2 + (rand() - 0.5) * Math.PI * 1.5;
        const reach = 90 + rand() * 150;
        return `<i style="--x:${(Math.cos(angle) * reach).toFixed(0)}px;--y:${(Math.sin(angle) * reach).toFixed(0)}px;--r:${Math.round(rand() * 720 - 360)}deg;--c:${colors[Math.floor(rand() * colors.length)]};--d:${(rand() * 0.12).toFixed(2)}s;--w:${(6 + rand() * 5).toFixed(0)}px"></i>`;
      }).join("");
    })();
    // 碎壳：十二片，朝四面八方崩出去（整体稍微往上一点）
    const shards = (() => {
      const rand = seededRandom(1207);
      return Array.from({ length: 12 }, (_, i) => {
        const angle = (i / 12) * Math.PI * 2 + rand() * 0.35;
        const reach = 80 + rand() * 90;
        return `<i style="--x:${(Math.cos(angle) * reach).toFixed(0)}px;--y:${(Math.sin(angle) * reach * 0.85 - 20).toFixed(0)}px;--r:${Math.round(rand() * 900 - 450)}deg;--d:${(rand() * 0.06).toFixed(2)}s;--s:${(14 + rand() * 14).toFixed(0)}px"></i>`;
      }).join("");
    })();
    return `<i class="bd-aura" aria-hidden="true"></i><svg class="bday-scene" viewBox="0 0 240 250" aria-hidden="true">
      <defs>
        <radialGradient id="bd-egg" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#fff3b8"/><stop offset=".42" stop-color="#ffcf4a"/><stop offset=".78" stop-color="#f79a2e"/><stop offset="1" stop-color="#e8701f"/></radialGradient>
        <clipPath id="bd-clip-l"><path d="M0 0H80${zig}H0Z"/></clipPath>
        <clipPath id="bd-clip-r"><path d="M160 0H80${zig}H160Z"/></clipPath>
        ${art}
      </defs>
      <ellipse class="bd-shadow" cx="120" cy="240" rx="56" ry="8" fill="rgba(10,22,58,0.22)"/>
      <g class="bd-egg">
        <g transform="translate(40 38)">
          <g class="bd-half is-left"><g clip-path="url(#bd-clip-l)"><use href="#bd-egg-art"/></g></g>
          <g class="bd-half is-right"><g clip-path="url(#bd-clip-r)"><use href="#bd-egg-art"/></g></g>
          <g class="bd-glowlines" fill="none" stroke="#fffbe0" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round">${lines}</g>
          <g class="bd-cracks" fill="none" stroke="#7a3f12" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${lines}</g>
        </g>
      </g>
    </svg>
    <i class="bd-beam" aria-hidden="true"></i><i class="bd-wave" aria-hidden="true"></i><i class="bd-wave is-2" aria-hidden="true"></i><span class="bd-shards" aria-hidden="true">${shards}</span><i class="bd-flash" aria-hidden="true"></i>
    <span class="bd-confetti" aria-hidden="true">${confetti}</span>`;
  }

  /**
   * 蛋糕：就是参考图里那只玩偶（js/data-cake.js 里抠好的透明底图片，图本身一个像素都没改），
   * 外面再包几层做动效：身后转着一圈金色的光，脚下托着影子，蜡烛顶上有一团一闪一闪的暖光，身边冒小星星
   */
  function cakeHtml() {
    // 小星星落在哪儿（按图片宽、高的百分比）：蜡烛顶、皇冠、橙色小球旁边、香蕉和草莓旁边
    const spots = [
      [22.7, 7.2, 20, 0],
      [84, 7.5, 15, 0.9],
      [86.5, 29, 13, 1.5],
      [27, 47.5, 12, 0.5],
      [50, 47.5, 10, 2],
    ];
    const sparkles = spots.map(([x, y, s, d]) => `<i class="bd-spark" style="--x:${x}%;--y:${y}%;--s:${s}px;--d:${d}s"></i>`).join("");
    return `<span class="bd-cake-wrap" aria-hidden="true">
          <i class="bd-rays"></i>
          <i class="bd-cake-shadow"></i>
          <span class="bd-cake-body">
            <i class="bd-candle-glow"></i>
            <img class="bday-cake" src="${CAKE_IMAGE}" alt="" draggable="false">
            ${sparkles}
          </span>
        </span>`;
  }

  /**
   * 报告最后一页的隐藏彩蛋：只有选了 2025 年 12 月 6 日广州场的人才有。敲开之前不写里面是什么。
   * 点一下：先猛摇、透光，再炸开，蛋糕弹出来（见 eggSvg）
   */
  function birthdayHtml(r) {
    if (!r.birthday || !r.birthdayNote) return "";
    return `
      <section class="bday" id="bday" aria-label="隐藏彩蛋">
        <p class="eyebrow" id="bday-eyebrow">12 月 6 日 · 广州 · 唯一的隐藏彩蛋</p>
        <h2 id="bday-title">这一晚，藏着一颗彩蛋</h2>
        <p class="quote" id="bday-quote">只有选了 12 月 6 日广州场的人，才会看到这一页。里面留着什么，用力敲开才知道。</p>
        <div class="bday-stage" id="bday-stage" data-action="bday-hit" role="button" tabindex="0" aria-label="用力敲开彩蛋">
          ${eggSvg()}
          ${cakeHtml()}
        </div>
        <p class="bday-tip" id="bday-tip">用力敲一下</p>
        <div class="bday-note" id="bday-note" hidden>
          <small>${esc(r.birthdayNote.head)}</small>
          ${r.birthdayNote.lines.map((line, i) => `<p style="--i:${i}">${esc(line)}</p>`).join("")}
        </div>
      </section>`;
  }

  /**
   * 安可：一块深蓝色的"舞台"。中间一支荧光棒，底下的观众举着还没亮的荧光棒，天上有星星。
   * 点一下：荧光棒先一下一下地蓄力（最后半拍，四周的光点被吸回灯管），再"啪"地亮到头——
   * 整页炸开一团光和三圈冲击波（boomEncore），舞台里光柱冲天、扫光、光环、火花，天上放三个烟花，
   * 全场观众的荧光棒从中间往两边亮起来、再从左往右甩一遍人浪，安可彩蛋弹出来
   */
  function encoreHtml() {
    const rand = seededRandom(5525);
    const colors = ["#5aa9ff", "#b48cf2", "#ff7fc0", "#5fd6e6", "#ffd23f", "#6fe08a"];
    const stars = Array.from({ length: 18 }, () => `<i style="--x:${(rand() * 100).toFixed(1)}%;--y:${(rand() * 46).toFixed(1)}%;--s:${(1.5 + rand() * 2).toFixed(1)}px;--d:${(rand() * 3).toFixed(2)}s;--w:${(rand() * 0.5).toFixed(2)}s"></i>`).join("");
    // 火花三种：圆点直着飞、细长的一道窜出去、抛上去再落下来
    const sparks = Array.from({ length: 34 }, (_, i) => {
      const angle = (i / 34) * Math.PI * 2 + rand() * 0.3;
      const kind = i % 3;
      const common = `--c:${colors[i % colors.length]};--d:${(rand() * 0.12).toFixed(2)}s`;
      if (kind === 1) return `<i class="is-streak" style="--a:${(angle * 180 / Math.PI + 90).toFixed(0)}deg;--r:${(110 + rand() * 90).toFixed(0)}px;${common}"></i>`;
      if (kind === 2) return `<i class="is-fall" style="--x:${(Math.cos(angle) * (50 + rand() * 50)).toFixed(0)}px;--y:${(-70 - rand() * 90).toFixed(0)}px;${common}"></i>`;
      const reach = 70 + rand() * 80;
      return `<i style="--x:${(Math.cos(angle) * reach).toFixed(0)}px;--y:${(Math.sin(angle) * reach * 0.8).toFixed(0)}px;${common}"></i>`;
    }).join("");
    // 蓄力到最后：这些光点从四周被吸回灯管
    const suck = Array.from({ length: 14 }, (_, i) => {
      const angle = (i / 14) * Math.PI * 2 + rand() * 0.4;
      const reach = 60 + rand() * 50;
      return `<i style="--x:${(Math.cos(angle) * reach).toFixed(0)}px;--y:${(Math.sin(angle) * reach).toFixed(0)}px;--c:${colors[i % colors.length]};--d:${(rand() * 0.1).toFixed(2)}s"></i>`;
    }).join("");
    // 天上放的三个烟花：位置、颜色、第几秒放
    const fireworks = [[22, 15, "#ffd23f"], [74, 9, "#ff7fc0"], [52, 27, "#5fd6e6"]]
      .map(([fx, fy, color], k) => {
        const rays = Array.from({ length: 10 }, (_, i) => `<i style="--a:${((i / 10) * 360 + rand() * 20).toFixed(0)}deg;--r:${(26 + rand() * 16).toFixed(0)}px"></i>`).join("");
        return `<span class="encore-fw" style="--fx:${fx}%;--fy:${fy}%;--c:${color};--d:${(0.3 + k * 0.2).toFixed(2)}s">${rays}</span>`;
      })
      .join("");
    // 观众：前后两排，每个人举的颜色随机；离中间越远的，亮得越晚（--d）；点亮以后还要从左往右甩一遍人浪（--w）
    const crowd = Array.from({ length: 26 }, (_, i) => {
      const x = 2 + (i / 25) * 96 + (rand() - 0.5) * 2.4;
      const delay = (Math.abs(x - 50) / 50) * 0.42 + rand() * 0.08;
      return `<i class="${i % 2 ? "is-front" : "is-back"}" style="--x:${x.toFixed(1)}%;--c:${colors[Math.floor(rand() * colors.length)]};--d:${delay.toFixed(2)}s;--w:${(x / 100 * 0.9).toFixed(2)}s;--h:${(14 + rand() * 8).toFixed(0)}px"></i>`;
    }).join("");
    return `<button type="button" class="encore" id="encore" data-action="encore" style="--glow: 0; --hue: ${stickColor().hue}deg" aria-label="点亮荧光棒">
          <span class="encore-sky" aria-hidden="true">${stars}</span>
          <span class="encore-floor" aria-hidden="true"></span>
          <span class="encore-stick">${stickHtml("stick-big", "span")}<span class="encore-lamp" aria-hidden="true"><i class="encore-beam"></i><i class="encore-rays"></i><i class="encore-sweep"></i><i class="encore-ring"></i><span class="encore-sparks">${sparks}</span><span class="encore-suck">${suck}</span></span></span>
          <span class="encore-meter" aria-hidden="true"><i id="encore-meter"></i></span>
          <span class="encore-text" id="encore-text">点一下，替全场把荧光棒点亮</span>
          <span class="encore-crowd" aria-hidden="true">${crowd}</span>
          <span class="encore-fireworks" aria-hidden="true">${fireworks}</span>
          <span class="encore-flash" aria-hidden="true"></span>
        </button>`;
  }

  /**
   * 点亮那一下，整页都跟着炸开：以灯管为中心，一团光、三圈冲击波、一蓬火花冲出舞台铺满整页。
   * 铺在整页最上面一层（不挡着点东西），放完就撤掉
   */
  function boomEncore(box) {
    if (reduceMotion) return;
    const lamp = box.querySelector(".encore-lamp");
    if (!lamp) return;
    const rect = lamp.getBoundingClientRect();
    // 灯管是个 0×0 的点，只看它的纵坐标：不在屏幕里（刚滚过去）就不铺
    if (rect.top < 0 || rect.top > window.innerHeight) return;
    const colors = ["#ffffff", "#8fd4ff", "#ffd23f", "#ff9fd2", "#b49cf5", "#8ff5c0"];
    const reach = Math.min(window.innerWidth, window.innerHeight) * 0.5;
    const sparks = Array.from({ length: 18 }, (_, i) => `<i style="--a:${(i / 18 * 360 + Math.random() * 14).toFixed(0)}deg;--r:${Math.round(reach * (1.1 + Math.random() * 0.9))}px;--c:${colors[i % colors.length]}"></i>`).join("");
    const boom = document.createElement("div");
    boom.className = "encore-boom";
    boom.setAttribute("aria-hidden", "true");
    boom.style.left = `${(rect.left + rect.width / 2).toFixed(0)}px`;
    boom.style.top = `${(rect.top + rect.height / 2).toFixed(0)}px`;
    boom.innerHTML = `<i class="boom-glow"></i><i class="boom-ring"></i><i class="boom-ring is-2"></i><i class="boom-ring is-3"></i><span class="boom-sparks">${sparks}</span>`;
    document.body.appendChild(boom);
    later(() => boom.remove(), 1900);
  }
  // 每张卡片用哪种颜色的胶带贴在手帐上
  const TAPES = ["green", "blue", "yellow", "pink", "yellow", "green", "pink", "yellow", "blue", "green", "pink"];

  // 唱片行每一层的颜色：[深, 浅]（和长图里一致）
  const SHELF_COLORS = {
    fixed: ["#0b4fb0", "#2f8ff0"],
    edition: ["#5535b8", "#8b6cf0"],
    request: ["#b0246e", "#ee62a8"],
    extra: ["#0a7f86", "#2cc0c4"],
    guest: ["#b8650a", "#f6a82a"],
    encore: ["#0e7d45", "#3ac873"],
  };

  /** 一页手帐：一张贴着胶带的纸 */
  function page(index, inner, extra = "") {
    return `<div class="paper page tape-${TAPES[index % TAPES.length]}${extra ? ` ${extra}` : ""}">${inner}</div>`;
  }

  // 日期一位一位翻出来
  function flipHtml(date) {
    return fmtDate(date)
      .split("")
      .map((ch, i) => `<span class="${ch === "." ? "dot" : ""}" style="--d: ${i * 60}ms">${ch}</span>`)
      .join("");
  }

  /** 票根：正面是日期和场馆；点一下翻过来，背面是这一站官方公布过的海报（对应关系在 data-site.js 的 POSTERS），
   *  海报底下跟着出来一个"场次信息"，点开是这一场完整的歌单 */
  function stubHtml(show) {
    // 改过期的场次，票根下方改标原定日期
    const foot = show.planned !== show.date ? `原定 ${fmtShort(show.planned)}` : "ADMIT ONE";
    const poster = posterOf(show.stop.id);
    return `
    <span class="stub-slot">
      <button type="button" class="stub" data-action="stub-flip" aria-pressed="false" aria-label="翻开票根，看背面这一场的海报">
        <span class="stub-inner">
          <span class="stub-face is-front">
            <span class="stub-top">
              <span class="stub-date">${fmtDate(show.date)}</span>
              <span class="stub-city">${esc(show.stop.city)}<small>周${weekdayOf(show.date)}</small></span>
              <span class="stub-venue">${esc(show.stop.venue)}</span>
            </span>
            <span class="stub-bottom"><span>NO.0525-${pad3(show.no)}</span><span>${foot}</span></span>
          </span>
          <span class="stub-face is-back"><img class="stub-poster" data-src="${imgSrc(poster.file)}" alt="" loading="lazy"><span class="stub-cap">${esc(poster.name)}</span></span>
        </span>
      </button>
      <button type="button" class="stub-more" data-action="stub-setlist" data-no="${show.no}" tabindex="-1" aria-hidden="true"><b>场次信息</b></button>
    </span>`;
  }

  function reportHtml(r) {
    const first = r.firstShow;
    const last = r.lastShow;
    const has = r.showCount > 0;
    const next = `<button class="next" data-action="next-card">继续</button>`;
    const cards = [];

    const coverRange = !has
      ? `${fmtDate(TOUR.startDate)} — ${fmtDate(TOUR.endDate)}`
      : first.date === last.date
        ? fmtDate(first.date)
        : `${fmtDate(first.date)} — ${fmtDate(last.date)}`;
    const name = r.nickname ? `${esc(r.nickname)} 的` : "我的";
    // 封面下方：这份报告像一张演出歌单，十一个章节配十一首歌
    const strip = SECTION_SONGS.useSongTitles
      ? `<div class="strip">
          <p class="strip-label">SETLIST · 这份报告的歌单</p>
          <ol>${SECTIONS.map(([no, key]) => `<li><b>${pad2(no)}</b>《${esc(SECTION_SONGS[key])}》</li>`).join("")}</ol>
        </div>`
      : "";

    /* 票面 */
    cards.push(`
      <article class="rcard rcard-cover">
        <div class="ticket paper no-tape">
          <div class="ticket-main">
            ${logoSvg("cover-mark")}
            <p class="eyebrow">${TOUR.title}</p>
            <p class="ticket-sub">${TOUR.subtitle}</p>
            <h1 class="cover-title">${name}<br><span>5525</span> 大报告</h1>
            <p class="ticket-range">${coverRange}</p>
            <p class="ticket-code">ADMIT ONE · NO. ${r.ticketNo}</p>
          </div>
          <div class="ticket-stub">
            <b>5525</b>
            <span class="stub-balls" aria-hidden="true">${["masa", "stone", "ashin", "monster", "ming"].map((id, i) => `<i class="ball-${BALL_OF[id]}" style="--d:${(i * 0.22).toFixed(2)}s">${ballUse(id, "is-sticker")}</i>`).join("")}</span>
            <i class="barcode" aria-hidden="true"></i>
          </div>
          <i class="stamp">已检票<small>MAYDAY 5525</small></i>
        </div>
        ${strip}
        <p class="swipe">上滑，逐页揭晓</p>
        <span class="sticker pp-sticker sticker-plane" aria-hidden="true">${miniPlane()}</span>
        <div class="cover-live" aria-hidden="true">${liveSvg()}</div>
      </article>`);

    /* 01 足迹 */
    const tiles = has
      ? `<div class="tile"><b>${r.cityCount}</b><span>座城市</span></div>
         <div class="tile"><b>第 ${first.no} 场</b><span>你的第一场</span></div>
         <div class="tile"><b>第 ${first.day} 天</b><span>巡演起跑后</span></div>`
      : `<div class="tile"><b>${TOUR.totalShows}</b><span>场演出</span></div>
         <div class="tile"><b>${TOUR.totalCities}</b><span>个城市</span></div>
         <div class="tile"><b>${TOUR.totalDays}</b><span>天</span></div>`;
    cards.push(`
      <article class="rcard">
        ${page(0, `
          ${sectionHtml(1, "footprint", "你的 5525 足迹")}
          <div class="huge"><span data-count="${r.showCount}">0</span><small>场</small></div>
          <h2>${has ? `${TOUR.totalShows} 场里，有 ${r.showCount} 场属于你` : "你在另一片蓝海里"}</h2>
          <p class="quote">${r.footprintLine}</p>
          <div class="tiles">${tiles}</div>
          ${has ? `
            <div class="tour-line">
              <div class="tl"><i class="tl-bus" style="left: ${Math.min(94, Math.max(6, ((last.no - 1) / (TOUR.totalShows - 1)) * 100)).toFixed(2)}%">${busUse()}</i>${r.picked.map((s, i) => `<i style="left: ${((s.no - 1) / (TOUR.totalShows - 1)) * 100}%;--d: ${Math.min(i, 24) * 35}ms"></i>`).join("")}</div>
              <div class="tl-labels"><span>2023.12 台中起跑</span><span>2026.07 台北收官</span></div>
            </div>
            <ul class="city-list">${r.cities.map((c) => `<li><span>${esc(c.name)}</span><b>×${c.count}</b></li>`).join("")}</ul>` : ""}
          ${next}
          <span class="sticker sticker-balls" aria-hidden="true">${BAND.map((id) => ballUse(id)).join("")}</span>`)}
      </article>`);

    /* 02 回到那一天 */
    cards.push(has ? `
      <article class="rcard">
        ${page(1, `
          ${sectionHtml(2, "back", "回到那一天")}
          <p class="label">你的第一场</p>
          <div class="flip">${flipHtml(first.date)}</div>
          <h2>${esc(first.stop.city)} · ${esc(first.stop.venue)}</h2>
          <div class="pill-row">
            <span class="pill">巡演第 ${first.no} 场</span>
            <span class="pill">起跑后第 ${first.day} 天</span>
            <span class="pill pill-on">你在场</span>
          </div>
          ${first.date !== last.date ? `
            <p class="label">最近的一场</p>
            <p class="quote">${fmtDate(last.date)} · ${esc(last.stop.city)} · ${esc(last.stop.venue)}</p>
            <p class="quote">从第一场到这一场，相隔 ${r.spanDays} 天。</p>` : ""}
          ${next}
          <span class="sticker sticker-ball" aria-hidden="true">${ballUse("ashin", "is-sticker")}</span>`)}
      </article>` : `
      <article class="rcard">
        ${page(1, `
          ${sectionHtml(2, "back", "回到那一天")}
          <p class="label">5525 从这里起跑</p>
          <div class="flip">${flipHtml(SHOWS[0].date)}</div>
          <h2>${esc(SHOWS[0].stop.city)} · ${esc(SHOWS[0].stop.venue)}</h2>
          <p class="quote">到 ${fmtDate(TOUR.endDate)}，他们在${esc(SHOWS[SHOWS.length - 1].stop.venue)}唱完第 ${TOUR.totalShows} 场，一共 ${TOUR.totalDays} 天。</p>
          <p class="quote">下一次，一定要到场。</p>
          ${next}
          <span class="sticker sticker-ball" aria-hidden="true">${ballUse("ashin", "is-sticker")}</span>`)}
      </article>`);

    /* 03 票根墙 */
    cards.push(`
      <article class="rcard">
        ${page(2, `
          ${sectionHtml(3, "stubs", "你的票根墙")}
          ${has
            ? `<div class="stub-wall">
                <div class="stubs">${r.picked.map(stubHtml).join("")}</div>
                <button class="stub-arrow is-prev" type="button" data-action="stub-prev" aria-label="上一张票根" disabled>${icon("chevronLeft")}</button>
                <button class="stub-arrow is-next" type="button" data-action="stub-next" aria-label="下一张票根" disabled>${icon("chevronRight")}</button>
              </div>
              <p class="hint center">左右滑动，或者点两边的箭头，数一数你的票根</p>
              <p class="hint center">点一张票根，翻过来看这一站的官方海报；海报底下的「场次信息」，是这一场完整的歌单</p>`
            : `<div class="stubs">
                <div class="stub">
                  <div class="stub-top"><div class="stub-date">下一次</div><div class="stub-city">一定到场</div><div class="stub-venue">5525 LIVE TOUR</div></div>
                  <div class="stub-bottom"><span>NO.0525-000</span><span>ADMIT ONE</span></div>
                </div>
              </div><p class="hint center">这一次没留下票根，下一次补上</p>`}
          ${next}
          <span class="sticker sticker-ball is-ming" aria-hidden="true">${ballUse("ming", "is-sticker")}</span>`)}
      </article>`);

    /* 04 歌单唱片行：这一巡现场唱过的曲目都在一面墙上，不分类；现场听过的亮着、排在前面，没听过的还暗着。
       鼠标放上去，整张卡抬起来、朝鼠标的方向转，封套里的黑胶探出头来；点一下，弹层里把封套翻开 */
    const lib = r.library;
    let bookNo = 0;
    const recHtml = (book) => {
      const mark = `${book.count > 1 ? book.count : ""}${book.unsure ? "?" : ""}`;
      const info = songInfo(book.title);
      // tone-* 只是这张唱片的颜色（沿用它在目录里原来那一层的颜色），墙上不再按环节分区
      const cls = ["rec", `tone-${book.shelf}`, book.heard ? "is-lit" : "", book.unsure ? "is-unsure" : "", book.wished ? "is-wished" : ""].filter(Boolean).join(" ");
      const no = bookNo;
      bookNo += 1;
      const art = info && info.cover ? spriteHtml(info.cover) : `<span class="rec-blank">${logoSvg("rec-crown-svg", "crown")}</span>`;
      // .rec-card 是一整张卡：封套（.rec-sleeve）的后面夹着一张黑胶（.rec-vinyl），最前面一层是跟着鼠标走的反光（.rec-shine）
      return `<button type="button" class="${cls}" style="--d:${Math.min(no, 110) * 18 + 450}ms" data-book="${esc(book.title)}" aria-haspopup="dialog" aria-label="《${esc(book.title)}》，${book.heard ? `现场听过 ${book.count} 次` : "还没在现场听到过"}，点开把这张唱片翻开"><span class="rec-card"><span class="rec-vinyl" aria-hidden="true"></span><span class="rec-sleeve">${art}<i class="rec-label">${esc(book.title)}</i>${mark ? `<b class="rec-mark">${mark}</b>` : ""}</span><i class="rec-shine" aria-hidden="true"></i></span></button>`;
    };
    cards.push(`
      <article class="rcard rcard-library">
        ${page(3, `
          ${sectionHtml(4, "heard", "你的歌单唱片行")}
          <h2 class="lib-headline">${esc(lib.summary.headline)}</h2>
          <div class="lib-meter" style="--p:${lib.percent}%">
            <div class="lib-track"><i></i></div>
            <p class="lib-count">${has ? `你现场听过的，占这一巡全部曲目的 <span data-count="${lib.percent}">0</span>%` : "下一场到场，把它们一张一张点亮"}</p>
          </div>
          <div class="bookcase">
            <section class="shelf shelf-all" data-shelf="all">
              <div class="shelf-board">${lib.books.map(recHtml).join("")}<span class="book-tip" role="status"></span></div>
            </section>
          </div>
          <ul class="lib-legend">
            <li><i class="lg-lit"></i>彩色的，是你在现场听过的</li>
            <li><i class="lg-off"></i>灰的，是还没在现场听到的</li>
            <li><i class="lg-wish"></i>金边：你在点歌那道题里点过的歌</li>
          </ul>
          <p class="hint">鼠标放上去，整张唱片卡会朝鼠标转过来，封套里的黑胶探出头来，上面的小牌写明是哪一场听到的；点一张唱片，就把它翻开：里面有黑胶、这首歌的资料、一句代表歌词，还有彩蛋。</p>
          <p class="hint">${esc(SETLIST.sourceNote)}；安可和点歌每场都不一样，以现场为准。</p>
          ${next}`)}
      </article>`);
    /* 05 老头球盲盒 */
    const bb = r.blindbox;
    cards.push(`
      <article class="rcard">
        ${page(4, `
          ${sectionHtml(5, "blindbox", "你的老头球")}
          ${bb.kept.length ? `
            <h2>${esc(bb.headline)}</h2>
            <p class="quote">${esc(bb.line)}</p>
            ${bb.sets > 1 ? `<ul class="bb-sets" aria-label="三抽里留下的那一组">${bb.setsList.map((balls, i) => `<li class="${i === bb.pick ? "is-keep" : ""}"><b>第 ${i + 1} 抽</b><span>${balls.map((ball) => Art.grand(ball.key, "", 30)).join("")}</span>${i === bb.pick ? "<small>留下的一组</small>" : balls.some((ball) => ball.hidden) ? "<small>有菜头粿</small>" : balls.some((ball) => ball.rare) ? "<small>有阿信球</small>" : ""}</li>`).join("")}</ul>` : ""}
            <div class="bb-result">${bb.kept.map((ball, i) => `<figure class="bb-item${ball.hidden ? " is-hidden-prize" : ball.rare ? " is-rare" : ""}" style="--d:${300 + i * 110}ms">${Art.grand(ball.key, "", 100)}<figcaption>${esc(ball.name)}${ball.hidden ? "<small>隐藏款</small>" : ball.rare ? "<small>稀有款</small>" : ""}</figcaption></figure>`).join("")}</div>
            <p class="hint">这一套一共六款：冠佑、玛莎、怪兽、石头，稀有款阿信球，和隐藏款菜头粿。</p>` : `
            <h2>还没有抽过老头球盲盒</h2>
            <p class="quote">回去答题的时候抽一组，六个球会一起带进报告里。</p>`}
          ${next}
          <span class="sticker sticker-ball is-masa" aria-hidden="true">${ballUse("masa", "is-sticker")}</span>`)}
      </article>`);

    /* 06 跨越的距离 */
    let distance;
    if (!has) {
      distance = `
        <div class="huge"><span>0</span><small>km</small></div>
        <h2>还没出发，心已到场</h2>
        <p class="quote">5525 走过的 ${fmtNum(TOUR.distanceKm)} 公里，你在屏幕前陪完了每一段。</p>`;
    } else if (r.cityCount === 1) {
      const cityName = r.cities[0].name;
      // 城市名越长字号越小，保证"拉斯维加斯"这样的名字也放得下
      const citySize = Math.min(66, Math.floor((Math.min(window.innerWidth, 540) - 110) / cityName.length));
      distance = `
        <div class="huge"><span class="huge-text" style="font-size: ${citySize}px">${esc(cityName)}</span></div>
        <h2>${r.showCount} 场，都在同一座城市</h2>
        <p class="quote">没有跨城，但每一次都到了。</p>`;
    } else {
      distance = `
        <div class="huge"><span data-count="${r.distance}">0</span><small>km</small></div>
        <h2>为了回到那一天</h2>
        <p class="quote">你在 ${r.cityCount} 座城市之间，移动了约 ${fmtNum(r.distance)} 公里。</p>
        <ul class="legs">${r.legs.map((leg) => `<li><span>${esc(leg.from)} → ${esc(leg.to)}</span><b>约 ${fmtNum(leg.km)} km</b></li>`).join("")}</ul>`;
    }
    cards.push(`
      <article class="rcard">
        ${page(5, `
          ${sectionHtml(6, "distance", "跨越的距离")}
          ${distance}
          ${next}
          <span class="sticker sticker-car" aria-hidden="true"><img src="${imgSrc("images/car.webp")}" alt=""></span>`, "page-car")}
      </article>`);

    /* 07 任意门 */
    const door = r.doorShow;
    if (door) {
      cards.push(`
        <article class="rcard">
          ${page(6, `
            ${sectionHtml(7, "door", "如果有一道任意门")}
            <p class="label">任意门把你送到了</p>
            <div class="report-door">${doorMarkup({ date: door.date, tag: false, poster: imgSrc(posterOf(door.stop.id).file) })}</div>
            <div class="date-big">${fmtDate(door.date)}</div>
            <h2>${esc(door.stop.city)} · ${esc(door.stop.venue)}</h2>
            <div class="pill-row">
              <span class="pill">巡演第 ${door.no} 场</span>
              <span class="pill">周${weekdayOf(door.date)}</span>
              <span class="pill ${r.doorAttended ? "pill-on" : ""}">${r.doorAttended ? "那天你在场" : "那天你不在"}</span>
            </div>
            <div class="door-card">
              <span class="door-card-head">门里的寄语</span>
              <p>${esc(r.doorNote.head)}</p>
              ${r.doorNote.lines.map((line) => `<p>${esc(line)}</p>`).join("")}
            </div>
            ${next}
            <span class="sticker sticker-logo" aria-hidden="true">${logoSvg()}</span>`)}
        </article>`);
    }

    /* 08 歌迷称号（刮刮卡） */
    cards.push(`
      <article class="rcard">
        ${page(7, `
          ${sectionHtml(8, "title", "你的歌迷称号")}
          <p class="era">${r.era.prefix}</p>
          <div class="scratch">
            <div class="scratch-prize"><b class="title-name">${r.title.name}</b></div>
            <canvas class="scratch-canvas" aria-hidden="true"></canvas>
          </div>
          <button class="link-btn center" data-action="scratch-all">等不及了，直接揭晓</button>
          <p class="level">五迷等级 Lv.${r.level} · ${r.levelName}</p>
          <p class="quote">${r.title.desc}</p>
          <div class="bars">
            ${TRAITS.map((trait) => `
              <div class="bar">
                <span>${trait.label}</span>
                <div class="bar-track"><i style="--v: ${r.traits[trait.id]}%"></i></div>
                <b>${r.traits[trait.id]}</b>
              </div>`).join("")}
          </div>
          <div class="badges">
            ${r.badges.map((badge) => `<span class="badge ${badge.earned ? "" : "is-locked"}" title="${esc(badge.desc)}"><b>${badge.earned ? "✓" : "?"}</b>${badge.name}</span>`).join("")}
          </div>
          <p class="hint center">点亮了 ${r.earned} / ${r.badges.length} 枚，换个选择再玩一次能解锁更多</p>
          ${next}
          <span class="sticker sticker-ball is-monster" aria-hidden="true">${ballUse("monster", "is-sticker")}</span>`, "page-tight")}
      </article>`);

    /* 09 偏好清单和安可歌单 */
    cards.push(`
      <article class="rcard">
        ${page(8, `
          ${sectionHtml(9, "prefs", "我的偏好清单")}
          <dl class="prefs">
            ${r.prefs.map((pref) => `<div><dt>${pref.label}</dt><dd>${pref.image ? `<img class="pref-thumb${pref.round ? " is-round" : ""}${pref.thumb === "stick" ? " is-stick" : ""}" src="${imgSrc(pref.image)}" alt="" loading="lazy">` : ""}<span>${esc(pref.value)}${pref.note ? `<small>${esc(pref.note)}</small>` : ""}</span></dd></div>`).join("")}
          </dl>
          <p class="label">你的安可歌单</p>
          ${r.setlist.length
            ? `<ol class="encore-list">${r.setlist.map((song, i) => {
                const info = songInfo(song.label) || {};
                return `<li><span class="el-cover">${song.cover ? spriteHtml(song.cover) : `<i class="song-blank">${logoSvg("song-blank-logo", "crown")}</i>`}</span><b>${pad2(i + 1)}</b><span class="el-text"><strong>《${esc(song.label)}》</strong><small>${esc([info.album, info.year].filter(Boolean).join(" · ") || song.album)}</small></span></li>`;
              }).join("")}</ol>`
            : `<p class="quote">你一首都没点，把安可的位置留给了全场的大合唱。</p>`}
          ${next}
          <span class="sticker sticker-ball is-stone" aria-hidden="true">${ballUse("stone", "is-sticker")}</span>`)}
      </article>`);

    /* 10 关键词 */
    cards.push(`
      <article class="rcard">
        ${page(9, `
          ${sectionHtml(10, "keywords", "我的 5525 关键词")}
          <div class="kw">${r.keywords.map((keyword) => `<span>${esc(keyword)}</span>`).join("")}</div>
          <p class="quote">${r.sentence}</p>
          ${r.message || r.stamp ? `<div class="message-box">${r.stamp ? `<span class="postcard-stamp has-photo"><img src="${r.stamp}" alt="寄件人贴的照片"></span>` : `<span class="postcard-stamp" aria-hidden="true">${miniPlane()}<b>5525</b></span>`}${r.message ? `“${esc(r.message)}”<small>—— ${esc(r.signature)}</small>` : `<span class="message-route">TO: 五月天<br>FROM: ${esc(r.signature)}</span>`}</div>` : ""}
          ${next}
          <span class="sticker sticker-ark" aria-hidden="true">${arkSvg()}</span>`)}
      </article>`);

    /* 11 安可（报告里有隐藏彩蛋的话，这一页用的是不一样的金色边框，见样式里的 .has-egg） */
    cards.push(`
      <article class="rcard rcard-end${r.birthday ? " has-egg" : ""}">
        ${stageSvg("top")}
        ${page(10, `
          ${sectionHtml(11, "encore", "安可")}
          <h2>最后，点亮你的荧光棒</h2>
          ${encoreHtml()}
          <div class="cheer-balls" id="cheer-balls" aria-hidden="true">${BAND.map((id, i) => `<i class="cheer" style="--d:${(i * 0.12).toFixed(2)}s">${ballUse(id)}</i>`).join("")}</div>
          <div class="trivia" id="trivia" hidden>
            <span class="trivia-cat" aria-hidden="true">${catSvg()}</span>
            <div id="trivia-encore">
              <p class="eyebrow">安可 · 把这份报告收个尾</p>
              ${r.encore.map((line) => `<p class="quote">${esc(line)}</p>`).join("")}
            </div>
            <div id="trivia-fact" hidden>
              <p class="eyebrow">安可彩蛋</p>
              <p class="quote" id="trivia-fact-text"></p>
            </div>
            <button class="trivia-next" data-action="trivia-next">听一条冷知识</button>
          </div>
          ${birthdayHtml(r)}
          <div class="actions">
            <button class="btn btn-primary btn-block" data-action="poster">保存我的报告长图</button>
            <button class="btn btn-ghost btn-block" data-action="edit">改一改，重新生成</button>
            <button class="btn btn-ghost btn-block" data-action="restart">从头再来</button>
          </div>
          <p class="tour-stats">${TOUR.totalShows} 场 · ${TOUR.totalCities} 个城市 · ${TOUR.totalDays} 天 · ${fmtNum(TOUR.attendees)} 人次</p>
          <p class="legal"><span class="legal-author">作者 ${authorLockup()}</span><span class="legal-rest">歌迷自制，非官方出品 · <button class="link-btn" data-action="about">图片与数据来源</button></span></p>`, "page-end")}
        ${stageSvg("bottom")}
      </article>`);

    // 每一页前面放一个吸附点（.rcard-snap）：翻页时页自己会做 3D 变换，吸附点不能跟着变，所以单独放在它前面
    return cards.map((html) => `<i class="rcard-snap" aria-hidden="true"></i>${html}`).join("");
  }

  /** 这张票根的中心，离票根墙看得见的左边缘有多远 */
  const stubCenter = (box, stub) => stub.getBoundingClientRect().left - box.getBoundingClientRect().left + stub.offsetWidth / 2;

  /** 票根墙里，离正中间最近的那张算"当前这张" */
  function stubIndex(box) {
    let index = 0;
    Array.from(box.children).forEach((stub, i) => {
      if (Math.abs(stubCenter(box, stub) - box.clientWidth / 2) < Math.abs(stubCenter(box, box.children[index]) - box.clientWidth / 2)) {
        index = i;
      }
    });
    return index;
  }

  /** 两头的箭头该不该能点：已经在最左边时左边灰掉，最右边时右边灰掉；一屏就放得下的话两个都灰掉 */
  function syncStubNav(box) {
    const wall = box.parentElement;
    const prev = wall.querySelector(".is-prev");
    const next = wall.querySelector(".is-next");
    if (!prev || !next || !box.children.length) return;
    const current = stubIndex(box);
    const scrollable = box.scrollWidth > box.clientWidth + 1;
    const atStart = box.scrollLeft <= 1;
    const atEnd = box.scrollLeft + box.clientWidth >= box.scrollWidth - 1;
    prev.disabled = !scrollable || atStart || current === 0;
    next.disabled = !scrollable || atEnd || current >= box.children.length - 1;
  }

  /** 点一下箭头，往左或者往右翻一张票根，翻到正中间（电脑上没法用手滑，就靠这两个键） */
  function slideStubs(button, step) {
    const box = button.closest(".stub-wall").querySelector(".stubs");
    if (!box || !box.children.length) return;
    // 还在最左边、一张都没翻过的时候，当前的就是第一张（不然宽屏上第一下会跳过一张）
    const current = box.scrollLeft <= 1 ? 0 : stubIndex(box);
    const stub = box.children[Math.max(0, Math.min(box.children.length - 1, current + step))];
    const left = stubCenter(box, stub) - stub.offsetWidth / 2 + box.scrollLeft - (box.clientWidth - stub.offsetWidth) / 2;
    box.scrollTo({ left, behavior: reduceMotion ? "auto" : "smooth" });
  }

  /** 一首（字符串）、一组串烧（数组），或者带着嘉宾和说明的 { songs, with, note }：歌名都在这里 */
  const songTitles = (song) => (typeof song === "string" ? [song] : Array.isArray(song) ? song : [].concat(song.songs));
  const songExtra = (song) => (typeof song === "object" && !Array.isArray(song) ? song : {});

  /**
   * 票根翻开以后，海报底下的"场次信息"：这一场从头到尾唱了什么，按演唱会的先后一段一段（主歌单、点歌、收尾、一安到五安、嘉宾）。
   * 像一张演出歌单单页；点外面的空白处收起，回到票根墙
   */
  function openSetlist(no) {
    const show = SHOWS.find((item) => item.no === no);
    if (!show) return;
    const list = setlistOfShow(show);
    const poster = posterOf(show.stop.id);
    const COLORS = { main: "#0b63d8", post: "#1f8a70", request: "#d9731a", encore: "#a03fb8", guest: "#2e8b3d", opening: "#78839b", extra: "#b8860b" };
    let rowNo = 0;
    const parts = list.parts
      .map((part) => {
        const rows = part.songs
          .map((song) => {
            const extra = songExtra(song);
            // 开场嘉宾唱的不算进五月天的歌单：不占编号
            const no = part.part === "opening" ? "" : pad2((rowNo += 1));
            const tags = [extra.with ? `ft. ${esc(extra.with)}` : "", extra.note ? esc(extra.note) : ""].filter(Boolean).map((text) => `<small class="sl-tag">${text}</small>`).join("");
            const titles = songTitles(song)
              .map(esc)
              .join('<i class="sl-plus">+</i>');
            return `<li><b class="sl-no">${no}</b><span class="sl-song">${titles}${tags}</span></li>`;
          })
          .join("");
        return `<section class="sl-part is-${part.part}" style="--part:${COLORS[part.part] || "#0b63d8"}">
            <header class="sl-part-head"><span class="sl-part-label">${esc(part.label)}</span></header>
            <ol class="sl-rows">${rows}</ol>
          </section>`;
      })
      .join("");
    openModal(`
      <div class="modal-bar">
        <span>场次信息 · ${fmtDate(show.date)} ${esc(show.stop.city)}</span>
        <button class="link-btn" data-action="close-modal">收起</button>
      </div>
      <div class="modal-body setlist-body">
        <article class="setlist">
          <header class="sl-head">
            <img class="sl-poster" src="${imgSrc(poster.file)}" alt="" decoding="async">
            <div>
              <p class="sl-kicker">SETLIST · 场次信息</p>
              <h2 class="sl-date">${fmtDate(show.date)}<small>周${weekdayOf(show.date)}</small></h2>
              <p class="sl-place">${esc(show.stop.city)} · ${esc(show.stop.venue)}</p>
            </div>
          </header>
          <p class="sl-chips"><span class="sl-chip">5525 的第 ${no} 场</span><span class="sl-chip">${esc(list.version.name)}</span>${show.planned !== show.date ? `<span class="sl-chip">原定 ${fmtShort(show.planned)}</span>` : ""}</p>
          ${list.note ? `<p class="sl-note">${esc(list.note)}</p>` : ""}
          ${parts}
          <p class="sl-foot">${list.source ? `歌单整理自${esc(list.source)}；` : ""}哪一场唱了什么以现场为准。点外面的空白处，回到票根墙。</p>
        </article>
      </div>`);
  }

  /** 刮刮卡：在称号上盖一层银色的"涂层"，用手指刮开 */
  function initScratch(wrapper) {
    const canvas = wrapper.querySelector("canvas");
    const ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) {
      revealScratch(wrapper, true);
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.scale(dpr, dpr);

    // 涂层画成一张银色的票
    const coat = ctx.createLinearGradient(0, 0, w, h);
    coat.addColorStop(0, "#c9d4e6");
    coat.addColorStop(0.5, "#f1f5fb");
    coat.addColorStop(1, "#b7c4da");
    ctx.fillStyle = coat;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(11, 42, 94, 0.12)";
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let ry = 18; ry < h; ry += 30) {
      for (let rx = (ry / 30) % 2 ? 30 : 60; rx < w; rx += 60) ctx.fillText("MAYDAY 5525", rx, ry);
    }
    const label = "用手指刮开，揭晓称号";
    ctx.font = `700 16px ${FONT}`;
    const labelW = ctx.measureText(label).width + 36;
    ctx.fillStyle = "#0b63d8";
    ctx.beginPath();
    ctx.moveTo(w / 2 - labelW / 2 + 12, h / 2 - 20);
    ctx.arcTo(w / 2 + labelW / 2, h / 2 - 20, w / 2 + labelW / 2, h / 2 + 20, 12);
    ctx.arcTo(w / 2 + labelW / 2, h / 2 + 20, w / 2 - labelW / 2, h / 2 + 20, 12);
    ctx.arcTo(w / 2 - labelW / 2, h / 2 + 20, w / 2 - labelW / 2, h / 2 - 20, 12);
    ctx.arcTo(w / 2 - labelW / 2, h / 2 - 20, w / 2 + labelW / 2, h / 2 - 20, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(label, w / 2, h / 2 + 1);

    let down = false;
    let last = null;
    let lastCheck = 0;
    const position = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const scratch = (from, to) => {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // 手指比鼠标粗，刷子放大一点，手机上划几下就开了
      ctx.lineWidth = 44;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x + 0.01, to.y + 0.01);
      ctx.stroke();
    };
    // 刮掉了多少：隔一会儿抽查一次透明度
    const check = () => {
      const now = Date.now();
      if (now - lastCheck < 160) return;
      lastCheck = now;
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = 0;
      let total = 0;
      for (let i = 3; i < data.length; i += 64) {
        total += 1;
        if (data[i] < 40) clear += 1;
      }
      if (clear / total > 0.42) revealScratch(wrapper);
    };
    // 手机上的保险：手指在涂层上划的时候，页面不许跟着滚、不弹放大镜和选择菜单
    // （样式里已经写了 touch-action: none，这里再拦一道；拦的是触摸事件，不影响下面的指针事件）
    ["touchstart", "touchmove", "touchend"].forEach((type) => {
      canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    });
    canvas.addEventListener("pointerdown", (e) => {
      down = true;
      last = position(e);
      scratch(last, last);
      try {
        if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      } catch (err) {
        // 个别浏览器抓不到指针也没关系，不影响刮
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!down) return;
      const p = position(e);
      scratch(last, p);
      last = p;
      check();
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((type) => {
      canvas.addEventListener(type, () => {
        down = false;
        check();
      });
    });
  }

  /** 称号露出来了：涂层淡出，"直接揭晓"的链接也收起来 */
  function revealScratch(wrapper, quiet = false) {
    if (wrapper.classList.contains("is-revealed")) return;
    wrapper.classList.add("is-revealed");
    if (!quiet) {
      sfx.sparkle();
      haptic([0, 20, 50, 30]);
    }
    const link = wrapper.parentElement.querySelector('[data-action="scratch-all"]');
    if (link) link.hidden = true;
  }

  /** 卡片里的大数字太长时（比如六位数的里程）自动缩小整行字号，保证不出框 */
  function fitHuge(el) {
    const box = el.parentElement;
    const size = parseFloat(getComputedStyle(box).fontSize);
    const unit = el.nextElementSibling;
    const room = box.clientWidth - (unit ? unit.offsetWidth + 8 : 0);
    if (!size || el.scrollWidth <= room) return;
    box.style.fontSize = `${Math.floor((size * room) / el.scrollWidth)}px`;
  }

  /** 唱片行里的一张唱片：是哪一场听到的 */
  function bookNote(book, shelf) {
    // 这一巡 162 场里唱了多少场；排进了哪几个版本的固定歌单、在点歌之前还是之后
    const total = SHOWS.length;
    const count = book.onTour >= total ? "这一巡的每一场都唱了它" : `这一巡 ${total} 场里有 ${book.onTour} 场唱了它`;
    if (!book.heard) {
      const fixed = (book.fixedIn || []).map((item) => `${item.name}${item.stage}`);
      const where = fixed.length
        ? `${count}，排在${fixed.join("、")}${book.people.length ? `；${book.people.join("、")}和五月天一起唱过` : ""}。`
        : `${count}${book.people.length ? `，是和${book.people.join("、")}一起唱的` : ""}。`;
      return `<small>${esc(shelf.label)}</small><p>还没在现场听到过。</p><p>${esc(where)}</p>`;
    }
    return `<small>${book.tags.map(esc).join(" · ")}</small>
      <p>现场听过 ${book.count} 次</p>
      ${book.when.split("、").map((line) => `<p class="tip-where">${esc(line)}</p>`).join("")}
      ${book.again ? "<p>有一场里唱了两遍。</p>" : ""}`;
  }

  /* ---------- 3D 唱片卡：卡跟着鼠标转 ---------- */
  const TILT_DEG = 20; // 鼠标挪到卡的最边上时，卡最多转这么多度
  let tiltFrame = 0;
  let tiltEl = null;
  let tiltX = 0;
  let tiltY = 0;

  /** 把鼠标在卡上的位置换成卡的转动角度和反光的位置（写在 .rec-card 的几个变量里，样式表里用） */
  function paintTilt() {
    tiltFrame = 0;
    const card = tiltEl && tiltEl.querySelector(".rec-card");
    if (!card) return;
    // 鼠标在哪一边，那一边就朝人转过来
    card.style.setProperty("--rx", `${(tiltY * TILT_DEG).toFixed(2)}deg`);
    card.style.setProperty("--ry", `${(-tiltX * TILT_DEG).toFixed(2)}deg`);
    card.style.setProperty("--gx", `${(50 + tiltX * 44).toFixed(1)}%`);
    card.style.setProperty("--gy", `${(38 + tiltY * 34).toFixed(1)}%`);
  }

  /** 鼠标离开：卡自己转回去（去掉变量就是 0 度，过渡会接上） */
  function resetTilt(button) {
    const card = button.querySelector(".rec-card");
    if (!card) return;
    card.style.removeProperty("--rx");
    card.style.removeProperty("--ry");
  }

  function hideBookTips() {
    if (tiltFrame) {
      cancelAnimationFrame(tiltFrame);
      tiltFrame = 0;
    }
    tiltEl = null;
    app.querySelectorAll(".book-tip.is-on").forEach((tip) => tip.classList.remove("is-on"));
    app.querySelectorAll(".rec.is-open").forEach((el) => {
      el.classList.remove("is-open");
      el.setAttribute("aria-expanded", "false");
      resetTilt(el);
    });
  }

  /** 鼠标放到一张唱片上：在这张唱片露出来的那一条的上方弹出一个小牌，写明是哪一场听到的 */
  function showBookTip(button) {
    const board = button.parentElement;
    const tip = board.querySelector(".book-tip");
    const library = state.report && state.report.library;
    // 不分类：所有唱片都在一面墙上；data 是这张唱片原来所在的那一层（小牌和内页里写它在哪个环节唱）
    const data = library && library.shelves.find((item) => item.books.some((book) => book.title === button.dataset.book));
    const book = data && data.books.find((item) => item.title === button.dataset.book);
    if (!tip || !book) return;
    hideBookTips();
    tip.innerHTML = `<b>《${esc(book.title)}》</b>${book.wished ? "<em>♪ 你点过的歌</em>" : ""}${bookNote(book, data)}`;
    tip.classList.add("is-on");
    // 小牌对准这张唱片的正中，但不出架子的边；底下的小三角指回这张唱片
    // 唱片被抬起来、放大了一点，封套里的黑胶还往上探出来一截：小牌放得高一些，不压到它
    const center = button.offsetLeft + button.offsetWidth / 2;
    const left = clamp(center - tip.offsetWidth / 2, 2, board.clientWidth - tip.offsetWidth - 2);
    tip.style.left = `${left}px`;
    tip.style.bottom = `${board.clientHeight - button.offsetTop + Math.round(button.offsetHeight * 0.36) + 14}px`;
    tip.style.setProperty("--ax", `${center - left}px`);
    button.classList.add("is-open");
    button.setAttribute("aria-expanded", "true");
  }

  // 当前弹层里的彩蛋列表（换一条的时候轮着看）
  let eggs = [];
  let eggIndex = 0;

  /**
   * 这张唱片的彩蛋：每一条都和这首歌有关——这首歌的小知识、这张专辑的事实、它在哪几个版本的固定歌单里、
   * 在 5525 和谁同台唱过、还在哪些环节里出现过、5525 的新闻里提到它的那几条，最后是词曲和收录。
   * 不再掺巡演冷知识；几条的先后每张唱片不一样
   */
  function songEggs(book, info) {
    const title = book.title;
    const list = [];
    const add = (kind, text) => {
      if (text && !list.some((egg) => egg.text === text)) list.push({ kind, text });
    };
    [].concat(SONG_FACTS[title] || []).forEach((text) => add("这首歌", text));
    const album = ALBUMS[info.album];
    if (album && album.fact) add("这张专辑", album.fact);
    // 下面几条是从歌单数据里算出来的，不用另写
    const fixedIn = book.fixedIn || [];
    const total = SHOWS.length;
    const count = book.onTour >= total ? "这一巡的每一场都唱了它" : `这一巡 ${total} 场里有 ${book.onTour} 场唱了它`;
    if (fixedIn.length) {
      const stages = [...new Set(fixedIn.map((item) => item.stage))];
      const where =
        stages.length === 1
          ? `${fixedIn.length === Object.keys(SETLIST.versions).length ? "三个版本的固定歌单里都有它" : `它排在${fixedIn.map((item) => item.name).join("、")}的固定歌单里`}，${stages[0]}唱`
          : `它排在固定歌单里：${fixedIn.map((item) => `${item.name}在${item.stage}`).join("，")}`;
      add("5525 现场", `${count}，${where}。`);
    } else add("5525 现场", `${count}。`);
    if (book.people.length) add("5525 现场", `5525 的舞台上，这首歌是五月天和${book.people.join("、")}一起唱的。`);
    const where = book.contexts.map((key) => (SHELVES.find((item) => item.key === key) || {}).label).filter(Boolean);
    if (where.length > 1) add("5525 现场", `这一巡里，这首歌在${where.join("、")}里都出现过。`);
    // 同一张专辑里，还有哪几首歌这一巡也唱过（从唱片行的数据里数）
    const library = state.report && state.report.library;
    const mates = library
      ? library.shelves.reduce((all, shelf) => all.concat(shelf.books), []).filter((other) => other.title !== title && (songInfo(other.title) || {}).album === info.album).map((other) => other.title)
      : [];
    if (mates.length) add("这张专辑", `同一张专辑里的${mates.slice(0, 3).map((t) => `《${t}》`).join("、")}${mates.length > 3 ? `等 ${mates.length} 首` : ""}，这一巡也唱过。`);
    const key = `《${title}》`;
    TRIVIA.forEach((text) => {
      if (text.includes(key)) add("5525 现场", text);
    });
    if (info.lyricist && info.composer) {
      // 这一条永远排在最后，所以先记在 list 的末尾，最后再接回去
      list.push({ kind: "这首歌", text: `${info.singer && info.singer !== "五月天" ? `${info.singer}唱的这首歌` : "这首歌"}，词是${info.lyricist}写的，曲是${info.composer}写的，收录在 ${info.year} 年的《${info.album}》里。` });
    }
    // 同一张唱片每次都从固定的一条开始看，不同唱片错开；词曲和收录的那一条永远排在最后
    const start = Math.floor(fnv01(`${title}|彩蛋`) * list.length) % list.length;
    const credit = list.pop();
    return list.map((_, i) => list[(start + i) % list.length]).concat(credit ? [credit] : []);
  }

  function paintEgg() {
    const box = document.querySelector(".rj-egg");
    if (!box || !eggs.length) return;
    const egg = eggs[eggIndex % eggs.length];
    box.querySelector(".rj-egg-kind").textContent = egg.kind;
    box.querySelector(".rj-egg-text").textContent = egg.text;
    const next = box.querySelector(".trivia-next");
    next.hidden = eggs.length < 2;
    setBtnText(next, `换一条（${eggs.length}）`);
  }

  /**
   * 点一张唱片：封套像对开门一样翻开，里面是黑胶；下面是这张唱片的内页——
   * 词曲、收录在哪张专辑、在 5525 的哪儿唱过、是在哪几场听到的、一句代表歌词，最后是一张写着彩蛋的便签
   */
  function openJacket(button) {
    const library = state.report && state.report.library;
    // 不分类：所有唱片都在一面墙上；data 是这张唱片原来所在的那一层（小牌和内页里写它在哪个环节唱）
    const data = library && library.shelves.find((item) => item.books.some((book) => book.title === button.dataset.book));
    const book = data && data.books.find((item) => item.title === button.dataset.book);
    if (!book) return;
    hideBookTips();
    sfx.flip();
    const info = songInfo(book.title) || {};
    const [c1, c2] = SHELF_COLORS[data.key];
    const singer = info.singer || "五月天";
    const albumLine = [info.album, info.year].filter(Boolean).join(" · ");
    const album = ALBUMS[info.album];
    const albumNote = album ? (album.no ? `五月天的第 ${album.no} 张录音室专辑` : album.kind) : "";
    const onTour = book.heard ? `现场听过 ${book.count} 次${book.onTour ? ` · 这一巡唱过 ${book.onTour} 场` : ""}` : book.onTour ? `这一巡唱过 ${book.onTour} 场` : "还没在现场听到";
    const art = info.cover ? `<img src="${info.cover}" alt="" decoding="async">` : `<span class="rj-blank">${logoSvg("rj-crown-svg", "crown")}</span>`;
    eggs = songEggs(book, info);
    eggIndex = 0;
    openModal(`
      <div class="modal-bar">
        <span>${esc(data.label)} · ${book.heard ? `现场听过 ${book.count} 次` : "还没在现场听到过"}</span>
        <button class="link-btn" data-action="close-modal">收起</button>
      </div>
      <div class="modal-body record-detail" style="--c1:${c1};--c2:${c2}">
        <div class="rj-scene" data-action="rd-toggle" aria-label="点一下，把黑胶从封套里抽出来或者放回去">
          <div class="rj">
            <div class="rj-base">
              <div class="rd-disc" aria-hidden="true"><div class="rd-spin"><i class="rd-label"></i><i class="rd-hole"></i></div><i class="rd-shine"></i></div>
            </div>
            <div class="rj-cover">
              <div class="rj-face rj-front">${art}<b class="rj-title">${esc(book.title)}</b><small class="rj-sub">${esc(singer)}</small></div>
              <div class="rj-face rj-back">
                <small>MAYDAY · #5525</small>
                <b>《${esc(book.title)}》</b>
                <span>${esc(singer)}</span>
                <span>${esc(albumLine)}</span>
              </div>
            </div>
          </div>
        </div>
        <p class="rj-hint"><span class="rj-hint-a">唱片翻开了 · 点一下黑胶，把它抽出来</span><span class="rj-hint-b">点一下，把黑胶放回封套</span></p>
        <div class="rj-notes">
          <h2>《${esc(book.title)}》</h2>
          <p class="rj-meta">${esc(singer)}${albumLine ? ` · ${esc(albumLine)}` : ""}</p>
          <dl class="rj-facts">
            <div><dt>作词</dt><dd>${esc(info.lyricist || "—")}</dd></div>
            <div><dt>作曲</dt><dd>${esc(info.composer || "—")}</dd></div>
            <div><dt>收录在</dt><dd>${esc(info.album || "—")}${albumNote ? `<small>${esc(albumNote)}</small>` : ""}</dd></div>
            <div><dt>在 5525</dt><dd>${esc(data.label)}<small>${onTour}</small></dd></div>
          </dl>
          ${info.lyric ? `<blockquote class="rj-lyric">${esc(info.lyric)}</blockquote>` : ""}
          <section class="rj-heard">
            <h3>是在哪几场听到的</h3>
            ${bookNote(book, data)}
          </section>
          <section class="rj-egg">
            <i class="rj-egg-cat" aria-hidden="true">${catSvg()}</i>
            <h3>彩蛋<small class="rj-egg-kind"></small></h3>
            <p class="rj-egg-text"></p>
            <button class="trivia-next" data-action="egg-next">换一条</button>
          </section>
        </div>
      </div>`);
    // 先让人看清封面，再把封套翻开
    const jacket = document.querySelector(".rj");
    later(() => jacket && jacket.classList.add("is-open"), reduceMotion ? 0 : 420);
    paintEgg();
  }

  function initLibrary() {
    app.addEventListener("click", (e) => {
      const button = e.target.closest(".rec");
      if (button) openJacket(button);
    });
    // 鼠标放上去先看一眼是哪一场听到的；触屏上点一下直接翻开
    app.addEventListener("pointerover", (e) => {
      const button = e.target.closest(".rec");
      if (button && e.pointerType === "mouse") showBookTip(button);
    });
    app.addEventListener("pointerout", (e) => {
      if (e.pointerType === "mouse" && e.target.closest(".rec") && !(e.relatedTarget && e.relatedTarget.closest(".rec"))) hideBookTips();
    });
    // 鼠标在卡上挪动：整张唱片卡朝鼠标的方向转，反光跟着鼠标走；位置一帧只算一次
    app.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || reduceMotion) return;
      const button = e.target.closest(".rec");
      if (!button) return;
      const box = button.getBoundingClientRect();
      tiltEl = button;
      tiltX = clamp((((e.clientX - box.left) / box.width) * 2) - 1, -1, 1);
      tiltY = clamp((((e.clientY - box.top) / box.height) * 2) - 1, -1, 1);
      if (!tiltFrame) tiltFrame = requestAnimationFrame(paintTilt);
    });
  }

  /* ---------- 报告翻页：每一页像立在手帐上的纸 ---------- */

  // 正要进来的那一页最多躺多平（度）、往上离开的那一页最多往后倒多少（度）
  const PAGE_TILT_IN = 68;
  const PAGE_TILT_OUT = 50;
  // 每一页没变形时离页面顶上多远、有多高（量一次记下来，翻页的时候每一帧只做算术，不去读布局）
  const tiltCards = [];
  let pageTiltFrame = 0;
  // 上一次画的时候卷到哪儿了、已经连续几帧没动（见 paintPageTilt 的末尾）
  let tiltLastY = -1;
  let tiltIdle = 3;

  /** 某个元素没变形时离页面顶上多远（offsetTop 不受 transform 影响；把它的定位祖先一路加起来） */
  function pageOffsetTop(el) {
    let y = 0;
    for (let node = el; node; node = node.offsetParent) y += node.offsetTop;
    return y;
  }

  /** 把每一页的位置和高度重新量一遍（报告刚出来、窗口变了、又有一页被叫醒以后） */
  function measureTilt() {
    if (!tiltCards.length) return;
    tiltCards.forEach((item) => {
      item.top = pageOffsetTop(item.card);
      item.height = item.card.offsetHeight;
    });
  }

  /** 按现在卷到哪儿了，算每一页该转多少度、绕哪条边转，写进它的 --ry / --py；正对着屏幕的那一页不转 */
  function paintPageTilt() {
    pageTiltFrame = 0;
    if (reduceMotion) {
      // 不做翻页的立体动作；滚动的时候只把到跟前的页叫醒
      wakeTiltCards();
      return;
    }
    const vh = window.innerHeight || 1;
    const scrolled = window.scrollY || window.pageYOffset || 0;
    const rest = vh * 0.08;
    tiltCards.forEach((item) => {
      const card = item.card;
      const above = item.top - scrolled;
      const height = item.height;
      const bottom = above + height;
      // 还没叫醒的页：到了跟前（上下一屏以内）才叫醒，叫醒会重新量一遍位置，所以这一页这次先不折，下一帧再说。
      // 离得还远的交给空闲时的预热——一口气全叫醒的话，唱片墙那一页会卡在这一帧上。
      // 报告的页靠这个和预热出来，不再靠浏览器的"进入视野"检测（见 wakeReport）
      if (!card.classList.contains("is-in")) {
        if (above < vh && bottom > -vh) revealCard(card);
        return;
      }
      let deg = 0;
      let pivot = "100%";
      if (above >= vh || bottom <= 0) {
        // 整页还在屏幕下面，或者已经整个卷过去了：看不见，不用管（别让十几页都挂着 3D 变换）
        if (card.classList.contains("is-tilted")) card.classList.remove("is-tilted");
        return;
      }
      // 两页在交界的地方对折：正在进来的那一页绕自己的顶边往后倒（页顶钉在交界线上，越往下越远），
      // 正在离开的那一页绕自己的底边往后倒（页底钉在交界线上，越往上越远）。两页始终在交界线上相接，中间不会空出来
      if (above > rest) {
        deg = PAGE_TILT_IN * Math.min((above - rest) / (vh - rest), 1);
        pivot = "0%";
      } else if (bottom < vh - rest) {
        deg = PAGE_TILT_OUT * Math.min((vh - rest - bottom) / (vh - rest), 1);
      }
      const tilted = Math.abs(deg) >= 1.2;
      if (tilted) {
        card.style.setProperty("--ry", `${deg.toFixed(2)}deg`);
        card.style.setProperty("--py", pivot);
      }
      card.classList.toggle("is-tilted", tilted);
    });
    // iPhone 惯性滚动的时候 scroll 事件很少（常常等停下来才来一下）：每一帧自己看一眼卷到哪儿了，
    // 还在动就接着画，连续三帧没动才歇。这样折叠的角度每一帧都跟得上，不会停住了再跳一下
    const now = window.scrollY || window.pageYOffset || 0;
    if (now !== tiltLastY) {
      tiltLastY = now;
      tiltIdle = 0;
    } else {
      tiltIdle += 1;
    }
    if (tiltIdle < 3) pageTiltFrame = requestAnimationFrame(paintPageTilt);
  }

  /** 等下一帧再算（一帧只算一次） */
  function queuePageTilt() {
    if (tiltCards.length && !pageTiltFrame) {
      tiltIdle = 0;
      pageTiltFrame = requestAnimationFrame(paintPageTilt);
    }
  }

  function stopPageTilt() {
    if (pageTiltFrame) cancelAnimationFrame(pageTiltFrame);
    pageTiltFrame = 0;
    tiltIdle = 3;
    tiltCards.forEach((item) => item.card.classList.remove("is-tilted"));
    tiltCards.length = 0;
  }

  /** 滚动、转屏的时候：还没叫醒的页里，已经到前一屏了的，先叫醒（系统设了"减少动态效果"的没有翻页那套逐帧的逻辑，走这里） */
  function wakeTiltCards() {
    if (!tiltCards.length) return;
    const vh = window.innerHeight || 1;
    const scrolled = window.scrollY || window.pageYOffset || 0;
    for (const item of tiltCards) {
      if (item.card.classList.contains("is-in")) continue;
      const above = item.top - scrolled;
      if (above < vh && above + item.height > -vh) revealCard(item.card);
    }
  }

  /** 平滑地卷到某个位置：自己一帧一帧地卷（约 0.64 秒，两头慢中间快），不靠浏览器的 smooth。
   *  这样每一页立起来 / 往后倒的角度跟着每一帧走，手机上点"继续"和手指划过去是同一个翻页动画 */
  let glideFrame = 0;

  function stopGlide() {
    if (glideFrame) cancelAnimationFrame(glideFrame);
    glideFrame = 0;
    document.documentElement.classList.remove("is-gliding");
  }

  function glideTo(top) {
    stopGlide();
    const from = window.scrollY || window.pageYOffset || 0;
    const delta = top - from;
    if (!delta) return;
    if (reduceMotion) {
      window.scrollTo(0, top);
      queuePageTilt();
      return;
    }
    // 卷的过程中先不吸附，免得刚起步就被吸回原来那一页
    document.documentElement.classList.add("is-gliding");
    const start = performance.now();
    const duration = 640;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      window.scrollTo(0, Math.round(from + delta * ease(t)));
      queuePageTilt();
      if (t < 1) {
        glideFrame = requestAnimationFrame(step);
      } else {
        glideFrame = 0;
        document.documentElement.classList.remove("is-gliding");
      }
    };
    glideFrame = requestAnimationFrame(step);
  }

  function viewReport() {
    state.encore = 0;
    state.report = buildReport(state);
    show("report", reportHtml(state.report), { report: true, ready: wakeReport });

    // 纸上的内容按先后顺序依次落下来（这一步只写编号，不用量东西）
    app.querySelectorAll(".rcard").forEach((card) => {
      Array.from(card.children).forEach((child, i) => child.style.setProperty("--i", String(i)));
      const paper = card.querySelector(".paper");
      if (paper) {
        Array.from(paper.children).forEach((child, i) => child.style.setProperty("--i", String(i)));
      }
    });
  }

  /**
   * 报告的一页"叫醒"。opening：这是报告一打开正对着屏幕的那一页——内容一块块落下来、贴纸拍上来。
   * 其余的页都是提前叫醒的（滚到前一屏、或者空闲的时候）：直接都摆好（is-settled），滚到它的时候只有翻页自己的立体动作，
   * 不再从透明淡入一遍——那样看着像闪了一下、像卡了一下
   */
  function revealCard(card, opening) {
    if (card.classList.contains("is-in")) return;
    card.classList.toggle("is-settled", !opening);
    card.classList.add("is-in");
    if (card.classList.contains("rcard-end")) document.body.classList.add("finale");
    card.querySelectorAll("[data-count]").forEach((el) => {
      // 先按最终数字量一次宽度，再开始从 0 滚动
      el.textContent = fmtNum(Number(el.dataset.count));
      if (el.parentElement.classList.contains("huge")) fitHuge(el);
      countUp(el, Number(el.dataset.count));
    });
    const scratch = card.querySelector(".scratch");
    if (scratch && !scratch.dataset.ready) {
      scratch.dataset.ready = "1";
      initScratch(scratch);
    }
    // 报告里的任意门：翻到这一页时自己打开
    const leaf = card.querySelector(".pd-leaf");
    if (leaf) {
      const door = leaf.closest(".pdoor");
      door.classList.remove("is-open");
      leaf.style.transition = "none";
      leaf.style.transform = "rotateY(0deg)";
      later(() => {
        door.classList.add("is-opening");
        swingLeaf(leaf, 0, leafAngle(door), 1500, () => {
          door.classList.remove("is-opening");
          door.classList.add("is-open");
        });
      }, reduceMotion ? 0 : 600);
    }
    // 这一页里的东西刚摆上来，高度可能变了：翻页用的位置重新量一遍
    measureTilt();
  }

  /**
   * 报告出来以后要做的事。由 show() 在新的一屏真正换上去以后调（ready）。
   * 第八轮以前是在新的一屏还挂在旁边没显示的时候就建浏览器的"进入视野"检测，靠它叫醒滚到跟前的页——
   * 苹果浏览器在那种时候量不到东西，第一页的那次通知就丢了，进总结第一页一直是空的（后面的页另有空闲时的预热，所以只有第一页不出）。
   * 现在每一页的出来都不靠"进入视野"检测，各有两条路：
   *   ① 叫醒：一打开就在屏幕里的页，换上去的当下直接叫醒；后面的页，滚到前一屏的时候由翻页那套逐帧的逻辑叫醒
   *      （paintPageTilt；系统设了"减少动态效果"的走 wakeTiltCards）；
   *   ② 预热：等人看第一页的工夫，后面的页趁空闲一页一页提前叫醒（每页一个任务，别挤在一起）。
   *      不然叫醒会落在翻页翻到一半的时候——唱片墙那一页有 240 张唱片，那一下要排很多层，正好撞在翻页动画的尾巴上掉帧
   */
  function wakeReport() {
    const cards = Array.from(app.querySelectorAll(".rcard"));
    // 翻页用的：每一页的位置和高度。先量一遍；第一帧画出来、每一页陆续叫醒以后高度可能会变，再量一遍
    cards.forEach((card) => tiltCards.push({ card, top: 0, height: 0 }));
    measureTilt();
    // 一打开就在屏幕里的页（第一页；特别矮的屏幕上可能还有第二页的开头）：马上叫醒，内容一块块落下来
    const vh = window.innerHeight || 1;
    cards.forEach((card) => {
      if (pageOffsetTop(card) < vh) revealCard(card, true);
    });
    const warm = (i) => {
      for (; i < cards.length; i += 1) {
        const card = cards[i];
        if (!app.contains(card)) return;
        if (card.classList.contains("is-in")) continue;
        revealCard(card);
        break;
      }
      if (i < cards.length - 1) {
        if (window.requestIdleCallback) window.requestIdleCallback(() => warm(i + 1), { timeout: 1200 });
        else later(() => warm(i + 1), 260);
      }
    };
    later(() => warm(1), reduceMotion ? 0 : 900);
    requestAnimationFrame(() => {
      // 票根墙两头的箭头该不该能点，要量票根滑条的宽度：等这一屏画出来了再量
      app.querySelectorAll(".stubs").forEach(syncStubNav);
      measureTilt();
      queuePageTilt();
    });
  }

  /* ---------- 弹层：长图、图片与数据说明 ---------- */

  function closeModal(animate = false) {
    const modal = document.querySelector(".modal:not(.is-closing)");
    if (!modal) return;
    // animate：是看的人自己收起的，往后退一下再走；换屏、换内容的时候直接拿掉
    if (!animate || reduceMotion) {
      modal.remove();
    } else {
      modal.classList.add("is-closing");
      window.setTimeout(() => modal.remove(), 260);
    }
    document.documentElement.classList.remove("no-scroll");
  }

  function openModal(inner) {
    closeModal();
    const modal = document.createElement("div");
    modal.className = "modal";
    modal.innerHTML = inner;
    document.body.appendChild(modal);
    document.documentElement.classList.add("no-scroll");
    return modal;
  }

  function openPoster() {
    haptic([0, 20, 30, 20]);
    const modal = openModal(`
      <div class="modal-bar">
        <span>${isWeChat ? "长按图片即可保存或分享" : "长按或右键图片可以保存"}</span>
        <button class="link-btn" data-action="close-modal">关闭</button>
      </div>
      <div class="modal-body" id="poster-body">
        <div class="ring" aria-hidden="true"></div>
        <p class="lead">正在画你的报告…</p>
      </div>`);

    // 先让"正在画"显示出来，再开始画图
    setTimeout(async () => {
      const body = modal.querySelector("#poster-body");
      if (!body) return;
      try {
        const poster = await Poster.render(state.report);
        sfx.win();
        haptic([0, 20, 40, 20]);
        body.innerHTML = `
          <img class="poster-img" src="${poster.url}" width="${poster.width}" height="${poster.height}" alt="我的 5525 大报告长图">
          ${isWeChat ? "" : `<a class="btn btn-primary btn-block" href="${poster.url}" download="我的5525大报告.jpg">保存图片</a>`}`;
      } catch (err) {
        body.innerHTML = `<p class="lead">图片没有画出来，可以直接截图保存报告页面。</p>`;
      }
    }, 80);
  }

  function openAbout() {
    openModal(`
      <div class="modal-bar">
        <span>关于这份报告</span>
        <button class="link-btn" data-action="close-modal">关闭</button>
      </div>
      <div class="modal-body modal-text paper no-tape">
        <h2>图片与数据来源</h2>
        <p>这是歌迷自制的网页，不是官方出品，和五月天、相信音乐没有任何关联，也不用于任何商业用途。</p>
        <p>页面里用到的真实图片，版权归原作者所有，这里只作为歌迷之间的非商业分享使用：专辑封面来自 Apple Music，歌单唱片行上的单曲封面和 MV 画面（有 5525 Live 版的优先用它）来自 QQ 音乐；五个人的合影来自巡回演唱会的公开海报，头像从合影里裁出来；荧光棒来自官方周边的商品图（灯管点亮的效果是后期做的）；红色敞篷车来自歌迷创作的像素画。纸飞机贴纸、皇冠 MAYDAY logo、胡萝卜是照着官方周边的照片描成矢量的；粉色任意门、冰淇淋巴士和演唱会现场是照着公开的参考自己重新画的。如果侵犯了您的权益，请告诉做这个页面的人，会马上处理。</p>
        <p>巡演场次整理自公开资料（百度百科场次表、相信音乐官网公告），截至 ${TOUR.dataAsOf}。巡演共 ${TOUR.totalShows} 场、${TOUR.totalCities} 个城市、${TOUR.totalDays} 天、${fmtNum(TOUR.attendees)} 人次，这些总数来自相信音乐官网。安可彩蛋里的数字来自相信音乐官网、百度百科、维基百科，或者由场次表直接统计。改过期的场次按实际演出日期显示。</p>
        <p>「跨越的距离」按场馆之间的直线距离估算，仅供参考。任意门抽到的那一场是随机的。你选的场次和答题内容只留在这台设备的浏览器里，不会上传到任何地方。</p>
        <p>歌单：5525 有三个版本（5525、5525+1、5525+2）。${TOUR.totalShows} 场每一场的完整曲目，整理自歌迷逐场整理的《五月天 5525 巡演逐日歌单》（场记来自 PTT MayDay 板、Mayday.Blue、微博上的现场记录和官方公布的歌单），按演唱会上的先后分成主歌单、点歌、嘉宾、收尾和一安到五安；票根翻开以后点「场次信息」，能看到这一场从头到尾唱了什么。开场嘉宾唱的是他们自己的歌，不算进五月天的歌单。哪一场唱了什么以现场为准；如果发现歌单有误，或者你记得某一场现场唱了什么，欢迎告诉做这个页面的人。</p>
        <p>报告每一页抬头旁边都配了一首歌，点一下歌名，会翻出一张寄语卡；卡片上的话都是自己写的，只借了歌名和专辑名，不引用歌词。选对场次的话，结尾还会多一颗隐藏彩蛋——里面是什么，这里就不剧透了。</p>
        <p>${musicNote()}天上的球下面的音符按钮可以关掉；关掉只管这一次，下次打开页面默认还是会放。背景音乐一直循环，不会因为从头再填一遍而重头。</p>
        <p>老头球盲盒的六个球是照着官方周边的照片画的：一口气抽出六个球，一共可以抽三次，最后自己挑一组留下（不挑就当是最后一组）。抽取概率是自己定的：隐藏款菜头粿 3%、稀有款阿信球 9%、其余四款各 22%，和官方实际的配比没有关系。</p>
        <p>票根背面和任意门里的海报，是每一站官方公布过的演出海报，按城市和场馆对应到每一场，版权归原作者；门里的寄语是自己写的。歌单唱片行上，每张唱片用的是这首歌自己的封面：优先是它自己的单曲封面，其次是官方 MV 的画面，都没有的才用所属专辑的封面；翻唱的歌用原唱那一张，没有正式发行的新歌用和五月天合唱的嘉宾的照片。点开一张唱片，封套会翻开，里面有这首歌的资料、一句代表歌词和一张彩蛋便签，彩蛋的每一条都和这首歌有关。歌词片段版权归原作者所有，这里只作非商业的歌迷分享引用。</p>
        <p>作者 ${authorLockup()}</p>
        <p>如果发现日期有误，欢迎告诉做这个页面的人。</p>
      </div>`);
  }

  /* ---------- 操作 ---------- */

  function reset() {
    state.nickname = "";
    state.message = "";
    state.stamp = "";
    state.selected.clear();
    state.answers = {};
    state.qIndex = 0;
    state.report = null;
    state.eraYear = null;
    state.glow = 60;
    state.stickColor = DEFAULT_STICK_COLOR;
    state.doorShowId = null;
    state.doorRolls = 0;
    state.setlist = [];
    state.bbDraws = [];
    state.bbLive = null;
    state.bbPick = 0;
    state.encore = 0;
    viewIntro();
  }

  const ACTIONS = {
    start: viewShows,
    "back-intro": viewIntro,
    "toggle-show": (el, e) => {
      const id = el.dataset.show;
      if (state.selected.has(id)) {
        state.selected.delete(id);
      } else {
        state.selected.add(id);
      }
      syncStop(el.closest(".stop"));
      e.sfx = state.selected.has(id) ? sfx.select : sfx.deselect;
    },
    "pick-all": (el, e) => {
      const stopEl = el.closest(".stop");
      const stop = STOPS.find((item) => item.id === stopEl.dataset.id);
      const ids = stop.shows.map((show) => show.id);
      const all = ids.every((id) => state.selected.has(id));
      ids.forEach((id) => {
        if (all) {
          state.selected.delete(id);
        } else {
          state.selected.add(id);
        }
      });
      syncStop(stopEl);
      e.sfx = all ? sfx.deselect : sfx.select;
    },
    "clear-picks": () => {
      state.selected.clear();
      app.querySelectorAll(".stop").forEach(syncStop);
    },
    "filter-year": (el) => {
      state.year = el.dataset.year;
      app.querySelectorAll(".year").forEach((tab) => {
        const on = tab.dataset.year === state.year;
        tab.classList.toggle("is-on", on);
        tab.setAttribute("aria-pressed", String(on));
      });
      const stops = document.getElementById("stops");
      if (stops) stops.innerHTML = stopsHtml();
      app.querySelectorAll(".stop").forEach(syncStop);
    },
    "to-quiz": viewQuiz,
    "quiz-back": (el, e) => {
      if (state.busy) {
        e.sfxOff = true;
        return;
      }
      if (state.qIndex === 0) {
        viewShows();
      } else {
        clearTimers();
        state.qIndex -= 1;
        renderQuestion(true);
      }
    },
    answer: (el, e) => {
      if (state.busy) {
        e.sfxOff = true;
        return;
      }
      const q = QUESTIONS[state.qIndex];
      state.answers[q.id] = el.dataset.option;
      el.parentElement.querySelectorAll(".opt").forEach((opt) => {
        opt.setAttribute("aria-pressed", String(opt === el));
      });
      state.busy = true;
      setTimeout(() => {
        state.busy = false;
        nextQuestion();
      }, reduceMotion ? 60 : 280);
    },
    "timeline-ok": (el, e) => {
      e.sfxOff = true;
      if (state.busy) return;
      const q = QUESTIONS[state.qIndex];
      const range = document.getElementById("tl-range");
      if (!range) return;
      const year = Number(range.value);
      state.eraYear = year;
      state.answers[q.id] = q.ranges.filter((item) => year >= item.from).pop().id;
      // 出发：时光机抖一下，一道白光闪过去，再进下一题
      const box = document.getElementById("tm");
      if (reduceMotion || !box) {
        sfx.whoosh();
        haptic(10);
        nextQuestion();
        return;
      }
      state.busy = true;
      box.classList.add("is-launch");
      sfx.launch();
      haptic([0, 30, 40, 30]);
      const flash = document.createElement("i");
      flash.className = "tm-flash is-on";
      document.body.appendChild(flash);
      later(() => {
        flash.remove();
        state.busy = false;
        nextQuestion();
      }, 640);
    },
    "tm-step": (el, e) => jumpTimeMachine(Number(el.dataset.step), e),
    "tm-year": (el, e) => jumpTimeMachine(0, e, Number(el.dataset.year)),
    "glow-ok": () => {
      state.glow = Number(document.getElementById("glow-range").value);
      nextQuestion();
    },
    "stick-color": (el) => {
      state.stickColor = el.dataset.color;
      app.querySelectorAll(".color-dot").forEach((dot) => {
        dot.classList.toggle("is-on", dot === el);
        dot.setAttribute("aria-pressed", String(dot === el));
      });
      const stick = app.querySelector(".glow-stick");
      if (!stick) return;
      stick.style.setProperty("--hue", `${stickColor().hue}deg`);
      const img = stick.querySelector("img");
      if (img) img.src = stickSrc(state.stickColor);
    },
    "door-open": (el, e) => {
      e.sfxOff = true; // 把手自己有声
      turnAndOpen();
    },
    "door-card": () => {
      const show = SHOWS.find((item) => item.id === state.doorShowId);
      if (show) openDoorCard(show);
    },
    // 大卡片上的两个按钮：先把卡片收起来，再照原来的走
    "door-again": () => {
      closeModal();
      rollDoor();
    },
    "bb-reset": (el, e) => drawBlindbox(e),
    // 抽过几组以后，点一个小胶囊就留下那一组
    "bb-pick": (el, e) => {
      e.sfxOff = true; // 出声的是 sayBlindResult
      if (state.bbLive) return;
      const pick = Number(el.dataset.pick);
      if (!state.bbDraws[pick]) return;
      state.bbPick = pick;
      syncBlindbox();
      sayBlindResult(state.bbDraws[pick]);
    },
    // 把贴上去的照片取掉，换回纸飞机
    "stamp-remove": () => {
      state.stamp = "";
      const slot = document.querySelector(".stamp-slot");
      if (slot) slot.outerHTML = stampMarkup();
    },
    "page-note": (el) => openPageNote(el.dataset.key),
    "stub-flip": (el) => {
      const flip = el.classList.toggle("is-flipped");
      el.setAttribute("aria-pressed", String(flip));
      // 海报底下那个"场次信息"跟着出来；票根翻回去的时候它也收回去（键盘也够不到）
      const slot = el.closest(".stub-slot");
      const more = slot ? slot.querySelector(".stub-more") : null;
      if (slot) slot.classList.toggle("is-flipped", flip);
      if (more) {
        more.tabIndex = flip ? 0 : -1;
        more.setAttribute("aria-hidden", String(!flip));
      }
      const wall = el.closest(".stub-wall");
      if (wall) wall.classList.toggle("has-flip", Boolean(wall.querySelector(".stub.is-flipped")));
      // 翻过来的时候才加载海报：每张票根对应自己那一场的海报
      const img = el.querySelector(".stub-poster");
      if (flip && img && !img.getAttribute("src")) img.src = img.dataset.src;
    },
    "door-ok": (el, e) => {
      closeModal();
      if (state.doorShowId) nextQuestion();
      else e.sfxOff = true;
    },
    "toggle-song": (el, e) => {
      const q = QUESTIONS[state.qIndex];
      const id = el.dataset.option;
      const at = state.setlist.indexOf(id);
      if (at !== -1) {
        state.setlist.splice(at, 1);
        e.sfx = sfx.deselect;
      } else if (state.setlist.length < q.max) {
        state.setlist.push(id);
        e.sfx = sfx.select;
      } else {
        // 已经选满了：这一下没选上
        e.sfxOff = true;
      }
      syncSetlist();
    },
    "bb-draw": (el, e) => drawBlindbox(e),
    "blindbox-ok": (el, e) => {
      if (state.bbDraws.length && !state.bbLive) nextQuestion();
      else e.sfxOff = true;
    },
    "setlist-ok": nextQuestion,
    generate,
    "next-card": (el) => {
      // 这一页后面跟着的是下一页的吸附点，再后面才是下一页
      const after = el.closest(".rcard").nextElementSibling;
      const next = after && (after.classList.contains("rcard") ? after : after.nextElementSibling);
      if (!next) return;
      // 按这一页没变形时的位置卷（变了形以后 scrollIntoView 卷不到头）；自己一帧一帧地卷，折叠的角度跟着每一帧走
      glideTo(pageOffsetTop(next));
    },
    "stub-setlist": (el) => openSetlist(Number(el.dataset.no)),
    "stub-prev": (el) => slideStubs(el, -1),
    "stub-next": (el) => slideStubs(el, 1),
    "scratch-all": (el, e) => {
      e.sfxOff = true; // 出声的是 revealScratch
      const scratch = el.closest(".rcard").querySelector(".scratch");
      if (scratch) revealScratch(scratch);
    },
    // 点一下就把荧光棒点亮：先一下一下地蓄力（光晕一跳一跳、棒子在抖、观众等得着急），再"啪"地亮到头，
    // 闪光、光环、光线、火花一起出来，全场观众的荧光棒跟着亮起来，安可彩蛋弹出来
    encore: (el, e) => {
      e.sfxOff = true; // 蓄力和亮起来的声音在下面
      const box = document.getElementById("encore");
      if (!box || box.dataset.lit) return;
      const text = document.getElementById("encore-text");
      const meter = document.getElementById("encore-meter");
      const set = (value) => {
        box.style.setProperty("--glow", value.toFixed(3));
        state.encore = Math.round(value * 100);
        if (meter) meter.style.width = `${state.encore}%`;
      };
      const lit = () => {
        delete box.dataset.phase;
        set(1);
        box.dataset.lit = "1";
        if (text) text.textContent = "点亮了，全场都亮了";
        document.body.classList.add("party");
        sfx.burst();
        haptic([40, 30, 120]);
        boomEncore(box);
        // 等闪光和光环放完，便签再弹出来
        later(() => {
          const trivia = document.getElementById("trivia");
          if (trivia && box.isConnected) trivia.hidden = false;
        }, reduceMotion ? 0 : 600);
      };
      if (reduceMotion) {
        lit();
        return;
      }
      box.dataset.phase = "charge";
      sfx.charge();
      haptic(20);
      if (text) text.textContent = "全场暗了，都在等你的这一下";
      // 光晕的亮度：三下蓄力（一下比一下强），停半拍，然后冲到头。蓄力 1.2 秒（声音也是这么长）
      const keys = [[0, 0], [0.2, 0.16], [0.34, 0.07], [0.5, 0.3], [0.63, 0.14], [0.78, 0.52], [0.88, 0.34], [1, 1]];
      // 蓄力的那三下，光晕跳一下手上也震一下（安卓）
      [240, 600, 936].forEach((ms) => later(() => haptic(30), ms));
      const start = performance.now();
      const duration = 1200;
      const tick = (now) => {
        if (!box.isConnected) return;
        const t = Math.min(1, (now - start) / duration);
        let glow = 1;
        for (let i = 1; i < keys.length; i++) {
          if (t <= keys[i][0]) {
            const [t0, v0] = keys[i - 1];
            const [t1, v1] = keys[i];
            glow = v0 + ((t - t0) / (t1 - t0)) * (v1 - v0);
            break;
          }
        }
        set(glow);
        if (t >= 1) {
          lit();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    // 隐藏彩蛋：敲一下就行。点下去蛋先猛摇、裂纹一道接一道、里面透出光、鼓起来（BD_CHARGE_MS 毫秒），然后"砰"地炸开：
    // 一团白光、两圈冲击波、一道光柱、碎壳和彩纸四处崩，蛋糕从底下弹上来。
    // 这时才把寄语拿出来（敲开之前页面上不写里面是什么；里面是什么，寄语里自己会说，标题不再重复）
    "bday-hit": (el, e) => {
      e.sfxOff = true; // 敲和炸的声音在下面
      const stage = el.closest(".bday-stage");
      if (!stage || stage.classList.contains("is-smashed") || stage.classList.contains("is-charging")) return;
      sfx.crack(1);
      haptic(26);
      stage.setAttribute("aria-label", "彩蛋裂开了");
      const smash = () => {
        if (!stage.isConnected) return;
        // is-charging 留着不摘：裂纹那几道靠它保持画完的样子，再跟着 is-smashed 的规则淡掉
        stage.classList.add("is-smashed");
        sfx.crack(3);
        haptic([35, 40, 95]);
        // 等蛋糕弹稳，再揭晓：抬头改成"你敲开的隐藏彩蛋"，前面那句"用力敲开才知道"和标题收起来，寄语拿出来
        later(() => {
          if (!stage.isConnected) return;
          const section = document.getElementById("bday");
          if (section) section.classList.add("is-open");
          // 敲开了：这一页的金边亮起来
          const page = section && section.closest(".paper");
          if (page) page.classList.add("is-golden");
          const eyebrow = document.getElementById("bday-eyebrow");
          if (eyebrow) eyebrow.textContent = "12 月 6 日 · 广州 · 你敲开的隐藏彩蛋";
          const note = document.getElementById("bday-note");
          if (note) note.hidden = false;
          sfx.sparkle();
          haptic([25, 30, 80]);
        }, reduceMotion ? 0 : 1150);
      };
      if (reduceMotion) {
        smash();
        return;
      }
      const tip = document.getElementById("bday-tip");
      if (tip) tip.textContent = "";
      stage.classList.add("is-charging");
      later(smash, BD_CHARGE_MS);
    },
    // 便签上先是围着这份报告写的几句；点一下换成一条冷知识，以后每点一下换一条（长图上画的是当时显示的内容）
    "trivia-next": (el, e) => {
      const box = document.getElementById("trivia");
      const encore = document.getElementById("trivia-encore");
      const fact = document.getElementById("trivia-fact");
      const text = document.getElementById("trivia-fact-text");
      const button = box && box.querySelector(".trivia-next");
      if (!box || !encore || !fact || !text || !state.report) {
        e.sfxOff = true;
        return;
      }
      if (fact.hidden) {
        state.report.triviaShown = true;
        text.textContent = state.report.trivia;
      } else {
        let next = state.report.trivia;
        while (next === state.report.trivia) next = TRIVIA[Math.floor(Math.random() * TRIVIA.length)];
        state.report.trivia = next;
        text.textContent = next;
      }
      encore.hidden = true;
      fact.hidden = false;
      setBtnText(button, "换一条");
      // 便签再弹一下
      box.style.animation = "none";
      void box.offsetWidth;
      box.style.animation = "";
    },
    // 点一下翻开来的唱片：把黑胶从封套里抽出来，再点一下放回去
    "rd-toggle": (el) => {
      const scene = el.closest(".rj-scene");
      if (scene) scene.classList.toggle("is-out");
    },
    // 唱片内页里的彩蛋：换一条
    "egg-next": () => {
      eggIndex += 1;
      paintEgg();
    },
    poster: openPoster,
    edit: viewShows,
    restart: reset,
    about: openAbout,
    "close-modal": () => closeModal(true),
  };

  /** 选中了一个选项（按钮上是按下的状态）：弹一下，像盖了个章 */
  function pickPop(target) {
    if (reduceMotion || !(target instanceof Element)) return;
    const option = target.closest(".opt, .chip, .color-dot");
    if (!option || option.getAttribute("aria-pressed") !== "true") return;
    option.classList.remove("is-picked");
    void option.offsetWidth;
    option.classList.add("is-picked");
    window.setTimeout(() => option.classList.remove("is-picked"), 500);
  }

  document.addEventListener("click", (e) => {
    maybeStartMusic();
    // 弹层开着的时候，点在卡片以外的空白处就收起它（点在卡片、按钮上不算；
    // 「关于」那张纸页自己是整个弹层的正文，纸页里面的空白不算）
    if (e.target instanceof Element && e.target.matches(".modal, .modal-bar, .modal-body:not(.modal-text)")) {
      sfx.shut();
      closeModal(true);
      return;
    }
    const el = e.target instanceof Element ? e.target.closest("[data-action]") : null;
    const action = el && ACTIONS[el.dataset.action];
    if (action) {
      action(el, e);
      // 点了按钮都有一声：操作自己指定了（e.sfx）就用它，不然按 SOUND_OF 查，再不然就轻轻一下；手机上还震一下
      // （操作想要震得重一点就在 e.haptic 里写毫秒数）。e.sfxOff 是"这一下不用出声也不用震"：那些操作在自己的动画里配了别的声音和震动
      if (!e.sfxOff) {
        (e.sfx || sfx[SOUND_OF[el.dataset.action] || "tap"])();
        haptic(e.haptic || 10);
      }
      pickPop(e.target);
    }
  });

  // 点下去的那一下，从手指（鼠标）按着的位置荡开一圈涟漪（样式里的 .ripple）
  const RIPPLE_HOST = ".btn, .chip, .tm-step, .icon-btn, .next, .trivia-next, .stub-more, .bb-mini";
  document.addEventListener("pointerdown", (e) => {
    if (reduceMotion || (e.pointerType === "mouse" && e.button !== 0) || !(e.target instanceof Element)) return;
    const host = e.target.closest(RIPPLE_HOST);
    if (!host || host.disabled) return;
    const box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ripple = document.createElement("i");
    ripple.className = "ripple";
    ripple.style.left = `${e.clientX - box.left}px`;
    ripple.style.top = `${e.clientY - box.top}px`;
    // 涟漪自己 12 像素大，要放大到把整个按钮都盖住
    ripple.style.setProperty("--ripple-to", (Math.max(box.width, box.height) * 2.6 / 12).toFixed(2));
    host.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 700);
  });

  // 选了照片：读进来，裁成正方形贴到明信片上
  app.addEventListener("change", (e) => {
    if (e.target.id === "stamp-file") loadStamp(e.target.files && e.target.files[0]);
  });

  app.addEventListener("input", (e) => {
    const target = e.target;
    if (target.id === "search") {
      state.query = target.value;
      const stops = document.getElementById("stops");
      if (stops) stops.innerHTML = stopsHtml();
    } else if (target.id === "song-search") {
      filterSongs(target.value);
    } else if (target.id === "nickname") {
      state.nickname = target.value;
      // 明信片底下的 FROM 跟着寄件人走；没写就是 WMLS
      const from = document.getElementById("postcard-from");
      if (from) from.textContent = target.value.trim() || "WMLS";
    } else if (target.id === "message") {
      state.message = target.value;
      const counter = document.getElementById("message-count");
      if (counter) counter.textContent = String(target.value.length);
    } else if (target.id === "tl-range") {
      sfx.slide();
      const q = QUESTIONS[state.qIndex];
      const year = Number(target.value);
      // 每滑过一年震一下，滑到有刻度（发过专辑、大事）的那一年震得重一点。
      // iPhone 新系统上拖着震不了：点滑轨（跳到那一年）、点刻度、点两头的 ‹ › 那几下会震
      const prevYear = Number(target.dataset.lastYear);
      target.dataset.lastYear = String(year);
      if (year !== prevYear) haptic(document.querySelector(`.tl-marks i[data-year="${year}"]`) ? [20, 24, 60] : 20);
      syncTimeMachine(q, year, true);
      const noteEl = document.getElementById("tl-note");
      if (noteEl) noteEl.textContent = eraNote(q, year);
    } else if (target.id === "glow-range") {
      sfx.slide();
      const value = Number(target.value);
      // 每滑过 5 格震一下；下面那句话换了（亮度到了另一档）震得重一点，拉到头最重
      const prevBand = Number(target.dataset.lastBand);
      const prevNote = Number(target.dataset.lastNote);
      const noteIndex = GLOW_NOTES.findIndex(([min]) => value >= min);
      target.dataset.lastBand = String(Math.floor(value / 5));
      target.dataset.lastNote = String(noteIndex);
      if (Math.floor(value / 5) !== prevBand) haptic(value === 100 ? [20, 30, 70] : noteIndex !== prevNote ? [18, 20, 44] : 18);
      state.glow = value;
      target.style.setProperty("--fill", `${value}%`);
      const pick = document.getElementById("glow-pick");
      if (pick) pick.style.setProperty("--glow", String(value / 100));
      const num = document.getElementById("glow-num");
      if (num) num.textContent = String(value);
      const note = document.getElementById("glow-note");
      if (note) note.textContent = GLOW_NOTES.find(([min]) => value >= min)[1];
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (document.querySelector(".modal")) sfx.shut();
      closeModal(true);
    }
    // 门洞这种用 role="button" 做的可点区域，用键盘回车或空格也能点
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = e.target instanceof Element ? e.target.closest('[role="button"][data-action]') : null;
    if (!el || /^(BUTTON|A|INPUT|TEXTAREA)$/.test(el.tagName)) return;
    e.preventDefault();
    const action = ACTIONS[el.dataset.action];
    if (action) action(el, e);
  });


  // 票根墙滑动、窗口大小变了：两头的箭头该不该能点
  document.addEventListener(
    "scroll",
    (e) => {
      if (e.target instanceof Element && e.target.classList.contains("stubs")) syncStubNav(e.target);
    },
    true,
  );
  window.addEventListener("resize", () => app.querySelectorAll(".stubs").forEach(syncStubNav));
  // 票根墙的鼠标拖动（2026-12-27 恢复滑动）：触摸屏本来就能滑，这里只补电脑上的按住拖动。
  // 拖过的那一下不当作点票根——不然拖完松手会把票根翻开。
  let stubDrag = null;
  let stubDragMoved = 0;
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const box = e.target instanceof Element ? e.target.closest(".stubs") : null;
      if (!box) return;
      stubDrag = { box, x: e.clientX, left: box.scrollLeft, moved: 0 };
      stubDragMoved = 0;
    },
    { capture: true },
  );
  document.addEventListener(
    "pointermove",
    (e) => {
      if (!stubDrag) return;
      const dx = e.clientX - stubDrag.x;
      stubDrag.moved = Math.max(stubDrag.moved, Math.abs(dx));
      stubDrag.box.scrollLeft = stubDrag.left - dx;
    },
    { capture: true },
  );
  ["pointerup", "pointercancel"].forEach((type) =>
    document.addEventListener(
      type,
      () => {
        stubDragMoved = stubDrag ? stubDrag.moved : 0;
        stubDrag = null;
      },
      { capture: true },
    ),
  );
  document.addEventListener(
    "click",
    (e) => {
      if (stubDragMoved > 8) {
        stubDragMoved = 0;
        if (e.target instanceof Element && e.target.closest(".stubs")) {
          e.stopPropagation();
          e.preventDefault();
        }
      }
    },
    { capture: true },
  );
  // 报告翻页的立体感跟着滚动位置走（一帧只算一次）
  window.addEventListener("scroll", queuePageTilt, { passive: true });
  window.addEventListener("resize", () => {
    measureTilt();
    queuePageTilt();
  });

  /* ---------- 背景音乐 ---------- */

  // 背景音乐是 audio/bgm.mp3（《任意门》5525 现场版，含串场旁白，放在 audio/ 文件夹里，版权归原权利人，只作歌迷的非商业分享）。
  // 这一份网页版事先做过了三件事（做法见 audio/README.txt）：页面那道低通（1200 Hz）直接做进了文件、响度对齐到 -15 LUFS、开头结尾淡入淡出。
  // 把文件拿掉、或者换成别的音频（改名成 bgm.mp3 / bgm.m4a / bgm.ogg / bgm.wav / bgm.flac 都行），页面会自动跟着变；
  // 没有音频文件时，播一段用 Web Audio 现场合成的原创垫乐（四个和弦慢慢轮换，不引用任何歌的旋律）。
  const BGM_FILES = ["audio/bgm.mp3", "audio/bgm.m4a", "audio/bgm.ogg", "audio/bgm.wav", "audio/bgm.flac"];
  // 地址带上版本号：换了文件以后，手机上的浏览器、微信才不会一直放缓存里的旧文件
  const bgmUrl = (file) => `${file}?v=${ASSET_VERSION}`;
  const MUSIC_TOAST_KEY = "md5525.music.toast";
  // 合成垫乐：D 调的四个和弦，每个是几个音的频率（赫兹），一轮 4 × 6 秒
  const PAD_CHORDS = [
    [146.83, 220.0, 329.63, 369.99],
    [123.47, 185.0, 220.0, 293.66],
    [98.0, 146.83, 185.0, 246.94],
    [110.0, 164.81, 220.0, 277.18],
  ];
  const PAD_LENGTH = 6;

  // kind 记录用的是哪一种音乐："file" 放进去的音频文件，"synth" 合成的垫乐，"" 还不知道（说明弹层里要照实写）
  // tried 是"正在放 / 准备放着"的那个音频元素（一进来就造好、先缓冲着，第一次点屏幕直接用它出声）；wired 记的是它有没有接到音量线上；
  // bad 记的是哪几个文件名没有（换下一个名字再试）
  // 每次打开页面默认都放：音符按钮关掉只管这一次，不记到下一次
  const music = { ctx: null, master: null, filter: null, el: null, tried: null, bad: [], tries: {}, wired: false, playing: false, on: false, started: false, synth: false,kind: "", timer: 0, next: 0, step: 0, voices: new Set() };
  const musicBtn = document.createElement("button");

  /** 背景音乐这会儿是不是真的在响（文件在放，或者垫乐在合成） */
  const musicAudible = () => music.synth || Boolean(music.el && !music.el.paused);

  // 隐私模式下 localStorage 会报错，所以都包一层
  const storeGet = (key) => {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  };
  const storeSet = (key, value) => {
    try {
      window.localStorage.setItem(key, value);
    } catch (err) {
      // 存不了就算了
    }
  };

  function initMusic() {
    musicBtn.className = "music-btn";
    musicBtn.type = "button";
    musicBtn.innerHTML = `<span class="ico-on">${icon("note")}</span><span class="ico-off">${icon("noteOff")}</span>`;
    musicBtn.addEventListener("click", () => {
      const on = !music.on;
      // 关的那一下要在声音线还开着的时候响
      if (on) {
        setMusic(true);
        sfx.select();
      } else {
        sfx.deselect();
        setMusic(false);
      }
    });
    document.body.appendChild(musicBtn);
    markMusic(true);
    // 先看一眼 audio/bgm.mp3 在不在（直接双击打开网页时查不了，那就等真的响起来再说）
    window
      .fetch(bgmUrl(BGM_FILES[0]), { method: "HEAD" })
      .then((res) => {
        if (!music.kind) music.kind = res.ok ? "file" : "synth";
      })
      .catch(() => {});
    // 浏览器规定"没点过屏幕不能出声"。点一下由下面那个总的 click 监听接住；按键盘、手指松开（比如拖完滑块）也各接一个，响起来以后就不再听
    ["keydown", "touchend"].forEach((type) => {
      const listener = () => {
        maybeStartMusic();
        if (musicAudible()) document.removeEventListener(type, listener, true);
      };
      document.addEventListener(type, listener, true);
    });
    // 切去别的程序、锁屏再回来，有时会被系统停掉：页面重新露面的时候接着放（音符按钮关掉的不算）
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || !music.on || music.synth || !music.el) return;
      if (music.el.paused) music.el.play().catch(() => {});
    });
    // 一进来就让音乐循环转起来
    autoplayMusic();
    // 整曲缓冲的时机（v107 提前）：文件已经减半（128k、5.8MB），首屏真正要下的图很少，
    // 所以 load 之后 1.5 秒、最迟 3 秒就开始整曲缓冲——第一次访问的人点屏幕时音乐多半已经在缓存里了。
    // 雪碧图的预取排在这之后（prefetchSprites 在 startBgmBuffering 里叫）。
    const startBgmBuffering = () => {
      const el = music.tried;
      const blocked = !el || music.playing || music.kind === "synth" || music.bad[0];
      if (!blocked) {
        try {
          el.preload = "auto";
          el.load();
        } catch (err) { /* 元素出问题就算了，播放那边的逻辑会兜底 */ }
      }
      // 不管音乐缓冲有没有真的开始，雪碧图都在 2 秒后跟上（音乐优先，封面随后）
      window.setTimeout(prefetchSprites, 2000);
    };
    let bgmBufferFired = false;
    const fireBgmBuffering = () => {
      if (bgmBufferFired) return;
      bgmBufferFired = true;
      window.setTimeout(startBgmBuffering, 1500);
    };
    if (document.readyState === "complete") fireBgmBuffering();
    else {
      window.addEventListener("load", fireBgmBuffering, { once: true });
      window.setTimeout(fireBgmBuffering, 3000);
    }
  }

  /** 首屏空闲时把封面雪碧图预取下来（5 张共 1MB）：答题途中顺手就下完了，翻到唱片墙/点歌页时封面直接从缓存出 */
  function prefetchSprites() {
    if (!(window.WALL_SPRITES && WALL_SPRITES.atlases)) return;
    WALL_SPRITES.atlases.forEach((a) => {
      const img = new Image();
      img.src = imgSrc(a.src);
    });
  }

  /** 造一个放背景音乐的音频元素：循环、预先缓冲。文件真的响起来了（playing）才认下它；文件不存在就换下一个名字再试 */
  function makeBgm(index) {
    const el = new Audio(bgmUrl(BGM_FILES[index]));
    el.loop = true;
    // 只先拿到文件信息，不整曲缓冲：8.7MB 的 mp3 一上来就和一百多张图抢带宽，手机上页面会很卡。
    // 真正开始整曲缓冲的时机在 initMusic 里（整页加载完、或者最多等几秒）；用户先点了屏幕就直接播（play() 自己会边下边放）
    el.preload = "metadata";
    el.volume = 1;
    el.addEventListener("playing", () => settleBgm(el), { once: true });
    el.addEventListener("error", () => {
      // 这条网络时不时被重置一下，第一次访问、图片还在抢带宽的时候尤其容易报错：
      // 先别判死刑（判了就整场只剩合成的垫乐），同一个文件隔一会儿再试两次，都失败才认输换下一个
      if (music.tried === el) music.tried = null;
      if (music.el === el) {
        // 正在响的这个元素坏了（播放中途断网）：清掉它，走下面的重试
        music.el = null;
        music.playing = false;
      } else if (music.tried) {
        return; // 已经有别的元素顶上了，这个废弃的报错不用管
      }
      const tries = (music.tries[index] = (music.tries[index] || 0) + 1);
      if (tries < 3) {
        window.setTimeout(() => {
          if (music.playing && music.el) return; // 用户已经听到声音了，别再折腾
          openBgm(index); // openBgm 会造一个新的元素接着试（次数已经记下）
        }, 1500);
        return;
      }
      music.bad[index] = true;
      if (music.playing && music.el === null) openBgm(index + 1);
    }, { once: true });
    return el;
  }

  /**
   * 一进来就让音乐准备好。浏览器规定"没点过屏幕不能出声"，所以分两步：
   *   1. 先试着直接出声——有的浏览器是允许的（比如以前在这个网址上点过屏幕的 Chrome），那就直接响；
   *   2. 被拦下的（大多数浏览器，手机上都属于这一种），这一个元素留着：文件照样先缓冲好，
   *      等用户第一次点屏幕的时候（见 openBgm）立刻出声，不用再等加载
   */
  function autoplayMusic() {
    if (music.started) return;
    let el;
    try {
      el = makeBgm(0);
    } catch (err) {
      return;
    }
    music.tried = el;
    const attempt = el.play();
    if (!attempt || typeof attempt.then !== "function") return;
    attempt.then(
      () => {
        // 浏览器让直接出声：认下这个元素，当作已经在放了（用户已经先点过屏幕的话，openBgm 接手了，这里不动）
        if (music.started) return;
        if (music.tried === el) music.tried = null;
        music.playing = true;
        music.on = true;
        settleBgm(el);
        markMusic(true);
        musicToast();
      },
      () => {
        if (music.tried !== el) return;
        // 有的浏览器放行静音的自动播放：那就先静音循环转着，等第一次点屏幕解除静音；
        // 不放行的也没关系，元素留着，文件照样缓冲
        el.muted = true;
        el.play().catch(() => {});
      },
    );
  }

  /** 说明弹层里关于背景音乐的那一句：放的是哪一种就照实写哪一种 */
  function musicNote() {
    if (music.kind === "file") {
      return "背景音乐是《任意门》（5525 巡回演唱会现场版，含串场旁白）的录音，版权归原权利人所有，这里只作为歌迷之间的非商业分享，不作任何盈利用途；如有不妥请联系删除。";
    }
    return "背景音乐是用浏览器现场合成的原创垫乐，不引用任何歌的旋律。";
  }

  function markMusic(on) {
    musicBtn.setAttribute("aria-pressed", String(on));
    const label = on ? "关掉声音（背景音乐和操作音效）" : "打开声音（背景音乐和操作音效）";
    musicBtn.setAttribute("aria-label", label);
    musicBtn.title = label;
  }

  /** 第一次点屏幕的时候出声：一进来已经试着自动放了（见 autoplayMusic），这里只是接上音量线、把静音转着的那个放开 */
  function maybeStartMusic() {
    if (music.started) return;
    music.started = true;
    setMusic(true);
  }

  function setMusic(on) {
    music.on = on;
    markMusic(on);
    try {
      if (on) {
        if (!music.ctx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          music.ctx = new Ctx();
          music.master = music.ctx.createGain();
          music.master.gain.value = 0;
          music.filter = music.ctx.createBiquadFilter();
          // 这道低通只给合成的垫乐用；网页版的 bgm 文件里已经事先做过低通了
          music.filter.type = "lowpass";
          music.filter.frequency.value = 1200;
          music.filter.Q.value = 0.4;
          music.filter.connect(music.master);
          music.master.connect(music.ctx.destination);
        }
        music.ctx.resume();
        if (!music.playing) {
          music.playing = true;
          fadeMusic(1, 1.6);
          openBgm();
          musicToast();
        } else if (music.el) {
          // 一进来就自己响起来的那个：接到音量线上（淡入淡出才管得到它），接着放。
          // 它已经在响，第一次接线的时候音量直接给满，不然会先哑一下再淡回来
          const wasWired = music.wired;
          wireBgm(music.el);
          if (music.wired && !wasWired) music.master.gain.value = 1;
          else fadeMusic(1, 1.6);
          music.el.play().catch(() => retryMusic());
        } else if (music.kind === "synth") {
          fadeMusic(1, 1.6);
          startSynth();
        } else {
          // 文件还没认下来（上一次播放被浏览器拦了）：再试一次文件
          openBgm();
        }
      } else {
        fadeMusic(0, 0.5);
        // 声音淡下去以后再真的停掉
        window.setTimeout(() => {
          if (music.on) return;
          if (music.el) music.el.pause();
          stopSynth();
        }, 600);
      }
    } catch (err) {
      // 放不出来就算了，页面照常用
    }
  }

  /** 浏览器没把刚才那一下当成用户点的（极少见）：下一次点屏幕的时候再试一次 */
  function retryMusic() {
    if (music.on) music.started = false;
  }

  /**
   * 让背景音乐出声（现在是在用户点了屏幕以后）。一进来就准备好的那个元素直接拿来用，上一次被浏览器拦下的也接着用，不重复造。
   * 按顺序找 audio/bgm.*：哪个文件在就循环播它；都没有（或者放不了）就用合成的垫乐
   */
  function openBgm(index = 0) {
    if (index >= BGM_FILES.length) {
      music.kind = "synth";
      if (music.playing && music.el === null) startSynth();
      return;
    }
    // 这个文件名已经确认没有：换下一个
    if (music.bad[index]) {
      openBgm(index + 1);
      return;
    }
    if (!music.tried) {
      try {
        music.tried = makeBgm(index);
      } catch (err) {
        music.bad[index] = true;
        openBgm(index + 1);
        return;
      }
    }
    const el = music.tried;
    // 解除静音（现在可以出声了）
    el.muted = false;
    if (el.paused) {
      // 文件不存在时 play() 也会被拒绝，那个情况交给 makeBgm 里的 error 处理
      el.play().catch(() => retryMusic());
    } else {
      // 已经在静音转着的那个不会再触发 playing，直接认下
      settleBgm(el);
    }
  }

  /** 认下这一个音频元素：接到和合成垫乐同一条音量线上（这样开关只要管一个地方），垫乐停掉 */
  function settleBgm(el) {
    if (music.tried === el) music.tried = null;
    music.el = el;
    music.kind = "file";
    wireBgm(el);
    stopSynth();
    // 手机通知栏、锁屏上显示歌名
    try {
      if (navigator.mediaSession && window.MediaMetadata) {
        navigator.mediaSession.metadata = new window.MediaMetadata({ title: "任意门（5525 现场版）", artist: "五月天" });
      }
    } catch (err) {
      // 不支持就算了
    }
  }

  /**
   * 把音频元素接到音量线上（淡入淡出、大的声音来的时候让路，都靠它）；一个元素只能接一次。
   * iPhone / iPad 故意不接，让 audio 自己响：iOS 上侧边静音键只静掉走 Web Audio 的声音，audio 元素自己放出来的不受影响，
   * 不然静音键开着的 iPhone 上背景音乐就一直没声。代价是 iPhone 上背景音乐没有淡入淡出、也不会让路。
   * 网页版文件里已经做过低通了，这里只接音量
   */
  function wireBgm(el) {
    if (isIOS || !music.ctx || music.wired) return;
    try {
      music.ctx.createMediaElementSource(el).connect(music.master);
      music.wired = true;
    } catch (err) {
      // 接不上的话，就让 audio 自己响
    }
  }

  function fadeMusic(to, seconds) {
    if (!music.ctx || !music.master) return;
    const gain = music.master.gain;
    const now = music.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(to, now + seconds);
  }

  /** 合成的垫乐：每个音用两排略微错开音高的三角波，过一道低通滤波；和弦换到一半时有一声很轻的高音，像星星闪一下 */
  function startSynth() {
    if (!music.ctx || music.synth) return;
    music.synth = true;
    music.next = music.ctx.currentTime + 0.15;
    music.step = 0;
    const tick = () => {
      const until = music.ctx.currentTime + 3;
      while (music.next < until) {
        const chord = PAD_CHORDS[music.step % PAD_CHORDS.length];
        const at = music.next;
        chord.forEach((hz, i) => {
          [-6, 6].forEach((cents) => padTone(hz, at, cents, 0.05 - i * 0.007));
        });
        bellTone(chord[chord.length - 1] * 4, at + PAD_LENGTH / 2);
        music.next += PAD_LENGTH;
        music.step += 1;
      }
    };
    tick();
    music.timer = window.setInterval(tick, 1500);
  }

  function padTone(hz, at, cents, level) {
    const ctx = music.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = hz;
    osc.detune.value = cents;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + 2.2);
    gain.gain.setValueAtTime(level, at + PAD_LENGTH - 0.5);
    gain.gain.linearRampToValueAtTime(0, at + PAD_LENGTH + 1.8);
    osc.connect(gain);
    gain.connect(music.filter);
    osc.start(at);
    osc.stop(at + PAD_LENGTH + 2);
    music.voices.add(osc);
    osc.addEventListener("ended", () => {
      music.voices.delete(osc);
      osc.disconnect();
      gain.disconnect();
    });
  }

  function bellTone(hz, at) {
    const ctx = music.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.028, at + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 3.4);
    osc.connect(gain);
    gain.connect(music.master);
    osc.start(at);
    osc.stop(at + 3.5);
    music.voices.add(osc);
    osc.addEventListener("ended", () => {
      music.voices.delete(osc);
      osc.disconnect();
      gain.disconnect();
    });
  }

  function stopSynth() {
    if (!music.synth) return;
    music.synth = false;
    window.clearInterval(music.timer);
    music.voices.forEach((osc) => {
      try {
        osc.stop();
      } catch (err) {
        // 已经停了
      }
    });
    music.voices.clear();
  }

  /** 第一次响起来的时候提醒一下：音符按钮能关掉（每台设备只提醒一次） */
  function musicToast() {
    if (storeGet(MUSIC_TOAST_KEY)) return;
    storeSet(MUSIC_TOAST_KEY, "1");
    const toast = document.createElement("p");
    toast.className = "music-toast";
    toast.textContent = "♪ 声音已打开：背景音乐和操作音效";
    document.body.appendChild(toast);
    window.setTimeout(() => toast.remove(), 3600);
  }

  /* ---------- 操作音效 + 震动 ---------- */

  // 点按钮、选场次、开门、敲蛋……每一下都配一个很短的声音，全部是用 Web Audio 现场合成的（合成器在 js/sfx.js），不带任何录音。
  // 声音走右上角那个音符按钮：关了就不出声；页面刚打开、还没点过屏幕的时候也不出声（浏览器不允许）。
  let sfxBox = null;

  /** 放一个声音。合成器挂在背景音乐那条音频线上（线换了就换一台）；大的那几个声音放的时候，背景音乐让一下路，它们才听得清 */
  function play(name, arg) {
    if (!music.on || !music.ctx || music.ctx.state === "closed") return;
    if (music.ctx.state === "suspended") music.ctx.resume().catch(() => {});
    if (!sfxBox || sfxBox.ctx !== music.ctx) sfxBox = SfxKit.create(music.ctx);
    if (sfxBox.play(name, arg)) duckMusic();
  }

  /** 大的声音来的时候，背景音乐往下让一半（0.4 秒），再慢慢回来 */
  function duckMusic() {
    if (!music.ctx || !music.master || !music.on || !music.playing) return;
    const gain = music.master.gain;
    const now = music.ctx.currentTime;
    const from = Math.min(Math.max(gain.value, 0), 1);
    if (from < 0.05) return; // 本来就没在响
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(from, now);
    gain.linearRampToValueAtTime(from * 0.5, now + 0.05);
    gain.setValueAtTime(from * 0.5, now + 0.4);
    gain.linearRampToValueAtTime(1, now + 1.1);
  }

  const sfx = {
    // 普通按钮
    tap: () => play("tap"),
    // 选中 / 取消
    select: () => play("select"),
    deselect: () => play("deselect"),
    // 翻到下一页 / 换一张纸：一阵风
    whoosh: () => play("whoosh"),
    // 卡片翻面：短促的一声沙
    flip: () => play("flip"),
    // 机械的一下（把手按下去）
    click: () => play("click"),
    // 中途松手，把手弹回去
    spring: () => play("spring"),
    // 锁舌弹开
    knock: () => play("knock"),
    // 门板一路转过去（门开多久，声音就拖多久）
    door: (ms) => play("door", ms),
    // 停在这一天：一串往上亮的音
    sparkle: () => play("sparkle"),
    // 抽到了不起的东西
    win: () => play("win"),
    // 弹出一张卡
    pop: () => play("pop"),
    // 收起来
    shut: () => play("shut"),
    // 敲蛋：手指点下去那一下（轻）；彩蛋炸开时传 3（重，蛋壳整个裂开）
    crack: (n) => play("crack", n),
    // 贴照片：快门
    photo: () => play("photo"),
    // 摇盲盒
    shake: () => play("shake"),
    // 荧光棒蓄力 → 啪地亮到头
    charge: () => play("charge"),
    burst: () => play("burst"),
    // 时光机出发
    launch: () => play("launch"),
    // 滑条 / 一步步调年份：很轻的一下（连着拖的时候不用每一格都响）
    slide: () => play("slide"),
  };

  /* ---------- 震动 ---------- */

  // 手机上震一下。分两种手机：
  //   安卓这些有 navigator.vibrate 的：按 pattern 震（毫秒数，或者 [震, 停, 震, …]），想多明显就写多长。
  //   iPhone 的 Safari 不开放这个接口，系统只肯在一种时候震：手指真的点到"开关"（<input type="checkbox" switch>）、
  //   或者点到包着它的 label 的那一下，而且只有一种轻重，长短由系统定。
  //   iOS 17.4 ~ 26.4 还认程序替用户点一下开关；iOS 26.5（2026 年 5 月）起只认手指那一下，程序点的等于没点。
  //   所以 iPhone 上每个能点的东西里面都铺一层看不见的开关标签（hapticize）：手指点到哪，哪就震，震的时机是手指按下去又松开的那一下。
  //   晚一步才发生的事（门停下来、彩蛋炸开、荧光棒亮起来）在新系统上震不出来；老系统上下面这个 haptic() 还会替用户补一下。
  //   手指拖着走的时候（拖滑块）同样震不出来。所以滑轨上另外铺了两段能点的（wireRangeTaps）：点在滑轨哪里就跳到哪里，那一下震。
  //   抽盲盒时球落进格子、荧光棒亮起来这些"晚一步"的震动，这儿照旧喊：能震的设备都震，新系统的 iPhone 震不出来。
  //   另外手机得打开：设置 → 声音与触感 → 系统触感。
  const canVibrate = typeof navigator.vibrate === "function";
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  // 铺开关标签：只在没有 navigator.vibrate 的 iPhone / iPad 上做（电脑、安卓不多这一层）
  const hapticTapMode = !canVibrate && isIOS;
  // 能点的东西：带 data-action 的按钮和区域、唱片墙的唱片（data-book）、右上角的音符按钮、任意门的把手。
  // 里面套着别的表单控件（输入框、画布、链接）的不铺，免得把那些东西挡住
  const TAP_HOST = "[data-action], [data-book], .music-btn, .pd-knob-btn";
  const TAP_BLOCK = "input, select, textarea, canvas, a, [contenteditable], [data-no-haptic]";

  /** 造一层开关标签：<label> 铺满整个按钮，里面藏一个 1 像素的开关。手指点到 label 上，浏览器替它点一下开关，系统就震了 */
  function makeHapticTap() {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.className = "haptic-switch";
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    const label = document.createElement("label");
    label.className = "haptic-tap";
    label.setAttribute("aria-hidden", "true");
    label.appendChild(input);
    return label;
  }

  /** 这个元素自己能不能当铺标签的基准（absolute 的标签靠它定位）。
   *  只认一直都在的：position 不是 static、3D 透视、滤镜、布局隔离。
   *  transform 和 will-change 不算——它们常常只是一下的（进场时挪一下位置、悬停时抬起来），等它没了，
   *  标签就改挂到外层去，铺到整张卡片上，把别的东西挡住（第六轮就是这么把刮刮卡挡住的） */
  function isLayoutAnchor(style) {
    if (style.position !== "static") return true;
    return (
      (style.perspective && style.perspective !== "none") ||
      (style.filter && style.filter !== "none") ||
      (style.backdropFilter && style.backdropFilter !== "none") ||
      /layout|paint|strict|content/.test(style.contain || "") ||
      Boolean(style.containerType && style.containerType !== "normal")
    );
  }

  /** 给 root（它自己，或者它里面刚出现的）能点的东西铺上开关标签。铺过的（第一个子元素已经是标签）不重复铺 */
  function hapticize(root) {
    if (!hapticTapMode || !root || root.nodeType !== 1) return;
    const hosts = [];
    if (root.matches(TAP_HOST)) hosts.push(root);
    if (root.querySelector) hosts.push(...root.querySelectorAll(TAP_HOST));
    const todo = hosts.filter((host) => {
      const done = host.firstElementChild && host.firstElementChild.classList.contains("haptic-tap");
      return !done && !host.closest("[data-no-haptic]") && !host.querySelector(TAP_BLOCK);
    });
    if (!todo.length) return;
    // 先把要量的都量完（读一次样式），再一起往里放、改 position：布局只重算一次
    const loose = todo.filter((host) => !isLayoutAnchor(getComputedStyle(host)));
    for (const host of todo) host.prepend(makeHapticTap());
    for (const host of loose) host.style.position = "relative";
  }

  /**
   * 滑块（时光机的年份、荧光棒的亮度）在 iPhone 上拖着震不了，那就让人"点"：
   * 滑轨上铺两段开关标签，手柄旁边留个口子（照样捏得住手柄拖）。手指按在滑轨的哪里，值就跳到哪里，按着左右拖也跟着走；
   * 点到标签的那一下系统就震。两段的位置、宽度由 syncRangeTaps 量出来写进行内样式
   */
  function wireRangeTaps(root) {
    if (!hapticTapMode || !root || root.nodeType !== 1) return;
    const inputs = [];
    if (root.matches('.range-wrap input[type="range"]')) inputs.push(root);
    if (root.querySelectorAll) inputs.push(...root.querySelectorAll('.range-wrap input[type="range"]'));
    for (const input of inputs) {
      if (input.dataset.rangeTaps) continue;
      input.dataset.rangeTaps = "1";
      ["is-left", "is-right"].forEach((side) => {
        const label = makeHapticTap();
        label.classList.add("range-tap", side);
        label.dataset.range = input.id;
        input.parentElement.appendChild(label);
      });
      // 刚画出来、转屏、字变大变小：滑轨的宽窄变了，重新量
      if (window.ResizeObserver) new ResizeObserver(syncRangeTaps).observe(input);
    }
    syncRangeTaps();
  }

  const RANGE_THUMB = 16; // 手柄的宽（样式里 input[type="range"]::-webkit-slider-thumb）
  const RANGE_HOLE = 27; // 手柄旁边留多宽的口子给手指捏

  function syncRangeTaps() {
    if (!hapticTapMode) return;
    app.querySelectorAll(".range-tap").forEach((zone) => {
      const input = document.getElementById(zone.dataset.range);
      if (!input || !input.isConnected) return;
      const rect = input.getBoundingClientRect();
      const wrap = zone.parentElement.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = (Number(input.value) - Number(input.min)) / Math.max(1, Number(input.max) - Number(input.min));
      const center = RANGE_THUMB / 2 + ratio * (rect.width - RANGE_THUMB);
      zone.style.top = `${(rect.top - wrap.top - 4).toFixed(1)}px`;
      zone.style.height = `${(rect.height + 8).toFixed(1)}px`;
      if (zone.classList.contains("is-left")) {
        zone.style.left = "0px";
        zone.style.width = `${Math.max(0, center - RANGE_HOLE).toFixed(1)}px`;
      } else {
        const left = center + RANGE_HOLE;
        zone.style.left = `${left.toFixed(1)}px`;
        zone.style.width = `${Math.max(0, rect.width - left).toFixed(1)}px`;
      }
    });
  }

  /** 手指按在滑轨的某处：值跳到那儿。和直接拖滑条走的是同一条路（派一个 input 事件出去） */
  function rangeTapTo(zone, clientX) {
    const input = document.getElementById(zone.dataset.range);
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left - RANGE_THUMB / 2) / Math.max(1, rect.width - RANGE_THUMB)));
    const value = Math.round(Number(input.min) + ratio * (Number(input.max) - Number(input.min)));
    if (value === Number(input.value)) return;
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  if (hapticTapMode) {
    hapticize(document.body);
    wireRangeTaps(document.body);
    // 页面翻来翻去，按钮都是现生成的：盯着 body，新出来的东西顺手铺上
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          hapticize(node);
          wireRangeTaps(node);
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
    // 按在滑轨的标签上：值跟着手指走
    const zoneOf = (e) => (e.target instanceof Element ? e.target.closest(".range-tap") : null);
    document.addEventListener(
      "pointerdown",
      (e) => {
        const zone = zoneOf(e);
        if (!zone) return;
        zone.dataset.pressed = "1";
        // 手指正按在标签上：等它松开，系统自己会震那一下。这儿先把补震的路堵上，免得老系统上按下、松开各震一下
        hapticUntil = performance.now() + 700;
        try {
          zone.setPointerCapture(e.pointerId);
        } catch (err) {
          // 抓不住也没关系
        }
        rangeTapTo(zone, e.clientX);
      },
      true,
    );
    document.addEventListener(
      "pointermove",
      (e) => {
        const zone = zoneOf(e);
        if (zone && zone.dataset.pressed) rangeTapTo(zone, e.clientX);
      },
      true,
    );
    const releaseZone = (e) => {
      const zone = zoneOf(e);
      if (zone) delete zone.dataset.pressed;
    };
    document.addEventListener("pointerup", releaseZone, true);
    document.addEventListener("pointercancel", releaseZone, true);
    document.addEventListener("input", syncRangeTaps, true);
    // 卡片是带着进场动画出来的：刚铺上的时候量到的是动画中途的位置，等动画、过渡停下来再对一次
    document.addEventListener("animationend", syncRangeTaps, true);
    document.addEventListener("transitionend", syncRangeTaps, true);
  }

  // 老一点的系统上程序替用户点的那一个开关：藏在页面角落里，看不见、点不到
  let hapticGhost = null;
  if (hapticTapMode) {
    hapticGhost = document.createElement("label");
    hapticGhost.className = "haptic-ghost";
    hapticGhost.setAttribute("aria-hidden", "true");
    const ghostSwitch = document.createElement("input");
    ghostSwitch.type = "checkbox";
    ghostSwitch.setAttribute("switch", "");
    ghostSwitch.className = "haptic-switch";
    ghostSwitch.tabIndex = -1;
    hapticGhost.appendChild(ghostSwitch);
    document.body.appendChild(hapticGhost);
  }

  let lastHaptic = 0;
  // 手指刚点过开关标签：那一下系统已经震了。这一小段时间里 haptic() 不再补（老系统上程序点的会和手指那下叠成两下）
  let hapticUntil = 0;

  /** 震一下：pattern 是毫秒数，或者 [震, 停, 震, …]。震不了的设备（电脑）就什么都不做；很轻的震动连着来的时候只认前一下。
   *  iPhone 新系统上除了手指点标签那一下，这里等于没发生（见上面） */
  function haptic(pattern) {
    if (canVibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (err) {
        // 震不了就算了
      }
      return;
    }
    if (!hapticTapMode) return;
    const now = performance.now();
    if (now < hapticUntil || now - lastHaptic < 60) return;
    lastHaptic = now;
    hapticGhost.click();
  }

  let hapticCatchEl = null;
  let hapticCatchTimer = 0;

  /** 把手按住拧到底、门开了：把手跟着门板转走，可手指松开那一下还得点得到开关标签。
   *  趁门板还没动，在把手刚才的位置（rect）、整页最上层临时铺一层；手指松开点到它就震，点到或者过了 1.6 秒就撤掉 */
  function hapticCatch(rect) {
    if (!hapticTapMode || !rect || !rect.width) return;
    hapticCatchClear();
    const label = makeHapticTap();
    label.classList.add("haptic-catch");
    label.style.left = `${rect.left}px`;
    label.style.top = `${rect.top}px`;
    label.style.width = `${rect.width}px`;
    label.style.height = `${rect.height}px`;
    document.body.appendChild(label);
    hapticCatchEl = label;
    hapticCatchTimer = window.setTimeout(hapticCatchClear, 1600);
  }

  function hapticCatchClear() {
    window.clearTimeout(hapticCatchTimer);
    if (hapticCatchEl) hapticCatchEl.remove();
    hapticCatchEl = null;
  }

  // 最外层先看一眼每一下 click（捕获阶段，比谁都要早）：
  //   ① 点的是开关本身——那是 label 替它补发的那一下，系统已经震了，不再往下传（不然按钮等于被点了两下）；
  //   ② 点的是开关标签——记下时间，之后一小段时间 haptic() 不再补；
  //   ③ 点的是把手上面那层临时的——稍等一下就撤掉它
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.classList.contains("haptic-switch")) {
        e.stopPropagation();
        return;
      }
      if (target.closest(".haptic-tap")) hapticUntil = performance.now() + 450;
      if (target.closest(".haptic-catch")) window.setTimeout(hapticCatchClear, 350);
      // 点的是滑轨上那两段：值在按下去那一下已经跳了，这儿只借这一下让系统震（点到标签它才震），不再往下传
      const zone = target.closest(".range-tap");
      if (zone) {
        rangeTapTo(zone, e.clientX);
        e.stopPropagation();
      }
    },
    true,
  );

  // 每种操作配哪个声音（没写到的就是轻轻的 tap；写了 e.sfx / e.sfxOff 的操作在它自己那里决定）
  const SOUND_OF = {
    start: "whoosh",
    "to-quiz": "whoosh",
    "back-intro": "whoosh",
    generate: "whoosh",
    edit: "whoosh",
    restart: "whoosh",
    "next-card": "whoosh",
    "door-again": "whoosh",
    "filter-year": "select",
    "glow-ok": "select",
    "stick-color": "select",
    "setlist-ok": "select",
    "blindbox-ok": "select",
    "door-ok": "select",
    "tm-step": "slide",
    "quiz-back": "shut",
    "clear-picks": "shut",
    "stamp-remove": "shut",
    "close-modal": "shut",
    "door-card": "pop",
    about: "pop",
    poster: "pop",
    "page-note": "flip",
    "trivia-next": "flip",
    "rd-toggle": "flip",
    "egg-next": "flip",
    "stub-flip": "flip",
    "stub-setlist": "pop",
    "stub-prev": "slide",
    "stub-next": "slide",
  };

  initMusic();
  initLibrary();
  paintSky();
  viewIntro();
  // 首屏已经就位：把「正在检票」的启动页撤掉
  const bootLoading = document.getElementById("boot-loading");
  if (bootLoading) bootLoading.remove();
})();
