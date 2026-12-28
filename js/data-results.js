/**
 * 报告规则 —— 章节歌名、称号、等级、徽章、彩蛋和文案都在这里，想改措辞直接改这里。
 */

// 每张报告卡片配一首歌名。把 useSongTitles 改成 false 就只显示普通标题。
const SECTION_SONGS = {
  useSongTitles: true,
  footprint: "步步",
  back: "时光机",
  stubs: "如果我们不曾相遇",
  heard: "OAOA",
  blindbox: "九号球",
  distance: "诺亚方舟",
  door: "任意门",
  title: "成名在望",
  prefs: "为你写下这首情歌",
  keywords: "转眼",
  encore: "笑忘歌",
};

// 报告的十一个章节：编号、键（对应 SECTION_SONGS 和 PAGE_NOTES）、标题
const SECTIONS = [
  [1, "footprint", "你的 5525 足迹"],
  [2, "back", "回到那一天"],
  [3, "stubs", "你的票根墙"],
  [4, "heard", "你的歌单唱片行"],
  [5, "blindbox", "你的老头球"],
  [6, "distance", "跨越的距离"],
  [7, "door", "如果有一道任意门"],
  [8, "title", "你的歌迷称号"],
  [9, "prefs", "我的偏好清单"],
  [10, "keywords", "我的 5525 关键词"],
  [11, "encore", "安可"],
];

/**
 * 报告里每一页的寄语：点章节旁边那首歌的名字，会翻出一张卡片，上面就是这两句。
 *   head   卡片上的抬头
 *   lead   第一句：围着这个人的结果写（去了几场、哪几座城、点亮了多少首、留下了哪几个球……），收到的是整份报告
 *   tails  第二句：几句通用的话，按这个人去过哪几场挑一句；同一个人每次看到的是同一句
 * 一场都没去的人在 lead 里单独有说法。都是自己写的话，只借歌名和专辑名，不引用歌词
 */
const PAGE_NOTES = {
  footprint: {
    head: "写给一步一步走到这里的你",
    lead: (r) => {
      if (!r.showCount) return `${TOUR.totalShows} 场你都没能到场，可你是一场都没缺席：屏幕前的每一次合唱，也算数。`;
      const first = r.firstShow;
      if (r.showCount === 1) return `${TOUR.totalShows} 场里，你在${first.stop.city}到场了一次——那是 5525 的第 ${first.no} 场，起跑后的第 ${first.day} 天。`;
      const last = r.lastShow;
      // 几场都在同一座城市：不用说两遍城市名
      if (first.stop.city === last.stop.city) return `${fmtDate(first.date)} 到 ${fmtDate(last.date)}，${r.showCount} 个晚上你都留在了${first.stop.city}。`;
      return `从 ${fmtDate(first.date)} 的${first.stop.city}，到 ${fmtDate(last.date)} 的${last.stop.city}，你到场 ${r.showCount} 次、走过 ${r.cityCount} 座城市${r.hasAbroad ? "，连国境线都跨过去了" : ""}。`;
    },
    tails: [
      "一步一步来，没有哪一步是白走的；他们唱到哪儿，你就走到哪儿。",
      "人生海海，来去匆匆，你把脚印留在了这些城市，那几个晚上就替你一直亮着。",
      "下一段路还没开始，不用急；先把今天过好。",
    ],
  },
  back: {
    head: "写给回到那一天的你",
    lead: (r) => {
      if (!r.showCount) return "5525 是从 2023 年最后一天、在台中起跑的。你没赶上起跑的那一晚，可后面的每一步，你都还来得及。";
      const first = r.firstShow;
      const where = `${fmtDate(first.date)}，${first.stop.city}，${first.stop.venue}。`;
      return r.showCount > 1 ? `${where}这一天是你 ${r.showCount} 场里的第一场；到最后一场，中间隔了 ${r.spanDays} 天。` : `${where}这是你在 5525 的唯一一场，所以它一个人扛下了全部的回忆。`;
    },
    tails: [
      "回到那一天，不是为了留在那儿，是为了带着那天的光，再回到今天。",
      "日子回不去，可那天的声音一直在，想它的时候按一下播放键就好。",
      "时光机先不用修：下一次灯亮起来的时候，记得早一点到场。",
    ],
  },
  stubs: {
    head: "写给攒着一叠票根的你",
    lead: (r) => {
      if (!r.showCount) return "这一次没留下票根。空着的那一截墙，是留给下一次的。";
      const first = r.firstShow;
      const last = r.lastShow;
      let extra = "";
      if (r.picked.some((show) => show.no <= 6)) extra += "起跑的那几场，你在。";
      if (r.picked.some((show) => show.date === TOUR.endDate)) extra += "收官的那一场，你也唱到了最后。";
      if (r.showCount === 1) return `这一张票根，是 ${fmtDate(first.date)} 在${first.stop.city}的那一场。${extra}`;
      if (r.cityCount === 1) return `${r.showCount} 张票根都留在了${first.stop.city}：从 ${fmtShort(first.date)} 到 ${fmtShort(last.date)}。${extra}`;
      return `${r.showCount} 张票根分布在 ${r.cityCount} 座城市：最早的一张是 ${fmtShort(first.date)} 的${first.stop.city}，最近的一张是 ${fmtShort(last.date)} 的${last.stop.city}。${extra}`;
    },
    tails: [
      "票根上印着座位号，可你记得的是旁边陌生人跟你一起喊安可的声音。",
      "把它们收好。多年以后翻出来，纸会褪色，那几晚的安可不会。",
      "幸好那几晚，你在那个座位上。",
    ],
  },
  heard: {
    head: "写在唱片行的门口",
    lead: (r) => {
      const lib = r.library;
      if (!r.showCount) return `这一巡现场唱过的 ${lib.total} 首曲目，现在都还暗着，一行一行排好了在等你。`;
      let line = `这一巡现场唱过的 ${lib.total} 首曲目里，你在现场点亮了 ${lib.heardCount} 首`;
      if (lib.heardCount >= lib.total) line += "，一首都没落下";
      else if (lib.percent >= 60) line += "，一整面墙都亮着";
      else if (lib.percent >= 25) line += "，亮起来的已经连成一片";
      line += "。";
      if (lib.wished.length) line += `你点的${lib.wished.map((title) => `《${title}》`).join("")}，现场真的听到了。`;
      else if (lib.missed.length) line += "你点的那几首，你去的这几场里没有唱到。";
      return line;
    },
    tails: [
      "点歌和安可每一场都不一样，所以别急，总有几首，会在你到场的那个晚上被唱到。",
      "还暗着的那几张不是错过，是还没到；下一次灯亮起来，它们就会亮。",
      "它们不着急，你也不用着急；歌写出来，就是为了一直等到你来听。",
    ],
  },
  blindbox: {
    head: "写给抽老头球的你",
    lead: (r) => {
      const bb = r.blindbox;
      if (!bb.kept.length) return "还没抽过老头球。下次答题的时候抽一组吧，六个老头球排在一起，像五个人的另一张合影。";
      return `${bb.line} 抽到什么是运气，留下哪一组是你自己的事。`;
    },
    tails: [
      "就像点歌，唱不唱得到不重要，重要的是你真的点过。",
      "盲盒的乐趣在打开之前的那几秒；5525 每一场的安可也是这样，没人知道下一首是什么。",
      "手里的这几个球，替你把那几个晚上攥在了手心里。",
    ],
  },
  distance: {
    head: "写给跨过几座城市的你",
    lead: (r) => {
      if (!r.showCount) return "这一次你哪儿都没去，隔着屏幕看他们走过了四大洲。心到了，也算到场。";
      if (!r.distance) return `你把 ${r.showCount} 次「回到那一天」都留在了${r.cities[0].name}：一座城，${r.showCount} 个晚上。距离是零，回忆不是。`;
      const far = r.legs.reduce((best, leg) => (leg.km > best.km ? leg : best), r.legs[0]);
      return `为了回到那一天，你跨过 ${r.cityCount} 座城市，地图上量出来 ${fmtNum(r.distance)} 公里；最远的一段是从${far.from}到${far.to}，${fmtNum(far.km)} 公里。`;
    },
    tails: [
      "路再长，也别忘了回家的方向：他们唱完会回家，你也是。",
      "地图上量出来的公里数，量不出你在路上循环歌单的那几个钟头。",
      "每一座城市的场馆都不一样，可灯一暗、前奏一响，你就在同一个地方了。",
    ],
  },
  door: {
    head: "写在任意门的门把手上",
    lead: (r) => {
      const door = r.doorShow;
      if (!door) return "门还没开。它通往哪一天都可以。";
      return `你手里的这道门开向 ${fmtDate(door.date)}，${door.stop.city}，5525 的第 ${door.no} 场。${r.doorAttended ? "那一天你本来就在场，门只是把你送了回去。" : "那一天你不在场，这一次算是回去了。"}`;
    },
    tails: [
      "有些门只能回到过去，有些门只能通向未来；这道门的好处是，两边都有五月天。",
      "推开之前深呼吸一下；回来以后，记得把今天也过好。",
      "门开了，进不进去都行，门这一边的每一天也值得好好过。",
    ],
  },
  title: {
    head: "写给有称号的你",
    lead: (r) => `你的称号是「${r.title.name}」：${r.title.desc} 五迷等级 Lv.${r.level}，${r.levelName}，点亮了 ${r.earned} 枚徽章。`,
    tails: [
      "别把它当成排名，它更像一张会员卡：人生无限公司，永久有效。",
      "称号是一场一场攒出来的，一座城一座城走出来的；它印在纸上，也印在你身上。",
      "成名在望也好，还走在路上也好，喜欢一件事喜欢了这么多年，本身就够酷了。",
    ],
  },
  prefs: {
    head: "写给填了偏好清单的你",
    lead: (r) =>
      `${r.fanYear} 年入坑，${r.yearsAsFan > 0 ? `到今天同行了 ${r.yearsAsFan} 年` : "今年刚刚掉进来"}；本命专辑是《${r.picks.album.label}》，最容易被${r.picks.member.label}击中；荧光棒调到了 ${r.glow}%，是${r.stick.label}的。`,
    tails: [
      "清单以后还会变：人会换本命专辑，会换最喜欢的成员，但不会换掉那个在耳机里陪了很多年的乐团。",
      "荧光棒的亮度你自己定，颜色也你自己挑；喜欢多少、怎么喜欢，从来不需要别人来打分。",
      "歌是他们写的，情是你自己带去的。",
    ],
  },
  keywords: {
    head: "写给三个关键词里的你",
    lead: (r) => `你的三个词是${r.keywords.map((keyword) => `「${keyword}」`).join("")}。${r.message ? "你还留了一句话在报告里，它会一直贴在那儿。" : "你没有留话，那就让这三个词替你说。"}`,
    tails: [
      "三个词装不下一个人，可装得下一个晚上。",
      "关键词像票根背面的字，简短，可一看见就想得起来。",
      "愿你以后回头翻这三个词的时候，还能想起今天填这份报告的自己。",
    ],
  },
  encore: {
    head: "写在安可之后",
    lead: (r) => `这场属于你的报告唱到了这里：${r.showCount ? `${r.showCount} 场、${r.cityCount} 座城、` : ""}${r.library.heardCount} 首在现场听过的歌，称号「${r.title.name}」。`,
    tails: [
      "安可的意思是：唱完了，但谁都不想走。你和五月天的这些年也是这样。",
      "把荧光棒收好，它还亮着；下一场开场之前，记得把它充满电，也把自己照顾好。",
      "演唱会的最后一首，从来都不是最后一首，只要还有人愿意喊安可。",
    ],
  },
};
/**
 * 生日大彩蛋里的寄语：只有选了 2025 年 12 月 6 日广州场的人会看到（那一天的 5525，正好是阿信的生日）。
 * 用五月天对歌迷说话的口吻写的，砸开彩蛋、蛋糕出来以后一句一句出现
 */
const BIRTHDAY_NOTE = {
  head: "12 月 6 日 · 广州大湾区 · 写给那晚在场的你",
  lines: [
    "12 月 6 日，谢谢你那晚来广州，和几万人一起给阿信庆生。",
    "那天全场的荧光棒，是我们见过最大的一盒生日蜡烛。你手里的那一支，也在里面亮着。",
    "许愿的时候我们偷偷听见了：明年、后年、很多年以后，都还要在演唱会现场见面。这个愿望，换我们来帮你实现。",
    "生日快乐，阿信。也祝那晚一起唱歌的你：每一场都来得及赶上，每一年的 12 月 6 日，都有歌听。",
    "蜡烛先别吹——安可还没唱完。",
  ],
};

// 入坑时期对应的"资历"前缀（键名对应题库里 era 的 ranges）
// e1999 覆盖 1999–2003 年入坑的人，所以不用"X 年"这种具体的数字
const ERA_RULES = {
  e1999: { prefix: "初代老友", line: "从第一张专辑就开始同行" },
  e2004: { prefix: "20 年同路人", line: "神的孩子都在跳舞的年纪，你也在" },
  e2008: { prefix: "后青春同期生", line: "青春的注脚里全是他们的歌" },
  e2012: { prefix: "人生合伙人", line: "从《第二人生》到《自传》，一页都没落下" },
  e2017: { prefix: "无限公司老员工", line: "在人生无限公司打卡了好多年" },
  e2023: { prefix: "5525 新住民", line: "来得刚刚好，一下就赶上了 5525" },
};

// 每一座城怎么叫：place 是场馆的叫法（鸟巢、大巨蛋、大莲花……），nick 是这座城的别称。现写称号的时候用
const CITY_WORDS = {
  北京: { place: "鸟巢", nick: "京城" },
  上海: { place: "八万人", nick: "申城" },
  深圳: { place: "大运中心", nick: "鹏城" },
  广州: { place: "羊城", nick: "羊城" },
  天津: { place: "水滴", nick: "津门" },
  太原: { place: "红灯笼", nick: "龙城" },
  武汉: { place: "江城", nick: "江城" },
  成都: { place: "东安湖", nick: "蓉城" },
  杭州: { place: "大莲花", nick: "杭城" },
  哈尔滨: { place: "冰城", nick: "冰城" },
  贵阳: { place: "筑城", nick: "筑城" },
  长沙: { place: "贺龙", nick: "星城" },
  郑州: { place: "郑州奥体", nick: "绿城" },
  厦门: { place: "白鹭", nick: "鹭岛" },
  香港: { place: "狮子山下", nick: "香江" },
  台北: { place: "大巨蛋", nick: "台北" },
  桃园: { place: "桃园球场", nick: "桃园" },
  台中: { place: "洲际", nick: "台中" },
  高雄: { place: "世运", nick: "港都" },
  新加坡: { place: "狮城", nick: "狮城" },
  悉尼: { place: "悉尼", nick: "南半球" },
  拉斯维加斯: { place: "赌城", nick: "赌城" },
  吉隆坡: { place: "吉隆坡", nick: "吉隆坡" },
};

const cityWord = (name) => CITY_WORDS[name] || { place: name, nick: name };

// 正好去了这两座城：各有一句自己的说法
const CITY_PAIRS = [
  ["北京", "上海", "京沪双城记"],
  ["北京", "天津", "京津双城记"],
  ["上海", "杭州", "沪杭双城记"],
  ["广州", "深圳", "广深双城记"],
  ["香港", "深圳", "港深双城记"],
  ["台北", "桃园", "北桃双城记"],
  ["台北", "台中", "北中双城记"],
  ["台北", "高雄", "北高双城记"],
];

// 歌迷称号：从上往下判断，命中第一条就停
// 判断的时候能拿到这个人的足迹（ctx）：
//   showCount 去了几场，cityCount 去了几个城市，hasAbroad 去没去海外场，abroadCities 去了哪几个海外城市，
//   topCity 场次最多的那座城（{ name, count }），cityNames 去过的城市，fullStops 每一场都看了的有哪几站，
//   years 到过的年份（["2024", "2025"]），streak 最多连着去了几天，weekdays 每场是周几，
//   has 赶上了哪些特别的日子（opening 首场、finale 末场、premieres 5525+1 / 5525+2 的首唱场、birthday 阿信的生日场），
//   monthDay / weekday 只看了一场时那天的月日、那天是周几，rescheduled 有没有赶上改过期的场次，
//   glow 荧光棒亮度，yearsAsFan 入坑几年，era 入坑时期
// 顺序：先看最稀奇的（海外、看得特别多、赶上了特别的日子），再按几座城细分，只在一座城的按这座城和场次现写，最后一场、零场。
// 只在一座城、只看一场的那几个，名字里带着那座城的叫法（鸟巢常客、大巨蛋钉子户、冰城一晚歌迷……），换一座城就是另一个称号。
// name / desc 可以是现成的字，也可以是照着这个人的足迹现写的一句话（函数）
const TITLES = [
  /* ---------- 一场都没到 ---------- */
  {
    id: "clouddevotee",
    when: ({ showCount, glow }) => showCount === 0 && glow >= 60,
    name: "云端常驻生",
    desc: "一场都没到，可歌单里天天都是他们。蓝海里少了你一支灯，蓝海外你一直都在。",
  },
  {
    id: "cloudold",
    when: ({ showCount, yearsAsFan }) => showCount === 0 && yearsAsFan >= 15,
    name: "云端老同学",
    desc: "喜欢了十五年往上，这一巡还是隔着屏幕看的。灯亮的时候，你也跟着把手举起来了吧。",
  },
  {
    id: "cloudnew",
    when: ({ showCount, yearsAsFan }) => showCount === 0 && yearsAsFan < 4,
    name: "云端新住民",
    desc: "刚认识他们不久，还没来得及去现场。下一巡的第一张票，就当是补上的。",
  },
  {
    id: "cloud",
    when: ({ showCount }) => showCount === 0,
    name: "云端同行者",
    desc: "没能在现场，却一场都没缺席。屏幕前的每一次合唱，也算数。",
  },
  /* ---------- 追出国门 ---------- */
  {
    id: "globe",
    when: ({ showCount, cityCount, hasAbroad }) => showCount >= 3 && cityCount >= 3 && hasAbroad,
    name: "任意门环球旅人",
    desc: "5525 走到哪儿，你就追到哪儿，连国境线都拦不住。",
  },
  {
    id: "abroadtwo",
    when: ({ abroadCities }) => abroadCities.length >= 2,
    name: "海外连场追光者",
    desc: ({ abroadCities }) => `${abroadCities.join("、")}，两个海外场你都没落下。护照上这几个章，是 5525 盖的。`,
  },
  {
    id: "sydney",
    when: ({ abroadCities }) => abroadCities.includes("悉尼"),
    name: "南半球赴约人",
    desc: "追到南半球去赴这一场约。季节是反着的，蓝海的颜色是一样的。",
  },
  {
    id: "vegas",
    when: ({ abroadCities }) => abroadCities.includes("拉斯维加斯"),
    name: "沙漠赴约人",
    desc: "在内华达的沙漠里，你和他们一起回到了那一天。",
  },
  {
    id: "singapore",
    when: ({ abroadCities }) => abroadCities.includes("新加坡"),
    name: "狮城赴约人",
    desc: "飞到赤道边上，在狮城把该唱的全唱了。",
  },
  {
    id: "kualalumpur",
    when: ({ abroadCities }) => abroadCities.includes("吉隆坡"),
    name: "赤道赴约人",
    desc: "在吉隆坡的那个晚上，你和全场一起回到了那一天。",
  },
  {
    id: "oversea",
    when: ({ hasAbroad }) => hasAbroad,
    name: "越洋赴约人",
    desc: "这一场约，你赴到了国境线外面。护照上多一个章，回忆里多一晚。",
  },
  /* ---------- 看得特别多 ---------- */
  {
    id: "majority",
    when: ({ showCount }) => showCount >= 81,
    name: "过半巡演亲历者",
    desc: ({ showCount }) => `${TOUR.totalShows} 场，你到了 ${showCount} 场。与其说是观众，不如说是跟着巡演一起走的人。`,
  },
  {
    id: "club40",
    when: ({ showCount }) => showCount >= 40,
    name: "四十场俱乐部",
    desc: ({ showCount }) => `40 场往上，你到了 ${showCount} 场。每一张票根背后，都是一程路。`,
  },
  {
    id: "chaser",
    when: ({ showCount }) => showCount >= 25,
    name: "全巡追光者",
    desc: "你把 5525 的地图，走成了自己的巡礼路线。",
  },
  {
    id: "livingmap",
    when: ({ cityCount }) => cityCount >= 15,
    name: "5525 活地图",
    desc: ({ cityCount }) => `23 座城，你走遍了 ${cityCount} 座，比巡演大巴还认路。`,
  },
  {
    id: "frequent",
    when: ({ cityCount }) => cityCount >= 10,
    name: "任意门常旅客",
    desc: "5525 的城市你走进了两位数，任意门的里程都快能换一张机票了。",
  },
  {
    id: "allshows",
    when: ({ fullStops }) => fullStops.length >= 3,
    name: "一场不落追光者",
    desc: ({ fullStops }) => `有 ${fullStops.length} 站，你把每一场都看完了。检票的人大概都眼熟你了。`,
  },
  {
    id: "twostops",
    when: ({ fullStops }) => fullStops.length === 2,
    name: "两站全勤者",
    desc: ({ fullStops }) => `${fullStops[0].city}和${fullStops[1].city}，这两站的每一场你都在。`,
  },
  {
    id: "onestop",
    when: ({ fullStops }) => fullStops.length === 1,
    name: ({ fullStops }) => `${cityWord(fullStops[0].city).place}全勤者`,
    desc: ({ fullStops, cityCount }) => `这一站的每一场你都看完了${cityCount > 1 ? "，别的城也去了" : ""}。${cityWord(fullStops[0].city).place}的座位，你换着坐了个遍。`,
  },
  {
    id: "lamplighter",
    when: ({ cityCount }) => cityCount >= 7,
    name: "逐城点灯人",
    desc: "一座一座城点亮过去，5525 的路线被你走成了一串灯。",
  },
  {
    id: "collector",
    when: ({ cityCount }) => cityCount >= 5,
    name: "五城联票收藏家",
    desc: "哪有跨五座城的联票？你有。5525 的路线，被你剪成了一张联票。",
  },
  /* ---------- 赶上了特别的日子（去的不多的人：这一晚就是全部。去得多的，下面按足迹叫） ---------- */
  {
    id: "firstlast",
    when: ({ has }) => has.opening && has.finale,
    name: "首尾都在见证人",
    desc: "2023 年的最后一晚和 2026 年的终场，你都在。这趟 5525 的句号，是你亲眼看着画上的。",
  },
  {
    id: "fouryears",
    when: ({ years }) => years.length >= 4,
    name: "四年同行者",
    desc: ({ years }) => `${years.join("、")}，5525 走过的每一年你都在场。`,
  },
  {
    id: "finale",
    when: ({ has, showCount }) => has.finale && showCount <= 5,
    name: "终场赴约人",
    desc: "5525 的最后一场，你唱到了最后一句。灯暗下去之前，你一直都在。",
  },
  {
    id: "premiere",
    when: ({ has, showCount }) => has.premieres.length && showCount <= 5,
    name: "5525+ 首唱观众",
    desc: ({ has }) =>
      has.premieres.length > 1
        ? "5525+1 在台北大巨蛋、5525+2 在北京鸟巢，两次首唱你都在。新加的那几段，你是第一批听到的。"
        : has.premieres[0] === "plus2"
          ? "5525+2 在北京鸟巢首唱的那一晚，你在。新加的那几段，你是第一批听到的。"
          : "5525+1 在台北大巨蛋首唱的那一晚，你在。新加的那几段，你是第一批听到的。",
  },
  {
    id: "opener",
    when: ({ has, showCount }) => has.opening && showCount <= 5,
    name: "首场赴约人",
    desc: "5525 的第一场，你就在。这一趟巡演，是从你眼前开始的。",
  },
  /* ---------- 两三座城以上 ---------- */
  {
    id: "chain",
    when: ({ showCount, cityCount }) => cityCount >= 3 && showCount >= cityCount * 2,
    name: "连环奔赴者",
    desc: "每座城都不止看一场：去一趟，就要把那一站的场次刷完。",
  },
  {
    id: "oneeach",
    when: ({ showCount, cityCount }) => cityCount >= 3 && showCount === cityCount,
    name: "一夜一城旅人",
    desc: ({ cityNames }) => `${cityNames.join("、")}，每座城只停一晚。像巡演本身一样，唱完就走。`,
  },
  {
    id: "threecity",
    when: ({ cityCount }) => cityCount === 3,
    name: "三城同行者",
    desc: ({ cityNames }) => `${cityNames.join("、")}，三座城，同一片蓝海，你都在。`,
  },
  {
    id: "multi",
    when: ({ cityCount }) => cityCount >= 3,
    name: "跨城奔赴者",
    desc: "为了一场演唱会跨越几座城，对你来说只是基本操作。",
  },
  {
    id: "commuter",
    when: ({ showCount, cityCount }) => cityCount === 2 && showCount >= 4,
    name: "双城通勤者",
    desc: "两座城、四场以上，往返的车票都攒成一沓了。",
  },
  ...CITY_PAIRS.map(([a, b, name]) => ({
    id: `pair-${CITY_WORDS[a].nick}${CITY_WORDS[b].nick}`,
    when: ({ cityCount, cityNames }) => cityCount === 2 && cityNames.includes(a) && cityNames.includes(b),
    name,
    desc: `${a}、${b}，两座城的场子你都进了。双城之间的那趟车，你坐熟了。`,
  })),
  {
    id: "duo",
    when: ({ cityCount }) => cityCount === 2,
    name: "双城奔赴者",
    desc: ({ cityNames }) => `${cityNames[0]}、${cityNames[1]}，两座城市，同一片蓝色的海，你都在。`,
  },
  /* ---------- 只在一座城：按这座城、看了几场、连不连着、哪几年现写 ---------- */
  {
    id: "citysix",
    when: ({ cityCount, topCity }) => cityCount === 1 && topCity.count >= 6,
    name: ({ topCity }) => `${cityWord(topCity.name).place}钉子户`,
    desc: ({ topCity }) => `在${cityWord(topCity.name).place}看了 ${topCity.count} 场，你快要是场馆的固定设施了。`,
  },
  {
    id: "citystreak",
    when: ({ cityCount, topCity, streak }) => cityCount === 1 && topCity.count >= 3 && streak >= 3,
    name: ({ topCity }) => `${cityWord(topCity.name).place}连堂客`,
    desc: ({ topCity, streak }) => `连着 ${streak} 天，天天到${cityWord(topCity.name).place}报到。嗓子是哑的，人是满足的。`,
  },
  {
    id: "cityyears",
    when: ({ cityCount, topCity, years }) => cityCount === 1 && topCity.count >= 3 && years.length >= 2,
    name: ({ topCity }) => `${cityWord(topCity.name).place}老熟人`,
    desc: ({ topCity, years }) => `${years.join("、")}，${cityWord(topCity.name).place}你年年来，检票口的人该认得你了。`,
  },
  {
    id: "cityregular",
    when: ({ cityCount, topCity, weekdays }) =>
      cityCount === 1 && topCity.count >= 3 && weekdays.every((day) => day === "六" || day === "日"),
    name: ({ topCity }) => `${cityWord(topCity.name).place}周末党`,
    desc: ({ topCity }) => `在${cityWord(topCity.name).place}的每一场都排在周末。这一巡的周末，你全交给了他们。`,
  },
  {
    id: "cityregular2",
    when: ({ cityCount, topCity }) => cityCount === 1 && topCity.count >= 3,
    name: ({ topCity }) => `${cityWord(topCity.name).place}常客`,
    desc: ({ topCity }) => `在同一座城看了 ${topCity.count} 场，${cityWord(topCity.name).place}的每个入口你都走熟了。`,
  },
  {
    id: "backtoback",
    when: ({ showCount, streak, topCity }) => showCount === 2 && streak === 2,
    name: "背靠背赴约人",
    desc: ({ topCity }) => `连着两个晚上，都在${cityWord(topCity.name).place}的同一片蓝海里。嗓子还没养好，下一场又开唱了。`,
  },
  {
    id: "citytwice",
    when: ({ cityCount, topCity }) => cityCount === 1 && topCity.count === 2,
    name: ({ topCity }) => `${cityWord(topCity.name).place}回头客`,
    desc: ({ topCity }) => `第一场意犹未尽，第二场有备而来。${cityWord(topCity.name).place}，你来了两回。`,
  },
  /* ---------- 只看了一场：按那是哪一天现写 ---------- */
  {
    id: "nye",
    when: ({ showCount, monthDay }) => showCount === 1 && monthDay === "12-31",
    name: "跨年倒计时歌迷",
    desc: "在演唱会里倒数迎新年。那一年的最后一段旋律，是和全场一起唱完的。",
  },
  {
    id: "newyear",
    when: ({ showCount, monthDay }) => showCount === 1 && monthDay === "01-01",
    name: "元旦开年歌迷",
    desc: "新年的第一天，就在他们的歌里开始。这一年，开头就很不错。",
  },
  {
    id: "anniversary",
    when: ({ showCount, monthDay }) => showCount === 1 && monthDay === "03-29",
    name: "成军日在场者",
    desc: "3 月 29 日，五月天成军的日子。你在现场，陪他们过了这个生日。",
  },
  {
    id: "bdayshow",
    when: ({ showCount, has }) => showCount === 1 && has.birthday,
    name: "彩蛋之夜赴约人",
    desc: "12 月 6 日的广州，只看了一场，就挑中了藏着彩蛋的这一场。有些巧合，像是安排好的。",
  },
  {
    id: "rescheduled",
    when: ({ showCount, rescheduled }) => showCount === 1 && rescheduled,
    name: "等到那晚的人",
    desc: "这一场改过期，你等到了真正开唱的那一晚。等来的，都是赚的。",
  },
  {
    id: "longwait",
    when: ({ showCount, yearsAsFan }) => showCount === 1 && yearsAsFan >= 15,
    name: "多年之约赴约人",
    desc: "喜欢了十五年往上，只赴了这一场约。等得越久，灯暗下去的那一刻心跳得越响。",
  },
  {
    id: "patient",
    when: ({ showCount, yearsAsFan }) => showCount === 1 && yearsAsFan >= 8,
    name: "久候赴约人",
    desc: "喜欢了快十年，才第一次到现场。第一声前奏一响，眼眶就热了。",
  },
  {
    id: "firstlive",
    when: ({ showCount, era }) => showCount === 1 && era.id === "e2023",
    name: "初现场新同学",
    desc: "5525 才认识这五个人，就只看了这一场。第一印象很重要，你选得很好。",
  },
  {
    id: "friday",
    when: ({ showCount, weekday }) => showCount === 1 && weekday === "五",
    name: "周五夜赴约人",
    desc: "一周的最后一天，交给他们。唱完这一场，周末才算真的开始。",
  },
  {
    id: "weekday",
    when: ({ showCount, weekday }) => showCount === 1 && ["一", "二", "三", "四"].includes(weekday),
    name: "周中赴约人",
    desc: "没等周末，周中就去赴了约。第二天顶着哑嗓子出门，值。",
  },
  {
    id: "cityonce",
    when: ({ showCount }) => showCount === 1,
    name: ({ topCity }) => `${cityWord(topCity.name).nick}一晚歌迷`,
    desc: ({ topCity }) => `在${cityWord(topCity.name).place}的那一晚，你赴了这一场约。一场，够在记忆里循环很多年。`,
  },
  {
    id: "once",
    when: () => true,
    name: "一日赴约人",
    desc: "只赴了一场约，却足够在记忆里循环很多年。",
  },
];
// 等级名称：达到该等级及以上，叫这个名字（从高到低判断）
const LEVEL_NAMES = [
  [9, "五迷本迷"],
  [7, "蓝海中坚"],
  [5, "资深五迷"],
  [3, "同路五迷"],
  [1, "见习五迷"],
];

// 四条属性条的名称
const TRAITS = [
  { id: "breadth", label: "足迹广度" },
  { id: "depth", label: "入坑深度" },
  { id: "heat", label: "现场热血" },
  { id: "rock", label: "摇滚含量" },
];

// 「最想回到的那一天」对应的关键词和一句话（键名对应题库里 day 那题的选项 id）
const DAY_THEMES = {
  firsthear: { keyword: "初遇", line: "一切从耳机里传来的一段旋律开始，后来就走不掉了。" },
  firstlive: { keyword: "初现场", line: "第一次站在蓝海里的那种震动，后来每一场都在把它找回来。" },
  rescued: { keyword: "被接住", line: "有些歌在你最低的时候接住了你，你一直记得。" },
  together: { keyword: "合唱", line: "和身边的人一起把一首歌唱完，就是你想回去的那一天。" },
  thistour: { keyword: "回到那一天", line: "最好的那一天，就是你在场的那些夜晚。" },
};

// 荧光棒亮度对应的一句话
const GLOW_NOTES = [
  [85, "歌单几乎全是五月天"],
  [60, "歌单里的常驻嘉宾"],
  [30, "想起来了就循环一阵"],
  [0, "偶尔听听，但现场必到"],
];

// 徽章：满足 when 条件就能点亮。没点亮的在报告里会显示成灰色，鼓励再玩一次。
// picked = 去过的场次，showCount / cityCount = 去了几场、几座城，nestCount = 在鸟巢看了几场，fullStops = 每一场都看了的有哪几站，
// era = 入坑时期，glow = 荧光棒亮度，yearsAsFan = 入坑几年，spanDays = 第一场到最近一场隔了几天，editions = 看过几场升级版，
// doorAttended = 任意门有没有送回你在场的那一天，blindbox = 老头球盲盒的结果，setlistCount / setlistMax = 点了几首、最多几首，
// level = 五迷等级，hasMessage = 有没有留话
const BADGES = [
  { id: "opening", name: "起跑见证", desc: "你在 5525 的起跑站", when: ({ picked }) => picked.some((s) => s.no <= 6) },
  { id: "finale", name: "终场见证", desc: "你陪他们唱到了 5525 的最后一场", when: ({ picked }) => picked.some((s) => s.date === TOUR.endDate) },
  { id: "nest", name: "鸟巢常客", desc: "在鸟巢看了 3 场以上", when: ({ nestCount }) => nestCount >= 3 },
  { id: "dome", name: "大巨蛋在场", desc: "你在台北大巨蛋看过 5525", when: ({ picked }) => picked.some((s) => s.stop.venue === "台北大巨蛋") },
  { id: "abroad", name: "出国追光", desc: "你追到了海外场", when: ({ hasAbroad }) => hasAbroad },
  { id: "ten", name: "十场俱乐部", desc: "一共看了 10 场以上", when: ({ showCount }) => showCount >= 10 },
  { id: "fullrun", name: "全勤站台", desc: "同一站的每一场你都在", when: ({ fullStops }) => fullStops.length > 0 },
  { id: "oldfriend", name: "初代老友", desc: "从最初就开始同行", when: ({ era }) => era.id === "e1999" },
  { id: "newbie", name: "5525 新住民", desc: "5525 才认识这五个人", when: ({ era }) => era.id === "e2023" },
  { id: "encore", name: "安可担当", desc: "荧光棒亮度在 90 以上", when: ({ glow }) => glow >= 90 },
  { id: "twenty", name: "二十场元老", desc: "一共看了 20 场以上", when: ({ showCount }) => showCount >= 20 },
  { id: "tricity", name: "三城以上", desc: "去过 3 座以上的城市", when: ({ cityCount }) => cityCount >= 3 },
  { id: "newyear", name: "跨年在场", desc: "你在 5525 的跨年场", when: ({ picked }) => picked.some((s) => /(^12-31|^01-01)/.test(s.date.slice(5))) },
  { id: "edition", name: "升级版在场", desc: "你看过 5525+1 或者 +2", when: ({ editions }) => editions > 0 },
  { id: "longrun", name: "一追到底", desc: "从第一场追到最近一场，隔了 500 天以上", when: ({ spanDays }) => spanDays >= 500 },
  { id: "doorhit", name: "任意门命中", desc: "任意门把你送回了你在场的那一天", when: ({ doorAttended }) => doorAttended },
  { id: "hidden", name: "隐藏款欧皇", desc: "老头球盲盒抽到了隐藏款菜头粿", when: ({ blindbox }) => Boolean(blindbox && blindbox.hidden) },
  { id: "sixballs", name: "六球收集者", desc: "六个老头球凑齐了六种", when: ({ blindbox }) => Boolean(blindbox && blindbox.distinct === 6) },
  { id: "djmaster", name: "点歌大户", desc: "点歌环节点满了", when: ({ setlistCount, setlistMax }) => setlistMax > 0 && setlistCount >= setlistMax },
  { id: "veteran", name: "二十年老友", desc: "入坑满 20 年", when: ({ yearsAsFan }) => yearsAsFan >= 20 },
  { id: "schooldays", name: "上学时入坑", desc: "还在上学的年纪就掉进了五月天", when: ({ fanYear }) => fanYear >= 2008 && fanYear <= 2016 },
  { id: "fullglow", name: "荧光棒焊在手上", desc: "荧光棒亮度拉到了 100", when: ({ glow }) => glow >= 100 },
  { id: "calmfan", name: "淡人五迷", desc: "荧光棒亮度不到 30", when: ({ glow }) => glow > 0 && glow < 30 },
  { id: "highlevel", name: "高阶五迷", desc: "五迷等级到了 Lv.8 以上", when: ({ level }) => level >= 8 },
  { id: "letter", name: "留下话的人", desc: "在报告里留了一句话", when: ({ hasMessage }) => hasMessage },
];

// 安可彩蛋：按每个人的答卷分到一条（同一个人永远是同一条，换个人多半就不一样），想看别的可以点"换一条"。
// 数字都来自相信音乐官网的新闻（每一行后面的注释是新闻编号）、场次表，或百度百科
const TRIVIA = [
  /* 成军、名字、从前 */
  "五月天在 1997 年 3 月 29 日成军，团名来自玛莎在 BBS 上的代号「MAYDAY」；1999 年 7 月 7 日发行第一张专辑，正式出道。",
  "5525 这个名字，呼应截至 2023 年底五月天一共开过的 525 场大型演唱会，也刚好是出道 25 周年。",
  "2004 年五月天第一次到北京，是在一家叫「无名高地」的 Live House，台下只有 30 个人。22 年后，他们在鸟巢唱到了第 55 场。",  // news/2424
  "玛莎回忆过在台北市立体育场举行的「第 168 场演唱会」：当时公司怕坐不满，五月天唱校园时把票送给观众，吃自助餐时也在店里放一叠票。",  // news/2014
  /* 整轮巡演 */
  "5525 从 2023 年 12 月 31 日的台中跨年场起跑。官网的说法是：从出道的第一年唱到第 25 年，一共走过了 9125 天。",  // news/1740、1771
  "整轮巡演 162 场、23 座城市，历时 925 天，动员 749 万人次，平均每场大约 4.6 万人到场。",
  "为了 5525，他们累计飞行了 100,400 公里，「任意门外绕了 4 大洲」，大约等于绕地球赤道 2.5 圈。",  // news/2409
  "巡演的足迹横跨亚洲、北美洲和大洋洲：从台中起跑，最远唱到了拉斯维加斯和悉尼。",
  "2025 年 12 月，巡演回到起跑的台中，那时候已经累计 626 万人次。12 月 31 日跨年那一刻，全场一起看了 90 秒的烟火，新年唱的第一首是《笑忘歌》。",  // news/2326、2333
  /* 舞台 */
  "每场 5525 的开场，五个人都会搭着「Fly to 25TH」客机降落舞台。在悉尼，嘉宾周杰伦就是坐着这架「专机」登场的。",  // news/2062
  "5525 舞台中央的「天外有天时光机」球体，由一万三千片特制的弧形 LED 屏幕拼成。",
  "官方荧光棒可以和座位绑定，由现场中控统一变色。上万支一起挥动，就是五迷最熟悉的蓝海。",
  "「喵星人大飞球」和环场巴士「MAYDAY EXPRESS」会绕着观众席开一圈，把五月天送到离你最近的地方。",  // news/1820
  "《回到那一天》的舞台在开演前拿到了 iF Design Award、TITAN Innovation Award 和 A' Design Award 三个设计奖。",  // news/2171
  "2025 年 6 月在台北大巨蛋，音响用了超过 300 支 L-Acoustics 全频线阵列喇叭，规模是一般演出的 1.5 倍；现场还装了 252 台特效纸花装置。",  // news/2171
  "把整套 5525 的舞台运进鸟巢，用了 106 个 40 尺货柜。",  // news/1875
  "2026 年的 5525+2「无限延伸版」花了近 9000 万打造侏罗纪世界：翼龙、腕龙、棘龙、剑龙、三角龙等 25 只恐龙绕着场子跑，台北的那只有 13 米高。",  // news/2403、2409
  /* 各地的纪录 */
  "5525 一共在鸟巢唱了 35 场：2024 年 10 场、2025 年 13 场、2026 年 12 场。2026 年这一轮唱完，五月天在鸟巢累到了 55 场，550 万人到场。",  // news/2403
  "2024 年在鸟巢连唱 10 场的时候，五月天成了这个场地有史以来开唱最多的歌手，那时候累到第 30 场。",  // news/1850、1863
  "台北大巨蛋站分两年举行：2025 年盛夏连唱 8 场，是五月天近十年第一次在台北举办大型巡演；2026 年 7 月又唱了 7 场。",  // news/2171、2458
  "2026 年 7 月「重回大巨蛋版」创下了最快重返大巨蛋开唱的纪录，五月天也是第一位两度在台北大巨蛋开唱的艺人。",  // news/2458
  "2026 年 7 月因为台风改期，12 日那一天在台北大巨蛋连唱了两场，创下了在大巨蛋演唱 8 小时的纪录。",  // news/2465
  "到 2024 年 11 月，五月天在上海体育场已经唱了 26 场，是这个场地有史以来开唱最多的歌手。",  // news/1987
  "高雄 2024 年的 5 场有 25 万人到场。3 月 29 日成军那一天，是五月天第九度在高雄世运主场馆开唱，《八月爱人》也是在这场首唱的。",  // news/1820、1822、1823
  "香港 2024 年连唱七夜、14 万人。4 月 30 日那场，五个人在雷暴雨里唱完了《倔强》，散场以后又加了 40 分钟的「线上安可」。",  // news/1840、1845
  "桃园 2024 年跨年版的延伸舞台长 229.21 米，突破了自己的纪录；还多加了 260 颗环场灯具和一台「倔强胖卡车」。",  // news/2005、2014
  "2024 年 12 月 31 日的桃园跨年场，五月天三度安可、唱满 41 首，新单曲《任性》就是在这场首唱的。",  // news/2011
  "太原 2024 年的四场有 18 万人一起狂欢，也是五月天演唱会第一次有无人机助阵：一千台无人机排出 20 个图腾，外加 4500 发烟火。",  // news/1895、1899
  "成都 2024 年的四场有 14 万人，最后一场 3.5 万人陪着淋雨，一直唱到安可加码。",  // news/1942、1945
  "上海 2025 年 9 月的夏日派对请来 90 支水炮消暑；11 月再去上海，天幕下起了一场「漫天飞雪」。",  // news/2229、2292
  "广州站的 6 场演出吸引了超过 30 万名观众，其中跨城观演的比例高达 70%。",
  "2025 年 6 月在台北，整座城市变成了「五月天乐园 MAYDAYLAND」：公车、捷运、大巨蛋、师大附中门口都有五月天公仔。歌迷笑说：「五月天开唱，最忙的是歌迷。」",  // news/2171
  /* 嘉宾 */
  "悉尼 2025 年 2 月 22 日，五月天成为第一支在 Accor Stadium 开唱的华人乐团。周杰伦把那一年他在澳洲唯一的演出留给了这一场，同台超过 30 分钟。",  // news/2062
  "拉斯维加斯 2025 年 3 月 29 日成军日，五月天带着巨型五球、华丽舞台和环场巴士唱进 Allegiant Stadium。官网说，这是「从七号公园走到拉斯维加斯最大体育场」。",  // news/2093
  "新加坡 2025 年 1 月 12 日，孙燕姿当嘉宾。一年前她送过一个水果篮，纸条上写着「下次也要和你们一起看星星」，这个约定一年后实现了。",  // news/2020
  "2025 年 7 月台北大巨蛋的最终场，F4 合体唱了《流星雨》。官网说，这场合体「密谋了两年」。",  // news/2185
  "上海 2024 年 11 月的 11 场几乎场场有嘉宾：刘若英、任贤齐、陈绮贞、光良、Energy、丁当、告五人、ELLA、萧敬腾、刘雨昕、林俊杰……",  // news/1974
  "2026 年 5 月 9 日在鸟巢，周深和五月天合唱《达拉崩吧》，一只「巨龙」跟着出现在侏罗纪里。",  // news/2413
  "2026 年 3 月是五月天的生日月。在香港，他们用地道的菠萝包代替生日蛋糕，喝着好友周杰伦送来的饮料和全场干杯。",  // news/2379
  /* 点歌和现场 */
  "哈尔滨 2025 年 6 月，一位广东歌迷飞了 3000 公里，举着贴了「大蟑螂」的点歌牌——因为找不到广东有什么特产，就挑了个最大的。",  // news/2157
  "《回到那一天》每一场都会唱到《笑忘歌》，唱这首歌时阿信会按惯例请一位观众上台。高雄那场上台帮忙拍照的，是冠佑的女儿小蔷薇。",  // news/1820
  "2025 年 6 月 28 日是「5525+1」的首演。怪兽解释「+1」的意思是：「代表我们没有散」。",  // news/2172
  "2024 年的最后一天，除了桃园现场，五月天还同步上线了耗时 2 年、斥资 9000 万的《FLY TO 2025 线上跨年演唱会》，上线两小时观看次数就破了 250 万。",  // news/2008、2011
  "唱《恋爱ing》的时候，全场会一起比出 L-O-V-E；《离开地球表面》的前奏一响，就该跳起来了。",
];
