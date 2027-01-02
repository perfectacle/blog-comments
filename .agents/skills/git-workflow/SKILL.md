---
name: git-workflow
description: 코드·설정을 바꾸기 전에(워크트리·브랜치), 커밋할 때, PR 을 올릴 때, 머지·배포 후 정리할 때. 워크트리, 브랜치 이름, 커밋 메시지, PR 본문, 자동 머지, 워크트리 삭제.
---

# git

이 스킬이 GIT-01, GIT-02 의 정본이다.

## 절차

0. **같은 일을 하는 열린 PR 이 없는지 본다** — 여러 세션과 Renovate 가 같은 저장소에서 동시에 일해서, 같은 수정이 PR 두 개로 올라가곤 한다(예: 새 advisory 로 `audit` 이 깨지면 여러 세션이 각자 같은 버전을 올린다).
   ```sh
   gh pr list --state open --json number,title,headRefName,author --jq '.[] | "#\(.number) \(.author.login) \(.headRefName): \(.title)"'
   gh pr list --state open --search "<패키지·파일·키워드>"
   ```
   겹치는 PR 이 있으면 새로 만들지 않는다. 그 PR 이 자동 머지를 기다리는 중이면 끝나기를 기다리고, 막혀 있으면 그 브랜치에서 고친다. Renovate PR 이면 [dependencies](../dependencies/SKILL.md) 를 따른다.
   완료: 겹치는 열린 PR 이 없거나, 있는 PR 을 따르기로 했다.
1. **최신 main 에서 워크트리를 판다** — 기존 체크아웃에서 `git switch` 하지 않는다. [GIT-02](#git-02--작업마다-워크트리)
   ```sh
   git fetch origin main
   git worktree add -b <종류>/<짧은-설명> ../blog-comments-<짧은-설명> origin/main
   cd ../blog-comments-<짧은-설명>
   pnpm install --frozen-lockfile
   ```
   브랜치 종류는 `feat`·`fix`·`perf`·`chore`·`docs`. 이름만 보고 PR 성격을 알 수 있게 하려는 관례다. 로컬 `main` 은 다른 세션이 쓰고 있을 수 있어 건드리지 않고 `origin/main` 에서 바로 딴다. 이후 모든 명령은 이 워크트리 안에서 실행한다.
   완료: `git worktree list` 에 새 워크트리가 있고, 그 안에서 `git log -1 origin/main` 이 HEAD 와 같다.
2. **커밋한다** — 커밋은 서명해야 한다. 서명이 없거나 GitHub 이 검증하지 못하면 push 가 거부된다. 메시지는 한국어로, 첫 줄은 무엇을 바꿨는지, 본문은 왜 바꿨는지와 이전 문제를 쓴다.
   완료: `git log -1 --format='%G?'` 가 `G` 다.
3. **로컬 검증을 끝낸다** — `pnpm format:check`, `pnpm run audit`(그냥 `pnpm audit` 은 pnpm 내장 명령이라 개발용 의존성과 낮은 수준까지 검사해 실패한다), smoke 테스트([waline-server 절차](../waline-server/SKILL.md#절차)).
   완료: 전부 통과.
4. **PR 을 올리고 자동 머지를 건다** — `gh pr create --base main` 후 `gh pr merge --auto --merge`. merge 커밋으로 넣어 PR 단위 이력을 남긴다. squash·rebase 는 꺼져 있다. 본문에는 무엇을·왜·어떻게 검증했는지와, 댓글 사용자가 알아챌 변화(아이콘 변경 등)를 쓴다.
   에이전트 권한 설정이 `gh pr merge` 를 막으면 우회하지 말고, 사용자가 직접 실행할 명령을 넘긴다.
   완료: PR 이 열리고 auto-merge 가 켜졌다.
5. **머지와 운영 배포까지 지켜본다** — 실패하면 [ci](../ci/SKILL.md) 절차로 고친다. 머지 후 main 커밋의 `Vercel` 상태가 success 인지 본다.
   ```sh
   gh api repos/perfectacle/blog-comments/commits/main/status --jq '.statuses[] | select(.context == "Vercel") | .state'
   ```
   완료: `success`.
6. **워크트리를 지운다** — 운영 배포가 성공하면 묻지 않고 바로 정리한다. PR 을 머지하지 않고 닫았을 때도 같다. 지우는 워크트리 안에 셸이 머물면 이후 명령이 깨지므로 원래 체크아웃으로 나와서 실행한다.
   ```sh
   cd "$(git worktree list --porcelain | sed -n '1s/^worktree //p')"
   gh pr view <브랜치> --json state -q .state   # MERGED 또는 CLOSED 인지 확인
   git worktree remove ../blog-comments-<짧은-설명>
   git branch -D <브랜치>
   git push origin --delete <브랜치> 2>/dev/null || true   # 원격 브랜치가 남아 있으면
   git worktree prune
   ```
   `git worktree remove` 가 커밋 안 된 변경이나 추적 안 된 파일 때문에 거부하면 `--force` 를 쓰지 않는다. 무엇이 남았는지 보고 사용자에게 알린다. PR 이 아직 열려 있으면 지우지 않는다.
   완료: `git worktree list` 와 `git branch --list <브랜치>` 에 더는 없다.

## 규칙

### GIT-01 — 브랜치와 PR

모든 변경은 브랜치에서 하고 PR 로 main 에 넣는다. 저장소 주인도 예외가 없다. 저장소 ruleset 이 아래를 강제한다.

- 모든 브랜치: 서명된 커밋만 push 된다.
- main: PR 필수(merge 커밋만), `ci-ok`·`Vercel` 필수, 삭제·force-push 금지. 커밋 메시지에 `[skip ci]` 류를 쓰지 않는다. 워크플로가 돌지 않아 `ci-ok` 가 생기지 않고 PR 이 머지되지 못한 채 멈춘다.
- 태그: 삭제·force-push 금지.

- 이유: main 머지가 곧 운영 배포라, 검사를 거치지 않은 변경은 바로 블로그 댓글을 깨뜨린다.
- 커밋 메시지·코드 주석에는 이 대화나 작업 맥락(세션, 계획 문서 번호)을 적지 않는다. 저장소만 보는 사람이 이해할 수 있는 이유만 쓴다.

### GIT-02 — 작업마다 워크트리

작업 하나는 최신 `origin/main` 에서 판 워크트리 하나에서 한다. 기존 체크아웃(저장소 원래 폴더나 다른 작업의 워크트리)에서 브랜치를 바꾸거나 파일을 고치지 않는다. 작업이 끝나면(머지 후 배포 성공, 또는 PR 을 닫음) 그 워크트리와 로컬 브랜치를 지운다.

- 이유: 여러 코딩 에이전트 세션이 한 저장소에서 동시에 일한다. 한 체크아웃을 나눠 쓰면 서로의 변경이 섞이거나 브랜치가 바뀌어 작업이 사라진다. 다 쓴 워크트리를 남겨 두면 어느 것이 살아 있는 작업인지 알 수 없게 된다.
- 예외: 지우려는 워크트리에 커밋 안 된 변경이 남아 있으면 지우지 않고 사용자에게 알린다.
