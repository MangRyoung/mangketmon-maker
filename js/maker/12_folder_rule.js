/* ── 조각 12_folder_rule.js — 폴더 규칙 고르기 창 ── */
/* 12-31 망령 「제작기 폴더 설정 자체를 미사그 세팅으로 바꾸는 법 있던가요」: 폴더를 캠퍼스 안으로 옮기지 않고 그 자리에서 규칙(F_RULE)을 고른다.
   미사그 기준이 켜지거나 꺼지는 트레이너는 misagSync 가 포인트를 기본값으로 되돌리므로, 누가 바뀌는지 먼저 보여 주고 「실행 취소」로 포인트까지 되살린다 */
/* 캠퍼스와 그 안의 NPC 폴더는 세션 노트가 미사그 폴더로 믿고 쓰는 고정 폴더라 규칙을 못 바꾼다 */
const fRuleFixed = f => f.id === MISAG_FID || f.id === MISAG_NPC_FID;
function folderRuleBtn(f) {
  if (!f || fRuleFixed(f)) return '';
  const r = F_RULE[fRuleOf(f)];
  const tip = `규칙 고르기 (지금 ${r ? r.lab : '규칙 없음'})`;
  return `<button class="btn sm ghost fic" data-act="ruleF" data-f="${esc(f.id)}" title="${esc(tip)}" aria-label="${esc(tip)}">📜</button>`;
}
function setFolderRule(f, rule) {
  if (rule) f.rule = rule;
  else delete f.rule;
}
/* 규칙을 rule 로 바꾸면 생기는 일 — hit: 걸린 규칙이 달라지는 트레이너 · flips: 그 가운데 포인트가 기본값으로 돌아가는 트레이너 */
function folderRuleEffect(f, rule) {
  const old = f.rule;
  const before = new Map(S.trainers.map(t => [t, tRule(t)]));
  setFolderRule(f, rule);
  const hit = S.trainers.filter(t => tRule(t) !== before.get(t));
  const flips = hit.filter(misagFlips);
  setFolderRule(f, old);
  return { hit, flips };
}
/* 지금 기준의 기본값과 다른 포인트 칸 = 손으로 고친 것 */
function baseEdited(t) {
  const fresh = { ...t, base: { ...t.base }, unique: [...t.unique] };
  resetBase(fresh);
  return Object.keys(fresh.base).filter(n => (+t.base[n] || 0) !== (+fresh.base[n] || 0));
}
function folderRuleOpts(f) {
  const up = F_RULE[fRuleOf(fById(fPar(f)))];
  const none = up
    ? { lab: `위 폴더를 따름 (${up.lab})`, tip: '이 폴더에 따로 정하지 않고 위 폴더의 규칙을 그대로 씁니다' }
    : { lab: '규칙 없음', tip: '폴더 규칙 없이, 트레이너마다 「포인트」 칸에서 고른 기준을 씁니다' };
  return [['', none], ...Object.entries(F_RULE)];
}
function folderRuleFlipRow(t) {
  const ed = baseEdited(t);
  const note = ed.length ? `<span class="warn">고쳐 둔 값: ${esc(ed.map(n => `${n} ${t.base[n] ?? 0}`).join(' · '))}</span>` : '고친 값 없음';
  return `<li><b>${esc(t.name || '이름 없음')}</b> <span class="small">${note}</span></li>`;
}
function folderRuleNote(f, rule) {
  if (rule === (f.rule || '')) return '<span class="muted">지금 쓰는 규칙입니다.</span>';
  const { hit, flips } = folderRuleEffect(f, rule);
  if (!hit.length) return '<span class="muted">지금 규칙이 바뀌는 트레이너는 없습니다.</span>';
  if (!flips.length) return `트레이너 ${hit.length}명의 규칙이 바뀝니다. 포인트 값은 그대로입니다.`;
  const seen = flips.filter(tVis);
  const hid = flips.length - seen.length;
  return `트레이너 ${hit.length}명의 규칙이 바뀌고, 그중 <b class="warn">${flips.length}명은 포인트가 새 기준의 기본값으로 돌아갑니다.</b>
 <ul class="frlist">${seen.map(folderRuleFlipRow).join('')}${hid ? `<li class="muted">안 보이는 비공개 트레이너 ${hid}명</li>` : ''}</ul>`;
}
function applyFolderRule(f, rule) {
  const old = f.rule;
  const ids = [f.id, ...fDesc(f.id)];
  const kept = S.trainers
    .filter(t => ids.includes(tFolder(t)))
    .map(t => [t, clone({ base: t.base, misag: t.misag, misagF: t.misagF, solo: t.solo })]);
  setFolderRule(f, rule);
  save();
  renderChar();
  const now = F_RULE[fRuleOf(f)];
  const undo = () => {
    if (!S.folders.includes(f)) return;
    setFolderRule(f, old);
    for (const [t, was] of kept)
      for (const k of ['base', 'misag', 'misagF', 'solo']) {
        if (was[k] === undefined) delete t[k];
        else t[k] = was[k];
      }
    save();
    renderChar();
    toast('규칙과 포인트를 되돌렸습니다');
  };
  toastAct(`「${f.name || ''}」 → ${now ? now.lab : '규칙 없음'}`, '실행 취소', undo, 10000);
}
function openFolderRule(f) {
  const cur = f.rule || '';
  const opts = folderRuleOpts(f)
    .map(
      ([v, o]) =>
        `<label class="oab"><input type="radio" name="frule" value="${esc(v)}" ${v === cur ? 'checked' : ''}><span><b>${esc(o.lab)}</b><br><span class="small muted">${esc(o.tip)}</span></span></label>`
    )
    .join('');
  const l = openModal(`<div class="mhead"><h2>「${esc(f.name || '이름 없는 폴더')}」 규칙</h2></div>
 <div class="mbody"><div class="olab">${opts}</div><div class="small" data-frnote aria-live="polite">${folderRuleNote(f, cur)}</div></div>
 <div class="mfoot"><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-ok disabled>바꾸기</button></div>`);
  const picked = () => $('input[name=frule]:checked', l).value;
  l.addEventListener('change', () => {
    $('[data-frnote]', l).innerHTML = folderRuleNote(f, picked());
    $('[data-ok]', l).disabled = picked() === cur;
  });
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (!e.target.closest('[data-ok]')) return;
    const rule = picked();
    closeModal();
    applyFolderRule(f, rule);
  });
}

