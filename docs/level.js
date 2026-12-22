// 들은 과목 → 분야별 질문 고르기 → 분야별 수준(0~4)

//개념 문제는 먼저 배우는 과목에서, 응용 문제는 나중에 배우는 과목에서
function quizFor(field, courses, taken, topics) {
  const mine = courses
    .filter((c) => c.topic && taken.includes(c.name) && topics[c.topic].field === field)
    .sort((a, b) => a.year - b.year || a.sem.localeCompare(b.sem));
  if (!mine.length) return null;
  const first = mine[0], last = mine[mine.length - 1];
  return { courses: mine.map((c) => c.name), basic: { topic: first.topic, course: first.name }, apply: { topic: last.topic, course: last.name } };
}

//개념 1점 + 응용 1점 + 만들어 본 것 0~2점 → 수준 1~4
const levelOf = (basic, apply, made) => [1, 2, 3, 3, 4][(basic ? 1 : 0) + (apply ? 1 : 0) + made];

if (typeof module !== "undefined") module.exports = { quizFor, levelOf };
