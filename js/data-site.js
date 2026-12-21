/**
 * 站点信息 —— 作者署名、每一页最后一行的小字、每一站的官方海报。想改名字、换图片，改这里就行。
 */

// 作者：首页最底下那行小字、报告封面票根上的署名、最后一页和长图页脚上的署名（头像是 images/author.webp）
const AUTHOR = {
  name: "bilibili@魔魔胡胡小小同学",
  // 署名分两行写：第一行是平台的名字（前面配 bilibili 的小电视标志），第二行是 ID
  platform: "bilibili",
  handle: "@魔魔胡胡小小同学",
  avatar: "images/author.webp",
};

// 每一页最后一行的小字（每一页只有一处，都在最底下靠右）
const CREDIT = {
  text: "应用由 ZCode & GLM5.4 生成",
  madeWith: "ZCode & GLM5.4",
};

// 长图最末尾那个二维码指向的网址：别人扫一下，就能打开这个网页填自己的报告。
// 留空就是当前页面的网址（页面放在哪个地址，二维码就指向哪个地址）；只有网页的实际地址和你想让别人打开的不一样时才要填。
// 2026-12-16 上线到了 ZCode Sites（zai.site）；2026-12-21 又在 GitHub Pages 上放了同内容的一份并绑了自己的域名——
// 安卓微信里 zai.site 打不开、mayday-5525.asia 能直接打开，所以二维码固定指向自己的域名。
// 网页同时活在两个地址上（zai.site 和 mayday-5525.asia），每次更新两边都要重新部署。
const SITE_URL = "https://mayday-5525.asia";

/**
 * 每一站的官方海报：票根翻过来的背面、任意门门洞里贴的，都是自己这一站的这一张。
 * 键是 data-shows.js 里这一站的 id；name 写在海报底下的小条里。
 *
 * 31 张都是官方公布过的演出海报，按海报上印的城市、场馆、日期逐张核对过（2026-12-15），
 * 统一处理成 3:4（600 × 800，在 images/show 文件夹里，翻票根或者开任意门的时候才加载）。
 * 版权归原作者和相信音乐，这里只作非商业的歌迷分享。
 */
const POSTERS = {
  "taichung-2023": { file: "images/show/taichung-2023.webp", name: "5525 台中站 · 2023–24 跨年六场" },
  "kaohsiung-2024": { file: "images/show/kaohsiung-2024.webp", name: "5525 高雄站 · 无限放大版" },
  "hongkong-2024": { file: "images/show/hongkong-2024.webp", name: "5525 香港站 · 中环海滨活动空间 2024" },
  "beijing-2024": { file: "images/show/beijing-2024.webp", name: "5525 北京站 · 鸟巢十场 2024" },
  "shenzhen-2024": { file: "images/show/shenzhen-2024.webp", name: "5525 深圳站 · 2024" },
  "taiyuan-2024": { file: "images/show/taiyuan-2024.webp", name: "5525 太原站 · 2024 加场版" },
  "wuhan-2024": { file: "images/show/wuhan-2024.webp", name: "5525 武汉站 · 2024" },
  "chengdu-2024": { file: "images/show/chengdu-2024.webp", name: "5525 成都站 · 2024" },
  "shanghai-2024": { file: "images/show/shanghai-2024.webp", name: "5525 上海站 · 2024.11" },
  "taoyuan-2024": { file: "images/show/taoyuan-2024.webp", name: "5525 桃园站 · 新年特别版" },
  "singapore-2025": { file: "images/show/singapore-2025.webp", name: "5525 新加坡站 · 2025" },
  "sydney-2025": { file: "images/show/sydney-2025.webp", name: "5525 悉尼站 · 2025" },
  "lasvegas-2025": { file: "images/show/lasvegas-2025.webp", name: "5525 拉斯维加斯站 · 2025" },
  "tianjin-2025": { file: "images/show/tianjin-2025.webp", name: "5525 天津站 · 2025" },
  "hongkong-2025": { file: "images/show/hongkong-2025.webp", name: "5525 香港站 · 启德主场馆 2025" },
  "hangzhou-2025": { file: "images/show/hangzhou-2025.webp", name: "5525 杭州站 · 2025" },
  "harbin-2025": { file: "images/show/harbin-2025.webp", name: "5525 哈尔滨站 · 2025" },
  "taipei-2025": { file: "images/show/taipei-2025.webp", name: "5525 台北站 · 大巨蛋 2025（5525+1）" },
  "beijing-2025": { file: "images/show/beijing-2025.webp", name: "5525 北京站 · 鸟巢 2025（5525+1）" },
  "shanghai-2025a": { file: "images/show/shanghai-2025a.webp", name: "5525 上海站 · 夏末珍重纪念版 2025" },
  "guiyang-2025": { file: "images/show/guiyang-2025.webp", name: "5525 贵阳站 · 2025（5525+1）" },
  "changsha-2025": { file: "images/show/changsha-2025.webp", name: "5525 长沙站 · 2025（5525+1）" },
  "zhengzhou-2025": { file: "images/show/zhengzhou-2025.webp", name: "5525 郑州站 · 2025（5525+1）" },
  "xiamen-2025": { file: "images/show/xiamen-2025.webp", name: "5525 厦门站 · 2025（5525+1）" },
  "shanghai-2025b": { file: "images/show/shanghai-2025b.webp", name: "5525 上海站 · 冬季灿烂天幕版 2025（5525+1）" },
  "guangzhou-2025": { file: "images/show/guangzhou-2025.webp", name: "5525 广州站 · 2025（5525+1）" },
  "taichung-2025": { file: "images/show/taichung-2025.webp", name: "5525 台中站 · 新年快乐版 2025–26（5525+1）" },
  "kualalumpur-2026": { file: "images/show/kualalumpur-2026.webp", name: "5525 吉隆坡站 · 2026" },
  "hongkong-2026": { file: "images/show/hongkong-2026.webp", name: "5525 香港站 · 启德主场馆 2026（5525+1）" },
  "beijing-2026": { file: "images/show/beijing-2026.webp", name: "5525 北京站 · 鸟巢无限延伸版 2026（5525+2）" },
  "taipei-2026": { file: "images/show/taipei-2026.webp", name: "5525 台北站 · 重回大巨蛋 2026（5525+2）" },
};

// 万一哪一站还没有自己的海报，就用巡演的主视觉
const POSTER_FALLBACK = { file: "images/poster-11.webp", name: "5525 回到那一天 · 巡演主视觉" };

const posterOf = (stopId) => POSTERS[stopId] || POSTER_FALLBACK;
