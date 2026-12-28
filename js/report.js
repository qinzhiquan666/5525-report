/**
 * 报告计算：把"选了哪些场 + 答了哪些题"变成报告需要的全部数字和文案。
 * 页面（app.js）和长图（poster.js）都只读这里算出来的结果。
 */

/* ---------- 日期和数字 ---------- */

const DAY_MS = 86400000;
const WEEKDAY_CHARS = "日一二三四五六";

function parseISODate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function pad3(n) {
  return String(n).padStart(3, "0");
}

/** 2024-05-18 → 2024.05.18 */
function fmtDate(iso) {
  const d = parseISODate(iso);
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
}

/** 2024-05-18 → 5.18 */
function fmtShort(iso) {
  const d = parseISODate(iso);
  return `${d.getMonth() + 1}.${pad2(d.getDate())}`;
}

/** 2024-05-18 → 六 */
function weekdayOf(iso) {
  return WEEKDAY_CHARS[parseISODate(iso).getDay()];
}

function daysBetween(a, b) {
  return Math.round((parseISODate(b) - parseISODate(a)) / DAY_MS);
}

function fmtNum(n) {
  return Number(n).toLocaleString("en-US");
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

/** 两个场馆之间的大圆距离（公里） */
function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** 可复现的随机数（同一种子每次得到同一串数），用来画星空和人群 */
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 把一段文字变成 0 到 1 之间的小数：同样的选择永远得到同样的彩蛋 */
function hash01(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i += 1) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return ((h >>> 0) % 100000) / 100000;
}

/** 同上，换一个搅得更匀的算法（FNV-1a）：分寄语、分彩蛋都用它，不同的人更容易分到不同的那一条 */
function fnv01(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 4294967296;
}

/* ---------- 把场次清单展开成逐场列表 ---------- */

// no 是巡演的第几场，day 是起跑后的第几天（起跑当天为第 0 天）
// date 是实际演出日期，planned 是原定日期（没改过期的两者相同）
const SHOWS = STOPS.reduce(
  (all, stop) =>
    all.concat(
      stop.dates.map((planned) => {
        const date = (stop.moved && stop.moved[planned]) || planned;
        return { id: `${stop.id}@${planned}`, stop, date, planned };
      }),
    ),
  [],
)
  // 同一天有两场时，按原定日期排先后
  .sort((a, b) => a.date.localeCompare(b.date) || a.planned.localeCompare(b.planned))
  .map((show, i) => ({ ...show, no: i + 1, day: daysBetween(TOUR.startDate, show.date) }));

STOPS.forEach((stop) => {
  stop.shows = SHOWS.filter((show) => show.stop === stop);
  stop.firstNo = stop.shows[0].no;
  stop.lastNo = stop.shows[stop.shows.length - 1].no;
});

/** 2024-05-18 → 24.5.18 北京（报告里写"是哪一场"用的） */
function showWhere(show) {
  const d = parseISODate(show.date);
  return `${String(d.getFullYear()).slice(2)}.${d.getMonth() + 1}.${d.getDate()} ${show.stop.city}`;
}

/** 这一场在歌单数据里的键：实际演出日期；同一天有两场时，后一场是"日期#2" */
function showKey(show) {
  const sameDay = SHOWS.filter((item) => item.date === show.date);
  return `${show.date}${sameDay.length > 1 && sameDay[1] === show ? "#2" : ""}`;
}

/** 这一场是三个版本里的哪一个（版本在 data-setlist.js 的 SETLIST.versions 里） */
function versionOf(show) {
  const key = (SETLIST.shows[showKey(show)] || {}).version || "base";
  return { key, name: SETLIST.versions[key].label };
}

/** 一段是哪一类（只用来定唱片墙上纸条和亮边的颜色）：主歌单和收尾都算"固定歌单" */
const PART_SHELF = { main: "fixed", post: "fixed", request: "request", encore: "encore", guest: "guest", extra: "extra" };
const PART_TAG = { main: "主歌单", post: "收尾", request: "点歌", encore: "安可", guest: "嘉宾合唱", extra: "其它" };

/**
 * 这一场按记录唱了什么：data-setlist.js 里的那一条，一段一段的（串烧还是连在一起的一组）。
 * 票根翻开以后的"场次信息"用它来列整场歌单
 */
function setlistOfShow(show) {
  const record = SETLIST.shows[showKey(show)] || {};
  return { key: showKey(show), version: versionOf(show), parts: record.parts || [], note: record.note || "", source: record.source || "" };
}

/**
 * 这一场唱的每一首，摊平成一首一首：串烧拆开，每一首都知道自己在哪一段、是不是和嘉宾一起唱的、有没有特别说明。
 * 开场嘉宾唱的是他们自己的歌，不算进五月天的歌单（includeOpening 为 true 的时候才带上）
 */
function songsOfShow(show, includeOpening = false) {
  const list = setlistOfShow(show);
  const seen = new Set();
  const songs = [];
  list.parts.forEach((part) => {
    if (part.part === "opening" && !includeOpening) return;
    part.songs.forEach((song) => {
      // 一首（字符串）、一组串烧（数组），或者带着嘉宾和说明的 { songs, with, note }
      const extra = typeof song === "object" && !Array.isArray(song) ? song : {};
      const titles = typeof song === "string" ? [song] : [].concat(extra.songs || song);
      titles.forEach((title) => {
        songs.push({
          title,
          part: part.part,
          label: part.label,
          medley: titles.length > 1,
          with: extra.with || "",
          note: extra.note || "",
          // 这一场里前面已经唱过一遍（比如组曲里唱过，安可又唱了一遍）
          again: seen.has(title),
        });
        seen.add(title);
      });
    });
  });
  return { ...list, songs };
}

/**
 * 这一巡的唱片行里一共有哪些唱片：162 场里唱过的每一首歌（开场嘉宾唱的不算）。
 * shelf 是它最常在哪一类环节里唱（只用来定颜色），contexts 是它还在哪些环节里出现过，
 * people 是和它一起唱过的嘉宾，fixedIn 是它排进了哪几个版本的固定歌单（主歌单或收尾里，那个版本一半以上的场次都唱）
 */
let CATALOG = null;
function buildCatalog() {
  if (CATALOG) return CATALOG;
  const books = new Map();
  const add = (title) => {
    if (!books.has(title)) books.set(title, { title, parts: {}, people: [], shows: [], fixed: {} });
    return books.get(title);
  };
  SHOWS.forEach((show) => {
    const { songs, version } = songsOfShow(show);
    const once = new Set();
    songs.forEach((song) => {
      const book = add(song.title);
      book.parts[song.part] = (book.parts[song.part] || 0) + 1;
      if (song.with && book.people.indexOf(song.with) === -1) book.people.push(song.with);
      if (!once.has(song.title)) {
        once.add(song.title);
        book.shows.push(show);
      }
      // 排在主歌单或收尾里的，记一笔是哪个版本、在点歌之前还是之后
      if (song.part === "main" || song.part === "post") {
        book.fixed[version.key] = book.fixed[version.key] || { before: 0, after: 0 };
        book.fixed[version.key][song.part === "main" ? "before" : "after"] += 1;
      }
    });
  });
  // 每个版本一共多少场：一场一场都唱的才算排进了那个版本的固定歌单
  const showsOf = {};
  SHOWS.forEach((show) => {
    const key = versionOf(show).key;
    showsOf[key] = (showsOf[key] || 0) + 1;
  });
  const order = Object.keys(SETLIST.versions);
  CATALOG = [...books.values()].map((book) => {
    const parts = Object.keys(book.parts).sort((a, b) => book.parts[b] - book.parts[a]);
    const contexts = [];
    parts.forEach((part) => {
      const key = PART_SHELF[part] || "extra";
      if (contexts.indexOf(key) === -1) contexts.push(key);
    });
    const fixedIn = Object.keys(book.fixed)
      .filter((key) => {
        const count = book.fixed[key].before + book.fixed[key].after;
        return count >= (showsOf[key] || 1) * 0.5;
      })
      .sort((a, b) => order.indexOf(a) - order.indexOf(b))
      .map((key) => ({ key, name: SETLIST.versions[key].label, stage: book.fixed[key].before >= book.fixed[key].after ? "点歌环节之前" : "点歌环节之后" }));
    return { title: book.title, shelf: PART_SHELF[parts[0]] || "extra", contexts, people: book.people, shows: book.shows, fixedIn };
  });
  return CATALOG;
}

/**
 * 歌单唱片行：去过的每一场，按这一场的完整歌单一首一首数过去，听过的唱片亮着，没听过的还暗着。
 * wishedTitles 是点歌那道题里自己点的歌
 */
function buildLibrary(picked, wishedTitles) {
  const catalog = buildCatalog();
  const heard = new Map();
  picked.forEach((show) => {
    songsOfShow(show).songs.forEach((song) => {
      const item = heard.get(song.title) || { title: song.title, count: 0, again: 0, shows: [], tags: [] };
      // 同一场里唱了两遍（比如组曲里唱过，安可又唱了一遍）只算听过一场
      if (song.again) item.again += 1;
      else {
        item.shows.push(show);
        item.count += 1;
      }
      const tag = PART_TAG[song.part] || "其它";
      if (item.tags.indexOf(tag) === -1) item.tags.push(tag);
      if (song.with && item.tags.indexOf(`和${song.with}`) === -1) item.tags.push(`和${song.with}`);
      heard.set(song.title, item);
    });
  });

  const showCount = picked.length;
  const shelves = SHELVES.map((shelf) => {
    const books = catalog
      .filter((book) => book.shelf === shelf.key)
      .map((book) => {
        const item = heard.get(book.title);
        return {
          title: book.title,
          shelf: shelf.key,
          contexts: book.contexts,
          people: book.people,
          onTour: book.shows.length,
          fixedIn: book.fixedIn,
          heard: Boolean(item),
          count: item ? item.count : 0,
          again: item ? item.again : 0,
          unsure: false,
          when: item ? item.shows.map((s) => showWhere(s)).join("、") : "",
          tags: item ? item.tags : [],
          wished: wishedTitles.indexOf(book.title) !== -1,
        };
      });
    const lit = books.filter((book) => book.heard).length;
    return { ...shelf, books, total: books.length, heard: lit };
  });

  const total = shelves.reduce((sum, shelf) => sum + shelf.total, 0);
  const heardCount = shelves.reduce((sum, shelf) => sum + shelf.heard, 0);
  let percent = Math.round((heardCount / total) * 100);
  if (heardCount && !percent) percent = 1;
  if (heardCount < total && percent === 100) percent = 99;

  // 这一巡现场一共唱过多少首曲目、这个人点亮了多少首：不分类，页面和长图都只说这两件事
  const all = shelves.reduce((list, shelf) => list.concat(shelf.books), []);
  // 点亮了的排在前面（听得越多的越靠前），没点亮的跟在后面
  const lit = all.filter((book) => book.heard).sort((a, b) => b.count - a.count);
  const summary = {
    headline: showCount ? `这一巡现场演唱过 ${total} 首曲目，你点亮了 ${heardCount} 首` : `这一巡现场演唱过 ${total} 首曲目，你还没有点亮`,
    rest: total - heardCount,
  };
  // 点的歌里现场听到的有哪几首、没听到的有哪几首（寄语里用）
  const wished = wishedTitles.filter((title) => heard.has(title));
  const missed = wishedTitles.filter((title) => !heard.has(title));

  return {
    shelves,
    books: lit.concat(all.filter((book) => !book.heard)),
    total,
    heardCount,
    percent,
    unknown: 0,
    unsure: false,
    summary,
    wished,
    missed,
  };
}
/* ---------- 报告 ---------- */

/**
 * 老头球盲盒的结果：一共可以抽三组，最后自己挑一组留下。
 * draws 是每一组抽到的六个球（按抽的先后，每一项是六个球的 key），pick 是留下了第几组（从 0 数；没挑过就当是最后一组）
 */
function buildBlindbox(draws, pick = -1) {
  const sets = (draws || []).filter((keys) => keys && keys.length);
  const index = sets.length ? clamp(pick < 0 || pick >= sets.length ? sets.length - 1 : pick, 0, sets.length - 1) : 0;
  const of = (keys) => (keys || []).map((key) => BLIND_BALLS.find((ball) => ball.key === key)).filter(Boolean);
  const kept = of(sets[index]);
  const hidden = kept.some((ball) => ball.hidden);
  const rare = kept.some((ball) => ball.rare && !ball.hidden);
  const distinct = new Set(kept.map((ball) => ball.key)).size;
  const more = sets.length > 1;
  const look = describeBalls(kept);
  // 总结按这一组实际抽到的球来写：谁来了几个、来了几种、有没有隐藏款或稀有款
  let line = "";
  if (kept.length) {
    line = `${more ? `${sets.length} 组里你留下了第 ${index + 1} 组，` : "一口气抽出的六个球里，"}${look.list}；${look.flavor}。`;
    // 没留下的那几组里有隐藏款或稀有款的话，顺带提一句
    const others = sets.filter((_, i) => i !== index).map(of);
    if (!hidden && others.some((balls) => balls.some((ball) => ball.hidden))) line += " 有一组其实抽到了菜头粿，被你放走了。";
    else if (!hidden && !rare && others.some((balls) => balls.some((ball) => ball.rare))) line += " 有一组其实抽到了阿信球，被你放走了。";
  }
  return { kept, draws: kept.length, round: sets.length, sets: sets.length, setsList: sets.map(of), pick: index, hidden, rare, distinct, counts: look.counts, top: look.top, line, headline: look.headline };
}

/**
 * 按一组球实际的样子来描述：数一数每种各有几个，再说一句这一组的特点。
 *   list      "玛莎球 3 个、阿信球 2 个、石头球 1 个"
 *   flavor    这一组的特点（四个人到齐了 / 谁特别多 / 六种各一个……）
 *   headline  页面上的一句话标题
 */
function describeBalls(balls) {
  const counts = BLIND_BALLS.map((ball) => ({ ball, n: balls.filter((item) => item.key === ball.key).length })).filter((item) => item.n > 0);
  if (!counts.length) return { counts: [], list: "", flavor: "", headline: "" };
  const list = counts.map(({ ball, n }) => `${ball.name} ${n} 个`).join("、");
  const top = counts.reduce((best, item) => (item.n > best.n ? item : best), counts[0]);
  const regular = counts.filter(({ ball }) => !ball.hidden && !ball.rare).length;
  // 五个成员到了几个（不算隐藏款菜头粿）
  const members = counts.filter(({ ball }) => !ball.hidden).length;
  const hidden = counts.some(({ ball }) => ball.hidden);
  const rare = counts.some(({ ball }) => ball.rare);
  const kinds = counts.length;
  let flavor;
  if (kinds === 6) flavor = "六种各一个，整整齐齐";
  else if (top.n === 6) flavor = "算是被它包场了";
  else if (top.n >= 4) flavor = "数它最多，几乎包场";
  else if (top.n === 3) flavor = "数它最黏你";
  else if (members === 5) flavor = "五个人的球都在这一组里";
  else if (regular === 4) flavor = "冠佑、玛莎、怪兽、石头四个人都到齐了";
  else if (kinds === 2) flavor = "这一组只抽到了两种";
  else flavor = "谁多谁少全看手气";
  if (hidden && kinds !== 6) flavor += "，隐藏款菜头粿也混在里面";
  else if (rare && top.n < 3 && regular < 4 && kinds !== 2) flavor += "，稀有款阿信球也在";
  let headline;
  if (hidden) headline = "隐藏款被你抽到了";
  else if (top.n >= 3) headline = `这一组，${top.ball.name}来了 ${top.n} 个`;
  else if (kinds === 6) headline = "六个球，六种各一个";
  else if (members === 5) headline = "五个人都到了";
  else if (regular === 4) headline = "四个人都到了";
  else if (rare) headline = "阿信球也在这一组里";
  else headline = `六个球，${kinds} 种老头球`;
  return { counts, top, list, flavor, headline };
}
/**
 * 报告里每一页的寄语：点章节旁边那首歌的名字，翻出一张卡片，上面就是这几句。
 * 第一句围着这个人的结果写（去了几场、哪几座城、点亮了多少首、留下了哪几个球……），所以每个人的都不一样；
 * 第二句从几句通用的话里按这个人去过哪几场挑一句。词在 data-results.js 的 PAGE_NOTES 里
 */
function pageNoteOf(key, report) {
  const note = PAGE_NOTES[key];
  if (!note) return null;
  const tails = note.tails || [""];
  const tail = tails[Math.floor(fnv01(`${report.picked.map((show) => show.id).join(",")}|${key}|寄语`) * tails.length) % tails.length];
  return {
    head: note.head,
    lines: [note.lead(report), tail],
    song: note.song || (SECTION_SONGS.useSongTitles ? SECTION_SONGS[key] : ""),
  };
}

/**
 * 安可那一段：点亮荧光棒以后，把整篇报告收个尾。三句话——你到场的情况、这份报告里最亮的两三处、下一场的约定
 */
function encoreNote(r) {
  const lib = r.library;
  let opening;
  if (!r.showCount) opening = `${TOUR.totalShows} 场你都在屏幕前，可这份报告里，每一页都有你。`;
  else if (r.showCount === 1) opening = `在${r.firstShow.stop.city}的那一个晚上，你把 5525 的第 ${r.firstShow.no} 场收进了回忆。`;
  else opening = `${fmtDate(r.firstShow.date)} 到 ${fmtDate(r.lastShow.date)}，${r.showCount} 场、${r.cityCount} 座城市${r.hasAbroad ? "，连国境线都跨过去了" : ""}。`;
  // 最亮的两三处：按这个人的结果挑
  const picks = [];
  picks.push(lib.heardCount ? `这一巡的 ${lib.total} 首曲目，你在现场点亮了 ${lib.heardCount} 首${lib.heardCount >= lib.total ? "，一首都没落下" : ""}` : `这一巡的 ${lib.total} 首曲目，还等着你去现场点亮`);
  const missed = r.library.missed || [];
  if (missed.length) picks.push(`你点的${missed.map((title) => `《${title}》`).join("")}这次没唱到，下次接着点`);
  if (r.blindbox.kept.length) picks.push(`老头球留下了${r.blindbox.counts.map(({ ball, n }) => `${ball.name}${n > 1 ? `×${n}` : ""}`).join("、")}`);
  if (r.doorShow) picks.push(`任意门把你送回了 ${fmtDate(r.doorShow.date)} 的${r.doorShow.stop.city}`);
  if (r.fullStops.length) picks.push(`${r.fullStops.map((stop) => stop.city).join("、")}的每一场你都在`);
  picks.push(`称号是「${r.title.name}」`);
  const middle = picks.slice(0, 3).join("；");
  let closing;
  if (r.picked.some((show) => show.date === TOUR.endDate)) closing = "5525 的最后一场你也唱到了。下一轮巡演的第一排，还给你留着位置。";
  else if (r.yearsAsFan >= 20) closing = "认识了二十多年，前奏一响还是会起鸡皮疙瘩。下一场，接着一起唱。";
  else if (r.era.id === "e2023") closing = "5525 才认识他们，一点也不晚：歌一直都在，往后的每一场都来得及。下一场，现场见。";
  else if (!r.showCount) closing = "下一段路开始之前，先把自己照顾好。下一次灯亮起来的时候，把人也带到。";
  else closing = `从《${r.picks.album.label}》听到 5525，你一直在。下一场，现场见。`;
  return [opening, `${middle}。`, closing];
}

/** 票根按站归在一起（时间顺序）：同一个场馆的几场排成一行，一眼看全自己去过哪些场次 */
function groupStubs(picked) {
  const groups = [];
  picked.forEach((show) => {
    const last = groups[groups.length - 1];
    if (last && last.stop.id === show.stop.id) last.shows.push(show);
    else groups.push({ stop: show.stop, shows: [show] });
  });
  return groups;
}
/**
 * 任意门里的寄语：一句和这一天有关的（在场的、不在场的各说各的），加一句回到那一天想说的话。
 * 同一个人、同一场，寄语是固定的；换一个人（salt 是这个人去过的场次），同一场的寄语也不一样。
 * 词在 data-quiz.js 的 DOOR_NOTES 里
 */
function doorNoteOf(show, attended, salt = "") {
  const list = attended ? DOOR_NOTES.attended : DOOR_NOTES.missed;
  const pick = (items, tag) => items[Math.floor(fnv01(`${show.id}|${salt}|${tag}`) * items.length) % items.length];
  return {
    head: attended ? "写给这一天在场的你" : "写给这一天不在场的你",
    lines: [pick(list, "那一天").replace("{city}", show.stop.city).replace("{no}", String(show.no)), pick(DOOR_NOTES.lines, "这一句")],
  };
}

/** 阿信的生日：12 月 6 日。2025 年的这一天他在广州唱 5525，选了这一场的人，报告结尾会多一个大彩蛋 */
const BIRTHDAY_SHOW = "guangzhou-2025@2025-12-06";

function buildReport({ selected, answers, message, nickname, eraYear, glow, doorShowId, setlist, stickColor, bbDraws, bbPick, stamp }) {
  /* 足迹 */
  const picked = SHOWS.filter((show) => selected.has(show.id));
  const showCount = picked.length;
  const birthday = selected.has(BIRTHDAY_SHOW);

  // 同一站里连续去的几场合并成一次"到访"
  const visits = [];
  picked.forEach((show) => {
    const last = visits[visits.length - 1];
    if (last && last.stop.id === show.stop.id) {
      last.count += 1;
      last.last = show.date;
    } else {
      visits.push({ stop: show.stop, count: 1, first: show.date, last: show.date });
    }
  });

  const cityCountOf = new Map();
  visits.forEach((visit) => cityCountOf.set(visit.stop.city, (cityCountOf.get(visit.stop.city) || 0) + visit.count));
  const cities = [...cityCountOf].map(([name, count]) => ({ name, count }));

  const legs = [];
  for (let i = 1; i < visits.length; i += 1) {
    const from = visits[i - 1].stop;
    const to = visits[i].stop;
    if (from.city !== to.city) {
      legs.push({ from: from.city, to: to.city, km: Math.round(distanceKm(from, to)) });
    }
  }
  const distance = legs.reduce((sum, leg) => sum + leg.km, 0);
  const hasAbroad = picked.some((show) => show.stop.abroad);
  const nestCount = picked.filter((show) => show.stop.venue === "国家体育场（鸟巢）").length;
  const fullStops = STOPS.filter((stop) => stop.shows.every((show) => selected.has(show.id)));

  const firstShow = picked[0] || null;
  const lastShow = picked[picked.length - 1] || null;

  /* 答题 */
  const eraQuestion = QUESTIONS.find((item) => item.id === "era");
  const era = eraQuestion.ranges.find((range) => range.id === answers.era) || eraQuestion.ranges[0];
  const answerOf = (qid) => {
    const question = QUESTIONS.find((item) => item.id === qid);
    return question.options.find((option) => option.id === answers[qid]) || question.options[0];
  };
  const album = answerOf("album");
  const member = answerOf("member");
  const live = answerOf("live");
  const day = answerOf("day");

  const fanYear = clamp(Number(eraYear) || 2012, 1999, 2026);
  const yearsAsFan = Number(TOUR.endDate.slice(0, 4)) - fanYear;
  const light = clamp(Number(glow) || 0, 0, 100);

  const setlistQuestion = QUESTIONS.find((item) => item.id === "setlist");
  const songs = (setlist || [])
    .map((id) => setlistQuestion.options.find((option) => option.id === id))
    .filter(Boolean)
    .slice(0, setlistQuestion.max);
  const firstSong = songs[0] || null;

  const doorShow = SHOWS.find((show) => show.id === doorShowId) || null;

  /* 四条属性和等级 */
  const traits = {
    breadth: clamp(showCount * 9 + Math.max(0, cities.length - 1) * 9, 0, 100),
    depth: clamp(era.depth + (light - 50) / 5, 0, 100),
    heat: clamp(live.heat + light * 0.15, 0, 100),
    rock: Math.round((album.rock + (firstSong ? firstSong.rock : album.rock)) / 2),
  };
  const points = clamp(
    Math.min(30, showCount * 3) +
      Math.min(20, Math.max(0, cities.length - 1) * 5) +
      (hasAbroad ? 10 : 0) +
      Math.round(era.depth * 0.2) +
      Math.round(live.heat * 0.1) +
      Math.round(traits.rock * 0.1) +
      Math.round(light * 0.1) +
      1,
    0,
    100,
  );
  const level = clamp(1 + Math.floor(points / 10), 1, 10);
  const levelName = LEVEL_NAMES.find(([min]) => level >= min)[1];

  /* 称号、徽章、关键词、一句话 */
  const eraRule = ERA_RULES[era.id] || Object.values(ERA_RULES)[0];
  const dayTheme = DAY_THEMES[day.id] || Object.values(DAY_THEMES)[0];
  const blind = buildBlindbox(bbDraws, bbPick);
  const doorAttended = doorShow ? selected.has(doorShow.id) : false;
  const badgeContext = {
    picked,
    showCount,
    cityCount: cities.length,
    hasAbroad,
    nestCount,
    fullStops,
    era,
    glow: light,
    yearsAsFan,
    fanYear,
    spanDays: firstShow ? daysBetween(firstShow.date, lastShow.date) : 0,
    editions: picked.filter((show) => versionOf(show).key !== "base").length,
    doorAttended,
    blindbox: blind,
    setlistCount: songs.length,
    setlistMax: setlistQuestion.max,
    level,
    hasMessage: Boolean((message || "").trim()),
  };
  // 称号：按足迹来定。除了上面这些，再看是哪几座城（场次最多的是哪一座）、哪几年、最多连着去了几天、
  // 赶上了哪些特别的日子（首场、末场、5525+1 / 5525+2 的首唱场、生日场）、只看了一场的话是哪一天（规则在 data-results.js 的 TITLES）
  const topCity = cities.length ? cities.reduce((most, city) => (city.count > most.count ? city : most)) : null;
  let streak = 0;
  let run = 0;
  picked.forEach((show, i) => {
    const gap = i ? daysBetween(picked[i - 1].date, show.date) : NaN;
    run = gap === 1 ? run + 1 : gap === 0 ? run : 1;
    streak = Math.max(streak, run);
  });
  const one = showCount === 1 ? picked[0] : null;
  // 5525+1、5525+2 各自的首唱场（那个版本的第一场）
  const premieres = ["plus1", "plus2"]
    .map((key) => SHOWS.find((show) => versionOf(show).key === key))
    .filter((show) => show && selected.has(show.id))
    .map((show) => versionOf(show).key);
  const titleContext = {
    ...badgeContext,
    maxInCity: topCity ? topCity.count : 0,
    abroadCities: [...new Set(picked.filter((show) => show.stop.abroad).map((show) => show.stop.city))],
    topCity,
    cityNames: cities.map((city) => city.name),
    years: [...new Set(picked.map((show) => show.date.slice(0, 4)))],
    streak,
    weekdays: picked.map((show) => weekdayOf(show.date)),
    has: {
      opening: picked.some((show) => show.no === 1),
      finale: picked.some((show) => show.no === SHOWS.length),
      premieres,
      birthday,
    },
    monthDay: one ? one.date.slice(5) : "",
    weekday: one ? weekdayOf(one.date) : "",
    rescheduled: picked.some((show) => show.planned !== show.date),
  };
  const titleRule = TITLES.find((rule) => rule.when(titleContext)) || TITLES[TITLES.length - 1];
  // 称号和那句话可以是现成的字，也可以是照着这个人的足迹现写的（规则里写的是函数）
  const write = (value) => (typeof value === "function" ? value(titleContext) : value);
  const title = { id: titleRule.id, name: write(titleRule.name), desc: write(titleRule.desc) };
  const badges = BADGES.map((badge) => ({ name: badge.name, desc: badge.desc, earned: badge.when(badgeContext) }));
  const earned = badges.filter((badge) => badge.earned).length;

  const footprintKeyword =
    showCount === 0 ? "云端同频" : hasAbroad ? "环球奔赴" : cities.length >= 2 ? "跨城奔赴" : "赴约";
  const keywords = [footprintKeyword, firstSong ? firstSong.keyword : album.tone, dayTheme.keyword];

  let footprintLine;
  if (showCount === 0) {
    footprintLine = `${TOUR.totalShows} 场你都没能到场，但这首歌里一直有你的声音。`;
  } else if (showCount === 1) {
    footprintLine = `在 ${TOUR.totalShows} 场里，你在${cities[0].name}到场了一次。一次，就够你循环很久。`;
  } else if (cities.length === 1) {
    footprintLine = `你把 ${showCount} 次「回到那一天」，都留在了${cities[0].name}。`;
  } else if (hasAbroad) {
    footprintLine = `为了回到那一天，你跨过 ${cities.length} 座城市、到场 ${showCount} 次，连国境线都没拦住你。`;
  } else {
    footprintLine = `为了回到那一天，你跨过 ${cities.length} 座城市、到场 ${showCount} 次。`;
  }

  const songTitles = songs.map((song) => `《${song.label}》`);
  let encoreLine = "";
  if (songTitles.length === 1) encoreLine = `安可的时候，你最想听他们唱${songTitles[0]}。`;
  if (songTitles.length > 1) {
    encoreLine = `安可的时候，你最想听${songTitles.slice(0, -1).join("、")}和${songTitles[songTitles.length - 1]}。`;
  }

  const glowNote = GLOW_NOTES.find(([min]) => light >= min)[1];
  // 荧光棒选的颜色（没选就用题目里默认的那个）
  const glowQuestion = QUESTIONS.find((item) => item.id === "glow");
  const stick =
    glowQuestion.colors.find((color) => color.id === stickColor) ||
    glowQuestion.colors.find((color) => color.id === glowQuestion.defaultColor) ||
    glowQuestion.colors[0];
  // image 是这一项旁边显示的小图，swatch 是图片加载不出来时用的颜色
  const prefs = [
    { label: "入坑年份", value: `${fanYear} 年`, note: yearsAsFan > 0 ? `已经同行了 ${yearsAsFan} 年` : "今年刚刚入坑" },
    { label: "本命专辑", value: `《${album.label}》`, note: album.note, image: album.cover, swatch: album.swatch },
    { label: "荧光棒亮度", value: `${light}%`, note: `${stick.label} · ${glowNote}`, image: `images/stick-${stick.id}.webp`, thumb: "stick" },
    { label: "最容易被谁击中", value: member.label, note: member.note, image: member.photo, round: true, color: member.color },
    { label: "最想回到的那一天", value: day.label },
  ];

  const seed = `${[...selected].join(",")}|${JSON.stringify(answers)}|${light}|${doorShowId}|${setlist.join(",")}`;
  const trivia = TRIVIA[Math.floor(fnv01(`${seed}|彩蛋`) * TRIVIA.length) % TRIVIA.length];

  const report = {
    nickname: (nickname || "").trim(),
    message: (message || "").trim(),
    // 寄件人在明信片右上角贴的那张照片（自己上传的，data:image 地址；没传就是空）
    stamp: stamp || "",
    picked,
    showCount,
    cityCount: cities.length,
    cities,
    legs,
    distance,
    hasAbroad,
    nestCount,
    fullStops,
    firstShow,
    lastShow,
    spanDays: firstShow ? daysBetween(firstShow.date, lastShow.date) : 0,
    // 封面上的编号：前面是看的第一场是巡演的第几场，后面是最后一场的第几场；一场都没看就是 000
    ticketNo: firstShow ? `${pad3(firstShow.no)}-${pad3(lastShow.no)}` : "000",
    // 寄件人：写了名字就是名字，没写就是 WMLS
    signature: (nickname || "").trim() || "WMLS",
    fanYear,
    yearsAsFan,
    era: { ...eraRule, id: era.id },
    traits,
    points,
    level,
    levelName,
    title,
    badges,
    earned,
    prefs,
    setlist: songs,
    library: buildLibrary(picked, songs.map((song) => song.label)),
    blindbox: blind,
    doorShow,
    doorAttended,
    doorNote: doorShow ? doorNoteOf(doorShow, doorAttended, [...selected].join(",")) : null,
    birthday,
    birthdayNote: birthday ? BIRTHDAY_NOTE : null,
    keywords,
    glow: light,
    stubGroups: groupStubs(picked),
    footprintLine,
    dayLine: dayTheme.line,
    encoreLine,
    sentence: `${footprintLine}${dayTheme.line}${encoreLine}`,
    trivia,
    stick,
    picks: { era, album, member, live, day },
  };
  // 每一页的寄语围着这个人的结果写；安可那一段把整篇报告收个尾
  report.notes = Object.fromEntries(SECTIONS.map(([no, key]) => [key, pageNoteOf(key, report)]));
  report.encore = encoreNote(report);
  return report;
}
