// 이번 주 메일 만들기 (매주 예약이 클라우드에서 실행):  node week.js <내 코드> <학교> [폴더]
//   고르기, 카드 그림 받기, 본문 쓰기까지 하고 메일 도구에 넣을 값을 알려 준다
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { parseCode, refresh, pick, why, rated, money, goLink, SITE, RAW } = require("./pick.js");
const { oneCard } = require("./card.js");
const PACK = ["docs", "pack"].map((d) => path.join(__dirname, "..", d)).find((d) => fs.existsSync(d)), FILE = { 상향: "up", 적정: "same", 안정: "down" };
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const read = (f) => JSON.parse(fs.readFileSync(path.join(PACK, f), "utf8"));
const png = (f) => fs.existsSync(f) && fs.statSync(f).size > 9000 && fs.readFileSync(f).subarray(1, 4).toString() === "PNG";

//카드 그림: 가진 것이 있으면 그것, 없으면 받기. 못 받으면 글자 카드로
function picture(name, out) {
  const to = path.join(out, name), have = path.join(PACK, "cards", name);
  if (png(have)) fs.copyFileSync(have, to); else spawnSync("curl", ["-fsSL", "--max-time", "20", "-o", to, `${RAW}cards/${name}`]);
  return png(to) ? to : "";
}

function week(code, school, today, out) {
  const student = parseCode(code), campus = read("campus.json").schools[school];
  const cards = pick(refresh(read("contests.json").contests, today, school), student, true), files = [], left = (d) => Math.round((Date.parse(d) - Date.parse(today)) / 86400000);
  const attach = (f) => (files.push(f), `cid:att${files.length - 1}`), d = new Date(today + "T00:00:00Z");
  const body = cards.map((k, i) => {
    const c = k.contest, f = picture(`${c.id}-${FILE[k.tier]}.png`, out);
    if (!f) return oneCard(k, student, today, i + 1, cards.length);
    return `<div style="margin-top:22px"><a href="${esc(goLink(c))}"><img src="${attach(f)}" alt="${esc(`${k.tier}: ${c.title}, 마감 ${c.deadline}`)}" width="420" style="width:100%;max-width:420px;height:auto;border:0"></a>
<div style="padding:8px 4px 0;font-size:15px"><span style="color:#c23532;font-weight:bold">${left(c.deadline)}일 남음</span>${k.relaxed.filter((r) => r !== "마감 임박").map((r) => " · " + esc(r)).join("")} · <a href="${esc(goLink(c))}" style="color:#1c2648;font-weight:bold">${c.apply ? "지원하러 가기" : "공고 보러 가기"}</a></div></div>`;
  }).join("\n");
  const posts = (campus?.posts || []).filter((p) => p.deadline >= today).slice(0, 5);
  const logo = path.join(out, "logo.png"); fs.copyFileSync(path.join(__dirname, "logo.png"), logo);
  const html = `<div style="max-width:420px;margin:0 auto;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#18213f"><div style="border-top:12px solid #86cbf3;padding:18px 4px 0;color:#1c2648"><div style="font-size:14px;font-weight:bold">${d.getUTCMonth() + 1}월 ${Math.ceil(d.getUTCDate() / 7)}주 공모비서</div><div style="font-size:26px;font-weight:bold;line-height:1.3">${cards.length ? `이번 주 공모전 ${cards.length}개` : "이번 주는 맞는 공모전이 없어요"}</div><a href="${SITE}#${student.code}" style="font-size:14px;color:#1c2648;font-weight:bold">화면에서 화살표로 넘겨 보기 →</a></div>
${body}
${cards.length && cards.length < 3 ? `<div style="margin-top:18px;padding:0 4px;font-size:14px;color:#4d5a73">${["상향", "적정", "안정"].filter((t) => !cards.some((k) => k.tier === t)).join(", ")} 칸은 이번 주에 맞는 공모전이 없어요.</div>` : ""}
<!--새로 찾은 공모전-->
${posts.length ? `<div style="margin-top:24px;border:1px solid #cfdaea;border-radius:18px;padding:16px 18px"><div style="font-size:17px;font-weight:bold">${esc(school)} 게시판</div>${posts.map((p) => `<div style="margin-top:10px;font-size:15px"><a href="${esc(p.link)}" style="color:#1c2648;font-weight:bold">${esc(p.title)}</a><div style="font-size:13px;color:#4d5a73">마감 ${p.deadline}, ${esc(rated(p, student))}</div></div>`).join("")}</div>` : ""}
<div style="margin-top:22px;padding:16px 4px;border-top:1px solid #cfdaea;font-size:13px;line-height:1.6;color:#46536b"><img src="${attach(logo)}" alt="강원대학교" width="200" height="40"><br><a href="https://www.kangwon.ac.kr" style="color:#46536b">https://www.kangwon.ac.kr</a><br>AI Agent Career Lab 팀 프로젝트<br>지원하기 전에 공고 원문을 꼭 확인하세요.</div></div>`;
  const text = [...cards.map((k) => `[${k.tier}] ${k.contest.title}\n- 주제: ${k.contest.topic}\n${why(k, student).map(([t, v]) => `- ${t}: ${v}`).join("\n")}\n- 마감 ${k.contest.deadline} (${left(k.contest.deadline)}일 남음), ${money(k.contest) || k.contest.benefits[0] || "혜택은 공고에서 확인"}\n- ${goLink(k.contest)}`), ...posts.map((p) => `[교내] ${p.title}: 마감 ${p.deadline}, ${p.link}`)].join("\n");
  return { subject: cards.length ? `이번 주 공모전 ${cards.length}개: ${cards.map((k) => k.tier).join("·")}` : "이번 주는 맞는 공모전이 없어요", html, text, files };
}

if (require.main === module) {
  const [, , code, school = "", dir = "gongmo-mail"] = process.argv;
  if (!parseCode(code)) { console.log("코드가 이상해요. 예: node week.js 3-1-Y-20034 강원대학교"); process.exit(1); }
  const out = path.resolve(dir), today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); fs.mkdirSync(out, { recursive: true });
  const m = week(code, school, today, out), ref = (f) => `sha256:${createHash("sha256").update(fs.readFileSync(f)).digest("hex")}:${f.replaceAll("\\", "/")}`;
  console.log(`[제목]\n${m.subject}\n\n[본문 htmlBody]\n${m.html}\n\n[첨부 attachments, 이 순서 그대로]\n${JSON.stringify(m.files.map((f) => ({ filename: path.basename(f), inline: true, content: ref(f) })), null, 1)}\n\n[글로 보낼 때]\n${m.text}`);
}
module.exports = { week };
