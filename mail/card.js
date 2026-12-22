// 메일 안에 넣는 카드뉴스 (화면 카드와 같은 모양). Gmail 도구가 배경색과 바깥 그림을 지워서 색은 테두리로만 칠한다
const fs = require("node:fs");
const path = require("node:path");
const { money, goLink, SITE } = require("./pick.js");
const TONE = { "알고리즘·문제해결": "#1b3f94", "시스템·임베디드": "#0f5c6e", "네트워크·보안": "#14213d", "데이터·AI·영상": "#3a5cab", "웹·앱·SW 개발": "#a84800" };
const COLOR = { 상향: "#a84800", 적정: "#1b3f94", 안정: "#2b7ea1" }, GAP = { 상향: "한 단계 위", 적정: "내 수준", 안정: "한 단계 아래" };
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const md = (d) => { const x = new Date(d + "T00:00:00Z"); return `${x.getUTCMonth() + 1}월 ${x.getUTCDate()}일`; };
const team = (c) => c.team_max >= 99 ? "혼자 또는 팀" : c.team_min === c.team_max ? (c.team_max === 1 ? "혼자만" : c.team_max + "명") : `${c.team_min}~${c.team_max}명`;

//작은 계단: 하늘색 = 나, 주황 = 공모전
const bars = (me, it) => `<table cellspacing="2" cellpadding="0" align="right"><tr valign="bottom">${[1, 2, 3, 4].map((n) => `<td width="14"><div style="border-bottom:${n * 7}px solid ${n === it ? "#f07d2b" : n === me ? "#8bcdea" : "#d5deee"}"></div></td>`).join("")}</tr></table>`;
const row = (k, v, small) => `<tr><td width="58" style="padding:11px 0;border-bottom:1px solid #dfe6f0;font-size:13px;font-weight:bold;color:#4d5a73">${k}</td><td style="padding:11px 0;border-bottom:1px solid #dfe6f0;font-size:15px;font-weight:bold;line-height:1.4">${v}${small ? `<div style="font-size:13px;font-weight:normal;color:#4d5a73">${small}</div>` : ""}</td></tr>`;

//카드 한 장. 옆으로 나란히 놓고 다음 장이 살짝 보이게 88%. Gmail 이 box-sizing 을 지워서 테두리와 여백은 안쪽 상자에
function oneCard({ tier, contest: c, relaxed }, student, today, no, all) {
  const left = Math.round((Date.parse(c.deadline) - Date.parse(today)) / 86400000), tone = TONE[c.field];
  const when = c.start || !c.event ? `${c.start ? md(c.start) + " ~ " : ""}${md(c.deadline)}${c.start ? "" : "까지"}` : c.event;
  return `<div style="display:inline-block;width:88%;vertical-align:top;white-space:normal"><div style="margin-right:12px;border:1px solid #cfdaea;border-radius:18px;padding:16px">
<table width="100%" cellspacing="0" cellpadding="0"><tr valign="top"><td width="40%"><div style="border:2px solid ${tone};border-top:86px solid ${tone};border-radius:8px;padding:12px 10px"><div style="font-size:16px;font-weight:bold;line-height:1.3;color:${tone}">${esc(c.field)}</div><a href="${esc(c.link)}" style="display:block;margin-top:8px;font-size:13px;font-weight:bold;color:${tone}">${c.poster ? "포스터 보기" : "공고 보기"} ↗</a></div></td>
<td style="padding-left:14px"><span style="display:inline-block;border:2px solid ${COLOR[tier]};border-radius:99px;padding:2px 12px;font-size:15px;font-weight:bold;color:${COLOR[tier]}">${tier}</span><span style="font-size:13px;color:#4d5a73">&nbsp; ${no}/${all}</span><div style="margin-top:8px;font-size:18px;font-weight:bold;line-height:1.3">${esc(c.title)}</div><div style="margin-top:4px;font-size:13px;color:#4d5a73">${esc(c.host)}</div><div style="margin-top:8px;font-size:13px;font-weight:bold;color:#4d5a73">${[...relaxed, team(c), c.offline_required ? "현장 참석" : "온라인"].join(" · ")}</div></td></tr></table>
<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:14px;border-top:1px solid #dfe6f0">${row("주제", esc(c.topic))}${row("난이도", `${bars(student.levels[c.field], c.level)}${c.level}단계, ${GAP[tier]}`, esc(c.gain))}${row(c.start || !c.event ? "접수" : "대회", `<span style="color:#a84800">${left ? "D-" + left : "D-day"}</span> ${esc(when)}`, c.start && c.event ? esc(c.event) : "")}${row("혜택", esc([money(c), ...c.benefits].filter(Boolean).join(" · ") || "공고에서 확인"))}</table>
<a href="${esc(goLink(c))}" style="display:block;margin-top:14px;padding:11px;border:2px solid #1b3f94;border-radius:12px;text-align:center;font-size:16px;font-weight:bold;color:#1b3f94;text-decoration:none">${c.apply ? "지원하러 가기" : "공고 보러 가기"} →</a></div></div>`;
}

//넘기기가 안 되는 메일 앱에서도 다 보이게 위에 한 줄씩
const line = ({ tier, contest: c }) => `<div style="margin-top:8px;font-size:15px;line-height:1.4"><b style="color:${COLOR[tier]}">${tier}</b> <a href="${esc(goLink(c))}" style="color:#14213d;font-weight:bold">${esc(c.title)}</a> <span style="font-size:13px;color:#4d5a73">${md(c.deadline)}</span></div>`;

//posts: 교내 공모전 [{ title, link, line }], logo: 로고 그림 주소 (메일에서는 cid:att0), page: 카드를 크게 넘겨 보는 화면
function cardMail(cards, student, today, posts, logo = "cid:att0", page = SITE) {
  const d = new Date(today + "T00:00:00Z");
  return `<div style="max-width:460px;margin:0 auto;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#14213d"><div style="border-top:12px solid #8bcdea;padding:20px 4px 0;color:#1b3f94"><div style="font-size:14px;font-weight:bold">${d.getUTCMonth() + 1}월 ${Math.ceil(d.getUTCDate() / 7)}주 공모비서</div><div style="font-size:26px;font-weight:bold;line-height:1.3">이번 주 공모전 ${cards.length}개</div></div>
<div style="padding:4px 4px 0">${cards.map(line).join("")}</div>
<div style="margin-top:18px;padding:0 4px;font-size:13px;color:#4d5a73">카드를 옆으로 밀면 다음 공모전이 나와요. 안 넘어가면 <a href="${esc(page)}#${student.code}" style="color:#1b3f94;font-weight:bold">큰 화면에서 넘겨 보기</a></div>
<div style="margin-top:8px;overflow-x:auto;white-space:nowrap;padding-bottom:8px">${cards.map((k, i) => oneCard(k, student, today, i + 1, cards.length)).join("")}</div>
<div style="max-width:420px;margin:18px auto 0;border:1px solid #cfdaea;border-radius:18px;padding:16px 18px"><div style="font-size:17px;font-weight:bold">교내 공모전</div>${posts.map((p) => `<div style="margin-top:10px;font-size:15px"><a href="${esc(p.link)}" style="color:#1b3f94;font-weight:bold">${esc(p.title)}</a><div style="font-size:13px;color:#4d5a73">${esc(p.line)}</div></div>`).join("")}</div>
<div style="margin-top:20px;padding:16px 4px;border-top:1px solid #cfdaea;font-size:13px;line-height:1.6;color:#46536b"><img src="${logo}" alt="강원대학교" width="200" height="40"><br><a href="https://www.kangwon.ac.kr" style="color:#46536b">https://www.kangwon.ac.kr</a><br>AI Agent Career Lab 팀 프로젝트<br>지원하기 전에 공고 원문을 꼭 확인하세요.</div></div>`;
}

//AI에게 주는 메일 모양: 예시 카드 1장 + 지킬 것 + 로고
function mailShape(cards, student, today) {
  return `[메일 모양]
- 아래 HTML을 그대로 두고 글자만 이번 주 것으로 바꿔. 카드 1장이 공모전 1개야. 상향, 적정, 안정 순서로 위쪽 한 줄 목록과 카드를 늘리고 카드의 1/1 도 1/3, 2/3, 3/3 처럼 고쳐.
- 카드는 overflow-x:auto 상자 안에 옆으로 나란히 넣어. 카드와 카드 사이에 줄바꿈이나 빈칸을 넣지 말고, 카드의 style 은 하나도 빼지 마.
- "큰 화면에서 넘겨 보기" 주소의 # 뒤는 위에 적힌 내 코드로 바꿔.
- 작은 계단은 1~4단계야. 하늘색(#8bcdea) 칸이 나, 주황(#f07d2b) 칸이 공모전이야.
- 상향은 #a84800, 적정은 #1b3f94, 안정은 #2b7ea1 색을 써. 배경색(background)과 바깥 그림은 메일에서 지워지니 쓰지 마.
- 맨 아래 학교 로고는 attachments 에 { filename: "logo.png", inline: true, content: [로고] 글자 그대로 } 로 넣어. 그림을 붙일 수 없으면 img 를 지우고 "강원대학교"라고 써. 학교 이름과 주소는 빼지 마.

${cardMail(cards, student, today, [{ title: "교내 공모전 이름", link: "https://www.kangwon.ac.kr", line: "마감 1월 3일, 난이도 2" }])}

[로고]
${fs.readFileSync(path.join(__dirname, "logo.png"), "base64")}`;
}
module.exports = { cardMail, mailShape };
