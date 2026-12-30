/* ── 조각 11_tune.js — 상세 조정 탭 ── */
/* ---------- 상세 조정 탭 (10-22 망령): 이 포켓몬만의 상태 변화 사양 · 소지품 사양을 한곳에서 보고 고친다 ----------
   p.tune = {st:[{st:'아쿠아링',v:'1/6'}], item:'소지품 구문(js/fx/itemrule.js 꼴)', itemName:'그 구문을 쓴 소지품'}
   오레마스 import.js 가 st → 자동화 「상세 조정」의 「상태수정」 줄로, item → itemTune 으로 가져간다. 효과 글 · 「구문」 버튼으로 걸어 둔 것도 같이 보여 준다 */
const TUNE_ST = [
  ['아쿠아링', 'AquaRing', 1, 8, '회복'],
  ['뿌리박기', 'Ingrain', 1, 16, '회복'],
  ['환희의노래', 'Chant', 1, 16, '회복'],
  ['희망사항', 'Wish', 1, 2, '회복'],
  ['씨뿌리기', 'LeechSeed', 1, 8, '흡수'],
  ['독', 'Poison', 1, 8, '대미지'],
  ['화상', 'Burn', 1, 16, '대미지'],
  ['악몽', 'Nightmare', 1, 4, '대미지'],
  ['저주', 'Curse', 1, 4, '대미지'],
  ['조이기', 'Bind', 1, 8, '대미지']
];
/* 12-25 망령 「상세 조정도 쓰기 편하게」: 상태 줄마다 눌러서 고르는 비율 단추 */
const TUNE_QUICK = ['1/16', '1/8', '1/6', '1/4', '1/3', '1/2'];
const FRAC_RE = /^\s*(\d+)\s*\/\s*(\d+)\s*$/;
const fracOk = v => FRAC_RE.test(v || '') && +String(v).split('/')[1] > 0;
/* 11-03 저녁: 읽기만 할 때는 p.tune 을 만들지 않는다 (펼친 시트마다 문서가 바뀐 것으로 잡혀 열 때마다 다시 올라갔다). 고칠 곳은 tuneOf(p,true) */
function tuneOf(p, w) {
  let t = p.tune;
  if (!t || typeof t !== 'object') {
    if (!w) return { st: [], item: '', itemName: '', crit: {} };
    t = p.tune = {};
  }
  if (!Array.isArray(t.st)) t.st = [];
  t.st = t.st.filter(x => x && TUNE_ST.some(r => r[0] === x.st));
  t.item = String(t.item || '');
  t.itemName = String(t.itemName || '');
  if (!t.crit || typeof t.crit !== 'object' || Array.isArray(t.crit)) t.crit = {};
  return t;
}
function tuneDsl(p) {
  return tuneOf(p)
    .st.filter(x => fracOk(x.v))
    .map(x => `상태수정 ${x.st} ${String(x.v).replace(/\s+/g, '')}`)
    .join('\n');
}
const dexOwn = p => p.dexFw != null && p.dexFw !== '';
function tuneCount(p) {
  const t = tuneOf(p);
  return t.st.length + (t.item.trim() ? 1 : 0) + (Object.keys(t.crit).length ? 1 : 0) + (dexOwn(p) ? 1 : 0);
}
/* 상태 변화 한 가지를 이 포켓몬만의 값으로 (v 가 비면 기본으로 되돌린다) */
function tuneStSet(p, ko, v) {
  const T = tuneOf(p, true);
  T.st = T.st.filter(x => x.st !== ko);
  if (v) T.st.push({ st: ko, v });
}
/* 10-23 망령: 포켓몬마다 급소 규칙 — 오레마스가 불러오면 공격 창이 자동으로 쓴다 (critRule). 셋째 칸 = 급소 단계별 확률(%) */
const CRIT_TBL = [
  ['', '기본', [6.25, 12.5, 25, 50, 100]],
  ['2', '5세대', [6.25, 12.5, 25, 33.3, 50]],
  ['1', '6세대', [6.25, 12.5, 50, 100]],
  ['3', '7세대 이후', [4.17, 12.5, 50, 100]]
];
const CRIT_DMG = [
  ['', '×1.5'],
  ['2', '×2'],
  ['2.25', '×2.25'],
  ['2.5', '×2.5'],
  ['3', '×3']
];
const CRIT_STEP_MAX = 6;
/* 12-25 망령 「상세 조정 ui 개선 · 쓰기 편하게」: 고르는 칸은 펼침 목록 대신 눌러서 고르는 단추 줄로 */
function tuneSeg(act, key, D, cur, opts) {
  return `<span class="tseg" role="group">${opts
    .map(
      ([v, l]) =>
        `<button type="button" class="${String(cur) === v ? 'on' : ''}" data-act="${act}" ${D} data-k="${key}" data-v="${v}" aria-pressed="${String(cur) === v}">${esc(l)}</button>`
    )
    .join('')}</span>`;
}
function tuneStep(key, D, val, lab) {
  const n = +val || 0;
  return `<div class="tstep"><span>${lab}</span><button type="button" class="btn sm" data-act="tuneCr" ${D} data-k="${key}" data-d="-1" aria-label="${lab} 내리기" ${n ? '' : 'disabled'}>−</button><b class="mono">${n ? '+' + n : '0'}</b><button type="button" class="btn sm" data-act="tuneCr" ${D} data-k="${key}" data-d="1" aria-label="${lab} 올리기" ${n >= CRIT_STEP_MAX ? 'disabled' : ''}>+</button></div>`;
}
function tuneCritPrev(c) {
  const row = CRIT_TBL.find(r => r[0] === String(c.tbl || '')) || CRIT_TBL[0];
  const at = Math.min(+c.add || 0, row[2].length - 1);
  const dmg = (CRIT_DMG.find(r => r[0] === String(c.dmg || '')) || CRIT_DMG[0])[1];
  const ladder = row[2].map((r, i) => `<span class="${i === at ? 'on' : ''}"><small>+${i}</small>${r}%</span>`).join('');
  const hit = c.sure ? '언제나 급소' : `급소 ${row[2][at]}%`;
  return `<div class="tcprev"><div class="tladder">${ladder}</div><div class="small">때릴 때 <b>${hit}</b> · 급소 대미지 <b>${dmg}</b>${c.never ? ' · 맞을 때 <b>급소 없음</b>' : +c.guard ? ` · 맞을 때 상대 급소 단계 <b>−${+c.guard}</b>` : ''}<span class="faint"> — 기술 · 지시 · 상태의 급소 보정은 배틀에서 더해진다</span></div></div>`;
}
function tuneCritBox(T, D) {
  const c = T.crit;
  const tog = (k, l) =>
    `<button type="button" class="ttog${c[k] ? ' on' : ''}" data-act="tuneCr" ${D} data-k="${k}" aria-pressed="${!!c[k]}">${l}</button>`;
  return `<section class="tbox">${tuneHead('급소 규칙', '공격 창이 자동으로 쓴다', Object.keys(c).length ? 'crit' : '', D)}
  <div class="tfld"><span class="tlab">급소 표</span>${tuneSeg(
    'tuneCr',
    'tbl',
    D,
    c.tbl || '',
    CRIT_TBL.map(r => [r[0], r[1]])
  )}</div>
  <div class="tfld"><span class="tlab">급소 대미지</span>${tuneSeg('tuneCr', 'dmg', D, c.dmg || '', CRIT_DMG)}</div>
  <div class="tfld">${tuneStep('add', D, c.add, '급소 랭크')}${tuneStep('guard', D, c.guard, '급소 방호')}</div>
  <div class="tfld">${tog('sure', '공격이 언제나 급소')}${tog('never', '급소에 맞지 않는다')}</div>
  ${tuneCritPrev(c)}</section>`;
}
/* 배틀 쪽 OM_FX.stMod 가 읽는 꼴로 시트를 옮겨 그대로 물어본다 (상세 조정 칸은 빼고: 글 · 구문에서 온 것만) */
function tuneMon(p) {
  const K = OM_FX;
  const auto = {};
  for (const k in p.auto || {}) {
    const v = String(p.auto[k] || '').trim();
    if (v) auto[FXK(k)] = { dsl: v, ops: K.parse(v).ops };
  }
  const ab = idx.abil.get(p.ability),
    it = itemRow(p);
  return {
    auto,
    pots: p.pots.map((n, i) => (n && n !== '-' ? { name: String(n).replace(/『|』/g, ''), eff: potEffOf(p, i) } : null)).filter(Boolean),
    excl: p.excl && p.excl.name ? { name: p.excl.name, eff: p.excl.eff || '' } : null,
    exclX: (p.exclX || []).filter(x => x && x.name),
    ability: p.ability || '',
    abilityEff: ab ? ab[2] : '',
    item: p.item || '',
    itemEff: it ? it[4] : ''
  };
}
/* 효과 글 · 구문이 바꿔 둔 상태 변화 비율 (없으면 null) */
function tuneStSrc(p, en) {
  if (!fxReady()) return null;
  try {
    return OM_FX.stMod(tuneMon(p), en);
  } catch (e) {
    return null;
  }
}
function tuneItemBase(p) {
  const it = itemRow(p);
  const IR = window.OM_ITEMRULE;
  if (!it || !IR) return '';
  try {
    return IR.toText(IR.ruleOf(p.item, { eff: it[4], auto: it[7] || '' }));
  } catch (e) {
    return '';
  }
}
function tuneItemPrev(dsl) {
  const IR = window.OM_ITEMRULE;
  if (!IR || !dsl.trim()) return '<span class="faint">비어 있음 — 소지품 DB 의 구문(없으면 효과 글)을 그대로 쓴다</span>';
  const r = IR.parse(dsl);
  const tx = IR.toText(r.rule);
  return (
    (tx ? `<b>읽은 결과</b><pre class="tpre">${esc(tx)}</pre>` : '<span class="warn">읽은 규칙이 없다</span>') +
    (r.errs.length ? `<div class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</div>` : '')
  );
}
/* 10-22 망령: 상세 조정에서 바로 구문을 걸 수 있게 — 이 포켓몬의 포텐셜 · 특성 · 소지품 목록. 12-25: 폼의 특성 · 교체 포텐셜 · 폼 전용도 */
function tuneCands(p) {
  const C = [];
  const add = (kind, name, slot, lab) => {
    if (name && name !== '-' && !C.some(c => FXK(c.name) === FXK(name))) C.push({ kind, name, slot, lab });
  };
  add('pot', p.excl && p.excl.name, 'excl', '전용');
  (p.exclX || []).forEach((x, xi) => add('pot', x && x.name, 'x' + xi, '전용 ' + (xi + 2)));
  (p.pots || []).forEach((n, i) => add('pot', n, i, '#' + (i + 1)));
  add('trait', p.ability, null, '특성');
  add('item', p.item, null, '소지품');
  (p.items2 || []).forEach((x, xi) => add('item', x && x.item, null, '소지품 ' + (xi + 2)));
  (p.forms || []).forEach((f, fk) => {
    if (!f) return;
    const lab = '폼 ' + (f.name || fk + 1);
    add('trait', f.ability, null, lab + ' 특성');
    (f.pots || []).forEach((x, xi) => add('pot', x && x.name, 'f' + fk + '.' + xi, lab));
    (f.exs || []).forEach((x, xi) => add('pot', x && x.name, 'e' + fk + '.' + xi, lab + ' 전용'));
  });
  return C;
}
/* 12-25 망령 「상세 조정에 자동화 추가」: 구문이 없는 칸은 효과 글에서 추천 구문을 뽑아 둔다.
   clean = 고를 것 · 모르는 줄이 없어 그대로 넣어도 되는 추천 (아니면 구문 창을 열어서 본다) */
function tuneSuggest(p, c) {
  const PL = window.MKM_POTLINT;
  const text = fxEffOf(p, c.kind, c.name, c.slot);
  if (!PL || !text) return null;
  try {
    const lines = (PL.suggest(text) || {}).lines || [];
    if (!lines.length) return null;
    const pick = lines.some(l => /^(?:선택|확인)\s*[:：]|^-\s/.test(l));
    const unknown = OM_FX.parse(lines.join('\n')).ops.some(o => o.k === '?');
    return { dsl: lines.join('\n'), clean: !pick && !unknown };
  } catch (e) {
    return null;
  }
}
/* 구문 칸 하나의 지금 상태: own 이 포켓몬만의 구문 · rm 같은 이름의 레디메이드 · man 레디메이드는 있으나 손으로 · rule 소지품 구문(소지품 사양 칸)이 이미 처리 · sug 추천 있음 · none */
function tuneAutoState(p, c) {
  const own = String((p.auto || {})[FXK(c.name)] || '').trim();
  if (own) return { st: 'own', dsl: own };
  const rm = fxRm(c.kind, c.name, p);
  if (rm && rm.ops && rm.ops.length) return { st: rm.manual ? 'man' : 'rm', dsl: OM_FX.unparse(rm.ops).join('\n') };
  const rule = c.kind === 'item' ? tuneItemBase([p, ...(p.items2 || [])].find(x => x && x.item === c.name)) : '';
  if (rule) return { st: 'rule', dsl: rule };
  const sug = tuneSuggest(p, c);
  return sug ? { st: 'sug', dsl: sug.dsl, clean: sug.clean } : { st: 'none', dsl: '' };
}
const TUNE_AUTO_LAB = {
  own: '구문 ✓',
  rm: '레디메이드 자동',
  man: '레디메이드 · 손으로',
  rule: '소지품 구문으로 돎',
  sug: '추천 있음',
  none: '구문 없음'
};
/* 구문 이름이 지금 시트의 어느 칸과도 안 맞는 것 (포텐셜 이름을 바꾼 뒤 남은 옛 구문) */
function tuneStale(p, t = trOfPoke(p)) {
  const used = new Set([...tuneCands(p).map(c => c.name), ...tuneShared(t)].map(FXK));
  return Object.keys(p.auto || {}).filter(k => String(p.auto[k] || '').trim() && !used.has(FXK(k)));
}
/* 트레이너 고유 포텐셜 · 공유 폼의 이름: 거기에 구문이 없으면 웹툴이 포켓몬의 구문을 대신 읽으므로 남은 것으로 세지 않는다 */
function tuneShared(t) {
  if (!t) return [];
  const forms = (t.sforms || []).flatMap(f =>
    f ? [f.ability, ...(f.pots || []).map(x => x && x.name), ...(f.exs || []).map(x => x && x.name)] : []
  );
  return [...(t.unique || []).map(u => u && u.name), ...forms];
}
/* 12-30 망령 「수정하거나 삭제한 포텐셜들이나 이미지가 데이터론 쌓여있는 경우가 종종 있었던거 같은데?」:
   칸에서 이름을 바꾸거나 뺐으면 옛 이름의 구문도 같이 지운다. 같은 이름이 다른 칸 · 폼에 남아 있으면 그대로 둔다 */
function autoForget(p, name) {
  if (!p || !name) return;
  tuneStale(p)
    .filter(k => FXK(k) === FXK(name))
    .forEach(k => delete p.auto[k]);
}
function tuneAutoRow(c, s, D) {
  const N = `${D} data-name="${esc(FXK(c.name))}"`;
  const open = l => `<button type="button" class="btn sm ghost" data-act="tuneFxK" ${N}>${l}</button>`;
  const btns =
    s.st === 'own'
      ? open('고치기') + `<button type="button" class="btn sm ghost danger" data-act="tuneFxDel" ${N}>지우기</button>`
      : s.st === 'sug'
        ? (s.clean ? `<button type="button" class="btn sm pri" data-act="tuneFxSug" ${N}>추천 넣기</button>` : '') + open('열어서 보기')
        : open(s.st === 'none' ? '구문 쓰기' : '따로 쓰기');
  return `<div class="tar s-${s.st}"><div class="tarh"><span class="kindb">${esc(c.lab)}</span><b>${esc(c.name)}</b><span class="tbadge">${TUNE_AUTO_LAB[s.st]}</span><span class="sp"></span>${btns}</div>${s.dsl ? `<pre class="tpre">${s.st === 'sug' ? '<i>추천</i> ' : ''}${esc(s.dsl)}</pre>` : ''}</div>`;
}
function tuneAutoBox(p, D) {
  if (!fxReady())
    return `<section class="tbox full">${tuneHead('자동화 구문', '', '', D)}<p class="small warn">자동화 구문 스크립트를 불러오는 중이다</p></section>`;
  const rows = tuneCands(p).map(c => [c, tuneAutoState(p, c)]);
  const nSug = rows.filter(([, s]) => s.st === 'sug' && s.clean).length;
  const stale = tuneStale(p);
  const cnt = k => rows.filter(([, s]) => s.st === k).length;
  const sum = [
    ['own', '구문'],
    ['rm', '레디메이드'],
    ['rule', '소지품 구문'],
    ['sug', '추천'],
    ['none', '없음']
  ]
    .filter(([k]) => cnt(k))
    .map(([k, l]) => `${l} ${cnt(k)}`)
    .join(' · ');
  return `<section class="tbox full">${tuneHead('자동화 구문', sum || '포텐셜 · 특성 · 소지품을 넣으면 여기서 구문을 건다', '', D)}
  ${nSug || stale.length ? `<div class="row tbar">${nSug ? `<button type="button" class="btn sm pri" data-act="tuneFxSugAll" ${D}>추천 한 번에 넣기 (${nSug})</button>` : ''}${stale.length ? `<button type="button" class="btn sm ghost danger" data-act="tuneFxDrop" ${D}>시트에 없는 구문 지우기 (${stale.length})</button>` : ''}</div>` : ''}
  <div class="tars">${rows.map(([c, s]) => tuneAutoRow(c, s, D)).join('')}${stale
    .map(
      k =>
        `<div class="tar s-stale"><div class="tarh"><span class="kindb">?</span><b>${esc(k)}</b><span class="tbadge">시트에 없는 이름</span><span class="sp"></span><button type="button" class="btn sm ghost danger" data-act="tuneFxDel" ${D} data-name="${esc(k)}">지우기</button></div><pre class="tpre">${esc(String(p.auto[k]).trim())}</pre></div>`
    )
    .join('')}</div>
  <p class="small faint tnote">구문이 없어도 웹툴이 효과 글을 직접 읽어 처리하는 것이 있다. 「추천」은 효과 글에서 뽑은 것이니 넣기 전에 한 번 읽어 본다.</p></section>`;
}
/* 칸 머리: 제목 · 한 줄 설명 · (바뀐 칸이면) 기본으로 되돌리기 */
function tuneHead(title, sub, resetKey, D) {
  return `<div class="thead"><b>${title}</b>${sub ? `<span class="small muted">${esc(sub)}</span>` : ''}<span class="sp"></span>${resetKey ? `<button type="button" class="btn sm ghost" data-act="tuneReset" ${D} data-k="${resetKey}">기본으로</button>` : ''}</div>`;
}
/* 12-25 망령 「상태변화는 아이콘은?」: 상태 DB 의 그림(웹툴과 같은 것)을 줄과 요약 꼬리표에. 가리키면 상태 설명이 뜬다 */
function tuneStIco(ko) {
  const en = (TUNE_ST.find(r => r[0] === ko) || [])[1];
  const st = (((window.OM_DB || {}).states || {}).st || {})[en] || {};
  const src = stIcon(st.img || (en ? en + '.webp' : ''));
  return src ? `<img class="tsti" src="${esc(src)}" alt="" title="${esc((st.desc || []).join('\n'))}" loading="lazy">` : '';
}
function tuneStRow(p, T, D, row) {
  const [ko, en, n, d, kind] = row;
  const tu = T.st.find(x => x.st === ko);
  const src = tuneStSrc(p, en);
  const base = `${n}/${d}`;
  const own = tu && fracOk(tu.v) ? String(tu.v).replace(/\s+/g, '') : '';
  const fin = own || (src ? `${src.n}/${src.d}` : base);
  const K = `${D} data-k="${esc(ko)}"`;
  const quick = TUNE_QUICK.map(
    v =>
      `<button type="button" class="${v === own ? 'on' : v === fin ? 'cur' : ''}" data-act="tuneSet" ${K} data-v="${v}" aria-pressed="${v === own}">${v}</button>`
  ).join('');
  return `<div class="tst k-${kind}${own ? ' mod' : ''}"><div class="tstn">${tuneStIco(ko)}<b>${esc(ko)}</b><span class="small muted">${kind} · 기본 ${base}</span>${src ? `<span class="small tsrc">『${esc(src.name)}』 ${src.n}/${src.d}</span>` : ''}</div>
   <div class="tseg tq">${quick}<input class="mono" data-tunest="${esc(ko)}" ${D} value="${esc(own && !TUNE_QUICK.includes(own) ? own : '')}" placeholder="직접" inputmode="numeric" aria-label="${esc(ko)} 비율 직접 적기"></div>
   <div class="tfin mono"><b>${esc(fin)}</b>${own ? `<button type="button" class="btn sm ghost danger" data-act="tuneSet" ${K} data-v="" aria-label="${esc(ko)} 기본으로">✕</button>` : ''}</div></div>`;
}
function tuneStBox(p, T, D) {
  return `<section class="tbox full">${tuneHead('상태 변화 사양', '턴 종료 회복 · 대미지 비율', T.st.length ? 'st' : '', D)}
  <div class="tsts">${TUNE_ST.map(r => tuneStRow(p, T, D, r)).join('')}</div>
  <p class="small faint tnote">비율을 누르면 이 포켓몬만 그 값이 된다(다시 누르면 풀린다). 효과 글의 「아쿠아링」에 의한 회복량을 강화(1/8 → 1/6) 나 구문 상태수정 아쿠아링 1/6 도 여기 잡히고, 여기서 고른 값이 먼저다.</p></section>`;
}
/* 12-25: 소지품 구문에 자주 쓰는 줄 — 누르면 아래 칸 끝에 붙는다 (꼴은 js/fx/itemrule.js) */
const TUNE_ITEM_LINES = [
  '공격 강화 ×1.2',
  '받는 대미지 ×0.67',
  '급소 +1',
  '턴 종료: 회복 1/16',
  '턴 종료: 대미지 1/8',
  '맞으면: 공격 +1',
  'HP 1/4 이하: 회복 1/4',
  '버티기 HP 가득',
  '소모품'
];
const tuneLineBtns = (D, k) =>
  `<div class="tlines">${TUNE_ITEM_LINES.map(l => `<button type="button" data-act="tuneItemLine" ${D} data-k="${k}" data-v="${esc(l)}">+ ${esc(l)}</button>`).join('')}</div>`;
/* 소지품 칸: 0 = 1번 칸(포켓몬 자신), 1 · 2 = p.items2 */
const slotOf = (p, k) => (+k ? (p.items2 || [])[+k - 1] : p);
/* 12-25 망령 「오리지널 소지품도 여기 넣어서 작동」: 이 포켓몬 시트에만 있는 소지품(itemOwn)을 창을 열지 않고 바로 적는다 */
function ownItemForm(p, k, D) {
  const x = slotOf(p, k);
  const o = ownItem(x);
  const F = f => `data-ownf="${f}" ${D} data-k="${k}"`;
  const inDb = idx.items.get(x.item);
  return `<div class="town">
  <div class="tfld"><input class="tonm" ${F('name')} value="${esc(o.name)}" aria-label="소지품 이름" placeholder="이름"><input class="tosk" ${F('sock')} value="${esc(o.sock || '-')}" aria-label="소켓" title="소켓"><button type="button" class="ttog${o.cons ? ' on' : ''}" data-act="ownCons" ${D} data-k="${k}" aria-pressed="${!!o.cons}">소모품</button></div>
  <label class="tlab">효과 글<textarea class="titem" ${F('eff')} rows="3" placeholder="예) 턴 종료 시 「HP」를 1/16만큼 회복한다">${esc(brN(o.eff || ''))}</textarea></label>
  <label class="tlab">구문 <span class="faint">비우면 효과 글을 읽는다</span><textarea class="titem" ${F('auto')} rows="3" placeholder="예) 턴 종료: 회복 1/16">${esc(o.auto || '')}</textarea></label>
  ${tuneLineBtns(D, k)}
  <div class="small" id="ownPrev-${p.id}-${k}">${ownItemPrev(o)}</div>
  <div class="row tbar"><button type="button" class="btn sm" data-act="ownGen" ${D} data-k="${k}">효과 글에서 구문 뽑기</button>${inDb ? `<button type="button" class="btn sm ghost" data-act="ownDrop" ${D} data-k="${k}">소지품 DB 것으로 되돌리기</button>` : ''}</div></div>`;
}
const ownRuleOf = o => window.OM_ITEMRULE.fromEff(o.name, (o.cons ? '소모품/' : '') + (o.eff || ''));
/* 배틀이 이 오리지널을 어떻게 읽는지: 구문이 있으면 구문, 없으면 효과 글 */
function ownItemPrev(o) {
  if (!fxReady() || !window.OM_ITEMRULE) return '';
  if (String(o.auto || '').trim()) return tuneItemPrev(o.auto);
  const IR = window.OM_ITEMRULE;
  const r = ownRuleOf(o);
  return IR.has(r)
    ? `<b>효과 글에서 읽은 것</b><pre class="tpre">${esc(IR.toText(r))}</pre>`
    : '<span class="faint">소지품 구문으로 읽은 것이 없다 — 아래 「자동화 구문」 칸에서 따로 걸 수 있다</span>';
}
/* 오리지널 칸의 글자를 고칠 때. done = 칸을 떠났을 때(다시 그린다 — 단추를 누르며 떠난 것이면 그 누름이 먼저 먹게 조금 늦춘다) */
function ownFieldEdit(el, done) {
  const t = S.trainers[+el.dataset.i];
  const P = t && t.pokemon[+el.dataset.j];
  const x = P && slotOf(P, el.dataset.k);
  const o = x && ownItem(x);
  if (!o) return;
  const f = el.dataset.ownf;
  if (f === 'name') {
    if (!done) return;
    if (!el.value.trim()) {
      el.value = o.name;
      return toast('이름을 입력하세요');
    }
    ownRename(P, x, el.value.trim());
  } else o[f] = el.value;
  save();
  const pv = $(`#ownPrev-${P.id}-${el.dataset.k}`);
  if (pv) pv.innerHTML = ownItemPrev(o);
  if (done) setTimeout(() => refreshTrainer(t), 250);
}
/* 이름을 바꾸면 그 이름으로 걸어 둔 자동화 구문도 따라간다 */
function autoMove(p, from, to) {
  const old = FXK(from),
    now = FXK(to);
  if (!now || old === now || !p.auto || !p.auto[old]) return;
  if (!p.auto[now]) p.auto[now] = p.auto[old];
  delete p.auto[old];
}
function ownRename(P, x, name) {
  autoMove(P, x.item, name);
  x.item = x.itemOwn.name = name;
}
/* 지금 소지품(DB)을 이 포켓몬만의 오리지널로 옮겨 적는다. 소지품 구문으로 못 옮기는 레디메이드는 자동화 구문으로 */
function ownFromDb(P, k) {
  const x = slotOf(P, k);
  const r = idx.items.get(x.item) || [];
  const T = tuneOf(P);
  const tuned = T.item.trim() && T.itemName === x.item ? T.item.trim() : '';
  const auto = tuned || tuneItemBase(x);
  const rm = fxRm('item', x.item);
  x.itemOwn = { name: x.item, kind: r[0] || '오리지널', cons: r[3] === 'O', sock: r[5] || '-', eff: brN(r[4] || ''), auto };
  if (tuned) TUNE_RESET.item(P);
  const key = FXK(x.item);
  if (!auto && rm && !rm.manual && (rm.ops || []).length && !(P.auto || {})[key]) {
    P.auto = P.auto || {};
    P.auto[key] = OM_FX.unparse(rm.ops).join('\n');
  }
}
function tuneDbItem(p, T, D) {
  const it = itemRow(p);
  const base = fxReady() ? tuneItemBase(p) : '';
  const stale = T.item.trim() && T.itemName && T.itemName !== p.item;
  return `${it ? `<div class="small titeff">${rich(it[4])}</div>` : ''}
  ${base ? `<details class="small"><summary>소지품 DB 구문 ${it && String(it[7] || '').trim() ? '' : '(효과 글에서 읽은 것)'}</summary><pre class="tpre">${esc(base)}</pre></details>` : ''}
  ${stale ? `<p class="small warn">『${esc(T.itemName)}』용으로 적은 구문이다 — 지금 소지품과 달라 배틀에서 쓰이지 않는다</p>` : ''}
  <textarea class="titem" data-tuneitem="${p.id}" ${D} rows="3" placeholder="비우면 소지품 DB 구문 그대로 · 예) 턴 종료: 회복 1/8">${esc(T.item)}</textarea>
  ${tuneLineBtns(D, 0)}
  <div class="small" id="tunePrev-${p.id}">${fxReady() ? tuneItemPrev(T.item) : ''}</div>
  ${base ? `<div class="row tbar"><button class="btn sm" data-act="tuneItemCopy" ${D}>DB 구문 가져와 고치기</button></div>` : ''}`;
}
/* 소지품 칸 하나: 비었으면 고르기 · 만들기, 오리지널이면 바로 적는 칸, DB 소지품이면 효과와 「오리지널로 바꾸기」 */
function tuneItemSlot(p, k, T, D) {
  const x = slotOf(p, k);
  const own = ownItem(x);
  const A = `${D} data-k="${k}"`;
  const pick = `<button type="button" class="btn sm" ${k ? `data-act="pickItemX" ${D} data-k="${k - 1}"` : `data-act="pickItem" ${D}`}>${x.item ? '바꾸기' : 'DB 에서 고르기'}</button>`;
  const make = `<button type="button" class="btn sm ${x.item ? '' : 'pri'}" data-act="ownNew" ${A}>${x.item ? '이 포켓몬만의 오리지널로 바꾸기' : '+ 오리지널 만들기'}</button>`;
  const head = `<div class="tith">${(p.items2 || []).length ? `<span class="kindb">소지품 ${k + 1}</span>` : ''}${x.item ? `${itemIco(x.item)}<b>${esc(x.item)}</b>` : '<span class="small faint">소지품이 없다</span>'}${own ? '<span class="tbadge own">오리지널 · 이 포켓몬만</span>' : ''}<span class="sp"></span>${own ? '' : make}${pick}</div>`;
  if (!x.item) return head;
  if (own) return head + ownItemForm(p, k, D);
  const r = itemRow(x);
  return head + (k ? (r ? `<div class="small titeff">${rich(r[4])}</div>` : '') : tuneDbItem(p, T, D));
}
function tuneItemBox(p, T, D) {
  const slots = [0, ...(p.items2 || []).map((x, i) => i + 1)];
  return `<section class="tbox${slots.some(k => ownItem(slotOf(p, k))) || slots.length > 1 ? ' full' : ''}">${tuneHead('소지품 사양', '이 포켓몬이 들었을 때만 · 소지품 DB 는 그대로', T.item.trim() ? 'item' : '', D)}
  <div class="titg">${slots.map(k => `<div class="tits">${tuneItemSlot(p, k, T, D)}</div>`).join('')}</div></section>`;
}
/* 12-25: 탭 맨 위 한 줄 — 지금 이 포켓몬에 걸린 조정을 한눈에, 다른 포켓몬 것 가져오기 · 파티에 퍼뜨리기 · 모두 기본으로 */
/* 꼬리표마다 이미 피한 HTML 조각을 돌려준다 */
function tuneSumChips(p, T) {
  const c = T.crit;
  const L = T.st.map(x => tuneStIco(x.st) + esc(`${x.st} ${x.v}`));
  if (T.item.trim()) L.push('소지품 구문');
  [p, ...(p.items2 || [])].filter(ownItem).forEach(x => L.push('오리지널 소지품 ' + esc(x.item)));
  if (Object.keys(c).length)
    L.push(
      '급소 ' +
        [
          c.tbl ? (CRIT_TBL.find(r => r[0] === String(c.tbl)) || CRIT_TBL[0])[1] : '',
          +c.add ? '랭크 +' + +c.add : '',
          +c.guard ? '방호 ' + +c.guard : '',
          c.dmg ? '×' + esc(c.dmg) : '',
          c.sure ? '언제나' : '',
          c.never ? '안 맞음' : ''
        ]
          .filter(Boolean)
          .join(' · ')
    );
  if (dexOwn(p)) L.push('해석 차단 ' + esc(dexName(p.dexFw)));
  return L;
}
function tuneSumBar(t, p, T, D) {
  const L = tuneSumChips(p, T);
  const others = (t.pokemon || []).filter(q => q !== p && tuneCount(q));
  return `<div class="tsum"><div class="tsumc">${L.length ? L.map(x => `<span class="tchip">${x}</span>`).join('') : '<span class="small faint">조정한 것이 없다 — 모두 룰 기본값</span>'}</div>
  <div class="row tsumb">${others.length ? `<select data-tunefrom="${p.id}" aria-label="가져올 포켓몬">${others.map(q => `<option value="${esc(q.id)}">${esc(q.name || '(이름 없음)')} (${tuneCount(q)})</option>`).join('')}</select><button type="button" class="btn sm" data-act="tuneCopy" ${D}>가져오기</button>` : ''}${L.length && (t.pokemon || []).length > 1 ? `<button type="button" class="btn sm" data-act="tuneSpread" ${D} title="상태 변화 · 급소 규칙 · 해석 차단을 이 트레이너의 다른 포켓몬에게도 넣는다">파티 전체에 넣기</button>` : ''}${L.length ? `<button type="button" class="btn sm ghost danger" data-act="tuneReset" ${D} data-k="all">모두 기본으로</button>` : ''}</div></div>`;
}
/* 포켓몬 사이에 옮기는 것은 상태 변화 · 급소 규칙 · 해석 차단뿐 (소지품 구문은 그 소지품에 묶여 있어 안 옮긴다) */
function tuneCopyTo(from, to) {
  const F = tuneOf(from);
  const T = tuneOf(to, true);
  T.st = F.st.map(x => ({ st: x.st, v: x.v }));
  T.crit = Object.assign({}, F.crit);
  if (dexOwn(from)) {
    to.dexFw = from.dexFw;
    to.dexFwParts = Object.assign({}, from.dexFwParts || {});
  } else {
    delete to.dexFw;
    delete to.dexFwParts;
  }
}
const TUNE_RESET = {
  st: p => (tuneOf(p, true).st = []),
  item: p => Object.assign(tuneOf(p, true), { item: '', itemName: '' }),
  crit: p => (tuneOf(p, true).crit = {}),
  dex: p => {
    delete p.dexFw;
    delete p.dexFwParts;
  }
};
/* 상세 조정 탭의 단추 — 12_events_char.js 의 누름 처리가 이 표를 먼저 본다. c = {T 트레이너, P 포켓몬, b 누른 단추, rf 저장하고 다시 그리기} */
const TUNE_ACTS = {
  tuneSet({ P, b, rf }) {
    const ko = b.dataset.k;
    const cur = (tuneOf(P).st.find(x => x.st === ko) || {}).v || '';
    tuneStSet(P, ko, b.dataset.v === cur ? '' : b.dataset.v);
    rf();
  },
  tuneCr({ P, b, rf }) {
    const c = tuneOf(P, true).crit;
    const k = b.dataset.k;
    if (b.dataset.d) c[k] = Math.max(0, Math.min(CRIT_STEP_MAX, (+c[k] || 0) + +b.dataset.d));
    else if (b.dataset.v != null) c[k] = b.dataset.v;
    else c[k] = c[k] ? 0 : 1;
    if (!c[k]) delete c[k];
    rf();
  },
  tuneDex({ P, b, rf }) {
    if (b.dataset.v === '') TUNE_RESET.dex(P);
    else P.dexFw = b.dataset.v;
    rf();
  },
  async tuneReset({ P, b, rf }) {
    const k = b.dataset.k;
    if (k === 'all' && !(await ask('이 포켓몬의 상세 조정을 모두 기본으로 되돌릴까요? (자동화 구문은 그대로 둡니다)', '되돌리기'))) return;
    (k === 'all' ? Object.keys(TUNE_RESET) : [k]).forEach(x => TUNE_RESET[x](P));
    rf();
  },
  tuneCopy({ T, P, rf }) {
    const sel = $(`[data-tunefrom="${P.id}"]`);
    const from = (T.pokemon || []).find(q => q.id === (sel || {}).value);
    if (!from) return;
    tuneCopyTo(from, P);
    rf();
    toast(`${from.name || '포켓몬'}의 상세 조정을 가져왔습니다 (소지품 구문은 빼고)`);
  },
  async tuneSpread({ T, P, rf }) {
    const rest = (T.pokemon || []).filter(q => q !== P);
    if (!(await ask(`상태 변화 · 급소 규칙 · 해석 차단을 다른 ${rest.length}마리에게도 넣을까요? 그 포켓몬들의 지금 값은 덮어씁니다.`, '넣기')))
      return;
    rest.forEach(q => tuneCopyTo(P, q));
    rf();
    toast(`${rest.length}마리에게 넣었습니다`);
  },
  tuneItemLine({ P, b, rf }) {
    const add = v => [String(v || '').trim(), b.dataset.v].filter(Boolean).join('\n');
    const o = ownItem(slotOf(P, b.dataset.k));
    if (o) o.auto = add(o.auto);
    else {
      const T0 = tuneOf(P, true);
      T0.item = add(T0.item);
      T0.itemName = P.item;
    }
    rf();
  },
  ownNew({ P, b, rf }) {
    const x = slotOf(P, b.dataset.k);
    if (x.item) ownFromDb(P, b.dataset.k);
    else {
      x.item = '오리지널 소지품';
      x.itemOwn = { name: x.item, kind: '오리지널', cons: false, sock: '-', eff: '', auto: '' };
    }
    rf();
  },
  ownCons({ P, b, rf }) {
    const o = ownItem(slotOf(P, b.dataset.k));
    o.cons = !o.cons;
    rf();
  },
  ownGen({ P, b, rf }) {
    const o = ownItem(slotOf(P, b.dataset.k));
    const IR = window.OM_ITEMRULE;
    if (!IR) return toast('구문 스크립트를 아직 불러오는 중입니다');
    const r = ownRuleOf(o);
    if (!IR.has(r)) return toast('효과 글에서 소지품 구문으로 읽을 수 있는 것이 없습니다');
    o.auto = IR.toText(r);
    rf();
  },
  async ownDrop({ P, b, rf }) {
    const x = slotOf(P, b.dataset.k);
    if (!(await ask(`「${esc(x.item)}」에 이 포켓몬만 적어 둔 것을 지우고 소지품 DB 것으로 되돌릴까요?`, '되돌리기'))) return;
    delete x.itemOwn;
    rf();
  },
  async tuneItemCopy({ P, rf }) {
    const T0 = tuneOf(P, true);
    if (T0.item.trim() && !(await ask('지금 적어 둔 소지품 구문을 DB 구문으로 바꿀까요?', '바꾸기'))) return;
    T0.item = tuneItemBase(P);
    T0.itemName = P.item;
    rf();
  },
  tuneFxK({ T, P, b }) {
    const n = b.dataset.name;
    const c = tuneCands(P).find(x => FXK(x.name) === n);
    fxOpen(T, P, c ? c.kind : 'pot', c ? c.name : n, c ? c.slot : null);
  },
  tuneFxSug({ P, b, rf }) {
    const c = tuneCands(P).find(x => FXK(x.name) === b.dataset.name);
    const s = c && tuneAutoState(P, c);
    if (!s || s.st !== 'sug' || !s.clean) return;
    P.auto = P.auto || {};
    P.auto[FXK(c.name)] = s.dsl;
    rf();
    toast(`『${FXK(c.name)}』에 추천 구문을 넣었습니다`);
  },
  tuneFxSugAll({ P, rf }) {
    let n = 0;
    P.auto = P.auto || {};
    for (const c of tuneCands(P)) {
      const s = tuneAutoState(P, c);
      if (s.st !== 'sug' || !s.clean) continue;
      P.auto[FXK(c.name)] = s.dsl;
      n++;
    }
    rf();
    toast(`추천 구문 ${n}개를 넣었습니다 — 한 번씩 읽어 봐 주세요`);
  },
  async tuneFxDel({ P, b, rf }) {
    const n = b.dataset.name;
    if (!(await ask(`『${n}』의 구문을 지울까요?`, '지우기'))) return;
    delete (P.auto || {})[n];
    rf();
  },
  async tuneFxDrop({ P, rf }) {
    const L = tuneStale(P);
    if (!(await ask(`시트에 없는 이름의 구문 ${L.length}개를 지울까요? (${L.join(' · ')})`, '지우기'))) return;
    L.forEach(k => delete P.auto[k]);
    rf();
  }
};
function tuneTab(t, ti, p, pi) {
  const T = tuneOf(p);
  const D = `data-i="${ti}" data-j="${pi}"`;
  return `<div class="tune">${tuneSumBar(t, p, T, D)}
 ${tuneStBox(p, T, D)}
 ${tuneCritBox(T, D)}
 ${tuneDexBox(t, p, D)}
 ${tuneItemBox(p, T, D)}
 ${tuneAutoBox(p, D)}
 </div>`;
}
/* 10-22 망령: 포텐셜 탭을 웹툴(오레마스 시트) 카드처럼 — 슬롯 번호 · 분류 꼬리표 · 이름 · 효과 전문 (「」【】 강조, ① ② 줄 나눔) */
const POT_HUE = {
  역할: '#e6b422',
  분류: '#8d96a8',
  주인: '#4fbf73',
  종족: '#4fbf73',
  속성: '#4aa3ff',
  속별: '#4aa3ff',
  유대: '#ff8ab4',
  선: '#38c6b4',
  회피: '#7aa3ee',
  내성: '#9b8cff',
  전술: '#ff8a5c',
  특권: '#b07cff',
  성격: '#ff8a5c',
  기술: '#ff5c8a',
  전용: '#ffd84a',
  '4식': '#f0a24a',
  '5식': '#f0a24a',
  '6식': '#f0a24a',
  '5계': '#5fb0ff',
  '6령': '#e06c75',
  '8령': '#e06c75'
};
function potKindP(k) {
  const m = String(k || '')
    .trim()
    .match(/^(\d+(?:\.\d+)*)\.\s*(.+)$/);
  return m ? { no: m[1], lab: m[2].trim() } : { no: '', lab: String(k || '').trim() };
}
function potFmtM(t) {
  let h = esc(brN(t || '')).replace(/\\n/g, '\n');
  h = h
    .replace(/【((?:[^【】]|【[^【】]*】)*)】/g, '<b class="ptbk">【$1】</b>')
    .replace(/「([^」]*)」/g, '<b class="ptqt">「$1」</b>')
    .replace(/『([^』]*)』/g, '<b class="ptqt">『$1』</b>');
  const L = h
    .split('\n')
    .map(x => x.trim())
    .filter(Boolean);
  if (L.length < 2 && !/^[①-⑳]/.test(L[0] || '')) return h;
  return L.map(l => {
    const m = l.match(/^([①-⑳]|\d+[.)])\s*(.*)$/);
    return m ? `<div class="pkl"><i>${m[1]}</i><span>${m[2]}</span></div>` : `<div class="pkl"><span>${l}</span></div>`;
  }).join('');
}
function potCardM(o) {
  const k = potKindP(o.kind);
  const hue = o.ex ? (o.ty && tyCol(o.ty)) || POT_HUE.전용 : POT_HUE[k.lab] || '#3fc7c0';
  return `<div class="pot potc2${o.ex ? ' excl' : ''}${o.vac ? ' vac' : ''}" style="--ph:${hue}" tabindex="0" role="button" data-kbd data-act="editPot" ${o.D} data-k="${o.k}"${o.si != null ? ` data-si="${o.si}" data-grab` : ''}><div class="poth2"><span class="potk2"><em>${esc(o.slot)}</em>${k.lab ? `<span>${esc(k.lab)}</span>` : o.vac || o.ex ? '' : '<span class="nok">종류 미지정</span>'}</span><b class="pn">${esc(o.name)}</b>${o.custom ? '<span class="kindb">직접 작성</span>' : ''}${o.ban ? '<span class="warn small">금지어</span>' : ''}<span class="sp"></span><span class="row pbtns" style="gap:2px;flex-wrap:nowrap">${o.btns || ''}</span></div>${o.eff ? `<div class="pe2">${potFmtM(o.eff)}</div>` : ''}</div>`;
}
/* 11-16 PL 제보 「전용 포텐셜을 야생 포텐셜로 뜨게」: 던전 야생 트레이너(t.wild — 제작기 「던전 생성」 탭이 만든 것)는 전용 칸 이름을 「야생 포텐셜」로 보인다 (데이터는 전용 excl · exclX 그대로) */
const exLab = t => (t && t.wild ? '야생 포텐셜' : '전용 포텐셜'),
  exS = t => (t && t.wild ? '야생' : '전용');
function potsTab(t, ti, p, pi) {
  const exE = p.excl.eff;
  const D = `data-i="${ti}" data-j="${pi}"`;
  const XS = exS(t),
    XL = exLab(t);
  return `<div class="potl potl2" data-sort="pots" ${D}>${potCardM({ ex: 1, ty: p.excl.ty, vac: !p.excl.name, D, k: 'excl', slot: XS, kind: '', name: p.excl.name || XL + ' · 눌러서 작성', eff: exE, ban: banHits(exE).length, btns: fxAutoBtn(p, 'pot', p.excl.name, ti, pi, 'excl') })}
 ${(p.exclX || []).map((x, xi) => potCardM({ ex: 1, ty: x.ty, vac: !x.name, D, k: 'x' + xi, slot: XS + ' ' + (xi + 2), kind: '', name: x.name || '추가 ' + XL + ' · 눌러서 작성', eff: x.eff, ban: banHits(x.eff).length, btns: fxAutoBtn(p, 'pot', x.name, ti, pi, 'x' + xi) + `<button class="btn sm ghost danger" data-act="potDel" ${D} data-k="x${xi}" aria-label="${XS} 칸 지우기">✕</button>` })).join('')}
 ${p.pots
   .map((n, i) => {
     if (!n) return '';
     const r = potRow(n);
     const e = potEffOf(p, i);
     return potCardM({
       D,
       k: i,
       si: i,
       slot: '#' + (i + 1),
       kind: potKindOf(p, i),
       name: n,
       eff: e,
       custom: !r || p.potEff[i],
       ban: banHits(e).length,
       btns:
         fxAutoBtn(p, 'pot', n, ti, pi, i) + `<button class="btn sm ghost danger" data-act="potDel" ${D} data-k="${i}" aria-label="비우기">✕</button>`
     });
   })
   .join('')}</div>
 <div class="row" style="margin-top:8px">${p.pots.some(n => !n) ? `<button class="btn pri sm" data-act="addPot" data-i="${ti}" data-j="${pi}">+ 포텐셜 추가</button>` : ''}<button class="btn sm" data-act="addEx" data-i="${ti}" data-j="${pi}" title="${t.wild ? '이 야생 포켓몬에 야생 포텐셜 칸을 하나 더 만듭니다 (『계제』 · 야생 포텐셜)' : '이 포켓몬에 전용 포텐셜 칸을 하나 더 만듭니다 (능력 AAA: 1체에게 2개까지)'}">+ ${XS} 칸</button><button class="btn sm" data-act="stpl" data-i="${ti}" data-j="${pi}" title="테이블·계산식 탭의 포켓몬 시트 템플릿(트레이너 자질 반영)으로 빠진 포텐셜 슬롯을 채웁니다">시트 템플릿 적용</button><span class="small muted">트레이너 자질에 맞는 기본 포텐셜 중 빠진 것만 빈 슬롯에 넣습니다</span></div>
 <p class="small faint" style="margin:8px 0 0">오른쪽 「구문」 버튼은 오레마스 배틀 자동화입니다 — <b>구문 ✓</b> 이 포켓몬만의 구문 있음 · <b>자동</b> 같은 이름의 레디메이드가 자동으로 돎 · <b>구문</b> 자동화 없음(써 넣을 수 있음). 줄을 누르면 편집 창이 열리고, 줄을 잡고 위아래로 끌면 순서를 바꿀 수 있습니다(휴대폰은 길게 누른 뒤 끌기). DB에서 고르거나, 태그 버튼을 써서 직접 작성할 수 있습니다. 복사용 텍스트에는 채워진 슬롯만 위에서부터 순서대로 들어갑니다.</p>
 ${fieldsHtml(p, `data-i="${ti}" data-j="${pi}"`, 'p')}`;
}
function textTab(t, ti, p, pi, P) {
  const s = copyText(t, p);
  return `<div class="row" style="margin-bottom:8px"><b>복사용 텍스트</b><span class="small muted">시트 「복사용 텍스트」 칸과 같은 규칙</span><span class="sp"></span><button class="btn pri sm" data-act="copy" data-i="${ti}" data-j="${pi}">복사</button></div>
 <div class="copybox">${esc(s)}</div><label class="lbl" for="memo-${p.id}" style="margin-top:10px">메모<textarea id="memo-${p.id}" data-p="${P}.memo" rows="3">${esc(p.memo)}</textarea></label>`;
}

