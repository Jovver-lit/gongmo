// 공모비서 실행:  node gongmo.js run      화면을 열고, 답을 마치면 결과를 알려 준다
//   status 저장된 수준   pick 이번 주 공모전   weekly 매주 예약할 글   when <요일 0~6> <시> 알림 때 바꾸기   booked <예약 주소> 예약한 것 적어 두기
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { parseCode, refresh, pick, why, basisText, LEVEL, stage, rated, weeklyTask, cloudTask, money, goLink, whenText, SITE, FIELD_ORDER } = require("./mail/pick.js");
const { mailShape } = require("./mail/card.js");

const PORT = 8791, HOME = `http://localhost:${PORT}/`;
const PACK = ["docs", "pack"].map((d) => path.join(__dirname, d)).find((d) => fs.existsSync(d)), PROFILE = path.join(__dirname, "data", "profile.json"), BOOKED = path.join(__dirname, "data", "schedule.json");
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
//화면을 못 띄우는 곳(클라우드, 원격 접속)인지, 윈도우 안의 리눅스인지
const WSL = !!process.env.WSL_DISTRO_NAME, E = process.env;
const FAR = E.CLAUDE_CODE_REMOTE === "true" || !!E.CODESPACES || !!E.SSH_CONNECTION || (process.platform === "linux" && !WSL && !E.DISPLAY && !E.WAYLAND_DISPLAY);
//여기서 안 되면 멈추지 않고 웹 화면으로
function web(why) {
  if (!FAR) browser(SITE);
  console.log(`웹 화면으로 이어 가기 (${why})\nSKILL.md 의 "웹 화면으로 하기"대로 학생에게 이 주소를 링크로 주세요: ${SITE}`);
  setTimeout(() => process.exit(0), 500);
}
const profileOf = (file = PROFILE) => (fs.existsSync(file) ? read(file) : null);

const CAMPUS = path.join(PACK, "campus.json"), LIST = path.join(PACK, "contests.json");
//공고 목록과 교내 게시판을 최신으로 (인터넷이 안 되면 가진 것 그대로)
async function update() {
  if (fs.existsSync(path.join(__dirname, "campus.py"))) return; // 만드는 폴더에서는 직접 모음
  await Promise.all([[LIST, "updated", "contests"], [CAMPUS, "checked", "schools"]].map(async ([f, day, must]) => {
    try {
      const d = await (await fetch(SITE + path.basename(f), { signal: AbortSignal.timeout(6000) })).json();
      if (d[must] && (!fs.existsSync(f) || d[day] > read(f)[day])) fs.writeFileSync(f, JSON.stringify(d, null, 1));
    } catch {}
  }));
}

//화면에서 받은 답 → 저장할 내용
function toProfile({ code, state }) {
  const student = parseCode(code);
  if (!student || typeof state?.school !== "string" || typeof state.dept !== "string" || !Array.isArray(state.taken)) return null;
  return { saved: today(), school: state.school, dept: state.dept, code, year: student.year, team: student.team, offline: student.offline, levels: student.levels, weekly: state.weekly === "Y", taken: state.taken, state };
}

//고른 요일과 시각 (0=일요일)
const pickNum = (v, max, none) => (/^\d{1,2}$/.test(v) && +v <= max ? +v : none);
const timeOf = (p) => { const d = pickNum(p.state?.day, 6, 1), h = pickNum(p.state?.hour, 23, 9); return { text: whenText(d, h), cron: `0 ${h} * * ${d}` }; };
const same = (b, p) => b?.code === p.code && (b.cron || "0 9 * * 1") === timeOf(p).cron;

//매주 예약할 글. chat: 채팅 앱에 붙여 넣을 때, cloud: Claude 클라우드 예약 (카드 그림을 붙임)
function weekly(p, chat, cloud) {
  if (cloud) return cloudTask(p.code, p.school);
  const s = fs.existsSync(CAMPUS) && read(CAMPUS).schools[p.school], me = Object.assign(parseCode(p.code), { basis: p.state?.basis }), now = refresh(read(LIST).contests, today(), p.school);
  return weeklyTask(me, p.school, s ? s.boards : [], now, chat ? "" : mailShape(pick(now, me, false).slice(0, 1), me, today()));
}

//로컬 서버: 화면 보여 주기 + 답 저장 + 기다리는 대화에 알리기 + 대화 창 앞으로
function server(file = PROFILE, back = () => {}) {
  let waiting = [];
  return http.createServer((req, res) => {
    const end = (n, body = "", type = "application/json") => { res.writeHead(n, { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store", "X-Gongmo": "1" }); res.end(body); };
    const host = req.headers.host || "", from = req.headers.origin;
    //다른 사이트가 몰래 읽거나 쓰지 못하게
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host) || (from && from !== "http://" + host)) return end(403);
    const url = new URL(req.url, "http://" + host);
    if (url.pathname === "/profile" && req.method === "GET") return end(200, JSON.stringify(profileOf(file)));
    //run 이 답을 기다리는 곳 (화면에서는 못 부름)
    if (url.pathname === "/next" && req.method === "GET" && !from) { waiting.push(res); return req.on("close", () => (waiting = waiting.filter((r) => r !== res))); }
    if (url.pathname === "/back" && req.method === "POST" && from) { back(); return end(200, "{}"); }
    if (url.pathname === "/profile" && req.method === "PUT") {
      let body = "";
      req.setEncoding("utf8").on("data", (d) => { body += d; if (body.length > 200000) req.destroy(); }).on("end", () => {
        let p = null;
        try { p = toProfile(JSON.parse(body)); } catch {}
        if (!p) return end(400);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify(p, null, 1));
        end(200, JSON.stringify({ saved: p.saved, waiting: waiting.length > 0 }));
        for (const r of waiting) r.end("saved");
        waiting = [];
      });
      return;
    }
    let f;
    try { f = path.join(PACK, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)); } catch { return end(400); }
    if (req.method !== "GET" || !f.startsWith(PACK + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return end(404);
    end(200, fs.readFileSync(f), TYPE[path.extname(f)] || "text/plain");
  });
}

function browser(url) {
  const [cmd, args] = WSL ? ["cmd.exe", ["/c", "start", "", url]] : { win32: ["cmd", ["/c", "start", "", url]], darwin: ["open", [url]] }[process.platform] || ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore" }).on("error", () => console.log("브라우저에서 직접 여세요:", url));
}

//지금 대화가 떠 있는 창 찾기: 나를 부른 프로그램을 거슬러 올라감
const ps = (code) => spawnSync("powershell", ["-NoProfile", "-Command", code], { encoding: "utf8", timeout: 15000, windowsHide: true }).stdout?.trim() || "";
function chatWindow() {
  if (process.platform === "win32") return ps(`$p=${process.ppid}; for($i=0;$i -lt 15 -and $p;$i++){ $g=Get-Process -Id $p -ErrorAction SilentlyContinue; if($g -and $g.MainWindowHandle -ne 0 -and $g.ProcessName -ne 'explorer'){ $p; break }; $p=(Get-CimInstance Win32_Process -Filter "ProcessId=$p").ParentProcessId }`);
  for (let p = process.ppid, i = 0; process.platform === "darwin" && p > 1 && i < 15; i++) {
    const [, up, cmd] = /^\s*(\d+)\s+(.*)$/.exec(spawnSync("ps", ["-o", "ppid=,comm=", "-p", String(p)], { encoding: "utf8" }).stdout.trim()) || [];
    const app = /^(.*?\.app)\//.exec(cmd || ""); if (app) return app[1];
    p = Number(up);
  }
  return "";
}
function toFront(target) {
  if (process.platform === "darwin" && target) return spawn("open", ["-a", target], { stdio: "ignore" }).on("error", () => {});
  if (process.platform !== "win32" || !/^\d+$/.test(target)) return;
  //Alt 를 한 번 눌러야 윈도우가 다른 창을 앞으로 꺼내 줌
  ps(`$h=(Get-Process -Id ${target}).MainWindowHandle; Add-Type -Name W -Namespace G -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int n); [DllImport("user32.dll")] public static extern void keybd_event(byte k,byte s,int f,int e);'; if([G.W]::IsIconic($h)){[void][G.W]::ShowWindow($h,9)}; [G.W]::keybd_event(18,0,0,0); [void][G.W]::SetForegroundWindow($h); [G.W]::keybd_event(18,0,2,0)`);
}

//화면 서버: 결과를 다 볼 때까지 뒤에서 한 시간 켜 둠
function serve(target = "") {
  server(PROFILE, () => toFront(target)).on("error", () => process.exit(1)).listen(PORT, "127.0.0.1");
  setTimeout(() => process.exit(0), 60 * 60000);
}

//화면을 열고 답을 저장할 때까지 기다렸다가 결과를 알려 주고 끝남
async function run(dept) {
  if (FAR) return web("학생 컴퓨터가 아님");
  if (typeof fetch !== "function") return web("Node.js 버전이 낮음");
  const files = read(path.join(PACK, "curriculum", "index.json")).flatMap((s) => s.depts.map((d) => d.file)).filter(Boolean);
  if (dept && !files.includes(dept + ".json")) { console.log(`없는 학과 파일이에요. 있는 것: ${files.map((f) => f.slice(0, -5)).join(", ")}`); process.exit(1); }
  await update();
  const up = () => fetch(HOME + "profile", { signal: AbortSignal.timeout(2000) }).then((r) => r.ok && r.headers.get("x-gongmo") === "1", () => false);
  if (!(await up())) {
    spawn(process.execPath, [__filename, "serve", chatWindow()], { cwd: __dirname, detached: true, stdio: "ignore", windowsHide: true }).unref();
    let ok = false;
    for (let i = 0; i < 40 && !(ok = await up()); i++) await new Promise((r) => setTimeout(r, 150));
    if (!ok) return web(`${PORT}번을 다른 프로그램이 쓰고 있음`);
  }
  const url = HOME + (dept ? `?dept=${dept}` : "");
  console.log(`화면을 열었어요: ${url}\n답을 마치면 여기에 결과가 나와요. (40분까지 기다림)`);
  browser(url);
  setTimeout(() => { console.log("40분 동안 답이 없어요. 다시 하려면 run 을 실행하세요."); process.exit(1); }, 40 * 60000);
  http.get(HOME + "next", (res) => { let t = ""; res.on("data", (d) => (t += d)).on("end", () => { if (t !== "saved") process.exit(1); console.log("\n답을 저장했어요.\n"); show(); process.exit(0); }); })
    .on("error", () => { console.log("화면이 꺼졌어요. 다시 하려면 run 을 실행하세요."); process.exit(1); });
}

function status() {
  const p = profileOf(), c = read(LIST), b = profileOf(BOOKED);
  console.log(p ? `저장된 수준: 있음 (${p.saved}, ${p.school} ${p.dept}, ${parseCode(p.code).grade}, ${p.code})` : "저장된 수준: 없음");
  console.log(b ? `매주 예약: 있음 (${b.at}, ${b.where || b.url})${p && !same(b, p) ? " / 그 뒤로 수준이나 알림 때가 바뀜, 예약을 고쳐야 함" : ""}` : "매주 예약: 없음");
  console.log(`공고 목록: ${c.updated} 기준, 지금 모집 중 ${refresh(c.contests, today()).length}개`);
  console.log("학과 (파일 이름이 있는 곳만 지금 쓸 수 있음):");
  for (const s of read(path.join(PACK, "curriculum", "index.json"))) for (const d of s.depts) console.log(`- ${s.name} ${d.name}: ${d.file ? d.file.slice(0, -5) : "준비 중"}`);
}

function show() {
  const p = profileOf();
  if (!p) { console.log("저장된 수준이 없어요. 먼저 run 으로 화면을 여세요."); process.exit(1); }
  const c = read(LIST), student = Object.assign(parseCode(p.code), { basis: p.state?.basis }), now = refresh(c.contests, today(), p.school);
  //처음 답한 날은 화면과 같게, 그 뒤로는 새 공고 먼저
  const cards = pick(now, student, p.saved !== today());
  console.log(`${p.school} ${p.dept} ${student.grade}, ${student.team}, 현장 참석 ${p.offline ? "가능" : "불가"} (${p.saved} 저장)`);
  console.log("분야별 수준" + FIELD_ORDER.map((f, i) => { const n = +p.code.slice(-5)[i], b = student.basis?.[f]; return `\n- ${f}: ${n ? stage(n) : LEVEL[0]}${b ? ` (${basisText(b)})` : ""}`; }).join(""));
  console.log(`공고 목록 ${c.updated} 기준, 모집 중 ${now.length}개에서 고름`);
  for (const k of cards) {
    const x = k.contest, left = Math.round((Date.parse(x.deadline) - Date.parse(today())) / 86400000);
    console.log(`\n[${k.tier}] ${x.title} (${x.host})${k.relaxed.length ? " / " + k.relaxed.join(", ") : ""}\n- 주제: ${x.topic}\n${why(k, student).map(([t, v]) => `- ${t}: ${v}`).join("\n")}\n- 마감: ${x.deadline} (${left}일 남음)${x.event ? ", " + x.event : ""}\n- 혜택: ${[money(x), ...x.benefits].filter(Boolean).join(", ") || "공고에서 확인"}\n- 인원: ${x.team_max >= 99 ? "혼자 또는 팀" : x.team_min === x.team_max ? x.team_max + "명" : `${x.team_min}~${x.team_max}명`}, ${x.offline_required ? "현장 참석 필요" : "온라인만"}${x.check ? "\n- 확인할 것: " + x.check : ""}\n- 주소: ${goLink(x)}`);
  }
  const none = ["상향", "적정", "안정"].filter((t) => !cards.some((k) => k.tier === t));
  if (none.length) console.log(`\n맞는 공모전이 없는 칸: ${none.join(", ")}`);
  const s = fs.existsSync(CAMPUS) && read(CAMPUS).schools[p.school];
  if (s) {
    s.posts = s.posts.filter((x) => x.deadline >= today());
    console.log(`\n${p.school} 게시판에서 모집 중인 글 ${s.posts.length}개 (${s.checked} 확인)${student.year === 5 ? ". 졸업생도 되는지 공고에서 확인" : ""}`);
    for (const x of s.posts) console.log(`- ${x.title} / 마감 ${x.deadline}${x.campus ? " / " + x.campus : ""} / ${rated(x, student)} / ${x.link}`);
    for (const x of s.failed) console.log(`- ${x.board} 게시판은 못 읽었어요. 직접 확인: ${x.link}`);
  }
  const b = profileOf(BOOKED), t = timeOf(p);
  console.log("\n매주 알림: " + (!p.weekly ? "안 받겠다고 함" : same(b, p) ? `이미 예약돼 있음 (${t.text}) ${b.where || b.url}` : `받겠다고 함. 때는 ${t.text} 한국 시각 (cron: CRON_TZ=Asia/Seoul ${t.cron}). 지금 이 대화에서 ${b ? "예전 예약을 고치세요" : "예약하세요"} (SKILL.md 의 '매주 예약')`));
}

const need = () => profileOf() || (console.log("저장된 수준이 없어요. 먼저 run 으로 화면을 여세요."), process.exit(1));
if (require.main === module) {
  const [, , cmd = "run", arg] = process.argv;
  const go = {
    run: () => run(arg), serve: () => serve(arg), status: () => update().then(status), pick: () => update().then(show),
    weekly: () => console.log(weekly(need(), arg === "--chat", arg === "--cloud")),
    when: () => {
      const p = need(), day = pickNum(arg, 6), hour = pickNum(process.argv[4], 23);
      if (day === undefined || hour === undefined) return console.log("요일(0 일, 1 월, ... 6 토)과 시(0~23)를 적으세요. 예: when 3 18");
      Object.assign(p, { weekly: true, state: { ...p.state, weekly: "Y", day: String(day), hour: String(hour) } });
      fs.writeFileSync(PROFILE, JSON.stringify(p, null, 1)); console.log(`${timeOf(p).text} 로 바꿨어요. 예약도 이 때로 고치세요 (cron: CRON_TZ=Asia/Seoul ${timeOf(p).cron}).`);
    },
    booked: () => { if (!arg) return console.log("예약 주소나 이름을 함께 적으세요."); fs.writeFileSync(BOOKED, JSON.stringify({ where: arg, code: need().code, cron: timeOf(need()).cron, at: today() }, null, 1)); console.log("적어 뒀어요."); },
  }[cmd];
  if (!go) { console.log("node gongmo.js run [학과파일] | status | pick | weekly [--chat | --cloud] | when <요일 0~6> <시> | booked <예약 주소>"); process.exit(1); }
  go();
}
module.exports = { server, toProfile, weekly, timeOf };
