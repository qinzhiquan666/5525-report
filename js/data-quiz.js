/**
 * 题库 —— 想改题目、加选项，直接改这里。
 *
 * type 决定这道题的玩法：
 *   timeline  时光机：拨动操纵杆选年份
 *   single    单选（layout: list 竖排 / grid 多列 / band 五个人排一排）
 *   slider    拖动滑块，调荧光棒亮度，还可以换棒子的颜色
 *   door      任意门：从 162 场里随机抽一场
 *   blindbox  老头球盲盒：一口气抽出六个球，一共可以抽三次，最后自己挑一组留下（六个球和抽取概率见下面的 BLIND_BALLS）
 *   multi     多选，max 是最多选几项
 *   text      自由填写
 *
 * 选项上的其他字段用来算报告：rock 摇滚含量、heat 现场热血、keyword 关键词等。
 * cover 是选项旁边显示的图片（都在 images/ 文件夹里）：
 *   专辑     真实封面（来源 Apple Music）
 *   成员     演唱会合影里裁出来的头像，color 是他那个球的颜色
 *   点歌     这首歌收录的专辑和专辑封面，都在 data-songs.js 的 SONGS 里（选项直接从 data-setlist.js 的点歌记录里来，三个版本固定歌单里的歌都不放进点歌题）
 * swatch 是这张专辑封面的主色（从浅到深），图片加载不出来时用它顶上。
 */
const QUESTIONS = [
  {
    id: "era",
    type: "timeline",
    title: "你是哪一年掉进五月天的？",
    hint: "拨动时光机的操纵杆，停在你入坑的那一年",
    // 选好以后那个按钮上的字
    nextLabel: "让我们回到那一天",
    min: 1999,
    max: 2026,
    default: 2012,
    // 时间轴上的刻度：album 表示这一年发了这张专辑
    milestones: [
      { year: 1999, album: "第一张创作专辑", note: "《第一张创作专辑》发行，一切刚刚开始" },
      { year: 2000, album: "爱情万岁", note: "那年他们发出了《爱情万岁》" },
      { year: 2001, album: "人生海海", note: "那年他们发出了《人生海海》" },
      { year: 2003, album: "时光机", note: "那年他们发出了《时光机》" },
      { year: 2004, album: "神的孩子都在跳舞", note: "那年他们发出了《神的孩子都在跳舞》" },
      { year: 2006, album: "为爱而生", note: "那年他们发出了《为爱而生》" },
      { year: 2008, album: "后青春期的诗", note: "那年他们发出了《后青春期的诗》" },
      { year: 2011, album: "第二人生", note: "那年他们发出了《第二人生》" },
      { year: 2016, album: "自传", note: "那年他们发出了《自传》" },
      { year: 2023, note: "那年年底，5525 从台中起跑" },
      { year: 2024, note: "那一年，5525 走过了 10 座城市" },
      { year: 2025, note: "那一年，他们在台北大巨蛋连唱 8 场" },
      { year: 2026, note: "这一年，5525 在台北大巨蛋唱完了第 162 场" },
    ],
    // 没发专辑的年份显示这句话
    betweenNote: "那时最新的一张专辑是《{album}》",
    // 时间轴下面的一行小字
    footNote: "1997.3.29 五月天成军 · 1999.7.7 发行第一张专辑",
    // 年份区间 → 入坑时期（对应 data-results.js 里的 ERA_RULES），depth 是入坑深度
    ranges: [
      { id: "e1999", from: 1999, depth: 95 },
      { id: "e2004", from: 2004, depth: 80 },
      { id: "e2008", from: 2008, depth: 65 },
      { id: "e2012", from: 2012, depth: 50 },
      { id: "e2017", from: 2017, depth: 35 },
      { id: "e2023", from: 2023, depth: 20 },
    ],
  },
  {
    id: "album",
    type: "single",
    layout: "grid",
    title: "只能带一张专辑回到那一天",
    hint: "你会带走哪一张？",
    options: [
      { id: "a1999", label: "第一张创作专辑", note: "1999", rock: 70, tone: "初心", cover: "images/album-1999.jpg", swatch: ["#a9ecef", "#2b9db5"] },
      { id: "a2000", label: "爱情万岁", note: "2000", rock: 65, tone: "深情", cover: "images/album-2000.jpg", swatch: ["#e6f7fd", "#58b0dc"] },
      { id: "a2001", label: "人生海海", note: "2001", rock: 60, tone: "豁达", cover: "images/album-2001.jpg", swatch: ["#a9dcff", "#3c9d6a"] },
      { id: "a2003", label: "时光机", note: "2003", rock: 55, tone: "怀旧", cover: "images/album-2003.jpg", swatch: ["#ffe3b8", "#2f74d6"] },
      { id: "a2004", label: "神的孩子都在跳舞", note: "2004", rock: 90, tone: "热血", cover: "images/album-2004.jpg", swatch: ["#b6f2e6", "#138f8f"] },
      { id: "a2006", label: "为爱而生", note: "2006", rock: 75, tone: "浪漫", cover: "images/album-2006.jpg", swatch: ["#bfe6ea", "#0f5f66"] },
      { id: "a2008", label: "后青春期的诗", note: "2008", rock: 50, tone: "青春", cover: "images/album-2008.jpg", swatch: ["#dceb9e", "#4c7a2a"] },
      { id: "a2011", label: "第二人生", note: "2011", rock: 85, tone: "重来一次的勇气", cover: "images/album-2011.jpg", swatch: ["#ff93c6", "#14296b"] },
      { id: "a2016", label: "自传", note: "2016", rock: 80, tone: "倔强", cover: "images/album-2016.jpg", swatch: ["#fbfff0", "#a8cf5b"] },
    ],
  },
  {
    id: "member",
    type: "single",
    layout: "band",
    title: "最容易被谁击中？",
    hint: "五个人里，选一个",
    // 从左到右：玛莎、石头、阿信、怪兽、冠佑（阿信在中间）；color 是他那个球的颜色（和 data-art.js 里的 balls 对应）
    options: [
      { id: "masa", label: "玛莎", note: "贝斯", icon: "bass", photo: "images/member-masa.webp", color: "#ebcc3e" },
      { id: "stone", label: "石头", note: "吉他", icon: "guitar", photo: "images/member-stone.webp", color: "#1fa838" },
      { id: "ashin", label: "阿信", note: "主唱", icon: "mic", photo: "images/member-ashin.webp", color: "#e16a9f" },
      { id: "monster", label: "怪兽", note: "团长 · 吉他", icon: "guitar", photo: "images/member-monster.webp", color: "#d8311e" },
      { id: "ming", label: "冠佑", note: "鼓手", icon: "drum", photo: "images/member-ming.webp", color: "#25a7dd" },
    ],
  },
  {
    id: "live",
    type: "single",
    title: "现场的你是哪一种？",
    hint: "演唱会现场的你，最像哪一种？",
    options: [
      { id: "shout", label: "嗓子喊哑也要唱完全场", heat: 100, icon: "mic" },
      { id: "stick", label: "安可前就把荧光棒举好", heat: 85, icon: "stick" },
      { id: "record", label: "每一首都录下来，回家反复看", heat: 70, icon: "camera" },
      { id: "listen", label: "安静地听，把每一刻记在心里", heat: 65, icon: "heart" },
      { id: "bring", label: "牵着第一次来的朋友或家人", heat: 90, icon: "users" },
    ],
  },
  {
    id: "glow",
    type: "slider",
    title: "把荧光棒调到你的亮度",
    hint: "你的歌单里，五月天占多少？",
    minLabel: "偶尔听听",
    maxLabel: "歌单全是五月天",
    default: 60,
    // 官方荧光棒有五个颜色，每个颜色一张点亮后的图（images/stick-颜色.webp）；hue 是光晕从蓝色转到这个颜色要转的角度
    colors: [
      { id: "blue", label: "蓝色", hex: "#2f8ff0", hue: 0 },
      { id: "periwinkle", label: "蓝紫色", hex: "#7d9bf5", hue: 22 },
      { id: "violet", label: "紫色", hex: "#8f6cf0", hue: 48 },
      { id: "green", label: "绿色", hex: "#3fd6a0", hue: -66 },
      { id: "pink", label: "粉色", hex: "#ff6f91", hue: 132 },
    ],
    defaultColor: "blue",
  },
  {
    id: "day",
    type: "single",
    title: "最想回到的那一天？",
    hint: "如果有时光机，你最想回到和五月天有关的哪一天？",
    options: [
      { id: "firsthear", label: "第一次听到五月天的那天", icon: "headphones" },
      { id: "firstlive", label: "第一次看现场的那天", icon: "ticket" },
      { id: "rescued", label: "被一首歌接住的那天", icon: "umbrella" },
      { id: "together", label: "和某人一起合唱的那天", icon: "users" },
      { id: "thistour", label: "就在 5525 的某一天", icon: "star" },
    ],
  },
  {
    id: "door",
    type: "door",
    title: "穿过一道任意门",
    hint: `它会把你随机送去 5525 的 ${TOUR.totalShows} 场里的某一场`,
  },
  {
    id: "blindbox",
    type: "blindbox",
    title: "抽一组老头球盲盒",
    hint: "一口气抽出六个球，一共可以抽三次，最后挑一组带走。菜头粿是隐藏款，阿信球是稀有款。",
  },
  {
    id: "setlist",
    type: "multi",
    max: 3,
    title: "点歌环节",
    hint: "这些都是 5525 点歌环节里真的唱过的：只收五月天的歌，和固定歌单重复的、嘉宾唱的、翻唱别人的都去掉了，唱过的场数多的在前，一共 50 首。最多点 3 首，你最想在现场听到哪几首？",
    // 选项从 data-setlist.js 里来：162 场的点歌环节里真的唱过的歌（REQUEST_SONGS，唱过的场数多的在前）。
    // 2026-12-27 照反馈筛过一遍：① 不是五月天的歌去掉（嘉宾唱的、翻唱别人的——歌手栏不是五月天的都算）；
    // ② 和固定歌单有冲突的去掉——只留「从没进过主歌单/安可/嘉宾这些环节、只在点歌环节唱过」的歌（ONLY_REQUEST），
    //    这样不管去哪一场都不会「不用点就能听到」；这样筛完是 41 首，不足的从剩下的五月天歌里按点歌场数从多到少补足到 50。
    // ③ 固定歌单里的歌（FIXED_SONGS：按版本看，主歌单、收尾里一半以上的场次都唱的，安可里八成以上都唱的——
    //    《突然好想你》《转眼》《任意门》《倔强》《笑忘歌》这些）本来就不在 REQUEST_SONGS 里。
    // 专辑、封面在 data-songs.js 的 SONGS 里；这里的 rock 是报告里算"摇滚含量"用的数，keyword 是关键词页用的词
    options: (() => {
      const mayday = (title) => {
        const s = SONGS[title];
        return !s || !s[6] || String(s[6]).indexOf("五月天") >= 0;
      };
      const core = REQUEST_SONGS.filter((title) => ONLY_REQUEST.has(title) && mayday(title));
      const rest = REQUEST_SONGS.filter((title) => !ONLY_REQUEST.has(title) && mayday(title));
      const PICK = {
        "什么歌": { rock: 40 },
        "顽固": { id: "wg", rock: 80 },
        "对你爱不完": { rock: 70, keyword: "爱不完" },
        "洗衣机": { id: "xyj", rock: 45 },
        "浪子心声": { rock: 20 },
        "勇敢": { id: "yj", rock: 85 },
        "左键": { rock: 50 },
        "不见不散": { rock: 45 },
        "闯": { id: "chuang", rock: 75 },
        "啾啾啾": { rock: 65 },
        "生存以上生活以下": { rock: 60, keyword: "生活" },
        "虚弱": { rock: 35 },
        "如果还有明天": { rock: 90, keyword: "明天" },
        "happy.BIRTH.day": { rock: 45 },
        "你是我的眼": { rock: 25, keyword: "看见" },
        "我": { rock: 55 },
        "哄我入睡": { rock: 20, keyword: "入睡" },
        "明白": { rock: 30 },
        "出头天": { rock: 90 },
        "你是唯一": { rock: 25 },
        "忘词": { rock: 35 },
        "米老鼠": { rock: 20 },
        "好不好": { rock: 30 },
        "开天窗": { rock: 60 },
        "别惹我": { rock: 80 },
        "咸鱼": { rock: 30 },
        "三个傻瓜": { rock: 50, keyword: "傻瓜" },
        "小护士": { rock: 70 },
        "摇滚本事": { rock: 95 },
        "爆肝": { rock: 90 },
        "歪腰": { rock: 80 },
        "武装": { rock: 70 },
        "生活": { rock: 60 },
        "人生有限公司": { rock: 55 },
        "兄弟": { rock: 60 },
        "如果可以": { rock: 10 },
        "王妃": { rock: 85 },
      };
      return core.concat(rest).slice(0, 50).map((title, i) => {
        const info = songInfo(title);
        return Object.assign(
          { id: `s${i}`, label: title, album: info ? info.album : "5525 点歌环节", cover: info ? info.cover : "", rock: 50, keyword: title },
          PICK[title] || {},
        );
      });
    })(),
  },

  {
    id: "message",
    type: "text",
    title: "最后，留下一句话",
    hint: "想对五月天说，或想对五年后的自己说",
    placeholder: "写在这里的话，会出现在你的报告里",
    maxLength: 60,
  },
];

/**
 * 老头球盲盒的六个球（形状在 data-art.js 的 ART.grand 里）。weight 是抽取概率的权重：
 * 四个普通款各 22，稀有款阿信球 9，隐藏款菜头粿 3（加起来 100）。改这里的数字就能调概率。
 */
const BLIND_BALLS = [
  { key: "ming", name: "冠佑球", color: "蓝", weight: 22, note: "金丝方框眼镜，一把海象白胡子" },
  { key: "masa", name: "玛莎球", color: "黄", weight: 22, note: "眯着眼张嘴笑" },
  { key: "monster", name: "怪兽球", color: "红", weight: 22, note: "绿眼睛，白胡子" },
  { key: "stone", name: "石头球", color: "绿", weight: 22, note: "两个挨在一起的小红圆眼" },
  { key: "ashin", name: "阿信球", color: "粉", weight: 9, rare: true, note: "稀有款：青色的椭圆眼，笑成一条波浪线" },
  { key: "caotouguai", name: "菜头粿", color: "红 + 橙", weight: 3, hidden: true, note: "隐藏款：戴着橙色头盔和护目镜" },
];

// 任意门里的寄语：门开了以后，再点一下门里的海报，会跳到一张大卡片，上面就是这两句。
// attended 是那一天你在场时说的，missed 是不在场时说的（{city}、{no} 会换成那一场的城市和场序）；lines 是通用的一句。
// 两句各抽一条：同一个人、同一场永远是同一句；去过的地方不同的人，同一场拿到的也不一样。
// 都是自己写的话，不引用歌词
const DOOR_NOTES = {
  attended: [
    "{city}的这一晚，灯亮起来的时候，你也在。",
    "巡演第 {no} 场，你把这一天的声音带回了家。",
    "这一天的安可，你也跟着喊了；门里都还记得。",
    "你在{city}举过荧光棒的那一晚，一直亮到现在。",
    "{city}那天的票根，你大概还留着吧；门这边也替你收了一张。",
    "巡演第 {no} 场，你唱哑了没有？没哑的话，那天一定还不够尽兴。",
    "这一天散场以后，你走了很长一段路，歌还在耳机里。",
    "你在场，所以这一场不只是新闻里的一个数字。",
    "那晚从{city}的场馆走出来，世界和进去的时候有点不一样。",
  ],
  missed: [
    "这一天你不在{city}，但这一天一直替你留着。",
    "巡演第 {no} 场，你隔着屏幕，也把歌唱完了。",
    "没赶上的那一晚，不算错过；歌还在，人也还在。",
    "这一天的风你没吹到，可下一场的灯，会为你亮。",
    "巡演第 {no} 场，你没有坐在{city}的观众席上；不过心里那首点歌，你早就点过了。",
    "这一场你是后来才补看的；迟到的歌迷，唱歌一样大声。",
    "{city}这一天的安可，你没听到；不过安可这种东西，从来不怕晚。",
    "错过的是这一天，不是五月天；下回开场前，记得早点到。",
    "门里的这一天你不在，门外的每一天，你都还在。",
  ],
  lines: [
    "回到那一天，记得替现在的自己，多看一眼。",
    "时光机只能看，不能改；可你现在带来的这颗心，是新的。",
    "别急着长大，那一天的你已经做得很好了。",
    "如果只能带一句话回去，就说：后来一切都好。",
    "门的那一边，他们还在唱；门的这一边，你还在听。",
    "有些日子回不去，但可以一遍一遍地想。",
    "你为了喜欢一件事走过的路，每一步都算数。",
    "那天没说出口的话，今天就说了吧。",
    "喜欢一个乐团这么多年，不叫坚持，叫习惯。",
    "你不必一直很坚强，偶尔也可以只是坐在观众席里。",
    "从七号公园到今天，他们没散；你也没有走开。",
    "把那天的荧光棒收好，它还亮着。",
    "回忆不是用来住的，是用来充电的。",
    "长大以后的某一天，你也会替另一个人留住今天。",
    "歌唱到最后一首的时候，记得看一下身边的人。",
    "下一次灯亮起来的时候，记得早一点到场。",
  ],
};
