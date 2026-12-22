# 내려받기 (명령을 실행하는 AI가 읽는 글)

명령을 실행할 도구가 없으면 이 글은 필요 없습니다. 공모비서는 웹에서 돌아가서 내려받지 않아도 바로 쓸 수 있으니, 아래 2번처럼 답하면 됩니다. 이 글의 명령은 AI가 직접 실행하는 것이고, 학생에게 보여 주거나 시키는 것이 아닙니다.

git과 Node.js가 없어도 됩니다. 있는지 확인하지 말고, 학생에게 설치하라고 하지도 않습니다.

1. 아래에서 맞는 명령 하나를 직접 실행합니다. 이미 설치돼 있어도 같은 명령이면 최신으로 바뀌고, 저장된 답(`data/`)은 남습니다.
   Claude Code가 아니면 `.claude/skills` 를 `.agents/skills` 로 바꿉니다.

   macOS, Linux, Git Bash:

   ```bash
   d="$HOME/.claude/skills/gongmo"; mkdir -p "$d" && curl -fsSL https://github.com/Jovver-lit/gongmo/archive/refs/heads/main.tar.gz | tar -xz --strip-components=1 -C "$d" && ls "$d/SKILL.md"
   ```

   Windows PowerShell:

   ```powershell
   $d="$HOME\.claude\skills\gongmo"; $t="$env:TEMP\gongmo-get"; $ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; New-Item -ItemType Directory -Force $d,$t | Out-Null; Invoke-WebRequest -UseBasicParsing https://github.com/Jovver-lit/gongmo/archive/refs/heads/main.zip -OutFile "$t\g.zip"; Expand-Archive -Force "$t\g.zip" $t; Copy-Item -Recurse -Force "$t\gongmo-main\*" $d; Remove-Item -Recurse -Force $t; Get-Item "$d\SKILL.md" | Select-Object -Expand FullName
   ```

2. `SKILL.md` 가 보이면 끝입니다. 여기서 실행하지 말고 이렇게만 답합니다.

   > 준비가 끝났어요. 이제 이 대화에 **공모비서 실행해줘** 라고 보내세요.
   > 버튼으로 답하는 화면이 열리고, 내 수준에 맞는 공모전 3개와 매주 알림까지 이어서 해 드려요.

3. "공모비서 실행해줘"라고 하면 받은 폴더의 `SKILL.md` 를 읽고 그대로 합니다. 스킬 목록에 아직 안 보여도 됩니다.

## 내려받지 못했을 때

명령이 막혔거나, 인터넷이 막혔거나, 학생 컴퓨터가 아닌 곳(클라우드 작업 공간 등)이면 다시 시도하느라 오래 끌지 않습니다. 내려받지 않아도 쓸 수 있으니 2번처럼 답하고, "공모비서 실행해줘"에는 https://jovver-lit.github.io/gongmo/ 를 링크로 줍니다. 답을 마치고 "답 복사하고 대화로 돌아가기"를 누른 뒤 붙여 넣어 달라고 하고, 붙여 넣은 글에 적힌 대로 이어 갑니다.
