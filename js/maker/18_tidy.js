/* ── 조각 18_tidy.js — 쌓인 것 정리: 내 이미지 · 남은 구문 ── */
/* 12-30 망령 「이렇게 이미지 관리 시스템 만들어두면」 · 「세션노트 제작기 4판 모두」: 화면은 웹툴 업로더 장의 「내 이미지」 한 벌이고 여기는 창만 연다 */
const IMG_PAGE = '/oremas/cutter/index.html?tool=maker&tab=imgBox&v=202612302200ib';
function darkNow() {
  const h = document.documentElement;
  if (h.dataset.vt) return !h.hasAttribute('data-lt');
  if (h.dataset.theme) return h.dataset.theme === 'dark';
  return matchMedia('(prefers-color-scheme:dark)').matches;
}
function openImages() {
  const l = openModal(
    `<div class="mhead"><h2>내 이미지</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
<iframe class="imgwin" title="내 이미지" src="${IMG_PAGE}&theme=${darkNow() ? 'dark' : 'light'}"></iframe>`,
    { wide: true }
  );
  l.classList.add('imglay');
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) closeModal();
  });
}
/* ---------- 남은 구문: 시트의 어느 칸에도 없는 이름으로 남아 있는 자동화 구문 ----------
   12-30 망령 「수정하거나 삭제한 포텐셜들이나 이미지가 데이터론 쌓여있는 경우가 종종 있었던거 같은데?」
   지우는 것은 사람이 고른 것만. 지우기 전에 고른 것을 파일로 받을 수 있고, 포켓몬의 「변경 이력」 으로도 되돌린다 */
const fxLine = s =>
  String(s || '')
    .split('\n')
    .map(x => x.trim())
    .filter(Boolean)
    .join('\n');
/* 그 이름이 DB 의 무엇인가 (이름을 바꾼 포텐셜은 DB 에 없는 것이 보통이다) */
function tidyKind(k) {
  if (potRow(k)) return '포텐셜';
  if (idx.abil.get(k)) return '특성';
  if (idx.items.get(k)) return '소지품';
  return 'DB에 없는 이름';
}
/* 이 트레이너의 효과 글에 『이름』 으로 적혀 있으면 임명 · 취급으로 다시 쓰일 수 있다 → 「모두 고르기」 에서 뺀다 */
function tidyTexts(t) {
  const texts = (t.unique || []).map(u => u && u.eff);
  for (const p of t.pokemon || [])
    texts.push(...(p.pots || []).map((n, i) => potEffOf(p, i)), p.excl && p.excl.eff, ...(p.exclX || []).map(x => x && x.eff));
  return texts.filter(Boolean).join('\n');
}
function tidyRows() {
  const rows = [];
  for (const t of S.trainers) {
    if (!tVis(t) || !canEditPriv(t)) continue;
    const texts = tidyTexts(t);
    for (const p of t.pokemon || []) {
      if (!canSeeMon(t, p)) continue;
      const own = tuneCands(p)
        .map(c => [c.name, fxLine((p.auto || {})[FXK(c.name)])])
        .filter(([, v]) => v);
      for (const k of tuneStale(p, t)) {
        const dsl = fxLine(p.auto[k]);
        const same = own.find(([, v]) => v === dsl);
        rows.push({ t, p, k, dsl, same: same ? same[0] : '', said: texts.includes(`『${FXK(k)}』`), kind: tidyKind(k) });
      }
    }
  }
  return rows;
}
function tidyRowHtml(r, i) {
  const tag =
    (r.same ? `<span class="tbadge ok">지금 『${esc(FXK(r.same))}』 구문과 같음</span>` : `<span class="tbadge">${esc(r.kind)}</span>`) +
    (r.said ? '<span class="tbadge warn">효과 글에 이름이 나옴 · 다시 쓰일 수 있음</span>' : '');
  return `<label class="tidyr"><input type="checkbox" data-tk="${i}"><span class="tidym"><span class="tarh"><b>${esc(r.k)}</b>${tag}</span><pre class="tpre">${esc(r.dsl)}</pre></span></label>`;
}
function tidyBody(rows) {
  if (!rows.length) return '<div class="empty">남은 구문이 없습니다</div>';
  let out = '',
    last = null;
  rows.forEach((r, i) => {
    if (r.p !== last) {
      last = r.p;
      out += `<div class="tidyh"><b>${esc(r.p.name || '이름 없음')}</b><span class="small muted">${esc(r.t.name || '이름 없음')}</span></div>`;
    }
    out += tidyRowHtml(r, i);
  });
  return `<div class="tidy">${out}</div>`;
}
function tidyHtml(rows) {
  const same = rows.filter(r => r.same).length;
  const mons = new Set(rows.map(r => r.p)).size;
  const bar = `<div class="row tidyb">${same ? `<button type="button" class="btn sm" data-tpick="same">지금 구문과 같은 것 고르기 (${same})</button>` : ''}<button type="button" class="btn sm" data-tpick="all" title="효과 글에 이름이 나오는 것은 빼고 고른다">모두 고르기</button><button type="button" class="btn sm ghost" data-tpick="">고른 것 풀기</button></div>`;
  return `<div class="mhead"><h2>남은 구문</h2><span class="small muted">${rows.length ? `포켓몬 ${mons}마리 · ${rows.length}개` : ''}</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
<div class="mbody"><p class="small muted tidyn">이름을 바꾸거나 뺀 포텐셜 · 특성 · 소지품의 자동화 구문이 시트에 남아 있는 것입니다. 소지품을 번갈아 끼우는 포켓몬이라면 다시 쓸 구문일 수 있으니 읽어 보고 고르세요.</p>
${rows.length ? bar : ''}${tidyBody(rows)}</div>
<div class="mfoot"><button class="btn" data-tsave>고른 것 파일로 받기</button><span class="sp"></span><button class="btn danger" data-tdel>지우기</button></div>`;
}
const tidyPick = (r, how) => !!how && !r.said && (how === 'all' || !!r.same);
const tidyFile = L =>
  JSON.stringify(
    L.map(r => ({ 트레이너: r.t.name, 포켓몬: r.p.name, 이름: r.k, 구문: r.dsl })),
    null,
    1
  );
function openTidyFx() {
  const l = openModal('', { wide: true });
  const box = $('.mbox', l);
  let rows = [];
  const picked = () => $$('[data-tk]:checked', l).map(c => rows[+c.dataset.tk]);
  const count = () => {
    const n = picked().length;
    $('[data-tdel]', l).disabled = !n;
    $('[data-tsave]', l).disabled = !n;
    $('[data-tdel]', l).textContent = n ? `고른 ${n}개 지우기` : '지우기';
  };
  const draw = () => {
    rows = tidyRows();
    box.innerHTML = tidyHtml(rows);
    count();
  };
  const pick = how => {
    $$('[data-tk]', l).forEach(c => (c.checked = tidyPick(rows[+c.dataset.tk], how)));
    count();
  };
  const drop = async () => {
    const L = picked();
    if (!(await ask(`고른 구문 ${L.length}개를 시트에서 지울까요?`, '지우기'))) return;
    L.forEach(r => delete r.p.auto[r.k]);
    save();
    new Set(L.map(r => r.t)).forEach(t => refreshTrainer(t));
    draw();
    toast(`남은 구문 ${L.length}개를 지웠습니다`);
  };
  l.addEventListener('change', e => {
    if (e.target.closest('[data-tk]')) count();
  });
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    const b = e.target.closest('[data-tpick]');
    if (b) return pick(b.dataset.tpick);
    if (e.target.closest('[data-tsave]')) return saveFile('망켓몬_남은구문.json', tidyFile(picked()));
    if (e.target.closest('[data-tdel]')) drop();
  });
  draw();
}
