import { addDays, weekdayOf } from '../dates.js';
import { APP_LOGIN, native, saveFile } from '../native.js';
import { streak, totals } from '../store.js';
import { bar, choose, esc, icon, toast } from '../ui.js';

function duration(sec) {
  const min = Math.floor(sec / 60);
  if (min < 1) return sec > 0 ? '1분 미만' : '0분';
  return min < 60 ? `${min}분` : `${Math.floor(min / 60)}시간 ${min % 60}분`;
}

export function stats({ store, content }) {
  const today = store.today();
  const { days } = store;
  const sum = totals(days);
  const learned = content.sentences.filter((s) => store.progress(s.id)).length;
  const run = streak(days, today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
    .map((key) => ({ key, n: days[key]?.n ?? 0 }));
  const max = Math.max(...week.map((d) => d.n), 1);
  const weekSum = week.reduce((a, d) => a + d.n, 0);
  const lead = learned === 0
    ? '첫 문장을 말하는 순간부터 여기에 기록이 쌓여요.'
    : run > 1 ? `${run}일째 영어와 함께하고 있어요.` : '지금까지 말해 본 문장은 사라지지 않아요.';

  return {
    title: '학습 기록',
    html: `
      <header class="page-head"><h1 tabindex="-1">학습 기록</h1><p>${lead}</p></header>
      <section class="total">
        <p class="total-no">${learned}<small>문장</small></p>
        <p>지금까지 학습한 문장</p>
      </section>
      <dl class="facts four">
        <div><dt>오늘 학습</dt><dd>${days[today]?.n ?? 0}<small>문장</small></dd></div>
        <div><dt>연속 학습</dt><dd>${run}<small>일</small></dd></div>
        <div><dt>복습 완료</dt><dd>${sum.reviews}<small>문장</small></dd></div>
        <div><dt>학습 시간</dt><dd class="text">${duration(sum.sec)}</dd></div>
      </dl>
      <section class="panel">
        <h2>최근 7일</h2>
        <p class="panel-note">${weekSum ? `한 주 동안 ${weekSum}문장을 말했어요.` : '이번 주의 첫 문장을 기다리고 있어요.'}</p>
        <ol class="week">
          ${week.map((d) => `
            <li class="${d.key === today ? 'now' : ''}">
              <span class="sr">${d.key}, ${d.n}문장</span>
              <span class="week-n" aria-hidden="true">${d.n || ''}</span>
              <span class="week-bar" aria-hidden="true"><span style="height:${(d.n / max) * 100}%"></span></span>
              <span class="week-d" aria-hidden="true">${d.key === today ? '오늘' : weekdayOf(d.key)}</span>
            </li>`).join('')}
        </ol>
      </section>
      <section class="panel">
        <h2>카테고리별 학습</h2>
        <ul class="by-cat">
          ${content.categories.map((c) => {
            const list = content.pick({ category: c.id });
            const n = list.filter((s) => store.progress(s.id)).length;
            return `<li><a href="#/category/${c.id}"><span>${esc(c.name)}</span><span>${n} / ${list.length}</span>${bar(n, list.length)}</a></li>`;
          }).join('')}
        </ul>
      </section>`,
  };
}

function syncPanel({ cloud }) {
  if (!cloud) return '';
  if (cloud.user) {
    const state = cloud.status === 'syncing' ? '기록을 맞추고 있어요.'
      : cloud.status === 'error' ? '지금은 연결하지 못했어요. 기록은 이 기기에 안전하게 있어요.'
        : cloud.lastSync ? '모든 기록이 최신이에요.' : '곧 기록을 맞출게요.';
    return `
      <section class="panel">
        <h2>기기 간 동기화</h2>
        <p class="panel-note">${esc(cloud.user.email)}<br>${state}</p>
        <div class="buttons">
          <button class="secondary" data-act="sync" data-key="sync">지금 맞추기</button>
          <button class="quiet" data-act="signout">로그아웃</button>
        </div>
      </section>`;
  }
  return `
      <section class="panel">
        <h2>기기 간 동기화</h2>
        <p class="panel-note">${cloud.sentTo
    ? `${esc(cloud.sentTo)}으로 로그인 링크를 보냈어요. 이 기기에서 메일을 열어 링크를 눌러 주세요.`
    : '이메일로 로그인하면 휴대폰과 PC에서 학습 기록이 이어져요. 비밀번호는 필요 없어요.'}</p>
        <div class="email-row">
          <input type="email" id="sync-email" autocomplete="email" inputmode="email" placeholder="이메일 주소" aria-label="이메일 주소"
            value="${esc(document.getElementById('sync-email')?.value ?? '')}">
          <button class="secondary" data-act="login" data-key="login">${cloud.sentTo ? '다시 받기' : '로그인 링크 받기'}</button>
        </div>
      </section>`;
}

export function settings(ctx) {
  const { store, cloud } = ctx;
  return {
    title: '설정',
    html: `
      <header class="page-head with-back">
        <a class="round" href="#/" aria-label="홈으로 돌아가기">${icon('back')}</a>
        <h1 tabindex="-1">설정</h1>
      </header>
      <section class="panel">
        <h2>하루 목표</h2>
        <p class="panel-note">부담 없는 만큼이면 충분해요.</p>
        <div class="goals" role="group" aria-label="하루 목표 문장 수">
          ${[5, 10, 15, 20].map((n) => `<button data-act="goal" data-id="${n}" data-key="goal-${n}"
            aria-pressed="${n === store.settings.goal}">${n}문장</button>`).join('')}
        </div>
      </section>
      ${syncPanel(ctx)}
      <section class="panel">
        <h2>학습 기록 백업</h2>
        <p class="panel-note">학습 기록은 ${native ? '이 기기' : '지금 쓰는 브라우저'}에 저장돼요. 백업 파일을 ${native ? '구글 드라이브' : '외장 SSD'} 등에 따로 보관해 둘 수 있어요.</p>
        <div class="buttons">
          <button class="secondary" data-act="export">백업 파일 저장</button>
          <button class="secondary" data-act="import">백업 불러오기</button>
        </div>
        <input type="file" id="import-file" accept="application/json,.json" hidden>
      </section>
      <section class="panel">
        <h2>처음부터 다시</h2>
        <p class="panel-note">모든 학습 기록과 즐겨찾기를 지워요. 되돌릴 수 없으니 먼저 백업해 두세요.</p>
        <button class="quiet danger" data-act="reset">학습 기록 지우기</button>
      </section>`,
    on: {
      goal: ({ id }) => { store.setSetting('goal', Number(id)); ctx.render(); },
      sync: async () => {
        const p = cloud.sync();
        ctx.render();
        if (!(await p)) toast('연결하지 못했어요. 잠시 뒤에 다시 맞춰 주세요.');
      },
      signout: async () => {
        await cloud.sync();
        await cloud.signOut();
        ctx.render();
        toast('로그아웃했어요. 기록은 이 기기에 남아 있어요.');
      },
      login: async () => {
        const input = document.getElementById('sync-email');
        const email = input.value.trim();
        if (!email || !input.checkValidity()) { toast('이메일 주소를 확인해 주세요.'); input.focus(); return; }
        try {
          if (native) await cloud.sendLink(email, APP_LOGIN, { pkce: true });
          else await cloud.sendLink(email, location.origin + location.pathname);
          toast('로그인 링크를 보냈어요. 메일을 확인해 주세요.');
        } catch (e) {
          toast(e.status === 429 ? '메일을 너무 자주 요청했어요. 한 시간쯤 뒤에 다시 해 주세요.'
            : e.code === 'email_address_not_authorized' ? '아직 이 이메일로는 로그인할 수 없어요.'
              : '메일을 보내지 못했어요. 잠시 뒤에 다시 해 주세요.');
        }
        ctx.render();
      },
      export: async () => {
        const name = `한문장씩-백업-${store.today()}.json`;
        if (native) {
          try {
            if (await saveFile(name, store.exportText())) toast('백업 파일을 저장했어요.');
          } catch {
            toast('백업 파일을 저장하지 못했어요. 다시 시도해 주세요.');
          }
          return;
        }
        const url = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      import: () => {
        const input = document.getElementById('import-file');
        input.onchange = async () => {
          const file = input.files[0];
          input.value = '';
          if (!file) return;
          const text = await file.text();
          const ok = await choose({
            title: '백업을 불러올까요?',
            lead: '지금 이 기기에 있는 기록은 백업 내용으로 바뀌어요.',
            options: [{ value: true, label: '백업 불러오기' }],
          });
          if (!ok) return;
          try {
            store.importText(text);
            ctx.render();
            toast('학습 기록을 불러왔어요.');
          } catch {
            toast('이 앱의 백업 파일이 아니에요. 기존 기록은 그대로예요.');
          }
        };
        input.click();
      },
      reset: async () => {
        const ok = await choose({
          title: '학습 기록을 모두 지울까요?',
          lead: `즐겨찾기와 복습 일정도 함께 사라지고, 되돌릴 수 없어요.${cloud?.user ? ' 로그인한 다른 기기의 기록도 지워져요.' : ''}`,
          options: [{ value: true, label: '모두 지우기' }],
        });
        if (ok) { store.reset(); ctx.render(); toast('학습 기록을 지웠어요.'); }
      },
    },
  };
}
