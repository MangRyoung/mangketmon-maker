/* ⚠ 만들어지는 파일 — js/maker/ 의 조각을 고치고 `node tools/parts.js` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */
/* ── 조각 00_head.js — 머리 · 불러오기 ── */
'use strict';
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));
/* 이미지는 data:image 만, 색은 #hex · 이름 · rgb() 만 받는다 (백업·공유 저장소로 들어온 값이 HTML을 깨지 않게) */
const safeImg = u =>
  /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(String(u || '')) || /^https:\/\/[^\s"'<>()\\]+$/.test(String(u || ''))
    ? u
    : ''; /* 시트 안 그림(data URL) 또는 공유 저장소에 올린 그림 주소 */
const safeCss = c => (/^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%]+\)|var\(--[\w-]+\))$/i.test(String(c || '').trim()) ? String(c).trim() : '');
/* data-p 경로의 한 칸: 「.」과 「%」가 든 이름(포인트 항목 등)도 쓸 수 있게 */
const seg = k => String(k).replace(/%/g, '%25').replace(/\./g, '%2E');
const unseg = k => String(k).replace(/%2E/gi, '.').replace(/%25/g, '%');
const DEF = window.MKM_DB;
if (DEF && !Array.isArray(DEF.cards)) DEF.cards = []; /* 카드 DB (10-26 망령) — 기본 행 없이 오리지널로만 채운다 */
/* 포텐셜 종류 표기를 「번호. 이름」 하나로 (00.1.역할 → 00.1. 역할, 14.특권 → 14. 특권). 필터·템플릿 매칭이 갈라지지 않게 */
const normKind = k => String(k == null ? '' : k).replace(/^(\d+(?:\.\d+)*\.)\s*(?=\S)/, '$1 ');
for (const r of DEF.pots || []) if (r) r[0] = normKind(r[0]);
/* 제작기에서 고친 레디메이드 → fx.js 가 기본 대신 쓴다 (행이 바뀐 것만 다시 파싱) */
const RMC = new Map();
window.MKM_RM = () => {
  const rows = (S && S.db && S.db.rm) || [];
  const out = {};
  for (const r of rows) {
    const key = r[0];
    if (!key) continue;
    const sig = r[1] + '\u0001' + r[2] + '\u0001' + r[3] + '\u0001' + (r[4] || '');
    let c = RMC.get(key);
    if (!c || c.sig !== sig) {
      c = { sig, v: { text: r[1] || '', ops: window.OM_FX ? window.OM_FX.parse(r[2] || '').ops : [], manual: r[3] === 'O' ? 1 : 0 } };
      {
        const pc = String(r[4] == null ? '' : r[4]).trim();
        if (pc !== '' && +pc > 0) c.v.p = Math.min(100, +pc);
      }
      RMC.set(key, c);
    }
    out[key] = c.v;
  }
  return out;
};
/* 레디메이드 DB: data/readymade.js 를 행으로 (이름 · 효과 글 · 구문 · 손으로). 수정은 다른 DB 처럼 dbedit 로 공유되고, 오레마스가 「제작기 새로고침」으로 가져간다 */
if (!Array.isArray(DEF.rm)) DEF.rm = []; /* 행은 fx 스크립트를 불러온 뒤 rmInit 이 채운다 */
function rmInit() {
  if (!(window.OM_DB && window.OM_DB.readymade && window.OM_FX)) return false;
  if (!DEF.rm || !DEF.rm.length) {
    DEFJ = null;
    DEF.rm = Object.keys(window.OM_DB.readymade)
      .sort((a, b) => a.localeCompare(b, 'ko'))
      .map(n => {
        const r = window.OM_DB.readymade[n];
        return [n, String(r.text || ''), window.OM_FX.unparse(r.ops || []).join('\n'), r.manual ? 'O' : '', r.p != null ? String(r.p) : ''];
      });
  }
  /* 공유 모드: 레디메이드 기본 행이 이제 생겼으니 받아 둔 수정 행(dbedit/rm.*)을 그 위에 다시 짠다 */
  let shr = false;
  try {
    shr = SH.ready;
  } catch (e) {}
  if (shr) {
    shRebuildDB();
    return true;
  }
  if (S.db && (!S.db.rm || !S.db.rm.length)) {
    S.db.rm = clone(DEF.rm);
    if (!S.custom.rm) S.custom.rm = [];
    reindex();
  }
  return true;
}
const rmLoaded = () => !!(DEF.rm && DEF.rm.length);
/* 상태 변화 DB: js/fx/states.js ({v,groups,hidden,st}) 를 행으로. 맵툴 「상태 변화 DB」의 백업 JSON 과 같은 꼴이라 그대로 불러오고 내보낼 수 있다.
   수정은 dbedit/st.* 로 공유되고, 오레마스가 「제작기 새로고침」으로 가져간다. 제작기 안의 구문 엔진도 고친 표를 바로 쓴다 */
if (!Array.isArray(DEF.st)) DEF.st = [];
let ST_BASE = null;
const ST_HIDE = '(숨김)';
function stRowsOf(o) {
  o = o || {};
  const st = o.st || {};
  const gOf = {};
  (o.groups || []).forEach(g =>
    (g.s || []).forEach(k => {
      if (!gOf[k]) gOf[k] = g.l;
    })
  );
  const hid = new Set(o.hidden || []);
  const ord = [];
  (o.groups || []).forEach(g =>
    (g.s || []).forEach(k => {
      if (st[k] && !ord.includes(k)) ord.push(k);
    })
  );
  for (const k in st) if (!ord.includes(k)) ord.push(k);
  return ord.map(k => {
    const e = st[k] || {};
    return [
      k,
      String(e.ko || ''),
      gOf[k] || (hid.has(k) ? ST_HIDE : ''),
      String(e.min ?? ''),
      String(e.max ?? ''),
      String(e.roll || ''),
      String(e.prog || ''),
      e.abn ? 'O' : '',
      e.neg ? 'O' : '',
      e.bat ? 'O' : '',
      (Array.isArray(e.desc) ? e.desc : String(e.desc || '').split('\n')).join('\n'),
      String(e.memo || ''),
      String(e.img || '')
    ];
  });
}
function stObjOf(rows) {
  const st = {},
    groups = [],
    gi = {},
    hidden = [];
  const num = v => {
    const n = +v;
    return v === '' || isNaN(n) ? 0 : n;
  };
  for (const r of rows || []) {
    const k = String(r[0] || '').trim();
    if (!k) continue;
    st[k] = {
      ko: r[1] || k,
      min: num(r[3]),
      max: num(r[4]),
      roll: r[5] || '',
      abn: r[7] === 'O' ? 1 : 0,
      neg: r[8] === 'O' ? 1 : 0,
      bat: r[9] === 'O' ? 1 : 0,
      prog: r[6] || 'turn',
      desc: String(r[10] || '')
        .split(/\r?\n/)
        .map(x => x.trim())
        .filter(Boolean),
      memo: r[11] || ''
    };
    if (r[12]) st[k].img = r[12];
    const g = String(r[2] || '').trim();
    if (g === ST_HIDE || !g) {
      hidden.push(k);
      continue;
    }
    if (gi[g] == null) {
      gi[g] = groups.length;
      groups.push({ l: g, s: [] });
    }
    groups[gi[g]].s.push(k);
  }
  return { v: 1, groups, hidden, st };
}
function stInit() {
  const o = window.OM_DB && window.OM_DB.states;
  if (!o || !o.st) return false;
  if (!ST_BASE) ST_BASE = clone(o);
  if (!DEF.st || !DEF.st.length) {
    DEFJ = null;
    DEF.st = stRowsOf(ST_BASE);
  }
  let shr = false;
  try {
    shr = SH.ready;
  } catch (e) {}
  if (shr) {
    shRebuildDB();
    stApply();
    return true;
  }
  if (S.db && (!S.db.st || !S.db.st.length)) {
    S.db.st = clone(DEF.st);
    if (!S.custom.st) S.custom.st = [];
    reindex();
  }
  /* 아이콘 칸이 생기기 전에 저장된 행: 기본 아이콘을 채운다 (안 채우면 모든 행이 「바뀐 행」이 된다) */
  for (const r of (S.db && S.db.st) || [])
    if (r.length < 13) {
      const d = DEF.st.find(x => x[0] === r[0]);
      r[12] = d ? d[12] : '';
    }
  stApply();
  return true;
}
/* 아이콘: 파일 이름이면 오레마스 img/state/ 의 것, 주소(https:·data:)면 그대로 */
const stIcon = v => (!v ? '' : /^(https?:|data:image\/)/.test(v) ? v : 'https://mangryoung.github.io/oremas/img/state/' + encodeURIComponent(v));
const stLoaded = () => !!(DEF.st && DEF.st.length);
function stApply() {
  if (!stLoaded() || !S.db || !S.db.st || !S.db.st.length || !window.OM_DB) return;
  window.OM_DB.states = stObjOf(S.db.st);
}
const lazyOk = k => (k === 'rm' ? rmLoaded() : k === 'st' ? stLoaded() : true);

/* ── 조각 01_data.js — 기본 보조 데이터 · 상태 ── */
/* ---------- 기본 보조 데이터 ---------- */
const TAGS_DEF = [
  ['N/시', '조건을 채웠을 때 시합에 N번까지 사용할 수 있다. 무효화되어도 횟수를 소모한다.', '1/시|2/시|3/시|N/시'],
  ['자동', '【N/시】와 함께 쓴다. 조건을 채우면 자동으로 사용되며, 그 시점에 횟수를 소모한다.', ''],
  ['선행', '지시 입력 때 미리 선행 입력해 두고, 조건을 만족하면 반드시 발동한다. 포텐셜 종류별로 1개까지.', ''],
  ['강제', '모든 발동 조건을 무시하고 강제로 발동시켰을 때 붙는다. 횟수를 소모하지 않는다.', ''],
  ['임의', '발동 조건을 무시하고 임의의 타이밍에 발동한다. 횟수를 소모한다.', ''],
  ['사전', '트레이너의 지시 전에 해당하는 효과. 『포켓몬 도감』『스카우터』, 선언계 『고유』 정도.', ''],
  [
    '준비',
    '시합 준비 시(배틀을 시작하기 전, 파티 · 소지품을 정할 때) 한 번 적용한다. 소지품 착용 · 기술 고르기 · 상대 PT 조건 · 종족치처럼 시합 내내 이어지는 효과에 쓴다. 시합 중에는 다시 발동하지 않는다. (11-01 망령 「시합 준비 시」를 태그로)',
    ''
  ],
  ['야생', '『야생』일 때만 발동한다. 포획되면 보통 제거된다.', ''],
  [
    '페이즈 체인지',
    '그 포켓몬의 「트리거 : 페이즈 체인지」가 N번 일어난 뒤부터 작동한다 — 그 전엔 꺼져 있다 (레이드 · 웹툴이 알아서 켠다, 11-28).',
    '페이즈 체인지 : 1|페이즈 체인지 : 2|페이즈 체인지 : 3'
  ],
  ['방호', '기술의 대미지를 덜 받거나 무효화하는 모든 효과.', ''],
  ['방호 (조건)', '대미지를 덜 받는 데 쓰였을 때만 방호로 취급하는 효과(능력 강화 등).', ''],
  ['동조', '적진의 같은 『역할』에 작동하는 효과. 아군이면 (아군), 상대에게 상시 작용하면 (상대).', '동조|동조 (아군)|동조 (상대)'],
  [
    '등장',
    '필드에 등장했을 때 작동한다. 등장 방식을 괄호로 한정한다. 「다음 기술」 표현과 함께 쓴다.',
    '등장|등장 (통상 교대)|등장 (임의 교대)|등장 (죽어내밀기)|등장 (상대)'
  ],
  [
    '퇴장',
    '필드를 떠날 때 작동한다. 강제 교대는 (강제 교대) 외의 퇴장을 발동하지 않는다.',
    '퇴장|퇴장 (통상 교대)|퇴장 (임의 교대)|퇴장 (강제 교대)|퇴장 (빈사)'
  ],
  [
    '지연',
    '필드에 등장하여 N번째 턴(N은 보통 2 이상). (아군, N턴), (N턴 동안)도 있다.',
    '지연 (2턴)|지연 (3턴)|지연 (아군, 2턴)|지연 (2턴 동안)|지연 (아군, 2턴 동안)'
  ],
  [
    '지원',
    '볼 안(벤치 · 소지 중)에 있을 때만 작동한다 — 필드 위에서는 작동하지 않는다. 「빈사」면 작동하지 않으며, 빈사 중에도 작동하면 (빈사). 필드 위에서도 작동하면 (상위) (11-21).',
    '지원|지원 (빈사)|지원 (상위)'
  ],
  ['수세', '자신이 공격을 지시받지 않았을 때. 자신의 기술 위력과는 연계되지 않는다.', ''],
  ['공세', '대상이 공격을 지시받지 않았을 때. 상대의 기술 위력과는 연계되지 않는다.', ''],
  ['함성', '포켓몬을 쓰러뜨렸을 때. 여러 마리를 한 번에 쓰러뜨리면 그만큼 발동한다.', '함성|함성 (「알그룹 : 인간형」)'],
  [
    '자질',
    '트레이너의 특정 자질이 지정 랭크 이상일 때. 이하 조건은 「지시 : C 이하」처럼.',
    '지시 : B|지시 : A|육성 : B|육성 : A|통솔 : B|통솔 : A|능력 : B|능력 : A|지시 : C 이하'
  ],
  ['유일', '같은 이름·파생 효과와 중첩되지 않고 가장 높은 값만 적용한다. 제약은 중첩된다.', '유일|유일 (『결계』)|유일 (「소지품」)'],
  ['소진', '1턴에 1번. 소지에 들어갔다 다시 나와도 그 턴에는 쓸 수 없다.', ''],
  ['탈진', '연속된 턴에 사용할 수 없다. 발동 후 다음 턴 종료 시까지 사용 불가.', ''],
  ['보급', '필드에 등장하여 1번만. 다시 쓰려면 소지에 들어갔다 나와야 한다.', ''],
  ['공유', '발동한 턴 종료 시까지 다른 【공유】 효과를 발동할 수 없다.', '공유|공유 (『지령』)'],
  ['중첩', '조건을 달성할 때마다 같은 효과가 N번까지 누적된다.', '중첩 (2회)|중첩 (3회)'],
  [
    '연동',
    '자신이 특정 조건을 충족했을 때 연동해서 발동한다. (아군)은 아군에게, (상대)는 상대에게 조건을 달성시켰을 때.',
    '연동 (「특성 : ○○」)|연동 (아군)|연동 (상대)'
  ],
  [
    '은폐',
    '시스템 로그에 공개하지 않을 수 있다. 발동한 로그는 주인(NPC 면 GM)에게만 보이고, 주인이 「출력」으로 따로 공개하지 않는 한 모두에게 알리지 않는다.',
    ''
  ]
];
const TAGS_V = 6; /* 11-22 망령 「태그에 【은폐】 추가」 · 12-20 【페이즈 체인지】(11-28 에 판을 안 올려 사전에 안 들어간 사람이 있었다) */
/* 10-27 망령: 태그 사전 · 기초 템플릿의 버전(TAGS_V · TPL_V)을 올려도 고친 표를 기본값으로 갈아끼우지 않는다.
   내 행은 그대로 두고, 기본값에 새로 생긴 행만 뒤에 더한다. 기존 행 문구를 바꿔야 하면 tplSoloV 처럼 단계(마이그레이션)를 따로 쓴다 */
function verMerge(mine, def, keyOf) {
  if (!Array.isArray(mine)) return clone(def);
  const have = new Set(mine.map(keyOf));
  return clone(mine).concat(clone(def.filter(r => !have.has(keyOf(r)))));
}
const tagKey = r => String(r && r[0]),
  tplKey = r => [r && r[0], r && r[1], r && r[2]].join('|');
const TPL_DEF = [
  ['공통', '*', '메인', '2', '룰북 · 자질 투자 2점 (덤프 1개당 +1)', '2'],
  ['통솔', 'D', '통솔점', '6', '룰북 · 1인(2체) 3/3/4/5에서 파트너 할인 2점(D는 없음)을 뺀 값', '3'],
  ['통솔', 'C', '통솔점', '6', '룰북 · 1인(2체) 3/3/4/5에서 파트너 할인 2점(D는 없음)을 뺀 값', '1'],
  ['통솔', 'B-', '통솔점', '7', '룰북 · 1인(2체) 3/3/4/5에서 파트너 할인 2점(D는 없음)을 뺀 값', '1.5'],
  ['통솔', 'B', '통솔점', '8', '룰북 · 1인(2체) 3/3/4/5에서 파트너 할인 2점(D는 없음)을 뺀 값', '2'],
  ['통솔', 'A', '통솔점', '10', '룰북 · 1인(2체) 3/3/4/5에서 파트너 할인 2점(D는 없음)을 뺀 값', '3'],
  ['통솔', 'AA', '통솔점', '12', '룰북 · 1인(2체) 3/3/4/5에서 파트너 할인 2점(D는 없음)을 뺀 값', '4'],
  ['육성', 'D', '분배레벨', '0', '룰북 (11-01 망령: 육성 D 는 0)', '0'],
  ['육성', 'C', '분배레벨', '10', '룰북 「1인 기준 (2체)」 표 (+2 / +4 / +5 / +7)', '4'],
  ['육성', 'B-', '분배레벨', '10', '룰북 「1인 기준 (2체)」 표 (+2 / +4 / +5 / +7)', '4'],
  ['육성', 'B', '분배레벨', '15', '룰북 · 1인(2체)은 6체의 1/3 반올림', '5'],
  ['육성', 'A', '분배레벨', '20', '룰북 · 1인(2체)은 6체의 1/3 반올림', '7'],
  ['공통', '*', '「기술 할인점」', '6', '공통 요소 · 1인(2체)은 6의 1/3 = 2', '2'],
  ['공통', '*', '【1/시】', '3', '공통 요소 · 1인은 1', '1']
];
const TPL_V = 3;
/* 1인 기준(2체)의 PT 기술점 · 육성 랭크별. 테이블·계산식 탭에서 고친다 */
const SOLO_SOCK_DEF = { D: '11', C: '11.5', B: '12', A: '12.5' };
/* 템플릿 행을 [자질,랭크,항목,값(6체),비고,값(1인)] 6칸으로 맞추고, 빈 1인 값은 기본값(없으면 6체 값)으로 채운다. 로컬·공유 저장소 어느 쪽에서 왔든 같은 처리 */
function tplNormalize(db) {
  const strip0 = r => String(r || '').replace(/[+-]/g, '');
  if (!Array.isArray(db.tpl)) db.tpl = clone(TPL_DEF);
  for (const r of db.tpl) while (r.length < 7) r.push('');
  /* 「기술 할인점」·【1/시】는 능력과 관계없는 공통 요소 */
  for (const r of db.tpl)
    if (r[0] === '능력' && (r[2] === '「기술 할인점」' || r[2] === '【1/시】')) {
      r[0] = '공통';
      r[1] = '*';
    }
  if ((db.tplSoloV || 0) < 2) {
    const solo = db.tpl.filter(r => r[5] === '1인');
    db.tpl = db.tpl.filter(r => r[5] !== '1인');
    for (const r of solo) {
      const m =
        db.tpl.find(x => x[0] === r[0] && x[1] === r[1] && x[2] === r[2]) ||
        db.tpl.find(x => x[2] === r[2] && strip0(x[1]) === strip0(r[1])) ||
        db.tpl.find(x => x[2] === r[2]);
      if (m) m[5] = r[3];
      else db.tpl.push([r[0], r[1], r[2], r[3], r[4], r[3]]);
    }
    db.tplSoloV = 2;
  }
  if ((db.tplSoloV || 0) < 3) {
    for (const r of db.tpl) if (r[2] === '「기술 할인점」' && String(r[5]) === '2') r[5] = '3';
    db.tplSoloV = 3;
  }
  /* 1인(2체) 통솔점 = 6체의 1/3 반올림: D·C·B- 2, B·A 3, AA 4 */
  if ((db.tplSoloV || 0) < 4) {
    const T = { D: '2', C: '2', 'B-': '2', B: '3', A: '3', AA: '4' };
    for (const r of db.tpl)
      if (r[2] === '통솔점' && T[r[1]] != null) {
        r[5] = T[r[1]];
        r[4] = '룰북 · 1인(2체)은 6체의 1/3 반올림';
      }
    db.tplSoloV = 4;
  }
  /* 1인(2체) 분배레벨 = 6체의 1/3 반올림: D 2 · C·B- 3 · B 5 · A 7, 「기술 할인점」 2 */
  if ((db.tplSoloV || 0) < 5) {
    const T = { D: '2', C: '3', 'B-': '3', B: '5', A: '7' };
    for (const r of db.tpl) {
      if (r[2] === '분배레벨' && T[r[1]] != null) r[5] = T[r[1]];
      if (r[2] === '「기술 할인점」' && String(r[5]) === '3') r[5] = '2';
    }
    db.tplSoloV = 5;
  }
  /* 10-25 종족치 개편: 1인(2체) 통솔점 = 룰북 표 D 3 / C 3 / B 4 / A 5 에서 파트너 할인(2체 × 1점, D는 없음)을 뺀 값 */
  if ((db.tplSoloV || 0) < 6) {
    const T = { D: '3', C: '1', 'B-': '1.5', B: '2', A: '3', AA: '4' };
    for (const r of db.tpl)
      if (r[2] === '통솔점' && T[r[1]] != null) {
        r[5] = T[r[1]];
        r[4] = '룰북 · 1인(2체) 3/3/4/5에서 파트너 할인 2점(D는 없음)을 뺀 값';
      }
    db.tplSoloV = 6;
  }
  /* 10-30 망령 「1인 기준 2체 값은 표」: 분배레벨 C · B- 를 룰북 표 +4 로 (예전 1/3 계산값 3 일 때만) */
  if ((db.tplSoloV || 0) < 7) {
    for (const r of db.tpl)
      if (r[2] === '분배레벨' && (r[1] === 'C' || r[1] === 'B-') && String(r[5]) === '3') {
        r[5] = '4';
        r[4] = '룰북 「1인 기준 (2체)」 표 (+2 / +4 / +5 / +7)';
      }
    db.tplSoloV = 7;
  }
  /* 10-30 망령 「메인은 2점 상승에 덤프하면 +1 — 총합이 4로 잘못」 (전체 룰): 공통 · 메인 4 → 2 */
  if ((db.tplSoloV || 0) < 8) {
    for (const r of db.tpl)
      if (r[0] === '공통' && r[2] === '메인' && String(r[3]) === '4') {
        r[3] = '2';
        r[5] = '2';
        r[4] = '룰북 · 자질 투자 2점 (덤프 1개당 +1)';
      }
    db.tplSoloV = 8;
  }
  for (const r of db.tpl) {
    if (r[5] == null || r[5] === '' || r[5] === '1인') {
      const d =
        TPL_DEF.find(d => d[0] === r[0] && d[1] === r[1] && d[2] === r[2]) || TPL_DEF.find(d => d[2] === r[2] && strip0(d[1]) === strip0(r[1]));
      r[5] = d ? d[5] : r[3];
    }
  }
  if (!Array.isArray(db.ilock)) db.ilock = [];
  for (const r of db.tpl) if (typeof r[4] === 'string') r[4] = r[4].replace(/\s*\(\d{4}-\d{2}-\d{2}[^)]*\)/g, '');
  if (!db.soloSock) db.soloSock = clone(SOLO_SOCK_DEF);
  for (const k in SOLO_SOCK_DEF) if (db.soloSock[k] == null || db.soloSock[k] === '') db.soloSock[k] = SOLO_SOCK_DEF[k];
  rulesNormalize(db);
}
/* 포켓몬 시트 템플릿: 자질 '기본'은 항상, 그 밖에는 트레이너 자질이 해당 랭크 이상일 때 추가 */
const STPL_DEF = [
  ['기본', '', '00. 역할', '역할 포텐셜', '기본', '전원'],
  ['기본', '', '01.0. 분류', '현대종', '기본', '전원'],
  ['기본', '', '04.1. 종족', '종족 포텐셜①', '기본', '전원'],
  ['기본', '', '04.2. 종족', '종족 포텐셜②', '기본', '전원'],
  ['기본', '', '05. 속별', '속별 포텐셜', '기본', '전원'],
  ['육성', 'A', '08.1. 회피', '약점회피', '룰북: 육성 A · 전원 『계제』『속별』『회피+내성』 중 3개', '전원'],
  ['육성', 'A', '09.1. 내성', '약점내성', '룰북: 육성 A · 전원 『계제』『속별』『회피+내성』 중 3개', '전원'],
  ['지시', 'A', '12.1. 전술', '전술 포텐셜①', '룰북: 지시 A · 파트너 전원 『전술』', '파트너'],
  ['통솔', 'C', '06. 유대', '유대 포텐셜', '룰북: 통솔 C · 파트너 『유대』 1체', '파트너 1체'],
  ['통솔', 'B', '14. 특권', '익스펜션 : ○○', '룰북: 통솔 B · PT 전원 『익스펜션』', '전원'],
  ['통솔', 'A', '06. 유대', '유대 포텐셜', '룰북: 통솔 A · 『영혼의 유대』 1체 추가 (1인 기준 2체 모두)', '파트너 2체']
];
const STPL_V = 4;
/* v2 → v3: 기본값은 새 표로, 사용자가 더한 행은 뒤에 남긴다. 대상 칸(6번째)이 없으면 「전원」. v3 → v4: 『계제』 행 제거(종족 포텐셜로 대체) */
const STPL_V2 = [
  ['기본', '', '00. 역할', '역할 포텐셜'],
  ['기본', '', '01.0. 분류', '현대종'],
  ['기본', '', '04.1. 종족', '종족 포텐셜①'],
  ['기본', '', '04.2. 종족', '종족 포텐셜②'],
  ['기본', '', '05. 속별', '속별 포텐셜'],
  ['육성', 'A', '08.1. 회피', '약점회피'],
  ['육성', 'A', '09.1. 내성', '약점내성'],
  ['지시', 'A', '12.1. 전술', '전술 포텐셜①'],
  ['통솔', 'B', '14. 특권', '익스펜션 : ○○']
];
const stplIsGyeje = r => r && (/계제 포텐셜/.test(String(r[3] || '')) || /^05\.1\./.test(String(r[2] || '')));
function stplMigrate(old, v) {
  if (!Array.isArray(old)) return clone(STPL_DEF);
  if ((v || 0) >= STPL_V)
    return old.map(r => {
      const x = r.slice();
      if (x[5] == null) x[5] = '전원';
      return x;
    });
  if ((v || 0) >= 3)
    return old
      .filter(r => !stplIsGyeje(r))
      .map(r => {
        const x = r.slice();
        if (x[5] == null) x[5] = '전원';
        return x;
      });
  const key = r => [r[0], r[1], r[2], r[3]].join('|');
  const base = new Set(STPL_V2.map(key)),
    now = new Set(STPL_DEF.map(key));
  return [
    ...clone(STPL_DEF),
    ...old
      .filter(r => r && !base.has(key(r)) && !now.has(key(r)) && !stplIsGyeje(r))
      .map(r => {
        const x = r.slice();
        if (x[5] == null) x[5] = '전원';
        return x;
      })
  ];
}
/* 템플릿으로 자동 삽입됐던 『계제 포텐셜』 슬롯 비우기 (효과를 직접 쓴 칸은 남긴다) */
const STPL_PURGE = ['계제 포텐셜①', '계제 포텐셜②', '계제 포텐셜③'];
function stplPurge() {
  let n = 0;
  for (const t of S.trainers)
    for (const p of t.pokemon || [])
      (p.pots || []).forEach((x, i) => {
        if (STPL_PURGE.includes(x) && !(p.potEff && p.potEff[i])) {
          p.pots[i] = '';
          if (p.potKind) p.potKind[i] = '';
          n++;
        }
      });
  return n;
}
const STATS = ['HP', '공격', '방어', '특공', '특방', '스피드'];
const RANKS = ['S', 'AAA+', 'AAA', 'AAA-', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'E+', 'E', 'E-'];
const QUAL = ['지시', '육성', '통솔', '능력'];
const SLOTS = [
  '역할',
  '분류',
  '주인',
  '이명',
  '종족①',
  '종족②',
  '종족③',
  '종족④',
  '속별',
  '정/유대',
  '선',
  '회피',
  '내성',
  '격',
  '범용',
  '전술①',
  '전술②',
  '부수',
  '특권',
  'PT'
];
const DBS = {
  moves: {
    t: '기술',
    key: 2,
    cols: [
      '소켓',
      '기술 태그',
      '기술명',
      '일명',
      '영명',
      '타입',
      '분류',
      '위력',
      '명중',
      '범위',
      '접촉',
      '우선도',
      '분류(태그)',
      '추가 효과',
      '공격 스탯',
      '방어 스탯',
      '비고',
      '등장 시기',
      '최소 공격 횟수',
      '최대 공격 횟수'
    ],
    show: [2, 5, 6, 7, 8, 9, 10, 11, 0, 13],
    eff: 13
  },
  abil: {
    t: '특성',
    key: 1,
    cols: ['소켓', '특성', '효과', '틀깨기', '방호 특성', '구분', '비고'],
    show: [1, 0, 3, 4, 5, 2, 6],
    eff: 2
  } /* 11-06 망령 「올타 전용 특성 표기 · 비고란(조건부 소켓 등)」: 5 올타 전용(O/X) · 6 비고 */,
  items: {
    t: '소지품',
    key: 1,
    cols: ['종류', '도구', '별칭', '소모(O)', '효과', '소켓', '비고', '구문'],
    show: [1, 0, 2, 3, 5, 4, 7, 6],
    eff: 4
  } /* 구문 = 오레마스 소지품 자동화 (js/fx/itemrule.js, 10-24 망령) */,
  pots: { t: '포텐셜', key: 1, cols: ['종류(순서)', '이름', '효과', '비고'], show: [1, 0, 2, 3], eff: 2 },
  old: {
    t: '올드 타입',
    key: 1,
    cols: [
      '지역',
      '포켓몬',
      'Name',
      '타입1',
      '타입2',
      '특성1',
      '특성2',
      '숨겨진 특성',
      '알그룹1',
      '알그룹2',
      '메가',
      'HP',
      '공격',
      '방어',
      '특공',
      '특방',
      '스피드',
      '프라이드'
    ],
    show: [1, 0, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17],
    eff: -1
  },
  points: {
    t: '포인트',
    key: 4,
    cols: ['번호', '분류', '세부', '소모 항목', '이름', '효과', '소모 포인트', '상시 공개'],
    show: [4, 1, 2, 3, 6, 5, 7],
    eff: 5
  },
  rm: {
    t: '레디메이드',
    key: 0,
    cols: ['이름', '효과 글', '구문', '손으로', '확률'],
    show: [0, 1, 4, 2, 3],
    eff: 1
  } /* 확률 = 발동 확률 % (비우면 효과 글의 「N할로」 등에서, 10-24 망령) */,
  cards: {
    t: '카드',
    key: 1,
    cols: ['덱', '이름', '종류', '비용', '효과', '색', '그림 주소', '기본 장수', '비고', '자동화 구문', '아이콘', '출처', '분류', '덱 제한'],
    show: [6, 1, 11, 12, 10, 0, 2, 3, 7, 13, 4, 8],
    eff: 4
  } /* 11-03 망령 「은열쇠 카드 양식」: 분류(12, cls) = 열쇠 · 준비 · 증상, 덱 제한(13, deckMax) = 같은 카드 최대 장수(비우면 2) */ /* 11-01 망령 「카드 DB 출처로 폴더링」: 출처(11) = 공용 · 만든 사람(트레이너 이름) — DB 표가 출처별 폴더로 묶는다 */ /* 11-01 망령 「은열쇠」: 아이콘 칸(10) — 지시 · 육성 · 통솔 · 능력 · ★, 스킬 체크에 바치면 +1 */ /* 카드 DB (10-26 망령): 오레마스 덱 카드와 같은 칸 — 이름 n · 종류 t · 비용 c · 효과 x · 색 col · 그림 img · 장수 q. 트레이너 시트 「덱 관리」가 여기서 고른다 */,
  st: {
    t: '상태 변화',
    key: 0,
    cols: ['키(영문)', '이름', '그룹', '기본 턴', '최대 턴', '턴 굴림', '진행', '상태 이상', '불리', '배턴', '설명', '메모', '아이콘'],
    show: [12, 1, 0, 2, 3, 4, 6, 7, 8, 9, 10],
    eff: 10
  }
};

/* ---------- 상태 ---------- */
const K_T = 'mkm_trainers_v2',
  K_DB = 'mkm_db_v2',
  K_OLD = 'mangketmon_maker_v1';
/* 11-08 22:28 망령 「시트에서 권한 없는 것도 한 장으로 보기 — 비밀로 잠금 처리해 둔 게 아니면 볼 수 있게」: 세션 노트가 ?embed=1&ro=1 로 열면 읽기 전용 — 저장 · 공유 올리기를 하지 않고, 한 장 요약에서 고치기 단추를 뺀다 */
const RO_EMB = (() => {
  try {
    const q = new URLSearchParams(location.search);
    return q.get('embed') === '1' && q.get('ro') === '1';
  } catch (e) {
    return false;
  }
})();
function lsGet(k) {
  try {
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
}
function lsSet(k, v) {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch (e) {
    return false;
  }
}
let S = { db: null, custom: { moves: [], abil: [], items: [], pots: [], points: [], old: [] }, trainers: [], folders: [], ui: { tab: 'char' } };
function load() {
  let db = null,
    tr = null;
  try {
    db = JSON.parse(lsGet(K_DB) || 'null');
  } catch (e) {}
  try {
    tr = JSON.parse(lsGet(K_T) || 'null');
  } catch (e) {}
  if (!tr) {
    try {
      const o = JSON.parse(lsGet(K_OLD) || 'null');
      if (o) {
        tr = { trainers: o.trainers || [] };
        if (o.db) db = { db: o.db, custom: {} };
      }
    } catch (e) {}
  }
  S.db = db && db.db ? db.db : clone(DEF);
  if (db && db.custom) Object.assign(S.custom, db.custom);
  if (tr) {
    S.trainers = tr.trainers || [];
    if (tr.ui) S.ui = Object.assign(S.ui, tr.ui);
  }
  S.folders = tr && Array.isArray(tr.folders) ? tr.folders.filter(f => f && f.id) : [];
  for (const k in DEF) if (S.db[k] == null) S.db[k] = clone(DEF[k]);
  /* 11-05 망령 「종족치는 200 부터 그냥 S · 여긴 −+ 없음」: 예전 등급 표(S- 200 · S 220 · S+ 241)를 저장해 둔 브라우저도 새 표로 (읽기 전용 표라 손댄 값 없음) */ if (
    Array.isArray(S.db.grade) &&
    S.db.grade.some(r => r && (r[1] === 'S-' || r[1] === 'S+'))
  )
    S.db.grade = clone(DEF.grade);
  if (!S.db.tags || (S.db.tagsV || 0) < TAGS_V) {
    S.db.tags = verMerge(S.db.tags, TAGS_DEF, tagKey);
    S.db.tagsV = TAGS_V;
  }
  S.custom.old = S.custom.old || [];
  for (const k in DBS) if (!S.custom[k]) S.custom[k] = [];
  if (S.db.oldSock == null) S.db.oldSock = 5.5;
  if (!S.db.ptItems) S.db.ptItems = clone(PTI_DEF);
  if (!S.db.pride) S.db.pride = clone(PRIDE_DEF);
  prideMigrate(S.db);
  ptiMigrate(S.db);
  if (!S.db.tpl || (S.db.tplV || 0) < TPL_V) {
    S.db.tpl = verMerge(S.db.tpl, TPL_DEF, tplKey);
    S.db.tplV = TPL_V;
  }
  tplNormalize(S.db);
  {
    const _sv = S.db.stplV || 0;
    S.db.stpl = stplMigrate(S.db.stpl, S.db.stplV);
    S.db.stplV = STPL_V;
    if (_sv < 4 && _sv > 0) stplPurge();
  }
  reindex();
  S.trainers.forEach(fixT);
  dedupeIds();
  if (!S.trainers.length) S.trainers.push(sampleTrainer());
}
let dbDirty = false,
  svT = null;
function save(dbToo) {
  if (RO_EMB) return;
  SH.userEdit = (SH.userEdit || 0) + 1;
  /* 11-09 감우 57: 이 창에서 고친 것이 있다는 표시 — shFlush 는 이것이 있을 때만 올린다 */ if (dbToo) {
    dbDirty = true;
    SH.dbDirty = true;
  }
  clearTimeout(svT);
  svT = setTimeout(() => {
    mkmChanged();
    if (SH.failed) lsSet('mkm_unsynced', '1');
    let ok = lsSet(K_T, JSON.stringify({ trainers: S.trainers, folders: S.folders, ui: S.ui }));
    if (dbDirty) {
      ok = lsSet(K_DB, JSON.stringify({ db: S.db, custom: S.custom })) && ok;
      dbDirty = false;
    }
    if (SH.on) {
      shFlush();
      return;
    }
    $('#saved').textContent = ok
      ? '자동 저장 ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
      : '브라우저 저장 실패 · 백업 저장을 눌러 파일로 보관하세요';
    shDot();
    if (ok) savedFx();
  }, 300);
}
/* 11-03 감우 (20번 검토 연출 4): 저장 피드백 — 상태 점 한 번 깜빡 + 방금 고친 카드 테두리 0.6초 반짝 (입력한 칸이 든 포켓몬 · 트레이너 카드) */
const SVF = { id: null };
function savedFx() {
  const d = $('#shdot');
  if (d) {
    d.classList.remove('blink');
    void d.offsetWidth;
    d.classList.add('blink');
    setTimeout(() => d.classList.remove('blink'), 700);
  }
  const id = SVF.id;
  SVF.id = null;
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('savedflash');
  void el.offsetWidth;
  el.classList.add('savedflash');
  setTimeout(() => el.classList.remove('savedflash'), 700);
}
const idx = {};
function reindex() {
  for (const r of (S.db && S.db.pots) || []) if (r && r[0]) r[0] = normKind(r[0]);
  for (const r of (S.db && S.db.stpl) || []) if (r && r[2]) r[2] = normKind(r[2]);
  for (const k in DBS) {
    const m = new Map();
    for (const r of S.db[k]) if (r[DBS[k].key] !== '' && !m.has(r[DBS[k].key])) m.set(r[DBS[k].key], r);
    idx[k] = m;
  }
}

/* ── 조각 02_calc.js — 계산 · 프라이드 · 계산 종족치 ── */
/* ---------- 계산 ---------- */
const strip = r => String(r || '').replace(/[+-]/g, '');
function baseLevel(rank) {
  const r = S.db.lvl.find(x => x[0] === rank) || S.db.lvl.find(x => x[0] === strip(rank));
  return r ? +r[2] : 100;
}
function sockRow(rank) {
  return S.db.sock.find(x => x[0] === strip(rank)) || S.db.sock.find(x => x[0] === 'C');
}
function grade(v) {
  if (v === '' || v == null || isNaN(+v)) return '-';
  let g = '-';
  for (const [b, c] of S.db.grade) {
    if (b === '' || isNaN(+b)) continue;
    if (+b <= +v) g = c;
    else break;
  }
  return g;
}
function gcol(g) {
  const s = strip(g);
  return (
    {
      S: 'var(--g-s)',
      AAA: 'var(--g-aaa)',
      AA: 'var(--g-aa)',
      A: 'var(--g-a)',
      B: 'var(--g-b)',
      C: 'var(--g-c)',
      D: 'var(--g-d)',
      E: 'var(--g-e)',
      EX: 'var(--g-s)'
    }[s] || 'var(--g-e)'
  );
}
function lv(t, p) {
  return baseLevel(t.ranks['육성']) + (Math.round(+p.dist) || 0) + lvBonus(t, p);
}
/* 11-18 망령 「【준비】/PT에 「타입 : 고스트」인 아군의 「LV : +2」 한다 — 이런 류처럼 레벨 보너스도」:
   PT(포켓몬 포텐셜 · 전용 · 트레이너 고유)의 【준비】 줄에 「LV : +N」(「레벨 : +N」)이 있으면 대상의 레벨에 더한다.
   대상: 「타입 : X」인 아군 / PT 전원 · 아군 전원 · 모든 아군 / 자신(그 밖은 자신). 공유 저장 때 pokemon 문서에 lvUp {n, by} 로 남겨 오레마스가 그대로 쓴다 */
function lvBonusList(t, p) {
  const out = [];
  if (!t || !p) return out;
  out.push(...ruleLvList(t, p)); /* 폴더 규칙이 주는 레벨 (03_misag RULE_LV — 몽환 세계 『에이스』 +10) */
  const tys = [p.t1, p.t2, p.t3].filter(x => x && x !== '-');
  const srcs = [];
  for (const q of t.pokemon || []) {
    if (!q) continue;
    (q.pots || []).forEach((n, i) => {
      if (n) srcs.push({ w: q, n, e: String(potEffOf(q, i) || '') });
    });
    if (q.excl && q.excl.name) srcs.push({ w: q, n: q.excl.name, e: String(q.excl.eff || '') });
  }
  for (const u of t.unique || []) if (u && u.name) srcs.push({ w: null, n: u.name, e: String(u.eff || '') });
  for (const x of srcs) {
    if (!/【\s*준비\s*】/.test(x.e)) continue;
    for (const cl of x.e.replace(/<br\s*\/?>/gi, '\n').split(/(?=[①-⑳])|\n/)) {
      if (!/【\s*준비\s*】/.test(cl)) continue;
      const m = cl.match(/「\s*(?:LV|Lv|lv|레벨)\s*[:：]\s*([+\-−])\s*(\d+)\s*」/);
      if (!m) continue;
      const n = (m[1] === '+' ? 1 : -1) * +m[2];
      /* 대상 = 「LV」 앞 글: 「타입 : X」 · 『역할/분류』(여럿이면 그중 하나) 가 있으면 PT 에서 그 조건에 맞는 아군, 「전원 · 모든 아군」이면 PT 전원, 아무것도 없으면 자신 (14:38 「PT에 「타입 : 고스트」인 『어쌔신』『바운서』『닌자』에게」) */
      const pre = cl.slice(0, cl.search(/「\s*(?:LV|Lv|lv|레벨)\s*[:：]/)).replace(/【(?:[^【】]|【[^【】]*】)*】\s*\/?/g, '');
      const tm = pre.match(/「타입\s*[:：]\s*([^」]+)」/);
      const rs = [...pre.matchAll(/『([^』]+)』/g)].map(z => z[1].trim());
      const nk = z => String(z || '').replace(/[『』\s]/g, '');
      let ok;
      if (tm || rs.length) {
        const w = tm ? tm[1].split(/[,·\/]/).map(z => z.trim()) : [];
        ok = (!tm || tys.some(z => w.includes(z))) && (!rs.length || rs.some(r => nk(r) === nk(roleOf(p)) || nk(r) === nk(classOf(p))));
      } else if (/PT\s*(?:의\s*)?전원|아군\s*전원|모든\s*아군|PT의\s*모든/.test(pre)) ok = true;
      else ok = x.w === p;
      if (ok) out.push({ n, by: '『' + String(x.n).replace(/[『』]/g, '') + '』' + (x.w ? '' : ' (고유)') });
    }
  }
  return out;
}
const lvBonus = (t, p) => lvBonusList(t, p).reduce((a, x) => a + x.n, 0);
/* 11-22 망령 「분배레벨 좀 임의로 조정할 수 있는 기능 — 강자 NPC 나 【육성 : B】【준비】/「분배 레벨 : +10」 한다 이런 거」:
   PT 분배레벨 몫(보유 · 미사그 각성체 2체 몫 · 1체 상한)에 더한다 = 트레이너 「분배레벨 조정」(t.distAdj ± · 사유 t.distNote) + 【준비】 「분배 레벨 : ±N」(포켓몬 포텐셜 · 전용 · 트레이너 고유).
   그 줄의 【육성 : B】 같은 자질 태그는 조건 — 트레이너 자질이 그 랭크 이상일 때만 (종족치 자동화 buCondOk 와 같은 읽기) */
function distBonusList(t) {
  const out = [];
  if (!t) return out;
  const srcs = [];
  for (const q of t.pokemon || []) {
    if (!q) continue;
    (q.pots || []).forEach((n, i) => {
      if (n) srcs.push({ w: q, n, e: String(potEffOf(q, i) || '') });
    });
    for (const x of [q.excl, ...(q.exclX || [])]) if (x && x.eff) srcs.push({ w: q, n: x.name || '전용', e: String(x.eff || '') });
  }
  for (const u of t.unique || []) if (u && u.name) srcs.push({ w: null, n: u.name, e: String(u.eff || '') });
  for (const x of srcs) {
    if (!/【\s*준비\s*】/.test(x.e)) continue;
    const hd = (x.e.match(/^\s*((?:【(?:[^【】]|【[^【】]*】)*】\s*)+)/) || ['', ''])[1];
    for (const cl of x.e.replace(/<br\s*\/?>/gi, '\n').split(/(?=[①-⑳])|\n/)) {
      const m = cl.match(/「\s*분배\s*레벨\s*[:：]\s*([+\-−])\s*(\d+)\s*」/);
      if (!m) continue;
      const tags = /【\s*준비\s*】/.test(cl) ? cl : hd + cl;
      if (!/【\s*준비\s*】/.test(tags)) continue;
      let ok = true;
      for (const r of tags.matchAll(/【(육성|지시|통솔|능력)\s*:\s*(EX|S|AAA|AA|A|B|C|D|E)[+-]?\s*(이상)?】/g)) {
        const have = BU_L.indexOf(strip((t.ranks || {})[r[1]] || ''));
        if (have < BU_L.indexOf(r[2])) ok = false;
      }
      out.push({
        n: (m[1] === '+' ? 1 : -1) * +m[2],
        by: '『' + String(x.n).replace(/[『』]/g, '') + '』' + (x.w ? ' (' + (x.w.name || '?') + ')' : ' (고유)'),
        ok
      });
    }
  }
  return out;
}
const distAdjOf = t => Math.round(+(t || {}).distAdj || 0);
const distExtra = t =>
  distAdjOf(t) +
  distBonusList(t)
    .filter(x => x.ok)
    .reduce((a, x) => a + x.n, 0);
const distItem = () => (ptItems().find(r => r[2] === 'dist') || [])[0];
/* 11-22 04:11 망령 「10+10 에서 20 이면 8 / 12 가 되어야」: 미사그 — 늘린 몫도 기본과 같은 비율(1인 값 / 6체 값, 육성 C·B- 는 4/10)로 각성체 몫 · PL 몫에 나눈다 (반올림) */
function distExtraAw(t) {
  const dx = distExtra(t);
  if (!dx) return 0;
  const r = ((t && t.ranks) || {})['육성'],
    d1 = tplSolo('육성', '분배레벨', r),
    d6 = tplSix('육성', '분배레벨', r);
  return d1 != null && d6 > 0 ? Math.round((dx * +d1) / +d6) : Math.round(dx / 3);
}
function distExtraTip(t) {
  const L = distBonusList(t);
  return [
    distAdjOf(t) ? `조정 ${distAdjOf(t) > 0 ? '+' : ''}${distAdjOf(t)}${t.distNote ? ' (' + t.distNote + ')' : ''}` : '',
    ...L.map(x => `${x.by} ${x.n > 0 ? '+' : ''}${x.n}${x.ok ? '' : ' — 자질 조건 미달이라 안 셈'}`)
  ]
    .filter(Boolean)
    .join(' · ');
}
/* 테이블(더블) Q198:Q203 — 개체치·노력치·성격 미사용(0 / 0 / 1.0) */
/* 10-22 망령: 특성 · 포텐셜 · 전용에 적힌 「○○의 종족치를 N랭크 상승(감소)시킨다」 → 실수치 · 등급 · 종족치 합에 반영.
   10-27 망령 (룰북 「종족치」의 랭크 범위 개정): 1랭크 = 알파벳 등급 하나 (C → B), 칸(- · 무 · +)은 유지하고 그 칸에서 가장 낮은 값이 된다 (A- 110 · 119 → AA- 140).
   「종족치 범위를 최대화」 = 지금 칸(- · 무 · +)의 맨 위 (AA- 140 → 149). 옛 「「+」 보정을 가한다」도 같은 효과로 읽는다.
   「자신을 「X : R」로 만든다」 = 그 종족치 1랭크 상승과 같다 → 지금 칸이 R 보다 한 등급 아래일 때만 (A+ 만들기 = B+ 필요), 아니면 점검 경고.
   「「공격 : C」일 때」 = C0 칸만 (C- · C+ 아님), 「이상 · 이하」도 칸까지 비교. 【육성 : A】 같은 트레이너 랭크 조건은 그대로. 조건은 원래 종족치로 본다.
   예정 합계 경고는 원래 종족치로 본다 (특성으로 오른 몫은 특성 TO 로 낸 값) */
const BU_ST = { 'HP': 0, '공격': 1, '방어': 2, '특공': 3, '특방': 4, '스피드': 5 };
/* 12-03 망령 「사출 = 필드 위에 있는 한 아군의 「스피드」 종족치를 1랭크 상승」: 바로 앞이 상대 · 대상 · 정면 · 아군이면 남의 종족치 — 시트(자기 종족치)에 넣지 않는다 (웹툴 구문이 배틀 중에 건다) */
const BU_OTHER = /(상대|대상|정면|아군)(?:의|을|를)?\s*$/;
const BU_L = ['E', 'D', 'C', 'B', 'A', 'AA', 'AAA', 'S', 'EX'];
function buRows() {
  const L = [];
  for (const [b, c] of (S.db && S.db.grade) || []) {
    if (b === '' || isNaN(+b) || !c || c === '-') continue;
    L.push([+b, String(c)]);
  }
  L.sort((a, b) => a[0] - b[0]);
  return L.map((r, i) => ({ lo: r[0], hi: L[i + 1] ? L[i + 1][0] - 1 : Math.max(r[0], 255), g: r[1], l: strip(r[1]) }));
}
function buAt(R, v) {
  let k = -1;
  for (let i = 0; i < R.length; i++) if (R[i].lo <= v) k = i;
  return k;
}
/* 칸 이름(C- · C · C+)을 낮은 칸부터의 순번으로 */
function buIdx(g) {
  const R = buRows();
  return R.findIndex(r => r.g === g);
}
function buSub(g) {
  g = String(g || '');
  return g.endsWith('+') ? '+' : g.endsWith('-') ? '-' : '';
}
function gradeStep(v, n) {
  v = +v || 0;
  const R = buRows();
  const k = buAt(R, v);
  if (k < 0 || !n) return v;
  const cur = R[k];
  const L = [...new Set(R.map(r => r.l))];
  const li = L.indexOf(cur.l);
  const tl = L[Math.max(0, Math.min(L.length - 1, li + n))];
  if (tl === cur.l) return v;
  const ts = R.filter(r => r.l === tl);
  const T = ts.find(r => buSub(r.g) === buSub(cur.g)) || ts[Math.min(R.filter(r => r.l === cur.l).indexOf(cur), ts.length - 1)] || ts[0];
  return T.lo;
} /* 10-27: 옮겨 간 칸에서 가장 낮은 값 */
function gradeMax(v) {
  v = +v || 0;
  const R = buRows();
  const k = buAt(R, v);
  if (k < 0) return v;
  return Math.max(v, R[k].hi);
}
/* 11-01 망령 「-보정이나 종족치를 내리는 효과도 자동화?」: 「-」 보정 · 범위 최소화 = 지금 칸의 맨 아래 / 「X」의 종족치가 「E」가 된다 = 그 등급 칸(같은 - · 무 · +, 없으면 첫 칸)의 가장 낮은 값 */
function gradeMin(v) {
  v = +v || 0;
  const R = buRows();
  const k = buAt(R, v);
  if (k < 0) return v;
  return Math.min(v, R[k].lo);
}
function gradeSet(v, g) {
  const R = buRows();
  const l = strip(g),
    sb = buSub(g);
  const L = R.filter(r => r.l === l);
  if (!L.length) return v;
  const T = L.find(r => buSub(r.g) === sb) || L.find(r => buSub(r.g) === '') || L[0];
  return T.lo;
} /* 10-27: 지금 칸(- · 무 · +)의 맨 위 */
function buCondOk(t, p, txt) {
  for (const m of txt.matchAll(/「([^」:]+?)\s*:\s*(EX|S|AAA|AA|A|B|C|D|E)([+-]?)」\s*(이상|이하)?일\s*때/g)) {
    const sts = m[1]
      .split(/[\/,·\s]+/)
      .map(s => BU_ST[s.trim()])
      .filter(x => x != null);
    if (!sts.length) continue;
    const need = buIdx(m[2] + m[3]);
    if (need < 0) continue;
    for (const i of sts) {
      const g = buIdx(grade(p.base[i]));
      if (m[4] === '이상' ? g < need : m[4] === '이하' ? g > need : g !== need) return false;
    }
  }
  for (const m of txt.matchAll(/【(육성|지시|통솔|능력)\s*:\s*(EX|S|AAA|AA|A|B|C|D|E)[+-]?\s*(이상)?】/g)) {
    const have = BU_L.indexOf(strip(((t && t.ranks) || {})[m[1]] || ''));
    if (have < BU_L.indexOf(m[2])) return false;
  }
  return true;
}
const BU_C = new Map();
function baseUp(t, p) {
  const src = [];
  const ab = p.ability && idx.abil ? idx.abil.get(p.ability) : null;
  if (ab && ab[2]) src.push(['특성', p.ability, ab[2]]);
  (p.pots || []).forEach((n, i) => {
    if (n && n !== '-') {
      const e = potEffOf(p, i);
      if (e) src.push(['포텐셜', String(n).replace(/『|』/g, ''), e]);
    }
  });
  for (const x of [p.excl, ...(p.exclX || [])])
    if (x && x.eff && x.name !== '전용 포텐셜')
      src.push([
        '전용',
        x.name || '(이름 없는 전용)',
        x.eff
      ]); /* 11-21 망령 「존 헨리 전용 자동화 왜 안 먹혀」: 이름을 아직 안 정한(보구 이름 고르는 중) 전용도 효과가 있으면 종족치에 반영 — exclAll 은 이름 있는 것만 세서 빠졌음 */
  const key = JSON.stringify([p.base, src.map(s => s[2]), t && t.ranks, p.auto]);
  const hit = BU_C.get(key);
  if (hit) return hit;
  const n = [0, 0, 0, 0, 0, 0],
    mx = [0, 0, 0, 0, 0, 0],
    mn = [0, 0, 0, 0, 0, 0],
    set = [null, null, null, null, null, null],
    by = [[], [], [], [], [], []],
    miss = [];
  const add = [0, 0, 0, 0, 0, 0],
    addBy = [[], [], [], [], [], []],
    cp = [null, null, null, null, null, null],
    top = [0, 0, 0, 0, 0, 0];
  for (const [kind, name, eff] of src) {
    for (const cl of String(eff)
      .replace(/<br\s*\/?>/g, '\n')
      .split(/\n|(?=[①-⑳])/)) {
      /* 11-10 망령 「트랜스처럼 배틀 중 종족치 변경」: 지속(N턴 동안 · 턴 종료 시까지 · 이번 턴) · 계기(했을 때 · 되었을 때 · 받았을 때 · 【선행】【사전】【함성】【보급】【N/시】)가 붙은 마디는 시트에 넣지 않는다 — 웹툴 구문 「종족치변경」이 배틀 중에 걸고 풀면 원래대로 */
      /* 12-05 망령 「온전한 인간의 변형점은 동조 상태에만 발동해야 되는데 자동 적용되네」: 【동조】 줄도 배틀 중 효과 — 시트 종족치에 넣지 않는다 (웹툴 「종족치변경 … 동조중 동안」) */
      if (/\d턴\s*동안|턴\s*종료\s*시\s*까지|이번\s*턴|했을\s*때|되었을\s*때|받았을\s*때|【(?:선행|사전|함성|보급|동조|\d+\s*\/\s*[시턴])/.test(cl))
        continue;
      for (const m of cl.matchAll(/「([^」]+)」(?:의)?\s*종족치(?:를|가|도)?\s*(\d+)\s*랭크\s*(상승|감소)/g)) {
        const pre = cl.slice(0, m.index);
        if (BU_OTHER.test(pre) || !buCondOk(t, p, pre)) continue;
        const d = (+m[2] || 1) * (m[3] === '감소' ? -1 : 1);
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null) continue;
          n[i] += d;
          by[i].push(`${kind} 『${name}』 ${d > 0 ? '+' : ''}${d}랭크`);
        }
      }
      /* 11-03 망령: 「「공격」을 가장 높은 종족치와 같은 랭크로 만든다」 (상시 효과일 때만 — 나이트 쉽 계열 「이때」는 기술 한 번만이라 뺀다) */
      for (const m of cl.matchAll(/「([^」]+)」(?:의\s*종족치)?(?:을|를)\s*가장\s*높은\s*종족치와\s*같은\s*랭크로\s*(?:만든|만들|한다|하고)/g)) {
        if (/이때|내보낸다|(?:내보낼|내보내는|사용할|쓸)\s*때/.test(cl.slice(0, m.index))) continue;
        /* 11-23 21:52 망령 「다이슨 스피어는 특공이 AA-로 올라있는데?」: 「…「스타브레이커」를 내보낼 때 「특공」을 가장 높은 종족치와 같은 랭크로」도 그 기술 한정 → 시트 종족치에 안 넣는다 (웹툴 기술최고) */ /* 11-03 망령: 「기술 X 를 내보낸다. 이때, …」는 그 기술 한 번만 → 시트엔 안 넣는다 (웹툴 기술사용 최고:) */ if (
          !buCondOk(t, p, cl.slice(0, m.index))
        )
          continue;
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null) continue;
          top[i] = 1;
          by[i].push(`${kind} 『${name}』 가장 높은 종족치와 같은 랭크`);
        }
      }
      for (const m of cl.matchAll(/「([^」]+)」의\s*종족치\s*범위를\s*최대화/g)) {
        if (!buCondOk(t, p, cl.slice(0, m.index))) continue;
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null) continue;
          mx[i] = 1;
          by[i].push(`${kind} 『${name}』 범위 최대`);
        }
      }
      /* 옛 「「+」 보정을 가한다」 = 범위 최대화 (10-27 룰북). 11-01 망령 「종족치에 + 보정을 가하는 포텐셜 자동화 안 돼?」: 「「공격」 종족치에 「+」 보정」 · 「「공격」의 종족치에 + 보정」 꼴도 읽는다 */
      for (const m of cl.matchAll(/「([^」]+)」\s*(?:의\s*)?(?:종족치\s*)?에\s*「?\s*[+＋]\s*」?\s*보정/g)) {
        if (!buCondOk(t, p, cl.slice(0, m.index))) continue;
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null) continue;
          mx[i] = 1;
          by[i].push(`${kind} 『${name}』 「+」 보정 = 범위 최대`);
        }
      }
      for (const m of cl.matchAll(/「([^」]+)」\s*(?:의\s*)?(?:종족치\s*)?에\s*「?\s*[-－−]\s*」?\s*보정/g)) {
        if (!buCondOk(t, p, cl.slice(0, m.index))) continue;
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null) continue;
          mn[i] = 1;
          by[i].push(`${kind} 『${name}』 「-」 보정 = 범위 최소`);
        }
      }
      for (const m of cl.matchAll(/「([^」]+)」의\s*종족치\s*범위를\s*최소화/g)) {
        if (!buCondOk(t, p, cl.slice(0, m.index))) continue;
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null) continue;
          mn[i] = 1;
          by[i].push(`${kind} 『${name}』 범위 최소`);
        }
      }
      for (const m of cl.matchAll(
        /「([^」]+)」의\s*종족치(?:가|를|는)?\s*「(EX|S|AAA|AA|A|B|C|D|E)([+-]?)」\s*(?:가|이|로|으로)\s*(?:된다|만든다)/g
      )) {
        const pre = cl.slice(0, m.index);
        if (BU_OTHER.test(pre) || !buCondOk(t, p, pre)) continue;
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null) continue;
          set[i] = m[2] + m[3];
          by[i].push(`${kind} 『${name}』 ${m[2] + m[3]} 로 고정`);
        }
      }
      /* 「자신을 「방어 : C+」로 만든다」 = 1랭크 상승 — 한 등급 아래 같은 칸(D+)일 때만 */
      for (const m of cl.matchAll(/「([^」:]+?)\s*:\s*(EX|S|AAA|AA|A|B|C|D|E)([+-]?)」\s*(?:으?로|가)\s*(?:만든|된다)/g)) {
        const pre = cl.slice(0, m.index);
        if (!/자신(?:을|의)?\s*$/.test(pre) || !buCondOk(t, p, pre)) continue;
        const tg = m[2] + m[3],
          ti = BU_L.indexOf(m[2]);
        for (const s of m[1].split(/[\/,·\s]+/)) {
          const i = BU_ST[s.trim()];
          if (i == null || p.base[i] === '' || p.base[i] == null) continue;
          const g = grade(p.base[i]);
          if (g === tg) continue;
          const ok = BU_L.indexOf(strip(g)) === ti - 1 && buSub(g) === m[3];
          if (ok) {
            n[i] += 1;
            by[i].push(`${kind} 『${name}』 ${tg} 만들기 (+1랭크)`);
          } else
            miss.push(
              `${kind} 『${name}』: 「${STATS[i]} : ${tg}」 만들기는 「${STATS[i]} : ${BU_L[ti - 1] || '-'}${m[3]}」일 때만 (지금 ${g} ${p.base[i]}) — 반영 안 함`
            );
        }
      }
    }
    /* 그 칸의 자동화 구문: 종족치 방어,특방 +1 · 종족치 스피드 최대 (구문 생성기 「종족치 (시트)」) */
    for (const ln of String(autoDsl(p, name)).split(/\n|;/)) {
      const sc = ln.trim().match(/^실수치\s+(.+?)\s+=\s*(공격|방어|특공|특방|스피드)\s*$/);
      if (sc) {
        const j = BU_ST[sc[2]];
        for (const x of sc[1].split(/[,\/·\s]+/)) {
          const i = BU_ST[x.trim()];
          if (i == null || i === 0 || i === j) continue;
          cp[i] = j;
          addBy[i].push(`${kind} 『${name}』 실수치 = ${sc[2]}`);
        }
        continue;
      } /* 「공격을 특공과 같게」 */
      const sa = ln.trim().match(/^실수치\s+(.+?)\s+([+\-]\d+)\s*$/);
      if (sa) {
        for (const x of sa[1].split(/[,\/·\s]+/)) {
          const i = BU_ST[x.trim().toUpperCase() === 'HP' ? 'HP' : x.trim()];
          if (i == null) continue;
          add[i] += +sa[2];
          addBy[i].push(`${kind} 『${name}』 실수치 ${+sa[2] > 0 ? '+' : ''}${+sa[2]}`);
        }
        continue;
      } /* 11-02 망령: 시트 실수치 ± */
      const m = ln.trim().match(/^종족치\s+(.+?)\s+(최대|최고|[+\-]?\d+)\s*$/);
      if (!m) continue;
      if (m[2] === '최고') {
        for (const s of m[1].split(/[,\/·\s]+/)) {
          const i = BU_ST[s.trim().toUpperCase() === 'HP' ? 'HP' : s.trim()];
          if (i == null) continue;
          top[i] = 1;
          by[i].push(`${kind} 『${name}』 구문 가장 높은 종족치와 같은 랭크`);
        }
        continue;
      }
      const d = m[2] === '최대' ? 0 : +m[2];
      for (const s of m[1].split(/[,\/·\s]+/)) {
        const i = BU_ST[s.trim().toUpperCase() === 'HP' ? 'HP' : s.trim()];
        if (i == null) continue;
        if (m[2] === '최대') {
          mx[i] = 1;
          by[i].push(`${kind} 『${name}』 구문 범위 최대`);
        } else if (d) {
          n[i] += d;
          by[i].push(`${kind} 『${name}』 구문 ${d > 0 ? '+' : ''}${d}랭크`);
        }
      }
    }
  }
  const base = p.base.map((v, i) => {
    if (v === '' || v == null || isNaN(+v)) return v;
    let x = gradeStep(+v, n[i]);
    if (mx[i]) x = gradeMax(x);
    if (mn[i]) x = gradeMin(x);
    if (set[i]) x = gradeSet(x, set[i]);
    return x;
  });
  top.forEach((on, i) => {
    if (!on || base[i] === '' || base[i] == null) return;
    let mx = -1;
    base.forEach((v, j) => {
      if (j !== i && v !== '' && v != null && +v > mx) mx = +v;
    });
    if (mx > +base[i] && grade(mx) !== grade(base[i])) base[i] = gradeSet(+base[i], grade(mx));
  });
  const up = base.map((v, i) => (v !== p.base[i] && +v !== +p.base[i] ? { i, from: +p.base[i], to: +v, by: by[i] } : null)).filter(Boolean);
  const r = { base, up, miss, add, addBy, cp };
  if (BU_C.size > 400) BU_C.clear();
  BU_C.set(key, r);
  return r;
}
const effB = (t, p) => baseUp(t, p).base;
const buTip = (t, p, i) => {
  const u = baseUp(t, p).up.find(x => x.i === i);
  return u ? `${STATS[i]} ${u.from} (${grade(u.from)}) → ${u.to} (${grade(u.to)}) · ${u.by.join(' · ')}` : '';
};
function stat(t, p, i) {
  const bu = t ? baseUp(t, p) : null;
  const raw = k => {
    const b = +effB(t, p)[k] || 0,
      L = lv(t, p);
    const core = Math.floor((Math.floor(b * 2) + (+(p.ivs || [])[k] || 0)) * (L / 100));
    return k === 0 ? core + 10 + L : core + 5;
  };
  const j = bu && bu.cp && bu.cp[i] != null ? bu.cp[i] : i;
  const ad = bu ? +(bu.add || [])[i] || 0 : 0;
  return Math.max(1, raw(j) + ad);
} /* 11-02 망령: 시트 실수치 ± · 「공격을 특공과 같게」(구문 「실수치 공격 =특공」) */ /* 10-23: 개체값(알까기)도 더한다 — 오레마스와 같은 식 */
/* 10-23 망령: 알까기 — 트레이너 육성 랭크만큼 1d32-1 ×6 후보를 굴려 하나 고른다 (오레마스 reroll_list 와 같은 표) */
const IVROLL = { E: 1, D: 3, C: 5, B: 10, A: 15, AA: 20, AAA: 25, S: 30 },
  IVBIG = 130;
const ivCount = t => +(IVROLL[strip((t.ranks || {})['육성'])] || 5);
/* 11-26 망령 「알까기에서 천부의 재능은 모든 개체치 31로 고정 / 금관은 HP 개체치 62 스피드 개체치 0 으로 고정」
   분류 포텐셜로 정해지는 개체값 표 — 칸(STATS 차례)마다 숫자 = 고정, null = 굴린다.
   굴리기 · 후보 읽기 · 손으로 고치기 · 시트 읽기가 전부 ivNorm 하나를 거친다. 웹툴 js/engine/stats.js 의 IV_FIX 와 같은 표 — 고치면 둘 다 */
const IV_FIX = {
  '천부의 재능': [31, 31, 31, 31, 31, 31],
  '금관 사이즈': [62, null, null, null, null, 0]
};
function ivFixOf(P) {
  for (const p of (P && P.pots) || []) {
    const name = String((p && typeof p === 'object' ? p.name : p) || '').replace(/[『』\s]/g, '');
    const hit = Object.keys(IV_FIX).find(k => k.replace(/\s/g, '') === name);
    if (hit) return IV_FIX[hit];
  }
  return null;
}
/* 개체값 6칸을 바르게: 고정 칸은 표의 값, 나머지는 0–31 정수 */
function ivNorm(iv, P) {
  const fix = ivFixOf(P);
  return STATS.map((_, k) => (fix && fix[k] != null ? fix[k] : Math.max(0, Math.min(31, Math.round(+(iv || [])[k]) || 0))));
}
/* 알까기 창 · 시트 칸에 띄우는 한 줄 (고정이 없으면 빈 글) */
function ivFixNote(P) {
  const fix = ivFixOf(P);
  if (!fix) return '';
  const kind = Object.keys(IV_FIX).find(k => IV_FIX[k] === fix);
  const all = fix.every(v => v != null && v === fix[0]);
  return `『${kind}』 — ${
    all
      ? `모든 개체값 ${fix[0]}`
      : fix
          .map((v, k) => (v == null ? '' : `${STATS[k]} ${v}`))
          .filter(Boolean)
          .join(' · ')
  } 고정`;
}
const ivRoll = P =>
  ivNorm(
    STATS.map(() => Math.floor(Math.random() * 32)),
    P
  );
const ivSum = iv => (iv || []).reduce((a, b) => a + (+b || 0), 0);
function ivHtml(t, ti, p, pi) {
  const iv = p.ivs || [0, 0, 0, 0, 0, 0];
  const has = !!p.ivs;
  const sum = ivSum(iv);
  const lg = p.ivLog;
  const fix = ivFixOf(p);
  return `<div class="ivbox"><div class="ivhd"><b>개체값</b><span class="small muted">${has ? `합 <b class="num ${sum > IVBIG ? 'warn' : ''}">${sum}</b>` : '아직 안 깠다 (0)'}${lg ? ` · ${esc(lg.d || '')} 알까기 ${+lg.n || 0}회${lg.x ? ` + 추가 ${lg.x}` : ''}${lg.r ? ` · 다시 굴림 ${lg.r}` : ''}${lg.e ? ' · 손으로 고침' : ''}` : ''}</span><span class="sp"></span><button class="btn sm pri" data-act="ivHatch" data-i="${ti}" data-j="${pi}">🥚 알까기 <span class="faint">(${ivCount(t)}회)</span></button>${has ? `<button class="btn sm ghost" data-act="ivClear" data-i="${ti}" data-j="${pi}" title="개체값을 비운다 (0)">비우기</button>` : ''}</div>
  <div class="ivrow6">${STATS.map((s, k) => `<label><span>${s}</span><input type="number" min="0" max="31" inputmode="numeric" data-ivs="${ti}.${pi}.${k}" value="${has ? iv[k] : ''}" placeholder="0"${fix && fix[k] != null ? ' disabled title="분류로 고정된 값"' : ''} class="${iv[k] <= 1 && has ? 'lo' : iv[k] >= 30 ? 'hi' : ''}"></label>`).join('')}</div>
  ${ivFixNote(p) ? `<div class="small"><b>${esc(ivFixNote(p))}</b> — 「🥚 알까기」로 깔면 이 값으로 들어간다</div>` : ''}<div class="faint small">오레마스가 시트를 불러오면 이 값이 들어간다 (여기서 바꾸면 방에서 깐 값보다 우선)</div></div>`;
}
/* 10-24 망령: 굴린 후보는 포켓몬에 남긴다(P.ivRolls = {rolls, x, r}) — 알까기를 다시 열면 그 후보가 그대로 나와 다시 고를 수 있다.
   후보가 바뀌는 건 🎲(하나) · 「전부 다시 굴림」 · 「+ 추가 굴림」을 눌렀을 때뿐. 아직 후보가 없으면 처음 열 때 한 번 굴려서 바로 남긴다 */
const ivRollsOf = P => {
  const R = P && P.ivRolls;
  return R && Array.isArray(R.rolls) ? R.rolls.filter(r => Array.isArray(r) && r.length === 6).map(r => ivNorm(r, P)) : null;
};
async function openIvHatch(T, P) {
  const lg = P.ivLog;
  const had = !!(P.ivs && P.ivs.some(v => +v > 0));
  const count = ivCount(T);
  const saved = ivRollsOf(P);
  const used = { x: +(P.ivRolls || {}).x || 0, r: +(P.ivRolls || {}).r || 0 };
  let rolls = saved && saved.length ? saved : had ? [] : Array.from({ length: count }, () => ivRoll(P));
  const keep = () => {
    P.ivRolls = { rolls: rolls.map(r => r.slice()), x: used.x, r: used.r };
    save();
  };
  if (!(saved && saved.length) && rolls.length) keep(); /* 처음 굴린 후보도 바로 남긴다 — 창을 닫았다 열어도 같은 후보 */
  const same = (a, b) => a && b && a.length === b.length && a.every((v, k) => +v === +b[k]);
  let chosen = had ? rolls.findIndex(r => same(r, P.ivs)) : -1;
  const cell = v => `<b class="${v <= 1 ? 'lo' : v >= 30 ? 'hi' : ''}">${v}</b>`;
  const tbl = iv => `<div class="ivt">${STATS.map(k => `<span>${k}</span>`).join('')}${iv.map(cell).join('')}</div>`;
  const l = openModal(
    `<div class="mhead"><h2>알까기 — ${esc(P.name || '포켓몬')}</h2><span class="small muted" data-ivc></span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="mbody">
  <div class="ivnow"><span class="small muted">지금</span>${P.ivs ? tbl(P.ivs) + `<span class="small">합 <b>${ivSum(P.ivs)}</b></span>` : '<span class="small muted">없음</span>'}</div>
  ${ivFixNote(P) ? `<p class="small" style="margin:6px 0"><b>${esc(ivFixNote(P))}</b></p>` : ''}<p class="small muted" style="margin:6px 0">굴린 후보는 남아 있어서 다시 열어도 그대로다 · 하나를 눌러 고르고 「적용」 · <b class="ivlg lo">0–1</b> 낮음 · <b class="ivlg hi">30–31</b> 높음 · 🎲 = 그 후보만 다시 굴림 · <b class="ivlg big">★ 합 ${IVBIG} 초과</b> 는 다시 굴리기 전에 한 번 더 묻는다</p>
  <div class="ivhad" data-ivhad><div><b>남아 있는 후보가 없다</b><div class="small muted">${lg && lg.d ? esc(lg.d) + ' 에 깐 값이다 · ' : ''}후보를 남기기 전에 깐 포켓몬이라 지금 값만 있다. 새 후보가 필요하면 「🎲 굴리기」 — 적용을 누르기 전까지 지금 값은 그대로</div></div><button class="btn pri" data-ivroll>🎲 굴리기 (${count}회)</button></div>
  <div class="ivgrid" data-ivg></div></div><div class="mfoot" data-ivfoot><button class="btn ghost" data-ivall>전부 다시 굴림</button><button class="btn ghost" data-ivadd>+ 추가 굴림</button><span class="sp"></span><button class="btn pri" data-ivok>적용</button></div>`,
    { wide: true }
  );
  const draw = () => {
    const empty = !rolls.length;
    $('[data-ivfoot]', l).style.display = empty ? 'none' : '';
    $('[data-ivhad]', l).style.display = empty ? '' : 'none';
    $('[data-ivc]', l).textContent = `육성 ${(T.ranks || {})['육성'] || '-'} → ${count}회${used.x ? ' + 추가 ' + used.x + '회' : ''}`;
    $('[data-ivg]', l).innerHTML = rolls
      .map((r, i) => {
        const s = ivSum(r);
        const cur = had && same(r, P.ivs);
        return `<div class="ivc ${chosen === i ? 'on' : ''} ${s > IVBIG ? 'big' : ''}" data-ivpick="${i}"><div class="ivh"><span class="faint">#${i + 1}</span>${cur ? '<span class="ivcur">지금 값</span>' : ''}<span class="sp"></span><span class="ivsum ${s > IVBIG ? 'big' : ''}">${s > IVBIG ? '★ ' : ''}합 ${s}</span><button class="btn sm ghost" data-ivre="${i}" title="이 후보만 다시 굴림">🎲</button></div>${tbl(r)}</div>`;
      })
      .join('');
  };
  draw();
  l.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) {
      closeModal();
      return;
    }
    const re = e.target.closest('[data-ivre]');
    if (re) {
      const i = +re.dataset.ivre;
      const s = ivSum(rolls[i]);
      if (s > IVBIG && !(await ask(`#${i + 1} 은 합 ${s} — ${IVBIG} 넘는 후보입니다. 정말 다시 굴릴까요?`, '다시 굴림'))) return;
      rolls[i] = ivRoll(P);
      used.r++;
      if (chosen === i) chosen = -1;
      keep();
      draw();
      return;
    }
    if (e.target.closest('[data-ivroll]')) {
      rolls = Array.from({ length: count }, () => ivRoll(P));
      used.r += rolls.length;
      chosen = -1;
      keep();
      draw();
      return;
    }
    const pk = e.target.closest('[data-ivpick]');
    if (pk) {
      chosen = +pk.dataset.ivpick;
      draw();
      return;
    }
    if (e.target.closest('[data-ivadd]')) {
      rolls.push(ivRoll(P));
      used.x++;
      keep();
      draw();
      const g = $('[data-ivg]', l);
      g.lastElementChild && g.lastElementChild.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.target.closest('[data-ivall]')) {
      const big = rolls.filter(r => ivSum(r) > IVBIG).length;
      if (
        !(await ask(
          `후보 ${rolls.length}개가 전부 새로 바뀝니다.${big ? `<br>합 ${IVBIG} 넘는 후보 ${big}개도 같이 사라집니다.` : ''}`,
          '전부 다시 굴림'
        ))
      )
        return;
      rolls = Array.from({ length: count + used.x }, () => ivRoll(P));
      used.r += rolls.length;
      chosen = -1;
      keep();
      draw();
      return;
    }
    if (e.target.closest('[data-ivok]')) {
      if (chosen < 0) {
        toast('하나 골라 주세요');
        return;
      }
      P.ivs = rolls[chosen].slice();
      const d = new Date();
      P.ivLog = { d: `${d.getMonth() + 1}/${d.getDate()}`, n: count, x: used.x, r: used.r };
      P.ivRolls = { rolls: rolls.map(r => r.slice()), x: used.x, r: used.r };
      closeModal();
      save();
      refreshTrainer(T);
      toast(`알까기 → ${P.ivs.join('/')} (합 ${ivSum(P.ivs)})`);
    }
  });
}
const typeInfo = n => S.db.types.find(x => x[0] === String(n || '').replace(/\(.*/, '')) || null;
function tchip(n) {
  if (!n || n === '-') return '';
  const parts = String(n).match(/[^()]+/g) || [n];
  return parts
    .map(x => {
      const ti = typeInfo(x);
      return `<span class="chip" style="background:${(ti && safeCss(ti[1])) || 'var(--sunk2)'};color:${(ti && safeCss(ti[2])) || 'var(--ink)'}">${esc(x)}</span>`;
    })
    .join('');
}
const NOSOCK = ['도우미', '감싸기', '쉬프트업'];
/* 역할·분류 포텐셜: 슬롯 위치가 아니라 종류로 찾는다 (끌어서 순서를 바꿔도 그대로). 종류를 모르는 옛 데이터는 1·2번 슬롯을 본다 */
function potIdx(p, g, slot) {
  for (let i = 0; i < p.pots.length; i++) if (p.pots[i] && potGroup(potKindOf(p, i)) === g) return i;
  return p.pots[slot] && !potKindOf(p, slot) ? slot : -1;
}
const roleOf = p => {
  const i = potIdx(p, '역할', 0);
  return i < 0 ? '' : p.pots[i];
};
const classOf = p => {
  const i = potIdx(p, '분류', 1);
  return i < 0 ? '' : p.pots[i];
};
function moveSock(p, m) {
  if (!m || !m.name) return 0;
  if ((roleOf(p) === '커맨더' || roleOf(p) === '어시스트') && NOSOCK.includes(m.name)) return 0;
  const r = idx.moves.get(m.name);
  return (r && r[0] !== '' && !isNaN(+r[0]) ? +r[0] : 3) - (m.half ? 0.5 : 0);
}
const OLDK = ['올드 타입', '리전 폼', '다이맥스', '메가진화', '고대종', '공명종', '전설종'];
function moveCap(t, p) {
  const k = classOf(p);
  const filled = p.moves.filter(m => m.name);
  let used = filled.reduce((a, m) => a + moveSock(p, m), 0);
  let mode = 'socket',
    cap;
  if (OLDK.includes(k)) {
    mode = 'count';
    cap = 4;
    return { used: filled.length, cap: nz(p.sockMax) ? +p.sockMax : cap, mode, auto: cap, pt: oldSock() };
  }
  if (['적응종', '델타종'].includes(k)) cap = 7;
  else {
    const gs = S.db.sock.map(x => x[0]);
    const g = s => {
      const m = (grade(s) || '').match(/[A-Z]+/);
      const i = m ? gs.indexOf(m[0] === 'EX' && !gs.includes('EX') ? 'S' : m[0]) : -1;
      return i < 0 ? 99 : i;
    };
    const i = Math.min(g(p.base[1]), g(p.base[3]));
    if (i === 99) cap = null;
    else {
      const tot = p.base.reduce((a, b) => a + (+b || 0), 0);
      cap = +S.db.sock[i][tot >= 570 ? 3 : tot >= 525 ? 2 : 1];
    }
  }
  const bon = sockBonus(p).mv;
  if (cap != null && bon) cap = +(cap + bon).toFixed(2);
  if (ruleOff(t, 'sock'))
    return { used, cap: null, mode, auto: null, ov: false, bon, off: true }; /* 폴더 규칙(몽환 세계): 기술 소켓 상한 없음 — 합계만 */
  const ov = nz(p.sockMax);
  return { used, cap: ov ? +p.sockMax : cap, mode, auto: cap, ov, bon };
}
/* 10-27 망령: 육성형 보너스 — 기술 하나의 소켓 상한 (경고만, 막지는 않는다).
   육성 A 이상: 할인 뒤 2.5까지 (소켓 3에 할인 체크 = 2.5 는 된다, 3 은 안 된다)
   육성 B: 할인 뒤 2.5 미만 (소켓 2.5 에 할인 체크하면 된다)
   C 이하: 할인과 상관없이 원래 소켓 2.5 미만. 『올드 타입』 계열(기술 4개 고정)은 예외 */
const BIGMV = 2.5,
  BIGMV_RANK = 'A',
  BIGMV_HALF = 'B';
const brk = t => BU_L.indexOf(strip(((t && t.ranks) || {})['육성']));
const rawSock = (p, m) => moveSock(p, Object.assign({}, m, { half: false }));
const isBigMv = (t, p, m) => {
  if (!(t && m && m.name) || OLDK.includes(classOf(p)) || ruleOff(t, 'sock')) return false;
  const r = brk(t);
  if (r >= BU_L.indexOf(BIGMV_RANK)) return moveSock(p, m) > BIGMV;
  if (r >= BU_L.indexOf(BIGMV_HALF)) return moveSock(p, m) >= BIGMV;
  return rawSock(p, m) >= BIGMV;
};
const bigMvRule = t => {
  const r = brk(t);
  return r >= BU_L.indexOf(BIGMV_RANK)
    ? `육성 ${BIGMV_RANK}는 할인 뒤 소켓 ${BIGMV}까지`
    : r >= BU_L.indexOf(BIGMV_HALF)
      ? `육성 ${BIGMV_HALF}는 소켓 ${BIGMV} 기술에 할인을 체크해야 함`
      : `소켓 ${BIGMV} 이상 기술은 육성 ${BIGMV_HALF}(할인) · ${BIGMV_RANK}부터`;
};
const bigMvs = (t, p) => (p.moves || []).filter(m => isBigMv(t, p, m));
const bigMvTxt = (t, L) =>
  `기술 소켓 상한을 넘는 기술 · ${bigMvRule(t)} (지금 육성 ${(t.ranks || {})['육성'] || '-'}) · ${L.map(m => m.name).join(', ')}`;
/* 10-28 망령: 「날따름」(「분노가루」 등 날따름 상태 기술 포함)과 「와이드가드」는 한 포켓몬이 같이 들 수 없다 (경고만) */
const FOLLOW_MV = ['날따름', '분노가루'],
  WIDE_MV = '와이드가드';
const followWide = p => {
  const n = (p.moves || []).map(m => m.name);
  const f = n.filter(x => FOLLOW_MV.includes(x));
  return f.length && n.includes(WIDE_MV) ? [...f, WIDE_MV] : null;
};
const followWideTxt = L => `「날따름」 계열과 「와이드가드」는 한 포켓몬이 같이 들 수 없습니다 · ${L.join(', ')}`;
const oldSock = () => {
  const v = +(S.db.oldSock ?? 5.5);
  return isNaN(v) ? 5.5 : v;
};
const capTxt = (c, none = '-', sep = ' / ') =>
  c.off ? `${c.used} (상한 없음)` : c.mode === 'count' ? `${c.used}개(${c.pt})` : `${c.used}${sep}${c.cap ?? none}`;
function ptSockets(t, aw) {
  let u = 0;
  const m = isMisag(t);
  for (const p of t.pokemon) {
    if (m && !!awOf(t, p) !== !!aw) continue;
    if (p && p.bench) continue;
    /* 11-07 망령 「기술점도 빼」: 대기(벤치)는 PT 기술점에서 뺀다 */ const c = moveCap(t, p);
    u += c.mode === 'count' ? c.pt : c.used;
  }
  return Math.round(u * 100) / 100;
}
/* ---------- 프라이드 · 계산 종족치 (2026-10-25 종족치 분배 개편) ----------
   룰북 「포켓몬 제작」. 숫자는 전부 테이블·계산식 탭 「종족치 · 프라이드 규칙」에서 고친다 (공유 설정 meta/set.pride).
   커스텀: 계산 종족치 = 실제 합 + 하한분(공격·특공·스피드, 선공 하한) + 내구 할증 + HP 할증(HP 점수 × 내구 비율 · 11-24) + 화력·스피드 할증 − 쌍두 할인 + 특성 TO 조정
           → 그 값을 담을 수 있는 가장 낮은 계단이 프라이드.
   올드 타입: 실제 합을 버림해서 계단을 고른다(할증 없음). 480 미만은 0.5점(짓궂은마음 제외), 『프렌들리 몬스터』는 B 이하일 때 합 −10,
           올드 타입 DB 「프라이드」 칸이 있으면 그 값.
   10-29 망령: 480 미만 0.5점 계단 이름을 「D」(종족치 455)로. 「통솔 : D」 트레이너의 『현대종』은 통솔점은 그 프라이드대로 내고
           계산 종족치는 한 단계 아래 계단까지만 담는다 (A→548 · B+→525 · B→503 · C+→480 · C→455). D 계단은 커스텀이 직접 고르지 않는다. */
const PRIDE_V = 2;
const PRIDE_DEF = {
  v: PRIDE_V,
  rows: [
    ['C', '1', '480', '40', '1', ''],
    ['C+', '1.5', '503', '43', '1', '최소종족치 임시'],
    ['B', '2', '525', '45', '1', ''],
    ['B+', '2.5', '548', '48', '1', '최소종족치 임시'],
    ['A', '3', '570', '50', '1.5', '특성 TO 덤 0.5 · 되팔 수 없음'],
    ['EX', '4', '630', '55', '2', '본가 전설종 또는 그에 준하는 스펙 · 직접 지정']
  ],
  oldLow: { lab: 'D', pt: '0.5', v: '455', prank: '짓궂은마음' },
  oldCap: '600',
  friendly: { name: '프렌들리 몬스터', d: '10', max: 'B' },
  toStep: '45',
  toDown: '25',
  toFloor: '1',
  toMin: '0.5',
  realMin: '400',
  absMin: '31',
  durMin: '150',
  opp: '0.4',
  weakAtk: '60',
  bulk: { lo: '85', hi: '105', k1: '0.5', k2: '0.75' },
  hp: {
    lo: '95',
    hi: '120',
    k1: '0.5',
    k2: '0.75',
    dlo: '60',
    dhi: '90'
  } /* 11-24 망령 「체력 A 에 방어/특방이 D~C 면 그대로 할증은 이상 — 내구와 체력이 양립해야 의미」: HP 점수 × 내구 비율(방어·특방 평균 dlo 에서 0, dhi 에서 1) */,
  fs: { lo: '105', hi: '120', k1: '0.5', k2: '1', slo: '90', shi: '140' },
  dual: { lo: '90', hi: '120', k: '1' },
  prio: {
    pow: '50',
    rows: [
      ['상시', '60', '70', '85'],
      ['조건부', '55', '60', '70']
    ],
    abil: '짓궂은마음:60, 질풍날개:60',
    moves: '구멍함정:초'
  }
}; /* 11-08 망령 「용의분노 우선도 빼고 2소켓」: 선공기가 아니게 되어 이 줄에서 뺌 */ /* 11-06 망령 「구멍함정, 용의분노는 신속이랑 같은 85」: 기술 이름:칸(약 · 강 · 초) 또는 숫자 — 위력 · 우선도와 상관없이 그 칸 */
const PR = () => (S.db && S.db.pride && S.db.pride.v >= PRIDE_V ? S.db.pride : PRIDE_DEF);
/* 옛 프라이드 표(C/B/A/EX · 화력균형 · 최소종족치 1개)는 개편 규칙으로 바꾼다 */
function prideMigrate(db) {
  const pr = db && db.pride;
  if (!pr || !pr.v || pr.v < PRIDE_V) {
    db.pride = clone(PRIDE_DEF);
    db.prideExV = 1;
    return;
  }
  const d = PRIDE_DEF;
  for (const k in d) {
    if (pr[k] == null) pr[k] = clone(d[k]);
    else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) for (const j in d[k]) if (pr[k][j] == null) pr[k][j] = clone(d[k][j]);
  }
  if (String(pr.oldLow.lab).trim() === '0.5') pr.oldLow.lab = 'D';
} /* 10-29: 옛 「0.5」 표시 → D 계단 */
const pnum = (x, d) => {
  const v = parseFloat(x);
  return isNaN(v) ? d : v;
};
/* 11-24 HP 할증의 내구 비율: 방어·특방 평균이 dlo(60) 이하면 0, dhi(90) 이상이면 1 */
const hpRatio = (b, R) => {
  const o = (R && R.hp) || {},
    lo = pnum(o.dlo, 60),
    hi = pnum(o.dhi, 90);
  return Math.max(0, Math.min(1, ((b[2] + b[4]) / 2 - lo) / Math.max(1, hi - lo)));
};
const two = (x, o) => pnum(o.k1, 0.5) * Math.max(0, Math.min(x, pnum(o.hi, 0)) - pnum(o.lo, 0)) + pnum(o.k2, 1) * Math.max(0, x - pnum(o.hi, 0));
const prSteps = () =>
  PR()
    .rows.filter(r => r && r[0])
    .map(r => ({ lab: String(r[0]).trim(), pt: pnum(r[1], 0), v: pnum(r[2], 0), floor: pnum(r[3], 40), to: pnum(r[4], 1), note: r[5] || '' }))
    .sort((a, b) => a.v - b.v);
const isEX = s => /^EX$/i.test(s.lab);
function prRow(k) {
  if (!k) return null;
  const L = PR().oldLow || {};
  if (String(k) === String(L.lab || 'D') || String(k) === '0.5')
    return [String(L.lab || 'D'), String(L.pt || '0.5'), String(L.v || '455'), '', '', ''];
  return PR().rows.find(r => r[0] === k) || null;
}
const prStep = k => prSteps().find(s => s.lab === k) || null;
const isOld = p => OLDK.includes(classOf(p));
/* 10-29 망령: 「통솔 : D」의 『현대종』 — 한 단계 아래 계단의 종족치까지만. 계단 줄 = D(oldLow) · C … EX */
const DOWN_LEAD = 'D',
  DOWN_CLASS = '현대종';
const lowStep = () => {
  const L = PR().oldLow || PRIDE_DEF.oldLow;
  return { lab: String(L.lab || 'D'), pt: pnum(L.pt, 0.5), v: pnum(L.v, 455), floor: 0, to: 1, note: '' };
};
const trOfPoke = p => (S.trainers || []).find(t => (t.pokemon || []).some(x => x === p || (p && p.id && x && x.id === p.id))) || null;
const leadDown = (p, t) => {
  if (!p) return false;
  const tr = t || trOfPoke(p);
  if (!tr || strip((tr.ranks || {})['통솔'] || '') !== DOWN_LEAD) return false;
  if (typeof isMisag === 'function' && isMisag(tr)) return p.awaken === 'free';
  /* 11-03 22:58 · 11-04 01:52 망령: 미사그 대학에서는 『현대종』 대신 「각성 (대가)」에 한 단계 아래 종족치 (보조는 D) */ return (
    classOf(p) === DOWN_CLASS
  );
};
function stepCap(st, down) {
  if (!st) return 0;
  if (!down) return st.v;
  const L = [lowStep(), ...prSteps()];
  const i = L.findIndex(x => x.lab === st.lab);
  return i > 0 ? L[i - 1].v : st.v;
}
const capLab = (st, down) => {
  if (!st) return '-';
  if (!down) return st.lab;
  const L = [lowStep(), ...prSteps()];
  const i = L.findIndex(x => x.lab === st.lab);
  return i > 0 ? L[i - 1].lab : st.lab;
}; /* 11-18 한 단계 아래면 그 아래 계단 이름(C → D)으로 보인다 */
/* 10-27 망령: 「올드 타입 전용」 기술 — 기술 DB 줄의 21번째 칸(r[20]) 'O'. 칸이 없는 줄(원본 · 예전에 고친 줄 · 엑셀/토큰 가져오기)은
   원본 시트 「기술 목록(더블)」에서 이름이 붉은 글씨인 기술(아래 목록)을 따른다. 올드 타입 계열(isOld)이 아닌 포켓몬의 기술 목록에는 안 뜬다 */
const OLDONLY_DEF = new Set([
  '거대해머',
  '거수참',
  '거수탄',
  '더블펀처',
  '골드러시',
  '타키온커터',
  '액셀브레이크',
  '3연화살',
  '레이징불 (격투)',
  '배수의진',
  '섀도스틸',
  '분노의주먹',
  '성묘',
  '아스트랄비트',
  '레이징불 (노말)',
  '찍찍베기',
  '우유마시기',
  '작아지기',
  '회생의기도',
  '제살깎기',
  '껍질깨기',
  '꼬리자르기',
  '블러드문',
  '폭음파',
  '테라클러스터',
  '한판내기',
  '드래곤애로',
  '소울비트',
  '무한다이빔',
  '다이맥스포',
  '변덕레이저',
  '사우전드애로',
  '덩굴방망이 (물)',
  '레이징불 (물)',
  '아가미물기',
  '수류연타',
  '덩굴방망이 (바위)',
  '암석액스',
  '메테오빔',
  '반딧불',
  'V제너레이트',
  '덩굴방망이 (불꽃)',
  '레이징불 (불꽃)',
  '화염의수호',
  '깜짝헤드',
  '프리폴',
  '데스윙',
  '이차원러시',
  '도각참',
  '암흑강타',
  '비검천중파',
  '블로킹',
  '트집',
  '다크홀',
  '블리자드랜스',
  '포톤가이저 (물리)',
  '초승달의기도',
  '파워셰어',
  '가드셰어',
  '스피드스왑',
  '프리즘레이저',
  '포톤가이저 (특수)',
  '이차원홀',
  '루미나콜리전',
  '사이코웨이브',
  '실리콘번',
  '오라휠',
  '전격부리',
  '일렉트로빔',
  '라이트닝드라이브',
  '지오컨트롤',
  '덩굴방망이 (풀)',
  '트릭플라워',
  '정글힐',
  '버섯포자',
  '코튼가드',
  '힘흡수',
  '클로로블라스트',
  '휘적휘적포'
]);
const MV_OLDONLY = 20;
const mvOldOnly = r => !!r && (r[MV_OLDONLY] != null ? r[MV_OLDONLY] === 'O' : OLDONLY_DEF.has(r[2]));
const baseTot = p => p.base.reduce((a, b) => a + (+b || 0), 0);
const baseNums = p => [0, 1, 2, 3, 4, 5].map(i => +p.base[i] || 0);
const listOf = s =>
  String(s || '')
    .split(/[,，\n]/)
    .map(x => x.trim())
    .filter(Boolean);
/* 특성 소켓. 「1.5/2.5」처럼 둘이면 비자속/자속 — 효과 글의 첫 타입 「X」가 포켓몬 타입에 있으면 뒤 값 (10-26 망령: 트랜지스터 · 용의턱) */
function abStabType(eff) {
  const T = new Set((S.db.types || []).map(x => x[0]));
  for (const m of String(eff || '').matchAll(/「([^」]+)」/g)) if (T.has(m[1])) return m[1];
  return '';
}
/* 11-06 12:04 망령 「오리지널/그 이외보다 GM 전용 / 올타 전용 / 그 이외로 · 클릭 안 해도 알 수 있게 칩」: 특성 6번째 칸 「구분」 — 'GM 전용' · '올타 전용'(예전 'O' 도) · 빈칸 */
/* 11-06 12:32 망령 「그 이외 → 범용 · 오리지널은 기존처럼 GM 전용으로」: 빈칸인 오리지널(S.custom) 은 GM 전용으로 읽는다. 「범용」이라고 적으면 오리지널이어도 범용 */
function abKind(r) {
  const v = String((r && r[5]) || '').replace(/\s/g, '');
  if (/^GM/i.test(v)) return 'gm';
  if (v === 'O' || /^올/.test(v)) return 'old';
  if (v === '범용') return '';
  return r && S.custom && (S.custom.abil || []).includes(r[1]) ? 'gm' : '';
}
function abKindChip(r) {
  const k = abKind(r);
  return k === 'gm' ? '<span class="kindb abk-gm">GM 전용</span>' : k === 'old' ? '<span class="kindb abk-old">올타 전용</span>' : '';
}
/* 12-25 망령 「앞으로 특성으로 3중 타입 조합할 때 물 · 강철 · 드래곤 · 비행 · 고스트 · 전기 · 페어리 중 둘 이상 있으면 소켓 +0.5로 취급」 */
const TRIPLE_TYPE_SOCK = { types: ['물', '강철', '드래곤', '비행', '고스트', '전기', '페어리'], need: 2, add: 0.5 };
/* 특성이 자신에게 더하는 타입 (금속질 · 수생 · 그린실드 …). 없으면 '' */
function abAddedType(p) {
  const row = idx.abil && idx.abil.get(p.ability);
  const m = String((row && row[2]) || '').match(/자신(?:에게\s*「타입\s*:\s*|의\s*타입에\s*「)([가-힣]+)」(?:을|를)\s*추가/);
  return m ? m[1] : '';
}
/* 3타입 특별 룰: 특성이 더한 타입까지 세 타입이고 그중 표의 타입이 둘 이상이면 {add, types}, 아니면 null */
function tripleTypeSock(p) {
  const added = abAddedType(p);
  if (!added) return null;
  const own = [...new Set([p.t1, p.t2, p.t3, added].flatMap(tyParts))];
  const hit = own.filter(x => TRIPLE_TYPE_SOCK.types.includes(x));
  return own.length >= 3 && hit.length >= TRIPLE_TYPE_SOCK.need ? { add: TRIPLE_TYPE_SOCK.add, types: hit } : null;
}
/* 화면에 붙이는 까닭 글 — 특성 소켓을 직접 적었으면 룰이 안 걸리니 빈칸 */
function tripleTypeNote(p) {
  const triple = nz(p.abSockOv) ? null : tripleTypeSock(p);
  return triple ? ` · 3타입 룰 +${triple.add} (${triple.types.join(' · ')})` : '';
}
/* 특성 단추 옆 소켓 글 — 3타입 룰이 걸리면 「1 → 1.5」 (까닭은 아래 설명 상자의 tripleTypeNote) */
function abSockLabel(p, row) {
  return `소켓 ${esc(row[0])}${tripleTypeNote(p) ? ` → <b>${abSock(p)}</b>` : ''}`;
}
function abSock(p) {
  /* 11-03 망령 「특성 소켓을 지정할 수 있는 옵션이 없다」: 시트에 직접 적은 특성 소켓(abSockOv)이 DB 값보다 우선 — DB 에 없는 오리지널 특성도 */ const ov =
    String(p.abSockOv ?? '').trim();
  if (ov !== '' && !isNaN(+ov)) return +ov;
  const ab = idx.abil && idx.abil.get(p.ability);
  if (!ab) return null;
  const v = String(ab[0] ?? '').trim();
  const two = v.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (two) {
    const ty = abStabType(ab[2]);
    return +(ty && [p.t1, p.t2, p.t3].includes(ty) ? two[2] : two[1]);
  }
  /* 11-06 망령 「이중 무효화 특성 — 약점 타입이 무효화 대상이면 소켓 상승 비고가 안 걸려 있음」: 1.5 소켓 「A/B」 대미지 무효화(비실체 · 수렁 · 드라이아이스)는 자기 타입이 둘 다 아니거나 둘 중 하나가 자신에게 효과가 굉장하면 2 */
  {
    const m = v === '1.5' && String(ab[2] || '').match(/「([^」\/]+)\/([^」\/]+)」\s*(?:기술|대미지)[^。\n]{0,10}무효화/);
    if (m) {
      const ts = [p.t1, p.t2, p.t3].flatMap(tyParts).filter((x, i, a) => a.indexOf(x) === i);
      const nul = [m[1].trim(), m[2].trim()];
      if (ts.length && (!nul.some(t => ts.includes(t)) || nul.some(t => tyMult(t, ts) > 1))) return 2;
    }
  }
  const triple = tripleTypeSock(p);
  return v !== '' && !isNaN(+v) ? +v + (triple ? triple.add : 0) : null;
}
const hasPotName = (p, re) => (p.pots || []).some(n => n && re.test(n));
/* 10-26 망령: 소켓 보너스 — 전용 · 포텐셜 · 특성 글에 「특성」「기술」 소켓에 「+0.5」 같은 문장이 있으면 자동으로 읽고, 칸에 직접 적으면 그 값이 우선. {ab, mv, src:[…]} */
function sockBonus(p) {
  const out = { ab: 0, mv: 0, src: [] };
  const texts = [];
  (p.pots || []).forEach((n, i) => {
    if (n) texts.push([n, String(potEffOf(p, i) || '')]);
  });
  if (p.excl && p.excl.eff) texts.push([p.excl.name || '전용', String(p.excl.eff)]);
  const abr = idx.abil && idx.abil.get(p.ability);
  if (abr) texts.push([p.ability, String(abr[2] || '')]);
  for (const [nm, tx] of texts) {
    for (const m of tx.matchAll(
      /「?(특성|기술)」?(?:\s*(?:과|와|·|,)\s*「?(특성|기술)」?)?\s*소켓」?(?:에|을|를)?\s*「?\s*([+＋])\s*(\d+(?:\.\d+)?)\s*」?/g
    )) {
      const v = +m[4];
      const ks = [m[1], m[2]].filter(Boolean);
      if (ks.includes('특성')) out.ab += v;
      if (ks.includes('기술')) out.mv += v;
      out.src.push(`『${nm}』 ${ks.join('·')} +${v}`);
    }
  }
  if (nz(p.sockBonAb)) {
    out.ab = +p.sockBonAb;
    out.manual = 1;
  }
  if (nz(p.sockBonMv)) {
    out.mv = +p.sockBonMv;
    out.manual = 1;
  }
  return out;
}
/* 쌍두: 물리기·특수기를 각각 1개 이상 */
function dualMoves(p) {
  const cats = new Set((p.moves || []).filter(m => m.name).map(m => (idx.moves.get(m.name) || [])[6]));
  return cats.has('물리') && cats.has('특수');
}
/* 선공 하한: 선공기(우선도 +1 이상 · 자신/자기 진영 대상 제외) · 특성 · 포텐셜에서 가장 높은 스피드 하한 */
const PRIO_SELF = /^(자신|아군|자진|아군 전체|필드 전체|자기 필드|아군 필드|자신 · 아군)$/;
function prioInfo(p) {
  const P = PR().prio || PRIDE_DEF.prio;
  const rows = P.rows || PRIDE_DEF.prio.rows;
  const powT = pnum(P.pow, 50);
  let best = { floor: 0, src: '', kind: '' };
  const take = (f, src, kind) => {
    if (f > best.floor) best = { floor: f, src, kind };
  };
  const MV = new Map();
  for (const pair of listOf(P.moves ?? PRIDE_DEF.prio.moves)) {
    const [n, v] = pair.split(/[:：=]/).map(x => x && x.trim());
    if (n && v) MV.set(n, v);
  }
  const cell = (cond, col) => pnum((rows[cond ? 1 : 0] || [])[col], 0);
  const KN = ['', '약', '강', '초'];
  for (const m of p.moves || []) {
    if (!m.name) continue;
    const r = idx.moves.get(m.name);
    if (!r) continue;
    const pr = String(r[11] ?? '');
    const ns = (pr.match(/-?\d+(\.\d+)?/g) || []).map(Number);
    if (!ns.length) continue;
    const pv = Math.max(...ns);
    if (pv < 1) continue;
    if (PRIO_SELF.test(String(r[9] || '').trim())) continue;
    const cond = /~/.test(pr) || /실패/.test(String(r[13] || ''));
    const pow = +r[7] || 0;
    const col = pv >= 2 && pow >= powT ? 3 : pow >= powT ? 2 : 1;
    const mv = MV.get(m.name),
      mc = mv ? KN.indexOf(mv) : -1;
    if (mv && mc > 0) {
      take(cell(cond, mc), m.name, (cond ? '조건부' : '상시') + '·' + mv + ' (따로)');
      continue;
    }
    if (mv && !isNaN(parseFloat(mv))) {
      take(pnum(mv, 0), m.name, '직접 ' + mv + ' (따로)');
      continue;
    }
    take(cell(cond, col), m.name, (cond ? '조건부' : '상시') + '·' + KN[col]);
  }
  for (const pair of listOf(P.abil)) {
    const [n, v] = pair.split(/[:：=]/).map(x => x && x.trim());
    if (n && p.ability === n) take(pnum(v, 0), '특성 ' + n, '특성');
  }
  (p.pots || []).forEach((n, i) => {
    if (!n) return;
    const eff = String(potEffOf(p, i) || '');
    if (!/우선도\s*[:：]?\s*\+\s*\d/.test(eff)) return;
    const cond = /【\s*\d+\s*\/\s*시\s*】|【\s*1\/시\s*】/.test(eff);
    take(cell(cond, 2), '『' + n + '』', (cond ? '조건부' : '상시') + '·강 (포텐셜)');
  });
  return best;
}
/* 커스텀 포켓몬 계산 종족치 — 계단마다 하한이 달라서 낮은 계단부터 맞춰 본다 */
function customCalc(p, t, at) {
  const R = PR(),
    b = baseNums(p),
    real = b.reduce((a, c) => a + c, 0);
  let down = leadDown(p, t);
  /* 11-18 망령 「(통솔 D 보조) 이거 D로 감소 왜 안 돼」: 미사그 각성 (보조)의 프라이드가 통솔대로 D 면 C 계단 한 단계 아래(D 455) 하나로 고정 — 위 계단으로 넘어가지 않는다 */
  const subD = (() => {
    const tr = t || trOfPoke(p);
    return !!(
      tr &&
      p &&
      p.awaken === 'c' &&
      typeof isMisag === 'function' &&
      isMisag(tr) &&
      typeof misagSubPr === 'function' &&
      subPrOf(tr, p) === String((PR().oldLow || {}).lab || 'D').toUpperCase()
    );
  })();
  if (subD) down = true;
  const main = Math.max(b[1], b[3]);
  const bulk = two(Math.min(b[2], b[4]), R.bulk),
    hpRaw = two(b[0], R.hp),
    hpR = hpRatio(b, R),
    hp = hpRaw * hpR;
  /* 11-19 망령 「HP/방어/특방을 완전히 최소치로 두는 게 이론적으론 가능 — 3개를 아무리 낮춰도 실질 계산으론 150 이상」: 셋의 합이 하한(durMin)보다 낮으면 모자란 만큼을 계산에 더한다 (하나하나 하한은 없음) */
  const dMin = pnum(R.durMin ?? PRIDE_DEF.durMin, 150),
    dSum = b[0] + b[2] + b[4],
    fdur = Math.max(0, dMin - dSum);
  const F = R.fs,
    fs =
      two(main, { lo: F.lo, hi: F.hi, k1: F.k1, k2: F.k2 }) *
      Math.max(0, Math.min(1, (Math.min(b[5], pnum(F.shi, 140)) - pnum(F.slo, 90)) / Math.max(1, pnum(F.shi, 140) - pnum(F.slo, 90))));
  const D = R.dual,
    dualOk = dualMoves(p),
    dualRaw = pnum(D.k, 1) * Math.max(0, Math.min(Math.min(b[1], b[3]), pnum(D.hi, 120)) - pnum(D.lo, 90)),
    dual = dualOk ? dualRaw : 0;
  const pri0 = prioInfo(p),
    ov = String(p.prioOv ?? '').trim(),
    pri =
      ov === '' ? pri0 : { floor: Math.max(0, pnum(ov, 0)), src: pnum(ov, 0) ? '직접 지정' : '직접 지정 · 없음', kind: '예외', auto: pri0, ov: true },
    opp = Math.round(main * pnum(R.opp, 0.4)),
    s0 = abSock(p),
    sb = sockBonus(p).ab,
    s = s0 == null ? null : Math.max(0, +(s0 - sb).toFixed(2)),
    per = pnum(R.toStep, 45) * 2,
    perD = pnum(R.toDown, 25) * 2,
    toF = pnum(R.toFloor, 1);
  /* 11-22 망령 「프라이드 바꿔도 적용이 안 됨」: 직접 지정한 프라이드(at)면 그 계단 하나로만 셈 — 예전엔 늘 「담을 수 있는 가장 낮은 계단」으로 셈해서, 특성 TO 처럼 계단마다 달라지는 할증이 지정한 계단 기준으로 안 보였다 (B 지정인데 머리에 A · 남는 점수 45) */
  const all = prSteps().filter(x => !isEX(x));
  const pin = at && !subD ? all.find(x => x.lab === String(at).trim()) : null;
  const steps = pin ? [pin] : all.slice(0, subD ? 1 : 99);
  let last = null;
  for (const st of steps) {
    const fa = Math.max(0, Math.max(st.floor, b[1] < main ? opp : 0) - b[1]),
      fc = Math.max(0, Math.max(st.floor, b[3] < main ? opp : 0) - b[3]);
    const sf = Math.max(st.floor, pri.floor),
      fsp = Math.max(0, sf - b[5]);
    const to = s == null ? st.to : s;
    const toAdj =
      per * Math.max(0, to - st.to) -
      perD *
        Math.max(
          0,
          toF - Math.max(to, pnum(R.toMin, 0.5))
        ); /* 11-01 망령 「0특 끼면 종족치뻥이 너무 많다 — 0특은 0.5랑 감소치 같게」: 되팔기는 TO 0.5 까지만 (toMin) */ /* 10-27 망령: 1보다 내릴 때(되팔기)는 0.5당 25 (올릴 때 45 와 따로) */
    const ct = real + fa + fc + fsp + fdur + bulk + hp + fs - dual + toAdj,
      cap = stepCap(st, down);
    last = {
      real,
      b,
      fa,
      fc,
      fsp,
      sf,
      fdur,
      dMin,
      dSum,
      off: fa + fc + fsp + fdur,
      opp,
      bulk,
      hp,
      hpRaw,
      hpR,
      fs,
      dual,
      dualRaw,
      dualOk,
      pri,
      to,
      toRaw: s0,
      toBon: sb,
      toBase: st.to,
      toAdj,
      ct,
      step: st,
      cap,
      down,
      ok: ct <= cap + 1e-9
    };
    if (last.ok) return last;
  }
  return (
    last || {
      real,
      b,
      ct: real + fdur,
      fdur,
      dMin,
      dSum,
      step: null,
      cap: 0,
      down,
      ok: false,
      off: fdur,
      bulk: 0,
      hp: 0,
      hpRaw: 0,
      hpR: 0,
      fs: 0,
      dual: 0,
      toAdj: 0,
      pri,
      opp,
      fa: 0,
      fc: 0,
      fsp: 0,
      sf: 0
    }
  );
}
/* 올드 타입 */
function oldDbPride(p) {
  const r = idx.old && idx.old.get(p.name);
  const v = r ? String(r[17] ?? '').trim() : '';
  return v && prRow(v) ? v : '';
}
function oldCalc(p) {
  const R = PR(),
    real = baseTot(p),
    steps = prSteps(),
    L = R.oldLow || PRIDE_DEF.oldLow,
    Fr = R.friendly || PRIDE_DEF.friendly;
  const db = oldDbPride(p);
  if (db) return { real, t: real, lab: db, src: 'db' };
  const stepOf = t => {
    let st = null;
    for (const s of steps) if (!isEX(s) && t >= s.v) st = s;
    return st;
  };
  const cap = pnum(R.oldCap, 600);
  if (real > cap) {
    const ex = steps.find(isEX);
    return { real, t: real, lab: ex ? ex.lab : 'EX', src: 'cap' };
  }
  const st0 = stepOf(real),
    maxS = prStep(String(Fr.max || 'B'));
  const fName = String(Fr.name || '프렌들리 몬스터').replace(/[『』]/g, '');
  const fr = hasPotName(p, new RegExp(fName.replace(/\s+/g, '\\s*'))) && (!st0 || !maxS || st0.v <= maxS.v);
  const t = real - (fr ? pnum(Fr.d, 10) : 0);
  const st = stepOf(t);
  const prank = listOf(L.prank).includes(p.ability);
  if (!st) {
    const low = steps.find(s => !isEX(s));
    return prank
      ? { real, t, lab: low ? low.lab : 'C', src: 'prank', friendly: fr }
      : { real, t, lab: String(L.lab || 'D'), src: 'low', friendly: fr };
  }
  return { real, t, lab: st.lab, src: 'floor', friendly: fr };
}
/* 직접 지정한 프라이드면 그 계단으로 셈한 계산 (자동 · EX · 올드는 그대로) */
function customCalcP(p, t) {
  return customCalc(p, t, prideIsAuto(p) ? null : prideOf(p));
}
function prideAuto(p) {
  if (!baseTot(p)) return (prSteps()[0] || { lab: 'C' }).lab;
  if (isOld(p)) return oldCalc(p).lab;
  const c = customCalc(p);
  return c.step ? c.step.lab : 'C';
}
/* 10-26 망령: C+ · B+ 를 고르면 strip 이 + 를 지워 C · B 로 떨어지던 것 — 계단 이름 그대로 먼저 찾고, 없을 때만 예전처럼 +/- 를 뗀다 */
const prKey = v => {
  const s = String(v || '').trim();
  return prRow(s) ? s : strip(s);
};
function prideOf(p) {
  const v = prKey(p.pride);
  return prRow(v) ? v : prideAuto(p);
}
const prideIsAuto = p => !prRow(prKey(p.pride));
/* 화면용: 커스텀이면 계산 종족치 / 계단 기준 */
function planRange(p) {
  if (isOld(p) || !baseTot(p)) return null;
  const c = customCalcP(p);
  const st = prStep(prideOf(p)) || c.step;
  const v = stepCap(st, c.down);
  return st ? { ct: c.ct, v, lab: capLab(st, c.down), ok: c.ct <= v + 1e-9, down: c.down } : null;
}
/* 룰북: 계단의 통솔점, 통솔 C 이상이면 파트너는 1점 할인 */
/* 11-07 망령 「PT 에 대기 개념 — 벤치 체크 해 두면 통솔점 · 기술 할인점 · 【1/시】 범위에서 계산 안 시킨다」 · 「기술점도 빼」 · 「기술 할인점은 빼면 안 되겠다」: p.bench = 대기(벤치). 셈에서 빼는 곳은 prideCost(통솔점) · 【1/시】(autoUse once · 미사그 몫) · ptSockets(PT 기술점). 「기술 할인점」 · 분배레벨 · 전용은 그대로 센다 */
const onBench = p => !!(p && p.bench);
function prideCost(t, p, raw) {
  if (!raw && onBench(p)) return 0;
  if (awOf(t, p)) return 0;
  const r = prRow(prideOf(p));
  const c = r ? pnum(r[1], 0) : 0;
  return Math.max(0, c - ((p.partner || soloN(t) === 2) && (RV[strip(t.ranks['통솔'])] ?? -9) >= 0 ? 1 : 0));
} /* 2체는 모두 파트너 · 3체는 파트너만 */
const fmtN = x => String(Math.round(x * 100) / 100);
/* 11-06 룰북 「소지품 제약」: 공통 금지 · 역할별 금지 소지품 (역할 포텐셜 이름 그대로 — 룰북 표에 적힌 역할만) */
const ITEM_BAN_ALL = ['생명의구슬', '구애머리띠', '구애안경', '구애스카프', '돌격조끼'];
const ITEM_BAN_ROLE = {
  에이스: ['생명의구슬', '구애머리띠', '구애안경', '진화의휘석', '마제망토'],
  블로커: ['무화열매', '마제망토', '진화의휘석'],
  서포터: ['돌격조끼']
};
/* 같은 계열도 (망령 11-06 「같은 계열도 걸려」) — fx.js ROLE_FAM 과 같은 표. fx 를 아직 안 불렀으면 이 표로 */
const ITEM_BAN_FAM = {
  에이스: ['에이스', '서브 에이스', '링크 에이스', '킬링 에이스', '슈페리얼 에이스'],
  블로커: ['블로커', '하이 블로커', '타이트엔드'],
  서포터: ['서포터', '어시스트', '옵저버', '바운서', '커맨더']
};
function itemBanFams(r) {
  if (!r) return [];
  const k = r.replace(/\s/g, '');
  const F = window.OM_FX && window.OM_FX.roleFams ? window.OM_FX.roleFams(r) : [];
  const out = new Set([r, ...F]);
  for (const f in ITEM_BAN_FAM) if (ITEM_BAN_FAM[f].some(n => n.replace(/\s/g, '') === k) || k.endsWith(f)) out.add(f);
  return [...out].filter(f => ITEM_BAN_ROLE[f]);
}
function pokeChecks(t, p) {
  const out = [],
    R = PR(),
    pk = prideOf(p);
  const tot = baseTot(p);
  const w = (x, k) => out.push({ w: 1, t: x, k }),
    i = (x, k) => out.push({ w: 0, t: x, k });
  {
    const L = bigMvs(t, p);
    if (L.length) w(bigMvTxt(t, L), 'mv');
  }
  {
    const F = followWide(p);
    if (F) w(followWideTxt(F), 'mv');
  }
  {
    const L = [];
    for (let k = 0; k < (p.pots || []).length; k++) {
      const n = p.pots[k];
      if (!n || n === '-') continue;
      const e = String(potEffOf(p, k) || '');
      if (/전체기/.test(e) && WIDE_C4.test(e)) L.push(n);
    }
    if (L.length) w(`「전체기」를 「C : +4」 이상으로 만드는 포텐셜 (대원칙 7) · ${L.join(', ')}`, 'pot');
  } /* 11-03 */
  if (!isOld(p)) {
    const L = (p.moves || []).filter(m => m.name && mvOldOnly(idx.moves.get(m.name)));
    if (L.length) w(`『올드 타입』 전용 기술입니다 (이 포켓몬은 올드 타입 계열이 아님) · ${L.map(m => m.name).join(', ')}`, 'mv');
  }
  {
    const its = [p.item, ...(p.items2 || []).map(x => x && x.item)].filter(Boolean).map(x => String(x).trim());
    const r = String(roleOf(p) || '')
      .replace(/『|』/g, '')
      .trim();
    const gb = its.filter(n => ITEM_BAN_ALL.includes(n));
    if (gb.length) w(`금지 소지품 (공통 1) · ${gb.map(n => '「' + n + '」').join('')} — 포텐셜 등으로 풀린 경우만 예외`, 'item');
    for (const f of itemBanFams(r)) {
      const rb = its.filter(n => (ITEM_BAN_ROLE[f] || []).includes(n));
      if (rb.length)
        w(`『${f}』 금지 소지품 (역할별 제한${f !== r ? ` · 『${r}』 = ${f} 계열` : ''}) · ${rb.map(n => '「' + n + '」').join('')}`, 'item');
    }
  } /* 11-06 망령 「블로커 무화열매 · 마제망토, 에이스 마제망토 안 된다 — 낄 때 경고」 */
  /* 11-23 망령 「고유 「프라이드 : B인 아군을 1체 와일드에 임명할 수 있다」 · 「자신은 에이스를 임명할 수 없다」 자동화」: 트레이너 고유 글을 보고 역할 『와일드』 · 『에이스』 계열을 검사한다 */
  if (t) {
    const U = (t.unique || []).map(u => String((u && u.eff) || '')).join('\n');
    const r = String(roleOf(p) || '')
      .replace(/『|』/g, '')
      .trim();
    const PO = ['E', 'D', 'C', 'C+', 'B', 'B+', 'A', 'EX'];
    const rk = x =>
      PO.indexOf(
        String(x || '')
          .replace(/\s/g, '')
          .toUpperCase()
      );
    const pm = (pr, spec) => {
      const q = String(spec)
        .replace(/\s/g, '')
        .match(/^([A-E]\+?|EX)(이하|이상)?$/i);
      if (!q) return true;
      const a = rk(pr),
        c = rk(q[1]);
      if (a < 0) return false;
      return q[2] === '이하' ? a <= c : q[2] === '이상' ? a >= c : a === c;
    };
    const wq = U.match(/프라이드\s*[:：]\s*([A-Ea-e]\+?|EX)\s*((?:이하|이상)?)\s*인\s*아군을\s*(\d+)?\s*체?\s*와일드에\s*임명/);
    if (r === '와일드' && wq) {
      if (!pm(pk, wq[1] + wq[2]))
        w(`『와일드』 임명은 고유상 「프라이드 : ${wq[1]}${wq[2] ? ' ' + wq[2] : ''}」인 아군만 — 이 포켓몬은 프라이드 ${pk || '?'}`, 'pot');
      const n = +(wq[3] || 1);
      const cnt = (t.pokemon || []).filter(
        x =>
          x &&
          String(roleOf(x) || '')
            .replace(/『|』/g, '')
            .trim() === '와일드'
      ).length;
      if (cnt > n) w(`『와일드』 임명은 고유상 ${n}체까지 — 지금 ${cnt}체`, 'pot');
    }
    if (/자신은\s*에이스를\s*임명할\s*수\s*없다/.test(U) && /에이스/.test(r))
      w(`고유상 이 트레이너는 에이스를 임명할 수 없다 — 이 포켓몬 역할 『${r}』`, 'pot');
  }
  if (!tot) return out;
  const b = baseNums(p);
  if (t) for (const x of baseUp(t, p).miss || []) w(x, 'bu'); /* 10-27: 「X : R」로 만들기 조건이 안 맞음 */
  /* 10-26 망령: 『올드 타입』은 절대 하한도 따지지 않는다 (본가 종족치 그대로) */
  const low = isOld(p) ? [] : b.map((v, k) => [STATS[k], v]).filter(([, v]) => v < pnum(R.absMin, 31));
  if (low.length) w(`절대 하한 ${pnum(R.absMin, 31)} 미만: ${low.map(([n, v]) => n + ' ' + v).join(', ')}`);
  if (isOld(p)) {
    const o = oldCalc(p);
    i(
      `올드 타입 · 실제 합 ${tot}${o.friendly ? ` − 『프렌들리 몬스터』 ${pnum((R.friendly || {}).d, 10)} = ${o.t}` : ''} → ${o.src === 'db' ? 'DB 프라이드 칸' : o.src === 'cap' ? '상한 초과' : o.src === 'low' ? '최저 계단 미만' : o.src === 'prank' ? '짓궂은마음이라 최저 계단' : '버림'} ${o.lab}${prideIsAuto(p) ? '' : ` · 직접 지정 ${pk}`} · 통솔점 ${prideCost(t, p)}`
    );
    if (!prideIsAuto(p) && !ruleOff(t || trOfPoke(p), 'pride')) {
      const a = prStep(o.lab),
        m = prStep(pk);
      if (a && m && m.v < a.v) w(`직접 지정한 프라이드 ${pk}가 계산값 ${o.lab}보다 낮습니다`);
    }
    if (pk === 'EX') i('프라이드 EX · 본가 전설종이나 그에 준하는 스펙 자리입니다');
    if (p.pots.some(n => n && /포켓\s*파워/.test(n))) w('『포켓 파워』 속별은 금지입니다');
    return out;
  }
  const c = customCalcP(p, t);
  const parts = [`실제 합 ${c.real}`];
  if (c.off) parts.push(`하한 +${fmtN(c.off)}`);
  if (c.bulk) parts.push(`내구 +${fmtN(c.bulk)}`);
  if (c.hp) parts.push(`HP +${fmtN(c.hp)}`);
  if (c.fs) parts.push(`화력·스피드 +${fmtN(c.fs)}`);
  if (c.dual) parts.push(`쌍두 −${fmtN(c.dual)}`);
  if (c.toAdj) parts.push(`특성 TO ${c.to} ${c.toAdj > 0 ? '+' : '−'}${fmtN(Math.abs(c.toAdj))}`);
  i(
    `계산 종족치 ${fmtN(c.ct)} (${parts.join(' · ')}) → 프라이드 ${c.step ? c.step.lab : '-'}${c.ok ? ` (남는 점수 ${fmtN(c.cap - c.ct)})` : ''}${prideIsAuto(p) ? '' : ` · 직접 지정 ${pk}`} · 통솔점 ${prideCost(t, p)}`,
    'calc'
  );
  if (c.down && c.step)
    i(
      p.awaken === 'free'
        ? `통솔 D · 각성 (대가): 프라이드 ${c.step.lab}(대가 등급 그대로) · 종족치는 한 단계 아래 ${c.cap}까지`
        : `통솔 D · 『${DOWN_CLASS}』: 프라이드 ${c.step.lab}의 통솔점을 내고 종족치는 한 단계 아래 ${c.cap}까지`,
      'calc'
    );
  if (!c.ok && c.step && !ruleOff(t || trOfPoke(p), 'pride'))
    w(
      `계산 종족치 ${fmtN(c.ct)}가 커스텀 상한 ${c.step.lab}(${c.cap}${c.down ? ' · 통솔 D 한 단계 아래' : ''})를 ${fmtN(c.ct - c.cap)} 넘습니다 · 능력치를 덜거나 특성 소켓을 낮춰 주세요`
    );
  if (!prideIsAuto(p) && !ruleOff(t || trOfPoke(p), 'pride')) {
    const m = prStep(pk);
    if (m && !isEX(m) && stepCap(m, c.down) < c.ct - 1e-9)
      w(`직접 지정한 프라이드 ${pk}(${stepCap(m, c.down)})는 계산 종족치 ${fmtN(c.ct)}를 담지 못합니다`);
  }
  if (c.real < pnum(R.realMin, 400)) w(`실제 종족치 합 ${c.real} · ${pnum(R.realMin, 400)} 이상이어야 합니다`);
  const hint = [];
  if (c.fa) hint.push(`공격 ${b[1]} → ${b[1] + c.fa}`);
  if (c.fc) hint.push(`특공 ${b[3]} → ${b[3] + c.fc}`);
  if (c.fsp) hint.push(`스피드 ${b[5]} → ${c.sf}`);
  if (c.fdur) hint.push(`HP·방어·특방 합 ${c.dSum} → ${c.dMin}`);
  if (hint.length) i(`하한까지 계산: ${hint.join(', ')} (낮게 찍어도 돌려받는 점수는 없습니다)`, 'calc');
  if (c.pri.floor) i(`선공 하한 ${c.pri.floor}: ${c.pri.src} (${c.pri.kind})`, 'calc');
  if (c.dualRaw && !c.dualOk) i(`물리기·특수기를 각각 1개 이상 들면 쌍두 할인 −${fmtN(c.dualRaw)}`, 'calc');
  if (p.pots.some(n => n && /포켓\s*파워/.test(n))) w('『포켓 파워』 속별은 금지입니다');
  return out;
}
/* PT: 공격·특공이 둘 다 기준 미만인 커스텀 포켓몬은 1체까지 (올드 타입은 세지 않음) */
function ptChecks(t) {
  const th = pnum(PR().weakAtk, 60);
  const L = t.pokemon.filter(p => !isOld(p) && baseTot(p) && (+p.base[1] || 0) < th && (+p.base[3] || 0) < th);
  const out =
    L.length > 1
      ? [`공격·특공이 둘 다 ${th} 미만인 포켓몬이 ${L.length}체입니다 (${L.map(p => p.name || '이름 없음').join(', ')}) · PT에 1체까지`]
      : [];
  /* 11-04 망령 「앞으론 6 고정?」 → 「가」: 「기술 할인점」 보유가 템플릿 값(6체 6 · 1인 2체 2 …)과 다르면 경고만 — 일부러 다르게 준 NPC 는 그대로 둔다 */
  {
    const K = '「기술 할인점」';
    if (t.base && t.base[K] != null && t.base[K] !== '') {
      let d = null;
      try {
        const c = Object.assign({}, t, { base: Object.assign({}, t.base), unique: (t.unique || []).slice() });
        applyTpl(c);
        d = +c.base[K];
      } catch (e) {}
      if (d != null && isFinite(d) && +t.base[K] !== d)
        out.push(`${K} ${+t.base[K]} — 기본값은 ${d}입니다 (테이블·계산식 템플릿) · 일부러 다르게 준 거면 그대로 두세요`);
    }
  }
  /* 10-29 망령: 「통솔 : D」는 『올드 타입』 최대 1체 */
  const O = strip((t.ranks || {})['통솔'] || '') === DOWN_LEAD ? t.pokemon.filter(p => p.name && isOld(p)) : [];
  if (O.length > 1) out.push(`통솔 D는 『올드 타입』 계열을 PT에 1체까지 넣을 수 있습니다 · 지금 ${O.length}체 (${O.map(p => p.name).join(', ')})`);
  /* 11-03: 같은 소지품을 둘 이상이 들면(2 · 3번 칸 포함) 경고 · 잠긴(특제 미해금) 소지품 착용 경고 */
  {
    const who = new Map();
    for (const p of t.pokemon)
      for (const n of pokeItems(p)) {
        if (!who.has(n)) who.set(n, []);
        who.get(n).push(p.name || '이름 없음');
      }
    const dup = [...who].filter(([, L]) => L.length > 1);
    if (dup.length) out.push(`같은 소지품을 둘 이상이 들었습니다 · ${dup.map(([n, L]) => `${n} (${L.join(', ')})`).join(' / ')}`);
    /* 11-11 망령: 룰북 「PT 내에 【같은 TO】 소지품은 중복시킬 수 없다」 — 비고의 【TO (그룹, 그룹)】이 같은 다른 소지품을 둘 이상이 들면 경고 (같은 이름은 위 경고가 맡음) */
    {
      const tg = new Map();
      for (const p of t.pokemon)
        for (const n of pokeItems(p))
          for (const g of itemTO(n)) {
            if (!tg.has(g)) tg.set(g, []);
            tg.get(g).push([n, p.name || '이름 없음']);
          }
      const bad = [...tg].filter(([, L]) => new Set(L.map(x => x[0])).size > 1);
      if (bad.length)
        out.push(
          `같은 TO 소지품을 둘 이상이 들었습니다 · ${bad.map(([g, L]) => `【TO (${g})】 ${L.map(([n, w]) => w + ': ' + n).join(', ')}`).join(' / ')}`
        );
    }
    const lk = [];
    for (const p of t.pokemon)
      for (const n of pokeItems(p)) {
        const l = ilockOf(n);
        if (l && !l.open) lk.push(`${p.name || '이름 없음'}: ${n} (${l.place}${l.cond ? ' · ' + l.cond : ''})`);
      }
    if (lk.length) out.push(`아직 잠긴 특제 소지품을 들었습니다 · ${lk.join(' / ')}`);
  }
  return out;
}
const pokeItems = p => [p.item, ...(p.items2 || []).map(x => x && x.item)].filter(Boolean);
const itemTO = n => {
  const r = idx.items && idx.items.get(n);
  if (!r) return [];
  return (String(r[6] || '').match(/【TO \(([^)]+)\)】/g) || []).flatMap(x => x.slice(5, -2).split(/\s*,\s*/)).filter(Boolean);
}; /* 11-11: 소지품 비고의 TO 그룹 */
/* 「전체기 C+4」 꼴 (11-03: 「C : +4」 · 「C:+4」 띄어 쓴 꼴도) */
const WIDE_C4 = /C\s*:?\s*\+\s*([4-9])/;
/* 능력치 막대: 하한·할증·할인 구간 (0~200 눈금) */
/* 10-25 망령: 능력치 막대 표시 — 줄무늬 = 지금 계산에 더해지는(쌍두는 빠지는) 부분, 옅은 칸 = 그 구간이지만 지금은 영향 없음, 빨간 선 = 하한. 오른쪽 끝 작은 글씨 = 이 칸 때문에 붙는 값 */
function statMarks(p, i) {
  if (isOld(p) || !baseTot(p)) return '';
  const R = PR(),
    c = customCalcP(p),
    b = c.b,
    main = Math.max(b[1], b[3]),
    v = b[i];
  const X = x => Math.max(0, Math.min(100, x / 2));
  const seg = (l, r, cls, tip) => (r > l ? `<span class="zn ${cls}" style="left:${X(l)}%;width:${X(r) - X(l)}%" title="${esc(tip)}"></span>` : '');
  const zone = (lo, hi, cls, on, tip) => {
    hi = Math.min(hi, 200);
    if (hi <= lo) return '';
    const m = on ? Math.max(lo, Math.min(v, hi)) : lo;
    return seg(lo, m, cls + ' on', tip) + seg(m, hi, cls, tip);
  };
  const line = (x, tip) => `<span class="fl" style="left:${X(x)}%" title="${esc(tip)}"></span>`;
  const chips = [];
  let h = '';
  if (i === 0) {
    const o = R.hp,
      lo = pnum(o.lo, 95),
      hi = pnum(o.hi, 120),
      dl = pnum(o.dlo, 60),
      act = c.hpR > 0,
      on = act && v > lo,
      why = act ? ` × 내구 비율 ${fmtN(c.hpR)}` : ` · 지금은 방어·특방 평균 ${fmtN((b[2] + b[4]) / 2)}(${dl} 이하)라 0`;
    h +=
      zone(lo, hi, 'z1 hp', on, `HP 할증 · ${lo}~${hi} 구간 ×${o.k1}${why}`) +
      zone(hi, 200, 'z2 hp', act && v > hi, `HP 할증 · ${hi} 초과 ×${o.k2}${why}`);
    if (c.hp) chips.push(['hp', '+' + fmtN(c.hp)]);
  }
  if (i === 0 && c.fdur) chips.push(['off', '내구 하한 +' + fmtN(c.fdur)]);
  if (i === 2 || i === 4) {
    const o = R.bulk,
      lo = pnum(o.lo, 85),
      hi = pnum(o.hi, 105),
      low = Math.min(b[2], b[4]),
      isLow = v === low,
      j = i === 2 ? 4 : 2;
    const why = isLow ? '' : ` · 지금은 ${STATS[j]}(${b[j]})가 낮은 쪽이라 이 칸은 영향 없음`;
    h +=
      zone(lo, hi, 'z1 bulk', isLow && v > lo, `내구 할증 · 방어·특방 중 낮은 쪽 ${lo}~${hi} ×${o.k1}${why}`) +
      zone(hi, 200, 'z2 bulk', isLow && v > hi, `내구 할증 · 낮은 쪽 ${hi} 초과 ×${o.k2}${why}`);
    if (isLow && c.bulk && (i === 2 || b[2] !== b[4])) chips.push(['bulk', '+' + fmtN(c.bulk)]);
  }
  if (i === 1 || i === 3) {
    const isMain = v === main && main > 0;
    if (isMain) {
      const F = R.fs,
        lo = pnum(F.lo, 105),
        hi = pnum(F.hi, 120),
        on = c.fs > 0,
        why = on ? '' : ` · 지금은 스피드 ${b[5]}(${pnum(F.slo, 90)} 이하)라 0`;
      h +=
        zone(lo, hi, 'z1 fs', on && v > lo, `화력·스피드 할증 · 주력 공격 ${lo}~${hi} ×${F.k1} × 스피드 비율${why}`) +
        zone(hi, 200, 'z2 fs', on && v > hi, `화력·스피드 할증 · 주력 공격 ${hi} 초과 ×${F.k2} × 스피드 비율${why}`);
      if (c.fs && (i === 1 || b[1] !== b[3])) chips.push(['fs', '+' + fmtN(c.fs)]);
    } else {
      const D = R.dual,
        lo = pnum(D.lo, 90),
        hi = pnum(D.hi, 120);
      h += zone(
        lo,
        hi,
        'dl',
        c.dualOk && v > lo,
        `쌍두 할인 · 낮은 쪽 공격 ${lo}~${hi} ×${D.k} (빼 줌)${c.dualOk ? '' : ' · 물리기·특수기를 각각 1개 이상 들어야 받음'}`
      );
      if (c.dual) chips.push(['dl', '−' + fmtN(c.dual)]);
    }
    const fl = c.step && !isMain ? Math.max(c.step.floor, c.opp) : c.step ? c.step.floor : 0;
    if (fl && !isMain) h += line(fl, `하한 ${fl}${c.opp >= c.step.floor ? ` (주력 공격 ${main} × ${R.opp})` : ''} · 이보다 낮게 찍어도 ${fl}로 계산`);
    const lack = i === 1 ? c.fa : c.fc;
    if (lack) chips.push(['off', '하한 +' + fmtN(lack)]);
  }
  if (i === 5) {
    const F = R.fs,
      slo = pnum(F.slo, 90),
      shi = pnum(F.shi, 140);
    h += zone(
      slo,
      shi,
      'sp',
      c.fs > 0,
      `화력·스피드 할증의 스피드 비율 · ${slo}에서 0, ${shi}에서 1${c.fs > 0 ? '' : ' · 지금은 주력 공격이 낮아 0'}`
    );
    if (c.sf)
      h += line(
        c.sf,
        `하한 ${c.sf}${c.pri && c.pri.floor >= ((c.step || {}).floor || 0) ? ` (선공: ${c.pri.src})` : ''} · 이보다 낮게 찍어도 ${c.sf}로 계산`
      );
    if (c.fsp) chips.push(['off', '하한 +' + fmtN(c.fsp)]);
  }
  return h + (chips.length ? `<em class="zt">${chips.map(([k, t]) => `<span class="${k}">${esc(t)}</span>`).join('')}</em>` : '');
}

/* 10-25 망령: 능력치 칸에 커서를 올리면 그 칸에 걸린 규칙 · 선 · 지금 값을 보여 준다 */
function statTip(t, p, i) {
  const nm = STATS[i];
  if (!baseTot(p)) return nm;
  if (isOld(p)) return `${nm} · 『올드 타입』은 종족치를 제약하지 않음 (하한 · 할증 · 할인 없음, 실제 합을 버림한 계단)`;
  const R = PR(),
    c = customCalcP(p),
    b = c.b,
    v = b[i],
    main = Math.max(b[1], b[3]),
    F = c.step ? c.step.floor : 0,
    L = [`${nm} ${v}`],
    n = fmtN;
  const sur = (lo, hi, k1, k2) => `${lo}~${hi} 구간 초과분 ×${k1}, ${hi} 초과분 ×${k2}`;
  if (i === 0) {
    const o = R.hp;
    L.push(
      `HP 할증: HP 점수(${sur(pnum(o.lo, 95), pnum(o.hi, 120), o.k1, o.k2)}) × 내구 비율(방어·특방 평균 ${pnum(o.dlo, 60)}에서 0, ${pnum(o.dhi, 90)}에서 1)`,
      `→ 지금 HP 점수 ${n(c.hpRaw || 0)} × 방어·특방 평균 ${n((b[2] + b[4]) / 2)} 비율 ${n(c.hpR || 0)} = +${n(c.hp)}`,
      `HP·방어·특방 합 하한 ${c.dMin} — 하나하나 하한은 없지만 셋의 합이 이보다 낮으면 모자란 만큼 계산에 더함 · 지금 합 ${c.dSum}${c.fdur ? ` → 부족분 +${c.fdur}` : ''} (절대 하한 ${pnum(R.absMin, 31)})`
    );
  }
  if (i === 2 || i === 4) {
    const o = R.bulk,
      j = i === 2 ? 4 : 2,
      low = Math.min(b[2], b[4]);
    L.push(
      `내구 할증: 방어·특방 중 낮은 쪽 기준 ${sur(pnum(o.lo, 85), pnum(o.hi, 105), o.k1, o.k2)} → 지금 +${n(c.bulk)}`,
      v === low ? `지금 이 칸이 낮은 쪽(${low})` : `지금은 ${STATS[j]}(${b[j]})가 낮은 쪽이라 이 칸 값은 내구 할증에 안 쓰임`,
      `HP 할증의 내구 비율: 방어·특방 평균 ${pnum(R.hp.dlo, 60)}에서 0, ${pnum(R.hp.dhi, 90)}에서 1 → 지금 평균 ${n((b[2] + b[4]) / 2)} · 비율 ${n(c.hpR || 0)}${c.hpRaw ? ` (HP 점수 ${n(c.hpRaw)} → +${n(c.hp)})` : ''}`,
      `HP·방어·특방 합 하한 ${c.dMin} — 하나하나 하한은 없지만 셋의 합이 이보다 낮으면 모자란 만큼 계산에 더함 · 지금 합 ${c.dSum}${c.fdur ? ` → 부족분 +${c.fdur}` : ''} (절대 하한 ${pnum(R.absMin, 31)})`
    );
  }
  if (i === 1 || i === 3) {
    if (v === main && main > 0) {
      const o = R.fs,
        lo = pnum(o.lo, 105),
        hi = pnum(o.hi, 120),
        slo = pnum(o.slo, 90),
        shi = pnum(o.shi, 140),
        r = Math.max(0, Math.min(1, (Math.min(b[5], shi) - slo) / (shi - slo)));
      L.push(
        `주력 공격 · 하한 ${F} (계단 ${c.step ? c.step.lab : '-'} 최소종족치)`,
        `화력·스피드 할증: 화력 점수(${lo}~${hi} ×${o.k1}, ${hi} 초과 ×${o.k2}) × 스피드 비율(${slo}에서 0, ${shi}에서 1)`,
        `→ 지금 화력 점수 ${n(pnum(o.k1, 0.5) * Math.max(0, Math.min(v, hi) - lo) + pnum(o.k2, 1) * Math.max(0, v - hi))} × 스피드 ${b[5]} 비율 ${n(r)} = +${n(c.fs)}`
      );
    } else {
      const o = R.dual,
        fl = Math.max(F, c.opp);
      L.push(
        `하한 ${fl} (최소종족치 ${F}, 주력 공격 ${main} × ${R.opp} = ${c.opp} 중 높은 쪽) · 이보다 낮게 찍어도 하한 값으로 계산${(i === 1 ? c.fa : c.fc) ? ` → 부족분 +${i === 1 ? c.fa : c.fc}` : ''}`,
        `쌍두 할인: 낮은 쪽 공격 ${pnum(o.lo, 90)}~${pnum(o.hi, 120)} 구간 초과분 ×${o.k} 빼 줌 (물리기·특수기 각 1개 이상) → ${c.dualOk ? `지금 −${n(c.dual)}` : c.dualRaw ? `조건 미충족 (받으면 −${n(c.dualRaw)})` : '지금 0'}`
      );
    }
  }
  if (i === 5) {
    const o = R.fs,
      slo = pnum(o.slo, 90),
      shi = pnum(o.shi, 140);
    L.push(
      `하한 ${c.sf} (${c.pri && c.pri.floor > F ? `선공 하한 · ${c.pri.src}${c.pri.ov ? ' · 예외' : ''} (${c.pri.kind || '직접'})` : `계단 최소종족치`}) · 이보다 낮게 찍어도 하한 값으로 계산${c.fsp ? ` → 부족분 +${c.fsp}` : ''}`,
      `화력·스피드 할증의 스피드 비율: ${slo}에서 0, ${shi}에서 1 (${shi} 위로는 같음) → 지금 ${n(Math.max(0, Math.min(1, (Math.min(v, shi) - slo) / (shi - slo))))}`
    );
  }
  return L.join('\n');
}
/* 통솔점 사용 / 보유 */
function leadUM(t) {
  if (ruleOff(t, 'lead')) return null;
  const n = (ptItems().find(r => r[2] === 'pride') || [])[0];
  if (!n) return null;
  return { n, u: Math.round(t.pokemon.reduce((a, p) => a + prideCost(t, p), 0) * 100) / 100, m: +t.base[n] || 0 };
}
const prCls = lab => ({ '0.5': 's05', 'D': 's05', 'C': 'sc', 'C+': 'scp', 'B': 'sb', 'B+': 'sbp', 'A': 'sa', 'EX': 'sex' })[lab] || 'sc';
function leadBar(t) {
  const L = leadUM(t);
  if (!L) return '';
  const ms = t.pokemon;
  const tot = Math.max(L.m, L.u) || 1;
  return `<div class="ldrow"><span class="ldl">통솔점 <b class="num ${L.u > L.m ? 'warn' : ''}">${L.u}</b><span class="muted"> / ${L.m}</span></span><div class="ldbar ${L.u > L.m ? 'over' : ''}">${ms
    .map(p => {
      const c = prideCost(t, p);
      if (!c) return '';
      const lab = prideOf(p);
      return `<i class="${prCls(lab)}" style="width:${(c / tot) * 100}%" title="${esc((p.name || '(이름 없음)') + ' · ' + lab + ' · 통솔점 ' + c)}"><span><em class="nm">${esc(p.name || '?')} </em>${c}</span></i>`;
    })
    .join(
      ''
    )}${L.m > L.u ? `<i class="left" style="width:${((L.m - L.u) / tot) * 100}%" title="남은 통솔점 ${Math.round((L.m - L.u) * 100) / 100}"><span><em class="nm">남음 </em>${Math.round((L.m - L.u) * 100) / 100}</span></i>` : ''}${L.m && L.u > L.m ? `<em class="cap" style="left:${(L.m / tot) * 100}%"></em>` : ''}</div></div>`;
}

/* 능력치 칸 아래 「계산 종족치」 현황판 — 항목별 값 · 막대 · 선공 하한 예외 입력 */
function calcPanel(t, p, P) {
  if (!baseTot(p)) return '';
  const R = PR();
  if (isOld(p)) {
    const o = oldCalc(p);
    const st = prStep(o.lab);
    return `<div class="cpanel old"><div class="cph"><b>프라이드 계산</b><span class="kindb">올드 타입</span><span class="sp"></span><span class="cpr">${esc(prideOf(p))}</span><span class="small muted">통솔점 ${prideCost(t, p)}</span></div>
  <div class="cprow"><span class="cpc base">실제 합 <b>${o.real}</b></span>${o.friendly ? `<span class="cpc dl">『프렌들리 몬스터』 <b>−${pnum((R.friendly || {}).d, 10)}</b></span>` : ''}<span class="cpop">→</span><span class="cpc tot">${o.src === 'db' ? 'DB 프라이드 칸' : o.src === 'cap' ? '상한 초과' : o.src === 'low' ? '최저 계단 미만 · ' + esc((R.oldLow || {}).pt || '0.5') + '점' : o.src === 'prank' ? '짓궂은마음 · 최저 계단' : '버림'} <b>${esc(o.lab)}</b>${st && o.src === 'floor' ? ` <small>(${st.v} · 격차 ${o.t - st.v})</small>` : ''}</span></div>
  <p class="small muted" style="margin:6px 0 0">올드 타입은 하한·할증·할인을 계산하지 않습니다. 예외는 DB 관리 → 올드 타입 「프라이드」 칸으로 정합니다.</p></div>`;
  }
  const c = customCalcP(p, t);
  const st = prStep(prideOf(p)) || c.step;
  const cap = st ? stepCap(st, c.down) : c.ct;
  const items = [
    ['base', '실제 합', c.real, ''],
    [
      'off',
      '하한',
      c.off,
      [c.fa ? `공격 +${c.fa}` : '', c.fc ? `특공 +${c.fc}` : '', c.fsp ? `스피드 +${c.fsp}` : '', c.fdur ? `HP·방어·특방 +${c.fdur}` : '']
        .filter(Boolean)
        .join(' · ') || '없음'
    ],
    ['bulk', '내구', c.bulk, `방어·특방 중 낮은 쪽 ${Math.min(c.b[2], c.b[4])}`],
    [
      'hp',
      'HP',
      c.hp,
      `HP ${c.b[0]}${c.hpRaw ? ` · 점수 ${fmtN(c.hpRaw)} × 내구 비율 ${fmtN(c.hpR)} (방어·특방 평균 ${fmtN((c.b[2] + c.b[4]) / 2)})` : ''}`
    ],
    ['fs', '화력·스피드', c.fs, `주력 ${Math.max(c.b[1], c.b[3])} · 스피드 ${c.b[5]}`],
    [
      'dl',
      '쌍두',
      -c.dual,
      c.dualOk ? `낮은 쪽 ${Math.min(c.b[1], c.b[3])}` : c.dualRaw ? `물리·특수기 각 1개 필요 (−${fmtN(c.dualRaw)})` : '해당 없음'
    ],
    ['to', '특성 TO', c.toAdj, `TO ${c.to}${c.toBon ? ` (특성 ${c.toRaw} − 보너스 ${c.toBon})` : ''} / 기본 ${c.toBase}${tripleTypeNote(p)}`]
  ];
  const pos = items.filter(x => x[0] !== 'dl' && x[2] > 0);
  const W = Math.max(cap, c.ct, 1);
  const bar = pos.map(x => `<i class="${x[0]}" style="width:${(x[2] / W) * 100}%" title="${esc(x[1] + ' ' + fmtN(x[2]))}"></i>`).join('');
  const auto = c.pri.ov ? c.pri.auto : c.pri;
  const ov = String(p.prioOv ?? '');
  return `<div class="cpanel"><div class="cph"><b>계산 종족치</b><span class="sp"></span><span class="cpr ${c.ok ? '' : 'warn'}">${c.step ? esc(capLab(c.step, c.down)) : '-'}</span><span class="small muted">${c.ok ? `남는 점수 <b class="num">${fmtN(c.cap - c.ct)}</b>` : `<b class="warn">상한 초과 ${fmtN(c.ct - (c.cap || 0))}</b>`} · 통솔점 ${prideCost(t, p)}</span></div>
  <div class="cpbar" title="계산 종족치 ${fmtN(c.ct)} / ${cap}">${bar}<span class="cpcap" style="left:${Math.min(100, (cap / W) * 100)}%"></span></div>
  <div class="cpgrid">${items.map(([k, l, v, d]) => `<div class="cpc ${k} ${v ? '' : 'zero'}"><span>${l}</span><b class="num">${k === 'base' ? v : (v > 0 ? '+' : v < 0 ? '−' : '') + fmtN(Math.abs(v))}</b><small>${esc(d)}</small></div>`).join('')}<div class="cpc tot"><span>계산 종족치</span><b class="num">${fmtN(c.ct)}</b><small>${st ? `${esc(capLab(st, c.down))} 계단 ${cap}${c.down ? ' (통솔 D · 한 단계 아래)' : ''}` : ''}</small></div></div>
  <div class="cppri"><span class="small"><b>선공 하한</b> ${auto.floor ? `자동 ${auto.floor} · ${esc(auto.src)} (${esc(auto.kind)})` : '자동: 선공기 없음'}</span><label class="row small" style="gap:4px">예외<select data-p="${P}.prioOv" title="자동 판정이 맞지 않을 때 이 포켓몬만 직접 정합니다"><option value="" ${ov === '' ? 'selected' : ''}>자동</option><option value="0" ${ov === '0' ? 'selected' : ''}>없음 (하한 안 올림)</option>${[
    ...new Set([...(R.prio.rows || []).flatMap(r => r.slice(1)), ov].filter(x => x !== '' && x !== '0' && !isNaN(+x)).map(Number))
  ]
    .sort((a, b) => a - b)
    .map(v => `<option value="${v}" ${ov === String(v) ? 'selected' : ''}>${v}</option>`)
    .join('')}</select></label>${c.pri.ov ? '<span class="kindb">예외 적용 중</span>' : ''}</div></div>`;
}
/* 테이블·계산식 탭 · 종족치 · 프라이드 규칙 (2026-10-25 개편) */
function prideRulePanel() {
  const R = PR();
  const f = (path, v, w, ph) =>
    `<input data-p="db.pride.${path}" value="${esc(v ?? '')}" style="width:${w || '56px'}" ${ph ? `placeholder="${esc(ph)}"` : ''} inputmode="decimal">`;
  const L = (t, path, v, w, note) =>
    `<label class="row small" style="gap:4px">${t}${f(path, v, w)}${note ? `<span class="faint">${note}</span>` : ''}</label>`;
  const grp = (t, o, key, extra) =>
    `<div class="prg"><b>${t}</b>${L('시작', key + '.lo', o.lo)}${L('경계', key + '.hi', o.hi)}${L('시작~경계 ×', key + '.k1', o.k1)}${L('경계 위 ×', key + '.k2', o.k2)}${extra || ''}</div>`;
  return `<div class="panel" style="grid-column:1/-1"><h3>종족치 · 프라이드 규칙 · 룰북 「포켓몬 제작」<span class="sp"></span><button class="btn sm" data-tact="prRowAdd">+ 계단</button><button class="btn sm" data-tact="prReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 8px">포켓몬 프라이드를 「자동」으로 두면 커스텀은 <b>계산 종족치</b>(실제 합 + 하한분 + 내구·HP·화력·스피드 할증 − 쌍두 할인 + 특성 TO 조정)를 담을 수 있는 가장 낮은 계단, 올드 타입은 실제 합을 버림한 계단이 됩니다. 여기 숫자를 바꾸면 모든 시트의 계산 · 막대 표시 · 경고 · 통솔점 자동 소모가 바로 따라갑니다. EX 계단은 자동으로 고르지 않고 직접 지정할 때만 씁니다.</p>
  <div class="tw"><table><tr><th>계단</th><th class="n">통솔점</th><th class="n">종족치 합</th><th class="n">최소종족치 (하한)</th><th class="n">기본 특성 TO</th><th>비고</th><th></th></tr>${R.rows.map((r, i) => `<tr>${[0, 1, 2, 3, 4, 5].map(j => `<td${j && j < 5 ? ' class="n"' : ''}><input data-p="db.pride.rows.${i}.${j}" value="${esc(r[j] ?? '')}" style="width:${j === 0 ? '52px' : j === 5 ? '100%' : '64px'}" ${j && j < 5 ? 'inputmode="decimal"' : ''}></td>`).join('')}<td><button class="btn sm ghost danger" data-tact="prRowDel" data-i="${i}" aria-label="계단 삭제">✕</button></td></tr>`).join('')}</table></div>
  <div class="prgrid">
   <div class="prg"><b>공통</b>${L('절대 하한', 'absMin', R.absMin)}${L('실제 합 하한', 'realMin', R.realMin)}${L('HP·방어·특방 합 하한', 'durMin', R.durMin ?? PRIDE_DEF.durMin)}${L('반대쪽 공격 하한 = 주력 ×', 'opp', R.opp)}${L('특성 TO 0.5 올릴 때', 'toStep', R.toStep, '', '점')}${L('기준보다 0.5 내릴 때', 'toDown', R.toDown ?? PRIDE_DEF.toDown, '', '점')}${L('되팔기 기준 TO', 'toFloor', R.toFloor)}${L('되팔기 최저 TO (0특 = 이 값)', 'toMin', R.toMin ?? PRIDE_DEF.toMin)}${L('PT 1체 제한: 공·특공 둘 다 미만', 'weakAtk', R.weakAtk)}</div>
   ${grp('내구 할증 · 방어·특방 중 낮은 쪽', R.bulk, 'bulk')}
   ${grp('HP 할증 · HP 점수 × 내구 비율', R.hp, 'hp', `${L('내구 비율 0 (방어·특방 평균)', 'hp.dlo', R.hp.dlo ?? PRIDE_DEF.hp.dlo)}${L('내구 비율 1', 'hp.dhi', R.hp.dhi ?? PRIDE_DEF.hp.dhi)}`)}
   ${grp('화력·스피드 할증 · 화력 점수', R.fs, 'fs', `${L('스피드 비율 0', 'fs.slo', R.fs.slo)}${L('스피드 비율 1', 'fs.shi', R.fs.shi)}`)}
   <div class="prg"><b>쌍두 할인 · 공·특공 중 낮은 쪽</b>${L('시작', 'dual.lo', R.dual.lo)}${L('끝', 'dual.hi', R.dual.hi)}${L('×', 'dual.k', R.dual.k)}<span class="small faint">물리기·특수기 각 1개 이상</span></div>
   <div class="prg"><b>올드 타입</b>${L('최저 계단 미만 통솔점', 'oldLow.pt', R.oldLow.pt)}${L('그 표시', 'oldLow.lab', R.oldLow.lab)}${L('그 계단 종족치 (통솔 D 현대종의 C)', 'oldLow.v', R.oldLow.v ?? '455')}${L('제외 특성 (쉼표)', 'oldLow.prank', R.oldLow.prank, '140px')}${L('A 상한 (넘으면 EX)', 'oldCap', R.oldCap)}${L('『프렌들리』 이름', 'friendly.name', R.friendly.name, '120px')}${L('합 −', 'friendly.d', R.friendly.d)}${L('적용 최대 계단', 'friendly.max', R.friendly.max)}</div>
  </div>
  <div class="prg" style="margin-top:10px"><b>선공 하한 · 선공기가 있으면 스피드 하한을 이 값으로</b>
   <div class="tw" style="margin:6px 0"><table><tr><th>사용 조건</th><th class="n">약 (위력 미만)</th><th class="n">강 (위력 이상 · +1)</th><th class="n">초 (위력 이상 · +2 이상)</th></tr>${(R.prio.rows || []).map((r, i) => `<tr><td><input data-p="db.pride.prio.rows.${i}.0" value="${esc(r[0])}" style="width:80px"></td>${[1, 2, 3].map(j => `<td class="n"><input data-p="db.pride.prio.rows.${i}.${j}" value="${esc(r[j] ?? '')}" style="width:56px" inputmode="decimal"></td>`).join('')}</tr>`).join('')}</table></div>
   <div class="row" style="gap:14px;flex-wrap:wrap">${L('강·초 기준 위력', 'prio.pow', R.prio.pow)}<label class="row small" style="gap:4px;flex:1;min-width:260px">선공 특성 (이름:하한, 쉼표)<input data-p="db.pride.prio.abil" value="${esc(R.prio.abil || '')}" style="flex:1"></label><label class="row small" style="gap:4px;flex:1;min-width:260px" title="위력 · 우선도로 고르는 칸 대신 적은 칸(약 · 강 · 초)이나 숫자를 쓴다">선공 기술 따로 (이름:약·강·초 또는 숫자, 쉼표)<input data-p="db.pride.prio.moves" value="${esc(R.prio.moves ?? PRIDE_DEF.prio.moves)}" style="flex:1"></label></div>
   <p class="small muted" style="margin:6px 0 0">기술 DB의 우선도가 1 이상인 기술(자신·자기 진영 대상 제외)을 자동으로 읽습니다. 우선도에 「~」가 있거나 설명에 「실패」가 있으면 조건부로 봅니다. 포텐셜 효과에 「우선도 : +N」이 있으면 강 칸(【N/시】면 조건부). 맞지 않는 포켓몬은 시트의 「계산 종족치」 칸에서 예외로 바꿉니다.</p></div></div>`;
}
/* 메인: 자질을 C에서 한 단계 올릴 때마다 1점 */
const rankSteps = t => QUAL.reduce((a, q) => a + Math.max(0, RV[strip(t.ranks[q])] ?? 0), 0);
/* 10-30 망령 「2점 상승에 덤프하면 +1」: 「D」 이하로 내린 자질 하나마다 메인(자동 소모 rank 항목) 보유 +1 */
const rankDump = t => QUAL.filter(q => (RV[strip(t.ranks[q])] ?? 0) < 0).length;
const ptHave = (t, n, a) =>
  (+t.base[n] || 0) + (a === 'rank' ? rankDump(t) : 0) + (a === 'dist' ? distExtra(t) : 0); /* 11-22 분배레벨 조정 · 【준비】 「분배 레벨 : ±N」 */
const discUsed = t => t.pokemon.reduce((a, p) => a + p.moves.filter(m => m.name && m.half).length, 0); /* 11-07 망령 「기술 할인점은 대기도 센다」 */
function ptMaxDef(t) {
  if (isMisag(t)) {
    const r = sockRow(t.ranks['육성']);
    return r ? Math.round(((+r[4] || 0) - misagGmCap(t)) * 100) / 100 : 0;
  }
  if (soloN(t) === 3) {
    const r = sockRow(t.ranks['육성']);
    return r ? s3num((+r[4] || 0) * (+(RULES().solo3 || SOLO3_DEF).ratio || 0.5), 'ptUnit') : 0;
  }
  if (t.solo) {
    const v = (S.db.soloSock || {})[strip(t.ranks['육성'])];
    if (v != null && v !== '') return +v;
  }
  const r = sockRow(t.ranks['육성']);
  return r ? +r[4] : 0;
}
const nz = v => v !== '' && v != null && !isNaN(+v);
function ptMax(t) {
  if (nz(t.ptMax)) return +t.ptMax;
  return ptMaxDef(t);
}
/* 트레이너 포인트 항목: [이름, 기본값, 자동 소모 방식] — 테이블·계산식 탭에서 고친다 */
const PTI_DEF = [
  ['메인', '2', 'rank'],
  ['통솔점', '6', 'pride'],
  ['「기술 할인점」', '6', 'disc'],
  ['【1/시】', '3', 'once'],
  ['분배레벨', '10', 'dist']
];
function ptiMigrate(db) {
  if ((db.ptiV || 0) < 1) {
    for (const r of db.ptItems || []) if (r[0] === '【1/시】' && !r[2]) r[2] = 'once';
    db.ptiV = 1;
  }
  /* 10-25 망령: 통솔점은 기본적으로 포켓몬 프라이드에서 자동 계산 */
  if ((db.ptiV || 0) < 2) {
    db.ptItems = db.ptItems || clone(PTI_DEF);
    if (!db.ptItems.some(r => r[2] === 'pride')) {
      const r = db.ptItems.find(r => /통솔/.test(r[0] || ''));
      if (r) r[2] = 'pride';
      else db.ptItems.splice(1, 0, ['통솔점', '6', 'pride']);
    }
    db.ptiV = 2;
  }
  /* 10-30 망령 「메인 2점 + 덤프 1점」: 메인 기본 4 → 2 (예전 기본값일 때만) */
  if ((db.ptiV || 0) < 3) {
    for (const r of db.ptItems || []) if (r[2] === 'rank' && String(r[1]) === '4') r[1] = '2';
    db.ptiV = 3;
  }
}
const PTI_AUTO = {
  '': '없음',
  rank: '자질 투자 (C에서 한 단계당 1 · 덤프 1개당 보유 +1)',
  pride: '포켓몬 프라이드 (계단별 통솔점, 파트너 −1)',
  disc: '기술 「할인」 체크 수',
  dist: '포켓몬 분배 레벨 합',
  once: '포켓몬 【1/시】 포텐셜 수 (종족 · 속별만 — 범용 · 전술 · 전용 등 제외)'
};
const ptItems = () => (S.db && S.db.ptItems) || PTI_DEF;
function autoUse(t, a) {
  if (a === 'rank') return rankSteps(t);
  if (a === 'pride') return t.pokemon.reduce((x, p) => x + prideCost(t, p), 0);
  if (a === 'disc') return discUsed(t);
  if (a === 'dist')
    return isMisag(t)
      ? t.pokemon.reduce((x, p) => x + (Math.round(+p.dist) || 0), 0) + misagDistPen(t)
      : t.pokemon.reduce((x, p) => x + Math.max(0, +p.dist || 0), 0);
  if (a === 'once') return t.pokemon.reduce((x, p) => x + (onBench(p) ? 0 : onceCount(p)), 0);
  return 0;
}
/* 11-04 22:15 망령 「1/시 갯수를 세는건 종족/속별만. 범용 포텐이나 뭐 이런건 제외」: 【1/시】 셈은 종류가 「종족」 · 「속별」인 포텐셜만 (종류가 비면 칸 자리 — 종족①~④ · 속별) */
const onceSlot = (p, i) => {
  const k = potKindOf(p, i);
  if (k) {
    const g = potGroup(k);
    return g === '종족' || g === '속별';
  }
  return i >= 4 && i <= 8;
};
const onceCount = p => p.pots.reduce((n, name, i) => n + (name && onceSlot(p, i) && /【1\s*\/\s*시】/.test(potEffOf(p, i) || '') ? 1 : 0), 0);
function pointUse(t) {
  const u = {};
  for (const [n] of ptItems()) u[n] = 0;
  for (const n of t.pts) {
    const r = idx.points.get(n);
    if (r) {
      const k = r[3] === '-' || !(r[3] in u) ? (ptItems()[0] || ['메인'])[0] : r[3];
      u[k] = (u[k] || 0) + (+r[6] || 0);
    }
  }
  for (const k in t.extra) if (k in u) u[k] += +t.extra[k] || 0;
  for (const [n, , a] of ptItems()) u[n] += autoUse(t, a);
  return u;
}
const RV = { E: -2, D: -1, C: 0, B: 1, A: 2, AA: 3, AAA: 4, S: 5 };
/* 11-04 20:52 망령 「노트랑 제작기에서 소지품 소켓 보여주고 어느 정도 임의로 추가/변경 · PT 서머리에」: PT 소지품 소켓 = 소지품 DB 소켓 합(오리지널은 시트 소켓) / 「지시」 랭크 상한
   (룰북 D 7 · C 9 · B 10 · A 11 · AA 12 · 1인 기준 2체 2.5~4.5 · 3체 3.5~6 — 오레마스 시트 탭과 같은 표) + 트레이너마다 조정(t.isockAdj, ± · 사유 t.isockNote — 보상 · 시나리오 등) */
const ISOCK_CAP = { D: 7, C: 9, B: 10, A: 11, AA: 12 },
  ISOCK_CAP1 = { D: 2.5, C: 3, B: 3.5, A: 4, AA: 4.5 },
  ISOCK_CAP3 = { D: 3.5, C: 4.5, B: 5, A: 5.5, AA: 6 };
/* 11-11 망령 「소지품 소켓은 바 하나에 2체 / 3체 / 6체 기준을 각자 보여줘야겠네」: 미사그 — 2체 = 각성체 2, 3체 = 각성체 2 + 서브, 6체 = 전부. 상한은 지시 랭크 표(1인 2체 · 3체 · 6체) + 조정 */
function isockOfList(L) {
  let u = 0;
  for (const p of L)
    for (const x of [p, ...(p.items2 || [])]) {
      if (!x || !x.item) continue;
      const r = itemRow(x);
      const v = parseFloat(r ? r[5] : '');
      if (isFinite(v)) u += v;
    }
  return Math.round(u * 10) / 10;
}
function isockTri(t, K) {
  const rk = K.rk,
    adj = K.adj || 0;
  const A = awList(t),
    Sb = subOf(t).slice(0, subMax(t));
  /* 서브 2체(통솔 A 이상)면 3+3 에는 1체만 — 소켓이 더 큰 쪽으로 셈 */
  const sb3 = Sb.length ? Sb.map(s => [s, isockOfList([...A, s])]).sort((x, y) => y[1] - x[1])[0] : null;
  const cap = T => (T[rk] != null ? Math.round((T[rk] + adj) * 10) / 10 : null);
  const rows = [
    ['2체', '각성체 2', isockOfList(A), cap(ISOCK_CAP1)],
    [
      '3체',
      sb3 ? '각성체 2 + 서브 ' + (sb3[0].name || '') + (Sb.length > 1 ? ' (서브 2체 중 소켓이 큰 쪽)' : '') : '서브를 고르면 셈',
      sb3 ? sb3[1] : null,
      cap(ISOCK_CAP3)
    ],
    ['6체', '전부', K.u, cap(ISOCK_CAP)]
  ];
  return `<div class="row small" style="gap:10px;flex-wrap:wrap;margin-top:6px">${rows
    .map(([n, d, u, c]) => {
      const ov = u != null && c != null && u > c + 1e-9;
      return `<span class="row" style="gap:5px;min-width:150px;flex:1" title="${esc(d)}"><b>${n}</b><span class="num ${ov ? 'warn' : ''}">${u == null ? '—' : u}</span><span class="muted">/ ${c == null ? '—' : c}</span><span class="meter ${ov ? 'over' : ''}" style="flex:1;min-width:50px;height:6px"><i style="width:${u != null && c ? Math.min(100, (u / c) * 100) : 0}%"></i></span></span>`;
    })
    .join('')}</div>`;
}
function itemSockMk(t) {
  let used = 0,
    unk = 0;
  const L = [];
  for (const p of t.pokemon || [])
    for (const x of [p, ...(p.items2 || [])]) {
      if (!x || !x.item) continue;
      const r = itemRow(x);
      const v = parseFloat(r ? r[5] : '');
      if (isFinite(v)) used += v;
      else unk++;
      L.push(`${p.name || '?'}: ${x.item} ${isFinite(v) ? v : '?'}`);
    }
  used = Math.round(used * 10) / 10;
  const rk = strip((t.ranks || {})['지시']);
  const sn = soloN(t);
  const cap0 = (sn === 3 ? ISOCK_CAP3 : sn ? ISOCK_CAP1 : ISOCK_CAP)[rk] ?? null;
  const adj = Math.round((+t.isockAdj || 0) * 10) / 10;
  const cap = cap0 != null ? Math.round((cap0 + adj) * 10) / 10 : null;
  return { u: used, cap, cap0, adj, note: String(t.isockNote || ''), unk, list: L, rk, sn };
}
/* 10-29 망령: 세션 노트 대학 시트 「PT 서머리」용 사본 — 기본 요소마다 보유 · 사용 · 자동 소모 종류, 포켓몬마다 프라이드 · 통솔점 · 레벨 · 분배 · 할인 · 【1/시】 · 기술 소켓, PT 기술점 */
function ptSnap(t) {
  const use = pointUse(t);
  const items = ptItems().map(([n, , a]) => ({ n, max: ptHave(t, n, a), use: Math.round((use[n] || 0) * 100) / 100, auto: a || '' }));
  const mons = {};
  for (const p of t.pokemon) {
    const c = moveCap(t, p);
    mons[p.id] = {
      pride: prideOf(p) || '',
      cost: prideCost(t, p, true),
      bench: onBench(p) || undefined,
      lv: lv(t, p),
      dist: Math.round(+p.dist) || 0,
      disc: p.moves.filter(m => m.name && m.half).length,
      once: onceCount(p),
      excl: exclAll(p).length,
      sock: c.mode === 'count' ? c.pt : c.used,
      sockCap: c.cap ?? null,
      aw: awOf(t, p) || ''
    };
  }
  return Object.assign(
    {
      items,
      mons,
      rank: rankSteps(t),
      sock: { u: ptSockets(t), m: ptMax(t) },
      isock: (() => {
        try {
          const k = itemSockMk(t);
          return { u: k.u, cap: k.cap, cap0: k.cap0, adj: k.adj, note: k.note, unk: k.unk, list: k.list };
        } catch (e) {
          return null;
        }
      })(),
      misagDist: isMisag(t) ? misagDistPen(t) : 0,
      excl: exclSnap(t)
    },
    isMisag(t) ? { sockAw: { u: ptSockets(t, true), m: misagGmCap(t) } } : {},
    isMong(t) ? { rule: 'mong', off: RULE_OFF.mong.slice(), gye: mongGye(t) } : {}
  );
}
/* 11-05 망령 「PT 서머리에 전용 갯수도」: 전용 포텐셜 개수 / 능력 표 상한 (각성체 대가 −n). 미사그는 PL 4체 몫(상시 자유 −n)과 각성체 몫(1체에 awExcl개 · 능력 D 는 1체만)을 따로 */
const awExclCap = t => mnum('awExcl') * (['AA', 'AAA', 'S'].includes(strip((t.ranks || {})['능력'] || '')) ? 2 : 1);
function exclSnap(t) {
  const xp = misagExclPen(t);
  if (isMisag(t)) {
    const A = awList(t),
      PL = t.pokemon.filter(p => !awOf(t, p));
    const XC = misagExclCaps(t);
    return {
      u: PL.reduce((a, p) => a + exclAll(p).length, 0),
      m: XC.pl,
      aw: { u: A.reduce((a, p) => a + exclAll(p).length, 0), m: A.length ? XC.aw : 0 }
    };
  }
  /* 11-05 19:44 망령 「각성체는 2개가 기본 · 능력 AA 만 4」 */ const L = abilLimits(t.ranks['능력'], t.solo);
  return { u: t.pokemon.reduce((a, p) => a + exclAll(p).length, 0), m: Math.max(0, (+L.x || 0) - xp) };
} /* 11-01 망령: 노트 서머리가 각성체 2체 몫 기술점을 따로 */
/* 룰 상수 (테이블·계산식 탭 「룰 상수」에서 고친다 · 공유 설정 meta/set.rules 와 백업에 들어간다)
   abil 행: [능력 랭크, 고유 칸 수, 고유 표시, 전용 개수, 전용 설명, 1인 전용 개수, 1인 전용 설명] — 룰북 「능력」 · 「1인 기준 (2체)」 */
const ABIL_DEF = [
  ['D', '1', '1', '0', '0', '0', '0'],
  ['C', '1', '1', '2', '2 (템플릿 전용만 · 상시 1)', '1', '1 (템플릿 전용만 · 상시 1)'],
  ['B-', '2', '2 (상시1+단발1)', '3', '3 (커스텀 1 · 상시 1)', '1', '1 (커스텀 1 · 상시 1)'],
  ['B', '2', '2', '4', '2 (템플릿만) 또는 4 (커스텀 2 · 상시 2)', '2', 'a) 1 (템플릿만 · 상시 1) 또는 b) 2 (커스텀 1 · 상시 1)'],
  ['A', '2', '2 (상시2)', '6', '6 (상시 3)', '2', '2 (상시 1)'],
  ['AA', '3', '3 (상시2+단발1)', '8', '8 (상시 4)', '3', '3 (상시 2)'],
  ['AAA', '3', '3 (상시2+단발1)', '10', '10 (1체에게 2개까지 부여 가능)', '4', '4 (1체에게 2개까지 부여 가능)']
];
/* invest: 자질 투자 규칙 — 투자 횟수 · D 조정 · 금지 조합 */
const INVEST_DEF = { allow: '2', allowD: '3', dMax: '1', dPair: '육성+통솔', dPairMax: '2', banPair: '육성+능력', banAA: '육성,통솔' };
/* soloOrd: 1인 기준(2체)에서 고르는 지시 수 — ORDER(4식) o 개 · COMMAND(6령) c 개 (10-26 망령) */
const SOLO_ORD_DEF = { o: '1', c: '2' };
/* solo3: 1인 기준 (3체) — 6체 기준 자원 × ratio (10-27 망령: 「6체 메리트의 절반」). 템플릿 항목은 unit 단위로 round(올림 ceil · 반올림 round · 내림 floor),
   PT 기술점 · 소지품 소켓처럼 0.5 단위인 것은 ptUnit. keep='1' 이면 2체 값이 6체 값과 같은 항목(메인 등)은 그대로. 파트너 수 partner · 지시 고르기 o · c */
const SOLO3_DEF = { ratio: '0.5', unit: '1', round: 'ceil', ptUnit: '0.5', keep: '1', partner: '1', o: '2', c: '3' };
function soloN(t) {
  const v = t && t.solo;
  return v === 3 || v === '3' ? 3 : v ? 2 : 0;
}
function s3num(x, unitKey) {
  const R = RULES().solo3 || SOLO3_DEF;
  const u = +R[unitKey || 'unit'] || +SOLO3_DEF[unitKey || 'unit'] || 1;
  const f = R.round === 'floor' ? Math.floor : R.round === 'round' ? Math.round : Math.ceil;
  return Math.round(f(x / u - 1e-9 * (R.round === 'ceil' ? 1 : 0)) * u * 1000) / 1000;
}
function s3val(v6, v1, unitKey) {
  const R = RULES().solo3 || SOLO3_DEF;
  if (R.keep === '1' && v1 != null && v1 !== '' && +v1 === +v6) return +v6;
  return s3num((+v6 || 0) * (+R.ratio || 0.5), unitKey);
}
/* ── 조각 03_misag.js — 미사그 대학(4+2) 규칙 ── */
/* ---------- 미사그 대학 (4+2) · 10-28 망령 ----------
   PL 4체 + 각성체 2체(GM 제작). 각성체는 통솔점을 쓰지 않고, 각성 (대가) 1체의 프라이드 등급만큼 PL 쪽이 대가를 치른다(A는 B를 포함).
   숫자는 전부 테이블·계산식 「미사그 대학」(공유 설정 meta/set.rules.misag). 트레이너 t.misag · t.misagPen, 포켓몬 p.awaken('free' | 'c').
   items 행: [이름, 등급(B·A), 설명, 대상(type 타입 · role 역할 · 빈칸)] — 통솔 대가에서 GM이 등급마다 하나씩 고른다 */
const MISAG_CATS = ['지시', '육성', '통솔', '능력'];
const MISAG_ITEMS_DEF = [
  ['B-1', 'B', 'PT에 특정 타입을 3체 이상 필수.', 'type'],
  ['B-2', 'B', 'PT의 역할 중 1개(GM 지정)가 발동하지 않는다.', 'role'],
  [
    'A-1',
    'A',
    '턴 종료 시 자신 이외의 아군 중 특정 타입이 한 체도 없으면 다음 턴 자신은 행동 불능(교대는 가능)이 되고, 그 턴 동안 자신의 포텐셜도 발동하지 않는다 — 특성 : 게으름 꼴. (6체: 필드 위 아군 중 특정 타입 · 2체 기준: 타입을 세지 않고, 필드 위에 자신 이외의 아군이 없거나 자신의 타입이 바뀌어 있으면)',
    'type'
  ],
  ['A-2', 'A', '이 각성체가 필드 위에 나와 있지 않으면 아군의 역할이 전부 무효가 된다.', '']
];
const MISAG_DEF = {
  subRatio: '1/4',
  subRound: 'floor',
  free: '1',
  fixC: '1',
  cmdItems: '통솔점',
  cmdRatio: '4/6',
  cmdUnit: '0.5',
  cmdRound: 'floor',
  distCap: '10',
  grade: 'C:-, C+:-, B:B, B+:B, A:A, EX:EX',
  ordB: '2',
  ordA: '1',
  distB: '10',
  distA: '20',
  typeN: '3',
  exclB: '1',
  uqA: '0.5',
  exclA: '2',
  uqOn: '1',
  uqOnce: '0.5',
  awExcl: '2',
  plCut: 'C:1, B-:1, B:1, A:2, AA:2, AAA:2',
  g3: 'D:2:0, C:3:0, B:3:2, A:3:4',
  twoB1: '1',
  twoRole: '1',
  subPr: 'D:D, C:C, B:B, A:B+, AA:B+',
  items: MISAG_ITEMS_DEF
}; /* 10-30 망령: g3 = 3계제권 「육성:각성체 1체당 계제·속별 개수:PL 4체 중 3개 습득 개체 수」, twoB1 · twoRole = 각성체 2체 몫 검사 켜기 */
const isMisag = t => !!(t && t.misag);
/* 10-28 망령: 「미사그 캠퍼스」 폴더(rule:'misag') — 그 안(하위 폴더 포함)에 넣은 트레이너는 미사그 대학 (4+2) 규칙이 저절로 켜진다.
   폴더가 켠 건 t.misagF 로 표시해 두고, 폴더 밖으로 꺼내면 6체 기준으로 돌려 놓는다. 캠퍼스 폴더는 고정 id 라 여러 브라우저가 만들어도 하나 */
const MISAG_FID = 'misag-campus';
/* 11-26 폴더 규칙(f.rule)을 한 곳에: 그 폴더(하위 폴더 포함)에 넣은 트레이너에게 걸린다 — 가장 가까운 윗 폴더의 규칙 하나. 새 규칙은 F_RULE 에 한 줄 + 아래 is○○ 하나.
   misag = 미사그 대학 (4+2) · mong = 몽환 세계 (11-25 망령 「기존의 통솔점 · 기술 소켓 개념이 없다 · 전원 3계제. 육성 A 는 4계제 — A+ 이상도 4계제에서 멈춘다 · 육성 B 이상이면 포켓몬 전원이 약점회피 · 약점내성 둘 다」) */
const F_RULE = {
  misag: { lab: '미사그 규칙', tip: '이 폴더(하위 폴더 포함)에 넣은 트레이너는 미사그 대학 (4+2) 규칙이 저절로 적용됩니다' },
  mong: {
    lab: '몽환 세계 규칙',
    tip: '이 폴더(하위 폴더 포함)에 넣은 트레이너는 몽환 세계 규칙 — 통솔점 · 기술 소켓 · 기술 할인점 없음 · 전원 3계제(육성 A 이상 4계제) · 육성 B 이상이면 전원 약점회피 · 약점내성'
  }
};
const fRuleOf = f => {
  let c = f,
    n = 0;
  while (c && n++ < 50) {
    if (c.rule) return String(c.rule);
    c = fById(fPar(c));
  }
  return '';
};
const tRule = t => (t ? fRuleOf(fById(tFolder(t))) : '');
const fMisag = f => fRuleOf(f) === 'misag';
const isMong = t => tRule(t) === 'mong';
/* 규칙이 끈 검사: 'lead' = 통솔점 · 'sock' = PT 기술점(기술 소켓) · 'disc' = 「기술 할인점」(11-26 10:32 망령 「응 그것도 꺼」) · 'pride' = 계산 종족치가 프라이드 상한을 넘는다는 경고(11-26 10:43 망령 「응」). 화면 · 경고 · 한 장 요약이 다 이것만 묻는다 */
const RULE_OFF = { mong: ['lead', 'sock', 'disc', 'pride'] };
const ruleOff = (t, k) => (RULE_OFF[tRule(t)] || []).includes(k);
/* 포인트 표의 자동 소모 종류 → 끈 검사 이름 */
const PT_OFF_KEY = { pride: 'lead', disc: 'disc' };
const ptItemOff = (t, a) => !!PT_OFF_KEY[a] && ruleOff(t, PT_OFF_KEY[a]);
const mongRank = t => RV[strip(((t && t.ranks) || {})['육성'])] ?? 0;
const mongGye = t => (mongRank(t) >= RV.A ? 4 : 3);
/* 11-26 17:22 망령 「몽환 방에선 에이스는 레벨 기본적으로 +10. 단 분배레벨로 더 올릴려면 경고」
   폴더 규칙이 주는 레벨 보너스 표 — 규칙마다 { role: 역할 칸 이름, n: 더할 레벨 }. lvBonusList 가 이 줄을 같이 싣는다
   (공유 저장 때 lvUp 으로 나가 웹툴도 같은 레벨이 된다). 그 포켓몬에 분배레벨을 더 주면 ruleLvWarns 가 경고 */
const RULE_LV = { mong: [{ role: '에이스', n: 10 }] };
const ruleLvRows = (t, p) => {
  const role = String((p && roleOf(p)) || '').replace(/[『』\s]/g, '');
  return (RULE_LV[tRule(t)] || []).filter(r => r.role === role);
};
const ruleLvList = (t, p) => ruleLvRows(t, p).map(r => ({ n: r.n, by: `${F_RULE[tRule(t)].lab} · 『${r.role}』`, rule: 1 }));
/* 레벨 칸 꼬리표: 【준비】 글에서 온 것 · 폴더 규칙에서 온 것 */
const lvBonusLabel = L => [L.some(x => !x.rule) ? '【준비】' : '', L.some(x => x.rule) ? '규칙' : ''].filter(Boolean).join(' · ');
function ruleLvWarns(t) {
  const out = [];
  for (const p of (t && t.pokemon) || []) {
    const dist = Math.round(+p.dist) || 0;
    for (const r of ruleLvRows(t, p))
      if (dist > 0)
        out.push({
          who: p.name || '이름 없음',
          pid: p.id,
          t: `『${r.role}』는 ${F_RULE[tRule(t)].lab}으로 이미 「LV : +${r.n}」 — 분배레벨 +${dist} 로 더 올렸다`
        });
  }
  return out;
}
/* 시트 템플릿에 얹는 줄 — 종족 포텐셜 ③(전원) · ④(육성 A 이상) · 약점회피 · 약점내성(육성 B 이상) */
function mongRows(t) {
  const L = [{ kind: '04.3. 종족', name: '종족 포텐셜③', tg: '전원' }];
  if (mongGye(t) >= 4) L.push({ kind: '04.4. 종족', name: '종족 포텐셜④', tg: '전원' });
  if (mongRank(t) >= RV.B) L.push({ kind: '08.1. 회피', name: '약점회피', tg: '전원' }, { kind: '09.1. 내성', name: '약점내성', tg: '전원' });
  return L;
}
/* 『계제』 = 종류가 「종족」인 포텐셜 칸 수 (종류가 비면 칸 자리 — 종족 ①~④) */
const gyeCount = p =>
  ((p && p.pots) || []).filter((n, i) => {
    if (!n) return false;
    const k = potKindOf(p, i);
    return k ? potGroup(k) === '종족' : i >= 4 && i <= 7;
  }).length;
/* 「통솔점 u/m · PT 기술점 u/m」 한 줄 — 트레이너 머리줄 · 포켓몬 한 장 보기가 같이 쓴다 */
function tMetaHTML(t, use) {
  const n = (ptItems().find(r => r[2] === 'pride') || [])[0];
  const pu = ptSockets(t),
    pm = ptMax(t);
  const L = [];
  if (ruleOff(t, 'lead') && ruleOff(t, 'sock'))
    return `포켓몬 ${t.pokemon.length}체 · <span title="${esc(F_RULE.mong.tip)}">${mongGye(t)}계제 · 통솔점 · 기술 소켓 없음</span>`;
  if (!n) L.push(`포켓몬 ${t.pokemon.length}체`);
  else if (!ruleOff(t, 'lead')) {
    const u = Math.round(((use || pointUse(t))[n] || 0) * 100) / 100,
      m = +t.base[n] || 0;
    L.push(`통솔점 <b class="${u > m ? 'warn' : ''} num">${u}/${m}</b>`);
  }
  if (!ruleOff(t, 'sock')) L.push(`PT 기술점 <b class="${pu > pm ? 'warn' : ''} num">${pu}/${pm}</b>`);
  return L.join(' · ');
}
const tInMisag = t => !!(t && fMisag(fById(tFolder(t))));
/* 10-30 망령 「미사그 PC 시트 옆에 NPC 시트 — 캠퍼스 폴더 안에 폴더 하나 더, 기본은 GM 에게만」: 「미사그 캠퍼스 / NPC」(고정 id, 🔒). 그 안의 트레이너는 NPC 가 되고, GM 이 열면 비공개가 된다.
   폴더가 바꾼 건 t.npcF · t.npcP 로 표시해 두고, 폴더 밖으로 꺼내면 PC 로 돌린다(비공개는 그대로). 세션 노트는 이 폴더의 트레이너를 NPC 시트(GM만)로 넣는다 */
const MISAG_NPC_FID = 'misag-npc';
const fMisagNpc = f => {
  let c = f,
    n = 0;
  while (c && n++ < 50) {
    if (c.id === MISAG_NPC_FID) return true;
    c = fById(fPar(c));
  }
  return false;
};
const tInMisagNpc = t => !!(t && fMisagNpc(fById(tFolder(t))));
/* 포인트를 그 트레이너 기준(6체 · 1인 · 미사그)의 기본값으로 */
function resetBase(t) {
  for (const [n, d] of ptItems()) t.base[n] = +d || 0;
  applyTpl(t);
}
/* 폴더 때문에 미사그 기준이 켜지거나 꺼질 트레이너 — 이때 포인트도 기본값으로 돌아간다 */
const misagFlips = t => (tInMisag(t) ? !t.misag || !!t.solo : !!t.misagF);
function misagSync() {
  let ch = 0;
  for (const t of S.trainers) {
    const inF = tInMisag(t);
    const flip = misagFlips(t);
    if (inF) t.misagF = true;
    else delete t.misagF;
    if (!flip) continue;
    t.misag = inF;
    if (inF) t.solo = false;
    resetBase(t);
    ch++;
  }
  for (const t of S.trainers) {
    if (tInMisagNpc(t)) {
      if (t.kind !== 'npc') {
        t.kind = 'npc';
        t.npcF = true;
        ch++;
      }
      if (!t.priv && !t.npcP && ME.gm && ME.hash) {
        t.priv = true;
        if (!t.owner) {
          t.owner = ME.hash;
          t.ownerName = ME.name;
        }
        t.npcP = true;
        ch++;
      }
    } else if (t.npcF || t.npcP) {
      if (t.npcF) t.kind = 'pc';
      delete t.npcF;
      delete t.npcP;
      ch++;
    }
  }
  return ch;
}
let campusTried = false;
function ensureCampus() {
  if (campusTried) return;
  if ((SH.on || (window.MKM_STORE && MKM_STORE.configured() && !SH.failed)) && !SH.ready) return;
  campusTried = true; /* 공유 DB 를 쓰면 다 불러온 뒤에 */
  if (S.folders.some(f => f.id === MISAG_FID) || lsGet('mkm_misag_campus') === '1') return;
  if (SH.on && SH.canWrite === false) return;
  const f = {
    id: MISAG_FID,
    name: '미사그 캠퍼스',
    rule: 'misag',
    deco: { icon: '🎓', title: '미사그 대학 (4+2) · 이 폴더에 넣은 트레이너는 미사그 규칙' }
  };
  const top = S.folders.filter(x => !x.parent);
  const fgo = top.find(x => /포그오|그랜드\s*오더/.test(x.name || ''));
  if (fgo) S.folders.splice(S.folders.indexOf(fgo) + 1, 0, f);
  else S.folders.unshift(f);
  lsSet('mkm_misag_campus', '1');
  save();
}
/* 10-30: 캠퍼스 안 NPC 폴더 — GM 이 열 때 없으면 한 번 만든다(지운 뒤엔 다시 안 만듦) */
function ensureMisagNpc() {
  const c = S.folders.find(f => f.id === MISAG_FID);
  if (!c) return;
  if (S.folders.some(f => f.id === MISAG_NPC_FID)) {
    lsSet('mkm_misag_npc', '1');
    return;
  }
  if (lsGet('mkm_misag_npc') === '1' || !ME.gm || !ME.hash || (SH.on && SH.canWrite === false)) return;
  if ((SH.on || (window.MKM_STORE && MKM_STORE.configured() && !SH.failed)) && !SH.ready) return;
  S.folders.splice(S.folders.indexOf(c) + 1, 0, {
    id: MISAG_NPC_FID,
    name: 'NPC',
    parent: MISAG_FID,
    priv: true,
    owner: ME.hash,
    ownerName: ME.name,
    deco: { icon: '🗝️', title: '미사그 NPC · 세션 노트 NPC 시트(GM만)로 들어감' }
  });
  lsSet('mkm_misag_npc', '1');
  save();
}
function MR() {
  const R = RULES();
  if (!R.misag || !Array.isArray(R.misag.items) || !(+R.misag.v >= 6)) rulesNormalize(S.db);
  return (S.db.rules && S.db.rules.misag) || MISAG_DEF;
}
const mnum = k => {
  const v = parseFloat(MR()[k]);
  return isNaN(v) ? parseFloat(MISAG_DEF[k]) || 0 : v;
};
function fracNum(x, d) {
  const m = String(x ?? '')
    .trim()
    .match(/^(-?[\d.]+)\s*\/\s*([\d.]+)$/);
  if (m) return +m[2] ? +m[1] / +m[2] : d;
  const v = parseFloat(x);
  return isNaN(v) ? d : v;
}
function mRound(x) {
  const R = MR();
  const u = parseFloat(R.cmdUnit) || 0.5;
  const c = R.cmdRound === 'ceil';
  const f = c ? Math.ceil : R.cmdRound === 'round' ? Math.round : Math.floor;
  return Math.round(f(x / u + (c ? -1e-9 : 1e-9)) * u * 1000) / 1000;
}
const misagCmd = item => ruleList(MR().cmdItems).includes(item);
const awOf = (t, p) => (isMisag(t) && p && (p.awaken === 'free' || p.awaken === 'c') ? p.awaken : '');
const awList = (t, k) => t.pokemon.filter(p => awOf(t, p) && (!k || awOf(t, p) === k));
const AW_LAB = { free: '각성 (대가)', c: '각성 (보조)' };
/* 11-01 망령 「각성체 지정하면 분류 『현대종』이 『각성체』로 저절로」: 각성체면 현대종 → 각성체, 각성체를 풀면 각성체 → 현대종 (분류 칸에 다른 것을 고른 건 건드리지 않는다) */
function awClassSync(t, p) {
  if (!p || !Array.isArray(p.pots)) return false;
  const aw = !!awOf(t, p),
    [from, to] = aw ? ['현대종', '각성체'] : ['각성체', '현대종'];
  const k = p.pots.indexOf(from);
  if (k < 0 || p.pots.includes(to)) return false;
  p.pots[k] = to;
  return true;
} /* 10-28 망령: 보조 각성체는 C 권장일 뿐 프라이드를 묶지 않는다 */
function misagGradeOf(pr) {
  if (!pr) return '';
  const m = {};
  for (const x of String(MR().grade || '').split(/[,，]/)) {
    const [a, b] = x.split(':').map(y => (y || '').trim());
    if (a) m[a.toUpperCase()] = b && b !== '-' ? b.toUpperCase() : '';
  }
  const k = String(pr).toUpperCase();
  return k in m ? m[k] : '?';
}
function misagGrade(t) {
  const f = awList(t, 'free')[0];
  return f ? misagGradeOf(prideOf(f)) : '';
}
/* 11-03 22:49 망령 「통솔형이 통솔점 손해를 많이 보니 대가 없는 각성체(각성 (보조))는 통솔 B 면 B · A 면 B+ 로 짠다」: 룰 상수 미사그 subPr 「통솔:프라이드」 */
function misagSubPr(t) {
  const r = String((t.ranks || {})['통솔'] || '').trim();
  const L = String(MR().subPr ?? MISAG_DEF.subPr)
    .split(/[,，]/)
    .map(x => x.split(':').map(y => (y || '').trim()))
    .filter(x => x[0] && x[1]);
  const hit = L.find(x => x[0].toUpperCase() === r.toUpperCase()) || L.find(x => x[0].toUpperCase() === strip(r).toUpperCase());
  return hit ? hit[1].toUpperCase() : '';
}
/* 11-04 망령 「이 프라이드 왜 통솔에 맞게 변형 안 돼?」: 각성 (보조)의 프라이드는 통솔로 정해진다(subPr) — 예전엔 경고만 띄웠다.
   통솔 · 각성체 종류 · 포인트 방식이 바뀔 때와 시트를 읽을 때 p.pride 를 그 값으로 맞춘다(웹툴 · 노트도 p.pride 를 읽으니 저장 값까지) */
/* 11-22 망령 「묘선공주 A 로 바꾸고 싶은데 왜 안 돼」 → 「2 로 — 좀 수정할 수 있게」: 각성 (보조) 프라이드 예외 p.subPrX — 비우면 통솔표(subPr)대로, 고르면 그 포켓몬만 그 값 (학장 같은 특수 NPC 용) */
function subPrOf(t, p) {
  const x = String((p && p.subPrX) || '')
    .trim()
    .toUpperCase();
  return x || misagSubPr(t);
}
function awSubSync(t) {
  if (!t || !isMisag(t)) return false;
  if (!misagSubPr(t)) return false;
  let ch = false;
  for (const p of t.pokemon || []) {
    if (!p || p.awaken !== 'c') continue;
    const w = subPrOf(t, p);
    if (w && String(p.pride || '') !== w) {
      p.pride = w;
      ch = true;
    }
  }
  return ch;
}
function misagPen(t) {
  if (!t.misagPen || typeof t.misagPen !== 'object') t.misagPen = {};
  const P = t.misagPen;
  if (!P.ex || typeof P.ex !== 'object') P.ex = {};
  if (!P.ordOff || typeof P.ordOff !== 'object') P.ordOff = {};
  return P;
}
/* 실제로 걸린 대가 {분류: 'B' | 'A'} — B·A 등급은 고른 분류 하나, EX 는 GM이 분류마다 직접 */
function misagEff(t) {
  const e = {};
  if (!isMisag(t)) return e;
  const g = misagGrade(t),
    P = misagPen(t);
  if (g === 'B' || g === 'A') {
    if (MISAG_CATS.includes(P.cat)) {
      if (g === 'A' && MISAG_CATS.includes(P.catA) && P.catA !== P.cat) {
        e[P.cat] = 'B';
        e[P.catA] = 'A만';
      } else e[P.cat] = g;
    }
  } /* 11-09 망령 「A 등급도 (통솔 B + 육성 A 처럼) 나눠 고를 수 있게」: misagPen.catA = A 몫 분류 (비우면 B 몫과 같은 분류) */ else if (g === 'EX') {
    for (const c of MISAG_CATS) if (P.ex[c] === 'B' || P.ex[c] === 'A' || P.ex[c] === 'A만') e[c] = P.ex[c];
  }
  return e;
} /* 11-09 망령 「EX는 애초에 B랑 A 패널티를 각자 고를 수 있는 거」: EX 는 분류마다 B 몫 · A 몫을 따로 — 「A만」(B 몫 없이) */
const mHasB = v => v === 'B' || v === 'A',
  mHasA = v => v === 'A' || v === 'A만';
const misagItems = lv => (MR().items || []).filter(r => r && r[0] && (!lv || String(r[1] || '').toUpperCase() === lv));
const misagItem = k => (MR().items || []).find(r => r && r[0] === k) || null;
function misagDistPen(t) {
  const e = misagEff(t).육성;
  return e === 'A' ? mnum('distB') + mnum('distA') : e === 'B' ? mnum('distB') : e === 'A만' ? mnum('distA') : 0;
}
/* 11-09 망령 「2/6 + 4/6 으로 나눠 각성체 / PL 분배레벨로 · 패널티도 그렇게 · 반올림」: 육성 대가를 각성체 몫 1/3(반올림) · PL 몫 나머지로. B 와 A 를 따로 반올림해 더한다 — B −3/−7 · A만 −7/−13 · B+A −10/−20 */
function misagDistAw(t) {
  const e = misagEff(t).육성,
    r = x => Math.round(x / 3);
  return e === 'A' ? r(mnum('distB')) + r(mnum('distA')) : e === 'B' ? r(mnum('distB')) : e === 'A만' ? r(mnum('distA')) : 0;
}
function misagDistPl(t) {
  return misagDistPen(t) - misagDistAw(t);
}
function tplSix(q, item, rank) {
  const k = strip(rank || '');
  const L = (S.db.tpl || []).filter(r => r[0] === q && r[2] === item);
  const r = L.find(x => x[1] === rank) || L.find(x => strip(x[1]) === k && !/[+-]/.test(x[1])) || L.find(x => strip(x[1]) === k);
  return r && !isNaN(+r[3]) ? +r[3] : null;
}
/* 11-01 망령: 지시 D 는 『6령』(교회식이면 『영창』)이 없으므로 B부터 『4식』(『결계』)을 뺀다 — 『4식』 1 = 『6령』 2 */
function misagOrdNeed(t) {
  const e = misagEff(t).지시;
  if (!e) return { c: 0, o: 0 };
  const c = mHasB(e) ? mnum('ordB') : 0,
    o = mHasA(e) ? mnum('ordA') : 0;
  if ((t.orders || {}).preset && !ordAvail(t, 'c').length) return { c: 0, o: Math.ceil(c / 2) + o };
  return { c, o };
}
const misagOrdOff = (t, kind) => {
  const L = misagPen(t).ordOff[kind];
  return Array.isArray(L) ? L : [];
};
const misagOffNow = (t, kind) => (misagOrdNeed(t)[kind] ? misagOrdOff(t, kind) : []); /* 지금 걸린 지시 대가로 빠진 것만 */
/* 11-05 19:46 망령 「능력 A 대가는 고유를 뺄지 전용 2개를 뺄지 정할 수 있도록」: misagPen.abA = '' · 'uq'(고유 점수 −uqA, 기본) | 'excl'(전용 −exclA 더) */
const misagAbA = t => (mHasA(misagEff(t).능력) && misagPen(t).abA === 'excl' ? 'excl' : 'uq');
const misagExclPen = t => {
  const e = misagEff(t).능력;
  return e ? (mHasB(e) ? mnum('exclB') : 0) + (mHasA(e) && misagAbA(t) === 'excl' ? mnum('exclA') : 0) : 0;
};
/* 11-01 망령 「각성체는 (능력 표의) 상시 제한을 받지 않게 하는 대신 기본 전체 수를 깐다 — B-1 에서 1개 · B-2 에서 2개 · A 에서 2개」: PL 4체 몫(능력 표 6체 개수)에서 뺀다. 룰 상수 미사그 plCut 「능력:개수」 */
/* 12-04 망령 「D 0 · C 1 · B- 2 · B 3 · A 4 · AA 6 이게 맞을 듯. 각성체 +2 를 고려해서 빼야지」: PL 4체 몫 = 6체 개수 − C · B- · B 1 · A 이상 2 (AAA 는 같은 꼴로 10 − 2 = 8) */
function misagPlCut(t) {
  const r = String((t.ranks || {})['능력'] || '').trim();
  const L = String(MR().plCut ?? MISAG_DEF.plCut)
    .split(/[,，]/)
    .map(x => x.split(':').map(y => (y || '').trim()))
    .filter(x => x[0]);
  const hit = L.find(x => x[0] === r) || L.find(x => x[0] === strip(r) && !/[+-]$/.test(x[0]));
  return hit ? Math.max(0, +hit[1] || 0) : 0;
}
/* 12-04 망령 「패널티 반영이 안 되는 듯」 → 「PL 몫에서 먼저」: 능력 대가의 전용 −n 은 PL 4체 몫(능력 표 − 상시 자유)에서 먼저 빼고,
   PL 몫이 0 이 되어 다 못 뺀 나머지(spill)는 각성체 몫(awExclCap)에서 뺀다 — 예전엔 0 아래로 내려간 몫이 그냥 사라졌다 */
function misagExclCaps(t) {
  const plBase = Math.max(0, abilLimitsBase(t.ranks['능력']).x - misagPlCut(t));
  const pen = misagExclPen(t);
  const spill = Math.max(0, pen - plBase);
  return { pl: plBase - Math.min(pen, plBase), aw: Math.max(0, awExclCap(t) - spill), spill };
}
const misagUqPen = t => (mHasA(misagEff(t).능력) && misagAbA(t) === 'uq' ? mnum('uqA') : 0);
/* 고유 포텐셜 점수: 상시 1 · 단발(【N/시】) 0.5. 능력 랭크의 「고유 표시」(예: 2 (상시1+단발1))에서 상한을 읽는다 */
const uqIsOnce = u => /【\s*\d+\s*\/\s*시\s*】/.test(String((u && u.eff) || ''));
function uqScore(t) {
  return (
    Math.round(
      (t.unique || []).filter(u => u && u.name && u.name.trim()).reduce((a, u) => a + (uqIsOnce(u) ? mnum('uqOnce') : mnum('uqOn')), 0) * 100
    ) / 100
  );
}
function uqScoreCap(r) {
  const a = abilRow(r);
  const s = String(a[2] || '');
  const on = s.match(/상시\s*(\d+)/),
    once = s.match(/단발\s*(\d+)/);
  if (on || once) return (on ? +on[1] : 0) * mnum('uqOn') + (once ? +once[1] : 0) * mnum('uqOnce');
  const n = parseInt(a[1], 10);
  return (n >= 0 ? n : 1) * mnum('uqOn');
}
/* 각성체 쪽 PT 기술점 상한 = 1인 기준 (2체) 표. PL 4체 = 6체 최대치 − 이 값 */
function misagGmCap(t) {
  const v = (S.db.soloSock || {})[strip(t.ranks['육성'])];
  if (v != null && v !== '') return +v;
  const r = sockRow(t.ranks['육성']);
  return r ? Math.round(((+r[4] || 0) / 3) * 2) / 2 : 0;
}
/* 10-30 망령: 각성체는 처음부터 「1인 기준 (2체)」 값 안에서 짠다 → 6체(4+2)에서 2체로 합칠 때 바뀌는 것이 없다. 6체 모드에서는 남는 몫을 PL 4체가 쓴다.
   분배레벨 합 · 전용 포텐셜 개수(상시) · 역할 중복 · 통솔 대가 B-1(각성체 둘 다 지정 타입). 파트너 없음 · 각성체 통솔점 검사 없음 (10-30 망령 「룰이 그래」) */
function tplSolo(q, item, rank) {
  const k = strip(rank || '');
  const L = (S.db.tpl || []).filter(r => r[0] === q && r[2] === item);
  const r = L.find(x => x[1] === rank) || L.find(x => strip(x[1]) === k && !/[+-]/.test(x[1])) || L.find(x => strip(x[1]) === k);
  if (!r) return null;
  const v = r[5] != null && r[5] !== '' ? r[5] : r[3];
  return isNaN(+v) ? null : +v;
}
const mOn = k => String(MR()[k] ?? MISAG_DEF[k]) !== '0';
function misagG3(rank) {
  const k = strip(rank || '');
  for (const x of String(MR().g3 ?? MISAG_DEF.g3).split(/[,，]/)) {
    const [r, a, b] = x.split(':').map(y => (y || '').trim());
    if (r && r.toUpperCase() === k.toUpperCase()) return { aw: a, pl: b };
  }
  return null;
}
/* 11-11 망령 「6체 덱에서 서브 — 2명이서 할 때 3+3 합치기를 위해 PL 4체 중 하나를 서브로」: 1인 3체 = 각성체 2 + 서브 1 (시트에 고정, 「서브」 체크).
   서브는 PL 4체 몫의 1/4 만 가져간다 — 통솔점 · PT 기술점 (「통솔점 자체는 정해야 — 아니면 A 를 서브로 박으면 되니까」 · 「서브가 4체 기술점의 1/4」). 비율 · 맞춤은 테이블·계산식 「미사그」 subRatio · subRound */
const subOf = t => (isMisag(t) ? t.pokemon.filter(p => p && p.sub) : []);
/* 12-08 망령 「통솔형은 서브 2체 등록 할 수 있게」 → 통솔 A 이상(A- · A+ · AA 포함)이면 서브 후보 2체 · 3+3 에는 그때그때 1체만 데려간다 · 상한은 한 체마다 따로 */
const SUB_MAX_LEAD = 2;
const subMax = t => ((RV[strip((t.ranks || {})['통솔'])] ?? -9) >= RV.A ? SUB_MAX_LEAD : 1);
function mSub(x) {
  const R = MR();
  const r = String(R.subRound || MISAG_DEF.subRound);
  const f = r === 'ceil' ? Math.ceil : r === 'round' ? Math.round : Math.floor;
  return Math.round((f(x * 2 + (r === 'ceil' ? -1e-9 : 1e-9)) / 2) * 1000) / 1000;
} /* 0.5 단위 */
const subFrac = () => fracNum(MR().subRatio || MISAG_DEF.subRatio, 1 / 4);
function subCaps(t) {
  const n = (ptItems().find(r => r[2] === 'pride') || [])[0];
  const lead = n ? +t.base[n] || 0 : 0;
  return { lead: mSub(lead * subFrac()), leadAll: lead, pt: mSub(ptMax(t) * subFrac()), ptAll: ptMax(t) };
}
/* 서브 프라이드 상한: 각성 (보조) 프라이드 — 통솔로 정한 값(subPr), 없으면 시트의 각성 (보조) 포켓몬 프라이드 */
function subPrCap(t) {
  const w = misagSubPr(t);
  if (w) return w;
  const c = awList(t, 'c')[0];
  return c ? prideOf(c) : '';
}
function misagThreeChecks(t) {
  const out = [];
  if (!isMisag(t)) return out;
  const S = subOf(t);
  if (!S.length) return out;
  const tag = '3체 기준 (서브)';
  const mx = subMax(t);
  if (S.length > mx)
    out.push(`${tag} — 서브는 ${mx}체까지${mx > 1 ? ' (통솔 A 이상)' : ''} (지금 ${S.length}체: ${S.map(p => p.name || '이름 없음').join(', ')})`);
  for (const sp of S) out.push(...subOneChecks(t, sp, tag));
  return out;
}
/* 서브 한 체 검사 — 서브가 2체(통솔 A 이상)여도 3+3 에는 1체만 데려가니 상한은 한 체마다 */
function subOneChecks(t, sp, tag) {
  const out = [];
  const nm = sp.name || '이름 없음';
  if (awOf(t, sp)) {
    out.push(`${tag} — 각성체(${nm})는 서브가 될 수 없다 · PL 포켓몬 중에서 고른다`);
    return out;
  }
  /* 11-12 01:14 망령 「통솔점 1/4 면 통솔형이 손해를 많이 본다 — 서브 프라이드는 각성체(보조) 이하」: 통솔점 1/4 대신 프라이드 상한 = 각성 (보조) 프라이드(subPr) */
  {
    const cap = subPrCap(t),
      have = prideOf(sp);
    const pv = k => {
      const r = prRow(k);
      return r ? pnum(r[1], 0) : 0;
    };
    if (cap && have && pv(have) > pv(cap) + 1e-9) out.push(`${tag} — ${nm} 프라이드 ${have} — 서브는 각성체(보조) 프라이드 ${cap} 이하`);
  }
  {
    const C = subCaps(t);
    const c = moveCap(t, sp);
    const u = c.mode === 'count' ? c.pt : c.used;
    if (u > C.pt + 1e-9) out.push(`${tag} — ${nm} PT 기술점 ${u} / ${C.pt} (PL 4체 PT 기술점 ${C.ptAll} × ${MR().subRatio || MISAG_DEF.subRatio})`);
  }
  /* 11-11 망령 「B-1 는 데려온 3체 기준」: 통솔 대가 B-1(특정 타입 3체 이상)이면 각성체 2 + 서브 셋 다 지정 타입 · A-1 은 2체 규칙과 같게 · A-2 는 짝 PC 도 꺼짐(웹툴은 원래 「아군」 전부) */
  {
    const e = misagEff(t),
      P = misagPen(t);
    if (mHasB(e.통솔) && P.type && misagItem(P.b) && misagItem(P.b)[3] === 'type') {
      const no = [...awList(t), sp].filter(p => ![p.t1, p.t2, p.t3].some(x => x && x !== '-' && String(x).split(/[()]/).includes(P.type)));
      if (no.length)
        out.push(
          `${tag} — 통솔 대가 ${P.b}: 데려가는 3체(각성체 2 + 서브) 모두 ${P.type} 타입이어야 합니다 (${no.map(p => p.name || '이름 없음').join(', ')})`
        );
    }
  }
  if (mOn('twoRole')) {
    const r = roleOf(sp);
    const hit = awList(t).filter(a => roleOf(a) && roleOf(a) === r && r !== '역할 포텐셜');
    if (r && hit.length) out.push(`${tag} — 서브 ${nm} 와 각성체의 역할이 같습니다 (『${r}』) · 3체 안에서는 역할 중복 불가`);
  }
  return out;
}
function misagTwoChecks(t) {
  const out = [],
    A = awList(t);
  if (!A.length) return out;
  const tag = '각성체 2체 몫';
  {
    const d1 = tplSolo('육성', '분배레벨', t.ranks['육성']),
      d6 = tplSix('육성', '분배레벨', t.ranks['육성']),
      pa = misagDistAw(t),
      pp = misagDistPl(t);
    const ds = A.reduce((a, p) => a + (Math.round(+p.dist) || 0), 0),
      dx = distExtraAw(t),
      dxp =
        distExtra(t) -
        dx; /* 11-22: 분배레벨 조정 · 【준비】 몫은 기본 비율대로 각성체 · PL 에 나눈다 · 11-09: 각성체 2체 = 1인 값 − 육성 대가 각성체 몫, PL 4체 = (6체 − 1인) − PL 몫 */
    if (d1 != null && ds > d1 - pa + dx)
      out.push(
        `${tag} — 분배레벨 합 ${ds} / ${d1 - pa + dx} (1인 기준 (2체) ${d1} · 육성 ${strip(t.ranks['육성'])}${pa ? ` · 육성 대가 각성체 몫 −${pa}` : ''}${dx ? ` · 조정 · 【준비】 ${dx > 0 ? '+' : ''}${dx}` : ''})`
      );
    if (d1 != null && d6 != null) {
      const PL = t.pokemon.filter(p => !awOf(t, p)),
        pcap = d6 - d1 - pp + dxp,
        ps = PL.reduce((a, p) => a + (Math.round(+p.dist) || 0), 0);
      if (ps > pcap)
        out.push(
          `PL 4체 — 분배레벨 합 ${ps} / ${pcap} (6체 ${d6} − 각성체 몫 ${d1}${pp ? ` · 육성 대가 PL 몫 −${pp}` : ''}${dxp ? ` · 조정 · 【준비】 ${dxp > 0 ? '+' : ''}${dxp}` : ''})`
        );
    }
  }
  /* 10-30 망령 「전용도 기본적으로 각성체에 2개가 부여 돼 · D 는 각성체 1체만」 · 「따로 받음 (상한에 안 셈)」: 각성체는 능력 표와 따로 1체에 전용 2개(룰 상수 미사그 awExcl).
    능력 D 면 각성체 1체만 받는다. 능력 표의 전용 개수(6체 기준, 능력 대가 −n 포함)는 PL 4체 몫으로 센다 */
  {
    const per = mnum('awExcl'),
      dOne = strip(t.ranks['능력']) === 'D';
    const has = A.map(p => exclAll(p).length);
    A.forEach((p, i) => {
      if (has[i] > per) out.push(`${tag} — ${p.name || '이름 없음'} 전용 포텐셜 ${has[i]} / ${per}개 (각성체는 1체에 ${per}개)`);
    });
    const XC = misagExclCaps(t);
    {
      const capT = XC.aw,
        tot = has.reduce((a, b) => a + b, 0);
      if (tot > capT)
        out.push(
          `${tag} — 전용 포텐셜 합 ${tot} / ${capT}개 (2체 합 · 능력 AA 이상 ${per * 2}개${XC.spill ? ` · PL 몫에서 다 못 뺀 능력 대가 −${XC.spill}` : ''})`
        );
    } /* 11-05 19:44 망령 「각성체는 2개가 기본 · 능력 AA 만 4」 */
    if (dOne && has.filter(n => n > 0).length > 1)
      out.push(`${tag} — 능력 D 는 각성체 1체만 전용 포텐셜을 받습니다 (지금 ${has.filter(n => n > 0).length}체)`);
    const PL = t.pokemon.filter(p => !awOf(t, p)),
      pc = misagPlCut(t),
      xcap = XC.pl,
      xn = PL.reduce((a, p) => a + exclAll(p).length, 0);
    if (xn > xcap)
      out.push(
        `PL 4체 — 전용 포텐셜 ${xn} / ${xcap}개 (능력 ${t.ranks['능력'] || '-'}${pc ? ` · 각성체 상시 자유 −${pc}` : ''}${misagExclPen(t) ? ` · 능력 대가 −${misagExclPen(t)}` : ''} · 각성체 몫은 따로)`
      );
  }
  if (A.length === 2 && mOn('twoRole')) {
    const r1 = roleOf(A[0]),
      r2 = roleOf(A[1]);
    if (r1 && r1 === r2 && r1 !== '역할 포텐셜') out.push(`${tag} — 각성체 둘의 역할이 같습니다 (『${r1}』) · 2체 기준은 역할 중복 불가`);
  }
  /* 11-01 망령 「PL 은 할인점 4점」: 「기술 할인점」 · 【1/시】는 각성체 2체가 1/3(6 → 2 · 3 → 1), PL 4체가 나머지 — 노트 PT 서머리와 같은 셈 */
  for (const [n, , a] of ptItems()) {
    if (a !== 'disc' && a !== 'once') continue;
    const max = ptHave(t, n, a);
    if (!(max > 0)) continue;
    const awM = Math.round(max / 3),
      f = a === 'disc' ? p => p.moves.filter(m => m.name && m.half).length : p => (onBench(p) ? 0 : onceCount(p));
    const au = A.reduce((x, p) => x + f(p), 0),
      pu = t.pokemon.filter(p => !awOf(t, p)).reduce((x, p) => x + f(p), 0);
    if (au > awM) out.push(`${tag} — ${n} ${au} / ${awM}`);
    if (pu > max - awM) out.push(`PL 4체 — ${n} ${pu} / ${max - awM} (각성체 몫 ${awM} 따로)`);
  }
  const e = misagEff(t),
    P = misagPen(t);
  if (mOn('twoB1') && mHasB(e.통솔) && P.type && misagItem(P.b) && misagItem(P.b)[3] === 'type') {
    const no = A.filter(p => ![p.t1, p.t2, p.t3].some(x => x && x !== '-' && String(x).split(/[()]/).includes(P.type)));
    if (no.length) out.push(`${tag} — 통솔 대가 ${P.b}: 각성체 둘 다 ${P.type} 타입이어야 합니다 (${no.map(p => p.name || '이름 없음').join(', ')})`);
  }
  return out;
}
function partyTypeN(t, ty) {
  return t.pokemon.filter(p => [p.t1, p.t2, p.t3].some(x => x && x !== '-' && String(x).split(/[()]/).includes(ty))).length;
}
function misagChecks(t) {
  if (!isMisag(t)) return [];
  const out = [],
    R = MR(),
    P = misagPen(t),
    e = misagEff(t),
    g = misagGrade(t);
  const nf = awList(t, 'free').length,
    nc = awList(t, 'c').length,
    wf = parseInt(R.free, 10) || 0,
    wc = parseInt(R.fixC, 10) || 0;
  if (nf !== wf || nc !== wc)
    out.push(`각성체는 ${AW_LAB.free} ${wf}체 · ${AW_LAB.c} ${wc}체여야 합니다 (지금 ${nf} · ${nc}) — 포켓몬 「기본」 탭의 각성체 칸`);
  {
    if (misagSubPr(t))
      for (const p of awList(t, 'c')) {
        const want = subPrOf(t, p);
        const have = String(prideOf(p) || '').toUpperCase();
        if (have !== want)
          out.push(
            p.subPrX
              ? `${AW_LAB.c} ${p.name || '이름 없음'} — 프라이드 ${have || '?'} · 예외로 지정한 값은 ${want}`
              : `${AW_LAB.c} ${p.name || '이름 없음'} — 프라이드 ${have || '?'} · 통솔 ${strip(t.ranks['통솔']) || '-'} 이면 ${want} (룰 「각성체와 대가」 11-03)`
          );
      }
  }
  if (g === '?') out.push(`${AW_LAB.free} 프라이드 ${prideOf(awList(t, 'free')[0])}는 대가 등급표에 없습니다 (테이블·계산식 「미사그 대학」)`);
  if ((g === 'B' || g === 'A') && !MISAG_CATS.includes(P.cat)) out.push(`각성체 대가 ${g} — 분류를 하나 골라야 합니다`);
  if (g === 'EX' && !Object.keys(e).length) out.push('EX 각성체 — GM이 대가를 하나 이상 골라야 합니다');
  if (e.지시) {
    const nd = misagOrdNeed(t);
    if (!(t.orders && t.orders.preset)) out.push('지시 대가 — 지시 체계(지령 종류)를 먼저 골라야 뺄 항목을 고를 수 있습니다');
    else
      for (const [k, lab] of [
        ['c', '지령 (6령)'],
        ['o', '명령 (4식)']
      ])
        if (nd[k] && misagOrdOff(t, k).length !== nd[k])
          out.push(`지시 대가 — ${lab}에서 ${nd[k]}개를 빼야 합니다 (지금 ${misagOrdOff(t, k).length}개)`);
  }
  if (e.통솔) {
    const need = [...(mHasB(e.통솔) ? ['B'] : []), ...(mHasA(e.통솔) ? ['A'] : [])];
    for (const lv of need) {
      const k = lv === 'A' ? P.a : P.b;
      const r = k && misagItem(k);
      if (!r) out.push(`통솔 대가 — ${lv} 항목을 하나 골라야 합니다`);
    }
    const used = need.map(lv => misagItem(lv === 'A' ? P.a : P.b)).filter(Boolean);
    if (used.some(r => r[3] === 'type') && !P.type) out.push('통솔 대가 — 특정 타입을 정해야 합니다');
    if (used.some(r => r[3] === 'role') && !String(P.role || '').trim()) out.push('통솔 대가 — 발동하지 않는 역할을 정해야 합니다');
    if (P.type && used.some(r => r[0] === P.b && r[3] === 'type')) {
      const n = partyTypeN(t, P.type),
        need2 = parseInt(R.typeN, 10) || 2;
      if (n < need2) out.push(`통솔 대가 ${P.b} — ${P.type} 타입이 ${need2}체 이상 필요합니다 (지금 ${n}체)`);
    }
  }
  const cap0 = mnum('distCap');
  if (cap0 > 0) {
    const cap = cap0 + Math.max(0, distExtra(t));
    const L = t.pokemon.filter(p => Math.abs(Math.round(+p.dist) || 0) > cap);
    /* 11-22: 조정 · 【준비】로 늘린 몫만큼 1체 상한도 */ if (L.length)
      out.push(`분배레벨은 1체에 −${cap} ~ +${cap}까지입니다 (${L.map(p => (p.name || '이름 없음') + ' ' + (Math.round(+p.dist) || 0)).join(', ')})`);
  }
  if (t.orders && t.orders.preset)
    for (const [k, lab] of [
      ['o', '명령 (4식)'],
      ['c', '지령 (6령)']
    ]) {
      const L = ordAvail(t, k).filter(x => !misagOffNow(t, k).includes(x)),
        n = Math.min(soloOrdN(k, t), L.length),
        pk = tOrdPick(t, k).filter(x => L.includes(x));
      if (pk.length !== n) out.push(`2체 기준 — ${lab}에서 ${n}개를 골라야 합니다 (지금 ${pk.length}개) · 지시 체계의 「2체 기준」 줄`);
      else if (k === 'c' && !soloMustOk(t, pk, L)) out.push('2체 기준 — 지시 A 이상은 지령 셋 중 하나가 회피나 명중이어야 합니다');
    }
  const gu = ptSockets(t, true),
    gm = misagGmCap(t);
  if (gu > gm) out.push(`각성체 PT 기술점 ${gu} / ${gm} 초과`);
  for (const x of misagTwoChecks(t)) out.push(x);
  for (const x of misagThreeChecks(t)) out.push(x);
  if (mHasA(e.능력)) {
    const sc = uqScore(t),
      cp = uqScoreCap(t.ranks['능력']) - misagUqPen(t);
    if (sc > cp)
      out.push(`능력 대가 — 고유 포텐셜 점수 ${sc} / ${cp} (상시 ${mnum('uqOn')} · 단발 ${mnum('uqOnce')}) · 단발 하나를 빼거나 상시를 단발로`);
  }
  return out;
}
function rulesDef() {
  return {
    misag: clone(MISAG_DEF),
    solo3: clone(SOLO3_DEF),
    soloOrd: clone(SOLO_ORD_DEF),
    invest: clone(INVEST_DEF),
    abil: clone(ABIL_DEF),
    ty: Object.entries(TY_CHART).map(([a, c]) => [a, c[0].join(','), c[1].join(','), c[2].join(',')])
  };
}
function rulesNormalize(db) {
  const d = rulesDef();
  if (!db.rules || typeof db.rules !== 'object' || Array.isArray(db.rules)) db.rules = {};
  const R = db.rules;
  if (!R.soloOrd || typeof R.soloOrd !== 'object') R.soloOrd = {};
  for (const k in d.soloOrd) if (R.soloOrd[k] == null || R.soloOrd[k] === '') R.soloOrd[k] = d.soloOrd[k];
  if (!R.solo3 || typeof R.solo3 !== 'object') R.solo3 = {};
  for (const k in d.solo3) if (R.solo3[k] == null || R.solo3[k] === '') R.solo3[k] = d.solo3[k];
  if (!R.misag || typeof R.misag !== 'object' || Array.isArray(R.misag)) R.misag = {};
  for (const k in d.misag) if (R.misag[k] == null || R.misag[k] === '') R.misag[k] = clone(d.misag[k]);
  if (!(+R.misag.v >= 2)) {
    /* 11-02 망령 「분배레벨 −15 / 15 로 바꿨는데 A 가 −20」: 11-01 기본값을 10 · 10 · 2 → 15 · 15 · 3 으로 바꿨지만 공유 DB 규칙에 옛 기본값이 남아 덮고 있었다. 옛 기본값 그대로인 칸만 새 기본값으로 (손으로 바꾼 값은 둔다) */ const OLD =
      { distB: '10', distA: '10', typeN: '2' };
    for (const k in OLD) if (String(R.misag[k]) === OLD[k]) R.misag[k] = MISAG_DEF[k];
    R.misag.v = 2;
  }
  if (!Array.isArray(R.misag.items)) R.misag.items = clone(MISAG_ITEMS_DEF);
  for (const r of R.misag.items) while (r.length < 4) r.push('');
  /* 11-03 22:30 망령 「통솔 B-1 3체로 강화한 거 룰북이랑 자동화 적용 안 시켰어?」: 11-01 에 기본 설명을 B-1 「3체 이상」 · A-1 「행동 불능」으로 바꿨지만 공유 DB 규칙(테이블·계산식 「미사그 대학」 통솔 항목)에 옛 설명이 남아 대가 고르기 · 오레마스로 넘기는 설명(misagOut)을 덮고 있었다. 옛 글 그대로인 칸만 새 기본 설명으로 */
  if (!(+R.misag.v >= 4)) {
    if (String(R.misag.subPr || '').replace(/\s/g, '') === 'D:C,C:C,B:B,A:B+,AA:B+') R.misag.subPr = MISAG_DEF.subPr;
  } /* 11-03 22:58 망령 「통솔 D 각성 (보조)는 D」: 30분 사이 옛 기본값으로 저장됐으면 새 기본값으로 */
  if (!(+R.misag.v >= 3)) {
    for (const r of R.misag.items) {
      const d = MISAG_ITEMS_DEF.find(x => x[0] === r[0]);
      if (!d) continue;
      const t = String(r[2] || '');
      if ((r[0] === 'B-1' && /2\s*체\s*이상/.test(t)) || (r[0] === 'A-1' && !/행동\s*불능/.test(t) && /발동/.test(t))) r[2] = d[2];
    }
    R.misag.v = 3;
  }
  if (!(+R.misag.v >= 5)) {
    for (const r of R.misag.items)
      if (r[0] === 'A-1' && String(r[2] || '').trim() === '자신 이외의 아군 중 특정 타입이 한 체도 없으면 자신은 행동 불능이 된다.')
        r[2] = MISAG_ITEMS_DEF.find(x => x[0] === 'A-1')[2];
  }
  /* 11-06 망령 「포텐셜도 막자」: A-1 기본 설명이 옛 글 그대로면 새 글로 */ if (!(+R.misag.v >= 6)) {
    for (const r of R.misag.items)
      if (
        r[0] === 'A-1' &&
        String(r[2] || '').trim() === '자신 이외의 아군 중 특정 타입이 한 체도 없으면 자신은 행동 불능이 되고, 자신의 포텐셜도 발동하지 않는다.'
      )
        r[2] = MISAG_ITEMS_DEF.find(x => x[0] === 'A-1')[2];
  }
  /* 11-09 망령 「짝 기준 채용」: 2체 기준 A-1 은 짝으로 — 기본 설명이 11-06 글 그대로면 새 글로 */ if (!(+R.misag.v >= 7)) {
    for (const r of R.misag.items)
      if (r[0] === 'A-1' && String(r[2] || '').indexOf('(6체: 필드 위 아군 · 2체 기준: 살아 있는 자기 포켓몬)') >= 0)
        r[2] = MISAG_ITEMS_DEF.find(x => x[0] === 'A-1')[2];
  }
  /* 11-10 망령 「2체 기준을 바꾸자 — 짝 말고 필드 위에 아군이 없을 때 혹은 자신의 타입이 변경되어 있을 때」: 기본 설명이 11-09 짝 글이면 새 글로 */ R.misag.v =
    Math.max(+R.misag.v || 0, 7);
  /* 11-14 제보 「룰북이 수정 안 됐대 — A-2 반대잖아」: 공유 규칙 표의 A-2 설명이 11-05 뒤집기 전 글(「나와 있는 동안 · 나와 있는 한 무효」)이면 새 글로 */ for (const r of R
    .misag.items || [])
    if (r && r[0] === 'A-2' && /나와\s*있는\s*(동안|한)/.test(String(r[2] || ''))) r[2] = MISAG_ITEMS_DEF.find(x => x[0] === 'A-2')[2];
  /* 11-11 망령 「A-1 은 게으름 마냥 다음 턴 행동 불능」: 공유 DB 규칙의 A-1 설명이 옛 기본 글이면 새 글로 */ for (const r of R.misag.items || [])
    if (
      r &&
      r[0] === 'A-1' &&
      String(r[2] || '').trim() ===
        '자신 이외의 아군 중 특정 타입이 한 체도 없으면 자신은 행동 불능이 되고, 자신의 포텐셜도 발동하지 않는다. (6체: 필드 위 아군 중 특정 타입 · 2체 기준: 타입을 세지 않고, 필드 위에 자신 이외의 아군이 없거나 자신의 타입이 바뀌어 있으면 행동 불능)'
    )
      r[2] = MISAG_ITEMS_DEF.find(x => x[0] === 'A-1')[2];
  /* 12-04 망령 「PL 전용 D 0 · C 1 · B- 2 · B 3 · A 4 · AA 6」: 공유 규칙의 plCut 이 옛 기본값 그대로면 새 기본값으로 */
  if (!(+R.misag.v >= 8)) {
    if (String(R.misag.plCut || '').replace(/\s/g, '') === 'B-:1,B:2,A:2') R.misag.plCut = MISAG_DEF.plCut;
    R.misag.v = 8;
  }
  if (!R.invest || typeof R.invest !== 'object') R.invest = {};
  for (const k in d.invest) if (R.invest[k] == null) R.invest[k] = d.invest[k];
  /* 10-30 망령 「메인 2점 + 덤프 1점은 전체 룰」: 투자 3회 · D 4회 → 2회 · D 3회 (예전 기본값일 때만) */
  if (!R.investV) {
    if (String(R.invest.allow) === '3') R.invest.allow = '2';
    if (String(R.invest.allowD) === '4') R.invest.allowD = '3';
    R.investV = 1;
  }
  if (!Array.isArray(R.abil) || !R.abil.length) R.abil = d.abil;
  for (const r of R.abil) while (r.length < 7) r.push('');
  if (!Array.isArray(R.ty) || !R.ty.length) R.ty = d.ty;
  for (const r of R.ty) while (r.length < 4) r.push('');
  return R;
}
const RULES = () => {
  const R = S.db && S.db.rules;
  return R && R.invest && Array.isArray(R.abil) && Array.isArray(R.ty) ? R : rulesNormalize(S.db);
};
function abilRow(r) {
  const L = RULES().abil;
  return L.find(x => x[0] === r) || L.find(x => x[0] === strip(r)) || L.find(x => x[0] === 'C') || ABIL_DEF[1];
}
const uniqNeed = r => {
  const n = parseInt(abilRow(r)[1], 10);
  return n >= 0 ? n : 1;
};
function abilLimits(r, solo) {
  const a = abilRow(r);
  if (solo === 3)
    return {
      u: a[2],
      x: s3num((+a[3] || 0) * (+(RULES().solo3 || SOLO3_DEF).ratio || 0.5)),
      xs: '6체 기준 × ' + (RULES().solo3 || SOLO3_DEF).ratio + ' · 1인 기준 (3체)'
    };
  if (solo) return { u: a[2], x: +a[5] || 0, xs: a[6] + ' · 1인 기준' };
  return abilLimitsBase(r);
}
function abilLimitsBase(r) {
  const a = abilRow(r);
  return { u: a[2], x: +a[3] || 0, xs: a[4] };
}
const ruleList = s =>
  String(s || '')
    .split(/[+,，·\s]+/)
    .map(x => x.trim())
    .filter(Boolean);
function investCheck(t) {
  const I = RULES().invest;
  const v = q => RV[strip(t.ranks[q])] ?? 0;
  const steps = QUAL.reduce((a, q) => a + Math.max(0, v(q)), 0);
  const ds = QUAL.filter(q => v(q) < 0).length;
  const allow = ds ? +I.allowD || 0 : +I.allow || 0;
  const dMax = +I.dMax || 0;
  const msg = [];
  if (ds > dMax) msg.push(dMax ? `「D」로 내릴 수 있는 자질은 ${dMax}개입니다` : '「D」로 내릴 수 있는 자질이 없습니다');
  if (steps > allow) msg.push(`투자 횟수 초과 (${steps}/${allow})`);
  const dp = ruleList(I.dPair).filter(q => QUAL.includes(q));
  if (ds && dp.length && dp.reduce((a, q) => a + Math.max(0, v(q)), 0) > (+I.dPairMax || 0))
    msg.push(`「D」 조정 시 ${dp.join('+')} 투자는 합쳐서 ${+I.dPairMax || 0}회까지`);
  for (const pr of String(I.banPair || '').split(/[,，]/)) {
    const qs = ruleList(pr).filter(q => QUAL.includes(q));
    if (qs.length > 1 && qs.every(q => v(q) >= 2)) msg.push(`${qs.join('·')} 모두 「A」 이상은 금지 조합`);
  }
  for (const q of ruleList(I.banAA)) if (QUAL.includes(q) && v(q) >= 3) msg.push(`「${q} : AA」는 사용 금지`);
  return { steps, allow, msg };
}

/* 11-03: 트레이너 한 명의 ⚠ 경고 모음 (폴더 점검표 · 시트의 경고 생성 함수를 그대로 다시 쓴다) */
function trainerWarns(t) {
  const out = [];
  try {
    const iv = investCheck(t);
    for (const m of iv.msg) out.push({ who: '', t: m });
    const use = pointUse(t);
    const offK = new Set(
      ptItems()
        .filter(r => ptItemOff(t, r[2]))
        .map(r => r[0])
    );
    for (const k in use) {
      if (offK.has(k)) continue;
      const m = (+t.base[k] || 0) + (k === distItem() ? distExtra(t) : 0);
      if (k && (use[k] || 0) > m) out.push({ who: '', t: `${k} 초과 (${Math.round((use[k] || 0) * 100) / 100}/${m})` });
    }
    const pu = ptSockets(t),
      pm = ptMax(t);
    if (pu > pm && !ruleOff(t, 'sock')) out.push({ who: '', t: `PT 기술점 초과 (${pu}/${pm})` });
    if (isMong(t))
      for (const p of t.pokemon) {
        const g = gyeCount(p),
          c = mongGye(t);
        if (g > c)
          out.push({ who: p.name || '이름 없음', pid: p.id, t: `『계제』(종족 포텐셜) ${g} / ${c}개 — 몽환 세계는 전원 3계제 · 육성 A 이상 4계제` });
      }
    out.push(...ruleLvWarns(t));
    for (const x of ptChecks(t)) out.push({ who: '', t: x });
    if (typeof deckChecks === 'function') for (const x of deckChecks(t)) out.push({ who: '', t: x });
    if (typeof sk3Checks === 'function') for (const x of sk3Checks(t)) out.push({ who: '', t: x });
    for (const p of t.pokemon) for (const c of pokeChecks(t, p)) if (c.w) out.push({ who: p.name || '이름 없음', pid: p.id, t: c.t });
  } catch (e) {
    out.push({ who: '', t: '점검 중 오류: ' + ((e && e.message) || e) });
  }
  return out;
}
function openFolderCheck(fid) {
  const f = fid ? fById(fid) : null;
  const ids = fid ? [fid, ...fDesc(fid)] : [''];
  const L = S.trainers.filter(t => tVis(t) && ids.includes(tFolder(t)));
  const rows = L.map(t => [t, trainerWarns(t)]);
  const n = rows.reduce((a, [, w]) => a + w.length, 0);
  const l = openModal(
    `<div class="mhead"><h2>점검 — ${esc(f ? f.name || '이름 없는 폴더' : '폴더 없음')}</h2><span class="small muted">트레이너 ${L.length}명 · 경고 ${n}건</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody">${L.length ? rows.map(([t, w]) => `<div class="fchk"><div class="row" style="gap:6px;align-items:center"><b>${esc(t.name || '이름 없음')}</b><span class="small muted">포켓몬 ${t.pokemon.length}체 · ${w.length ? `<span class="warn">⚠ ${w.length}건</span>` : '<span class="ok">✓ 이상 없음</span>'}</span><span class="sp"></span><button type="button" class="btn xs ghost" data-goto-t="${esc(t.id)}">시트로</button></div>${w.length ? `<ul class="small fchkl">${w.map(x => `<li>${x.who ? `<button type="button" class="lnk" data-goto-t="${esc(t.id)}" data-goto-p="${esc(x.pid || '')}">${esc(x.who)}</button> · ` : ''}${esc(x.t)}</li>`).join('')}</ul>` : ''}</div>`).join('') : '<div class="empty">이 폴더에 (보이는) 트레이너가 없습니다</div>'}</div>`,
    { wide: true }
  );
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) closeModal();
  });
}

/* ── 조각 04_text_notes_fx.js — 복사용 텍스트 · 세션 노트 묶음 · 자동화 구문 불러오기 · 시트 템플릿 ── */
/* ---------- 복사용 텍스트 (더블용 시트 AI118 규칙) ---------- */
const potRow = n => idx.pots.get(n);
const kindCode = k =>
  String(k)
    .replace(/^0|\..*/g, '')
    .trim();
function potKindOf(p, i) {
  const n = p.pots[i];
  if (p.potKind[i]) return p.potKind[i];
  const r = potRow(n);
  return r ? r[0] : '';
}
const AUTO_HELP = `대상: 자신(기본) · 아군전체 · 상대전체 · 자신이외 · 전체 · 아군1체 · 상대1체 · 자신이외무작위 · 상대무작위 · 전원무작위
랭크 [대상] 공격+1 방어-1 … [임시] [강제]        배율 [대상] 공격×1.33 …        초기화 랭크|배율|전부
위력 ×1.3 [대상] [타입:불꽃,물] [물리|특수] [굉장|별로|보통] [단일|전체기] [자속|비자속] [태그:소리,접촉] [위력≥150] [위력≤60] [역할:에이스] [수세|공세] [확정급소|급소없음] [분류최대] [N회] [이번턴] [N턴]
완화 ×0.75 … (받는 쪽, 위력과 같은 조건) · 「견딤」을 붙이면 그 기술로 「빈사」가 되지 않는다 (예: 완화 ×1 1회 견딤)
중첩: 효과 글에 【중첩 (3회)】 가 있으면 같은 포텐셜이 다시 걸릴 때 위력 · 완화 · 능력치 배율(×1.5 → ×2.25 → ×3.375)과 우선도 · 급소 · 랭크(+1 → +2 → +3)가 그 횟수까지만 쌓인다. 없으면 다시 걸 때 덮어쓴다
상태 화상 [대상] [N턴] [강제] · 상태확률 화상 50% [대상] [1체] · 치유 [대상] [독,맹독|이상] [N%] · 상태초기화 [대상] · 효과해제 [대상] [포텐셜|특성|소지품|전부|이름:X]
회복 1/4 [대상] [전부] · 피해 1/8 [대상] [현재|직전|타입:바위] [제외:독] [빈사없음]
날씨 비 5 · 날씨 해제 · 필드 그래스필드 5 · 룸 트릭룸 5 · 필드상태 중력 5 · 설치기 [아군|상대] 리플렉터 5
타입 [대상] 추가|변경|원래 불꽃,비행 · 특성 [대상] 변경 X · 역할 추가 에이스 · 추격 · 하늘위 [N턴]
비례무시 [빈사|설치기|설치기피해|반동] · 우선도 +1 [타입:X] [물리|특수|변화] [이번턴] · 면역 잠듦,마비 · 감소무시 [공격] · 강화무시 [공격시|받음] [방어|회피]
확인 "조건 문장" · 조건 아군빈사 · 조건 HP≤1/2
끌어오기 [타입:전기] [물리|특수|공격|변화기] [상대상태:해일예보] [이번턴] — 조건이 맞는 상대의 「1체」 기술 대상을 자신으로
수세유지 [기술:우드혼,…] [타입:풀] [물리|특수] [HP≤1/2] — 그 기술로 공격해도 자신의 【수세】 효과가 켜진 채
역할무효 블로커 [정면만] — 필드 위에 있는 한 맞은편(정면만이면 마주 선 포켓몬만)의 그 이름 포텐셜을 끈다
소지품해석 [정면|상대전체|상대PT] [대상상태:독] (특성 「통찰」 꼴 — 소지품만 보이게) · 해석 [정면|상대전체|상대PT] [강제] (데이터만 — 소지품은 안 보임) · 해석차단 [소지품]
소지품파괴 [대상] · 소지품모두파괴 [대상] · 소지품파괴약탈 [대상] (빈손이면 빼앗고 못 빼앗으면 파괴) · 소지품강탈 [대상] (자신이 받음 · 빈손일 때) · 소지품주기 [대상] (자신의 것을 빈손인 대상에게) · 소지품교환 [대상] · 소지품지정 [대상] 느림보꼬리 · 소지품추가 [대상] 느림보꼬리 (지닌 것은 두고 빈 칸에 하나 더, 3칸까지) — 배틀 한정 · 점착 · 「보호 소지품」 · 못 빼는 소지품(메가스톤 등) · 대역인형이 막는다
선택:  →  - ① 라벨 → 랭크 공격+1  /  - ② 라벨 → 회복 1/4
효과 글의 표식: 【등장】 등장 때 자동 · 【상시】 처음 한 번 자동 · 【N/시】 횟수 · 드물게/저확률/중확률/고확률 확률 판정`;
function autoDsl(p, name) {
  return ((p && p.auto) || {})[String(name || '').replace(/『|』/g, '')] || '';
}
function potEffOf(p, i) {
  if (p.potEff[i] !== '' && p.potEff[i] != null) return p.potEff[i];
  const r = potRow(p.pots[i]);
  return r ? r[2] : '';
}
const nlBr = s => String(s ?? '').replace(/\r?\n|\\n/g, '<br>');
function moveLine(name, r) {
  const g = i => nlBr(r[i] ?? '');
  const en = (typeInfo(g(5)) || [])[3] || 'Normal';
  return [name, g(5), g(6), g(7), g(8), g(9), g(10), g(11), g(12), g(13), g(14), g(15), g(16), g(17), en, g(18) || 1, g(19) || 1].join(';') + ';';
}
/* 전용 포텐셜: 기본 칸(excl) + 추가 칸(exclX). 채워진 것만 */
const exclAll = p => [p.excl, ...(p.exclX || [])].filter(x => x && x.name && x.name !== '전용 포텐셜');
/* 11-25 망령 「고유나 전용 타입별 색으로 꾸밀 수 있게」: 전용은 x.ty(타입 이름) → 그 타입 색, 고유는 꾸미기 창에서 타입 색을 골라 u.color 에 넣는다 */
function copyText(t, p) {
  const basic =
    [p.name, lv(t, p), p.t1, p.t2, p.t3, p.tera, p.ability, ...p.base, ...(p.ev || Array(6).fill('')), prideOf(p), p.egg1, p.egg2]
      .map(x => x ?? '')
      .join(';') + '#';
  const fill = p.pots.map((n, i) => i).filter(i => p.pots[i] && p.pots[i] !== '-');
  const xs = (p.exclX || []).filter(x => x && x.name).slice(0, Math.max(0, 20 - fill.length));
  const names = (fill.map(i => p.pots[i] + ';').join('') + xs.map(x => x.name + ';').join('')).replace(/『|』/g, '');
  const effs = fill.map(i => nlBr(potEffOf(p, i)) + ';').join('') + xs.map(x => nlBr(x.eff || '-') + ';').join('');
  const ord = Array.from({ length: 20 }, (_, j) => {
    const i = fill[j];
    if (i == null) return '999;';
    const k = potKindOf(p, i);
    return (k ? kindCode(k) || '999' : '999') + ';';
  }).join('');
  const xn = p.excl.name && p.excl.name !== '전용 포텐셜' ? p.excl.name : '-';
  const ex = xn + '#' + (xn === '-' ? '-' : nlBr(p.excl.eff || '-')) + '#';
  const mvs = [];
  for (const m of p.moves.filter(m => m.name)) {
    const r = mvRowOv(m) || [];
    mvs.push(moveLine(m.name, r));
  }
  const mv = mvs.join('\\');
  return (nlBr(basic) + names + '#' + effs + '#' + ord + '#' + ex + mv + '#').trim();
}
const cleanF = s => String(s ?? '').replace(/^[\s\\"'​﻿]+|[\s\\"'​﻿]+$/g, '');
const brN = s => String(s ?? '').replace(/<br\s*\/?>/gi, '\n');
const oneLn = s =>
  brN(s)
    .replace(/<[^>]*>/g, '')
    .replace(/\s*\n+\s*/g, ' ')
    .trim();
function isCopyText(s) {
  s = String(s || '').trim();
  return s.split('#').length >= 7 && /^[^#;]+;\s*-?\d+\s*;/.test(cleanF(s));
}
function parseCopy(txt, t) {
  txt = String(txt)
    .trim()
    .replace(/^"+|"+$/g, '')
    .replace(/""/g, '"');
  const seg = txt.split('#');
  const p = newPoke();
  const added = { moves: 0 };
  const b = seg[0].split(';').map(cleanF);
  p.name = b[0] || '';
  const L = +b[1] || 0;
  p.t1 = b[2] || '-';
  p.t2 = b[3] || '-';
  p.t3 = b[4] || '-';
  p.tera = b[5] || '-';
  p.ability = b[6] || '';
  p.base = Array.from({ length: 6 }, (_, i) => b[7 + i] ?? '');
  p.ev = Array.from({ length: 6 }, (_, i) => b[13 + i] ?? '');
  p.pride = b[19] || '';
  p.egg1 = b[20] || '-';
  p.egg2 = b[21] || '-';
  p.dist = t ? L - baseLevel(t.ranks['육성']) : 0;
  const names = (seg[1] || '')
    .split(';')
    .map(cleanF)
    .filter(x => x !== '' && x !== '-');
  const effs = (seg[2] || '').split(';').map(x => brN(cleanF(x)));
  const ords = (seg[3] || '').split(';').map(cleanF);
  const kinds = [...new Set(S.db.pots.map(r => r[0]))];
  names.slice(0, 20).forEach((n, i) => {
    p.pots[i] = n;
    const r = potRow(n);
    const e = effs[i] ?? '';
    p.potEff[i] = r && brN(r[2]).replace(/\\n/g, '\n').trim() === e.trim() ? '' : e;
    const o = ords[i];
    if (o && o !== '999' && (!r || kindCode(r[0]) !== o)) {
      p.potKind[i] = kinds.find(k => kindCode(k) === o) || o;
    }
  });
  const xn = cleanF(seg[4]);
  if (xn && xn !== '-') {
    p.excl.name = xn;
    p.excl.eff = brN(cleanF(seg[5]));
  }
  const mvRaw = seg.slice(6).join('#');
  let blocks = [];
  if (mvRaw.includes('\\')) blocks = mvRaw.split('\\').map(b => b.split(';'));
  else {
    const a = mvRaw.split(';');
    for (let i = 0; i + 16 < a.length; i += 17) blocks.push(a.slice(i, i + 17));
  }
  p.moves = [];
  for (const blk of blocks) {
    const f = blk.slice(0, 17).map((x, j) => (j === 9 ? brN(cleanF(x)) : cleanF(x)));
    while (f.length < 17) f.push('');
    if (!f[0]) continue;
    /* 11-08 망령 「토큰 붙여넣기도 DB 대신 이 포켓몬만으로」: DB 에 없는 기술은 GM 이면 예전처럼 DB 에 오리지널로, PL 이면 그 포켓몬의 기술 덮어쓰기(ov)로만 */
    if (!idx.moves.has(f[0]) && !ME.gm) {
      const ov = { type: f[1], cat: f[2], pow: f[3], acc: f[4], range: f[5], contact: f[6], prio: f[7], eff: f[9] };
      for (const k of Object.keys(ov)) {
        const v = String(ov[k] ?? '').trim();
        if (v === '' || (v === '-' && k !== 'contact')) {
          delete ov[k];
          continue;
        }
        if (['pow', 'acc', 'prio'].includes(k)) {
          if (isNaN(+v)) {
            delete ov[k];
            continue;
          }
          ov[k] = +v;
        } else ov[k] = k === 'eff' ? v.slice(0, 1500) : v;
      }
      p.moves.push(Object.assign({ name: f[0], half: false }, Object.keys(ov).length ? { ov } : {}));
      continue;
    }
    if (!idx.moves.has(f[0])) {
      S.db.moves.push([
        String(3),
        '#오리지널, #가져옴',
        f[0],
        '',
        '',
        f[1],
        f[2],
        f[3],
        f[4],
        f[5],
        f[6],
        f[7],
        f[8],
        f[9],
        f[10],
        f[11],
        f[12],
        f[13],
        f[15],
        f[16]
      ]);
      S.custom.moves.push(f[0]);
      idx.moves.set(f[0], S.db.moves[S.db.moves.length - 1]);
      added.moves++;
    }
    {
      const r = idx.moves.get(f[0]);
      const ov = {}; /* 11-08: 복사 글의 값이 DB 와 다르면 그 칸만 이 포켓몬 덮어쓰기로 (복사 → 붙여넣기로 ov 가 이어진다) */
      if (r)
        for (const [k, j, i] of [
          ['type', 1, 5],
          ['cat', 2, 6],
          ['pow', 3, 7],
          ['acc', 4, 8],
          ['range', 5, 9],
          ['contact', 6, 10],
          ['prio', 7, 11],
          ['eff', 9, 13]
        ]) {
          const v = String(f[j] ?? '').trim();
          const d = cleanF(nlBr(String(r[i] ?? '')));
          if (v === '' || v === (i === 13 ? brN(d) : d).trim()) continue;
          if (['pow', 'acc', 'prio'].includes(k)) {
            if (isNaN(+v)) continue;
            if (+v === +r[i]) continue;
            ov[k] = +v;
          } else ov[k] = k === 'eff' ? v.slice(0, 1500) : v;
        }
      p.moves.push(Object.assign({ name: f[0], half: false }, Object.keys(ov).length ? { ov } : {}));
    }
  }
  if (added.moves) save(true);
  return p;
}

/* ---------- 세션 노트 연동: 트레이너·파티를 계산된 값과 함께 묶어 복사 ---------- */
function sessionPoke(t, p, types) {
  const useT = n => {
    if (!n || n === '-') return;
    String(n)
      .split(/[()]/)
      .filter(Boolean)
      .forEach(x => {
        const ti = typeInfo(x);
        if (ti) types[ti[0]] = [ti[1], ti[2]];
      });
  };
  const tys = [p.t1, p.t2, p.t3].filter(x => x && x !== '-');
  tys.forEach(useT);
  useT(p.tera);
  const fill = p.pots.map((n, i) => i).filter(i => p.pots[i] && p.pots[i] !== '-');
  const ab = idx.abil && idx.abil.get(p.ability),
    it = itemRow(p);
  const hasBase = p.base.some(v => v !== '' && v != null);
  const moves = p.moves
    .filter(m => m.name)
    .map(m => {
      const r = mvRowOv(m) || [];
      const g = i => r[i] ?? '';
      useT(g(5));
      return {
        name: m.name,
        type: g(5),
        cat: g(6),
        pow: String(g(7)),
        acc: String(g(8)),
        range: g(9),
        contact: g(10),
        prio: String(g(11)),
        eff: brN(g(13)),
        sock: String(g(0))
      };
    });
  return {
    id: p.id,
    name: p.name || '',
    gender: p.gender || '-',
    size: p.size || '',
    lv: lv(t, p),
    types: tys,
    tera: p.tera || '-',
    ability: p.ability || '',
    abilEff: ab ? brN(ab[2]) : '',
    item: p.item || '',
    itemEff: it ? brN(it[4]) : '',
    items2: (p.items2 || [])
      .filter(x => x.item)
      .map(x => {
        const r = itemRow(x);
        return { item: x.item, itemEff: r ? brN(r[4]) : '' };
      }),
    pride: prideOf(p),
    partner: !!p.partner,
    bench: onBench(p) || undefined,
    awaken: awOf(t, p) || undefined,
    base: p.base.map(v => (v === '' || v == null ? '' : +v)),
    stats: hasBase ? [0, 1, 2, 3, 4, 5].map(i => stat(t, p, i)) : [],
    role: roleOf(p) || '',
    pots: fill.map(i => ({ name: String(p.pots[i]).replace(/『|』/g, ''), kind: potKindOf(p, i) || '', eff: brN(potEffOf(p, i)) })),
    excl: p.excl && p.excl.name && p.excl.name !== '전용 포텐셜' ? { name: p.excl.name, eff: brN(p.excl.eff || '') } : null,
    exclX: (p.exclX || []).filter(x => x && x.name).map(x => ({ name: x.name, eff: brN(x.eff || '') })),
    moves,
    memo: p.memo || '',
    image: safeImg(p.image) && p.image.length < 60000 ? p.image : '',
    stands: standsFix(p.stands),
    standActive: +p.standActive || 0,
    np: p.np || '',
    copy: copyText(t, p)
  };
}
function sessionBundle(ts) {
  const types = {};
  const trainers = ts.map(t => ({
    id: t.id,
    name: t.name || '트레이너',
    kind: t.kind === 'npc' ? 'npc' : 'pc',
    image: safeImg(t.image) && t.image.length < 90000 ? t.image : '',
    ranks: Object.assign({}, t.ranks),
    unique: (t.unique || []).filter(u => u && u.name).map(u => ({ name: u.name, eff: brN(u.eff || '') })),
    misag: misagOut(t),
    pokemon: t.pokemon.map(p => sessionPoke(t, p, types))
  }));
  return { kind: 'mkm-session', v: 1, at: Date.now(), from: '망켓몬 제작기', types, trainers };
}
async function copySession(ts) {
  if (!ts.length) return toast('트레이너가 없습니다');
  const s = JSON.stringify(sessionBundle(ts));
  const msg = ts.length === 1 ? `「${ts[0].name}」를 세션 노트용으로 복사했습니다` : `트레이너 ${ts.length}명을 세션 노트용으로 복사했습니다`;
  try {
    await navigator.clipboard.writeText(s);
    toast(msg);
  } catch (e) {
    copyStr(s);
  }
}

/* ---------- 자동화 구문 (js/fx/ 의 fx.js · fx_ui.js · 레디메이드 사전 · 상태 DB — 이 저장소가 원본이고 오레마스 웹툴이 여기서 불러간다) ----------
   포켓몬마다 p.auto[이름] = 구문(DSL 문자열). 오레마스가 시트를 가져갈 때 그대로 읽는다. 같은 이름의 레디메이드가 있으면 구문을 비워 둬도 자동으로 돈다. */
const FX_SRC = (window.MKM_CONFIG && MKM_CONFIG.fxBase) || 'js/fx/';
const FXK = n =>
  String(n || '')
    .replace(/『|』/g, '')
    .trim();
const fxReady = () => !!(window.OM_FX && window.OM_FX_UI);
/* fx_ui 창의 「닫기」(data-x)는 오레마스 창이 알아서 닫지만 제작기 창은 직접 이어 줘야 한다 */
window.OM_APP = window.OM_APP || {
  openModal: h => {
    const l = openModal(h, { wide: true });
    l.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) closeModal();
    });
    return l;
  },
  closeModal: () => closeModal(),
  toast: t => toast(t),
  ST: { role: 'player', state: {} },
  set: async () => false
};
let fxLoadP = null,
  FXST = ''; /* '' 불러오는 중 · ok · fail */
function loadFx() {
  if (fxReady()) return Promise.resolve(true);
  if (fxLoadP) return fxLoadP;
  const one = src =>
    new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = FX_SRC + src + '?v=202701031000cu';
      s.onload = () => res();
      s.onerror = () => rej(new Error(src));
      document.head.appendChild(s);
    });
  FXST = '';
  fxLoadP = (async () => {
    try {
      await one('states.js');
      await one('readymade.js');
      await one('fx.js');
      await one('fx_ui.js');
      await one('itemrule.js');
      try {
        await one('moveauto.js');
      } catch (e) {}
      FXST = 'ok';
      rmInit();
      stInit();
      if (S.ui && S.ui.tab) refreshAll();
      return true;
    } catch (e) {
      console.warn('[구문] 자동화 스크립트를 불러오지 못함', e);
      FXST = 'fail';
      toast('자동화 구문 스크립트를 불러오지 못했습니다 · 「구문 ⟳」을 눌러 다시 시도');
      if (S.ui && S.ui.tab) refreshAll();
      return false;
    }
  })();
  return fxLoadP;
}
function fxRetry() {
  if (fxReady()) return;
  fxLoadP = null;
  toast('구문 스크립트를 다시 불러옵니다…');
  loadFx();
  if (S.ui && S.ui.tab) refreshAll();
}
document.addEventListener(
  'click',
  e => {
    const b = e.target.closest && e.target.closest('[data-fxretry]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    fxRetry();
  },
  true
);
const fxRetryBtn = () =>
  FXST === 'fail'
    ? '<button type="button" class="btn sm ghost" data-fxretry title="자동화 구문 스크립트를 불러오지 못했습니다 — 눌러서 다시 시도">구문 ⟳</button>'
    : '';
/* 오리지널 소지품: DB 에 넣지 않고 그 포켓몬 시트(p.itemOwn)에만 둔다 (10-24 망령). DB 행과 같은 꼴로 돌려준다 */
function ownItem(p) {
  const o = p && p.itemOwn;
  return o && typeof o === 'object' && o.name && o.name === p.item ? o : null;
}
/* 12-25 망령 「오리지널 소지품도 소지품 DB 가 아니라 저기(상세 조정) 넣어서 작동시키는 게」: 시트에 효과 · 구문을 적어 두었으면 DB 에 같은 이름이 있어도 시트 것이 먼저다 */
function ownItemOn(p) {
  const o = ownItem(p);
  return o && (String(o.eff || '').trim() || String(o.auto || '').trim() || !(idx.items && idx.items.get(p.item))) ? o : null;
}
function itemRow(p) {
  if (!p || !p.item) return null;
  const o = ownItemOn(p);
  if (!o) return (idx.items && idx.items.get(p.item)) || null;
  return [o.kind || '오리지널', o.name, '', o.cons ? 'O' : '-', o.eff || '', o.sock || '-', '이 포켓몬만', o.auto || ''];
}
/* 소지품 칸 (10-24 망령): 기본 1칸(p.item) + 조건에 따라 2 · 3번 칸(p.items2 = [{item, itemOwn}]) */
function itemSlotsHtml(p, ti, pi) {
  const X = p.items2 || [];
  const A = (act, k) => `data-act="${act}" data-i="${ti}" data-j="${pi}" data-k="${k}"`;
  return `${X.map((x, k) => {
    const r = itemRow(x),
      ow = ownItemOn(x);
    return `<div class="islot"><span class="islk">소지품 ${k + 2}</span><button class="pickbtn" ${A('pickItemX', k)}>${x.item ? `<b>${esc(x.item)}</b>${ilockChip(x.item)}<span class="sp"></span><span class="faint small">${ow ? '오리지널 · 시트에만' : r ? '소켓 ' + esc(r[5]) : 'DB에 없음'}</span>` : '<span class="ph0">소지품 검색…</span>'}</button><button type="button" class="btn sm ghost danger" ${A('delItemX', k)} aria-label="소지품 ${k + 2}번 칸 지우기" title="이 칸 지우기">×</button></div>
  ${r ? `<div class="effbox"><b>${esc(x.item)}</b> ${rich(r[4])} ${ow ? `<span class="faint">· 오리지널 (이 포켓몬만)${r[3] === 'O' ? ' · 소모품' : ''}</span> <button class="btn sm" ${A('ownItemX', k)}>수정</button>` : r[6] && r[6] !== '-' ? `<span class="faint">· ${esc(r[6])}</span>` : ''}<span class="fxrow">${fxAutoBtn(p, 'item', x.item, ti, pi)}</span></div>` : x.item ? `<div class="effbox"><b>${esc(x.item)}</b> DB에 없는 소지품입니다. <button class="btn sm" ${A('ownItemX', k)}>이 포켓몬만 쓰는 오리지널로 효과 적기</button></div>` : ''}`;
  }).join('')}
 <div class="row islot-add"><button type="button" class="btn sm" data-act="addItemX" data-i="${ti}" data-j="${pi}" ${X.length >= 2 ? 'disabled' : ''}>＋ 소지품 칸</button><span class="small faint">기본 1칸 · 조건에 따라 최대 3칸 (${1 + X.length}/3)</span></div>`;
}
function fxEffOf(p, kind, name, slot) {
  if (kind === 'trait') {
    const r = idx.abil.get(name);
    return r ? r[2] : '';
  }
  if (kind === 'item') {
    const x = name === p.item ? p : (p.items2 || []).find(q => q.item === name);
    const r = x ? itemRow(x) : idx.items.get(name);
    return r ? r[4] : '';
  }
  if (slot === 'excl') return p.excl.eff || '';
  if (typeof slot === 'string' && slot[0] === 'x') {
    const x = (p.exclX || [])[+slot.slice(1)];
    return x ? x.eff : '';
  }
  if (typeof slot === 'number') return potEffOf(p, slot);
  if (typeof slot === 'string' && slot[0] === 'e') {
    const [fk, xi] = slot.slice(1).split('.').map(Number);
    const x = (((p.forms || [])[fk] || {}).exs || [])[xi];
    return x ? x.eff || '' : '';
  } /* 11-26 폼 전용(exs) 구문 */
  if (typeof slot === 'string' && slot[0] === 'f') {
    const [fk, xi] = slot.slice(1).split('.').map(Number);
    const x = ((p.forms || [])[fk] || {}).pots;
    const it = x && x[xi];
    if (it) {
      if (it.eff) return it.eff;
      const r = potRow(it.name);
      return r ? r[2] : '';
    }
    return '';
  }
  const i = p.pots.indexOf(name);
  return i >= 0 ? potEffOf(p, i) : '';
}
function fxRm(kind, name, p) {
  if (!fxReady() || !name) return null;
  try {
    return OM_FX.autoOf({ auto: {}, ...(kind === 'item' && p ? { item: p.item, itemOwn: p.itemOwn, items2: p.items2 } : {}) }, kind, name);
  } catch (e) {
    return null;
  }
}
function fxAutoBtn(p, kind, name, ti, pi, slot) {
  if (!name) return '';
  if (!fxReady()) return fxRetryBtn();
  const K = OM_FX;
  const own = String((p.auto || {})[FXK(name)] || '').trim();
  const base = fxRm(kind, name, p);
  const has = !!own;
  const rmHas = !!(base && base.ops && base.ops.length && !base.manual);
  let ttl = '';
  try {
    ttl = has
      ? K.unparse(K.parse(own).ops).join(' / ')
      : rmHas
        ? '레디메이드 자동: ' + K.unparse(base.ops).join(' / ')
        : base && base.manual
          ? '레디메이드는 있지만 자동화 미지원 (손으로)'
          : '자동화 없음 — 구문을 써 넣을 수 있다';
  } catch (e) {}
  return `<button type="button" class="btn sm fxb ${has ? 'pri' : rmHas ? '' : 'ghost'}" data-act="fx" data-i="${ti}" data-j="${pi}" data-kind="${kind}" data-name="${esc(name)}" data-slot="${slot == null ? '' : esc(String(slot))}" title="${esc(ttl)}">${has ? '구문 ✓' : rmHas ? '자동' : '구문'}</button>`;
}
function fxRmChip(kind, name) {
  const base = fxRm(kind, name);
  if (!base || !base.ops || !base.ops.length) return '';
  let ttl = '';
  try {
    ttl = OM_FX.unparse(base.ops).join(' / ');
  } catch (e) {}
  return `<span class="kindb fx-rm" title="${esc('레디메이드 자동화: ' + ttl)}">${base.manual ? '자동화 (손으로)' : '자동화'}</span>`;
}
function fxOpen(t, p, kind, name, slot) {
  if (!fxReady()) return toast('구문 편집기를 아직 불러오는 중입니다');
  const K = OM_FX;
  const mon = { auto: {} };
  for (const k in p.auto || {}) {
    const v = String(p.auto[k] || '').trim();
    if (v) mon.auto[k] = { dsl: v, ops: K.parse(v).ops };
  }
  OM_FX_UI.openEditor({
    mon,
    kind,
    name,
    text: fxEffOf(p, kind, name, slot),
    save: auto => {
      p.auto = p.auto || {};
      const key = FXK(name);
      if (auto && auto.dsl) p.auto[key] = auto.dsl;
      else delete p.auto[key];
      save();
      refreshTrainer(t);
      toast(auto ? '구문을 저장했습니다' : '구문을 지웠습니다');
    }
  });
}
/* ---------- 시트 템플릿 ---------- */
function stplRankOk(rk, have) {
  if (have == null) return false;
  const ps = String(rk || '')
    .split('~')
    .map(x => RV[strip(x.trim())]);
  if (ps[0] == null || have < ps[0]) return false;
  if (ps.length > 1 && ps[1] != null && have > ps[1]) return false;
  return true;
}
/* 대상: 「전원」 「파트너」 「N체」 「파트너 N체」. 「6체 기준/1인 기준」처럼 「/」로 나누면 1인 기준(2체) 트레이너는 뒤쪽을 씁니다. 1인 기준은 모두 파트너. */
function stplTarget(tg, solo) {
  const sp = String(tg || '')
    .split('/')
    .map(x => x.trim());
  const v = (solo && sp[1] ? sp[1] : sp[0]) || '전원';
  const m = v.match(/(\d+)\s*체/);
  return { partner: /파트너/.test(v) && !solo, cap: m ? +m[1] : Infinity };
}
function stplRows(t) {
  const m = new Map();
  for (const r of S.db.stpl || []) {
    const [q, rk, kind, name, , tg] = r;
    if (!name) continue;
    if (q !== '기본' && !stplRankOk(rk, RV[strip(t && t.ranks ? t.ranks[q] : 'C')])) continue;
    m.set(name, { kind: kind || '', name, tg: tg || '전원' });
  }
  if (isMong(t)) for (const r of mongRows(t)) m.set(r.name, r);
  return [...m.values()];
}
function stplCount(q) {
  const h = {};
  q.pots.forEach((n, i) => {
    if (!n) return;
    const k = potKindOf(q, i);
    const g = k ? potGroup(k) : n;
    h[g] = (h[g] || 0) + 1;
  });
  return h;
}
function applySheetTpl(t, p) {
  const all = stplRows(t).sort((a, b) => String(a.kind).localeCompare(String(b.kind), 'ko', { numeric: true }));
  const grp = r => (r.kind ? potGroup(r.kind) : r.name);
  const pos = {},
    nth = {};
  all.forEach(r => {
    const g = grp(r);
    pos[g] = (pos[g] || 0) + 1;
    nth[r.name] = pos[g];
  });
  const sibs = ((t && t.pokemon) || []).filter(x => x !== p && x.id !== p.id).map(stplCount);
  const rows = all.filter(r => {
    const tg = stplTarget(r.tg, soloN(t) === 2);
    if (tg.partner && !p.partner) return false;
    if (tg.cap < Infinity) {
      const g = grp(r);
      if (sibs.filter(h => (h[g] || 0) >= nth[r.name]).length >= tg.cap) return false;
    }
    return true;
  });
  const have = stplCount(p);
  const names = new Set(p.pots.filter(Boolean));
  const byG = {};
  rows.forEach(r => {
    (byG[grp(r)] = byG[grp(r)] || []).push(r);
  });
  const add = [];
  for (const r of rows) {
    const g = grp(r);
    if (names.has(r.name)) continue;
    const list = byG[g];
    const deficit = list.length - (have[g] || 0);
    if (deficit <= 0) continue;
    if (list.indexOf(r) < list.length - deficit) continue;
    add.push(r);
  }
  let n = 0;
  for (const r of add) {
    const i = p.pots.findIndex(x => !x);
    if (i < 0) break;
    const row = potRow(r.name);
    p.pots[i] = r.name;
    p.potEff[i] = '';
    p.potKind[i] = row && row[0] === r.kind ? '' : r.kind;
    n++;
  }
  return n;
}
const STPL_SKIP = ['와일드', '와일드 보스', '디멘션 보스'];
function stplApplyAll() {
  let n = 0,
    k = 0;
  for (const t of S.trainers)
    for (const p of t.pokemon || []) {
      if (p.pots.some(x => STPL_SKIP.includes(x))) continue;
      const a = applySheetTpl(t, p);
      if (a) {
        n += a;
        k++;
      }
    }
  return [n, k];
}

/* ── 조각 05_model.js — 모델 · 기술 범위 그림 ── */
/* ---------- 모델 ---------- */
function newPoke() {
  return {
    id: uid(),
    open: true,
    tab: 'base',
    name: '',
    gender: '-',
    size: '',
    pride: '',
    egg1: '-',
    egg2: '-',
    t1: '-',
    t2: '-',
    t3: '-',
    tera: '-',
    ability: '',
    item: '',
    dist: 0,
    base: Array(6).fill(''),
    ev: Array(6).fill(''),
    pots: Array(20).fill(''),
    potEff: Array(20).fill(''),
    potKind: Array(20).fill(''),
    excl: { name: '', eff: '' },
    exclX: [],
    moves: [],
    sockMax: '',
    memo: '',
    image: '',
    stands: [],
    standActive: 0,
    np: '',
    partner: false,
    awaken: '',
    auto: {},
    forms: [],
    fields: []
  };
}
function fixP(p) {
  const n = newPoke();
  for (const k in n) if (p[k] == null) p[k] = n[k];
  for (const k of ['pots', 'potEff', 'potKind']) while (p[k].length < 20) p[k].push('');
  p.moves = (p.moves || []).filter(m => m && m.name);
  p.exclX = (Array.isArray(p.exclX) ? p.exclX : [])
    .filter(x => x && typeof x === 'object')
    .map(x => ({ name: String(x.name || ''), eff: String(x.eff || '') }));
  delete p.iv;
  delete p.nature;
  if (Array.isArray(p.ivs) && p.ivs.length === 6) p.ivs = ivNorm(p.ivs, p); /* 11-26 분류 고정(천부 · 금관)도 여기서 */
  else delete p.ivs;
  if (p.ivLog && typeof p.ivLog !== 'object') delete p.ivLog;
  {
    const R = ivRollsOf(p);
    if (R && R.length) p.ivRolls = { rolls: R, x: +p.ivRolls.x || 0, r: +p.ivRolls.r || 0 };
    else delete p.ivRolls;
  }
  p.image = safeImg(p.image);
  p.stands = standsFix(p.stands);
  p.np = /^https?:\/\//.test(String(p.np || '')) ? String(p.np) : '';
  p.fields = fieldsFix(p.fields);
  if (!(+p.standActive >= 0) || +p.standActive >= p.stands.length) p.standActive = 0;
  p.potKind = p.potKind.map(k => (k ? normKind(k) : ''));
  if (!p.auto || typeof p.auto !== 'object') p.auto = {};
  if (p.tune) tuneOf(p);
  p.forms = (Array.isArray(p.forms) ? p.forms : []).filter(f => f && typeof f === 'object').map(fixForm);
  p.items2 = (Array.isArray(p.items2) ? p.items2 : [])
    .filter(x => x && typeof x === 'object')
    .slice(0, 2)
    .map(x => Object.assign({ item: String(x.item || '') }, x.itemOwn && typeof x.itemOwn === 'object' ? { itemOwn: x.itemOwn } : {}));
  if (!p.id) p.id = uid();
  return p;
}
/* 폼체인지·메가진화: 오레마스 배틀에서 바꿔 들어갈 모습 (이름·타입·특성·종족치·그림) */
const FORM_KINDS = ['폼체인지', '메가진화', '원시회귀', '일루젼', '기타'];
function newForm() {
  return {
    name: '',
    kind: '폼체인지',
    t1: '-',
    t2: '-',
    ability: '',
    base: Array(6).fill(''),
    image: '',
    cond: '',
    revert: true,
    pots: [],
    mvs: [],
    mvRep: false
  };
} /* 11-14 mvs: 폼일 때 바뀌는 기술 [{from:원래 기술 이름('' = 추가), to:새 기술}] · 11-26 망령 「아예 교체 될 수도 있도록」 mvRep: 원래 기술은 다 빼고 이 폼 기술(mvs 의 to)만 */
function fixForm(f) {
  const n = newForm();
  for (const k in n) if (f[k] == null) f[k] = n[k];
  f.base = Array.from({ length: 6 }, (_, i) => String((f.base || [])[i] ?? ''));
  f.image = safeImg(f.image);
  f.revert = !!f.revert;
  f.pots = (Array.isArray(f.pots) ? f.pots : [])
    .filter(x => x && typeof x === 'object')
    .map(x =>
      Object.assign(
        { slot: Math.max(0, Math.min(19, +x.slot || 0)), name: String(x.name || ''), eff: String(x.eff || '') },
        String(x.auto || '').trim() ? { auto: String(x.auto).trim().slice(0, 1500) } : {}
      )
    );
  f.mvs = (Array.isArray(f.mvs) ? f.mvs : [])
    .filter(x => x && typeof x === 'object')
    .map(x => ({ from: String(x.from || ''), to: String(x.to || '') }));
  f.exs = (Array.isArray(f.exs) ? f.exs : [])
    .filter(x => x && typeof x === 'object')
    .slice(0, 6)
    .map(x =>
      Object.assign(
        { name: String(x.name || ''), eff: String(x.eff || '') },
        String(x.auto || '').trim() ? { auto: String(x.auto).trim().slice(0, 1500) } : {}
      )
    );
  f.exRep = !!f.exRep;
  f.mvRep = !!f.mvRep;
  return f;
} /* 11-14 exs: 이 폼일 때만 생기는 전용 포텐셜 · exRep: 원래 전용은 쓰지 않음 */
/* 11-26 05:38 망령 「폼체인지 포텐셜에 추천기나 구문 제작」: 공유 폼(트레이너 sforms)의 교체 포텐셜 · 전용 칸은 구문을 그 칸(x.auto)에 둔다 — 개별 포켓몬 폼은 예전처럼 p.auto(이름) */
function fxFormBtn(ti, pi, k, fk, xi, x) {
  if (!x || !x.name) return '';
  if (!fxReady()) return fxRetryBtn();
  const has = !!String(x.auto || '').trim();
  let ttl = '자동화 없음 — 구문을 써 넣거나 추천을 받을 수 있다';
  try {
    if (has) ttl = OM_FX.unparse(OM_FX.parse(x.auto).ops).join(' / ');
  } catch (e) {}
  return `<button type="button" class="btn sm fxb ${has ? 'pri' : 'ghost'}" data-act="fxForm" data-i="${ti}" data-j="${pi}" data-k="${k}" data-fk="${fk}" data-x="${xi}" title="${esc(ttl)}">${has ? '구문 ✓' : '구문'}</button>`;
}
function formFromOld(r) {
  const mega = r[10] === 'O';
  return fixForm({
    name: r[1],
    kind: mega ? '메가진화' : '폼체인지',
    t1: r[3] || '-',
    t2: r[4] || '-',
    ability: abilName(r[5]),
    base: r.slice(11, 17).map(v => String(v ?? '')),
    revert: !mega
  });
}
/* 11-14 망령 「고유로 기능 확장처럼 아군 전원에게 공유시키는 폼체인지」: SH=1 이면 트레이너의 공유 폼(t.sforms) — 같은 편집 칸을 쓰되 data-j="s" · 경로 T.i.sforms.k. 오레마스에서 이 트레이너의 모든 포켓몬 폼 목록 뒤에 붙는다 */
const SF_P = () => ({
  base: Array(6).fill(''),
  pots: Array(20).fill(''),
  potEff: Array(20).fill(''),
  potKind: Array(20).fill(''),
  moves: [],
  forms: []
});
function formsHtml(t, ti, p, pi, P, SH) {
  const FK = SH ? 'sforms' : 'forms';
  if (SH) p = Object.assign(SF_P(), { forms: t.sforms || [] });
  const fs = p.forms || [];
  const types = S.db.types.map(x => x[0]);
  const A = (act, k) => `data-act="${act}" data-i="${ti}" data-j="${pi}"${k != null ? ` data-k="${k}"` : ''}`;
  return `<div class="${SH ? 'mksp' : 'panel'} fmp"><h3>${SH ? '공유 폼체인지 <span class="small muted" style="font-weight:400">PT 전원이 쓸 수 있는 폼 — 오레마스에서 이 트레이너의 모든 포켓몬 폼 목록에 붙는다 · 비워 둔 칸(이름 · 타입 · 특성 · 종족치)은 그 포켓몬 것 그대로</span>' : '폼체인지 · 메가진화'}<span class="sp"></span><button class="btn sm" ${A('addFormOld')} title="올드 타입 일람(메가진화·리전 폼 등)의 타입·특성·종족치를 채웁니다">+ 일람에서</button><button class="btn sm" ${A('addForm')}>+ 빈 폼</button></h3>
 ${
   fs.length
     ? fs
         .map((f, k) => {
           const F = `${P}.${FK}.${k}`;
           const ab = idx.abil.get(f.ability);
           const tot = f.base.reduce((a, b) => a + (+b || 0), 0);
           return `<div class="fmrow" data-fdrop="${ti}.${pi}.${k}"><div class="fmhd"><div class="fmimgb ${safeImg(f.image) ? '' : 'none'}" ${A('fimgPick', k)} role="button" tabindex="0" data-kbd title="폼 그림 넣기 — 클릭 · 끌어다 놓기 · 붙여넣기 (이 폼 칸 위에서 Ctrl+V)">${safeImg(f.image) ? `<img src="${safeImg(f.image)}" alt="">` : '<span>그림<br>＋</span>'}</div>${inp(F + '.name', f.name, { ph: '폼 이름 (예: 메가 리자몽 X)' })}${sel(F + '.kind', f.kind, FORM_KINDS)}<button class="btn sm ghost" ${A('delForm', k)} title="이 폼 지우기">✕</button></div>
  <div class="fmgrid"><label class="lbl">타입1${sel(F + '.t1', f.t1, types)}</label><label class="lbl">타입2${sel(F + '.t2', f.t2, types)}</label><div class="lbl" style="grid-column:span 2">특성<button class="pickbtn" ${A('pickFormAbil', k)}>${f.ability ? `<b>${esc(f.ability)}</b>${ab ? '' : '<span class="sp"></span><span class="faint small">DB에 없음</span>'}` : '<span class="ph0">그대로 (원래 특성)</span>'}</button>${f.ability && !SH ? fxAutoBtn(p, 'trait', f.ability, ti, pi) : ''}</div></div>
  <div class="fmst">${STATS.map((sn, i) => `<label><span>${sn}</span>${inp(`${F}.base.${i}`, f.base[i], { num: 1, ph: String(p.base[i] || '') })}</label>`).join('')}<span class="small muted">합 <b class="num">${tot}</b></span></div>
  <div class="fmpots"><div class="row small"><b>포텐셜 교체</b><span class="muted">이 폼일 때만 바뀌는 칸 (종족·속별 등)</span><span class="sp"></span><button class="btn sm" ${A('addFormPot', k)}>+ 교체 칸</button></div>
   ${f.pots
     .map((x, xi) => {
       const r = potRow(x.name);
       return `<div class="fmpot">${`<select data-p="${F}.pots.${xi}.slot">${SLOTS.map((sn, si) => `<option value="${si}" ${si === +x.slot ? 'selected' : ''}>${SH ? `#${si + 1} 칸` : `#${si + 1} ${esc((p.pots[si] && potKindP(potKindOf(p, si)).lab) || sn)} · ${esc(p.pots[si] || '빈 칸')}`}</option>`).join('')}</select>`}<span class="faint">→</span><span class="fmpn">${inp(`${F}.pots.${xi}.name`, x.name, { ph: '새 포텐셜 이름 (직접 입력 가능)' })}<button class="btn sm" ${A('pickFormPot', k)} data-x="${xi}" title="포텐셜 DB에서 고르기">DB</button>${x.name ? (SH ? fxFormBtn(ti, pi, k, 'p', xi, x) : fxAutoBtn(p, 'pot', x.name, ti, pi, 'f' + k + '.' + xi)) : ''}</span><button class="btn sm ghost" ${A('delFormPot', k)} data-x="${xi}">✕</button>
    <textarea class="fmpeff" data-p="${F}.pots.${xi}.eff" rows="2" placeholder="${esc(r ? String(r[2]).replace(/<br\s*\/?>/gi, ' ') : '효과를 적어 주세요')}">${esc(x.eff)}</textarea>${r ? '' : x.name ? '<div class="small faint fmpeff">DB에 없는 포텐셜 — 효과를 직접 적어 두면 배틀에서 그대로 보입니다</div>' : ''}</div>`;
     })
     .join('')}</div>
  <div class="fmpots fmmvs"><div class="row small"><b>기술 교체</b><span class="muted fmmv-n">이 폼일 때만 바뀌는 기술 — 오레마스에서 폼이 바뀌면 그쪽 기술이 된다</span><span class="muted fmmv-r">원래 기술은 모두 빠지고 아래 기술만 남는다</span><span class="sp"></span><label class="small row" style="gap:4px" title="켜면 원래 기술을 하나도 쓰지 않고, 아래 적은 기술만 이 폼의 기술이 된다"><input type="checkbox" class="fmmvrep" data-p="${F}.mvRep" ${f.mvRep ? 'checked' : ''}> 기술 전부 교체</label><button class="btn sm" ${A('addFormMv', k)}>+ 교체 기술</button></div>
   ${(f.mvs || [])
     .map((x, xi) => {
       const has = !x.to || idx.moves.has(x.to);
       const names = (p.moves || []).map(m => m && m.name).filter(Boolean);
       return `<div class="fmpot"><select class="fmmvfrom" data-p="${F}.mvs.${xi}.from"><option value="" ${x.from ? '' : 'selected'}>(추가 — 원래 기술은 그대로)</option>${names.map(n => `<option value="${esc(n)}" ${n === x.from ? 'selected' : ''}>${esc(n)}</option>`).join('')}${x.from && !names.includes(x.from) ? `<option value="${esc(x.from)}" selected>${esc(x.from)} (지금 없는 기술)</option>` : ''}</select><span class="faint fmmvfrom">→</span><span class="fmpn">${inp(`${F}.mvs.${xi}.to`, x.to, { ph: '새 기술 이름' })}<button class="btn sm" ${A('pickFormMv', k)} data-x="${xi}" title="기술 DB에서 고르기">DB</button></span><button class="btn sm ghost" ${A('delFormMv', k)} data-x="${xi}">✕</button>${has ? '' : '<div class="small faint fmpeff">DB에 없는 기술</div>'}</div>`;
     })
     .join('')}</div>
  <div class="fmpots"><div class="row small"><b>전용 포텐셜</b><span class="muted">이 폼일 때만 생기는 전용 — 오레마스에서 폼이 바뀌면 전용 칸에 붙는다</span><span class="sp"></span><label class="small row" style="gap:4px"><input type="checkbox" data-p="${F}.exRep" ${f.exRep ? 'checked' : ''}> 원래 전용은 쓰지 않음</label><button class="btn sm" ${A('addFormEx', k)}>+ 전용</button></div>
   ${(f.exs || []).map((x, xi) => `<div class="fmpot"><span class="fmpn">${inp(`${F}.exs.${xi}.name`, x.name, { ph: '전용 포텐셜 이름' })}${x.name ? (SH ? fxFormBtn(ti, pi, k, 'e', xi, x) : fxAutoBtn(p, 'pot', x.name, ti, pi, 'e' + k + '.' + xi)) : ''}</span><button class="btn sm ghost" ${A('delFormEx', k)} data-x="${xi}">✕</button><textarea class="fmpeff" data-p="${F}.exs.${xi}.eff" rows="2" placeholder="효과를 적어 주세요 (【1/시】… / …)">${esc(x.eff)}</textarea></div>`).join('')}</div>
  <div class="fmgrid"><label class="lbl" style="grid-column:span 2">조건 · 메모${inp(F + '.cond', f.cond, { ph: '예: 메가스톤 지니고 1회 / HP 절반 이하' })}</label><div class="lbl" style="grid-column:span 2">그림<span class="row fmimgr">${inp(F + '.image', /^data:/.test(f.image) ? '' : f.image, { ph: /^data:/.test(f.image) ? '(올린 그림)' : 'https://… 또는 파일 · 끌어다 놓기 (비우면 원래 그림)' })}<button class="btn sm" ${A('fimgPick', k)}>파일</button>${f.image ? `<button class="btn sm ghost" ${A('fimgDel', k)} title="그림 지우기 — 원래 그림을 쓴다">✕</button>` : ''}</span></div></div>
  <label class="row small"><input type="checkbox" data-p="${F}.revert" ${f.revert ? 'checked' : ''}> 교대(퇴장)하면 원래 모습으로 돌아온다 (메가진화는 보통 끔)</label></div>`;
         })
         .join('')
     : '<div class="small muted">배틀에서 바꿀 모습을 적어 두면 오레마스 배틀에서 폼체인지·메가진화했다가 돌아올 수 있습니다. 비운 종족치·특성·그림은 원래 것을 씁니다.</div>'
 }</div>`;
}
const standsFix = a =>
  (Array.isArray(a) ? a : [])
    .filter(x => x && typeof x === 'object' && /^https?:\/\//.test(String(x.src || '')))
    .map(x =>
      Object.assign(
        { label: String(x.label || '기본').slice(0, 40), src: String(x.src), point: +x.point || 0 },
        x.kind === 'stand' || x.kind === 'portrait' ? { kind: x.kind } : {},
        window.OM_STANDS.extra(x)
      )
    );
/* 필드 전개 (오레마스 배틀 뒤에 까는 무대) — 트레이너·포켓몬 각자의 능력. [{type:0 필드|1 스타디움|2 이계, name, loc, img, eff, count(-1 무한), color(타입 영문)}] */
const FLD_KINDS = ['필드', '스타디움', '이계'];
/* 11-09 망령 「필드에도 구문」: auto = {deploy · start · end · entry · hold · who} (js/fx/fx_ui.js fieldAutoBox 와 같은 정리 — 그 스크립트가 아직 없어도 지우지 않게 여기서도) */
const FLD_AK = ['deploy', 'start', 'end', 'entry', 'use', 'hold'];
const fldAutoN = a => {
  if (!a || typeof a !== 'object') return null;
  const o = {};
  for (const k of FLD_AK) {
    const v = String(a[k] == null ? '' : a[k])
      .replace(/\r/g, '')
      .trim();
    if (v) o[k] = v.slice(0, 4000);
  }
  if (!Object.keys(o).length) return null;
  if (a.who === 'own' || a.who === 'foe') o.who = a.who;
  return o;
};
const fieldsFix = a =>
  (Array.isArray(a) ? a : [])
    .filter(x => x && typeof x === 'object' && String(x.name || '').trim())
    .map(x =>
      Object.assign(
        {
          type: [0, 1, 2].includes(+x.type) ? +x.type : 0,
          name: String(x.name).trim().slice(0, 60),
          loc: String(x.loc || '').slice(0, 60),
          img: String(x.img || '').slice(0, 600),
          eff: String(x.eff || '').slice(0, 4000),
          count: +x.count > 0 ? Math.min(99, Math.round(+x.count)) : -1,
          color: String(x.color || '').slice(0, 20)
        },
        fldAutoN(x.auto) ? { auto: fldAutoN(x.auto) } : {},
        [1, 2].includes(+x.h) ? { h: +x.h } : {}
      )
    ); /* 11-15 망령 「필드 전개에 H」: h 1 = H 는 필드 효과를 받지 않음 · 2 = H 의 상대가 받는 효과는 무효 (전개 때 H 파티 기본값 = 주인) */
const fldTypeKo = en => {
  const r = (S.db.types || []).find(x => x[3] === en);
  return r ? r[0] : '';
};
function fieldsHtml(o, D, who) {
  const L = o.fields || [];
  return `<div class="mkflds"><div class="row" style="gap:6px;align-items:baseline"><b class="small">필드 전개</b><span class="small muted">${who === 't' ? '이 트레이너가' : '이 포켓몬이'} 오레마스 배틀에서 직접 펼치는 필드 · 스타디움 · 이계</span><span class="sp"></span><button type="button" class="btn sm" data-act="fldAdd" ${D}>+ 필드</button></div>
 ${
   L.length
     ? `<div class="mkfl">${L.map((f, k) => {
         const ti = typeInfo(fldTypeKo(f.color));
         const img = /^https?:\/\//.test(f.img) ? f.img : '';
         return `<div class="mkf" tabindex="0" role="button" data-kbd data-act="fldEdit" ${D} data-k="${k}"><div class="mkfp" ${img ? `style="background-image:url('${esc(img)}')"` : ''}>${img ? '' : esc(f.img ? '배경: ' + f.img : '그림 없음')}</div><div class="mkfb"><div class="row" style="gap:5px;flex-wrap:wrap"><span class="mkfk k${f.type}">${FLD_KINDS[f.type]}</span><b>《${esc(f.name)}》</b>${ti ? `<span class="chip" style="background:${safeCss(ti[1]) || 'var(--sunk2)'}">${esc(ti[0])}</span>` : ''}<span class="small muted">${esc(f.loc || '')}${f.loc ? ' · ' : ''}${f.count > 0 ? f.count + '턴' : '무한'}</span>${+f.h ? `<span class="kindb" title="${+f.h === 1 ? 'H 는 필드 효과를 받지 않음' : 'H 의 상대가 받는 효과는 무효'}">H ${+f.h === 1 ? '받지 않음' : '상대 무효'}</span>` : ''}${
           f.auto
             ? `<span class="kindb" title="자동화 구문: ${esc(
                 Object.keys(f.auto)
                   .filter(x => x !== 'who')
                   .map(
                     x =>
                       ({ deploy: '전개 시', start: '턴 개시 시', end: '턴 종료 시', entry: '등장 시', use: '소지품 소모 시', hold: '필드 동안' })[x]
                   )
                   .join(' · ')
               )}">구문 ✓</span>`
             : ''
         }</div><div class="small mkfe">${esc(f.eff || '효과 글 없음')}</div></div><button type="button" class="btn sm ghost danger" data-act="fldDel" ${D} data-k="${k}" aria-label="필드 지우기">✕</button></div>`;
       }).join('')}</div>`
     : '<div class="small faint" style="margin-top:4px">아직 없음 — 「+ 필드」로 넣으면 배틀의 「필드 전개」에서 주인이 펼칠 수 있다</div>'
 }</div>`;
}
/* 필드 등록 · 수정 창 (10-22 망령: 꾸미기) — 오른쪽에 오레마스 「필드 전개」 컷인 · 로그 카드 미리보기, 그림은 끌어다 놓기 · 붙여넣기 · 파일 · 주소 */
const FLD_EN = ['FIELD', 'STADIUM', 'ANOTHER WORLD'];
const lightCol = c => {
  const m = String(c || '').match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return false;
  let h = m[1];
  if (h.length === 3) h = [...h].map(x => x + x).join('');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
};
function openFieldEditor(o, k, done) {
  const isNew = k == null;
  const f = isNew ? { type: 0, name: '', loc: '', img: '', eff: '', count: -1, color: '' } : Object.assign({}, o.fields[k]);
  const types = (S.db.types || []).filter(x => x[3] && x[0] && x[0] !== '-');
  let busy = false;
  const l = openModal(
    `<div class="mhead"><h2>${isNew ? '필드 추가' : '필드 수정'}</h2><span class="small muted">${esc(o.name || '')}</span><span class="sp"></span><button class="btn ghost" data-x="no">닫기</button></div><div class="mbody"><div class="fed">
  <div class="fedf">
   <div class="lbl">종류</div><div class="row fedk" style="gap:6px">${FLD_KINDS.map((n, i) => `<button type="button" class="btn sm k${i} ${f.type === i ? 'on' : ''}" data-fk="${i}">${n}</button>`).join('')}</div>
   <label class="lbl">이름<input id="fe-n" value="${esc(f.name)}" placeholder="예) 세가지 재앙" maxlength="60" autocomplete="off"></label>
   <div class="row" style="gap:10px;flex-wrap:nowrap"><label class="lbl" style="flex:2;min-width:0">지역<input id="fe-l" value="${esc(f.loc)}" placeholder="예) 재앙, 종말" maxlength="60" autocomplete="off"></label><label class="lbl" style="flex:1;min-width:0">지속 턴<input id="fe-c" type="number" min="1" max="99" value="${f.count > 0 ? f.count : ''}" placeholder="비우면 무한"></label></div>
   <label class="lbl">H <span class="small faint" style="font-weight:400">전개할 때 H 파티(기본 = 펼친 주인)를 정한다 — 오레마스 전개 창에서 바꿀 수 있다</span><select id="fe-h">${['없음', 'H 는 필드 효과를 받지 않음', 'H 의 상대가 받는 효과는 무효 (H 편만 받음)'].map((n, i) => `<option value="${i}" ${(+f.h || 0) === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
   <div class="lbl">색상 타입 <span class="small faint" style="font-weight:400">컷인 띠 · 카드 테두리 색</span></div>
   <div class="fedc"><button type="button" class="fedc1 none" data-fc="" title="없음">✕</button>${types.map(x => `<button type="button" class="fedc1" data-fc="${esc(x[3])}" title="${esc(x[0])}" style="background:${safeCss(x[1]) || 'var(--sunk2)'}${lightCol(x[1]) ? ';color:#1d2433;text-shadow:none' : ''}">${esc(x[0])}</button>`).join('')}</div>
   <div class="lbl">그림 <span class="small faint" style="font-weight:400">끌어다 놓기 · 붙여넣기(Ctrl+V) · 파일 · 주소 https://… · 오레마스 배경 목록 이름</span></div>
   <div class="feddrop" id="fe-d" tabindex="0" role="button" data-kbd title="눌러서 파일 고르기"><span id="fe-dt">여기에 그림을 끌어다 놓거나 눌러서 고르기</span></div>
   <div class="row" style="gap:4px;flex-wrap:nowrap"><input id="fe-i" value="${esc(f.img)}" placeholder="https://… 또는 배경 이름" style="flex:1;min-width:0" autocomplete="off"><button type="button" class="btn sm ghost" id="fe-c" title="포트레이트 따기에서 자른 뒤 올린다">✂</button><button type="button" class="btn sm ghost" id="fe-x" title="그림 지우기">✕</button><input type="file" id="fe-f" accept="image/*" hidden></div>
   <div class="lbl">효과 <span class="small faint" style="font-weight:400">한 줄에 하나 — 배틀 로그 카드에 그대로 나온다</span><span class="sp"></span><button type="button" class="btn xs" id="fe-num" title="줄 앞에 ① ② ③ … 를 붙인다">① 번호 매기기</button></div>
   <textarea id="fe-e" rows="6" placeholder="① …&#10;② …">${esc(f.eff)}</textarea>
   <div id="fe-a"></div>
  </div>
  <div class="fedp"><div class="small muted">미리보기 — 오레마스 「필드 전개」</div><div id="fe-p"></div></div>
 </div></div><div class="mfoot"><span class="small faint">Ctrl+Enter 로 ${isNew ? '추가' : '저장'}</span><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" id="fe-ok">${isNew ? '추가' : '저장'}</button></div>`,
    { wide: true }
  );
  const st = { type: f.type, color: f.color };
  /* 11-09 자동화 구문 칸 (js/fx/fx_ui.js fieldAutoBox) — 스크립트가 늦게 오면 온 뒤에 그린다 */ let FAB = null;
  const fabDraw = () => {
    const h = $('#fe-a', l);
    if (!h || FAB) return;
    if (window.OM_FX_UI && OM_FX_UI.fieldAutoBox) {
      FAB = OM_FX_UI.fieldAutoBox(h, f.auto, { toast });
    } else {
      h.innerHTML = `<div class="small faint" style="margin-top:8px">⚙ 자동화 구문 칸을 불러오는 중…${f.auto ? ' (지금 구문은 그대로 남는다)' : ''}</div>`;
    }
  };
  fabDraw();
  if (!FAB)
    loadFx()
      .then(fabDraw)
      .catch(() => {});
  const prev = () => {
    const u = $('#fe-i', l).value.trim();
    const img = /^https?:\/\//.test(u) ? u : '';
    const ti = typeInfo(fldTypeKo(st.color));
    const col = ti ? safeCss(ti[1]) : '';
    const name = $('#fe-n', l).value.trim() || '이름 없음',
      loc = $('#fe-l', l).value.trim(),
      cnt = +$('#fe-c', l).value;
    const eff = $('#fe-e', l)
      .value.replace(/\r/g, '')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
    $('#fe-p', l).innerHTML =
      `<div class="fedcut k${st.type}" style="${col ? `--fc:${col}` : ''}"><div class="fedbar"></div><div class="fedimg" ${img ? `style="background-image:url('${esc(img)}')"` : ''}>${img ? '' : `<span>${u ? '「' + esc(u) + '」 — 배경 목록 이름은 오레마스에서 보인다' : '그림 없음'}</span>`}<div class="fedtx"><div class="fedkn">${FLD_EN[st.type]}</div><div class="fednm">《${esc(name)}》</div>${loc ? `<div class="fedlc">${esc(loc)}</div>` : ''}<div class="fedlc">${esc(o.name || '')}</div></div></div><div class="fedbar"></div></div>
   <div class="fedlog k${st.type}" style="${col ? `--fc:${col}` : ''}"><div class="row" style="gap:6px;flex-wrap:wrap"><span class="mkfk k${st.type}">${FLD_KINDS[st.type]}</span><b>《${esc(name)}》</b>${ti ? `<span class="chip" style="background:${col || 'var(--sunk2)'}">${esc(ti[0])}</span>` : ''}<span class="small muted">${cnt > 0 ? cnt + '턴' : '무한'}</span></div>${eff.length ? `<div class="small fedeff">${eff.map(x => `<div>${esc(x)}</div>`).join('')}</div>` : '<div class="small faint">효과 글 없음</div>'}</div>`;
    l.querySelectorAll('[data-fk]').forEach(b => b.classList.toggle('on', +b.dataset.fk === st.type));
    l.querySelectorAll('[data-fc]').forEach(b => b.classList.toggle('on', b.dataset.fc === st.color));
    $('#fe-dt', l).textContent = busy ? '올리는 중…' : img ? '다른 그림을 끌어다 놓거나 눌러서 바꾸기' : '여기에 그림을 끌어다 놓거나 눌러서 고르기';
    $('#fe-d', l).classList.toggle('has', !!img);
  };
  for (const id of ['#fe-n', '#fe-l', '#fe-c', '#fe-e', '#fe-i']) $(id, l).addEventListener('input', prev);
  prev();
  l.querySelectorAll('[data-fk]').forEach(
    b =>
      (b.onclick = () => {
        st.type = +b.dataset.fk;
        prev();
      })
  );
  l.querySelectorAll('[data-fc]').forEach(
    b =>
      (b.onclick = () => {
        st.color = b.dataset.fc;
        prev();
      })
  );
  const up = async fl => {
    if (!fl) return;
    if (!/^image\//.test(fl.type)) return toast('그림 파일만');
    if (fl.size > 8 * 1024 * 1024) return toast('8MB 이하만');
    busy = true;
    prev();
    try {
      $('#fe-i', l).value = await putImg(`fields/${o.id}_${Date.now().toString(36)}`, fl);
      toast('올렸습니다');
    } catch (e) {
      toast('올리지 못했습니다: ' + e.message);
    }
    busy = false;
    prev();
  };
  $('#fe-d', l).onclick = () => $('#fe-f', l).click();
  $('#fe-f', l).onchange = ev => {
    const fl = ev.target.files[0];
    ev.target.value = '';
    up(fl);
  };
  $('#fe-c', l).onclick = () => cutImage('필드 그림', $('#fe-i', l).value, up);
  $('#fe-x', l).onclick = () => {
    $('#fe-i', l).value = '';
    prev();
  };
  const box = $('.mbox', l) || l;
  const dz = $('#fe-d', l);
  box.addEventListener('dragover', e => {
    if ([...((e.dataTransfer && e.dataTransfer.items) || [])].some(x => x.kind === 'file')) {
      e.preventDefault();
      dz.classList.add('over');
    }
  });
  box.addEventListener('dragleave', e => {
    if (e.target === dz) dz.classList.remove('over');
  });
  box.addEventListener('drop', e => {
    dz.classList.remove('over');
    const fl = e.dataTransfer && [...e.dataTransfer.files].find(x => /^image\//.test(x.type));
    if (fl) {
      e.preventDefault();
      e.stopPropagation();
      up(fl);
      return;
    }
    const u = e.dataTransfer && (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain'));
    if (u && /^https?:\/\//.test(u.trim())) {
      e.preventDefault();
      $('#fe-i', l).value = u.trim().split('\n')[0];
      prev();
    }
  });
  box.addEventListener('paste', e => {
    const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.type.startsWith('image/'));
    if (it) {
      e.preventDefault();
      e.stopPropagation();
      up(it.getAsFile());
    }
  });
  $('#fe-num', l).onclick = () => {
    const N = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
    const ta = $('#fe-e', l);
    let i = 0;
    ta.value = ta.value
      .replace(/\r/g, '')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean)
      .map(x => (N[i++] || '') + x.replace(/^[①-⑳]\s*/, ''))
      .join('\n');
    prev();
  };
  l.querySelectorAll('[data-x="no"]').forEach(b => (b.onclick = () => closeModal()));
  const ok = () => {
    if (busy) return toast('그림을 올리는 중입니다');
    const name = $('#fe-n', l).value.trim();
    if (!name) {
      toast('이름을 적어 주세요');
      $('#fe-n', l).focus();
      return;
    }
    const v = fieldsFix([
      {
        type: st.type,
        name,
        loc: $('#fe-l', l).value.trim(),
        img: $('#fe-i', l).value.trim(),
        eff: $('#fe-e', l).value.replace(/\r/g, '').trim(),
        count: +$('#fe-c', l).value,
        color: st.color,
        h: +$('#fe-h', l).value || 0,
        auto: FAB ? FAB.get() : f.auto
      }
    ])[0];
    o.fields = o.fields || [];
    if (isNew) o.fields.push(v);
    else o.fields[k] = v;
    closeModal();
    done && done();
    toast(isNew ? '필드를 넣었습니다' : '고쳤습니다');
  };
  $('#fe-ok', l).onclick = ok;
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      ok();
    }
  });
}
/* 덱 관리 (10-26 망령) — 트레이너가 가진 카드 덱. 카드는 DB 관리 「카드 DB」에서 고른다. t.deck = [{n 카드 이름, q 장수}] · t.deckName */
/* 11-03 은열쇠 덱 검사: 준비 6 + 열쇠 2 = 8장 기준 · 같은 카드는 「덱 제한」(기본 2) 까지 · 증상 카드는 따로 센다 */
const cardMax = r => {
  const v = r && String(r[13] == null ? '' : r[13]).trim();
  const n = v === '' ? 2 : Math.round(+v);
  return isNaN(n) || n < 1 ? 2 : n;
};
function deckChecks(t) {
  const L = t.deck || [];
  if (!L.length) return [];
  const out = [];
  const cnt = { 열쇠: 0, 준비: 0, 증상: 0, '': 0 };
  for (const x of L) {
    const r = idx.cards && idx.cards.get(x.n);
    const q = +x.q || 0;
    if (!q) continue;
    const c = r ? String(r[12] || '').trim() : '';
    cnt[c in cnt ? c : ''] += q;
    const mx = cardMax(r);
    if (q > mx) out.push(mx === 1 ? `「${x.n}」은(는) 덱에 1장만 넣을 수 있습니다 (지금 ${q}장)` : `「${x.n}」 ${q}장 — 같은 카드는 ${mx}장까지`);
  }
  const main = cnt.열쇠 + cnt.준비 + cnt[''];
  if (!(cnt.열쇠 || cnt.준비 || cnt.증상)) {
    /* 아직 분류를 안 쓴 카드 DB: 예전처럼 10장 넘을 때만 */ if (main > 10)
      out.push(`덱 ${main}장 — 열쇠 2 + 준비 6 = 8장, 증상까지 10장 상한 (카드 DB 에 「분류」를 넣으면 자세히 검사합니다)`);
    return out;
  }
  if (cnt.열쇠 > 2) out.push(`열쇠 카드 ${cnt.열쇠}장 — 2장 기준`);
  if (cnt.준비 > 6) out.push(`준비 카드 ${cnt.준비}장 — 6장 기준`);
  if (main > 8) out.push(`열쇠 · 준비 ${main}장 — 열쇠 2 + 준비 6 = 8장 기준${cnt[''] ? ` (분류 없는 카드 ${cnt['']}장 포함)` : ''}`);
  if (main + cnt.증상 > 10) out.push(`덱 ${main + cnt.증상}장 — 증상까지 10장 상한`);
  return out;
}
const deckFix = a =>
  (Array.isArray(a) ? a : [])
    .filter(x => x && typeof x === 'object' && String(x.n || '').trim())
    .map(x => ({ n: String(x.n).trim().slice(0, 60), q: Math.max(0, Math.min(99, Math.round(+x.q) || 0)) }));
/* 카드 DB 한 줄 → 은열쇠 카드 그림 (웹툴 손패와 같은 모양) */
function skcOf(n, o) {
  const r = idx.cards && idx.cards.get(n);
  if (!window.SKCARD) return esc(n);
  return SKCARD.html(
    r
      ? {
          n,
          t: r[2],
          c: r[3] == null ? '' : String(r[3]),
          x: String(r[4] || '').replace(/<br\s*\/?>/g, '\n'),
          col: cardCol(r[5]),
          img: cardImg(r[6]),
          ic: cardIcons(r[10]),
          src: String(r[11] || ''),
          auto: !!String(r[9] || '').trim(),
          cls: String(r[12] || ''),
          lim: cardMax(r) !== 2 ? `최대 ${cardMax(r)}` : ''
        }
      : { n, t: '카드 DB 에 없음', col: '#6b7286' },
    o || { cls: 'skc-mini' }
  );
}
/* 11-04 망령 「시트의 카드칸 = 크게 네 칸, 누르면 그 분류 카드 목록에서 고른다 · 시나리오 · 호감도 보상으로 얻는 개별 특수 카드는 카드 보관소」
   은열쇠 세 칸 (노트 27): t.sk3 = {c 체크, d 던전, b 배틀, r 예비} = 카드 이름 한 장씩. 예비는 어느 종류든 한 장 · 같은 카드는 한 칸에만.
   t.vault = [{n 카드 이름, src 얻은 곳, at 받은 날}] — 그 트레이너만의 카드. 「특수 카드라도 슬롯은 같게」: 보관소 카드도 같은 종류 칸에 넣는다.
   고를 수 있는 카드 = 카드 DB 덱 「은열쇠 · 공통」(분류 「시작」이 붙은 줄이 있으면 그것만) + 보관소. 종류는 카드 DB 「종류」 글로 (체크 · 던전 · 배틀 — 「던전 / 배틀 · 선행」은 둘 다) */
const SK3 = [
  ['c', '스킬', '판정에 문양이 맞으면 +1 · 결과를 보고 붙여도 된다'],
  ['d', '던전', '탐사 중에 쓴다'],
  ['b', '배틀', '내 포켓몬에게만 · 억까 막기'],
  ['r', '예비', '어느 종류든 한 장 · 파티가 모으면 예비 덱']
];
const SK3N = { c: '스킬', d: '던전', b: '배틀', r: '예비' };
const SK_COMMON = '은열쇠 · 공통';
const skKinds = r => {
  const t = String((r && r[2]) || '');
  const o = [];
  if (/체크|스킬/.test(t)) o.push('c');
  if (/던전/.test(t)) o.push('d');
  if (/배틀/.test(t)) o.push('b');
  return o;
};
function skCommon() {
  const L = (S.db.cards || []).filter(r => r && r[0] === SK_COMMON && r[1] && skKinds(r).length);
  const st = L.filter(r => String(r[12] || '').trim() === '시작');
  return st.length ? st : L;
}
const sk3Fix = o => {
  const r = {};
  if (o && typeof o === 'object' && !Array.isArray(o))
    for (const [k] of SK3) {
      const v = String(o[k] || '')
        .trim()
        .slice(0, 60);
      if (v) r[k] = v;
    }
  return r;
};
const vaultFix = a => {
  const seen = new Set();
  return (Array.isArray(a) ? a : [])
    .filter(x => x && typeof x === 'object' && String(x.n || '').trim())
    .map(x => ({ n: String(x.n).trim().slice(0, 60), src: String(x.src || '').slice(0, 80), at: String(x.at || '').slice(0, 10) }))
    .filter(x => !seen.has(x.n) && seen.add(x.n))
    .slice(0, 40);
};
/* 이 칸에 넣을 수 있는 카드 [{n, v 보관소인지}] */
function skChoices(t, k) {
  const ok = r => {
    const ks = skKinds(r);
    return k === 'r' ? ks.length > 0 : ks.includes(k);
  };
  const out = [];
  for (const r of skCommon()) if (ok(r)) out.push({ n: r[1], v: false });
  for (const v of t.vault || []) {
    const r = idx.cards && idx.cards.get(v.n);
    if (r && ok(r) && !out.some(x => x.n === v.n)) out.push({ n: v.n, v: true, src: v.src });
  }
  return out;
}
function sk3Checks(t) {
  const s = t.sk3 || {};
  const out = [];
  const seen = {};
  for (const [k, lab] of SK3) {
    const n = s[k];
    if (!n) continue;
    const r = idx.cards && idx.cards.get(n);
    if (!r) {
      out.push(`${lab} 칸 「${n}」 — 카드 DB 에 없습니다`);
      continue;
    }
    if (!skChoices(t, k).some(x => x.n === n))
      out.push(
        `${lab} 칸 「${n}」 — ${k !== 'r' && !skKinds(r).includes(k) ? `${lab} 카드가 아닙니다 (종류 ${r[2] || '-'})` : '공통 카드도 보관소 카드도 아닙니다'}`
      );
    if (seen[n]) out.push(`「${n}」 이(가) ${seen[n]} · ${lab} 두 칸에 있습니다 — 같은 카드는 한 칸에만`);
    seen[n] = lab;
  }
  return out;
}
function sk3Html(t, ti) {
  const s = t.sk3 || {};
  const V = t.vault || [];
  const used = new Set(Object.values(s));
  const ck = sk3Checks(t);
  const slot = ([k, lab, hint]) => {
    const n = s[k];
    return `<div class="mksk k-${k}"><div class="mksk-h"><b>${lab}</b><span>${esc(hint)}</span></div><button type="button" class="mksk-c${n ? '' : ' empty'}" data-act="sk3Pick" data-i="${ti}" data-k="${k}" aria-label="${lab} 칸 — ${n ? esc(n) + ' · 바꾸기' : '카드 고르기'}">${n ? skcOf(n, { cls: '' }) : `<span class="mksk-e">＋<br>${lab} 카드</span>`}</button></div>`;
  };
  return `<div class="mkdeck mksk3"><div class="row" style="margin-top:14px;gap:6px;align-items:baseline"><b class="small">은열쇠 카드</b><span class="small muted">칸을 누르면 그 종류 카드에서 고릅니다 · 체크 · 던전 · 배틀 한 장씩 + 예비 한 장</span></div>
 ${ck.map(x => `<p class="small warn" style="margin:4px 0 0">⚠ ${esc(x)}</p>`).join('')}
 <div class="mksk-grid">${SK3.map(slot).join('')}</div>
 <div class="row" style="margin-top:14px;gap:6px;align-items:baseline"><b class="small">카드 보관소</b><span class="small muted">시나리오 · 호감도 보상으로 얻은 이 트레이너만의 카드 · <b class="num">${V.length}</b>장 — 같은 종류 칸에 넣어 쓴다</span><span class="sp"></span><button type="button" class="btn sm" data-act="vaultAdd" data-i="${ti}">+ 특수 카드</button></div>
 ${
   V.length
     ? `<div class="mkdgrid">${V.map(
         (
           v,
           k
         ) => `<div class="mkdt ${idx.cards && idx.cards.get(v.n) ? '' : 'miss'}"><button type="button" class="mkdtc2" data-act="vaultCard" data-i="${ti}" data-k="${k}" aria-label="${esc(v.n)} 카드 보기 · 고치기">${skcOf(v.n, { cls: 'skc-mini', badge: used.has(v.n) ? '칸' : '' })}</button>
   <input class="mkv-src" data-p="T.${ti}.vault.${k}.src" value="${esc(v.src || '')}" placeholder="얻은 곳" aria-label="${esc(v.n)} 얻은 곳">${v.at ? `<span class="small faint">${esc(v.at)}</span>` : ''}<div class="mkdtb"><button type="button" class="danger" data-act="vaultDel" data-i="${ti}" data-k="${k}" aria-label="보관소에서 빼기">✕</button></div></div>`
       ).join('')}</div>`
     : '<p class="small faint" style="margin:4px 0 0">아직 없습니다 — GM 이 웹툴 시트에서 「카드 건네주기」로 주거나, 여기 「+ 특수 카드」로 넣습니다</p>'
 }
 ${(t.deck || []).length ? `<details class="mkold"><summary class="small muted">예전 덱 관리 (덱 · 드로우 방식 — ${(t.deck || []).length}종)</summary>${deckHtml(t, ti)}</details>` : ''}</div>`;
}
/* 칸 고르기 창: 그 종류 공통 카드 + 보관소 카드를 카드 그림으로 */
function openSk3Pick(T, k, rf) {
  const L = skChoices(T, k);
  const s = T.sk3 || {};
  const lab = SK3N[k];
  const other = n => Object.entries(s).find(([kk, v]) => kk !== k && v === n);
  const tile = x => {
    const o = other(x.n);
    return `<button type="button" class="mksk-p${s[k] === x.n ? ' on' : ''}${o ? ' dim' : ''}" data-pk="${esc(x.n)}" ${o ? 'disabled' : ''} title="${esc(x.n)}${o ? ` — ${SK3N[o[0]]} 칸에 있음` : ''}">${skcOf(x.n, { cls: '', badge: x.v ? '보관소' : '' })}${o ? `<span class="small faint">${SK3N[o[0]]} 칸</span>` : ''}</button>`;
  };
  const com = L.filter(x => !x.v),
    va = L.filter(x => x.v);
  const l = openModal(
    `<div class="mhead"><h2>${esc(T.name || '트레이너')} · ${lab} 칸</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mbody"><p class="small muted" style="margin:0 0 8px">${esc((SK3.find(x => x[0] === k) || [])[2] || '')}</p>
  <b class="small">공통 카드 ${com.length}</b><div class="mksk-pg">${com.map(tile).join('') || '<p class="small faint mksk-none">카드 DB 에 「은열쇠 · 공통」 ' + lab + ' 카드가 없습니다</p>'}</div>
  <b class="small" style="display:block;margin-top:12px">보관소 ${va.length}</b><div class="mksk-pg">${va.map(tile).join('') || '<p class="small faint mksk-none">이 종류의 보관소 카드가 없습니다 — GM 이 웹툴에서 건네주면 여기 뜹니다</p>'}</div></div>
  <div class="mfoot">${s[k] ? '<button class="btn danger" data-clr>칸 비우기</button>' : ''}<span class="sp"></span><button class="btn pri" data-x>닫기</button></div>`,
    { wide: true }
  );
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-clr]')) {
      T.sk3 = Object.assign({}, T.sk3 || {});
      delete T.sk3[k];
      closeModal();
      return rf();
    }
    const b = e.target.closest('[data-pk]');
    if (!b || b.disabled) return;
    T.sk3 = Object.assign({}, T.sk3 || {}, { [k]: b.dataset.pk });
    closeModal();
    rf();
  });
}
/* 11-04 망령 「카드 받기에 공용 카드풀이 필요해? · 카드 받기 의의가 뭐지」: 보관소 = 그 트레이너만의 특수 카드(시나리오 · 호감도 보상). 공통 카드는 칸에서 바로 고르니 여기엔 안 보인다.
   고를 수 있는 것 = 카드 DB 중 「은열쇠 · 공통」 · 광기(증상)가 아니고 종류가 체크 · 던전 · 배틀인 카드. 새 특수 카드는 덱 「은열쇠 · 특수」로 만든다 */
const SK_SPECIAL = '은열쇠 · 특수';
const skSpecial = () => (S.db.cards || []).filter(r => r && r[1] && r[0] !== SK_COMMON && !/광기/.test(String(r[0] || '')) && skKinds(r).length);
function openVaultPick(T, rf) {
  T.vault = T.vault || [];
  let q = '';
  const add = n => {
    if ((T.vault || []).some(x => x.n === n)) return toast('이미 보관소에 있습니다');
    if (T.vault.length >= 40) return toast('보관소는 40장까지');
    T.vault.push({ n, src: '', at: new Date().toISOString().slice(0, 10) });
    rf();
    toast(`「${n}」 — 얻은 곳을 적어 두세요`);
  };
  const l = openModal(
    `<div class="mhead"><h2>${esc(T.name || '트레이너')} · 특수 카드 받기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mbody"><p class="small muted" style="margin:0 0 8px">시나리오 · 호감도 보상으로 얻은 <b>이 트레이너만의 카드</b>를 보관소에 넣어요. 공통 카드는 칸에서 바로 고르니 여기엔 없어요. 보관소 카드도 같은 종류 칸에 넣어 써요. (웹툴에서는 GM 이 시트 탭 「카드 건네주기」로 줘요)</p>
  <input type="search" data-vq placeholder="이름 · 효과 찾기" style="width:100%"><div class="mksk-pg" data-vl style="margin-top:8px"></div></div>
  <div class="mfoot">${ME.gm ? '<button class="btn" data-vnew title="GM — 카드 DB 에 새 줄">＋ 새 특수 카드 (DB)</button>' : '<span class="small muted">새 카드는 「DB」 탭에서 만든다</span>'}<span class="sp"></span><button class="btn pri" data-x>닫기</button></div>`,
    { wide: true }
  );
  const draw = () => {
    const s = q.trim().toLowerCase();
    const have = new Set((T.vault || []).map(x => x.n));
    const L = skSpecial().filter(
      r =>
        !s ||
        [r[1], r[4], r[2]].some(v =>
          String(v || '')
            .toLowerCase()
            .includes(s)
        )
    );
    $('[data-vl]', l).innerHTML =
      L.map(
        r =>
          `<button type="button" class="mksk-p${have.has(r[1]) ? ' dim' : ''}" data-vn="${esc(r[1])}" ${have.has(r[1]) ? 'disabled' : ''} title="${esc(r[1])}">${skcOf(r[1], { cls: '', badge: have.has(r[1]) ? '있음' : '' })}<span class="small faint">${esc(r[0] || '덱 없음')}</span></button>`
      ).join('') ||
      `<p class="small faint mksk-none">${s ? '맞는 카드가 없어요' : '아직 특수 카드가 없어요 — 「＋ 새 특수 카드 만들기」로 카드 DB 에 「' + SK_SPECIAL + '」 카드를 만들어요'}</p>`;
  };
  draw();
  $('[data-vq]', l).oninput = e => {
    q = e.target.value;
    draw();
  };
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (ME.gm && e.target.closest('[data-vnew]'))
      return openEdit('cards', -1, {
        preset: { 0: SK_SPECIAL, 1: q.trim(), 2: '스킬', 5: 'gold' },
        onSaved: n => {
          if (n) add(n);
          draw();
        }
      });
    const b = e.target.closest('[data-vn]');
    if (b && !b.disabled) {
      add(b.dataset.vn);
      draw();
    }
  });
}
function deckHtml(t, ti) {
  const L = t.deck || [];
  const P = `T.${ti}`;
  const tot = L.reduce((a, x) => a + (+x.q || 0), 0);
  /* 카드 한 종류 = 세로 5:7 타일 하나 (그림 · 비용 · 이름 · 종류 · ×장수). 10~20장 덱이 한눈에 들어오게 (10-26 망령) */
  const tile = (x, k) => {
    const r = idx.cards && idx.cards.get(x.n);
    const q = +x.q || 0;
    /* 11-02 감우: 타일 = 은열쇠 카드 (웹툴 손패와 같은 모양) · 누르면 카드 DB 에서 고친다 */
    const card = skcOf(x.n, { cls: 'skc-mini', badge: '×' + q });
    return `<div class="mkdt ${r ? '' : 'miss'}" title="${esc(x.n)}${r && r[4] ? ' — ' + esc(String(r[4]).replace(/<br\s*\/?>/g, ' ')) : ''}"><button type="button" class="mkdtc2" data-act="deckCard" data-i="${ti}" data-k="${k}" aria-label="${esc(x.n)} 카드 보기 · 고치기">${card}</button>
   <div class="mkdtb"><button type="button" data-act="deckQ" data-i="${ti}" data-k="${k}" data-d="-1" aria-label="한 장 빼기">−</button><button type="button" data-act="deckQ" data-i="${ti}" data-k="${k}" data-d="1" aria-label="한 장 더">+</button><button type="button" class="danger" data-act="deckDel" data-i="${ti}" data-k="${k}" aria-label="덱에서 빼기">✕</button></div></div>`;
  };
  return `<div class="mkdeck"><div class="row" style="margin-top:12px;gap:6px;align-items:baseline"><b class="small">덱 관리</b><span class="small muted">카드 DB 에서 골라 넣는다 · <b class="num">${L.length}</b>종 <b class="num">${tot}</b>장</span><span class="sp"></span><button type="button" class="btn sm" data-act="deckAdd" data-i="${ti}">+ 카드</button></div>
 ${deckChecks(t)
   .map(x => `<p class="small warn" style="margin:4px 0 0">⚠ ${esc(x)}</p>`)
   .join('')}
 ${L.length ? `<label class="plrow" style="margin-top:6px"><span>덱 이름</span>${inp(P + '.deckName', t.deckName, { ph: (t.name || '트레이너') + '의 덱' })}</label><div class="mkdgrid">${L.map(tile).join('')}</div>` : '<p class="small faint" style="margin:4px 0 0">아직 없습니다 — 「+ 카드」 (카드는 DB 관리 → 카드 DB 에서 만들고 그림도 붙인다)</p>'}</div>`;
}
/* SP · 서포터 (10-25 망령) — 오레마스 배틀에서 밖의 조력자가 돕는 한 수. 트레이너마다 여러 개. 발동하면 확률을 굴려 고유 포텐셜처럼 컷인 + 로그.
   t.sps = [{name, prob(%), theme(한 줄), eff(한 줄에 하나), img(컷 그림), line(컷인 대사), color, auto(자동화 구문 DSL — 고유 포텐셜과 같은 꼴)}] */
const SP_COLS = ['#e4002b', '#ff8a00', '#ffd12e', '#3ddc84', '#4aa3ff', '#9b5cff', '#ff4fa3', '#222'];
const spFix = a =>
  (Array.isArray(a) ? a : [])
    .filter(x => x && typeof x === 'object' && String(x.name || '').trim())
    .map(x => ({
      name: String(x.name).trim().slice(0, 60),
      prob: x.prob === '' || x.prob == null ? 100 : Math.max(0, Math.min(100, Math.round(+x.prob) || 0)),
      theme: String(x.theme || '').slice(0, 120),
      eff: String(x.eff || '').slice(0, 4000),
      img: String(x.img || '').slice(0, 600),
      line: String(x.line || '').slice(0, 80),
      color: String(x.color || '').slice(0, 20),
      auto: String(x.auto || '').slice(0, 4000),
      tg: x.tg === 'party' ? 'party' : '',
      tn: Math.max(0, Math.min(6, Math.round(+x.tn) || 0))
    })); /* 11-09 tg='party' 소지 포켓몬(기본 전원 · 발동 때 고름) · tn 몇 체까지 */
/* 기능 확장 (10-27 망령) — 트레이너가 주는 「기능 확장 : 기술」. 룰북 『항법술』(【1/시】/「기능 확장 : 안개제거」를 내보낸다 · PT 전원) 같은 것.
   t.ext = [{mv 기술 이름, lim 【N/시】(0 = 제한 없음), kind 'act' 행동으로 | 'extra' 추가 행동, who 쓰는 포켓몬 id(비우면 PT 전원), src 출처(포텐셜 이름)}]
   오레마스 import.js 가 배틀 트레이너 ext 로 가져가고, 배틀 지시 · 공격 창 기술 목록 맨 뒤에 붙는다 (적용할 때 횟수 1) */
const extFix = a =>
  (Array.isArray(a) ? a : [])
    .filter(x => x && typeof x === 'object' && String(x.mv || '').trim())
    .slice(0, 12)
    .map(x => ({
      mv: String(x.mv).trim().slice(0, 60),
      lim: x.lim === '' || x.lim == null ? 1 : Math.max(0, Math.min(9, Math.round(+x.lim) || 0)),
      kind: x.kind === 'extra' ? 'extra' : 'act',
      who: String(x.who || '').slice(0, 40),
      src: String(x.src || '').slice(0, 60)
    }));
/* 해석 차단 (10-27 망령) — 상대의 『포켓몬 도감』 · 데이터 해석을 막는 정도. 오레마스 도감(dex_ui)의 mon.dexFw 와 같은 값.
   트레이너 t.dexFw = 기본값, 포켓몬 p.dexFw ('' = 트레이너 기본값). 일부 차단(3)이면 dexFwParts {move,type,trait} = 해석되는 부분 */
const DEXFW = [
  ['0', '없음'],
  ['1', '1회 차단 — 첫 해석을 막고 풀린다'],
  ['2', '완전 차단 — 강제 해석(데이터 해석 효과)만 통한다'],
  ['3', '일부 차단 — 고른 부분만 해석된다'],
  ['4', '노이즈 — 해석은 되지만 글자가 ■ 로 으깨진다']
];
const DEXP = [
  ['move', '기술'],
  ['type', '타입'],
  ['trait', '특성']
];
const dexName = v => (DEXFW.find(x => x[0] === String(v)) || DEXFW[0])[1].split(' — ')[0];
function dexPartsHtml(o, attr) {
  const P = o.dexFwParts || {};
  return `<span class="row small" style="gap:8px">${DEXP.map(([k, n]) => `<label class="row" style="gap:3px"><input type="checkbox" ${attr} data-dexp="${k}" ${P[k] ? 'checked' : ''}>${n}</label>`).join('')}<span class="faint">← 일부 차단일 때 해석되는 부분</span></span>`;
}
function extRow(t, ti, e, k) {
  const mons = t.pokemon || [];
  {
    const r = idx.moves && idx.moves.get(e.mv);
    const A = `data-i="${ti}" data-k="${k}"`;
    return `<div class="mkext"><div class="row" style="gap:6px;align-items:center;flex-wrap:wrap">${r ? tchip(r[5]) : '<span class="kindb">DB 없음</span>'}<b>「기능 확장 : ${esc(e.mv)}」</b>${r ? `<span class="small muted">${esc(r[6] || '')} · 위력 ${esc(r[7] || '-')} · 명중 ${esc(r[8] || '-')} · ${esc(r[9] || '')}</span>` : ''}<span class="sp"></span><button type="button" class="btn sm ghost danger" data-act="extDel" ${A} aria-label="삭제">✕</button></div>
   <div class="row small" style="gap:10px;flex-wrap:wrap;margin-top:4px">
    <label class="row" style="gap:4px">횟수 <select data-ext="lim" ${A}>${[0, 1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${+e.lim === n ? 'selected' : ''}>${n ? `【${n}/시】` : '제한 없음'}</option>`).join('')}</select></label>
    <label class="row" style="gap:4px">방식 <select data-ext="kind" ${A}><option value="act" ${e.kind !== 'extra' ? 'selected' : ''}>행동으로 (그 턴 기술 대신)</option><option value="extra" ${e.kind === 'extra' ? 'selected' : ''}>추가 행동 (행동과 따로)</option></select></label>
    <label class="row" style="gap:4px">쓰는 포켓몬 <select data-ext="who" ${A}><option value="">PT 전원</option>${mons.map(p => `<option value="${esc(p.id)}" ${e.who === p.id ? 'selected' : ''}>${esc(p.name || '(이름 없음)')}</option>`).join('')}${e.who && !mons.some(p => p.id === e.who) ? `<option value="${esc(e.who)}" selected>(없는 포켓몬)</option>` : ''}</select></label>
    <label class="row" style="gap:4px;flex:1;min-width:160px">출처 <input data-ext="src" ${A} value="${esc(e.src)}" placeholder="예) 『항법술』" maxlength="60" style="flex:1;min-width:0"></label></div>
   ${r ? `<div class="small faint" style="margin-top:3px">${rich(r[13] || '')}</div>` : ''}</div>`;
  }
}
function extHtml(t, ti) {
  const L = t.ext || [];
  const row = (e, k) => extRow(t, ti, e, k);
  return `<div class="mksp"><div class="row" style="gap:6px;align-items:baseline"><b class="small">기능 확장</b><span class="small muted">트레이너가 주는 「기능 확장 : 기술」 — 오레마스 배틀의 지시 · 공격 창 기술 목록 맨 뒤에 붙는다</span><span class="sp"></span><button type="button" class="btn sm" data-act="extAdd" data-i="${ti}">+ 기능 확장</button></div>
 ${L.map(row).join('') || '<p class="small faint" style="margin:4px 0 0">아직 없습니다 — 「+ 기능 확장」으로 기술 DB 에서 고른다 (예: 『항법술』 = 안개제거 · 【1/시】 · PT 전원)</p>'}
 <div class="row" style="margin-top:12px;gap:8px;align-items:center;flex-wrap:wrap"><b class="small">해석 차단</b><span class="small muted">기본값 — 포켓몬마다 「상세 조정」 탭에서 따로 정할 수 있다</span>
  <select data-tdexfw data-i="${ti}">${DEXFW.map(([v, l]) => `<option value="${v}" ${String(t.dexFw || '0') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
  ${String(t.dexFw) === '3' ? dexPartsHtml(t, `data-tdexp data-i="${ti}"`) : ''}</div></div>`;
}
function tuneDexBox(t, p, D) {
  const own = dexOwn(p);
  const cur = own ? String(p.dexFw) : '';
  const eff = DEXFW.find(x => x[0] === (own ? cur : String(t.dexFw || '0'))) || DEXFW[0];
  const opts = [['', '트레이너 기본값']].concat(DEXFW.map(([v, l]) => [v, l.split(' — ')[0]]));
  return `<section class="tbox">${tuneHead('해석 차단', '상대의 『포켓몬 도감』 · 데이터 해석을 막는다', own ? 'dex' : '', D)}
  <div class="tfld">${tuneSeg('tuneDex', 'lv', D, cur, opts)}</div>
  ${own && cur === '3' ? `<div class="tfld">${dexPartsHtml(p, `data-dexfw="p" ${D}`)}</div>` : ''}
  <p class="small tnote"><b>${esc(eff[1].split(' — ')[0])}</b>${own ? '' : ' (트레이너 기본값)'}${eff[1].includes(' — ') ? ' — ' + esc(eff[1].split(' — ')[1]) : ''}<span class="faint"> · 배틀 중에는 GM 이 도감 창에서 바꿀 수 있다</span></p></section>`;
}
function spHtml(t, ti) {
  const L = t.sps || [];
  return `<div class="mksp"><div class="row" style="margin-top:12px;gap:6px;align-items:baseline"><b class="small">SP · 서포터</b><span class="small muted">밖에서 돕는 조력자 — 오레마스 배틀에서 확률로 발동</span><span class="sp"></span><button type="button" class="btn sm" data-act="spAdd" data-i="${ti}">+ SP</button></div>
 ${
   L.map((e, k) => {
     const img = /^https?:\/\//.test(e.img) ? e.img : '';
     return `<div class="mksc" tabindex="0" role="button" data-kbd data-act="spEdit" data-i="${ti}" data-k="${k}" style="--spc:${safeCss(e.color) || '#ffd12e'}"><i class="mkspi" ${img ? `style="background-image:url('${esc(img)}')"` : ''}>${img ? '' : 'SP'}</i><div class="mkspb"><div class="row" style="gap:6px"><b>『${esc(e.name)}』</b><span class="mkspp">${e.prob >= 100 ? '확정' : e.prob + '%'}</span>${String(e.auto || '').trim() ? '<span class="kindb" title="자동화 구문 있음">⚙ 구문</span>' : ''}<span class="sp"></span><button type="button" class="btn sm ghost danger" data-act="spDel" data-i="${ti}" data-k="${k}" aria-label="삭제">✕</button></div>${e.theme ? `<div class="small muted mkspt">${esc(e.theme)}</div>` : ''}${e.eff ? `<div class="small">${esc(e.eff).replace(/\n/g, '<br>')}</div>` : ''}</div></div>`;
   }).join('') || '<p class="small faint" style="margin:4px 0 0">아직 없습니다 — 「+ SP」</p>'
 }</div>`;
}
function openSpEditor(t, k, done) {
  const isNew = k == null;
  const e = isNew
    ? { name: '', prob: 100, theme: '', eff: '', img: '', line: '', color: '#ffd12e', auto: '', tg: 'party', tn: 0 }
    : Object.assign({}, t.sps[k]);
  let busy = false;
  let col = e.color || '#ffd12e';
  const l = openModal(
    `<div class="mhead"><h2>${isNew ? 'SP 추가' : 'SP 수정'}</h2><span class="small muted">${esc(t.name || '')}</span><span class="sp"></span><button class="btn ghost" data-x="no">닫기</button></div><div class="mbody"><div class="fed">
  <div class="fedf">
   <label class="lbl">이름<input id="sp-n" value="${esc(e.name)}" placeholder="예) 옛 동료의 지원 사격" maxlength="60" autocomplete="off"></label>
   <div class="row" style="gap:10px;flex-wrap:nowrap"><label class="lbl" style="flex:1;min-width:0">확률 (%)<input id="sp-p" type="number" min="0" max="100" value="${e.prob}"></label><label class="lbl" style="flex:3;min-width:0">테마<input id="sp-t" value="${esc(e.theme)}" placeholder="누가 · 어떻게 돕는지 한 줄" maxlength="120" autocomplete="off"></label></div>
   <div class="small faint" style="margin:-4px 0 4px">확률 100 이면 굴리지 않고 바로 발동 · 그 밖에는 d100 을 굴려 그 값 이하면 성공</div>
   <label class="lbl">효과 <span class="small faint" style="font-weight:400">한 줄에 하나 — 배틀 로그에 그대로</span><textarea id="sp-e" rows="4" placeholder="예) 상대 전체 방어 −1 랭크">${esc(e.eff)}</textarea></label>
   <label class="lbl">컷인 대사 <span class="small faint" style="font-weight:400">비우면 테마가 나온다</span><input id="sp-l" value="${esc(e.line)}" maxlength="80" autocomplete="off"></label>
   <div class="lbl">색</div><div class="row" style="gap:6px">${SP_COLS.map(c => `<button type="button" class="mkspcol ${c === col ? 'on' : ''}" data-spc="${c}" style="background:${c}"></button>`).join('')}</div>
   <div class="lbl">컷 그림 <span class="small faint" style="font-weight:400">끌어다 놓기 · 붙여넣기(Ctrl+V) · 파일 · 주소 — 비우면 트레이너 그림</span></div>
   <div class="feddrop" id="sp-d" tabindex="0" role="button" data-kbd><span id="sp-dt">여기에 그림을 끌어다 놓거나 눌러서 고르기</span></div>
   <div class="row" style="gap:4px;flex-wrap:nowrap"><input id="sp-i" value="${esc(e.img)}" placeholder="https://…" style="flex:1;min-width:0" autocomplete="off"><button type="button" class="btn sm ghost" id="sp-c" title="포트레이트 따기에서 자른 뒤 올린다">✂</button><button type="button" class="btn sm ghost" id="sp-x" title="그림 지우기">✕</button><input type="file" id="sp-f" accept="image/*" hidden></div>
   <details class="autobox" ${String(e.auto || '').trim() ? 'open' : ''}><summary>⚙ 자동화 구문 <span class="small muted" id="sp-ah"></span></summary>
    <div class="small muted" style="margin:4px 0">발동에 성공하면 오레마스가 자동으로 처리할 내용 — 「구문 대상」이 소지면 발동할 때 내 포켓몬(벤치 포함)을 고르고, 기준 포켓몬이면 필드 위 한 마리를 골라 거기서 대상(자신 · 상대1체 · 아군전체 …)을 잡는다. 한 줄에 명령 하나 — 예: <code>랭크 공격+1 임시 아군전체</code> · <code>상태확률 화상 30% 상대1체</code></div>
    <div class="row small" style="gap:8px;margin:2px 0 6px;flex-wrap:wrap"><label>구문 대상 <select id="sp-g"><option value="party" ${e.tg === 'party' ? 'selected' : ''}>소지 포켓몬 — 기본 전원, 발동할 때 고른다</option><option value="" ${e.tg !== 'party' ? 'selected' : ''}>기준 포켓몬 한 마리 (필드 위)</option></select></label><label>몇 체까지 <input id="sp-tn" type="number" min="0" max="6" value="${+e.tn || ''}" placeholder="전원" style="width:64px"></label><span class="faint">소지 = 벤치 포함 · 준비 단계에서도 · 「자신」 줄은 고른 포켓몬마다, 나머지 줄(상대 · 아군전체 …)은 한 번 · 줄 앞 「3할」 「저확률」 은 줄마다 굴린다</span></div>
    <textarea id="sp-a" rows="4" style="width:100%;font-family:var(--mono,monospace);font-size:12.5px" placeholder="(비우면 효과 글만 로그에)">${esc(e.auto || '')}</textarea>
    <div class="small" id="sp-ap" style="white-space:pre-wrap;margin-top:4px"></div><div id="sp-ag"></div>
    <details><summary class="small">구문 도움말</summary><pre class="small" style="white-space:pre-wrap">${esc(AUTO_HELP)}</pre></details></details>
  </div>
  <div class="fedp"><div class="small muted">미리보기 — 오레마스 「SP」</div><div id="sp-pv"></div></div>
 </div></div><div class="mfoot"><span class="small faint">Ctrl+Enter 로 ${isNew ? '추가' : '저장'}</span><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" id="sp-ok">${isNew ? '추가' : '저장'}</button></div>`,
    { wide: true }
  );
  const prev = () => {
    const u = $('#sp-i', l).value.trim();
    const img = /^https?:\/\//.test(u) ? u : /^https?:\/\//.test(t.image || '') ? t.image : '';
    const nm = $('#sp-n', l).value.trim() || '이름 없음';
    const p = Math.max(0, Math.min(100, Math.round(+$('#sp-p', l).value) || 0));
    const th = $('#sp-t', l).value.trim(),
      ln = $('#sp-l', l).value.trim();
    const eff = $('#sp-e', l)
      .value.replace(/\r/g, '')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
    $('#sp-pv', l).innerHTML =
      `<div class="mkspcut" style="--spc:${col}"><i ${img ? `style="background-image:url('${esc(img)}')"` : ''}></i><div><span class="mkspcut-t">${esc(t.name || '')}의 서포터!</span><b>『${esc(nm)}』</b>${ln || th ? `<span class="mkspcut-l">${esc(ln || th)}</span>` : ''}</div></div>
   <div class="fedlog" style="--fc:${col}"><div class="row" style="gap:6px"><span class="mkspp" style="--spc:${col}">SP</span><b>${esc(t.name || '')}의 서포터 『${esc(nm)}』</b><span class="small muted">${p >= 100 ? '확정' : p + '%'}</span></div>${th ? `<div class="small muted" style="font-style:italic">${esc(th)}</div>` : ''}${eff.length ? `<div class="small fedeff">${eff.map(x => `<div>· ${esc(x)}</div>`).join('')}</div>` : '<div class="small faint">효과 글 없음</div>'}</div>`;
    l.querySelectorAll('[data-spc]').forEach(b => b.classList.toggle('on', b.dataset.spc === col));
    $('#sp-dt', l).textContent = busy ? '올리는 중…' : u ? '다른 그림을 끌어다 놓거나 눌러서 바꾸기' : '여기에 그림을 끌어다 놓거나 눌러서 고르기';
    const K = window.OM_FX,
      ta = $('#sp-a', l);
    if (K && ta) {
      const r = K.parse(ta.value);
      $('#sp-ap', l).innerHTML =
        (r.ops.length ? '미리보기: ' + esc(K.unparse(r.ops).join(' / ')) : '') +
        (r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
      $('#sp-ah', l).textContent = r.ops.length ? '구문 있음' : '없음';
    } else $('#sp-ah', l).textContent = String((ta && ta.value) || '').trim() ? '구문 있음' : '없음';
  };
  l.addEventListener('input', prev);
  prev();
  l.querySelectorAll('[data-spc]').forEach(
    b =>
      (b.onclick = () => {
        col = b.dataset.spc;
        prev();
      })
  );
  {
    const gh = $('#sp-ag', l),
      ta = $('#sp-a', l);
    if (gh && ta && window.OM_FX_UI && OM_FX_UI.mountGen) OM_FX_UI.mountGen(gh, ta, { toast });
  }
  const up = async fl => {
    if (!fl) return;
    if (!/^image\//.test(fl.type)) return toast('그림 파일만');
    if (fl.size > 8 * 1024 * 1024) return toast('8MB 이하만');
    busy = true;
    prev();
    try {
      $('#sp-i', l).value = await putImg(`sp/${t.id}_${Date.now().toString(36)}`, fl);
      toast('올렸습니다');
    } catch (err) {
      toast('올리지 못했습니다: ' + err.message);
    }
    busy = false;
    prev();
  };
  $('#sp-d', l).onclick = () => $('#sp-f', l).click();
  $('#sp-f', l).onchange = ev => {
    const fl = ev.target.files[0];
    ev.target.value = '';
    up(fl);
  };
  $('#sp-c', l).onclick = () => cutImage('그림', $('#sp-i', l).value, up);
  $('#sp-x', l).onclick = () => {
    $('#sp-i', l).value = '';
    prev();
  };
  const box = $('.mbox', l) || l;
  const dz = $('#sp-d', l);
  box.addEventListener('dragover', ev => {
    if ([...((ev.dataTransfer && ev.dataTransfer.items) || [])].some(x => x.kind === 'file')) {
      ev.preventDefault();
      dz.classList.add('over');
    }
  });
  box.addEventListener('dragleave', ev => {
    if (ev.target === dz) dz.classList.remove('over');
  });
  box.addEventListener('drop', ev => {
    dz.classList.remove('over');
    const fl = ev.dataTransfer && [...ev.dataTransfer.files].find(x => /^image\//.test(x.type));
    if (fl) {
      ev.preventDefault();
      ev.stopPropagation();
      up(fl);
    }
  });
  box.addEventListener('paste', ev => {
    const it = [...((ev.clipboardData && ev.clipboardData.items) || [])].find(x => x.type.startsWith('image/'));
    if (it) {
      ev.preventDefault();
      ev.stopPropagation();
      up(it.getAsFile());
    }
  });
  l.querySelectorAll('[data-x="no"]').forEach(b => (b.onclick = () => closeModal()));
  const ok = () => {
    if (busy) return toast('그림을 올리는 중입니다');
    const name = $('#sp-n', l).value.trim();
    if (!name) {
      toast('이름을 적어 주세요');
      $('#sp-n', l).focus();
      return;
    }
    const v = spFix([
      {
        name,
        prob: $('#sp-p', l).value,
        theme: $('#sp-t', l).value.trim(),
        eff: $('#sp-e', l).value.replace(/\r/g, '').trim(),
        img: $('#sp-i', l).value.trim(),
        line: $('#sp-l', l).value.trim(),
        color: col,
        auto: $('#sp-a', l).value.trim(),
        tg: $('#sp-g', l).value,
        tn: $('#sp-tn', l).value
      }
    ])[0];
    t.sps = t.sps || [];
    if (isNew) t.sps.push(v);
    else t.sps[k] = v;
    closeModal();
    done && done();
    toast(isNew ? 'SP 를 넣었습니다' : '고쳤습니다');
  };
  $('#sp-ok', l).onclick = ok;
  box.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
      ok();
    }
  });
}
function newTrainer() {
  const t = {
    id: uid(),
    open: true,
    name: '새 트레이너',
    kind: 'pc',
    pl: '',
    folder: '',
    image: '',
    ranks: { 지시: 'C', 육성: 'C', 통솔: 'C', 능력: 'C' },
    detail: { 지시: '', 육성: '', 통솔: '', 능력: '' },
    solo: false,
    misag: false,
    misagPen: {},
    pts: [],
    extra: {},
    base: Object.fromEntries(ptItems().map(([n, d]) => [n, +d || 0])),
    unique: [{ name: '', eff: '' }],
    ptMax: '',
    fields: [],
    sps: [],
    ext: [],
    dexFw: '',
    pokemon: []
  };
  applyTpl(t);
  return t;
}
function fixT(t) {
  if (t.base) delete t.base['소지품 소켓'];
  if (t.base && !t.mainV) {
    const rn = (ptItems().find(r => r[2] === 'rank') || [])[0];
    if (rn && +t.base[rn] === 4) t.base[rn] = 2;
    t.mainV = 1;
  } /* 10-30 메인 4 → 2 (예전 기본값일 때만) */
  const n = newTrainer();
  for (const k in n) if (t[k] == null) t[k] = n[k];
  for (const k in n.base) if (t.base[k] == null) t.base[k] = n.base[k];
  if (t.extra) {
    for (const k in t.extra) if (!+t.extra[k]) delete t.extra[k];
  }
  t.image = safeImg(t.image);
  if (!t.id) t.id = uid();
  t.stands = standsFix(t.stands);
  t.fields = fieldsFix(t.fields);
  t.sps = spFix(t.sps);
  t.ext = extFix(t.ext);
  t.sforms = (Array.isArray(t.sforms) ? t.sforms : [])
    .filter(f => f && typeof f === 'object')
    .slice(0, 6)
    .map(fixForm);
  /* 11-14 공유 폼체인지 */ t.deck = deckFix(t.deck);
  t.sk3 = sk3Fix(t.sk3);
  t.vault = vaultFix(t.vault);
  if (!(+t.standActive >= 0)) t.standActive = 0;
  t.pokemon.forEach(fixP);
  try {
    awSubSync(t);
  } catch (e) {}
  return t;
}
/* 같은 id가 두 번 나오면(예전 백업을 「추가」로 불러온 경우 등) 뒤의 것에 새 id를 준다 */
function dedupeIds() {
  const seen = new Set();
  for (const t of S.trainers) {
    if (seen.has('t' + t.id)) t.id = uid();
    seen.add('t' + t.id);
    for (const p of t.pokemon) {
      if (seen.has('p' + p.id)) p.id = uid();
      seen.add('p' + p.id);
    }
  }
}
function applyTpl(t, only) {
  const rows = S.db.tpl;
  const n = soloN(t);
  for (const r of rows) {
    const [q, rk, item, v6, , v1, v3] = r;
    let val = n === 3 ? (v3 != null && v3 !== '' ? v3 : s3val(v6, v1)) : n === 2 && v1 != null && v1 !== '' ? v1 : v6;
    if (!item) continue;
    if (isMisag(t) && misagCmd(item)) val = mRound((+v6 || 0) * fracNum(MR().cmdRatio, 4 / 6));
    if (q === '공통' && !only) {
      t.base[item] = +val || 0;
      continue;
    }
    if (only && q !== only) continue;
    if (!QUAL.includes(q)) continue;
    const cur = t.ranks[q];
    const exact = rows.some(x => x[0] === q && x[2] === item && x[1] === cur);
    if (exact ? rk === cur : strip(rk) === strip(cur)) t.base[item] = +val || 0;
  }
  const need = uniqNeed(t.ranks['능력']);
  while (t.unique.length < need) t.unique.push({ name: '', eff: '' });
}
const EXAMPLE =
  '싱잉 플로라;105;풀;독;-;-;음절초;150;65;100;40;100;70;;;;;;;C;식물;-#어시스트;현대종;귀를 기울여요;함께 춤춰요;마음을 추스려요;조화로운 멜로디;유인술;#【탈진】/「기능 확장 : 도우미, 감싸기, 쉬프트업」을 내보낼 수 있다.;최근에 발견된 새로운 종.;「씨뿌리기」 상태인 상대의 「변화기」에 저확률로 「특성 : 음절초」가 발동한다.;【지시 : B】/이 포텐셜을 「유인술」로 취급한다.;「정화」가 아군의 「혼란」「도발」도 치유할 수 있다.;「소리」 기술의 대상이 되었을 때 중확률로 「HP」를 1/6만큼 회복한다.;【1/시】【등장 (통상 교대)】/「날따름」「분노가루」「사이드체인지」에 의한 추가 행동을 얻는다.;#0;1;4;4;4;5;12;999;999;999;999;999;999;999;999;999;999;999;999;999;#-#-#크로스포이즌;독;물리;70;100;1체;O;0;베기;1할 「독」. 기술이 급소에 맞기 쉽다(C+1).;공격;방어;;4세대;Poison;1;1;\\씨뿌리기;풀;변화;0;90;1체;-;0;-;대상을 「씨뿌리기」 상태로 만들어 대상이 매 턴 종료 시 이 에리어의 포켓몬에게 「HP」를 1/8만큼 드레인당하게 만든다. 「타입 : 풀」에게 무효.;-;-;;1세대;Grass;1;1;\\정화;독;변화;0;100;1체;-;0;-;대상의 상태 이상을 치유한다. 그 후, 자신의 「HP」를 1/2만큼 회복한다.;-;-;;7세대;Poison;1;1;\\분노가루;벌레;변화;0;0;자신;-;2;가루, 선공;「우선도」+2. 대상이 자신을 공격하게 만든다. 「가루」 기술.「연속 제한 : 실패 확률 증가」.;-;-;「날따름」 상태와 동일 처리.;5세대;Bug;1;1;\\도우미;노말;변화;0;0;아군;-;5;선공;「우선도」+5. 아군을 턴 종료 시까지 「도우미」 상태로 만들어 기술 대미지를 강화(1.5배)한다.;-;-;;3세대;Normal;1;1;\\감싸기;노말;변화;0;0;아군;-;3;방어;「우선도」+3. 턴 종료 시까지 아군을 「유사 방어」 상태로 만들어 받는 대미지를 반감시킨다. 「연속 제한 (방어) : 실패 확률 증가」.;-;-;;3기;Normal;1;1;\\쉬프트업;노말;변화;0;0;아군;-;2;-;「우선도」+2. 턴 종료 시까지 아군의 「스피드」를 강화(1.5배)한다. 「연속 제한 : 실패 확률 증가」.;-;-;;3기;Normal;1;1;#';
function sampleTrainer() {
  const t = newTrainer();
  t.name = '예시 트레이너';
  const p = parseCopy(EXAMPLE, t);
  p.open = true;
  t.pokemon.push(p);
  return t;
}

/* ---------- 기술 범위 그림 (더블: 왼쪽 열 아군 · 오른쪽 열 상대 / 윗줄 = 자신·정면, 아랫줄 = 아군·대각) ---------- */
const RANGE_MAP = {
  '1체': 'AFD1',
  '자신': 'S',
  '상대 전체': 'FD',
  '자신 이외': 'AFD',
  '필드 전체': 'SAFD',
  '전체': 'SAFD',
  '정면': 'F',
  '자진': 'SA',
  '적진': 'FD',
  '아군 전체': 'SA',
  '아군': 'A',
  '대각': 'D'
};
function rangeGrid(v) {
  v = String(v ?? '').trim();
  const m = RANGE_MAP[v] || '';
  const one = m.includes('1');
  const c = (k, lab, full) => `<i class="${m.includes(k) ? (one ? 'pick' : 'on') : ''}${k === 'S' ? ' me' : ''}" title="${full}">${lab}</i>`;
  return `<span class="rgrid" title="범위: ${esc(v || '-')}${one ? ' · 이 중 1체를 고름' : ''}${m ? '' : ' · 그림 없음'}">${c('S', '아군', '자신')}${c('F', '상대', '정면의 상대')}${c('A', '아군', '옆의 아군')}${c('D', '상대', '대각선의 상대')}</span>`;
}

/* ── 조각 06_ui_common.js — 공통 UI · 태그 툴바 · DB 피커 · DB 필터 ── */
/* ---------- 공통 UI ---------- */
function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('on');
  t.classList.remove('act');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 1800);
}
/* 11-03 감우 (20번 검토 편의 11): 단추 달린 토스트 — 「실행 취소」 5초. 누르면 fn, 지나면 사라진다 */
function toastAct(m, label, fn, ms = 5000) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(m)}</span><button type="button" class="tact">${esc(label)}</button>`;
  t.classList.add('on', 'act');
  clearTimeout(toast.t);
  const b = t.querySelector('.tact');
  b.onclick = () => {
    t.classList.remove('on', 'act');
    clearTimeout(toast.t);
    try {
      fn();
    } catch (e) {
      console.warn('[toastAct]', e);
    }
  };
  toast.t = setTimeout(() => t.classList.remove('on', 'act'), ms);
}
/* 11-03 감우 (20번 검토 편의 4): 「⋯」 작은 메뉴 — 잘 안 쓰는 · 위험한 단추(이력 · 삭제)를 한 겹 안에. attrs 가 있으면 바깥 위임(data-act)으로, run 이 있으면 바로 */
function popMenu(anchor, items) {
  document.querySelectorAll('.popmenu').forEach(x => x.remove());
  const m = document.createElement('div');
  m.className = 'popmenu';
  m.setAttribute('role', 'menu');
  m.innerHTML = items
    .filter(Boolean)
    .map(
      x =>
        `<button type="button" role="menuitem" class="${x.danger ? 'danger' : ''}" ${x.attrs || ''} title="${esc(x.title || '')}">${x.label}</button>`
    )
    .join('');
  const host = anchor.parentNode;
  host.classList.add('pophost');
  host.appendChild(m);
  anchor.setAttribute('aria-expanded', 'true');
  {
    const L = Math.max(0, Math.min(anchor.offsetLeft + anchor.offsetWidth - m.offsetWidth, host.clientWidth - m.offsetWidth));
    m.style.left = L + 'px';
    m.style.right = 'auto';
    m.style.top = anchor.offsetTop + anchor.offsetHeight + 4 + 'px';
  } /* 누른 단추의 오른쪽 끝에 맞춰 바로 아래 */
  const close = () => {
    m.remove();
    host.classList.remove('pophost');
    anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onDoc, true);
    document.removeEventListener('keydown', onKey, true);
  };
  const onDoc = e => {
    if (!m.contains(e.target) && !anchor.contains(e.target)) close();
  };
  const onKey = e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      anchor.focus();
    }
  };
  setTimeout(() => {
    document.addEventListener('pointerdown', onDoc, true);
    document.addEventListener('keydown', onKey, true);
  }, 0);
  m.querySelectorAll('button').forEach((b, i) => {
    const it = items.filter(Boolean)[i];
    if (it.run)
      b.addEventListener('click', e => {
        e.stopPropagation();
        close();
        it.run();
      });
    else b.addEventListener('click', () => setTimeout(close, 0));
  });
  const f = m.querySelector('button');
  if (f && !matchMedia('(pointer:coarse)').matches) f.focus();
  return m;
}
const layers = [];
function openModal(html, { wide = false, onClose } = {}) {
  const l = document.createElement('div');
  l.className = 'layer';
  l.innerHTML = `<div class="mbox ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
  const opener = document.activeElement;
  MKROOT().appendChild(l);
  document.documentElement.classList.add('modal-on');
  layers.push({ l, onClose, opener });
  l.addEventListener('mousedown', e => {
    if (e.target === l) closeModal();
  });
  setTimeout(() => {
    const touch = matchMedia('(pointer:coarse)').matches;
    const f = $('[autofocus]', l) || (!touch && $('input,textarea', l));
    if (f && !(touch && f.matches('input,textarea'))) f.focus();
    else $('.mbox', l).focus();
  }, 30);
  return l;
}
function closeAllModals() {
  while (layers.length) closeModal();
}
function closeModal() {
  const o = layers.pop();
  if (!o) return;
  o.l.remove();
  if (!layers.length) document.documentElement.classList.remove('modal-on');
  o.onClose && o.onClose();
  if (o.opener && o.opener.isConnected && !layers.length)
    try {
      o.opener.focus({ preventScroll: true });
    } catch (e) {}
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const m = $('.menu');
  if (m) {
    m.remove();
    return;
  }
  const tm = MTOP();
  if (tm && tm.classList.contains('tools-open')) {
    toolsOpen(false);
    return;
  }
  if (layers.length) closeModal();
});
/* 10-24 망령: 폴더 고르기 창 (cur = 지금 상위, skip = 이 폴더와 그 아래는 고를 수 없다). 돌려줌: 폴더 id · '' = 맨 위 · null = 취소 */
function askFolder(title, msg, cur, skip) {
  return new Promise(res => {
    const l = openModal(
      `<div class="mhead"><h2>${esc(title)}</h2></div><div class="mbody"><p class="small muted" style="margin:0 0 8px">${esc(msg)}</p><select data-af style="width:100%"><option value="">(맨 위 — 다른 폴더 밖)</option>${fTreeOpts(cur, skip)}</select></div><div class="mfoot"><span class="sp"></span><button class="btn ghost" data-x="no">취소</button><button class="btn pri" data-x="ok">옮기기</button></div>`
    );
    l.addEventListener('click', e => {
      const x = e.target.closest('[data-x]');
      if (!x) return;
      const v = x.dataset.x === 'ok' ? $('[data-af]', l).value : null;
      closeModal();
      res(v);
    });
  });
}
function ask(msg, okLabel = '확인', danger = true) {
  return new Promise(res => {
    const l = openModal(
      `<div class="mhead"><h2>확인</h2></div><div class="mbody"><p style="margin:0">${msg}</p></div><div class="mfoot"><span class="sp"></span><button class="btn" data-x="no" ${danger ? 'autofocus' : ''}>취소</button><button class="btn ${danger ? 'acc' : 'pri'}" data-x="ok" ${danger ? '' : 'autofocus'}>${okLabel}</button></div>`,
      { onClose: () => res(false) }
    );
    l.addEventListener('click', e => {
      const x = e.target.dataset.x;
      if (!x) return;
      layers[layers.length - 1].onClose = null;
      closeModal();
      res(x === 'ok');
    });
  });
}
async function copyStr(s) {
  try {
    await navigator.clipboard.writeText(s);
    toast('복사했습니다');
  } catch (e) {
    const l = openModal(
      `<div class="mhead"><h2>직접 복사</h2></div><div class="mbody"><p class="small muted" style="margin:0">자동 복사가 막혀 있습니다. 아래 내용을 선택해 복사하세요.</p><textarea rows="6" readonly>${esc(s)}</textarea></div><div class="mfoot"><span class="sp"></span><button class="btn" data-x>닫기</button></div>`
    );
    const ta = $('textarea', l);
    ta.select();
    l.addEventListener('click', e => {
      if (e.target.dataset.x != null) closeModal();
    });
  }
}
async function saveFile(filename, data) {
  try {
    if (window.claude && claude.use) {
      const d = await claude.use('downloads');
      if (d) {
        await d.save({ filename, data });
        return;
      }
    }
  } catch (e) {
    if (e && e.code === 'declined') return toast('저장을 취소했습니다');
  }
  try {
    const blob = data instanceof Blob ? data : new Blob([data]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) {
    toast('이 화면에서는 파일 저장을 할 수 없습니다');
  }
}
function rich(s) {
  return esc(brN(s))
    .replace(/\\n|\n/g, '<br>')
    .replace(/【((?:[^【】]|【[^【】]*】)*)】/g, '<span class="tg">$1</span>');
}
const banRe = () => {
  try {
    return S.db.ban ? new RegExp(S.db.ban) : null;
  } catch (e) {
    return null;
  }
};
function banHits(s) {
  const re = banRe();
  if (!re || !s) return [];
  const g = new RegExp(re.source, 'g');
  return [...new Set(String(s).match(g) || [])];
}
/* 금지어 목록 ↔ S.db.ban 정규식 (10-23 망령: 표 탭 「금지어」 칸에서 보기 · 추가 · 고치기 · 지우기).
   한 단어 = 글자 그대로 (괄호 · 점도 글자). \ [ * + ? { 가 들어간 것만 정규식 조각으로 그대로 둔다 */
const BAN_RAW = /\\|\[|[*+?{]/;
function banSplit(src) {
  const out = [];
  let cur = '',
    bs = false,
    depth = 0;
  for (const ch of String(src || '')) {
    if (bs) {
      cur += '\\' + ch;
      bs = false;
      continue;
    }
    if (ch === '\\') {
      bs = true;
      continue;
    }
    if (ch === '[' || ch === '(') depth++;
    if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
    if (ch === '|' && !depth) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out
    .map(w => w.trim())
    .filter(Boolean)
    .map(w => {
      const plain = w.replace(/\\([^A-Za-z0-9])/g, '$1');
      return BAN_RAW.test(plain) || /\\[A-Za-z0-9]/.test(w) ? { w, raw: true } : { w: plain };
    });
}
function banJoin(list) {
  const seen = new Set();
  return list
    .filter(x => x && x.w && !seen.has(x.w) && seen.add(x.w))
    .map(x => (x.raw ? x.w : x.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('|');
}
function banList() {
  return banSplit(S.db.ban);
}
function banSet(list) {
  S.db.ban = banJoin(list);
  save(true);
}
function banMark(s) {
  const re = banRe();
  if (!re || !s) return esc(s || '');
  const g = new RegExp(re.source, 'g');
  let out = '',
    i = 0;
  for (const m of String(s).matchAll(g)) {
    if (!m[0]) {
      g.lastIndex++;
      continue;
    }
    out += esc(s.slice(i, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
    i = m.index + m[0].length;
  }
  return out + esc(s.slice(i));
}
/* 저장된 캐릭터 전체에서 금지어 찾기: 포켓몬 포텐셜 · 전용 · 트레이너 고유 */
function banScan() {
  const rows = [];
  for (const t of S.trainers) {
    const tn = t.name || '(이름 없는 트레이너)';
    (t.unique || []).forEach((u, i) => {
      if (u && u.eff) {
        const h = banHits(u.eff);
        if (h.length) rows.push({ t: tn, p: '트레이너 고유', n: u.name || '고유 ' + (i + 1), h, eff: u.eff });
      }
    });
    for (const p of t.pokemon || []) {
      const pn = p.name || p.species || '(포켓몬)';
      (p.pots || []).forEach((n, i) => {
        if (!n) return;
        const e = potEffOf(p, i);
        const h = banHits(e);
        if (h.length) rows.push({ t: tn, p: pn, n, h, eff: e });
      });
      for (const x of [p.excl, ...(p.exclX || [])])
        if (x && x.eff) {
          const h = banHits(x.eff);
          if (h.length) rows.push({ t: tn, p: pn, n: (x.name || '전용') + ' (전용)', h, eff: x.eff });
        }
    }
  }
  return rows;
}
let BANQ = '',
  BANED = -1;
function banBoxHTML() {
  const L = banList();
  const q = BANQ.trim();
  const vis = L.map((x, i) => [x, i]).filter(([x]) => !q || x.w.includes(q));
  return `<h3>금지어 <span class="small muted" style="font-weight:400">${L.length}개 · 포텐셜 효과 글에 들어가면 편집 창과 슬롯에 경고</span><span class="sp"></span><button class="btn sm ghost" data-bw="reset">기본값으로</button></h3>
  <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:8px"><input type="text" id="banNew" placeholder="새 금지어 — 여러 개는 쉼표(,)나 줄바꿈으로" style="flex:1;min-width:220px"><button class="btn sm pri" data-bw="add">추가</button><input type="search" id="banQ" value="${esc(BANQ)}" placeholder="목록에서 찾기" style="width:160px"></div>
  <div class="banlist">${vis.map(([x, i]) => (i === BANED ? `<span class="banw ed"><input type="text" id="banEd" value="${esc(x.w)}" data-i="${i}"><button class="btn xs pri" data-bw="edok" data-i="${i}">확인</button><button class="btn xs ghost" data-bw="edx">취소</button></span>` : `<span class="banw ${x.raw ? 'raw' : ''}" title="${x.raw ? '정규식 조각 — 글자 그대로가 아니다' : '눌러서 고치기'}"><b data-bw="ed" data-i="${i}">${esc(x.w)}</b><button class="bx" data-bw="del" data-i="${i}" aria-label="지우기">✕</button></span>`)).join('') || `<span class="small muted">${q ? '찾는 금지어가 없습니다' : '금지어가 없습니다'}</span>`}</div>
  <div class="cgrid" style="margin-top:10px"><div><label class="lbl">문구로 확인하기<textarea id="banTest" rows="3" placeholder="효과 글을 붙여 넣으면 걸리는 표현에 표시가 붙습니다"></textarea></label><div id="banTestOut" class="small" style="margin-top:4px"></div></div>
   <div><div class="row" style="gap:6px"><b class="small">내 캐릭터에서 찾기</b><span class="sp"></span><button class="btn sm" data-bw="scan">찾기</button></div><div id="banScanOut" class="small muted" style="margin-top:4px">저장된 트레이너 · 포켓몬의 포텐셜 · 전용 · 고유 효과 글을 훑습니다.</div></div></div>
  <details style="margin-top:8px"><summary class="small">고급: 정규식 그대로 고치기</summary><textarea data-p="db.ban" id="banRawTa" rows="4" class="mono" style="font-size:12px;width:100%">${esc(S.db.ban)}</textarea><div class="small muted">| 로 나눈 정규식입니다. 위 목록에서 고치면 괄호 · 점 같은 글자는 알아서 글자 그대로 처리됩니다.</div></details>`;
}
function banRefresh(keepFocus) {
  const b = $('#banBox');
  if (!b) return;
  b.innerHTML = banBoxHTML();
  if (keepFocus) {
    const q = $('#banQ');
    if (q) {
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
    }
  }
  const e = $('#banEd');
  if (e) {
    e.focus();
    e.select();
  }
}

/* ---------- 태그 툴바 ---------- */
function tagbarHTML() {
  return `<div class="tagbar" data-tagbar>${S.db.tags.map((t, i) => `<button type="button" data-tagi="${i}" title="${esc(t[1])}">【${esc(t[0])}】${t[2] ? ' ▾' : ''}</button>`).join('')}<span class="sep"></span>
 <button type="button" data-ins="/" title="태그와 본문 구분">/</button><button type="button" data-ins="「」" title="용어 괄호">「」</button><button type="button" data-ins="『』" title="포텐셜 괄호">『』</button><button type="button" data-ins="\n①" title="효과 번호">①</button><button type="button" data-ins="\n②">②</button><button type="button" data-ins="\n③">③</button><span class="sep"></span><button type="button" data-tagfix title="줄 앞의 태그를 규칙 순서로 정렬하고 빠진 「/」를 보충합니다">태그 순서 정리</button></div><div class="taghelp" data-taghelp>태그를 누르면 커서 위치에 들어가고, 여기에 그 태그의 설명이 나옵니다.</div>`;
}
function insertAt(ta, s) {
  if (!ta) return;
  const a = ta.selectionStart ?? ta.value.length,
    b = ta.selectionEnd ?? a;
  let ins = s;
  if (s === '「」' || s === '『』') {
    ins = s[0] + ta.value.slice(a, b) + s[1];
  }
  ta.value = ta.value.slice(0, a) + ins + ta.value.slice(b);
  const pos = (s === '「」' || s === '『』') && a === b ? a + 1 : a + ins.length;
  ta.focus();
  ta.setSelectionRange(pos, pos);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}
function bindTagbar(root, getTa) {
  root.addEventListener('mouseover', e => {
    const b = e.target.closest('[data-tagi]');
    if (b) {
      const h = $('[data-taghelp]', root);
      if (h) h.innerHTML = `<span class="tg">${esc(S.db.tags[+b.dataset.tagi][0])}</span> ${esc(S.db.tags[+b.dataset.tagi][1])}`;
    }
  });
  root.addEventListener('mousedown', e => {
    if (e.target.closest('[data-tagi],[data-ins],[data-tagfix]')) e.preventDefault();
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-tagi],[data-ins],[data-tagfix]');
    if (!b) return;
    const ta = getTa();
    if (b.dataset.tagfix != null) {
      if (!ta) return;
      const v = tagFix(ta.value);
      if (v !== ta.value) {
        ta.value = v;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        toast('태그 순서를 정리했습니다');
      } else toast('고칠 태그가 없습니다');
      return;
    }
    if (b.dataset.ins != null) return insertAt(ta, b.dataset.ins);
    const t = S.db.tags[+b.dataset.tagi];
    {
      const h = $('[data-taghelp]', root);
      if (h) h.innerHTML = `<span class="tg">${esc(t[0])}</span> ${esc(t[1])}`;
    }
    if (!t[2]) return insertAt(ta, '【' + t[0] + '】');
    $$('.menu').forEach(m => m.remove());
    const m = document.createElement('div');
    m.className = 'menu';
    m.innerHTML = t[2]
      .split('|')
      .map(v => `<button type="button" data-v="${esc(v)}">【${esc(v)}】</button>`)
      .join('');
    MKROOT().appendChild(m);
    const r = b.getBoundingClientRect();
    m.style.left = Math.min(r.left, innerWidth - 190) + 'px';
    m.style.top = r.bottom + 4 + 'px';
    m.addEventListener('mousedown', ev => ev.preventDefault());
    m.addEventListener('click', ev => {
      const v = ev.target.dataset.v;
      if (v != null) {
        insertAt(ta, '【' + v + '】');
        m.remove();
      }
    });
    setTimeout(
      () =>
        document.addEventListener('click', function off(ev) {
          if (!m.contains(ev.target)) {
            m.remove();
            document.removeEventListener('click', off);
          }
        }),
      0
    );
  });
}

/* 태그 순서 규칙: 태그는 연속해서 쓰고 마지막에 「/」, 순서는 태그 사전 순
   12-20 망령 「페이즈 체인지 트리거가 태그로 없다고 떠」: 사전의 변형(【페이즈 체인지 : 1】 등)과 「: 숫자」 붙은 꼴도 그 태그로 본다 */
function tagVariants(t) {
  return String(t[2] || '').split('|');
}
const TAG_COUNT = /\s*[:：]\s*(\d+|N)$/;
function tagOrderIdx(tag) {
  const tags = S.db.tags.map(t => t[0]);
  let i = tags.indexOf(tag);
  if (i >= 0) return i;
  i = S.db.tags.findIndex(t => tagVariants(t).includes(tag));
  if (i >= 0) return i;
  if (TAG_COUNT.test(tag)) return tagOrderIdx(tag.replace(TAG_COUNT, ''));
  if (/^(\d+|N)\s*\/\s*시$/.test(tag)) return tags.indexOf('N/시');
  if (/^(지시|육성|통솔|능력)\s*:/.test(tag)) return tags.indexOf('자질');
  return tags.indexOf(tag.replace(/\s*\(.*$/, '').trim());
}
const LINE_RE = /^(\s*[①-⑳]?\s*)((?:【(?:[^【】]|【[^【】]*】)*】\s*)+)([\s\S]*)$/;
function lineTags(m) {
  return [...m[2].matchAll(/【((?:[^【】]|【[^【】]*】)*)】/g)].map(x => x[1].trim());
}
function tagLint(s) {
  const msg = [];
  String(s || '')
    .split('\n')
    .forEach((ln, n) => {
      const m = ln.match(LINE_RE);
      if (!m) return;
      const tags = lineTags(m);
      const ix = tags.map(tagOrderIdx);
      const unk = tags.filter((t, i) => ix[i] < 0);
      const L = String(s).includes('\n') ? n + 1 + '줄: ' : '';
      if (unk.length) msg.push(L + '사전에 없는 태그 ' + unk.map(t => '【' + t + '】').join(''));
      const known = ix.filter(i => i >= 0);
      if (known.some((v, i) => i && v < known[i - 1])) msg.push(L + '태그 순서가 규칙과 다릅니다');
      if (m[3].trim() && !m[3].startsWith('/')) msg.push(L + '태그 뒤에 「/」가 없습니다');
    });
  return msg;
}
function tagFix(s) {
  return String(s || '')
    .split('\n')
    .map(ln => {
      const m = ln.match(LINE_RE);
      if (!m) return ln;
      const sorted = lineTags(m)
        .map((t, i) => ({ t, i, k: tagOrderIdx(t) }))
        .sort((a, b) => (a.k < 0 ? 999 : a.k) - (b.k < 0 ? 999 : b.k) || a.i - b.i)
        .map(x => '【' + x.t + '】')
        .join('');
      let rest = m[3];
      if (rest.trim() && !rest.startsWith('/')) rest = '/' + rest.replace(/^\s+/, '');
      return m[1] + sorted + rest;
    })
    .join('\n');
}
function lintHTML(s) {
  const l = tagLint(s);
  return l.length ? `<div class="taglint">${l.map(esc).join('<br>')} · 「태그 순서 정리」 버튼으로 고칠 수 있습니다</div>` : '';
}

/* ---------- DB 검색 피커 ---------- */
function rowHTML(kind, r, sel) {
  if (kind === 'moves')
    return `<div tabindex="0" role="button" data-kbd class="pkr ${sel ? 'sel' : ''}" data-pick="${esc(r[2])}"><div><div class="t1">${tchip(r[5])}<b>${esc(r[2])}</b><span class="kindb">${esc(r[6])}</span>${S.custom.moves.includes(r[2]) ? '<span class="kindb">오리지널</span>' : ''}${mvOldOnly(r) ? '<span class="kindb">올드 전용</span>' : ''}</div><div class="t2">${rich(r[13])}</div></div><div class="meta">${rangeGrid(r[9])}<span>위력 ${esc(r[7])} · 명중 ${esc(r[8])}</span><span>${esc(r[9])} · 우선도 ${esc(r[11])} · 소켓 <b>${esc(r[0])}</b></span></div></div>`;
  if (kind === 'abil')
    return `<div tabindex="0" role="button" data-kbd class="pkr ${sel ? 'sel' : ''}" data-pick="${esc(r[1])}"><div><div class="t1"><b>${esc(r[1])}</b>${r[3] === 'O' ? '<span class="kindb">틀깨기 대상</span>' : ''}${r[4] === 'O' ? '<span class="kindb">방호</span>' : ''}${abKindChip(r)}${fxRmChip('trait', r[1])}</div><div class="t2">${rich(r[2])}</div>${r[6] ? `<div class="t2 muted small">비고 · ${esc(r[6])}</div>` : ''}</div><div class="meta">소켓 <b>${esc(r[0])}</b></div></div>`;
  if (kind === 'items')
    return `<div tabindex="0" role="button" data-kbd class="pkr ${sel ? 'sel' : ''}" data-pick="${esc(r[1])}"><div><div class="t1">${itemIco(r[1])}<b>${esc(r[1])}</b><span class="kindb">${esc(r[0])}</span>${r[3] === 'O' ? '<span class="kindb">소모</span>' : ''}${ilockChip(r[1])}${fxRmChip('item', r[1])}</div><div class="t2">${rich(r[4])}${r[6] && r[6] !== '-' ? ` <span class="faint">· ${esc(r[6])}</span>` : ''}</div></div><div class="meta">소켓 <b>${esc(r[5])}</b></div></div>`;
  if (kind === 'old') {
    const tot = r.slice(11, 17).reduce((a, b) => a + (+b || 0), 0);
    return `<div tabindex="0" role="button" data-kbd class="pkr ${sel ? 'sel' : ''}" data-pick="${esc(r[1])}"><div><div class="t1">${tchip(r[3])}${tchip(r[4])}<b>${esc(r[1])}</b>${r[10] === 'O' ? '<span class="kindb">메가</span>' : ''}<span class="kindb">${esc(r[0])}</span></div><div class="t2">${[
      r[5],
      r[6],
      r[7]
    ]
      .filter(a => a && a !== '-')
      .map(esc)
      .join(
        ' / '
      )} · 알그룹 ${esc(r[8])}${r[9] && r[9] !== '-' ? ' / ' + esc(r[9]) : ''} <span class="faint">${esc(r[2])}</span></div></div><div class="meta num"><span>${r.slice(11, 17).map(esc).join('-')}</span><span>합 <b>${tot}</b>${String(r[17] ?? '').trim() ? ` · 프라이드 <b>${esc(r[17])}</b>` : ''}</span></div></div>`;
  }
  if (kind === 'points')
    return `<div tabindex="0" role="button" data-kbd class="pkr" data-pick="${esc(r[4])}"><div><div class="t1"><b>${esc(r[4])}</b><span class="kindb">${esc(r[1])}</span></div><div class="t2">${esc(r[5])}</div></div><div class="meta">${esc(r[3])} −${esc(r[6])}</div></div>`;
  return `<div tabindex="0" role="button" data-kbd class="pkr ${sel ? 'sel' : ''}" data-pick="${esc(r[1])}"><div><div class="t1"><span class="kindb">${esc(r[0])}</span><b>${esc(r[1])}</b>${kind === 'pots' ? fxRmChip('pot', r[1]) : ''}</div><div class="t2">${rich(r[2])}${r[3] ? ` <span class="faint">· ${esc(r[3])}</span>` : ''}</div></div><div class="meta"></div></div>`;
}
/* 12-02 망령 「DB에 그거 첨부시키면 장착칸이나 출력할 때 이미지도 볼 수 있게」: 소지품 이름 앞의 작은 그림 (js/itemicon.js · 그림 없으면 빈 글) */
const itemIco = name => (window.MK_ITEMICON ? window.MK_ITEMICON.html(name) : '');

/* ---------- 소지품 해금 표: [장소, 품목(쉼표), 조건 메모, '열림'|'잠김'] ---------- */
function ilockMap() {
  const mp = new Map();
  for (const r of S.db.ilock || []) {
    if (!r) continue;
    for (const n of String(r[1] || '')
      .split(/[,，·]/)
      .map(x => x.trim())
      .filter(Boolean))
      mp.set(n, { place: String(r[0] || ''), cond: String(r[2] || ''), open: r[3] === '열림' });
  }
  return mp;
}
const ilockOf = n => (n ? ilockMap().get(String(n).trim()) || null : null);
const ilockChip = n => {
  const l = ilockOf(n);
  return l
    ? `<span class="kindb ${l.open ? 'lk-open' : 'lk-lock'}" title="${esc(l.cond || '')}">${l.open ? '열림' : '잠김'} · ${esc(l.place)}</span>`
    : '';
};
/* ---------- DB 필터 ---------- */
const numOf = v => (String(v ?? '').match(/-?\d+(\.\d+)?/g) || []).map(Number);
const splitTags = v =>
  String(v || '')
    .split(/[,，/]/)
    .map(x => x.trim())
    .filter(x => x && x !== '-');
const hashTags = v => String(v || '').match(/#[^\s,#]+/g) || [];
const abTags = v => [
  ...new Set(
    (String(v || '').match(/【(?:[^【】]|【[^【】]*】)*】/g) || []).map(x =>
      x
        .slice(1, -1)
        .replace(/\s*\(.*$/, '')
        .replace(/^\d+\s*\/\s*시$/, 'N/시')
        .trim()
    )
  )
];
const potGroup = k =>
  String(k || '')
    .replace(/^\d+(\.\d+)*\.\s*/, '')
    .trim() || '-';
const potGroupCode = k => {
  const m = String(k || '').match(/^(\d+)/);
  return m ? +m[1] : 9999;
};
const FILT = {
  moves: [
    { id: 'sock', label: '소켓', get: r => [r[0]], sort: 'num' },
    { id: 'acc', label: '명중', get: r => [r[8]], sort: 'numd' },
    {
      id: 'prio',
      label: '우선도',
      get: r => [r[11]],
      sort: 'num',
      extra: [
        ['>0', '＋ 선공 (1 이상)'],
        ['<0', '－ 후공 (-1 이하)']
      ]
    },
    { id: 'tagc', label: '분류 태그', get: r => splitTags(r[12]), sort: 'cnt' },
    { id: 'htag', label: '# 태그', get: r => hashTags(r[1]), sort: 'cnt' },
    { id: 'rng', label: '범위', get: r => [String(r[9]).trim()], sort: 'cnt' },
    { id: 'con', label: '접촉', get: r => [r[10]], sort: 'cnt' }
  ],
  abil: [
    { id: 'sock', label: '소켓', get: r => [r[0]], sort: 'num' },
    { id: 'tag', label: '태그', get: r => abTags(r[2]), sort: 'cnt', none: '태그 없음' },
    { id: 'brk', label: '틀깨기 대상', get: r => [r[3]], sort: 'cnt' },
    { id: 'prot', label: '방호 특성', get: r => [r[4]], sort: 'cnt' },
    { id: 'kind', label: '구분', get: r => [{ gm: 'GM 전용', old: '올타 전용' }[abKind(r)] || '범용'], sort: 'cnt' }
  ] /* 11-06 12:34 망령 「구분도 소켓 · 태그처럼 항목 필터로 · 체크 말고」 */,
  pots: [{ id: 'grp', label: '큰 종류', get: r => [potGroup(r[0])], sort: 'code' }],
  items: [
    { id: 'sock', label: '소켓', get: r => [r[5]], sort: 'num' },
    { id: 'cons', label: '소모', get: r => [r[3]], sort: 'cnt' },
    {
      id: 'lock',
      label: '해금',
      get: r => {
        const l = ilockOf(r[1]);
        return [l ? (l.open ? '특제 · 열림' : '특제 · 잠김') : '기본'];
      },
      sort: 'cnt',
      when: () => (S.db.ilock || []).length > 0
    },
    {
      id: 'place',
      label: '장소',
      get: r => {
        const l = ilockOf(r[1]);
        return l ? [l.place] : [];
      },
      sort: 'cnt',
      none: '기본 (장소 없음)',
      when: () => (S.db.ilock || []).length > 0
    }
  ],
  old: [
    { id: 'mega', label: '메가', get: r => [r[10] === 'O' ? '메가진화' : '일반'], sort: 'cnt' },
    { id: 't', label: '타입', get: r => [r[3], r[4]].filter(x => x && x !== '-'), sort: 'cnt' },
    { id: 'egg', label: '알그룹', get: r => [r[8], r[9]].filter(x => x && x !== '-'), sort: 'cnt' }
  ]
};
function xfOptions(kind, F) {
  const cnt = new Map(),
    code = new Map();
  for (const r of S.db[kind]) {
    if (r[DBS[kind].key] === '') continue;
    const vs = F.get(r);
    if (!vs.length && F.none) cnt.set('∅', (cnt.get('∅') || 0) + 1);
    for (const v of vs) {
      if (v === '' || v == null) continue;
      cnt.set(v, (cnt.get(v) || 0) + 1);
      if (F.sort === 'code') {
        const c = potGroupCode(r[0]);
        code.set(v, Math.min(code.get(v) ?? 9999, c));
      }
    }
  }
  const ks = [...cnt.keys()];
  const n = v => {
    const x = numOf(v);
    return x.length ? x[0] : 1e9;
  };
  if (F.sort === 'num') ks.sort((a, b) => n(a) - n(b) || KO.compare(a, b));
  else if (F.sort === 'numd') ks.sort((a, b) => n(b) - n(a));
  else if (F.sort === 'code') ks.sort((a, b) => code.get(a) - code.get(b) || KO.compare(a, b));
  else ks.sort((a, b) => cnt.get(b) - cnt.get(a));
  return ks.map(k => [k, (k === '∅' ? F.none : k === '0' && F.id === 'acc' ? '0 (필중·변화)' : k) + ` (${cnt.get(k)})`]);
}
function xfActive(kind, st) {
  return (
    (FILT[kind] || []).some(F => st.f && st.f[F.id]) ||
    (kind === 'moves' && ((st.pmin !== '' && st.pmin != null) || (st.pmax !== '' && st.pmax != null)))
  );
}
function xfHTML(kind, st) {
  st.f = st.f || {};
  const F = (FILT[kind] || []).filter(x => !x.when || x.when());
  return (
    F.map(
      x =>
        `<select data-xf="${x.id}" title="${esc(x.label)}" class="${st.f[x.id] ? 'xfon' : ''}"><option value="">${esc(x.label)}: 전체</option>${(x.extra || []).map(([v, l]) => `<option value="${esc(v)}" ${st.f[x.id] === v ? 'selected' : ''}>${esc(x.label + ': ' + l)}</option>`).join('')}${xfOptions(
          kind,
          x
        )
          .map(([v, l]) => `<option value="${esc(v)}" ${st.f[x.id] === v ? 'selected' : ''}>${esc(x.label + ': ' + l)}</option>`)
          .join('')}</select>`
    ).join('') +
    (kind === 'moves'
      ? `<span class="row small xfpow" style="gap:4px;flex-wrap:nowrap">위력<input data-pr="pmin" inputmode="numeric" value="${esc(st.pmin ?? '')}" placeholder="최소" style="width:58px">~<input data-pr="pmax" inputmode="numeric" value="${esc(st.pmax ?? '')}" placeholder="최대" style="width:58px"></span>`
      : '') +
    (xfActive(kind, st) ? `<button type="button" class="btn sm ghost" data-xfreset>필터 초기화</button>` : '')
  );
}
function filterRows(kind, st) {
  const D = DBS[kind];
  const q = String(st.q || '')
    .trim()
    .toLowerCase();
  const F = (FILT[kind] || []).filter(x => st.f && st.f[x.id]);
  const pmin = st.pmin !== '' && st.pmin != null && !isNaN(+st.pmin) ? +st.pmin : null,
    pmax = st.pmax !== '' && st.pmax != null && !isNaN(+st.pmax) ? +st.pmax : null;
  return rankSort(
    S.db[kind].filter(r => {
      if (r[D.key] === '') return false;
      if (kind !== 'abil' && st.hideOrig && !st.orig && !st.mine && S.custom[kind].includes(r[D.key]) && !(st.has && st.has(r[D.key]))) return false;
      if (kind === 'abil' && st.hideOrig && !st.orig && abKind(r) === 'gm' && !(st.f && st.f.kind === 'GM 전용') && !(st.has && st.has(r[1])))
        return false; /* 11-06 망령: 특성은 오리지널 대신 「GM 전용」을 숨긴다 (예전 시즌 오리지널은 구분이 없어서) */ /* 10-26 망령: 포켓몬 만들 때 특성 목록엔 오리지널을 「오리지널 보기」를 눌러야 보인다 · 10-27 기술도 같게 (이미 든 기술은 보인다) */
      if (kind === 'moves' && st.hideOldOnly && !st.oldShow && mvOldOnly(r) && !(st.has && st.has(r[2]))) return false;
      if (
        kind === 'abil' &&
        st.hideOldOnly &&
        !st.oldShow &&
        abKind(r) === 'old' &&
        !(st.f && st.f.kind === '올타 전용') &&
        !(st.has && st.has(r[1]))
      )
        return false; /* 11-06: 올드 타입이 아닌 포켓몬에겐 올타 전용 특성도 숨긴다 */ /* 10-27 망령: 올드 타입이 아닌 포켓몬에겐 올드 타입 전용 기술을 숨긴다 */
      if (st.type && kind === 'moves' && !String(r[5]).startsWith(st.type)) return false;
      if (st.cat && kind === 'moves' && r[6] !== st.cat) return false;
      if (st.kind && (kind === 'pots' || kind === 'items' || kind === 'old') && r[0] !== st.kind) return false;
      for (const x of F) {
        const v = st.f[x.id];
        if (x.id === 'prio' && (v === '>0' || v === '<0')) {
          const ns = numOf(r[11]);
          if (!ns.some(n => (v === '>0' ? n > 0 : n < 0))) return false;
          continue;
        }
        const vs = x.get(r);
        if (v === '∅') {
          if (vs.length) return false;
          continue;
        }
        if (!vs.includes(v)) return false;
      }
      if (kind === 'moves' && (pmin != null || pmax != null)) {
        const ns = numOf(r[7]);
        if (!ns.length) return false;
        const lo = Math.min(...ns),
          hi = Math.max(...ns);
        if (pmin != null && hi < pmin) return false;
        if (pmax != null && lo > pmax) return false;
      }
      if (st.mine && kind !== 'abil' && !S.custom[kind].includes(r[D.key])) return false; /* 특성은 「오리지널만」 대신 「구분」 필터 */
      if (!q) return true;
      if (st.nameOnly) return String(r[D.key]).toLowerCase().includes(q);
      return r.join(' ').toLowerCase().includes(q);
    }),
    q && !st.noRank ? qRank(kind, q) : null
  );
}
/* 11-03 감우 (20번 검토 편의 2): 검색어가 있으면 이름 완전 일치 → 이름 시작 → 이름 포함 → 효과문만 맞는 것 순 (같은 등급 안에서는 원래 순서) */
function qRank(kind, q) {
  const D = DBS[kind];
  return r => {
    const n = String(r[D.key]).toLowerCase();
    return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3;
  };
}
function rankSort(rows, rk) {
  if (!rk) return rows;
  return rows
    .map((r, i) => [rk(r), i, r])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(x => x[2]);
}
function kindSelect(kind, st, attr) {
  const ks = [...new Set(S.db[kind].map(r => r[0]))].filter(x => x !== '');
  const g = kind === 'pots' && st.f && st.f.grp ? ks.filter(k => potGroup(k) === st.f.grp) : ks;
  return `<select ${attr} style="max-width:240px"><option value="">${kind === 'old' ? '모든 지역' : kind === 'pots' ? '세부 종류: 전체' : '모든 종류'}</option>${g.map(k => `<option value="${esc(k)}" ${st.kind === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`;
}
function pickerFilters(kind, st) {
  const chk = `<label class="row small"><input type="checkbox" data-fn ${st.nameOnly ? 'checked' : ''}>이름만 검색</label>${kind === 'abil' ? '' : `<label class="row small"><input type="checkbox" data-fm ${st.mine ? 'checked' : ''}>오리지널만</label>`}`;
  if (kind === 'moves')
    return `<div class="tchips">${S.db.types
      .filter(t => !['-', '와일드', '다크'].includes(t[0]))
      .map(
        t =>
          `<button type="button" data-ft="${esc(t[0])}" class="${st.type === t[0] ? 'on' : ''}" style="background:${safeCss(t[1])};color:${safeCss(t[2])}">${esc(t[0])}</button>`
      )
      .join('')}</div>
  <div class="row xfrow"><select data-fc><option value="">분류: 전체</option>${['물리', '특수', '변화'].map(c => `<option ${st.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select>${xfHTML(kind, st)}</div><div class="row">${chk}</div>`;
  if (kind === 'pots' || kind === 'items' || kind === 'old')
    return `<div class="row xfrow">${kind === 'pots' ? xfHTML(kind, st) + kindSelect(kind, st, 'data-fk') : kindSelect(kind, st, 'data-fk') + xfHTML(kind, st)}${chk}</div>`;
  return `<div class="row xfrow">${xfHTML(kind, st)}${chk}</div>`;
}
function mountPicker(root, kind, st, { chosen, onPick }) {
  const draw = () => {
    const rows = filterRows(kind, st);
    const ch = chosen ? chosen() : new Set();
    keepFocus(root, () => {
      $('[data-pkfilters]', root).innerHTML = pickerFilters(kind, st);
    });
    const fc = fCount(kind, st);
    const fb = $('[data-pkfn]', root);
    if (fb) fb.textContent = fc ? ' ' + fc : '';
    $('[data-pkcount]', root).textContent = `${rows.length}건`;
    $('[data-pkrows]', root).innerHTML =
      rows
        .slice(0, st.lim)
        .map(r => rowHTML(kind, r, ch.has(r[DBS[kind].key])))
        .join('') +
      (rows.length > st.lim
        ? `<button type="button" class="btn ghost" data-more style="margin:6px">더 보기 (${rows.length - st.lim}건 남음)</button>`
        : '') +
      (rows.length ? '' : '<div class="empty" style="border:0">검색 결과가 없습니다. 아래에서 오리지널로 직접 만들 수 있습니다.</div>');
  };
  root.addEventListener('input', e => {
    if (e.target.matches('[data-pkq]')) {
      st.q = e.target.value;
      st.lim = 120;
      clearTimeout(st.t);
      st.t = setTimeout(draw, 120);
    } else if (e.target.matches('[data-pr]')) {
      st[e.target.dataset.pr] = e.target.value.trim();
      st.lim = 120;
      clearTimeout(st.t);
      st.t = setTimeout(draw, 300);
    }
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-fc]')) st.cat = t.value;
    else if (t.matches('[data-fk]')) st.kind = t.value;
    else if (t.matches('[data-fn]')) st.nameOnly = t.checked;
    else if (t.matches('[data-fm]')) st.mine = t.checked;
    else if (t.matches('[data-xf]')) {
      st.f = st.f || {};
      st.f[t.dataset.xf] = t.value;
      if (t.dataset.xf === 'grp') st.kind = '';
    } else if (t.matches('[data-pr]')) st[t.dataset.pr] = t.value.trim();
    else return;
    st.lim = 120;
    draw();
  });
  root.addEventListener('click', e => {
    const ft = e.target.closest('[data-ft]');
    if (ft) {
      st.type = st.type === ft.dataset.ft ? '' : ft.dataset.ft;
      draw();
      return;
    }
    const tg = e.target.closest('[data-pkftog]');
    if (tg) {
      const w = $('[data-pkfwrap]', root);
      const on = !w.classList.contains('on');
      w.classList.toggle('on', on);
      tg.setAttribute('aria-expanded', on);
      return;
    }
    const oo = e.target.closest('[data-pkold]');
    if (oo) {
      st.oldShow = !st.oldShow;
      oo.classList.toggle('on', st.oldShow);
      oo.setAttribute('aria-pressed', st.oldShow ? 'true' : 'false');
      st.lim = 120;
      draw();
      return;
    }
    const og = e.target.closest('[data-pkorig]');
    if (og) {
      st.orig = !st.orig;
      og.classList.toggle('on', st.orig);
      og.setAttribute('aria-pressed', st.orig ? 'true' : 'false');
      st.lim = 120;
      draw();
      return;
    }
    if (e.target.closest('[data-more]')) {
      st.lim += 200;
      draw();
      return;
    }
    if (e.target.closest('[data-xfreset]')) {
      st.f = {};
      st.pmin = '';
      st.pmax = '';
      st.kind = '';
      st.cat = '';
      st.type = '';
      draw();
      return;
    }
    const r = e.target.closest('[data-pick]');
    if (r) {
      onPick(r.dataset.pick);
      draw();
    }
  });
  draw();
  return draw;
}
function pickerShell(kind, st) {
  return `<div class="row pkhead"><input data-pkq type="search" enterkeyhint="search" placeholder="${DBS[kind].t} 이름·효과 검색" value="${esc(st.q)}" style="flex:1" autofocus><span class="small muted" data-pkcount></span>${st.hideOrig ? `<button type="button" class="btn sm ftog${st.orig ? ' on' : ''}" data-pkorig aria-pressed="${st.orig ? 'true' : 'false'}" title="${kind === 'abil' ? 'GM 전용 특성도' : '오리지널 ' + DBS[kind].t + '도'} 목록에 보이기">${kind === 'abil' ? 'GM 전용 보기' : '오리지널 보기'}</button>` : ''}${st.hideOldOnly ? `<button type="button" class="btn sm ftog${st.oldShow ? ' on' : ''}" data-pkold aria-pressed="${st.oldShow ? 'true' : 'false'}" title="『올드 타입』 전용 ${kind === 'abil' ? '특성' : '기술'}도 목록에 보이기 (이 포켓몬은 올드 타입 계열이 아님)">올드 전용 보기</button>` : ''}<button type="button" class="btn sm ftog" data-pkftog aria-expanded="false">필터<b class="fn" data-pkfn></b></button></div><div class="fwrap" data-pkfwrap><div data-pkfilters></div></div><div class="pkrows" data-pkrows></div>`;
}
/* 필터를 다시 그려도 쓰던 칸에 초점과 커서를 돌려놓는다 */
function keepFocus(root, fn) {
  const a = document.activeElement;
  let key = null,
    ss = null,
    se = null;
  if (a && root.contains(a)) {
    for (const at of ['data-xf', 'data-pr', 'data-fc', 'data-fk', 'data-fn', 'data-fm', 'data-ft', 'data-pkq'])
      if (a.hasAttribute(at)) {
        key = `[${at}${a.getAttribute(at) ? `="${CSS.escape(a.getAttribute(at))}"` : ''}]`;
        break;
      }
    if (!key && a.id) key = '#' + CSS.escape(a.id);
    try {
      ss = a.selectionStart;
      se = a.selectionEnd;
    } catch (e) {}
  }
  fn();
  if (!key) return;
  const n = root.querySelector(key);
  if (n && n !== document.activeElement) {
    n.focus({ preventScroll: true });
    try {
      if (ss != null) n.setSelectionRange(ss, se);
    } catch (e) {}
  }
}
function fCount(kind, st) {
  let n = Object.values(st.f || {}).filter(Boolean).length;
  for (const k of ['type', 'cat', 'kind']) if (st[k]) n++;
  if (st.pmin !== '' && st.pmin != null) n++;
  if (st.pmax !== '' && st.pmax != null) n++;
  if (st.mine && kind !== 'abil') n++;
  return n;
}
function openPicker(
  kind,
  { title, multi, chosen, onPick, onRemove, onOrig, hideOrig = kind === 'abil' || kind === 'moves', hideOldOnly = false } = {}
) {
  const st = {
    q: '',
    lim: 120,
    type: '',
    cat: '',
    kind: '',
    mine: false,
    nameOnly: false,
    f: {},
    pmin: '',
    pmax: '',
    hideOrig,
    orig: false,
    hideOldOnly,
    oldShow: false,
    has: chosen ? n => chosen().has(n) : null
  };
  const l = openModal(
    `<div class="mhead"><h2>${esc(title || DBS[kind].t + ' 선택')}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mbody">${pickerShell(kind, st)}${multi ? '<p class="small muted" style="margin:0">클릭하면 추가되고, 이미 추가된 항목(파란색)을 다시 누르면 빠집니다. 창은 닫기 전까지 열려 있습니다.</p>' : ''}</div>
  <div class="mfoot">${onOrig ? `<button class="btn" data-orig>+ 오리지널 ${DBS[kind].t} (이 포켓몬만)</button>` : ME.gm ? `<button class="btn" data-orig title="GM — ${DBS[kind].t} DB 에 새 줄을 만든다">+ 오리지널 ${DBS[kind].t} 만들기 (DB)</button>` : '<span class="small muted">새 항목은 「DB」 탭에서 만든다</span>'}<span class="sp"></span><button class="btn pri" data-x>${multi ? '완료' : '닫기'}</button></div>`,
    { wide: true }
  );
  const redraw = mountPicker(l, kind, st, {
    chosen,
    onPick: n => {
      if (multi && chosen && chosen().has(n) && onRemove) onRemove(n);
      else onPick(n);
      if (!multi) closeModal();
    }
  });
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) closeModal();
    if (e.target.closest('[data-orig]') && onOrig) return onOrig(st.q);
    /* 11-08 망령 「DB는 DB 직접 간 거 아니면 못 건드리게. 그게 DB야」 → 「GM은 할 수 있게. PL만」: 고르기 창에서 DB 줄은 GM(ME.gm)만 만든다 */
    if (ME.gm && !onOrig && e.target.closest('[data-orig]'))
      openEdit(kind, -1, {
        preset: { [DBS[kind].key]: st.q },
        onSaved: n => {
          onPick(n);
          if (multi) redraw();
          else closeModal();
        }
      });
  });
}

/* ── 조각 07_db_edit.js — DB 항목 편집 ── */
/* ---------- DB 항목 편집 ---------- */
const IR_HELP = `전용 피카츄/라이츄 · 소모품
공격 강화 ×1.2 · 공격 강화 물리기 ×1.5 · 공격 강화 타입 불꽃/물 ×1.2 · 공격 강화 단일기 불꽃 ×1.3
받는 대미지 ×0.67 · 받는 대미지 특수기 ×0.67 · 급소 +1 · 급소 방호 1
무효 타입 땅 · 반감 타입 불꽃 · 반감 타입 불꽃 효과 굉장 · 반감 물리기 HP 가득 · 반감 전체기
버티기 HP 가득 · 버티기 10%
HP 1/4 이하: 회복 1/4, 공격 +1, 무작위 +2   (회복 20 처럼 수도)
치유 마비/독 · 필드 일렉트릭필드: 방어 +1 · 룸 트릭룸: 스피드 -1 · 날씨 해제 · 필드 철거 · 하락 되돌리기
맞으면: 공격 +1 · 맞으면 (효과 굉장): 공격 +2, 특공 +2 · 맞으면 (타입 물): 특공 +1 · 맞으면 (물리기): 반사 1/8
맞으면 (접촉기): 타입 바꾸기 벌레 / 특성 바꾸기 미라 / 옮겨붙는다 · 맞으면: 가장 높은 능력 -1 · 맞으면: 터진다 · 맞으면: 메모 (글)
턴 종료: 회복 1/16 · 턴 종료: 대미지 1/8 · 턴 종료: 상태 화상 · 턴 종료: 독 타입이면 회복 1/16 아니면 대미지 1/8
명중하면: 회복 1/8 · 명중하면 (태그 소리): 특공 +1 · 빗나가면: 스피드 +2 · 풀죽음 10%
(발동 버튼으로 쓰는 효과는 레디메이드 「소지품 : 이름」에 적는다)`;
/* 카드 색 — 오레마스 덱 창(deck_ui PAL)과 같은 키 */
const CARD_PAL = [
  ['red', '#c8504a', '빨강'],
  ['orange', '#d9822b', '주황'],
  ['gold', '#b8932a', '금색'],
  ['green', '#4f9a5a', '초록'],
  ['teal', '#2f948f', '청록'],
  ['blue', '#4573c4', '파랑'],
  ['purple', '#8a5cc4', '보라'],
  ['pink', '#c45c9a', '분홍'],
  ['gray', '#6b7286', '회색'],
  ['black', '#30343f', '검정']
];
const cardCol = v => {
  v = String(v || '').trim();
  const p = CARD_PAL.find(x => x[0] === v || x[2] === v);
  return p ? p[1] : safeCss(v) || '#6b7286';
};
const cardImg = v => {
  v = String(v || '').trim();
  return /^https?:\/\//.test(v) || /^data:image\//.test(v) ? v : '';
};
/* 11-01 은열쇠: 카드 아이콘 — 지시 · 육성 · 통솔 · 능력 · ★. 「지시·통솔」「지시, 통솔」도 읽는다 */
const CARD_IC = ['지시', '육성', '통솔', '능력', '★'];
const cardIcons = v => [
  ...new Set(
    String(v || '')
      .replace(/[*＊☆]/g, '★')
      .split(/[\s,·\/|]+/)
      .map(x => x.trim())
      .filter(x => CARD_IC.includes(x))
  )
];
function fieldHTML(kind, n, v, row, isNew) {
  const c = DBS[kind].cols[n];
  const id = `f-${kind}-${n}`;
  if (kind === 'cards' && n === 5)
    return `<label class="lbl" for="${id}">${c}<select id="${id}" data-f="${n}">${CARD_PAL.map(p => `<option value="${p[0]}" ${p[0] === v || p[2] === v ? 'selected' : ''}>${p[2]}</option>`).join('')}</select></label>`;
  if (kind === 'cards' && n === 6)
    return `<label class="lbl" for="${id}" style="grid-column:1/-1">${c} <span class="small muted">그림 파일을 고르면 세로 720px 로 줄여 공유 저장소에 올리고 주소를 넣습니다 · 세로 5:7 카드 그림이 잘 맞아요</span><span class="row" style="gap:8px;flex-wrap:nowrap;align-items:center"><img data-cardimg alt="" src="${esc(cardImg(v))}" style="width:56px;height:78px;object-fit:cover;border-radius:6px;border:1px solid var(--line,#ddd);${cardImg(v) ? '' : 'visibility:hidden'}"><input id="${id}" data-f="${n}" value="${esc(v ?? '')}" placeholder="https://… 또는 그림 올리기" style="flex:1;min-width:0"><button type="button" class="btn sm" data-cardimgpick>그림 올리기</button><input type="file" accept="image/*" data-cardimgf hidden></span></label>`;
  if (kind === 'cards' && (n === 0 || n === 2)) {
    const L = [...new Set(S.db.cards.map(r => r[n]).filter(Boolean))];
    return `<label class="lbl" for="${id}">${c}<input id="${id}" data-f="${n}" value="${esc(v ?? '')}" list="L-card${n}" ${n === 0 ? 'placeholder="예) 은열쇠"' : 'placeholder="예) 행동"'}><datalist id="L-card${n}">${L.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`;
  }
  /* 01-03: 목록에 「시작」(은열쇠 공통 시작 카드)이 없어서, 카드를 저장만 해도 분류가 비고 고르는 목록에서 빠졌다. 목록에 없는 값도 지우지 않는다 */
  if (kind === 'cards' && n === 12)
    return `<label class="lbl" for="${id}">${c} <span class="small muted">열쇠 2 + 준비 6 = 8장 · 증상은 따로</span><select id="${id}" data-f="${n}">${[...new Set(['', '시작', '열쇠', '준비', '증상', String(v ?? '')])].map(x => `<option value="${esc(x)}" ${x === String(v ?? '') ? 'selected' : ''}>${x || '(없음)'}</option>`).join('')}</select></label>`;
  if (kind === 'cards' && n === 13)
    return `<label class="lbl" for="${id}">${c} <span class="small muted">같은 카드를 덱에 넣을 수 있는 최대 장수 (비우면 2)</span><input id="${id}" data-f="${n}" value="${esc(v ?? '')}" inputmode="numeric" placeholder="2" style="width:70px"></label>`;
  if (kind === 'cards' && n === 11) {
    const L = [
      ...new Set(['공용', ...S.db.cards.map(r => String(r[11] || '').trim()), ...S.trainers.map(t => String(t.name || '').trim())].filter(Boolean))
    ];
    return `<label class="lbl" for="${id}">${c} <span class="small muted">공용 · 또는 만든 사람(트레이너 이름) — DB 표가 출처별 폴더로 묶는다</span><input id="${id}" data-f="${n}" value="${esc(v ?? '')}" list="L-card11" placeholder="공용"><datalist id="L-card11">${L.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`;
  }
  if (kind === 'cards' && n === 10)
    return `<label class="lbl" for="${id}" style="grid-column:1/-1">${c} <span class="small muted">은열쇠 · 스킬 체크에 바칠 때 맞춰 보는 자질 — 지시 · 육성 · 통솔 · 능력 · ★(아무 자질), 1~2개를 띄어 적는다 · 몇 개든 바치면 +1 · 비우면 바칠 수 없는 카드(광기 · 상태)</span><input id="${id}" data-f="${n}" value="${esc(v ?? '')}" placeholder="예) 지시 통솔 · ★"><span class="row" style="gap:4px;flex-wrap:wrap">${CARD_IC.map(x => `<button type="button" class="btn xs" data-cardic="${x}">${x}</button>`).join('')}<button type="button" class="btn xs ghost" data-cardic="">비우기</button></span></label>`;
  if (kind === 'cards' && n === 9)
    return `<label class="lbl" for="${id}" style="grid-column:1/-1">${c} <span class="small muted">오레마스 배틀에서 이 카드를 쓰면 도는 구문 (SP · 포텐셜과 같은 꼴) · 비우면 효과 글만 로그에</span><textarea id="${id}" data-f="${n}" rows="3" style="font-family:var(--mono,monospace);font-size:12.5px" placeholder="예) 회복 1/4 아군1체 · 랭크 공격+1 임시 자신">${esc(v || '')}</textarea><span class="small" data-cardauto style="white-space:pre-wrap"></span></label>`;
  if (kind === 'items' && n === 7)
    return `<label class="lbl" for="${id}" style="grid-column:1/-1">${c} <span class="small muted">오레마스 배틀이 이 소지품을 자동으로 처리하는 법 · 한 줄에 하나 · 비우면 효과 글을 읽는다</span><textarea id="${id}" data-f="${n}" rows="4" style="font-family:var(--mono,monospace);font-size:12.5px" placeholder="예) 공격 강화 타입 불꽃 ×1.2">${esc(v || '')}</textarea><span class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><button type="button" class="btn sm" data-irgen>효과 글에서 만들기</button><span class="small" data-irprev></span></span><details><summary class="small">구문 도움말</summary><pre class="small" style="white-space:pre-wrap">${esc(IR_HELP)}</pre></details></label>`;
  if (kind === 'rm' && n === 2)
    return `<label class="lbl" for="${id}" style="grid-column:1/-1">${c} <span class="small muted">한 줄에 명령 하나 · 오레마스 자동화</span><textarea id="${id}" data-f="${n}" rows="5" style="font-family:var(--mono,monospace);font-size:12.5px">${esc(v || '')}</textarea><span class="small" data-rmprev></span><details><summary class="small">구문 도움말</summary><pre class="small" style="white-space:pre-wrap">${esc(typeof AUTO_HELP === 'string' ? AUTO_HELP : '')}</pre></details></label>`;
  if (kind === 'st' && n === 12)
    return `<label class="lbl" for="${id}" style="grid-column:span 2">${c} <span class="small muted">파일 이름(오레마스 img/state) 또는 그림 주소 · 그림 파일을 고르면 작게 줄여 넣습니다</span><span class="row" style="gap:6px;flex-wrap:nowrap;align-items:center"><img data-sticon src="${esc(stIcon(v))}" alt="" style="width:40px;height:40px;object-fit:contain;border:1px solid var(--line,#ccc);border-radius:6px;${v ? '' : 'visibility:hidden'}"><input id="${id}" data-f="${n}" value="${esc(v ?? '')}" style="flex:1;min-width:0"><input type="file" accept="image/*" data-sticonf hidden><button type="button" class="btn sm" data-sticonpick>그림 고르기</button></span></label>`;
  if (kind === 'st' && n === 6)
    return `<label class="lbl" for="${id}">${c} <span class="small muted">turn 턴 끝마다 · move 기술 낼 때 · once 한 번 · count 카운터(턴으로 안 줄고 필드를 떠나면 사라짐)</span><select id="${id}" data-f="${n}">${[
      'turn',
      'move',
      'once',
      'count'
    ]
      .concat(v && !['turn', 'move', 'once', 'count'].includes(v) ? [v] : [])
      .map(t => `<option ${t === v ? 'selected' : ''}>${esc(t)}</option>`)
      .join('')}</select></label>`;
  if (kind === 'st' && n >= 7 && n <= 9)
    return `<label class="lbl" for="${id}">${c}<select id="${id}" data-f="${n}">${['', 'O'].map(t => `<option value="${t}" ${t === v ? 'selected' : ''}>${t || '아니오'}</option>`).join('')}</select></label>`;
  if (kind === 'st' && n === 2)
    return `<label class="lbl" for="${id}">${c}<input id="${id}" data-f="${n}" value="${esc(v ?? '')}" list="L-stg"><datalist id="L-stg">${[
      ...new Set(S.db.st.map(r => r[2]).concat([ST_HIDE]))
    ]
      .filter(Boolean)
      .map(g => `<option value="${esc(g)}">`)
      .join('')}</datalist></label>`;
  if (kind === 'rm' && n === 4)
    return `<label class="lbl" for="${id}">${c} <span class="small muted">발동 확률 % — 비우면 효과 글(「N할로」 · 「N% 확률」 · 저/중/고확률)에서 읽는다 · 100 = 늘 발동</span><input id="${id}" data-f="${n}" type="number" min="0" max="100" step="1" value="${esc(v == null ? '' : v)}" style="width:90px"><span class="small" data-rmpct></span></label>`;
  if (kind === 'rm' && n === 3)
    return `<label class="lbl" for="${id}">${c} <span class="small muted">(O 면 자동화 미지원 — 손으로 처리)</span><select id="${id}" data-f="${n}">${['', 'O'].map(t => `<option value="${t}" ${t === v ? 'selected' : ''}>${t || '(자동)'}</option>`).join('')}</select></label>`;
  if (n === DBS[kind].eff)
    return `<label class="lbl" for="${id}" style="grid-column:1/-1">${c}${tagbarHTML()}<textarea id="${id}" data-f="${n}" rows="4">${esc(brN(v))}</textarea><span class="small" data-banwarn></span></label>`;
  if (kind === 'moves' && n === 5)
    return `<label class="lbl" for="${id}">${c}<select id="${id}" data-f="${n}">${S.db.types.map(t => `<option value="${esc(t[0])}" ${t[0] === v ? 'selected' : ''}>${esc(t[0])}</option>`).join('')}<option value="무작위" ${v === '무작위' ? 'selected' : ''} title="쓸 때마다 18 타입(다크 · 신 · 와일드 빼고) 중 하나 — 웹툴 공격 창이 굴린다">무작위</option>${v && v !== '무작위' && !S.db.types.some(t => t[0] === v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : ''}</select></label>`;
  if (kind === 'moves' && n === 6)
    return `<label class="lbl" for="${id}">${c}<select id="${id}" data-f="${n}">${['물리', '특수', '변화'].map(t => `<option ${t === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  if (kind === 'moves' && n === 9)
    return `<label class="lbl" for="${id}">${c}<span class="row" style="gap:6px;flex-wrap:nowrap"><input id="${id}" data-f="${n}" value="${esc(v ?? '')}" list="L-range" style="flex:1;min-width:0"><span data-rg>${rangeGrid(v)}</span></span><datalist id="L-range">${Object.keys(
      RANGE_MAP
    )
      .map(k => `<option value="${k}">`)
      .join('')}</datalist></label>`;
  if (kind === 'moves' && n === 10)
    return `<label class="lbl" for="${id}">${c}<select id="${id}" data-f="${n}">${['O', 'X', '-'].map(t => `<option ${t === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  if (kind === 'abil' && n === 5)
    return `<label class="lbl" for="${id}">${c}<select id="${id}" data-f="${n}">${(() => {
      const cur = isNew && !v ? 'gm' : abKind([0, row && row[1], 0, 0, 0, v]);
      return [
        ['범용', '범용'],
        ['올타 전용', '올타 전용'],
        ['GM 전용', 'GM 전용']
      ]
        .map(([t, l]) => `<option value="${t}" ${cur === (t === 'GM 전용' ? 'gm' : t === '올타 전용' ? 'old' : '') ? 'selected' : ''}>${l}</option>`)
        .join('');
    })()}</select></label>`;
  if ((kind === 'abil' && (n === 3 || n === 4)) || (kind === 'items' && n === 3))
    return `<label class="lbl" for="${id}">${c}<select id="${id}" data-f="${n}">${['X', 'O', '-', ''].map(t => `<option value="${t}" ${t === v ? 'selected' : ''}>${t || '(빈칸)'}</option>`).join('')}</select></label>`;
  const list = kind === 'pots' && n === 0 ? 'L-kinds' : kind === 'items' && n === 0 ? 'L-ikinds' : '';
  return `<label class="lbl" for="${id}" ${n === 1 && kind === 'moves' ? 'style="grid-column:span 2"' : ''}>${c}<input id="${id}" data-f="${n}" value="${esc(v ?? '')}" ${list ? `list="${list}"` : ''}></label>`;
}
/* 11-01 망령 「특성 쪽엔 구문 도우미가 없더라고」: 특성 DB 수정 창에도 포텐셜 창처럼
   ✍ 워딩 도우미(js/potlint.js — DB 문장 꼴 점검 · 고치기 · 추천 구문) + ⚙ 자동화 구문(레디메이드 DB 「특성 : 이름」 줄) · 생성기 · 미리보기.
   저장하면 구문 칸이 레디메이드 줄로 들어간다 (비우면 그 줄의 구문만 비움 · 이름을 바꾸면 줄 이름도 따라감). 포켓몬마다 따로 쓴 구문(p.auto)이 있으면 그쪽이 먼저 돈다 */
const RMAB = n =>
  '특성 : ' +
  String(n || '')
    .replace(/『|』/g, '')
    .trim();
function wordHelpHTML() {
  return window.MKM_POTLINT
    ? `<details class="wordbox" data-wordbox><summary>✍ 워딩 도우미 <span class="small muted" data-wcount></span></summary><div data-wbody></div></details>`
    : '';
}
/* 고칠 곳 · 추천 구문 상자. ta = 효과 글, auto() = 구문 칸(없으면 null), onAuto = 구문 칸을 바꾼 뒤 */
function wordHelpBind(l, ta, auto, onAuto) {
  const W = window.MKM_POTLINT,
    box = $('[data-wordbox]', l);
  if (!W || !box || !ta) return () => {};
  let F = [],
    DS = [];
  const sh = v => (v === '' ? '(없음)' : v.replace(/\n/g, '↵'));
  const upd = () => {
    const txt = ta.value;
    F = txt.trim() ? W.check(txt) : [];
    const fx = txt.trim() ? W.fixAll(txt) : '';
    const sg = fx ? W.suggest(fx) : { lines: [], timing: '' };
    DS = sg.lines || [];
    $('[data-wcount]', l).textContent = !txt.trim()
      ? ''
      : (F.length ? `고칠 곳 ${F.length}` : '문장 꼴 OK') + (DS.length ? ` · 추천 구문 ${DS.length}줄` : '');
    box.classList.toggle('has', !!F.length);
    $('[data-wbody]', l).innerHTML = !txt.trim()
      ? '<div class="small muted">효과를 쓰면 DB 문장 꼴(【1/시】/ · 「공격 : +1」한다 · 강화(1.5배) · 턴 종료 시까지 …)과 비교해 고칠 곳을 알려 준다.</div>'
      : (F.length
          ? `<div class="wrow"><b class="small">고칠 곳</b><span class="sp"></span><button type="button" class="btn sm" data-wfa>모두 고치기</button></div><ul class="wlist">${F.map((f, i) => `<li><span class="small">${esc(f.msg)}</span><br><code>${esc(sh(f.from))}</code> → <code>${esc(sh(f.to))}</code> <button type="button" class="btn sm ghost" data-wf1="${i}">이것만 고치기</button></li>`).join('')}</ul>`
          : '<div class="small okc">DB 문장 꼴과 어긋나는 곳을 못 찾았다</div>') +
        (DS.length
          ? `<div class="wrow" style="margin-top:6px"><b class="small">추천 자동화 구문</b>${F.length ? '<span class="small muted">(고친 문장 기준)</span>' : ''}<span class="sp"></span>${auto() ? '<button type="button" class="btn sm" data-wds>구문 칸에 덧붙이기</button>' : ''}</div><div class="wdsl">${DS.map(x => `<code>${esc(x)}</code>`).join('')}</div>`
          : '<div class="small muted" style="margin-top:6px">자동화 구문으로 옮길 만한 효과는 못 찾았다 (조건 · 특수 효과는 GM이 손으로 · 아래 생성기)</div>');
  };
  l.addEventListener('click', e => {
    let b;
    if ((b = e.target.closest('[data-wf1]'))) {
      ta.value = W.fixOne(ta.value, F[+b.dataset.wf1]);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (e.target.closest('[data-wfa]')) {
      ta.value = W.fixAll(ta.value);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      toast('DB 문장 꼴로 고쳤습니다 · 뜻이 바뀌지 않았는지 한 번 읽어 보세요');
      return;
    }
    if (e.target.closest('[data-wds]')) {
      const a = auto();
      if (!a) return;
      const have = a.value
          .split('\n')
          .map(x => x.trim())
          .filter(Boolean),
        add = DS.filter(x => !have.includes(x.trim()));
      if (!add.length) return toast('추천 줄은 이미 구문 칸에 있습니다');
      a.value = [...have, ...add].join('\n');
      const d = a.closest('details');
      if (d) d.open = true;
      if (onAuto) onAuto();
      toast(`${add.length}줄을 구문 칸에 덧붙였습니다`);
    }
  });
  ta.addEventListener('input', upd);
  upd();
  return upd;
}
function abilAssist(l, oldName) {
  const host = $('[data-abassist]', l),
    ta = $('[data-f="2"]', l),
    nm = $('[data-f="1"]', l);
  if (!host || !ta || !nm) return null;
  const row = n => (S.db.rm || []).find(x => x[0] === RMAB(n));
  const r0 = oldName ? row(oldName) : null;
  host.innerHTML = `${wordHelpHTML()}<details class="autobox" ${r0 && String(r0[2] || '').trim() ? 'open' : ''}><summary>⚙ 자동화 구문 <span class="small muted" data-autohint></span></summary>
  <div class="small muted" style="margin:4px 0">오레마스(배틀 웹툴)에서 이 특성을 자동으로 처리할 내용 — 레디메이드 DB 「특성 : 이름」 줄에 저장된다. 한 줄에 명령 하나 — 예: <code>랭크 공격+1 임시</code> · <code>완화 ×0.5 타입:불꽃</code> · <code>상태확률 마비 30% 상대1체</code></div>
  <textarea data-abauto rows="4" style="width:100%;font-family:var(--mono,monospace);font-size:12.5px" placeholder="(비우면 손으로 · 레디메이드 줄이 있으면 그 구문만 비운다)">${esc(r0 ? r0[2] || '' : '')}</textarea>
  <div class="small" data-autoprev style="white-space:pre-wrap;margin-top:4px"></div><div data-autogen></div>
  <details><summary class="small">구문 도움말</summary><pre class="small" style="white-space:pre-wrap">${esc(AUTO_HELP)}</pre></details></details>`;
  const at = $('[data-abauto]', l),
    pv = $('[data-autoprev]', l),
    hint = $('[data-autohint]', l);
  const prev = () => {
    const K = window.OM_FX;
    const v = at.value.trim();
    if (!K) {
      pv.innerHTML =
        FXST === 'fail'
          ? '<span class="warn">구문 스크립트를 불러오지 못했다</span> ' + fxRetryBtn()
          : '<span class="muted">구문 스크립트를 불러오는 중…</span>';
      hint.textContent = v ? '구문 있음' : '없음';
      return;
    }
    if (!v) {
      pv.innerHTML = '';
      hint.textContent = '없음';
      return;
    }
    const r = K.parse(v);
    pv.innerHTML =
      (r.ops.length ? '미리보기: ' + esc(K.unparse(r.ops).join(' / ')) : '') +
      (r.errs && r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
    hint.textContent = r.ops.length ? `구문 ${r.ops.length}줄` : '구문 없음';
  };
  at.addEventListener('input', prev);
  wordHelpBind(l, ta, () => at, prev);
  prev();
  loadFx().then(() => {
    prev();
    const gh = $('[data-autogen]', l);
    if (gh && window.OM_FX_UI && OM_FX_UI.mountGen && !gh.childElementCount) OM_FX_UI.mountGen(gh, at, { toast });
  });
  return {
    save(name) {
      const dsl = at.value.trim();
      const key = RMAB(name),
        ok = oldName ? RMAB(oldName) : '';
      if (!Array.isArray(S.db.rm)) S.db.rm = [];
      S.custom.rm = S.custom.rm || [];
      let r = S.db.rm.find(x => x[0] === key);
      const ro = ok && ok !== key ? S.db.rm.find(x => x[0] === ok) : null;
      if (ro && !r) {
        if (!dsl) return;
        ro[0] = key;
        r = ro;
        const ci = S.custom.rm.indexOf(ok);
        if (ci >= 0) S.custom.rm[ci] = key;
      }
      if (r) {
        if (String(r[2] || '').trim() === dsl) return;
        r[2] = dsl;
        if (!r[1]) r[1] = ta.value;
        return;
      }
      if (!dsl) return;
      S.db.rm.unshift([key, ta.value, dsl, '', '']);
      if (!S.custom.rm.includes(key)) S.custom.rm.push(key);
    }
  };
}
/* 11-08 망령 「기술 쪽에도 구문 · 구문 추천기 · 지금 들어간 구문 확인」: 기술 구문 칸 상자 (DB 기술 수정 창 · 포켓몬별 「이 포켓몬만」 창 공용)
   host 안에 그린다. getMv() = 지금 창의 기술 {name,type,cat,range,tag,eff}. base = 이 칸이 비었을 때 도는 구문 {dsl,lab} (포켓몬별 창에서는 DB 레디메이드) */
const RMMV = n =>
  '기술 : ' +
  String(n || '')
    .replace(/『|』/g, '')
    .trim();
const MV_ITEM_RE = [
  ['떨구기 (위력 ×1.5)', /「소지품」을\s*전부\s*파괴/],
  ['모두 파괴', /「소지품」을\s*모두\s*파괴/],
  ['파괴(약탈)', /「소지품」을\s*파괴\s*\(\s*약탈\s*\)/],
  ['한 칸 파괴', /대상의\s*「소지품」을\s*파괴/],
  ['강탈', /「소지품」을\s*강탈/],
  ['맞바꾸기', /서로의\s*「소지품」을\s*뒤바꾼다/],
  ['나무열매 먹기', /「나무열매」를\s*먹는다/],
  ['내던지기', /자신의\s*「소지품」을\s*소비하여\s*공격/],
  ['건네주기', /자신의\s*「소지품」을\s*대상에게\s*건네/]
];
const mvItemKind = e => {
  e = String(e || '');
  for (const [k, re] of MV_ITEM_RE) if (re.test(e)) return k;
  return '';
};
/* 효과 글에서 읽지 못한(손으로) 문장 중 소지품 문장 → 구문 줄 */
function mvItemRec(s) {
  s = String(s || '');
  const tg = /상대 전체/.test(s) ? '상대전체' : /자신의\s*「소지품」을\s*(아군|대상)/.test(s) && /아군/.test(s) ? '아군1체' : '상대1체';
  let m;
  if (/「소지품」을\s*파괴\s*\(\s*약탈\s*\)/.test(s)) return '소지품파괴약탈 ' + tg;
  if (/「소지품」을\s*(모두|전부)\s*(파괴|잃)/.test(s)) return '소지품모두파괴 ' + tg;
  if (/「소지품」을\s*(파괴|잃게)/.test(s)) return '소지품파괴 ' + tg;
  if (/「소지품」을\s*(강탈|약탈|빼앗)/.test(s)) return '소지품강탈 ' + tg;
  if (/서로의\s*「소지품」을\s*(뒤바꾼|맞바꾼|교환)/.test(s)) return '소지품교환 ' + tg;
  if (/자신의\s*「소지품」을\s*[^.]*?(건네|준다)/.test(s)) return '소지품주기 ' + tg;
  if ((m = s.match(/「소지품\s*:\s*([^」]+)」(?:으로|로)\s*(?:만든다|바꾼다|변경한다)/))) return '소지품지정 ' + tg + ' ' + m[1].trim();
  return '';
}
function mvAutoBox(host, getMv, init, base, onUp) {
  const K = () => window.OM_FX,
    MA = () => window.OM_MOVEAUTO;
  host.innerHTML = `<details class="autobox" ${String(init || '').trim() ? 'open' : ''}><summary>⚙ 자동화 구문 <span class="small muted" data-mvhint></span></summary>
  <div class="small muted" style="margin:4px 0">오레마스(배틀 웹툴)가 이 기술을 쓸 때 돌리는 명령 — 비우면 ${base && base.dsl ? esc(base.lab) + '(아래 「지금 상태」)' : '효과 글을 읽어 자동으로'} 처리한다. 구문을 넣으면 효과 글 자동 대신 구문만 돈다. 「상대1체」 줄은 맞은 대상마다 걸린다.</div>
  <textarea data-mvauto rows="4" style="width:100%;font-family:var(--mono,monospace);font-size:12.5px" placeholder="예) 소지품파괴 상대1체 · 3할 상태 화상 상대1체 · 랭크 공격+1">${esc(init || '')}</textarea>
  <div class="small" data-mvprev style="white-space:pre-wrap;margin-top:4px"></div>
  <div class="mksp" style="margin-top:6px"><b class="small">지금 상태</b><div class="small" data-mvnow style="white-space:pre-wrap"></div></div>
  <div class="mksp" style="margin-top:6px"><div class="row" style="gap:6px;align-items:baseline"><b class="small">추천 구문</b><span class="small muted">효과 글에서 읽은 것을 구문으로 옮긴 것</span><span class="sp"></span><button type="button" class="btn sm" data-mvrecadd>구문 칸에 덧붙이기</button></div><div class="wdsl" data-mvrec></div></div>
  <div data-autogen></div>
  <details><summary class="small">구문 도움말</summary><pre class="small" style="white-space:pre-wrap">${esc(AUTO_HELP)}</pre></details></details>`;
  const at = $('[data-mvauto]', host),
    pv = $('[data-mvprev]', host),
    now = $('[data-mvnow]', host),
    rec = $('[data-mvrec]', host),
    hint = $('[data-mvhint]', host);
  let REC = [];
  const lines = (ops, n) => {
    const F = K();
    return F.unparse((ops || []).map(o => (o && o.tgt === 'target' ? Object.assign({}, o, { tgt: 'enemy1' }) : o))).map(
      x => (n && n < 10 ? n + '할 ' : '') + x
    );
  };
  const up = () => {
    const F = K(),
      A = MA();
    const v = at.value.trim();
    if (!F || !A) {
      pv.innerHTML =
        FXST === 'fail'
          ? '<span class="warn">구문 스크립트를 불러오지 못했다</span> ' + fxRetryBtn()
          : '<span class="muted">구문 스크립트를 불러오는 중…</span>';
      now.textContent = '';
      rec.innerHTML = '';
      hint.textContent = v ? '구문 있음' : '';
      return;
    }
    const r = v ? F.parse(v) : { ops: [], errs: [] };
    pv.innerHTML = v
      ? (r.ops.length ? '미리보기: ' + esc(F.unparse(r.ops).join(' / ')) : '') +
        (r.errs && r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '')
      : '';
    const mv = getMv();
    const T = A.parse(mv, { text: 1 });
    const N = [];
    const ik = mvItemKind(mv.eff);
    const lost = [
      T.recoil ? '반동' : '',
      T.drain ? '드레인' : '',
      T.selfFaint ? '사용 후 빈사' : '',
      T.critSure ? '확정 급소' : '',
      T.forceSwitch ? '강제 교대' : '',
      T.selfSwitch ? '교대' : ''
    ].filter(Boolean);
    if (r.ops.length) {
      N.push(`● 이 칸의 구문 ${r.ops.length}줄이 돈다 — ${F.unparse(r.ops).join(' / ')}`);
      if (lost.length) N.push(`  ⚠ 효과 글에서 읽던 ${lost.join(' · ')}은(는) 구문을 넣으면 돌지 않는다`);
      {
        const have = new Set(F.unparse(r.ops));
        const miss = [];
        for (const g of T.groups || []) {
          if (g.oneOf) continue;
          for (const x of lines(g.ops)) if (!have.has(x)) miss.push((g.n < 10 ? g.n + '할 ' : '') + x);
        }
        if (miss.length) N.push(`  ⚠ 효과 글에서 읽던 ${miss.join(' / ')} 은(는) 구문에 없어서 돌지 않는다 — 「추천 구문」을 덧붙이면 같이 돈다`);
      }
      if (ik && r.ops.some(o => o.k === 'item')) N.push(`  · 「소지품」 줄이 있어 효과 글 소지품 자동(${ik})은 꺼진다`);
      else if (ik) N.push(`  · 소지품 「${ik}」 는 효과 글로 따로 자동 처리 (구문과 함께)`);
    } else if (base && base.dsl) {
      const br = F.parse(base.dsl);
      N.push(`● ${base.lab} ${br.ops.length}줄이 돈다 — ${F.unparse(br.ops).join(' / ')}`);
    } else {
      const d = A.auto(T) ? A.describe(T) : '';
      N.push(d ? `● 효과 글에서 읽어 자동: ${d}` : '● 효과 글에서 자동으로 읽은 것 없음');
      if (ik) N.push(`● 소지품 「${ik}」 — 효과 글로 자동 (적용 때)`);
    }
    const man = (T.notes || []).filter(x => !mvItemRec(x));
    if (!r.ops.length && !(base && base.dsl) && man.length) N.push(`○ 손으로 처리: ${man.join(' / ')}`);
    now.textContent = N.join('\n');
    REC = [];
    for (const g of T.groups || []) {
      if (g.oneOf) {
        REC.push('# 「' + g.label + '」 — 여러 개 중 하나 (선택지 구문으로)');
        continue;
      }
      REC.push(...lines(g.ops, g.n));
    }
    if (!ik)
      for (const x of T.notes || []) {
        const q = mvItemRec(x);
        if (q) REC.push(q);
      } /* 효과 글로 이미 자동인 소지품 기술(ik)은 추천하지 않는다 — 구문에 넣으면 탁쳐서떨구기 ×1.5 같은 글 자동이 꺼진다 */
    REC = [...new Set(REC)];
    rec.innerHTML = REC.length
      ? REC.map(x => `<code>${esc(x)}</code>`).join('')
      : '<span class="small muted">옮길 만한 효과를 못 찾았다 — 아래 생성기로 만든다</span>';
    hint.textContent = r.ops.length ? `구문 ${r.ops.length}줄` : base && base.dsl ? '비움 — DB 구문' : '비움 — 효과 글';
    if (onUp) onUp();
  };
  host.addEventListener('click', e => {
    if (!e.target.closest('[data-mvrecadd]')) return;
    const add0 = REC.filter(x => !x.startsWith('#'));
    const have = at.value
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
    const add = add0.filter(x => !have.includes(x));
    if (!add.length) return toast(REC.length ? '추천 줄은 이미 구문 칸에 있습니다' : '추천할 줄이 없습니다');
    at.value = [...have, ...add].join('\n');
    up();
    toast(`${add.length}줄을 덧붙였습니다`);
  });
  at.addEventListener('input', up);
  up();
  loadFx().then(() => {
    up();
    const gh = $('[data-autogen]', host);
    if (gh && window.OM_FX_UI && OM_FX_UI.mountGen && !gh.childElementCount) OM_FX_UI.mountGen(gh, at, { toast });
  });
  return { up, val: () => at.value.trim() };
}
/* DB 기술 수정 창: 레디메이드 「기술 : 이름」 줄에 저장 (abilAssist 와 같은 규칙) */
function mvAssist(l, oldName) {
  const host = $('[data-mvassist]', l);
  if (!host) return null;
  const f = n => {
    const el = $(`[data-f="${n}"]`, l);
    return el ? el.value : '';
  };
  const row = n => (S.db.rm || []).find(x => x[0] === RMMV(n));
  const r0 = oldName ? row(oldName) : null;
  const box = mvAutoBox(
    host,
    () => ({ name: f(2), type: f(5), cat: f(6), range: f(9), tag: f(12) || f(1), eff: f(13) }),
    r0 ? r0[2] || '' : '',
    null
  );
  l.addEventListener('input', e => {
    if (e.target.matches('[data-f="13"],[data-f="6"],[data-f="9"],[data-f="2"]')) box.up();
  });
  return {
    save(name) {
      const dsl = box.val();
      const key = RMMV(name),
        ok = oldName ? RMMV(oldName) : '';
      if (!Array.isArray(S.db.rm)) S.db.rm = [];
      S.custom.rm = S.custom.rm || [];
      let r = S.db.rm.find(x => x[0] === key);
      const ro = ok && ok !== key ? S.db.rm.find(x => x[0] === ok) : null;
      if (ro && !r) {
        if (!dsl) return;
        ro[0] = key;
        r = ro;
        const ci = S.custom.rm.indexOf(ok);
        if (ci >= 0) S.custom.rm[ci] = key;
      }
      if (r) {
        if (String(r[2] || '').trim() === dsl) return;
        r[2] = dsl;
        if (!r[1]) r[1] = f(13);
        return;
      }
      if (!dsl) return;
      S.db.rm.unshift([key, f(13), dsl, '', '']);
      if (!S.custom.rm.includes(key)) S.custom.rm.push(key);
    }
  };
}
/* 11-08 망령 「포켓몬마다 기술을 따로 · 웹툴에서도 그대로」: 이 포켓몬의 기술 칸 덮어쓰기 p.moves[k].ov = {type,cat,pow,acc,prio,range,contact,eff,auto}
   빈 칸은 DB 값을 따른다 (DB 가 바뀌면 따라감). 오레마스 가져오기(import.js withOv)가 DB 기술 위에 덮는다 */
const MV_OV_KEYS = ['type', 'cat', 'pow', 'acc', 'prio', 'range', 'contact', 'eff', 'auto'];
const mvOvOn = m => !!(m && m.ov && MV_OV_KEYS.some(k => m.ov[k] != null && String(m.ov[k]).trim() !== ''));
/* 11-08 망령 「노트 앱 · 한 장 요약 · 복사 글도 덮어쓴 값으로」: DB 기술 줄(배열)에 이 포켓몬의 ov 를 덮은 사본. ov 없으면 DB 줄 그대로 */
const MV_OV_IDX = { type: 5, cat: 6, pow: 7, acc: 8, range: 9, contact: 10, prio: 11, eff: 13 };
function mvRowOv(m) {
  const r = m && idx.moves.get(m.name);
  if (!mvOvOn(m)) return r;
  const a = r ? r.slice() : [];
  for (const k in MV_OV_IDX) {
    const v = m.ov[k];
    if (v != null && String(v).trim() !== '') a[MV_OV_IDX[k]] = String(v);
  }
  return a;
}
function mvView(m, r) {
  const o = (m && m.ov) || {};
  const v = (k, i) => (o[k] != null && String(o[k]).trim() !== '' ? String(o[k]) : r ? r[i] : '');
  return {
    type: v('type', 5),
    cat: v('cat', 6),
    pow: v('pow', 7),
    acc: v('acc', 8),
    prio: v('prio', 11),
    range: v('range', 9),
    contact: v('contact', 10),
    eff: v('eff', 13)
  };
}
function openMvOv(T, P, k, done) {
  const m = P.moves[+k];
  if (!m) return;
  const r = idx.moves.get(m.name);
  const o = Object.assign({}, m.ov || {});
  const dv = i => (r ? String(r[i] ?? '') : '');
  const ph = i => esc(dv(i) || '-');
  const val = k2 => esc(o[k2] == null ? '' : String(o[k2]));
  const rm0 = (S.db.rm || []).find(x => x[0] === RMMV(m.name));
  const base = rm0 && String(rm0[2] || '').trim() ? { dsl: String(rm0[2]), lab: 'DB 구문(레디메이드 「기술 : ' + m.name + '」)' } : null;
  const l = openModal(
    `<div class="mhead"><h2>「${esc(m.name)}」 · 이 포켓몬만</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><p class="small muted" style="margin:0">기술 DB 는 그대로 두고 <b>${esc(P.name || '이 포켓몬')}</b> 의 이 기술만 바꾼다. 빈 칸은 DB 값(흐린 글씨)을 따른다 — DB 가 나중에 바뀌면 빈 칸은 따라가고, 적은 칸은 그대로. 오레마스로 가져가면 배틀에서도 이 값으로 돈다.</p>
 <div class="fgrid">
  <label class="lbl">타입<select data-ov="type"><option value="">(DB: ${ph(5)})</option>${S.db.types.map(t => `<option value="${esc(t[0])}" ${o.type === t[0] ? 'selected' : ''}>${esc(t[0])}</option>`).join('')}<option value="무작위" ${o.type === '무작위' ? 'selected' : ''}>무작위</option></select></label>
  <label class="lbl">분류<select data-ov="cat"><option value="">(DB: ${ph(6)})</option>${['물리', '특수', '변화'].map(t => `<option ${o.cat === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label class="lbl">위력<input data-ov="pow" inputmode="numeric" value="${val('pow')}" placeholder="${ph(7)}"></label>
  <label class="lbl">명중<input data-ov="acc" inputmode="numeric" value="${val('acc')}" placeholder="${ph(8)}"></label>
  <label class="lbl">우선도<input data-ov="prio" inputmode="numeric" value="${val('prio')}" placeholder="${ph(11)}"></label>
  <label class="lbl">범위<input data-ov="range" value="${val('range')}" placeholder="${ph(9)}"></label>
  <label class="lbl">접촉<input data-ov="contact" value="${val('contact')}" placeholder="${ph(10)}"></label>
  <label class="lbl" style="grid-column:1/-1">효과 <span class="small muted">비우면 DB 글</span>${tagbarHTML()}<textarea data-ov="eff" rows="3" placeholder="${esc(brN(dv(13)))}">${esc(brN(o.eff || ''))}</textarea></label></div>
  <div data-ovauto></div><div class="preview" data-prev></div></div>
 <div class="mfoot">${mvOvOn(m) ? '<button class="btn danger" data-ovclr>덮어쓰기 지우기 (DB 그대로)</button>' : ''}<span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-ovsave>저장</button></div>`,
    { wide: true }
  );
  const g = k2 => {
    const el = $(`[data-ov="${k2}"]`, l);
    return el ? el.value : '';
  };
  const ta = $('[data-ov="eff"]', l);
  bindTagbar(l, () => ta);
  const getMv = () => ({
    name: m.name,
    type: g('type') || dv(5),
    cat: g('cat') || dv(6),
    range: g('range') || dv(9),
    tag: dv(12) || dv(1),
    eff: g('eff').trim() || dv(13)
  });
  const prev = () => {
    $('[data-prev]', l).innerHTML = '<span class="small faint">미리보기 (이 포켓몬)</span><br>' + rich(getMv().eff);
  };
  const box = mvAutoBox($('[data-ovauto]', l), getMv, o.auto || '', base);
  l.addEventListener('input', e => {
    if (e.target.matches('[data-ov]')) {
      box.up();
      prev();
    }
  });
  prev();
  l.addEventListener('click', e => {
    if (e.target.closest('[data-ovclr]')) {
      delete m.ov;
      closeModal();
      toast('덮어쓰기를 지웠습니다 — DB 그대로');
      done && done();
      return;
    }
    if (!e.target.closest('[data-ovsave]')) return;
    const nv = {};
    for (const k2 of MV_OV_KEYS) {
      const v = k2 === 'auto' ? box.val() : String(g(k2)).trim();
      if (v === '') continue;
      if (['pow', 'acc', 'prio'].includes(k2) && isNaN(+v)) return toast(`${{ pow: '위력', acc: '명중', prio: '우선도' }[k2]}은 숫자로 적어 주세요`);
      if (k2 !== 'auto' && k2 !== 'eff' && String(v) === dv({ type: 5, cat: 6, pow: 7, acc: 8, prio: 11, range: 9, contact: 10 }[k2])) continue;
      if (k2 === 'eff' && v === brN(dv(13)).trim()) continue;
      if ((k2 === 'eff' || k2 === 'auto') && v.length > 1500)
        return toast(`${k2 === 'eff' ? '효과' : '구문'}은 1500자까지 — 트레이너 문서가 커지면 제작기 · 웹툴 불러오기가 느려진다`);
      nv[k2] = ['pow', 'acc', 'prio'].includes(k2) ? +v : v;
    }
    if (Object.keys(nv).length) m.ov = nv;
    else delete m.ov;
    closeModal();
    toast(Object.keys(nv).length ? `「${m.name}」 이 포켓몬만 ${Object.keys(nv).length}칸 덮어썼습니다` : '바뀐 칸이 없어 DB 그대로 둡니다');
    done && done();
  });
}
function openEdit(kind, i, { preset = {}, onSaved, nav } = {}) {
  const D = DBS[kind];
  const r =
    i < 0
      ? D.cols.map(
          (_, n) =>
            preset[n] ??
            (kind === 'moves'
              ? ({
                  0: '1.5',
                  1: '#오리지널',
                  5: '노말',
                  6: '물리',
                  7: '0',
                  8: '100',
                  9: '1체',
                  10: 'O',
                  11: '0',
                  12: '-',
                  14: '공격',
                  15: '방어',
                  17: '오리지널',
                  18: '1',
                  19: '1'
                }[n] ?? '')
              : kind === 'abil'
                ? ({ 0: '1', 3: 'X', 4: 'X', 5: '' }[n] ?? '')
                : kind === 'items'
                  ? ({ 0: '기타', 3: '-', 5: '1', 6: '-' }[n] ?? '')
                  : kind === 'cards'
                    ? ({ 11: '공용' }[n] ?? '')
                    : '')
        )
      : S.db[kind][i];
  const order = kind === 'moves' ? [2, 5, 6, 0, 7, 8, 9, 10, 11, 12, 14, 15, 18, 19, 1, 17, 3, 4, 16, 13] : D.cols.map((_, n) => n);
  const l = openModal(
    `<div class="mhead"><h2>${D.t} ${i < 0 ? '오리지널 만들기' : '수정'}</h2>${nav && i >= 0 ? `<span class="row dbnav" style="gap:2px;align-items:center"><button type="button" class="btn sm ghost" data-nav="-1" title="이전 행 (Ctrl+←)" aria-label="이전 행">‹</button><span class="small muted num" data-navpos></span><button type="button" class="btn sm ghost" data-nav="1" title="다음 행 (Ctrl+→)" aria-label="다음 행">›</button></span>` : ''}<span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><datalist id="L-kinds">${[...new Set(S.db.pots.map(r => r[0]))].map(k => `<option value="${esc(k)}">`).join('')}</datalist><datalist id="L-ikinds">${[...new Set(S.db.items.map(r => r[0]))].map(k => `<option value="${esc(k)}">`).join('')}</datalist>
 <div class="fgrid">${order.map(n => fieldHTML(kind, n, r[n], r, i < 0)).join('')}</div><div class="preview" data-prev></div>${kind === 'abil' ? '<div data-abassist></div>' : ''}${kind === 'moves' ? '<div data-mvassist></div>' : ''}${i >= 0 && ['abil', 'items', 'pots', 'moves', 'points', 'cards'].includes(kind) ? `<div data-rowrefs>${rowRefsHtml(kind, r[D.key])}</div>` : ''}</div>
 <div class="mfoot">${i >= 0 ? '<button class="btn danger" data-del>삭제</button>' : ''}<label class="row small" style="gap:4px" title="오리지널로 표시 · 포켓몬 만들 때 특성 · 기술 목록에서는 「오리지널 보기」를 눌러야 보인다"><input type="checkbox" data-origchk ${i < 0 || S.custom[kind].includes(r[D.key]) ? 'checked' : ''}>오리지널</label>${kind === 'moves' ? `<label class="row small" style="gap:4px" title="켜면 『올드 타입』 계열이 아닌 포켓몬의 기술 목록에는 안 뜬다"><input type="checkbox" data-oldchk ${i >= 0 && mvOldOnly(r) ? 'checked' : ''}>올드 타입 전용</label>` : ''}<span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-save>저장</button></div>`,
    { wide: true }
  );
  const rgi = kind === 'moves' ? $('[data-f="9"]', l) : null;
  if (rgi)
    rgi.addEventListener('input', () => {
      $('[data-rg]', l).innerHTML = rangeGrid(rgi.value);
    });
  if (kind === 'st') {
    const inp = $('[data-f="12"]', l),
      im = $('[data-sticon]', l),
      fi = $('[data-sticonf]', l);
    const show = () => {
      im.src = stIcon(inp.value.trim());
      im.style.visibility = inp.value.trim() ? 'visible' : 'hidden';
    };
    inp.addEventListener('input', show);
    $('[data-sticonpick]', l).addEventListener('click', () => fi.click());
    fi.addEventListener('change', async () => {
      const f = fi.files[0];
      if (!f) return;
      try {
        const bmp = await createImageBitmap(f);
        const S2 = 64,
          sc = Math.min(1, S2 / Math.max(bmp.width, bmp.height));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(bmp.width * sc));
        cv.height = Math.max(1, Math.round(bmp.height * sc));
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        let u = cv.toDataURL('image/webp', 0.85);
        if (!u.startsWith('data:image/webp')) u = cv.toDataURL('image/png');
        inp.value = u;
        show();
      } catch (err) {
        toast('그림을 읽지 못했습니다');
      }
    });
  }
  if (kind === 'cards') {
    const inp = $('[data-f="6"]', l),
      im = $('[data-cardimg]', l),
      fi = $('[data-cardimgf]', l);
    const show = () => {
      const u = cardImg(inp.value);
      im.src = u;
      im.style.visibility = u ? 'visible' : 'hidden';
    };
    inp.addEventListener('input', show);
    $('[data-cardimgpick]', l).addEventListener('click', () => fi.click());
    fi.addEventListener('change', async () => {
      const f = fi.files[0];
      fi.value = '';
      if (!f) return;
      if (!/^image\//.test(f.type)) return toast('그림 파일만');
      toast('올리는 중…');
      /* 카드 그림은 세로 720px 까지 줄여 webp 로 올린다 (한 장 수십 KB) */
      const shrink = async (maxH, q) => {
        const bmp = await createImageBitmap(f);
        const sc = Math.min(1, maxH / bmp.height);
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(bmp.width * sc));
        cv.height = Math.max(1, Math.round(bmp.height * sc));
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        return cv;
      };
      try {
        const cv = await shrink(720);
        const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.88));
        const u = await putImg(`cards/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, blob || f);
        inp.value = u;
        show();
        toast('올렸습니다 — 「저장」을 누르세요');
      } catch (err) {
        toast('그림을 올리지 못했습니다: ' + ((err && err.message) || err) + ' — 주소를 직접 넣어 주세요');
      }
    });
  } /* 10-26: 글자 주소(data:) 로 넣지 않는다 — 카드 DB 줄은 공유 DB(docs)에 들어가 모든 제작기 · 오레마스가 처음에 통째로 받으니 용량이 커진다 */
  const abA = kind === 'abil' ? abilAssist(l, i >= 0 ? r[1] : '') : null;
  const mvA =
    kind === 'moves'
      ? mvAssist(l, i >= 0 ? r[2] : '')
      : null; /* 11-08 망령 「기술 쪽에도 구문 · 추천 · 지금 상태」 */ /* 11-01 망령 「특성 쪽엔 구문 도우미가 없더라고」 */
  if (kind === 'rm' && window.OM_FX) {
    const ds = $('[data-f="2"]', l),
      pv = $('[data-rmprev]', l);
    const up = () => {
      const r = window.OM_FX.parse(ds.value);
      pv.innerHTML =
        (r.ops.length ? '미리보기: ' + esc(window.OM_FX.unparse(r.ops).join(' / ')) : '<span class="muted">구문 없음</span>') +
        (r.errs && r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
    };
    ds.addEventListener('input', up);
    up();
  }
  if (kind === 'rm' && window.OM_FX && window.OM_FX.rmChance) {
    const pi = $('[data-f="4"]', l),
      tx = $('[data-f="1"]', l),
      nm = $('[data-f="0"]', l),
      ph = $('[data-rmpct]', l);
    const up2 = () => {
      if (!pi || !ph) return;
      const F = window.OM_FX;
      const v = pi.value.trim();
      let t = tx ? tx.value : '';
      if (!t && F.effOf && nm) {
        const mm = nm.value.match(/^(특성|소지품)\s*:\s*(.+)$/);
        t = mm ? F.effOf(mm[1] === '특성' ? 'trait' : 'item', mm[2]) : '';
      }
      const d = F.rmChance({ text: t });
      ph.textContent =
        v !== '' && +v > 0
          ? +v >= 100
            ? ' 늘 발동 (굴리지 않음)'
            : ` ${+v}% 로 굴린다`
          : d
            ? ` 지금은 글에서 읽은 ${d}% 로 굴린다`
            : ' 확률 없음 — 늘 발동';
    };
    [pi, tx, nm].forEach(x => x && x.addEventListener('input', up2));
    up2();
  } /* 10-24 망령: 레디메이드 확률 칸 */
  if (kind === 'cards') {
    const ic = $('[data-f="10"]', l);
    l.querySelectorAll('[data-cardic]').forEach(
      b =>
        (b.onclick = () => {
          if (!ic) return;
          const x = b.dataset.cardic;
          if (!x) {
            ic.value = '';
            return;
          }
          const L = cardIcons(ic.value);
          const i = L.indexOf(x);
          if (i >= 0) L.splice(i, 1);
          else {
            if (x === '★') L.length = 0;
            else {
              const j = L.indexOf('★');
              if (j >= 0) L.splice(j, 1);
            }
            L.push(x);
          }
          ic.value = L.slice(-2).join(' ');
        })
    );
  }
  if (kind === 'cards') {
    const ta = $('[data-f="9"]', l),
      pv = $('[data-cardauto]', l);
    if (ta && pv) {
      const up = () => {
        const K = window.OM_FX;
        const v = ta.value.trim();
        if (!K || !v) {
          pv.innerHTML = '';
          return;
        }
        const r = K.parse(v);
        pv.innerHTML =
          (r.ops.length ? '미리보기: ' + esc(K.unparse(r.ops).join(' / ')) : '') +
          (r.errs && r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
      };
      ta.addEventListener('input', up);
      up();
    }
  }
  if (kind === 'items') {
    const ds = $('[data-f="7"]', l),
      pv = $('[data-irprev]', l);
    const IR = () => window.OM_ITEMRULE;
    const up = () => {
      if (!IR()) {
        pv.innerHTML = '<span class="muted">구문 스크립트를 불러오는 중…</span>';
        return;
      }
      const t = ds.value.trim();
      if (!t) {
        const g = IR().fromEff($('[data-f="1"]', l).value, ($('[data-f="3"]', l).value === 'O' ? '소모품/' : '') + $('[data-f="4"]', l).value);
        pv.innerHTML = IR().has(g)
          ? '<span class="muted">비어 있음 — 효과 글로 자동 처리 (「효과 글에서 만들기」로 꺼내 볼 수 있다)</span>'
          : '<span class="muted">자동 처리 없음 — 손으로</span>';
        return;
      }
      const r = IR().parse(t);
      pv.innerHTML =
        (IR().has(r.rule) ? '<span class="ok">✓ 읽었다</span>' : '<span class="muted">자동으로 하는 일이 없다</span>') +
        (r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
    };
    ds.addEventListener('input', up);
    l.addEventListener('input', e => {
      if (e.target.matches('[data-f="1"],[data-f="3"],[data-f="4"]')) up();
    });
    $('[data-irgen]', l).addEventListener('click', () => {
      if (!IR()) return toast('구문 스크립트를 아직 불러오는 중입니다');
      const g = IR().fromEff($('[data-f="1"]', l).value, ($('[data-f="3"]', l).value === 'O' ? '소모품/' : '') + $('[data-f="4"]', l).value);
      if (!IR().has(g)) return toast('효과 글에서 자동으로 읽을 수 있는 것이 없습니다 — 도움말을 보고 직접 써 주세요');
      ds.value = IR().toText(g);
      up();
    });
    up();
    loadFx().then(up);
  }
  const ta = D.eff >= 0 ? $(`[data-f="${D.eff}"]`, l) : null;
  if (ta) {
    bindTagbar(l, () => ta);
    const upd = () => {
      $('[data-prev]', l).innerHTML = '<span class="small faint">미리보기</span><br>' + rich(ta.value);
      const h = banHits(ta.value);
      $('[data-banwarn]', l).innerHTML = (h.length ? `<span class="warn">금지 키워드: ${h.map(esc).join(', ')}</span>` : '') + lintHTML(ta.value);
    };
    ta.addEventListener('input', upd);
    upd();
  }
  /* 11-02 감우: 카드 DB 고치기 — 미리보기를 은열쇠 카드 그대로 (웹툴 손패와 같은 모양) */
  if (kind === 'cards' && window.SKCARD) {
    const pv = $('[data-prev]', l);
    {
      const fg = $('.fgrid', l);
      if (fg && pv) {
        const w = document.createElement('div');
        w.className = 'mkcrow';
        fg.before(w);
        w.append(fg, pv);
      }
    }
    const g = n => {
      const e = $(`[data-f="${n}"]`, l);
      return e ? String(e.value || '') : '';
    };
    const up = () => {
      if (!pv) return;
      pv.classList.add('mkcprev');
      pv.innerHTML =
        SKCARD.html({
          n: g(1).trim() || '(이름)',
          t: g(2),
          c: g(3).trim(),
          x: g(4),
          col: cardCol(g(5)),
          img: cardImg(g(6)),
          ic: cardIcons(g(10)),
          src: g(11).trim() || '공용',
          auto: !!g(9).trim(),
          cls: g(12).trim(),
          lim: (() => {
            const m = cardMax([, , , , , , , , , , , , , g(13)]);
            return m !== 2 ? `최대 ${m}` : '';
          })()
        }) + '<span class="small faint">웹툴 손패 · 덱 관리에 이렇게 보입니다</span>';
    };
    l.addEventListener('input', up);
    l.addEventListener('change', up);
    l.addEventListener('click', e => {
      if (e.target.closest('[data-cardic]')) setTimeout(up, 0);
    });
    const im = $('[data-cardimg]', l);
    if (im) im.addEventListener('load', up);
    up();
  }
  const okey = i >= 0 ? r[D.key] : null;
  const cur = () => (okey == null ? -1 : S.db[kind].findIndex(x => x[D.key] === okey));
  /* 11-03 감우 (20번 검토 편의 5): ‹ › 이전 · 다음 행 — DB 표에 보이는 순서(지금 필터 · 정렬) 그대로. Ctrl+← → (입력칸 밖에선 ← → 만으로도) */
  const snap = () =>
    D.cols
      .map((_, n) => {
        const el = $(`[data-f="${n}"]`, l);
        return el ? String(el.value) : '';
      })
      .join('\u0001');
  const snap0 = snap();
  const dirty = () => snap() !== snap0;
  const navKeys = () => {
    try {
      return nav() || [];
    } catch (e) {
      return [];
    }
  };
  const navPos = () => {
    const ps = $('[data-navpos]', l);
    if (!ps || okey == null) return;
    const K = navKeys();
    const at = K.indexOf(okey);
    ps.textContent = at >= 0 ? `${at + 1} / ${K.length}` : '';
    l.querySelectorAll('[data-nav]').forEach(b => {
      const d = +b.dataset.nav;
      b.disabled = at < 0 || at + d < 0 || at + d >= K.length;
    });
  };
  navPos();
  const goNav = async d => {
    if (okey == null) return;
    const K = navKeys();
    const at = K.indexOf(okey);
    const nk = K[at + d];
    if (at < 0 || nk == null) return toast(d < 0 ? '첫 행입니다' : '마지막 행입니다');
    if (dirty() && !(await ask('고친 내용을 저장하지 않았습니다. 그대로 두고 다음 행으로 넘어갈까요?', '넘어가기'))) return;
    const ii = S.db[kind].findIndex(x => x[D.key] === nk);
    if (ii < 0) return toast('그 행이 사라졌습니다');
    closeModal();
    openEdit(kind, ii, { onSaved, nav });
  };
  if (nav && i >= 0)
    l.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const inInput = e.target.matches('input,textarea,select');
      if (inInput && !e.ctrlKey && !e.metaKey) return;
      if (layers[layers.length - 1] && layers[layers.length - 1].l !== l) return;
      e.preventDefault();
      goNav(e.key === 'ArrowLeft' ? -1 : 1);
    });
  l.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) return closeModal();
    {
      const nb = e.target.closest('[data-nav]');
      if (nb) {
        goNav(+nb.dataset.nav);
        return;
      }
    }
    if (e.target.closest('[data-del]')) {
      const used = rowRefs(kind, r[D.key]);
      if (
        await ask(
          `「${esc(r[D.key])}」을(를) DB에서 삭제할까요?${used.length ? `<br><span class="warn">이 행을 쓰는 시트가 ${used.length}곳 있습니다 (${esc([...new Set(used.map(x => x.t.name || '이름 없음'))].slice(0, 5).join(', '))}${used.length > 5 ? ' …' : ''}) — 시트의 이름은 남고 효과 글만 비게 됩니다</span>` : ''}`,
          '삭제'
        )
      ) {
        const ii = cur();
        if (ii >= 0) S.db[kind].splice(ii, 1);
        reindex();
        save(true);
        closeModal();
        refreshAll();
      }
      return;
    }
    if (e.target.closest('[data-save]')) {
      if (okey != null) {
        i = cur();
        if (i < 0) return toast('이 항목은 다른 사람이 지웠습니다');
      }
      const nr = D.cols.map((_, n) => {
        const el = $(`[data-f="${n}"]`, l);
        return el ? el.value : '';
      });
      nr[D.key] = nr[D.key].trim();
      if (kind === 'moves') {
        const oc = $('[data-oldchk]', l);
        nr[MV_OLDONLY] = oc && oc.checked ? 'O' : '';
      }
      if (!nr[D.key]) return toast(D.cols[D.key] + '을(를) 입력하세요');
      if (kind === 'abil' && /\s/.test(nr[D.key]))
        setTimeout(
          () => toast('특성 이름에 띄어쓰기가 있습니다 — 「특성 : 이름」 구문 · 오레마스 DB 와 안 맞을 수 있어요'),
          1900
        ); /* 11-03: 막지는 않는다 */
      const dup = S.db[kind].findIndex(x => x[D.key] === nr[D.key]);
      if (dup >= 0 && dup !== i) return toast('같은 이름이 이미 DB에 있습니다');
      if (i < 0) {
        S.db[kind].unshift(nr);
        if (!S.custom[kind].includes(nr[D.key])) S.custom[kind].push(nr[D.key]);
      } else {
        const old = S.db[kind][i][D.key];
        S.db[kind][i] = nr;
        const ci = S.custom[kind].indexOf(old);
        if (ci >= 0) S.custom[kind][ci] = nr[D.key];
        if (old !== nr[D.key]) {
          const n = renameRefs(kind, old, nr[D.key]);
          if (n) {
            save();
            setTimeout(() => toast(`캐릭터 시트 ${n}곳의 이름도 바꿨습니다`), 1900);
          }
        }
      }
      {
        const oc = $('[data-origchk]', l);
        if (oc) {
          const ci = S.custom[kind].indexOf(nr[D.key]);
          if (oc.checked && ci < 0) S.custom[kind].push(nr[D.key]);
          else if (!oc.checked && ci >= 0) S.custom[kind].splice(ci, 1);
        }
      } /* 10-26 망령: 오리지널 구분을 직접 */
      if (kind === 'abil' && String(nr[5] || '') === '범용' && !S.custom.abil.includes(nr[1]))
        nr[5] = ''; /* 11-06: 「범용」은 오리지널일 때만 적어 둔다 (보통 특성은 빈칸 = 범용) */
      if (abA) abA.save(nr[1]);
      if (mvA) mvA.save(nr[2]);
      reindex();
      save(true);
      closeModal();
      toast('DB에 저장했습니다');
      onSaved ? onSaved(nr[D.key]) : refreshAll();
    }
  });
}
/* 오리지널 소지품 (시트에만) — DB 는 건드리지 않고 p.item · p.itemOwn 만 바꾼다. 오레마스로는 시트 그대로 넘어간다 */
function openOwnItem(P, name, done) {
  const o0 = ownItem(P) && (!name || name === P.item) ? ownItem(P) : null;
  const o = Object.assign({ name: name || '', kind: '오리지널', cons: false, sock: '-', eff: '', auto: '' }, o0 ? clone(o0) : { name: name || '' });
  const l = openModal(
    `<div class="mhead"><h2>오리지널 소지품 · 이 포켓몬만</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><p class="small muted" style="margin:0">소지품 DB 에는 넣지 않고 이 포켓몬 시트에만 적어 둔다. 오레마스(배틀 웹툴)로 가져가면 특성 · 포텐셜처럼 여기 적은 이름 · 효과 · 구문이 그대로 들어간다.</p>
 <datalist id="L-ikinds3">${[...new Set(S.db.items.map(r => r[0]))].map(k => `<option value="${esc(k)}">`).join('')}</datalist>
 <div class="fgrid"><label class="lbl" for="oi-name">이름<input id="oi-name" value="${esc(o.name)}"></label><label class="lbl" for="oi-kind">종류<input id="oi-kind" list="L-ikinds3" value="${esc(o.kind)}"></label>
 <label class="lbl" for="oi-cons">소모품<select id="oi-cons"><option value="" ${o.cons ? '' : 'selected'}>아니오</option><option value="O" ${o.cons ? 'selected' : ''}>소모품 (쓰면 없어짐)</option></select></label><label class="lbl" for="oi-sock">소켓<input id="oi-sock" value="${esc(o.sock)}"></label>
 <label class="lbl" for="oi-eff" style="grid-column:1/-1">효과${tagbarHTML()}<textarea id="oi-eff" rows="4">${esc(brN(o.eff))}</textarea><span class="small" data-banwarn></span></label>
 <label class="lbl" for="oi-auto" style="grid-column:1/-1">구문 <span class="small muted">오레마스 배틀이 자동으로 처리하는 법 · 한 줄에 하나 · 비우면 효과 글을 읽는다</span><textarea id="oi-auto" rows="3" style="font-family:var(--mono,monospace);font-size:12.5px" placeholder="예) 턴 종료: 회복 1/16">${esc(o.auto)}</textarea><span class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><button type="button" class="btn sm" data-irgen>효과 글에서 만들기</button><span class="small" data-irprev></span></span><details><summary class="small">구문 도움말</summary><pre class="small" style="white-space:pre-wrap">${esc(IR_HELP)}</pre></details></label></div>
 <div class="preview" data-prev></div></div>
 <div class="mfoot">${o0 ? '<button class="btn danger" data-oidel>소지품 빼기</button>' : ''}<span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-oisave>저장</button></div>`,
    { wide: true }
  );
  const ta = $('#oi-eff', l),
    ds = $('#oi-auto', l),
    pv = $('[data-irprev]', l),
    IR = () => window.OM_ITEMRULE;
  bindTagbar(l, () => ta);
  const gen = () => IR().fromEff($('#oi-name', l).value, ($('#oi-cons', l).value === 'O' ? '소모품/' : '') + ta.value);
  const up = () => {
    $('[data-prev]', l).innerHTML = '<span class="small faint">미리보기</span><br>' + rich(ta.value);
    const h = banHits(ta.value);
    $('[data-banwarn]', l).innerHTML = (h.length ? `<span class="warn">금지 키워드: ${h.map(esc).join(', ')}</span>` : '') + lintHTML(ta.value);
    if (!IR()) {
      pv.innerHTML = '<span class="muted">구문 스크립트를 불러오는 중…</span>';
      return;
    }
    const t = ds.value.trim();
    if (!t) {
      pv.innerHTML = IR().has(gen())
        ? '<span class="muted">비어 있음 — 효과 글로 자동 처리</span>'
        : '<span class="muted">자동 처리 없음 — 손으로</span>';
      return;
    }
    const r = IR().parse(t);
    pv.innerHTML =
      (IR().has(r.rule) ? '<span class="ok">✓ 읽었다</span>' : '<span class="muted">자동으로 하는 일이 없다</span>') +
      (r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
  };
  l.addEventListener('input', up);
  l.addEventListener('change', up);
  up();
  loadFx().then(up);
  $('[data-irgen]', l).addEventListener('click', () => {
    if (!IR()) return toast('구문 스크립트를 아직 불러오는 중입니다');
    const g = gen();
    if (!IR().has(g)) return toast('효과 글에서 자동으로 읽을 수 있는 것이 없습니다 — 도움말을 보고 직접 써 주세요');
    ds.value = IR().toText(g);
    up();
  });
  l.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-oidel]')) {
      if (await ask(`「${esc(P.item)}」을(를) 이 포켓몬에서 뺄까요?`, '빼기')) {
        P.item = '';
        delete P.itemOwn;
        closeModal();
        save();
        done && done();
      }
      return;
    }
    if (e.target.closest('[data-oisave]')) {
      const nm = $('#oi-name', l).value.trim();
      if (!nm) return toast('이름을 입력하세요');
      if (Array.isArray(P.pots)) {
        const T = tuneOf(P);
        if (T.itemName && T.itemName === P.item && P.item !== nm) T.itemName = nm;
      }
      autoMove(P, P.item, nm);
      P.item = nm;
      P.itemOwn = {
        name: nm,
        kind: $('#oi-kind', l).value.trim() || '오리지널',
        cons: $('#oi-cons', l).value === 'O',
        sock: $('#oi-sock', l).value.trim() || '-',
        eff: ta.value,
        auto: ds.value.trim()
      };
      closeModal();
      save();
      toast('이 포켓몬 시트에만 적었습니다 (DB 는 그대로)');
      done && done();
    }
  });
}
function renameRefs(kind, a, b) {
  let n = 0;
  for (const t of S.trainers) {
    if (kind === 'points') t.pts = t.pts.map(x => (x === a ? (n++, b) : x));
    for (const p of t.pokemon) {
      const before = n;
      if (kind === 'moves')
        p.moves.forEach(m => {
          if (m.name === a) {
            m.name = b;
            n++;
          }
        });
      if (kind === 'abil' && p.ability === a) {
        p.ability = b;
        n++;
      }
      if (kind === 'items' && p.item === a) {
        p.item = b;
        n++;
      }
      if (kind === 'pots')
        p.pots.forEach((x, i) => {
          if (x === a) {
            p.pots[i] = b;
            n++;
          }
        });
      if (n > before && kind !== 'moves') autoMove(p, a, b);
    }
  }
  return n;
}

/* 11-03: 이 DB 행을 쓰는 시트 — [{t, p?, where}] (특성 · 소지품(2 · 3번 칸 · 폼 포함) · 포텐셜(폼 포함) · 기술 · 포인트 · 카드) */
function rowRefs(kind, key) {
  const out = [];
  const add = (t, p, where) => out.push({ t, p, where });
  for (const t of S.trainers) {
    if (kind === 'points' && (t.pts || []).includes(key)) add(t, null, '포인트');
    if (kind === 'cards' && (t.deck || []).some(x => x && x.n === key)) add(t, null, '덱');
    for (const p of t.pokemon || []) {
      if (kind === 'moves' && (p.moves || []).some(m => m && m.name === key)) add(t, p, '기술');
      if (kind === 'abil') {
        if (p.ability === key) add(t, p, '특성');
        (p.forms || []).forEach((f, k) => {
          if (f && f.ability === key) add(t, p, `폼 ${k + 1} 특성`);
        });
      }
      if (kind === 'items') {
        if (p.item === key) add(t, p, '소지품');
        (p.items2 || []).forEach((x, k) => {
          if (x && x.item === key) add(t, p, `소지품 ${k + 2}`);
        });
      }
      if (kind === 'pots') {
        if ((p.pots || []).includes(key)) add(t, p, '포텐셜');
        (p.forms || []).forEach((f, k) => {
          if (f && (f.pots || []).some(x => x && x.name === key)) add(t, p, `폼 ${k + 1} 포텐셜`);
        });
      }
      if (kind === 'old' && (p.forms || []).some(f => f && f.name === key)) add(t, p, '폼 (올드 타입)');
    }
  }
  return out;
}
function rowRefsHtml(kind, key) {
  const L = rowRefs(kind, key);
  if (!L.length) return '<span class="small muted">이 행을 쓰는 시트가 없습니다</span>';
  return `<div class="small" style="margin-top:6px"><b>이 행을 쓰는 시트</b> <span class="muted">${L.length}곳 · 누르면 그 시트로</span><div class="row" style="flex-wrap:wrap;gap:4px;margin-top:4px">${L.map(x => `<button type="button" class="btn xs ghost" data-goto-t="${esc(x.t.id)}" data-goto-p="${esc(x.p ? x.p.id : '')}">${esc(x.t.name || '이름 없음')}${x.p ? ' › ' + esc(x.p.name || '이름 없음') : ''} <span class="muted">${esc(x.where)}</span></button>`).join('')}</div></div>`;
}
/* 시트로 가기: 캐릭터 탭 → 트레이너 펼치고 (포켓몬이면 그 포켓몬도) 스크롤 */
function gotoSheet(tid, pid) {
  const t = S.trainers.find(x => x.id === tid);
  if (!t) return false;
  closeAllModals();
  if (S.ui.tab !== 'char') showTab('char');
  t.open = true;
  if (pid) {
    const p = t.pokemon.find(x => x.id === pid);
    if (p) p.open = true;
  }
  save();
  renderChar();
  const el = document.getElementById(pid ? 'pk-' + pid : 'tr-' + tid) || document.getElementById('tr-' + tid);
  if (el) {
    const r = MKROOT(),
      hd = r.querySelector('.top');
    r.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top - r.getBoundingClientRect().top + r.scrollTop - (hd ? hd.offsetHeight : 0) - 10) });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1600);
  }
  return true;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-goto-t]');
  if (!b) return;
  e.preventDefault();
  gotoSheet(b.dataset.gotoT, b.dataset.gotoP || '');
});

/* ── 조각 08_pot_editor.js — 포텐셜 편집기 ── */
/* ---------- 포텐셜 편집기 ---------- */
/* 11-10 망령 「공유는 확인을 위해 미리보기 아래쪽에 무엇이랑 공유되고 있는지」: 웹툴(battle_ui shareTag · shareWhy)과 같은 규칙 — 포켓몬 기준.
   괄호 없는 【공유】끼리 · 【공유 (『X』)】 = 이름에 X 가 들어간 효과 (『전용』 = 전용 포텐셜 또는 이름에 전용 · 한 글자는 그 글자로 끝나는 이름) */
function shareTagOf(e) {
  const m = String(e || '').match(/【\s*공유([^】]*)】/);
  if (!m) return null;
  const g = [...m[1].matchAll(/『([^』)]+)/g)].map(x => x[1].trim()).filter(Boolean);
  return { p: !g.length, g };
}
function shareHas(n, x, g) {
  n = String(n || '');
  if (g === '전용') return !!x || n.includes('전용');
  if (g.length === 1) return new RegExp(g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|\\s|[』,·)])').test(n);
  return n.includes(g);
}
function shareWithHTML(p, slot, name, eff, isEx) {
  const nm = String(name || '')
    .replace(/[『』]/g, '')
    .trim();
  const me = shareTagOf(eff);
  const O = [];
  (p.pots || []).forEach((n, i) => {
    if (!n || i === slot) return;
    O.push({
      n: String(n)
        .replace(/[『』]/g, '')
        .trim(),
      e: potEffOf(p, i),
      x: false
    });
  });
  const ex = [p.excl, ...(p.exclX || [])];
  ex.forEach((q, i) => {
    if (!q || !q.name) return;
    if (isEx && ((slot === 'excl' && i === 0) || (slot && typeof slot === 'object' && slot.ex === i - 1))) return;
    O.push({
      n: String(q.name)
        .replace(/[『』]/g, '')
        .trim(),
      e: q.eff,
      x: true
    });
  });
  const hit = [];
  for (const o of O) {
    if (!o.n || o.n === nm) continue;
    const t = shareTagOf(o.e);
    let why = '';
    if (me && me.p && t && t.p) why = '둘 다 【공유】';
    else {
      const g1 = me ? me.g.find(g => shareHas(o.n, o.x, g)) : null;
      if (g1) why = g1 === '전용' && o.x ? '전용 포텐셜' : `이름에 『${g1}』`;
      else {
        const g2 = t ? t.g.find(g => shareHas(nm, isEx, g)) : null;
        if (g2) why = `저쪽이 【공유 (『${g2}』)】`;
      }
    }
    if (why) hit.push({ n: o.n, why });
  }
  if (!me && !hit.length) return '';
  const head = me ? (me.p ? '【공유】' : `【공유 (${me.g.map(g => '『' + g + '』').join(', ')})】`) : '다른 효과의 【공유】';
  return `<div class="small" style="margin-top:8px;padding-top:6px;border-top:1px dashed var(--line,rgba(127,127,127,.35))"><b>${esc(head)}</b> — 같은 턴에 같이 못 쓰는 것 (이 포켓몬): ${hit.length ? hit.map(h => `『${esc(h.n)}』 <span class="faint">(${esc(h.why)})</span>`).join(' · ') : '<span class="faint">이 포켓몬에는 없음</span>'}</div>`;
}
function openPotEditor(t, p, slot) {
  /* slot: 0..19 or 'excl' or {ex:i} (추가 전용 칸) or {unique:i} */
  const xi = slot && typeof slot === 'object' && slot.ex != null ? slot.ex : null,
    exO = slot === 'excl' ? p.excl : xi != null ? p.exclX[xi] : null;
  const isEx = !!exO,
    isU = !isEx && typeof slot === 'object';
  const cur = isEx
    ? { kind: exS(t), name: exO.name, eff: exO.eff }
    : isU
      ? { kind: '고유', name: t.unique[slot.unique].name, eff: t.unique[slot.unique].eff }
      : { kind: potKindOf(p, slot), name: p.pots[slot], eff: potEffOf(p, slot) };
  const st = { q: '', lim: 120, kind: '', mine: false, nameOnly: false, f: {}, pmin: '', pmax: '' };
  const label = isEx ? (xi != null ? `${exLab(t)} ${xi + 2}` : exLab(t)) : isU ? '고유 포텐셜' : `포텐셜 #${slot + 1}`;
  const l = openModal(
    `<div class="mhead"><h2>포텐셜 편집 · ${esc(label)}</h2>${isEx || isU ? '' : `<label class="small" style="display:inline-flex;align-items:center;gap:4px;margin-left:8px" title="이 포텐셜을 다른 번호 칸으로 옮긴다 — 그 칸에 있던 것과 자리를 바꾼다 (폼체인지의 포텐셜 교체 칸도 따라간다)">칸 옮기기<select id="pe-slot">${p.pots.map((n, i) => `<option value="${i}" ${i === slot ? 'selected' : ''}>#${i + 1}${n ? ' · ' + esc(n) : ''}</option>`).join('')}</select></label>`}<span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><div class="segtog" role="tablist"><button type="button" data-seg="pick" role="tab" class="${cur.name ? '' : 'on'}">DB에서 고르기</button><button type="button" data-seg="edit" role="tab" class="${cur.name ? 'on' : ''}">직접 작성 · 수정</button></div>
 <div class="split" data-seg="${cur.name ? 'edit' : 'pick'}"><div class="seg-pick" style="display:flex;flex-direction:column;gap:8px;min-width:0"><b class="small wide-only">DB에서 고르기</b>${pickerShell('pots', st)}</div>
 <div class="seg-edit" style="display:flex;flex-direction:column;gap:8px;min-width:0"><b class="small wide-only">직접 작성 · 수정</b>
  <datalist id="L-kinds2">${[...new Set(S.db.pots.map(r => r[0]))].map(k => `<option value="${esc(k)}">`).join('')}</datalist>
  <div class="fgrid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)">${isEx || isU ? `<span class="lbl">종류<b style="color:var(--ink);font-size:13px">${isEx ? exS(t) : '고유'}</b></span>` : `<label class="lbl" for="pe-kind">종류(순서)<input id="pe-kind" list="L-kinds2" value="${esc(cur.kind)}" placeholder="예: 04.1. 종족"></label>`}
  <label class="lbl" for="pe-name">이름<input id="pe-name" value="${esc(cur.name)}"></label></div>
  ${
    isEx || isU
      ? (() => {
          /* 11-04 망령 「고유랑 전용은 횟수제인지 무제한인지 따로 지정」: 효과 글 맨 앞 【N/시】 태그를 고르는 칸 — 상시 = 태그 없음 (심도 검사 · 【1/시】 셈 · 웹툴이 같은 태그를 읽는다) */
          const m = String(cur.eff || '').match(/【\s*(\d+|N)\s*\/\s*시\s*】/);
          const v = m ? m[1] : '';
          return `<label class="lbl" for="pe-uses">횟수 <span class="small muted" style="font-weight:400">효과 글 맨 앞 【N/시】 태그로 들어간다</span><select id="pe-uses">${[
            ['', '상시 (무제한 · 태그 없음)'],
            ...['1', '2', '3', '4', '5', '6'].map(k => [k, k + '/시'])
          ]
            .concat(v && !['1', '2', '3', '4', '5', '6'].includes(v) ? [[v, v + '/시']] : [])
            .map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`)
            .join('')}</select></label>`;
        })()
      : ''
  }
  ${
    isEx
      ? `<div class="lbl">색 <span class="small muted" style="font-weight:400">타입 색으로 꾸미기 · 한 장 요약 · 포텐셜 탭에 쓰인다</span></div><input type="hidden" id="pe-ty" value="${esc(exO.ty || '')}"><div class="petys" role="radiogroup" aria-label="전용 포텐셜 색">${[
          ''
        ]
          .concat(S.db.types.map(x => x[0]).filter(x => x && x !== '-'))
          .map(x => {
            const c = x ? tyCol(x) : '';
            const on = x === (exO.ty || '');
            return `<button type="button" class="pety${on ? ' on' : ''}" data-pety="${esc(x)}" role="radio" aria-checked="${on}"${c ? ` style="--pc:${c};--pf:${fgOn(c)}"` : ''}>${x ? esc(x) : '기본'}</button>`;
          })
          .join('')}</div>`
      : ''
  }
  <label class="lbl" for="pe-line">컷인 대사 <span class="small muted" style="font-weight:400">오레마스에서 이 포텐셜 컷인이 뜰 때 큰 글씨 아래에 나오는 한 줄 · 비우면 없음</span><input id="pe-line" maxlength="80" value="${esc(
    isU
      ? String((t.unique[slot.unique] || {}).line || '')
      : String(
          ((p && p.cutLine) || {})[
            String(cur.name || '')
              .replace(/『|』/g, '')
              .trim()
          ] || ''
        )
  )}" placeholder="예: 하늘 끝까지 태워 주마!"></label>
  <label class="lbl" for="pe-eff">효과${tagbarHTML()}<textarea id="pe-eff" rows="6">${esc(brN(cur.eff))}</textarea></label>
  <div class="preview" data-prev></div><div class="small" data-ban></div>
  ${window.MKM_POTLINT ? `<details class="wordbox" data-wordbox><summary>✍ 워딩 도우미 <span class="small muted" data-wcount></span></summary><div data-wbody></div></details>` : ''}
  ${isEx || isU || !ME.gm ? '' : `<label class="row small" title="GM 만"><input type="checkbox" id="pe-db">포텐셜 DB에도 저장 (같은 이름이 있으면 덮어씀 · GM)</label>`}
  ${
    window.OM_FX
      ? `<details class="autobox" ${(isU ? String((t.unique[slot.unique] || {}).auto || '') : autoDsl(p, cur.name)) ? 'open' : ''}><summary>⚙ 자동화 구문 <span class="small muted" data-autohint></span></summary>
   <div class="small muted" style="margin:4px 0">오레마스(배틀 웹툴)에서 이 포텐셜을 쓸 때 자동으로 처리할 내용. 같은 이름의 레디메이드가 있으면 비워 둬도 그것이 돈다. 한 줄에 명령 하나 — 예: <code>랭크 공격+1 임시</code> · <code>위력 ×1.3 타입:불꽃 물리</code> · <code>상태확률 화상 30% 상대1체</code></div>
   <pre class="small" data-autorm style="white-space:pre-wrap;background:var(--bg2,#f4f4f6);padding:6px;border-radius:6px;margin:0 0 6px"></pre>
   <textarea id="pe-auto" rows="4" style="width:100%;font-family:var(--mono,monospace);font-size:12.5px" placeholder="(비우면 레디메이드 자동)">${esc(isU ? String((t.unique[slot.unique] || {}).auto || '') : autoDsl(p, cur.name))}</textarea>
   <div class="small" data-autoprev style="white-space:pre-wrap;margin-top:4px"></div>
   <div data-autogen></div>
   <details><summary class="small">구문 도움말</summary><pre class="small" style="white-space:pre-wrap">${esc(AUTO_HELP)}</pre></details></details>`
      : ''
  }</div></div></div>
 <div class="mfoot"><button class="btn danger" data-clear>슬롯 비우기</button>${isU || PR_HIDDEN ? '' : '<button class="btn" data-rec title="이 포켓몬의 타입·기술·종족치·역할에서 계통별 포텐셜 안을 짜고 수지 검사">✨ 추천</button>'}${isU ? '' : '<button class="btn" data-build title="트리거·조건·효과를 골라 새 포텐셜 문장 만들기">🛠 제작</button>'}<span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-apply>적용</button></div>`,
    { wide: true }
  );
  const ta = $('#pe-eff', l);
  bindTagbar(l, () => ta);
  {
    const us = $('#pe-uses', l);
    if (us) {
      const setUses = k => {
        let t = String(ta.value || '').replace(/【\s*(\d+|N)\s*\/\s*시\s*】/g, '');
        t = t.replace(/^\s+/, '');
        if (k) {
          t = /^【/.test(t) ? `【${k}/시】` + t : `【${k}/시】/ ` + t.replace(/^\/\s*/, '');
        } else t = t.replace(/^\/\s*/, '');
        ta.value = t;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      };
      us.onchange = () => setUses(us.value);
      ta.addEventListener('input', () => {
        const m = String(ta.value || '').match(/【\s*(\d+|N)\s*\/\s*시\s*】/);
        const v = m ? m[1] : '';
        if (us.value !== v) {
          if (![...us.options].some(o => o.value === v)) us.add(new Option(v + '/시', v));
          us.value = v;
        }
      });
    }
  }
  const autoUpd = () => {
    const K = window.OM_FX;
    if (!K) return;
    const nm = $('#pe-name', l).value.trim().replace(/『|』/g, '');
    const base = nm ? K.rm(nm) : null;
    const rmEl = $('[data-autorm]', l),
      hint = $('[data-autohint]', l),
      pv = $('[data-autoprev]', l),
      ta2 = $('#pe-auto', l);
    if (!ta2) return;
    rmEl.textContent =
      base && base.ops && base.ops.length
        ? '레디메이드 자동: ' + K.unparse(base.ops).join(' / ') + (base.manual ? ' (자동화 미지원 — 손으로)' : '')
        : '같은 이름의 레디메이드 없음';
    const r = K.parse(ta2.value);
    pv.innerHTML =
      (r.ops.length ? '미리보기: ' + esc(K.unparse(r.ops).join(' / ')) : '') +
      (r.errs.length ? ` <span class="warn">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
    hint.textContent = r.ops.length ? '구문 있음' : base && base.ops && base.ops.length && !base.manual ? '레디메이드 자동' : '없음';
  };
  autoUpd();
  l.addEventListener('input', e => {
    if (e.target.id === 'pe-auto' || e.target.id === 'pe-name') autoUpd();
  });
  /* 11-14 제보 「포텐셜 앞 숫자를 편집할 수 있는 기능이 없다」: 칸 옮기기 — 고른 번호 칸과 자리를 바꾼다 (폼의 포텐셜 교체 칸 번호도 같이) */
  {
    const ss = $('#pe-slot', l);
    if (ss)
      ss.addEventListener('change', () => {
        const a = +slot,
          b = +ss.value;
        if (a === b || !(b >= 0 && b < p.pots.length)) return;
        for (const k of ['pots', 'potEff', 'potKind']) {
          const v = p[k][a];
          p[k][a] = p[k][b];
          p[k][b] = v;
        }
        for (const f of p.forms || [])
          for (const x of (f && f.pots) || []) {
            if (+x.slot === a) x.slot = b;
            else if (+x.slot === b) x.slot = a;
          }
        save();
        refreshTrainer(t);
        closeModal();
        toast(`#${a + 1} ↔ #${b + 1} 자리를 바꿨습니다`);
      });
  }
  {
    const gh = $('[data-autogen]', l),
      ta3 = $('#pe-auto', l);
    if (gh && ta3 && window.OM_FX_UI && OM_FX_UI.mountGen) OM_FX_UI.mountGen(gh, ta3, { toast });
  } /* 10-23 망령: 고유 포함 — 편집 창에서 바로 생성기 */
  const fill = o => {
    $('#pe-name', l).value = o.name || '';
    ta.value = o.eff || '';
    const k = $('#pe-kind', l);
    if (k && o.kind) k.value = o.kind;
    upd();
    seg('edit');
  };
  const upd = () => {
    $('[data-prev]', l).innerHTML =
      `<b>${esc($('#pe-name', l).value || '(이름 없음)')}</b><br>` +
      rich(ta.value) +
      (isU
        ? ''
        : (() => {
            try {
              return shareWithHTML(p, slot, $('#pe-name', l).value, ta.value, isEx);
            } catch (e) {
              return '';
            }
          })());
    const h = banHits(ta.value);
    $('[data-ban]', l).innerHTML =
      (h.length ? `<span class="warn">금지 키워드 감지: ${h.map(esc).join(', ')}</span>` : '<span class="okc">금지 키워드 없음</span>') +
      lintHTML(ta.value);
    wordUpd();
  };
  /* 10-24 망령: 뉴비 워딩 도우미 — DB 문장 꼴로 고칠 곳 · 자동화 구문 추천 (js/potlint.js) */
  let wFind = [],
    wDsl = [];
  const wordUpd = () => {
    const W = window.MKM_POTLINT,
      box = $('[data-wordbox]', l);
    if (!W || !box) return;
    const txt = ta.value;
    wFind = txt.trim() ? W.check(txt) : [];
    const fx = txt.trim() ? W.fixAll(txt) : '';
    const sg = fx ? W.suggest(fx) : { lines: [], why: [], timing: '' };
    wDsl = sg.lines;
    const left = fx ? banHits(fx) : [];
    $('[data-wcount]', l).textContent = !txt.trim()
      ? ''
      : (wFind.length ? `고칠 곳 ${wFind.length}` : '문장 꼴 OK') + (wDsl.length ? ` · 추천 구문 ${wDsl.length}줄` : '');
    box.classList.toggle('has', !!wFind.length);
    const sh = v => (v === '' ? '(없음)' : v.replace(/\n/g, '↵'));
    $('[data-wbody]', l).innerHTML = !txt.trim()
      ? '<div class="small muted">효과를 쓰면 포텐셜 DB 문장 꼴(【1/시】/ · 「공격 : +1」한다 · 강화(1.5배) · 턴 종료 시까지 …)과 비교해 고칠 곳을 알려 준다.</div>'
      : (wFind.length
          ? `<div class="wrow"><b class="small">고칠 곳</b><span class="sp"></span><button type="button" class="btn sm" data-wfixsel>고른 것만 고치기</button><button type="button" class="btn sm" data-wfixall>모두 고치기</button></div><ul class="wlist">${wFind.map((f, i) => `<li><label class="wck"><input type="checkbox" data-wck="${i}" checked><span class="small">${esc(f.msg)}</span></label><br><code>${esc(sh(f.from))}</code> → <code>${esc(sh(f.to))}</code> <button type="button" class="btn sm ghost" data-wfix="${i}">이것만 고치기</button></li>`).join('')}</ul>`
          : '<div class="small okc">DB 문장 꼴과 어긋나는 곳을 못 찾았다</div>') +
        (left.length
          ? `<div class="small warn" style="margin-top:4px">고쳐도 남는 금지 키워드: ${left.map(esc).join(', ')} · 이건 손으로 바꿔야 한다 (표 탭 「금지어」 참고)</div>`
          : '') +
        (wDsl.length
          ? `<div class="wrow" style="margin-top:6px"><b class="small">추천 자동화 구문</b>${wFind.length ? '<span class="small muted">(고친 문장 기준)</span>' : ''}<span class="sp"></span>${$('#pe-auto', l) ? '<button type="button" class="btn sm" data-wdslsel>고른 줄 넣기</button><button type="button" class="btn sm" data-wdsl>모두 바꿔 넣기</button>' : ''}</div><div class="wdsl">${wDsl.map((x, i) => `<label class="wck"><input type="checkbox" data-wdck="${i}" checked><code>${esc(x)}</code></label>`).join('')}</div><div class="small muted">${esc(sg.timing)} · 넣은 뒤 아래 ⚙ 자동화 구문 미리보기로 확인</div>`
          : '<div class="small muted" style="margin-top:6px">자동화 구문으로 옮길 만한 효과는 못 찾았다 (조건 · 특수 효과는 GM이 손으로)</div>');
  };
  l.addEventListener('click', e => {
    const W = window.MKM_POTLINT;
    if (!W) return;
    let b;
    if ((b = e.target.closest('[data-wfix]'))) {
      ta.value = W.fixOne(ta.value, wFind[+b.dataset.wfix]);
      upd();
      return;
    }
    if (e.target.closest('[data-wfixsel]')) {
      const on = $$('[data-wck]', l)
        .filter(c => c.checked)
        .map(c => wFind[+c.dataset.wck])
        .filter(Boolean);
      if (!on.length) return toast('고칠 곳을 하나 이상 골라 주세요');
      /* 뒤쪽부터 고쳐야 앞쪽 위치가 안 밀린다 · 맨 앞에 붙는 사용 횟수 태그는 마지막에 */
      let v = ta.value;
      on.filter(f => f.id !== 'uses-tag')
        .sort((a, b) => (b.at || 0) - (a.at || 0))
        .forEach(f => {
          v = W.fixOne(v, f);
        });
      on.filter(f => f.id === 'uses-tag').forEach(f => {
        v = W.fixOne(v, f);
      });
      ta.value = v;
      upd();
      toast(`고른 ${on.length}곳을 고쳤습니다`);
      return;
    }
    if (e.target.closest('[data-wdslsel]')) {
      const a = $('#pe-auto', l);
      if (!a) return;
      const on = $$('[data-wdck]', l)
        .filter(c => c.checked)
        .map(c => wDsl[+c.dataset.wdck])
        .filter(Boolean);
      if (!on.length) return toast('넣을 줄을 하나 이상 골라 주세요');
      const have = a.value
          .split('\n')
          .map(x => x.trim())
          .filter(Boolean),
        add = on.filter(x => !have.includes(x.trim()));
      if (!add.length) return toast('고른 줄은 이미 구문 칸에 있습니다');
      a.value = [...have, ...add].join('\n');
      const d = a.closest('details');
      if (d) d.open = true;
      autoUpd();
      toast(`${add.length}줄을 구문 칸에 덧붙였습니다`);
      return;
    }
    if (e.target.closest('[data-wfixall]')) {
      ta.value = W.fixAll(ta.value);
      upd();
      toast('DB 문장 꼴로 고쳤습니다 · 뜻이 바뀌지 않았는지 한 번 읽어 보세요');
      return;
    }
    if (e.target.closest('[data-wdsl]')) {
      const a = $('#pe-auto', l);
      if (!a) return;
      const old = a.value.trim();
      if (old && old !== wDsl.join('\n') && !confirm('구문 칸에 이미 쓴 내용이 있습니다. 추천 구문으로 바꿀까요?')) return;
      a.value = wDsl.join('\n');
      const d = a.closest('details');
      if (d) d.open = true;
      autoUpd();
      toast('추천 구문을 넣었습니다');
      return;
    }
  });
  l.addEventListener('input', e => {
    if (e.target.id === 'pe-eff' || e.target.id === 'pe-name') upd();
  });
  upd();
  const seg = v => {
    $('.split', l).dataset.seg = v;
    $$('[data-seg]', l).forEach(b => {
      if (b.tagName === 'BUTTON') b.classList.toggle('on', b.dataset.seg === v);
    });
  };
  l.addEventListener('click', e => {
    const b = e.target.closest('button[data-seg]');
    if (b) seg(b.dataset.seg);
  });
  mountPicker(l, 'pots', st, {
    onPick: n => {
      const r = potRow(n);
      $('#pe-name', l).value = n;
      ta.value = brN(r[2]);
      const k = $('#pe-kind', l);
      if (k) k.value = r[0];
      upd();
      if (matchMedia('(max-width:700px)').matches) {
        seg('edit');
        toast(`「${n}」을(를) 불러왔습니다`);
      }
    }
  });
  /* 11-26 망령 「UI가 구렸던거네 여기 개선좀」: 전용 색 = 고르는 상자 대신 타입 색 칩 (값은 숨은 #pe-ty 그대로) */
  l.querySelectorAll('[data-pety]').forEach(
    b =>
      (b.onclick = () => {
        const h = $('#pe-ty', l);
        if (h) h.value = b.dataset.pety;
        l.querySelectorAll('[data-pety]').forEach(x => {
          x.classList.toggle('on', x === b);
          x.setAttribute('aria-checked', String(x === b));
        });
      })
  );
  const commit = (name, eff, kind) => {
    if (isEx) {
      if (xi != null && !name) p.exclX.splice(xi, 1);
      else {
        exO.name = name;
        exO.eff = eff;
        {
          const ty = (($('#pe-ty', l) || {}).value || '').trim();
          if (ty) exO.ty = ty;
          else delete exO.ty;
        }
      }
    } else if (isU) {
      const ta2 = $('#pe-auto', l);
      const dsl = ta2 ? ta2.value.trim() : '';
      {
        const o0 = t.unique[slot.unique] || {};
        const nu = Object.assign({}, o0, { name, eff });
        if (dsl) nu.auto = dsl;
        else delete nu.auto;
        {
          const ln = (($('#pe-line', l) || {}).value || '').trim();
          if (ln && name) nu.line = ln.slice(0, 80);
          else delete nu.line;
        }
        t.unique[slot.unique] = nu;
      } /* 10-23 망령: 고쳐도 꾸미기(색 · 아이콘 · 부제)는 남긴다 */
    } else {
      const r = potRow(name);
      p.pots[slot] = name;
      p.potEff[slot] = r && brN(r[2]).trim() === eff.trim() ? '' : eff;
      p.potKind[slot] = r && r[0] === kind ? '' : kind;
    }
    if (!isU && p) {
      const ln = (($('#pe-line', l) || {}).value || '').trim();
      const k0 = String(cur.name || '')
          .replace(/『|』/g, '')
          .trim(),
        k1 = String(name || '')
          .replace(/『|』/g, '')
          .trim();
      p.cutLine = p.cutLine || {};
      if (k0 && k0 !== k1) delete p.cutLine[k0];
      if (k1 && ln) p.cutLine[k1] = ln.slice(0, 80);
      else if (k1) delete p.cutLine[k1];
      if (!Object.keys(p.cutLine).length) delete p.cutLine;
    }
    const ta2 = $('#pe-auto', l);
    if (ta2 && !isU && p) {
      p.auto = p.auto || {};
      const key = String(name || '').replace(/『|』/g, '');
      const dsl = ta2.value.trim();
      if (key && dsl) p.auto[key] = dsl;
      else if (key) delete p.auto[key];
    }
    if (!isU && p) autoForget(p, cur.name);
    save();
    refreshTrainer(t);
  };
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-rec]')) {
      openPotRecommend(t, p, fill, isEx);
      return;
    }
    if (e.target.closest('[data-build]')) {
      openPotBuilder(t, p, fill, isEx);
      return;
    }
    if (e.target.closest('[data-clear]')) {
      commit('', '', '');
      closeModal();
      return;
    }
    if (e.target.closest('[data-apply]')) {
      const name = $('#pe-name', l).value.trim(),
        eff = ta.value,
        kind = $('#pe-kind', l) ? $('#pe-kind', l).value.trim() : '';
      if (ME.gm && $('#pe-db', l) && $('#pe-db', l).checked && name) {
        const i = S.db.pots.findIndex(r => r[1] === name);
        const nr = [kind || '99. 기타', name, eff, i >= 0 ? S.db.pots[i][3] : '오리지널'];
        if (i >= 0) S.db.pots[i] = nr;
        else {
          S.db.pots.unshift(nr);
          S.custom.pots.push(name);
        }
        reindex();
        save(true);
      }
      commit(name, eff, kind);
      closeModal();
      toast('포텐셜을 적용했습니다');
    }
  });
}

/* ── 조각 09_pot_recommend.js — 포텐셜 추천 · 제작 ── */
/* ---------- 포텐셜 추천 · 제작 ---------- */
const PR_STAT_KO = { 0: 'HP', 1: '공격', 2: '방어', 3: '특공', 4: '특방', 5: '스피드' };
const PR_RANKV = {
  '-': 0,
  'E-': 1,
  'E': 2,
  'E+': 3,
  'D-': 4,
  'D': 5,
  'D+': 6,
  'C-': 7,
  'C': 8,
  'C+': 9,
  'B-': 10,
  'B': 11,
  'B+': 12,
  'A-': 13,
  'A': 14,
  'A+': 15,
  'AA-': 16,
  'AA': 17,
  'AA+': 18,
  'AAA-': 19,
  'AAA': 20,
  'AAA+': 21,
  'S-': 22,
  'S': 23,
  'S+': 24,
  'EX': 25
};
function prCtx(t, p) {
  const types = [p.t1, p.t2, p.t3].filter(x => x && x !== '-');
  const g = p.base.map(v => grade(v)),
    gv = g.map(x => PR_RANKV[x] || 0);
  const moves = p.moves
    .filter(m => m.name)
    .map(m => ({ n: m.name, r: idx.moves.get(m.name) }))
    .map(m =>
      Object.assign(m, {
        ty: m.r ? m.r[5] : '',
        cat: m.r ? m.r[6] : '',
        pow: m.r ? +m.r[7] || 0 : 0,
        rng: m.r ? m.r[9] : '',
        prio: m.r ? +m.r[11] || 0 : 0,
        touch: m.r ? m.r[10] === 'O' : false
      })
    );
  const mtypes = new Set(moves.map(m => m.ty).filter(Boolean));
  const cats = {
    phys: moves.some(m => m.cat === '물리'),
    spec: moves.some(m => m.cat === '특수'),
    stat: moves.some(m => m.cat === '변화'),
    wide: moves.some(m => /상대 2체|상대 전체|자신 이외|전체/.test(m.rng)),
    prio: moves.some(m => m.prio > 0),
    touch: moves.some(m => m.touch)
  };
  const roles = p.pots.map((n, i) => (n && /역할/.test(potKindOf(p, i)) ? n : '')).filter(Boolean);
  const others = t.pokemon.filter(x => x !== p);
  const otherPots = [];
  for (const o of others)
    o.pots.forEach((n, i) => {
      if (n) otherPots.push({ who: o.name || '(이름 없음)', n, eff: potEffOf(o, i) });
    });
  const eggs = [p.egg1, p.egg2].filter(x => x && x !== '-');
  const stats = { hp: gv[0], atk: gv[1], def: gv[2], spa: gv[3], spd: gv[4], spe: gv[5] };
  const abr = idx.abil.get(p.ability || '');
  return {
    types,
    g,
    gv,
    stats,
    moves,
    mtypes,
    cats,
    roles,
    others,
    otherPots,
    eggs,
    ability: p.ability || '',
    abilEff: abr ? String(abr[2] || '') : '',
    item: p.item || '',
    old: isOld(p),
    ranks: t.ranks,
    name: p.name || '(이름 없음)'
  };
}
function prTags(s) {
  return (String(s || '').match(/【((?:[^【】]|【[^【】]*】)*)】/g) || []).map(x => x.slice(1, -1).replace(/\s*\(.*$/, ''));
}
function prEffKeys(s) {
  const k = new Set();
  const x = String(s || '');
  if (/강화\(|위력.*(배|강화)|대미지를 강화|2배/.test(x)) k.add('위력 강화');
  if (/완화\(|반감|받을 대미지|무효화/.test(x)) k.add('피해 완화');
  for (const st of ['공격', '방어', '특공', '특방', '스피드', '명중', '회피'])
    if (new RegExp('「[^」]*' + st + '[^」]*: ?[+]').test(x) || new RegExp('「' + st + '」을? 강화').test(x)) k.add(st + ' 상승');
  for (const st of ['공격', '방어', '특공', '특방', '스피드', '명중', '회피'])
    if (new RegExp('「[^」]*' + st + '[^」]*: ?-').test(x) || new RegExp('「' + st + '」을? 저하').test(x)) k.add(st + ' 감소');
  if (/급소/.test(x)) k.add('급소');
  if (/회복/.test(x)) k.add('HP 회복');
  if (/교대/.test(x)) k.add('교대');
  if (/따라가때리기/.test(x)) k.add('추격');
  if (/필중/.test(x)) k.add('필중');
  if (/「(화상|마비|독|맹독|잠듦|얼음|혼란|풀죽음)」/.test(x)) k.add('상태 부여');
  if (/날씨/.test(x)) k.add('날씨');
  if (/필드/.test(x)) k.add('필드');
  if (/우선도/.test(x)) k.add('우선도');
  return k;
}
function prCtxHTML(C) {
  return `<div class="small muted" style="margin:0 0 6px"><b>${esc(C.name)}</b> · ${C.types.map(tchip).join('')} · 종족치 ${C.g.map((x, i) => PR_STAT_KO[i] + ' ' + x).join(' / ')} · 특성 ${esc(C.ability || '-')} · 역할 ${esc(C.roles.join(', ') || '-')} · 기술 ${C.moves.map(m => esc(m.n)).join(', ') || '-'}</div>`;
}

/* ===== 제작기 선택지 ===== */
const PB_TRIG = [
  [
    '횟수·방식',
    [
      ['', '(없음 · 상시)'],
      ['【1/시】', '【1/시】'],
      ['【2/시】', '【2/시】'],
      ['【1/시】【자동】', '【1/시】【자동】'],
      ['【1/시】【선행】', '【1/시】【선행】'],
      ['【1/시】【임의】', '【1/시】【임의】'],
      ['【사전】', '【사전】']
    ]
  ],
  [
    '방호·동조',
    [
      ['【방호】', '【방호】'],
      ['【방호】【수세】', '【방호】【수세】'],
      ['【1/시】【방호】', '【1/시】【방호】'],
      ['【1/시】【자동】【방호】', '【1/시】【자동】【방호】'],
      ['【동조】', '【동조】'],
      ['【동조 (아군)】', '【동조 (아군)】']
    ]
  ],
  [
    '등장·퇴장·지연',
    [
      ['【등장】', '【등장】'],
      ['【등장 (통상 교대)】', '【등장 (통상 교대)】'],
      ['【등장 (죽어내밀기)】', '【등장 (죽어내밀기)】'],
      ['【퇴장 (통상 교대)】', '【퇴장 (통상 교대)】'],
      ['【퇴장 (빈사)】', '【퇴장 (빈사)】'],
      ['【지연 (2턴)】', '【지연 (2턴)】'],
      ['【지연 (3턴)】', '【지연 (3턴)】']
    ]
  ],
  [
    '지원·수세·공세·함성',
    [
      ['【지원】', '【지원】'],
      ['【지원 (빈사)】', '【지원 (빈사)】'],
      ['【지원 (상위)】', '【지원 (상위)】'],
      ['【수세】', '【수세】'],
      ['【공세】', '【공세】'],
      ['【함성】', '【함성】'],
      ['【1/시】【함성】', '【1/시】【함성】']
    ]
  ],
  [
    '제한',
    [
      ['【유일】', '【유일】'],
      ['【소진】', '【소진】'],
      ['【탈진】', '【탈진】'],
      ['【보급】', '【보급】'],
      ['【공유】', '【공유】'],
      ['【중첩 (2회)】', '【중첩 (2회)】'],
      ['【중첩 (3회)】', '【중첩 (3회)】'],
      ['【은폐】', '【은폐】']
    ]
  ],
  /* 12-05 망령 「【페이즈체인지 : 1】 제작기 쪽에도 추천으로 — 헷갈리니까」: 웹툴이 「트리거 : 페이즈 체인지」 N번 뒤부터 켠다 (11-28) */
  [
    '야생·레이드',
    [
      ['【야생】', '【야생】'],
      ['【페이즈 체인지 : 1】', '【페이즈 체인지 : 1】'],
      ['【페이즈 체인지 : 2】', '【페이즈 체인지 : 2】'],
      ['【페이즈 체인지 : 3】', '【페이즈 체인지 : 3】']
    ]
  ]
];
const PB_COND = [
  [
    'HP',
    [
      ['「HP : 가득」일 때 ', '「HP : 가득」일 때'],
      ['「HP : 3/4 이상」일 때 ', '「HP : 3/4 이상」일 때'],
      ['「HP : 1/2 이하」일 때 ', '「HP : 1/2 이하」일 때'],
      ['「HP : 1/3 이하」일 때 ', '「HP : 1/3 이하」일 때'],
      ['「HP : 1/4 이하」일 때 ', '「HP : 1/4 이하」일 때'],
      ['「HP : 1」일 때 ', '「HP : 1」일 때']
    ]
  ],
  [
    '날씨',
    [
      ['「날씨 : 맑음」일 때 ', '맑음'],
      ['「날씨 : 비」일 때 ', '비'],
      ['「날씨 : 모래바람」일 때 ', '모래바람'],
      ['「날씨 : 눈」일 때 ', '눈'],
      ['「날씨 : 짙은안개」일 때 ', '짙은안개'],
      ['「날씨 : 밤」일 때 ', '밤'],
      ['「날씨 : 별하늘」일 때 ', '별하늘'],
      ['「날씨 : 큰가뭄」일 때 ', '큰가뭄 (상위)'],
      ['「날씨 : 폭우」일 때 ', '폭우 (상위)'],
      ['「날씨 : 난기류」일 때 ', '난기류 (상위)'],
      ['「날씨 : 극한」일 때 ', '극한 (상위)'],
      ['「날씨 : 깊은밤」일 때 ', '깊은밤 (상위)'],
      ['「날씨」가 있을 때 ', '어떤 날씨든 있을 때'],
      ['「날씨」가 없을 때 ', '날씨가 없을 때']
    ]
  ],
  [
    '필드·룸',
    [
      ['「필드 : 그래스필드」일 때 ', '그래스필드'],
      ['「필드 : 일렉트릭필드」일 때 ', '일렉트릭필드'],
      ['「필드 : 미스트필드」일 때 ', '미스트필드'],
      ['「필드 : 사이코필드」일 때 ', '사이코필드'],
      ['「룸 : 트릭룸」일 때 ', '트릭룸'],
      ['「룸 : 매직룸」일 때 ', '매직룸'],
      ['「룸 : 원더룸」일 때 ', '원더룸'],
      ['「필드의 상태 : 중력」일 때 ', '중력']
    ]
  ],
  [
    '자신의 상태',
    [
      ['상태 이상일 때 ', '상태 이상일 때'],
      ['「화상」 상태일 때 ', '「화상」 상태일 때'],
      ['「독」「맹독」 상태일 때 ', '「독」「맹독」 상태일 때'],
      ['「마비」 상태일 때 ', '「마비」 상태일 때'],
      ['「잠듦」 상태일 때 ', '「잠듦」 상태일 때'],
      ['「혼란」 상태일 때 ', '「혼란」 상태일 때'],
      ['능력이 상승해 있을 때 ', '능력이 상승해 있을 때'],
      ['능력이 감소해 있을 때 ', '능력이 감소해 있을 때'],
      ['「소지품 : -」일 때 ', '소지품이 없을 때'],
      ['하늘 위에 떠 있을 때 ', '하늘 위에 떠 있을 때']
    ]
  ],
  [
    '상대·아군',
    [
      ['「정면」이 상태 이상일 때 ', '정면이 상태 이상일 때'],
      ['「정면」의 능력이 상승해 있을 때 ', '정면의 능력이 상승해 있을 때'],
      ['「빈사」 상태인 아군이 있을 때 ', '빈사 상태인 아군이 있을 때'],
      ['아군이 「HP : 1/2 이하」일 때 ', '아군이 HP 1/2 이하일 때'],
      ['적진에 같은 『역할』이 있을 때 ', '적진에 같은 역할이 있을 때'],
      ['적진에 「타입 : ○○」이 있을 때 ', '적진에 특정 타입이 있을 때 (○○ 수정)'],
      ['상대가 「전체기」를 내보냈을 때 ', '상대가 전체기를 내보냈을 때'],
      ['상대가 「변화기」를 내보냈을 때 ', '상대가 변화기를 내보냈을 때'],
      ['상대가 교대했을 때 ', '상대가 교대했을 때'],
      ['상대의 공격을 받았을 때 ', '상대의 공격을 받았을 때'],
      ['상대보다 「스피드」가 높을 때 ', '상대보다 스피드가 높을 때']
    ]
  ],
  [
    '행동 순서·명중',
    [
      ['상대보다 먼저 행동했을 때 ', '상대보다 먼저 행동했을 때'],
      ['상대보다 늦게 행동했을 때 ', '상대보다 늦게 행동했을 때'],
      ['자신의 기술이 급소에 맞았을 때 ', '자신의 기술이 급소에 맞았을 때'],
      ['자신의 기술이 명중하지 않았을 때 ', '자신의 기술이 명중하지 않았을 때'],
      ['「상성 : 2배~8배」인 기술을 받았을 때 ', '효과가 굉장한 기술을 받았을 때'],
      ['「상성 : 1/2배 이하」인 기술을 받았을 때 ', '효과가 별로인 기술을 받았을 때'],
      ['「접촉기」를 받았을 때 ', '접촉기를 받았을 때'],
      ['「물리기」를 받았을 때 ', '물리기를 받았을 때'],
      ['「특수기」를 받았을 때 ', '특수기를 받았을 때']
    ]
  ],
  [
    '타이밍',
    [
      ['턴 개시 시 ', '턴 개시 시'],
      ['턴 종료 시 ', '턴 종료 시'],
      ['자신이 「변화기」를 내보냈을 때 ', '자신이 변화기를 내보냈을 때'],
      ['자신이 「전체기」를 내보냈을 때 ', '자신이 전체기를 내보냈을 때'],
      ['「소지품 : 나무열매」를 소모했을 때 ', '나무열매를 소모했을 때'],
      ['「폼체인지」했을 때 ', '폼체인지했을 때']
    ]
  ]
];
const PB_EFF = [
  [
    '위력',
    [
      ['boost', '타입 기술 강화', ({ ty, mul }) => `자신의 「${ty}」 기술의 대미지를 강화(${mul}배)한다.`, ['ty', 'mul']],
      ['boostm', '특정 기술 강화', ({ mv, mul }) => `자신의 기술 「${mv}」의 위력을 강화(${mul}배)한다.`, ['mv', 'mul']],
      ['boostc', '분류 기술 강화', ({ cat, mul }) => `자신의 「${cat}」의 대미지를 강화(${mul}배)한다.`, ['cat', 'mul']],
      ['boostn', '다음 기술 2배', () => `다음 기술의 위력을 2배로 만든다.`, []],
      ['nonstab', '타입 비일치 강화', ({ mul }) => `타입 비일치 기술의 대미지를 강화(${mul}배)한다.`, ['mul']],
      ['nonstabt', '타입 비일치 ○ 강화', ({ ty, mul }) => `자신의 타입 비일치 「${ty}」 기술의 위력을 강화(${mul}배)한다.`, ['ty', 'mul']],
      ['wideup', '전체기 강화', ({ mul }) => `자신의 「전체기」의 위력을 강화(${mul}배)한다.`, ['mul']]
    ]
  ],
  [
    '방어',
    [
      ['guard', '타입 피해 완화', ({ ty, mul }) => `「${ty}」 기술로 받을 대미지를 완화(${mul}배)한다.`, ['ty', 'mul']],
      ['guardc', '분류 피해 완화', ({ cat, mul }) => `「${cat}」로 받을 대미지를 완화(${mul}배)한다.`, ['cat', 'mul']],
      ['guardall', '모든 기술 피해 완화', ({ mul }) => `기술로 받을 대미지를 완화(${mul}배)한다.`, ['mul']],
      ['half', '타입 피해 반감', ({ ty }) => `「${ty}」 기술로 받을 대미지를 반감한다.`, ['ty']],
      ['null', '타입 무효화', ({ ty }) => `「${ty}」 기술을 무효화한다.`, ['ty']],
      ['nullc', '분류 무효화', ({ cat }) => `자신에 대한 「${cat}」를 무효화한다.`, ['cat']],
      ['endure', '빈사 방지', () => `기술 대미지로 「빈사」 상태가 되지 않는다.`, []],
      ['evade', '회피 강화', ({ mul, dur }) => `${dur}자신의 「회피」를 강화(${mul}배)한다.`, ['mul', 'dur']],
      ['critg', '급소 방호', ({ n, dur }) => `${dur}자신에 대한 기술이 급소에 맞기 어려워진다(C-${n}).`, ['n', 'dur']]
    ]
  ],
  [
    '능력치',
    [
      ['rank', '자신 능력 상승', ({ st, n }) => `자신의 「${st} : +${n}」한다.`, ['st', 'n']],
      ['rankally', '아군 능력 상승', ({ st, n }) => `아군의 「${st} : +${n}」한다.`, ['st', 'n']],
      ['rankd', '정면 능력 감소', ({ st, n }) => `「정면」의 「${st} : -${n}」한다.`, ['st', 'n']],
      ['rankall', '상대 전체 감소', ({ st, n }) => `상대 전체의 「${st} : -${n}」한다.`, ['st', 'n']],
      ['rankturn', '턴 종료 시까지 강화', ({ st, mul }) => `턴 종료 시까지 자신의 「${st}」을(를) 강화(${mul}배)한다.`, ['st', 'mul']],
      ['mult', '자신 능력 강화 (배율)', ({ st, mul, dur }) => `${dur}자신의 「${st}」을(를) 강화(${mul}배)한다.`, ['st', 'mul', 'dur']],
      ['multd', '정면 능력 저하 (배율)', ({ st, mul, dur }) => `${dur}「정면」의 「${st}」을(를) 저하(${mul}배)시킨다.`, ['st', 'mul', 'dur']],
      ['reset', '자신 능력 변화 초기화', () => `자신의 능력 변화를 원래대로 되돌린다.`, []],
      ['nodrop', '능력 감소 무시', ({ dur }) => `${dur}자신 이외에 의해 능력이 감소(저하)되지 않는다.`, ['dur']],
      ['ignoreup', '상대 능력 상승 무시', () => `자신의 기술이 상대의 능력 상승(강화)을 무시한다.`, []]
    ]
  ],
  [
    '급소·명중',
    [
      ['crit', '타입 기술 급소', ({ ty, n }) => `자신의 「${ty}」 기술이 급소에 맞기 쉬워진다(C+${n}).`, ['ty', 'n']],
      ['critm', '특정 기술 급소', ({ mv, n }) => `자신의 기술 「${mv}」이(가) 급소에 맞기 쉬워진다(C+${n}).`, ['mv', 'n']],
      ['nextcrit', '다음 기술 급소', ({ n }) => `다음 기술이 급소에 맞기 쉬워진다(C+${n}).`, ['n']],
      ['critall', '모든 기술 급소', ({ n }) => `자신의 기술이 급소에 맞기 쉬워진다(C+${n}).`, ['n']],
      ['sure', '타입 기술 필중', ({ ty }) => `자신의 「${ty}」 기술이 필중한다.`, ['ty']],
      ['surem', '특정 기술 필중', ({ mv }) => `자신의 기술 「${mv}」이(가) 필중한다.`, ['mv']],
      ['acc', '명중 강화', ({ mul, dur }) => `${dur}자신의 「명중」을 강화(${mul}배)한다.`, ['mul', 'dur']]
    ]
  ],
  [
    '상태 이상·변화',
    [
      [
        'status',
        '타입 기술에 상태 부여',
        ({ ty, pr, cond, dur }) => `자신의 「${ty}」 기술이 명중한 상대를 ${pr} ${dur}「${cond}」 상태로 만든다.`,
        ['ty', 'pr', 'cond', 'dur']
      ],
      [
        'statusm',
        '특정 기술에 상태 부여',
        ({ mv, pr, cond, dur }) => `자신의 기술 「${mv}」이(가) 명중한 상대를 ${pr} ${dur}「${cond}」 상태로 만든다.`,
        ['mv', 'pr', 'cond', 'dur']
      ],
      [
        'statusc',
        '접촉한 상대에게 상태',
        ({ pr, cond, dur }) => `자신에게 「접촉기」를 내보낸 상대를 ${pr} ${dur}「${cond}」 상태로 만든다.`,
        ['pr', 'cond', 'dur']
      ],
      ['statusself', '자신에게 상태 변화', ({ cond2, dur }) => `${dur}자신을 「${cond2}」 상태로 만든다.`, ['cond2', 'dur']],
      ['statusally', '아군에게 상태 변화', ({ cond2, dur }) => `${dur}아군을 「${cond2}」 상태로 만든다.`, ['cond2', 'dur']],
      ['statusd', '정면에게 상태 변화', ({ cond2, dur }) => `${dur}「정면」을 「${cond2}」 상태로 만든다.`, ['cond2', 'dur']],
      ['cure', '상태 이상 치유', () => `자신의 상태 이상을 치유한다.`, []],
      ['cureally', '아군 상태 이상 치유', () => `아군 전체의 상태 이상을 치유한다.`, []],
      ['immune', '상태 이상 면역', ({ cond, dur }) => `${dur}「${cond}」 상태가 되지 않는다.`, ['cond', 'dur']],
      ['immuneall', '모든 상태 이상 면역', ({ dur }) => `${dur}상태 이상이 되지 않는다.`, ['dur']]
    ]
  ],
  [
    '특성 변화',
    [
      ['abilself', '자신 특성 변경', ({ abn, dur }) => `${dur}자신을 「특성 : ${abn}」(으)로 변경한다.`, ['abn', 'dur']],
      ['abild', '정면 특성 변경', ({ abn, dur }) => `${dur}「정면」을 「특성 : ${abn}」(으)로 변경한다.`, ['abn', 'dur']],
      ['abilnull', '정면 특성 무효', ({ dur }) => `${dur}「정면」의 「특성」을 무효화한다.`, ['dur']],
      ['abilcopy', '정면 특성 복사', ({ dur }) => `${dur}자신을 「정면」과 같은 「특성」으로 변경한다.`, ['dur']]
    ]
  ],
  [
    'HP',
    [
      ['heal', 'HP 회복', ({ fr }) => `자신의 「HP」를 ${fr}만큼 회복한다.`, ['fr']],
      ['healally', '아군 HP 회복', ({ fr }) => `아군의 「HP」를 ${fr}만큼 회복시킨다.`, ['fr']],
      ['drain', '정면 HP 드레인', ({ fr }) => `「정면」의 「HP」를 ${fr}만큼 드레인한다.`, ['fr']],
      ['drainm', '특정 기술 드레인', ({ mv }) => `자신의 기술 「${mv}」에 입힌 대미지의 1/2만큼 「HP」를 회복하는 효과를 부여한다.`, ['mv']],
      ['dmg', '정면 비례 대미지', ({ fr }) => `「정면」에게 ${fr}의 비례 대미지를 입힌다.`, ['fr']],
      ['cost', 'HP 소비', ({ fr }) => `자신의 「HP」를 ${fr}만큼 소비한다.`, ['fr']],
      ['noind', '비례 대미지 면역', () => `비례 대미지를 받지 않는다.`, []]
    ]
  ],
  [
    '행동',
    [
      ['switch', '임의 교대', () => `임의 교대할 수 있다.`, []],
      ['switchend', '턴 종료 후 교대', () => `턴 종료 이후 아군과 임의 교대할 수 있다.`, []],
      ['move', '기술 내보내기', ({ mv }) => `기술 「${mv}」을(를) 내보낸다.`, ['mv']],
      ['extra', '추가 행동', () => `추가 행동을 얻는다.`, []],
      ['prio', '특정 기술 우선도', ({ mv, n }) => `자신의 기술 「${mv}」의 「우선도 : +${n}」한다.`, ['mv', 'n']],
      ['prioall', '모든 기술 우선도', ({ n }) => `자신의 기술에 「우선도 : +${n}」한다.`, ['n']],
      ['forceswitch', '정면 강제 교대', () => `「정면」을 강제 교대시킨다.`, []],
      ['uturn', '유턴 부여', ({ mv }) => `자신의 기술 「${mv}」에 「유턴」 효과를 부여한다.`, ['mv']],
      ['pursuit', '추격 부여', ({ mv }) => `자신의 기술 「${mv}」에 「따라가때리기」 효과를 부여한다.`, ['mv']],
      ['nopursuit', '추격 무시', () => `교대할 때 상대의 「따라가때리기」 효과를 무시한다.`, []]
    ]
  ],
  [
    '기술 보조',
    [
      ['range', '범위 확장', ({ mv }) => `자신의 기술 「${mv}」을(를) 「범위 : 상대 2체」로 만든다.`, ['mv']],
      ['pierce', '방어 관통', ({ mv }) => `자신의 기술 「${mv}」이(가) 상대의 「방어」 등의 기술을 관통한다.`, ['mv']],
      [
        'piercew',
        '방어 관통 (대미지 1/4배)',
        ({ mv }) => `자신의 기술 「${mv}」이(가) 상대의 「방어」 상태를 무시한다. 이때 기술의 대미지가 1/4배가 된다.`,
        ['mv']
      ],
      ['ignoretrait', '특성 무시', ({ mv }) => `자신의 기술 「${mv}」이(가) 상대의 「특성」을 무시한다.`, ['mv']],
      ['norecoil', '반동 무시', ({ mv }) => `자신의 기술 「${mv}」의 반동을 받지 않는다.`, ['mv']],
      ['nofail', '연속 제한 무시', ({ mv }) => `자신의 기술 「${mv}」의 연속 제한을 무시한다.`, ['mv']],
      ['typechg', '기술 타입 변경', ({ mv, ty, dur }) => `${dur}자신의 기술 「${mv}」을(를) 「타입 : ${ty}」(으)로 만든다.`, ['mv', 'ty', 'dur']],
      ['addtype', '자신 타입 추가', ({ ty, dur }) => `${dur}자신에게 「타입 : ${ty}」을(를) 추가한다.`, ['ty', 'dur']]
    ]
  ],
  [
    '필드 전개',
    [
      ['weather', '날씨 전개', ({ wt, dur }) => `${dur}필드의 상태를 「날씨 : ${wt}」(으)로 만든다.`, ['wt', 'dur']],
      ['field', '필드 전개', ({ fd, dur }) => `${dur}필드의 상태를 「필드 : ${fd}」(으)로 만든다.`, ['fd', 'dur']],
      ['room', '룸 전개', ({ rm, dur }) => `${dur}필드의 상태를 「룸 : ${rm}」(으)로 만든다.`, ['rm', 'dur']],
      ['hazard', '설치기 설치', ({ hz }) => `적진에 「${hz}」을(를) 설치한다.`, ['hz']],
      ['nohazard', '설치물 무시', ({ dur }) => `${dur}자진의 「설치물」의 영향을 받지 않는다.`, ['dur']],
      ['clearobj', '설치기 제거', () => `자진의 「설치기」를 제거한다.`, []],
      ['wall', '장벽 전개', ({ wl, dur }) => `${dur}자진에 「${wl}」을(를) 전개한다.`, ['wl', 'dur']]
    ]
  ],
  [
    '기타',
    [
      ['dexblock', '데이터 해석 차단', () => `자신에 대한 데이터 해석을 차단한다.`, []],
      ['float', '하늘 위', ({ dur }) => `${dur}하늘 위에 떠오른다.`, ['dur']],
      ['basest', '종족치 상승', ({ st }) => `「${st}」의 종족치를 1랭크 상승시킨다.`, ['st']],
      ['role', '역할 취급', ({ rl }) => `이 포텐셜을 『${rl}』(으)로 취급한다.`, ['rl']],
      ['itemkeep', '소지품 보호', () => `「소지품」을 빼앗기거나 파괴되지 않는다.`, []],
      ['custom', '직접 입력', ({ txt }) => txt, ['txt']]
    ]
  ]
];
const PB_FLAT = PB_EFF.flatMap(g => g[1]);
const PB_STATUS = ['화상', '마비', '독', '맹독', '잠듦', '얼음', '혼란', '풀죽음', '조이기', '씨뿌리기', '도발', '앙코르', '회복봉인'];
const PB_STATUS2 = [
  '가열',
  '냉각',
  '충전',
  '집중',
  '대타출동',
  '아쿠아링',
  '뿌리박기',
  '날따름',
  '길동무',
  '회복봉인',
  '도발',
  '앙코르',
  '혼란',
  '풀죽음'
];
const PB_PR = ['반드시', '높은 확률로', '중확률로', '저확률로', '드물게', '1할로', '3할로', '5할로'];
const PB_DEF = {
  ty: '',
  mv: '',
  mul: '1.2',
  cat: '물리기',
  st: '공격',
  n: '1',
  pr: '드물게',
  cond: '화상',
  cond2: '가열',
  fr: '1/8',
  wt: '맑음',
  fd: '그래스필드',
  rm: '트릭룸',
  wl: '리플렉터',
  rl: '어태커',
  hz: '스텔스록',
  dur: '',
  abn: '',
  txt: ''
};
const PB_DUR = [
  ['', '무제한'],
  ['턴 종료 시까지 ', '턴 종료 시까지'],
  ['2턴 동안 ', '2턴 동안'],
  ['3턴 동안 ', '3턴 동안'],
  ['5턴 동안 ', '5턴 동안']
];
const PB_DURV = { '': 1, '턴 종료 시까지 ': 0.5, '2턴 동안 ': 0.7, '3턴 동안 ': 0.8, '5턴 동안 ': 0.9 };
const PB_ST2V = {
  가열: 4,
  냉각: 3.5,
  충전: 3.5,
  집중: 3,
  대타출동: 3.5,
  아쿠아링: 2.5,
  뿌리박기: 2.5,
  날따름: 2,
  길동무: 3,
  회복봉인: 3,
  도발: 3,
  앙코르: 3,
  혼란: 3.5,
  풀죽음: 5
};
const PB_STV = { 풀죽음: 2, 잠듦: 1.5, 얼음: 1.5, 혼란: 0.5, 맹독: 0.5, 조이기: 0.5, 씨뿌리기: 0.5, 도발: 1, 앙코르: 1, 회복봉인: 1 };

function jo(s) {
  const bt = c => {
    const k = c.charCodeAt(0) - 0xac00;
    return k >= 0 && k < 11172 ? k % 28 : /[0-9]/.test(c) ? ([0, 1, 3, 6, 7, 8].includes(+c) ? 1 : 0) : /[A-Za-z]/.test(c) ? 0 : -1;
  };
  return String(s || '').replace(/([^\s])([」』])(이\(가\)|을\(를\)|과\(와\)|은\(는\)|\(으\)로)/g, (m, c, q, j) => {
    const b = bt(c);
    if (b < 0) return m;
    const has = b > 0;
    const r = {
      '이(가)': has ? '이' : '가',
      '을(를)': has ? '을' : '를',
      '과(와)': has ? '과' : '와',
      '은(는)': has ? '은' : '는',
      '(으)로': has && b !== 8 ? '으로' : '로'
    }[j];
    return c + q + r;
  });
}
/* ===== 추천 · 밸류 수지 (효과값 − 조건값 ≤ 예산) ===== */
const PR_HIDDEN = true; /* 추천·수지 계산 보류 · false로 바꾸면 ✨ 추천 버튼, 「← 추천으로」, 제작기의 수지 표시가 다시 나온다 */
const PR_BUDGET = { race: 1.2, excl: 3.0 }; /* 종족 포텐셜은 「델타 포스」(상시 비자속 1.5배)를 2.0으로 보고 그 이하만 허용 */
const PR_PRV = { '반드시': 5, '높은 확률로': 4, '5할로': 3.5, '중확률로': 3, '3할로': 2.5, '저확률로': 2, '1할로': 1.5, '드물게': 1.5 };
const PR_FRV = { '1/16': 1.5, '1/8': 2.5, '1/6': 3, '1/4': 3.5, '1/3': 4, '1/2': 5, '모두': 6 };
const PR_HZV = { '스텔스록': 5, '독압정': 4, '압정뿌리기': 3.5, '끈적끈적네트': 3.5 };
function prEffVal(eff, P) {
  const n = +P.n || 1,
    mul = +P.mul || 1;
  const D = PB_DURV[P.dur || ''] || 1;
  switch (eff) {
    case 'move':
      return 6;
    case 'extra':
      return 6;
    case 'rank':
      return n * 4.5;
    case 'rankally':
      return n * 5;
    case 'rankd':
      return n * 4;
    case 'rankall':
      return n * 5;
    case 'mult':
      return (mul >= 1.5 ? 3.5 : mul >= 1.33 ? 2.5 : 1.5) * D;
    case 'multd':
      return 3 * D;
    case 'rankturn':
      return mul >= 1.5 ? 2.5 : 1.2;
    case 'abilself':
      return 3 * D;
    case 'abild':
      return 4 * D;
    case 'abilnull':
      return 3.5 * D;
    case 'abilcopy':
      return 3 * D;
    case 'statusally':
      return ((PB_ST2V[P.cond2] || 2.5) + 0.5) * D;
    case 'statusd':
      return ((PB_ST2V[P.cond2] || 2.5) + 0.5) * D;
    case 'reset':
      return 2;
    case 'nodrop':
      return 2.5 * D;
    case 'ignoreup':
      return 2.5;
    case 'nextcrit':
      return n * 1.5;
    case 'crit':
      return n * 2.5;
    case 'critm':
      return n * 2;
    case 'critall':
      return n * 3;
    case 'sure':
      return 3;
    case 'surem':
      return 2;
    case 'acc':
      return 1.5 * D;
    case 'status':
      return ((PR_PRV[P.pr] || 3) + (PB_STV[P.cond] || 0)) * D;
    case 'statusm':
      return ((PR_PRV[P.pr] || 3) - 0.5 + (PB_STV[P.cond] || 0)) * D;
    case 'statusc':
      return ((PR_PRV[P.pr] || 3) + (PB_STV[P.cond] || 0)) * D;
    case 'statusself':
      return (PB_ST2V[P.cond2] || 2.5) * D;
    case 'cure':
      return 1.5;
    case 'cureally':
      return 4;
    case 'immune':
      return 1.5 * D;
    case 'immuneall':
      return 3.5 * D;
    case 'heal':
      return PR_FRV[P.fr] || 3;
    case 'healally':
      return (PR_FRV[P.fr] || 3) + 0.5;
    case 'drain':
      return PR_FRV[P.fr] || 3;
    case 'drainm':
      return 2.5;
    case 'dmg':
      return 2.5;
    case 'noind':
      return 1.5;
    case 'cost':
      return 0;
    case 'switch':
      return 3;
    case 'switchend':
      return 2.5;
    case 'forceswitch':
      return 4;
    case 'prio':
      return n * 4;
    case 'prioall':
      return n * 5;
    case 'pursuit':
      return 3.5;
    case 'nopursuit':
      return 1.5;
    case 'uturn':
      return 3.5;
    case 'range':
      return 3;
    case 'pierce':
      return 5;
    case 'piercew':
      return 2.5;
    case 'ignoretrait':
      return 2.5;
    case 'norecoil':
      return 1.5;
    case 'nofail':
      return 1.5;
    case 'typechg':
      return 2 * D;
    case 'addtype':
      return 3 * D;
    case 'weather':
      return 3.5 * D;
    case 'field':
      return 3.5 * D;
    case 'room':
      return 3.5 * D;
    case 'clearobj':
      return 2;
    case 'wall':
      return 4 * D;
    case 'hazard':
      return PR_HZV[P.hz] || 4;
    case 'nohazard':
      return 2 * D;
    case 'dexblock':
      return 1;
    case 'float':
      return 2 * D;
    case 'role':
      return 2;
    case 'itemkeep':
      return 1.5;
    case 'basest':
      return 3.5;
    case 'nonstab':
      return mul >= 1.5 ? 2 : 1.2;
    case 'nonstabt':
      return mul > 1.5 ? 2 : 1.2;
    case 'endure':
      return 3;
    case 'evade':
      return 3 * D;
    case 'critg':
      return n * 1 * D;
    case 'boost':
    case 'boostm':
    case 'boostc':
    case 'boostn':
    case 'wideup':
      return mul >= 1.5 ? 4 : 3;
    case 'guard':
    case 'guardc':
    case 'guardall':
      return 3;
    case 'half':
      return 3.5;
    case 'null':
    case 'nullc':
      return 5;
    default:
      return 3;
  }
}
const PR_TAGV = {
  '1/시': 1,
  '2/시': 0.6,
  '3/시': 0.4,
  'N/시': 0.3,
  '자동': 0,
  '선행': 0,
  '사전': 0,
  '임의': -0.5,
  '강제': 0,
  '방호': 0,
  '방호 (조건)': 0,
  '수세': 1,
  '공세': 1,
  '동조': 1.5,
  '동조 (아군)': 1.2,
  '동조 (상대)': 0.5,
  '등장': 0.4,
  '등장 (통상 교대)': 0.7,
  '등장 (임의 교대)': 1,
  '등장 (죽어내밀기)': 0.7,
  '등장 (상대)': 0.5,
  '퇴장': 0.8,
  '퇴장 (통상 교대)': 0.8,
  '퇴장 (임의 교대)': 1.2,
  '퇴장 (강제 교대)': 1.5,
  '퇴장 (빈사)': 1.5,
  '지연 (2턴)': 1,
  '지연 (3턴)': 1.5,
  '지연 (아군, 2턴)': 1,
  '지원': 0,
  '지원 (빈사)': 0,
  '지원 (상위)': 0,
  '함성': 1.8,
  '유일': 0.2,
  '소진': 0.3,
  '탈진': 0.6,
  '보급': 0.9,
  '공유': 0.3,
  '야생': 0
};
const PR_CONDV = [
  [/「HP : 가득」/, 1],
  [/3\/4 이상/, 0.5],
  [/1\/2 이하/, 1],
  [/1\/3 이하/, 1.5],
  [/1\/4 이하/, 2],
  [/「HP : 1」/, 3],
  [/「날씨 : [^」]+」일 때/, 1],
  [/「날씨」가 있을 때/, 0.5],
  [/「날씨」가 없을 때/, 0.3],
  [/「필드 : [^」]+」일 때/, 1.2],
  [/「룸 : [^」]+」일 때/, 1.5],
  [/중력/, 2],
  [/^상태 이상일 때/, 1.5],
  [/「(화상|독|마비|잠듦|혼란|얼음)」[^일]*상태일 때/, 1.8],
  [/능력이 상승해/, 0.8],
  [/능력이 감소해/, 1],
  [/「소지품 : -」/, 1.5],
  [/하늘 위/, 1],
  [/「정면」이 상태 이상/, 1.2],
  [/「정면」의 능력이 상승/, 1],
  [/「빈사」 상태인 아군/, 1],
  [/아군이 「HP/, 1],
  [/같은 『역할』/, 1.5],
  [/적진에 「타입/, 1.2],
  [/상대가 「전체기」/, 1.5],
  [/상대가 「변화기」/, 1.2],
  [/상대가 교대했을 때/, 1.5],
  [/먼저 행동했을 때/, 0.5],
  [/늦게 행동했을 때/, 0.5],
  [/급소에 맞았을 때/, 2],
  [/명중하지 않았을 때/, 2],
  [/2배~8배/, 1.5],
  [/1\/2배 이하/, 1.5],
  [/「접촉기」를 받았을 때/, 1],
  [/「(물리기|특수기)」를 받았을 때/, 0.7],
  [/턴 개시 시/, 0],
  [/턴 종료 시/, 0],
  [/「변화기」를 내보냈을 때/, 0.7],
  [/「전체기」를 내보냈을 때/, 0.7],
  [/나무열매」를 소모/, 1.5],
  [/「폼체인지」/, 2],
  [/상대의 공격을 받았을 때/, 0.5],
  [/「스피드」가 높을 때/, 0.5],
  [/기술이 명중했을 때/, 0.5]
];
function prTagVal(tag) {
  const t = tag.trim();
  if (PR_TAGV[t] != null) return PR_TAGV[t];
  const m = t.match(/^중첩 \((\d+)회\)$/);
  if (m) return 0;
  const b = t.replace(/\s*\(.*$/, '');
  return PR_TAGV[b] != null ? PR_TAGV[b] : 0;
}
function prStackN(tags) {
  for (const t of tags) {
    const m = t.match(/^중첩 \((\d+)회\)$/);
    if (m) return +m[1];
  }
  return 1;
}
function prBalance(lines, ctx) {
  let ev = 0;
  const credits = [];
  const seenTags = new Set();
  let cost = 0;
  for (const ln of lines) {
    const P = Object.assign({}, PB_DEF, ln.pr);
    const tags = (String(ln.trig || '').match(/【((?:[^【】]|【[^【】]*】)*)】/g) || []).map(x => x.slice(1, -1));
    const n = prStackN(tags);
    let v = prEffVal(ln.eff, P) * n;
    if (ln.eff === 'cost') cost += (PR_FRV[P.fr] || 3) * 0.8;
    else ev += v;
    for (const t of tags) {
      const k = t.trim();
      if (seenTags.has(k)) continue;
      seenTags.add(k);
      const tv = prTagVal(t);
      if (tv) credits.push(tv);
    }
    const c = String(ln.cond || '');
    for (const [re, val] of PR_CONDV)
      if (re.test(c)) {
        let add = val;
        if (ctx && /「날씨 : [^」]+」일 때/.test(c) && ctx.abWt && c.includes(ctx.abWt)) add = 0.7;
        if (ctx && /「필드 : [^」]+」일 때/.test(c) && ctx.abFd && c.includes(ctx.abFd)) add = 0.8;
        if (add) credits.push(add);
      }
  }
  /* 조건을 여러 개 섞어도 수지가 무한정 오르지 않게: 가장 센 조건만 온전히, 다음은 절반, 그다음은 1/4… */
  credits.sort((a, b) => b - a);
  let cc = cost;
  credits.forEach((v, i) => {
    cc += v * Math.pow(0.5, i);
  });
  return { ev: +ev.toFixed(1), cc: +cc.toFixed(1), net: +(ev - cc).toFixed(1), n: credits.length };
}
function prBalanceHTML(b, budget) {
  const ok = b.net <= budget;
  return `<span class="${ok ? 'okc' : 'warn'}" title="효과값 − 조건값 ≤ 예산 ${budget}">수지 ${b.ev} − ${b.cc} = ${b.net}</span>`;
}

/* ===== 추천 (포켓몬 데이터에서 새로 짜기 · 계통별 · 수지 검사) ===== */
function prBuildText(lines) {
  return jo(
    lines
      .map((ln, i) => {
        const E = PB_FLAT.find(e => e[0] === ln.eff);
        const P = Object.assign({}, PB_DEF, ln.pr);
        const body = E[2](P);
        return (lines.length > 1 ? '①②③④⑤'[i] : '') + (ln.trig ? ln.trig + '/' : '') + (ln.cond || '') + body;
      })
      .join('\n')
  );
}
const PR_FAM = [
  '등장',
  '퇴장',
  '함성',
  '지연',
  '교대·바운스',
  '날씨·필드',
  '상태 이상 연계',
  '상태 변화',
  '특성 변화',
  'HP 조건',
  '급소·명중',
  '행동 순서',
  '기술 보조',
  '설치·장벽',
  '동조·역할',
  '소지품',
  '비자속 강화',
  '종족·올드'
];
const PR_TY_WT = {
  불꽃: '맑음',
  물: '비',
  바위: '모래바람',
  땅: '모래바람',
  강철: '모래바람',
  얼음: '눈',
  고스트: '짙은안개',
  악: '밤',
  에스퍼: '별하늘',
  비행: '별하늘',
  드래곤: '맑음',
  풀: '맑음',
  전기: '비',
  벌레: '맑음'
};
const PR_TY_FD = {
  풀: '그래스필드',
  전기: '일렉트릭필드',
  페어리: '미스트필드',
  에스퍼: '사이코필드',
  드래곤: '미스트필드',
  독: '미스트필드',
  격투: '사이코필드',
  노말: '그래스필드'
};
const PR_TY_ST = {
  불꽃: '화상',
  물: '혼란',
  전기: '마비',
  풀: '씨뿌리기',
  얼음: '얼음',
  독: '독',
  격투: '풀죽음',
  비행: '풀죽음',
  에스퍼: '혼란',
  페어리: '잠듦',
  땅: '풀죽음',
  바위: '풀죽음',
  고스트: '혼란',
  악: '풀죽음',
  벌레: '독',
  강철: '풀죽음',
  드래곤: '풀죽음',
  노말: '마비'
};
const PR_TY_HZ = {
  바위: '스텔스록',
  땅: '압정뿌리기',
  강철: '압정뿌리기',
  독: '독압정',
  벌레: '끈적끈적네트',
  고스트: '스텔스록',
  악: '압정뿌리기',
  풀: '끈적끈적네트'
};
function prGenerate(C, excl) {
  const out = [];
  const budget = excl ? PR_BUDGET.excl : PR_BUDGET.race;
  const ab = C.abilEff;
  const abWt = (ab.match(/「날씨 : ([^」]+)」/) || [])[1];
  const abFd = (ab.match(/「필드 : ([^」]+)」/) || [])[1];
  const abSt = (ab.match(/「(화상|마비|독|맹독|잠듦|얼음|혼란)」/) || [])[1];
  /* 같은 아이디어를 조건이 약한 순으로 여러 안 적어 두고, 수지가 예산 안에 드는 첫 안을 고른다 */
  const add = (fam, title, why, variants, score) => {
    for (const lines of variants) {
      const b = prBalance(lines, { abWt, abFd });
      if (b.net > budget) continue;
      const txt = tagFix(prBuildText(lines));
      if (banHits(txt).length) continue;
      if (out.some(o => o.txt === txt)) return;
      out.push({ fam, title, why, lines, txt, bal: b, score: score || 5, kind: excl ? '전용' : '05. 속별' });
      return;
    }
  };
  const R = C.roles.join(',');
  const atkRole = /어태커|어쌔신|킬러|퀄러|디스럽터|타이트엔드/.test(R),
    defRole = /블로커|바운서|타이트엔드/.test(R),
    spdRole = /러너|닌자/.test(R),
    supRole = /어시스트|옵저버|커맨더|서포터|클레릭/.test(R),
    aceRole = /에이스/.test(R),
    noRole = !R;
  const st = C.stats;
  const isPhys = st.atk >= st.spa;
  const atkSt = isPhys ? '공격' : '특공';
  const defSt = st.def >= st.spd ? '방어' : '특방';
  const upSt = defRole ? defSt : atkSt;
  const fast = st.spe >= 13,
    slow = st.spe <= 9,
    bulky = st.hp >= 13 || st.def >= 13 || st.spd >= 13,
    frail = st.hp <= 8 && st.def <= 8 && st.spd <= 8;
  const atkMoves = C.moves.filter(m => m.pow > 0);
  const sig = atkMoves.slice().sort((a, b) => b.pow - a.pow)[0];
  const stMoves = C.moves.filter(m => m.cat === '변화');
  const stMove = stMoves[0];
  const offTypes = [...C.mtypes].filter(x => x && !C.types.includes(x));
  const offType = offTypes[0];
  const prioMove = atkMoves.find(m => m.prio > 0);
  const touchMove = atkMoves.find(m => m.touch);
  const nm = C.name;
  const t1 = C.types[0] || '';
  const t2 = C.types[1] || '';
  const stabTy = C.types.find(x => atkMoves.some(m => m.ty === x)) || t1;
  const wt = abWt || PR_TY_WT[t1] || PR_TY_WT[t2];
  const fd = abFd || PR_TY_FD[t1] || PR_TY_FD[t2];
  const cm = abSt || PR_TY_ST[t1] || PR_TY_ST[t2] || '풀죽음';
  const hz = PR_TY_HZ[t1] || PR_TY_HZ[t2];
  const ONE = excl ? '【1/시】【선행】' : '【1/시】【사전】';
  const L = (trig, cond, eff, pr) => ({ trig, cond, eff, pr: pr || {} });
  /* 1. 등장 */
  if (stMove && excl)
    add(
      '등장',
      `${stMove.n} 선수`,
      `전용 한정 · 등장 시 「${stMove.n}」 무료 (종족 칸에는 과한 밸류라 제외)`,
      [[L('【1/시】【선행】【등장 (죽어내밀기)】', '', 'move', { mv: stMove.n })]],
      7
    );
  if (spdRole || aceRole)
    add(
      '등장',
      `가속 등장`,
      `${spdRole ? '러너' : '에이스'} → 죽어내밀기로 나온 턴만 스피드 강화`,
      [[L('【등장 (죽어내밀기)】', '', 'mult', { st: '스피드', mul: '1.5', dur: '턴 종료 시까지 ' })]],
      6
    );
  if (defRole)
    add(
      '등장',
      `장갑 전개`,
      `블로커 → 통상 교대로 나온 턴만 ${defSt} 강화 (장갑형, 1.2배)`,
      [[L('【방호】【등장 (통상 교대)】', '', 'mult', { st: '방어/특방', mul: '1.2', dur: '턴 종료 시까지 ' })]],
      6
    );
  if (aceRole || atkRole)
    add(
      '등장',
      `기세 등장`,
      `${aceRole ? '에이스' : '어태커 계열'} → 죽어내밀기로 나오면 다음 기술 급소 C+1`,
      [[L('【등장 (죽어내밀기)】', '', 'nextcrit', { n: '1' })]],
      6
    );
  if (C.eggs.includes('괴수') || C.eggs.includes('드래곤'))
    add(
      '등장',
      `위압의 ${nm}`,
      `「알그룹 : ${C.eggs.includes('괴수') ? '괴수' : '드래곤'}」 → 등장한 턴 상대 정면 스피드 -1 (1번)`,
      [
        [L('【1/시】【자동】【등장 (통상 교대)】', '', 'rankd', { st: '스피드', n: '1' })],
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '「HP : 가득」일 때 ', 'rankd', { st: '스피드', n: '1' })],
        [L('【1/시】【자동】【동조】', '', 'rankd', { st: '스피드', n: '1' })]
      ],
      4
    );
  /* 2. 퇴장 */
  if (supRole || noRole || bulky)
    add(
      '퇴장',
      `헌신의 ${nm}`,
      `교대로 물러날 때 아군 회복 (특상 상어 지느러미형)`,
      [
        [L('【퇴장 (통상 교대)】', '', 'healally', { fr: '1/8' })],
        [L('【1/시】【퇴장 (통상 교대)】', '', 'healally', { fr: '1/8' })],
        [L('【1/시】【퇴장 (통상 교대)】', '', 'healally', { fr: '1/16' })]
      ],
      supRole ? 8 : 5
    );
  if (supRole || spdRole)
    add(
      '퇴장',
      `바통 ${nm}`,
      `물러나면서 아군에게 ${spdRole ? '스피드' : atkSt} +1 (KMF형) · 예산에 안 들면 「집중」 전달`,
      [
        [L('【1/시】【퇴장 (빈사)】', '', 'rankally', { st: spdRole ? '스피드' : atkSt, n: '1' })],
        [L('【1/시】【퇴장 (빈사)】', '', 'statusally', { cond2: '집중', dur: '턴 종료 시까지 ' })],
        [L('【1/시】【퇴장 (통상 교대)】', '', 'statusally', { cond2: '집중', dur: '턴 종료 시까지 ' })]
      ],
      6
    );
  add(
    '퇴장',
    `유지의 ${nm}`,
    `빈사로 쓰러질 때 다음 아군 치유 (사제형)`,
    [
      [L('【퇴장 (빈사)】', '', 'cureally')],
      [L('【1/시】【퇴장 (빈사)】', '', 'cureally')],
      [L('【1/시】【퇴장 (빈사)】', '', 'healally', { fr: '1/8' })]
    ],
    bulky ? 5 : 4
  );
  if (hz)
    add(
      '퇴장',
      `${hz} 남기기`,
      `「${t1}」 계열 → 쓰러질 때 적진에 「${hz}」 · 설치기는 강해서 빈사 조건`,
      [[L('【1/시】【퇴장 (빈사)】', '', 'hazard', { hz })], [L('【1/시】【퇴장 (빈사)】', '「빈사」 상태인 아군이 있을 때 ', 'hazard', { hz })]],
      6
    );
  /* 3. 함성 */
  if (atkRole || aceRole || noRole)
    add(
      '함성',
      `개가의 ${nm}`,
      `쓰러뜨리면 회복 → 연전형`,
      [
        [L('【함성】', '「HP : 1/2 이하」일 때 ', 'heal', { fr: '1/3' })],
        [L('【함성】', '', 'heal', { fr: '1/4' })],
        [L('【함성】', '', 'heal', { fr: '1/8' })]
      ],
      7
    );
  if (C.eggs.includes('인간형'))
    add('함성', `게릴라 ${nm}`, `「알그룹 : 인간형」 → 쓰러뜨리면 임의 교대 (게릴라형)`, [[L('【1/시】【함성】', '', 'switch')]], 8);
  if (C.types.includes('불꽃'))
    add('함성', `재점화`, `불꽃 타입 → 쓰러뜨리면 「가열」`, [[L('【함성】【탈진】', '', 'statusself', { cond2: '가열' })]], 7);
  if (C.types.includes('물') || C.types.includes('얼음'))
    add('함성', `냉각 ${nm}`, `물·얼음 타입 → 쓰러뜨리면 「냉각」`, [[L('【함성】【탈진】', '', 'statusself', { cond2: '냉각' })]], 6);
  if (C.types.includes('전기'))
    add('함성', `충전 ${nm}`, `전기 타입 → 쓰러뜨리면 「충전」`, [[L('【함성】【탈진】', '', 'statusself', { cond2: '충전' })]], 6);
  if (aceRole || spdRole)
    add(
      '함성',
      `가속 함성`,
      `${aceRole ? '에이스' : '러너'} → 쓰러뜨렸을 때 스피드 +1`,
      [
        [L('【함성】', '', 'rank', { st: '스피드', n: '1' })],
        [L('【1/시】【함성】', '', 'rank', { st: '스피드', n: '1' })],
        [L('【1/시】【함성】', '「HP : 1/4 이하」일 때 ', 'rank', { st: '스피드', n: '1' })],
        [L('【함성】', '', 'mult', { st: '스피드', mul: '1.33', dur: '2턴 동안 ' })]
      ],
      6
    );
  if (frail || atkRole)
    add(
      '함성',
      `기세의 ${nm}`,
      `쓰러뜨리면 ${upSt} +1`,
      [
        [L('【함성】', '', 'rank', { st: upSt, n: '1' })],
        [L('【1/시】【함성】', '', 'rank', { st: upSt, n: '1' })],
        [L('【1/시】【함성】', '「HP : 1/4 이하」일 때 ', 'rank', { st: upSt, n: '1' })],
        [L('【함성】', '', 'mult', { st: upSt, mul: '1.33', dur: '2턴 동안 ' })]
      ],
      5
    );
  if (hz) add('함성', `${hz} 개선`, `「${t1}」 계열 → 쓰러뜨리면 1번 「${hz}」 설치`, [[L('【1/시】【함성】', '', 'hazard', { hz })]], 5);
  if (supRole) add('함성', `개선의 ${nm}`, `서포터 → 쓰러뜨리면 아군 전체 치유`, [[L('【함성】', '', 'cureally')]], 5);
  /* 4. 지연 */
  if (C.eggs.includes('비행') || C.types.includes('비행'))
    add(
      '지연',
      `선회 ${nm}`,
      `비행 계열 → 2턴째부터 턴 종료 후 교대 (링크형)`,
      [[L('【1/시】【지연 (2턴)】', '', 'switchend')], [L('【1/시】【지연 (3턴)】', '', 'switchend')]],
      7
    );
  if (bulky || defRole)
    add(
      '지연',
      `농성의 ${nm}`,
      `오래 버티는 종족치 → 2턴째부터 턴 종료 시 1/16 회복`,
      [[L('【지연 (2턴)】', '턴 종료 시 ', 'heal', { fr: '1/16' })]],
      6
    );
  if (slow)
    add(
      '지연',
      `예열의 ${nm}`,
      `느린 종족치 → 3턴째에 ${upSt} +1 (중검형)`,
      [
        [L('【지연 (3턴)】', '', 'rank', { st: upSt, n: '1' })],
        [L('【지연 (3턴)】', '「HP : 1/2 이하」일 때 ', 'rank', { st: upSt, n: '1' })],
        [L('【1/시】【지연 (3턴)】', '「HP : 1/2 이하」일 때 ', 'rank', { st: upSt, n: '1' })]
      ],
      6
    );
  if (wt)
    add(
      '지연',
      `${wt} 부르기`,
      `「${t1}」 계열 → 2턴째에 「날씨 : ${wt}」 전개 (1번 · 2턴)`,
      [
        [L('【지연 (2턴)】【보급】', '「날씨」가 없을 때 ', 'weather', { wt, dur: '2턴 동안 ' })],
        [L('【1/시】【지연 (2턴)】', '「날씨」가 없을 때 ', 'weather', { wt, dur: '턴 종료 시까지 ' })]
      ],
      5
    );
  /* 5. 교대·바운스 */
  if (defRole || bulky)
    add(
      '교대·바운스',
      `바운스 ${nm}`,
      `공격을 받아낸 뒤 임의 교대 (바운스형)`,
      [
        [L('【1/시】【수세】', '상대의 공격을 받았을 때 ', 'switch')],
        [L('【1/시】【수세】', '「HP : 1/2 이하」일 때 상대의 공격을 받았을 때 ', 'switch')]
      ],
      defRole ? 8 : 5
    );
  if (sig && (atkRole || spdRole || noRole))
    add(
      '교대·바운스',
      `${sig.n} 유턴`,
      `「${sig.n}」에 유턴 효과 → 치고 빠지기 (게릴라형)`,
      [
        [L(ONE, '', 'uturn', { mv: sig.n })],
        [L(ONE, '「HP : 1/2 이하」일 때 ', 'uturn', { mv: sig.n })],
        [L(ONE, '「HP : 1/4 이하」일 때 ', 'uturn', { mv: sig.n })]
      ],
      7
    );
  if (sig)
    add(
      '교대·바운스',
      `${sig.n} 추격`,
      `상대의 교대를 노린다 → 「${sig.n}」에 따라가때리기 (카운터형)`,
      [
        [L(ONE, '', 'pursuit', { mv: sig.n })],
        [L(ONE, '「HP : 1/2 이하」일 때 ', 'pursuit', { mv: sig.n })],
        [L(ONE, '「HP : 1/4 이하」일 때 ', 'pursuit', { mv: sig.n })]
      ],
      atkRole ? 7 : 5
    );
  if (spdRole || fast)
    add('교대·바운스', `이탈의 ${nm}`, `빠름 → 상대가 교대했을 때 턴 종료 후 교대`, [[L('【1/시】', '상대가 교대했을 때 ', 'switchend')]], 5);
  if (C.types.includes('에스퍼') || C.types.includes('고스트'))
    add(
      '교대·바운스',
      `전이의 ${nm}`,
      `${C.types.includes('에스퍼') ? '에스퍼' : '고스트'} 타입 → 등장한 턴 종료 후 교대 (링크형)`,
      [[L('【1/시】【등장】', '', 'switchend')]],
      6
    );
  /* 6. 날씨·필드 */
  if (wt) {
    add(
      '날씨·필드',
      `${wt} 적응`,
      `${abWt ? `특성 「${C.ability}」` : `「${t1}」 타입`} → 「날씨 : ${wt}」일 때 턴 종료 시 회복`,
      [[L('', `「날씨 : ${wt}」일 때 턴 종료 시 `, 'heal', { fr: '1/8' })], [L('', `「날씨 : ${wt}」일 때 턴 종료 시 `, 'heal', { fr: '1/16' })]],
      abWt ? 9 : 6
    );
    add(
      '날씨·필드',
      `${wt} 개막`,
      `등장하면 1번 「날씨 : ${wt}」 전개 (2턴 · 특성 없이도 날씨 파티)`,
      [
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '「날씨」가 없을 때 ', 'weather', { wt, dur: '2턴 동안 ' })],
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '「날씨」가 없을 때 ', 'weather', { wt, dur: '턴 종료 시까지 ' })]
      ],
      abWt ? 7 : 5
    );
    if (atkRole || aceRole)
      add('날씨·필드', `${wt} 질주`, `「날씨 : ${wt}」일 때 다음 기술 급소 C+1`, [[L('', `「날씨 : ${wt}」일 때 `, 'nextcrit', { n: '1' })]], 5);
  }
  if (fd) {
    add(
      '날씨·필드',
      `${fd} 적응`,
      `${abFd ? `특성 「${C.ability}」` : `「${t1}」 타입`} → 「필드 : ${fd}」일 때 상태 이상 면역`,
      [[L('', `「필드 : ${fd}」일 때 `, 'immuneall')], [L('', `「필드 : ${fd}」일 때 `, 'immune', { cond: cm })]],
      abFd ? 8 : 5
    );
    add(
      '날씨·필드',
      `${fd} 개막`,
      `등장하면 1번 「필드 : ${fd}」 전개 (2턴)`,
      [
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '', 'field', { fd, dur: '2턴 동안 ' })],
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '', 'field', { fd, dur: '턴 종료 시까지 ' })]
      ],
      abFd ? 7 : 5
    );
  }
  if (slow)
    add('날씨·필드', `트릭룸 적응`, `느린 종족치 → 「룸 : 트릭룸」일 때 급소 C+1`, [[L('', '「룸 : 트릭룸」일 때 ', 'nextcrit', { n: '1' })]], 6);
  if (C.types.includes('비행') || C.abilEff.includes('부유'))
    add(
      '날씨·필드',
      `난기류 타기`,
      `비행 계열 → 「날씨 : 난기류」일 때 스피드 강화`,
      [
        [L('', '「날씨 : 난기류」일 때 ', 'mult', { st: '스피드', mul: '1.5' })],
        [L('', '「날씨 : 난기류」일 때 ', 'mult', { st: '스피드', mul: '1.2' })]
      ],
      5
    );
  /* 7. 상태 이상 연계 */
  if (sig && cm)
    add(
      '상태 이상 연계',
      `${stabTy}의 여운`,
      `「${stabTy}」 기술 명중 시 2턴 동안 「${cm}」 (익스펜션형 · DB와 같은 지속)`,
      [
        [L('', '', 'status', { ty: stabTy, pr: '저확률로', cond: cm, dur: '2턴 동안 ' })],
        [L('', '', 'status', { ty: stabTy, pr: '드물게', cond: cm, dur: '2턴 동안 ' })]
      ],
      6
    );
  if (defRole || bulky)
    add(
      '상태 이상 연계',
      `가시의 ${nm}`,
      `접촉기를 받으면 2턴 동안 「${cm}」`,
      [
        [L('【방호】', '', 'statusc', { pr: '저확률로', cond: cm, dur: '2턴 동안 ' })],
        [L('【방호】', '', 'statusc', { pr: '드물게', cond: cm, dur: '2턴 동안 ' })]
      ],
      defRole ? 8 : 5
    );
  if (atkRole || aceRole || noRole)
    add(
      '상태 이상 연계',
      `근성의 ${nm}`,
      `자신이 상태 이상일 때 ${atkSt} 강화 (근성형)`,
      [
        [L('', '상태 이상일 때 ', 'mult', { st: atkSt, mul: '1.5' })],
        [L('', '상태 이상일 때 ', 'mult', { st: atkSt, mul: '1.33' })],
        [L('', '상태 이상일 때 ', 'mult', { st: atkSt, mul: '1.2' })]
      ],
      6
    );
  if (abSt || atkRole)
    add(
      '상태 이상 연계',
      `${abSt || '병자'} 사냥`,
      `${abSt ? `특성 「${C.ability}」 연계 → ` : ''}정면이 상태 이상일 때 급소 C+1`,
      [[L('', '「정면」이 상태 이상일 때 ', 'nextcrit', { n: '1' })]],
      abSt ? 8 : 5
    );
  if (sig && (supRole || spdRole))
    add(
      '상태 이상 연계',
      `${sig.n} 필중`,
      `정면이 상태 이상이면 「${sig.n}」 필중`,
      [[L('', '「정면」이 상태 이상일 때 ', 'surem', { mv: sig.n })]],
      5
    );
  if (supRole)
    add(
      '상태 이상 연계',
      `정화의 ${nm}`,
      `아군 전체 치유 · 조건을 세게 (1/시 + HP 1/2 이하)`,
      [
        [L('【1/시】', '「HP : 1/2 이하」일 때 자신이 「변화기」를 내보냈을 때 ', 'cureally')],
        [L('【1/시】【자동】', '「HP : 1/4 이하」일 때 ', 'cureally')]
      ],
      7
    );
  if (C.types.includes('독') || C.types.includes('강철'))
    add('상태 이상 연계', `내독의 ${nm}`, `독·강철 → 「독」「맹독」 면역`, [[L('', '', 'immune', { cond: '독' })]], 4);
  /* 8. HP 조건 */
  if (bulky || defRole)
    add(
      'HP 조건',
      `만전의 ${nm}`,
      `「HP : 가득」일 때 급소에 맞지 않도록 (멀티스케일 변형)`,
      [[L('【방호】', '「HP : 가득」일 때 ', 'critg', { n: '2' })]],
      6
    );
  add(
    'HP 조건',
    `궁지의 ${nm}`,
    `「HP : 1/4 이하」일 때 ${upSt} +1 (맹화형)`,
    [
      [L('【1/시】【자동】', '「HP : 1/4 이하」일 때 ', 'rank', { st: upSt, n: '1' })],
      [L('【1/시】【자동】【탈진】', '「HP : 1/4 이하」일 때 ', 'rank', { st: upSt, n: '1' })],
      [L('【1/시】【자동】', '「HP : 1」일 때 ', 'rank', { st: upSt, n: '1' })]
    ],
    atkRole ? 7 : 5
  );
  if (spdRole || supRole || noRole)
    add('HP 조건', `위기 탈출`, `「HP : 1/4 이하」가 되면 턴 종료 후 교대`, [[L('【1/시】【자동】', '「HP : 1/4 이하」일 때 ', 'switchend')]], 6);
  if (bulky)
    add(
      'HP 조건',
      `끈기의 ${nm}`,
      `「HP : 1/2 이하」일 때 턴 종료 시 회복`,
      [[L('', '「HP : 1/2 이하」일 때 턴 종료 시 ', 'heal', { fr: '1/8' })], [L('', '「HP : 1/2 이하」일 때 턴 종료 시 ', 'heal', { fr: '1/16' })]],
      5
    );
  if (atkRole || aceRole)
    add('HP 조건', `사력의 ${nm}`, `「HP : 1」일 때 추가 행동 (1번)`, [[L('【1/시】【자동】', '「HP : 1」일 때 ', 'extra')]], 5);
  if (sig)
    add(
      'HP 조건',
      `대가의 ${nm}`,
      `HP 1/4를 내고 「${sig.n}」 급소 C+2 (하이리스크)`,
      [[L(ONE, '', 'cost', { fr: '1/4' }), L('', '', 'critm', { mv: sig.n, n: '2' })]],
      atkRole ? 5 : 3
    );
  /* 9. 급소·명중 */
  if (fast && (atkRole || aceRole || noRole))
    add(
      '급소·명중',
      `쾌속 ${nm}`,
      `스피드 ${C.g[5]} → 먼저 행동했을 때 급소 C+1`,
      [[L('', '상대보다 먼저 행동했을 때 ', 'nextcrit', { n: '1' })]],
      7
    );
  if (slow && sig)
    add(
      '급소·명중',
      `후의 선`,
      `느린 종족치 → 늦게 행동했을 때 「${sig.n}」 필중`,
      [[L('', '상대보다 늦게 행동했을 때 ', 'surem', { mv: sig.n })]],
      6
    );
  if (sig && stMove)
    add(
      '급소·명중',
      `${stMove.n} 조준`,
      `변화기 「${stMove.n}」 다음 턴 「${sig.n}」 급소 C+1 (예열형)`,
      [[L('【1/시】【자동】', '자신이 「변화기」를 내보냈을 때 ', 'critm', { mv: sig.n, n: '1' })]],
      6
    );
  if (sig && /킬러|어쌔신/.test(R))
    add('급소·명중', `${sig.n} 예리`, `킬러 계열 → 「${sig.n}」 급소 C+1 (예리형)`, [[L('', '', 'critm', { mv: sig.n, n: '1' })]], 8);
  if (sig && sig.r && +sig.r[8] && +sig.r[8] < 100)
    add('급소·명중', `${sig.n} 보정`, `명중 ${sig.r[8]}의 「${sig.n}」 → 1/시 필중 (사전 예고)`, [[L(ONE, '', 'surem', { mv: sig.n })]], 7);
  if (aceRole)
    add(
      '급소·명중',
      `각성의 ${nm}`,
      `에이스 → 빈사 아군이 있을 때 급소 C+1`,
      [[L('', '「빈사」 상태인 아군이 있을 때 ', 'nextcrit', { n: '1' })]],
      7
    );
  /* 10. 행동 순서 (우선도는 강한 효과라 조건을 세게) */
  if (sig && slow && sig.prio <= 0)
    add(
      '행동 순서',
      `${sig.n} 선제`,
      `느린 종족치 → 「${sig.n}」 우선도 +1 · 우선도는 강해서 HP 1/4 이하 + 1/시`,
      [[L(ONE, '「HP : 1/4 이하」일 때 ', 'prio', { mv: sig.n, n: '1' })], [L(ONE, '「HP : 1」일 때 ', 'prio', { mv: sig.n, n: '1' })]],
      7
    );
  if (prioMove && fast)
    add(
      '행동 순서',
      `${prioMove.n} 가속`,
      `선공기 「${prioMove.n}」 → 먼저 행동했을 때 스피드 +1 (1번)`,
      [
        [L('【1/시】【자동】', '「HP : 1/2 이하」일 때 상대보다 먼저 행동했을 때 ', 'rank', { st: '스피드', n: '1' })],
        [L('【1/시】【자동】', '「HP : 1/4 이하」일 때 상대보다 먼저 행동했을 때 ', 'rank', { st: '스피드', n: '1' })]
      ],
      5
    );
  if (stMove && (supRole || spdRole))
    add(
      '행동 순서',
      `${stMove.n} 속공`,
      `변화기 「${stMove.n}」 우선도 +1 · 1/시 + 사전 예고 + HP 1/2 이하`,
      [[L(ONE, '「HP : 1/2 이하」일 때 ', 'prio', { mv: stMove.n, n: '1' })], [L(ONE, '「HP : 1/4 이하」일 때 ', 'prio', { mv: stMove.n, n: '1' })]],
      6
    );
  if (slow && (defRole || bulky))
    add(
      '행동 순서',
      `후수의 ${nm}`,
      `늦게 행동했을 때 ${defSt} +1 (1번)`,
      [
        [L('【1/시】【자동】', '「HP : 1/2 이하」일 때 상대보다 늦게 행동했을 때 ', 'rank', { st: defSt, n: '1' })],
        [L('【1/시】【자동】', '「HP : 1/4 이하」일 때 상대보다 늦게 행동했을 때 ', 'rank', { st: defSt, n: '1' })]
      ],
      5
    );
  /* 11. 기술 보조 */
  if (sig && sig.rng === '1체' && (st.atk >= 13 || st.spa >= 13) && (atkRole || noRole))
    add(
      '기술 보조',
      `${sig.n} 확산`,
      `고화력 단일기 → 1/시 「상대 2체」 (광역확산형)`,
      [[L(ONE, '', 'range', { mv: sig.n })], [L(ONE, '「HP : 1/2 이하」일 때 ', 'range', { mv: sig.n })]],
      6
    );
  if (sig && sig.pow >= 110)
    add('기술 보조', `${sig.n} 안정`, `위력 ${sig.pow} → 반동·연속 제한 1/시 무시`, [[L(ONE, '', 'norecoil', { mv: sig.n })]], 6);
  if (sig && (atkRole || aceRole))
    add(
      '기술 보조',
      `${sig.n} 관통`,
      jo(
        excl
          ? `「${sig.n}」이(가) 상대의 「방어」 등을 1/시 관통 (전용 · 밸류 5)`
          : `「${sig.n}」이(가) 「방어」 상태를 무시하되 대미지 1/4배 (보이지않는주먹형)`
      ),
      [[L(ONE, '', 'pierce', { mv: sig.n })], [L(ONE, '', 'piercew', { mv: sig.n })], [L(ONE, '「HP : 1/2 이하」일 때 ', 'piercew', { mv: sig.n })]],
      5
    );
  if (touchMove && defRole)
    add(
      '기술 보조',
      `${touchMove.n} 응수`,
      `접촉기를 받았을 때 「${touchMove.n}」 급소 C+1`,
      [[L('【1/시】【자동】', '「접촉기」를 받았을 때 ', 'critm', { mv: touchMove.n, n: '1' })]],
      5
    );
  /* 12. 설치·장벽 (설치기·장벽은 강해서 조건을 세게) */
  if (hz)
    add(
      '설치·장벽',
      `${hz} 설치`,
      `「${stabTy}」 기술 명중 시 1번 「${hz}」 · HP 1/2 이하 조건`,
      [
        [L('【1/시】【자동】', `「HP : 1/2 이하」일 때 자신의 「${stabTy}」 기술이 명중했을 때 `, 'hazard', { hz })],
        [L('【1/시】【자동】', `「HP : 1/4 이하」일 때 자신의 「${stabTy}」 기술이 명중했을 때 `, 'hazard', { hz })]
      ],
      6
    );
  if (supRole)
    add(
      '설치·장벽',
      `${C.types.includes('얼음') ? '오로라베일' : defSt === '방어' ? '리플렉터' : '빛의장막'} 전개`,
      `서포터 → 빈사로 쓰러질 때 1번 장벽 (2턴)`,
      [
        [
          L('【1/시】【퇴장 (빈사)】', '', 'wall', {
            wl: C.types.includes('얼음') ? '오로라베일' : defSt === '방어' ? '리플렉터' : '빛의장막',
            dur: '2턴 동안 '
          })
        ],
        [
          L('【1/시】【퇴장 (빈사)】', '', 'wall', {
            wl: C.types.includes('얼음') ? '오로라베일' : defSt === '방어' ? '리플렉터' : '빛의장막',
            dur: '턴 종료 시까지 '
          })
        ]
      ],
      7
    );
  if (spdRole || fast)
    add('설치·장벽', `소닉 스니커`, `빠름 → 상대보다 스피드가 높을 때 설치물 무시`, [[L('', '상대보다 「스피드」가 높을 때 ', 'nohazard')]], 5);
  if (supRole || spdRole)
    add(
      '설치·장벽',
      `청소의 ${nm}`,
      `죽어내밀기로 나오면 자진의 설치기 제거 (1번)`,
      [[L('【1/시】【자동】【등장 (죽어내밀기)】', '', 'clearobj')]],
      5
    );
  /* 13. 동조·역할 */
  if (R && !noRole) {
    const rl = C.roles[0].replace(/[『』]/g, '');
    add(
      '동조·역할',
      `${rl} 견제`,
      jo(`적진에 같은 『${rl}』이(가) 있을 때 ${upSt} +1 (동조 · 1번)`),
      [
        [L('【1/시】【자동】【동조】', '', 'rank', { st: upSt, n: '1' })],
        [L('【1/시】【자동】【동조】', '「HP : 1/2 이하」일 때 ', 'rank', { st: upSt, n: '1' })],
        [L('【1/시】【자동】【동조】', '「HP : 1/4 이하」일 때 ', 'rank', { st: upSt, n: '1' })]
      ],
      5
    );
    add(
      '동조·역할',
      `${rl} 연대`,
      jo(`아군 같은 『${rl}』과(와) 함께일 때 급소 C+1 (동조 아군)`),
      [[L('【동조 (아군)】', '', 'nextcrit', { n: '1' })]],
      4
    );
  }
  if (!aceRole && (atkRole || noRole))
    add(
      '동조·역할',
      `${nm}의 사명`,
      `빈사 아군이 있을 때 이 포텐셜을 『에이스』로 취급`,
      [[L('', '「빈사」 상태인 아군이 있을 때 ', 'role', { rl: '에이스' })]],
      4
    );
  /* 14. 소지품 */
  add(
    '소지품',
    `열매 애호가`,
    `나무열매를 소모했을 때 ${upSt} +1 (안 되면 추가 회복)`,
    [
      [L('【1/시】【자동】', '「소지품 : 나무열매」를 소모했을 때 ', 'rank', { st: upSt, n: '1' })],
      [L('【1/시】【자동】', '「HP : 1/4 이하」일 때 「소지품 : 나무열매」를 소모했을 때 ', 'rank', { st: upSt, n: '1' })],
      [L('', '「소지품 : 나무열매」를 소모했을 때 ', 'heal', { fr: '1/8' })]
    ],
    4
  );
  if (spdRole || frail)
    add(
      '소지품',
      `맨몸의 ${nm}`,
      `소지품이 없을 때 스피드 강화 (곡예형)`,
      [[L('', '「소지품 : -」일 때 ', 'mult', { st: '스피드', mul: '1.5' })], [L('', '「소지품 : -」일 때 ', 'mult', { st: '스피드', mul: '1.2' })]],
      5
    );
  if (C.item) add('소지품', `${C.item} 사수`, `「${C.item}」 소지 → 빼앗기거나 파괴되지 않음`, [[L('', '', 'itemkeep')]], 4);
  /* 15. 비자속 강화 (위력 계열 중 유일하게 허용 · 예산의 기준점) */
  if (offType)
    add(
      '비자속 강화',
      `델타 포스 : ${offType}`,
      `자속이 아닌 「${offType}」 기술 보유 → 타입 비일치 강화 (DB의 「델타 포스」와 같은 밸류, 예산 기준점)`,
      [[L('', '', 'nonstabt', { ty: offType, mul: '1.5' })]],
      atkRole ? 8 : 6
    );
  if (offTypes.length >= 2)
    add(
      '비자속 강화',
      `만능의 ${nm}`,
      `비자속 기술 ${offTypes.length}종 → 타입 비일치 전체 1.3배 (탈진)`,
      [[L('【탈진】', '', 'nonstab', { mul: '1.3' })]],
      5
    );
  /* 16. 종족·올드 */
  if (C.old) add('종족·올드', `옛것의 ${nm}`, `『올드 타입』 → 능력 감소 무시`, [[L('', '', 'nodrop')]], 7);
  if (st.hp <= 8)
    add(
      '종족·올드',
      `거체의 ${nm}`,
      `HP ${C.g[0]} → 「HP」 종족치 1랭크 상승 (거체형 · 예시 포텐셜과 같은 밸류)`,
      [[L('', '', 'basest', { st: 'HP' })]],
      5
    );
  if (C.eggs.includes('부정형') || C.types.includes('고스트'))
    add('종족·올드', `무형의 ${nm}`, `부정형·고스트 → 「마비」 면역`, [[L('', '', 'immune', { cond: '마비' })]], 4);
  if (C.eggs.some(e => /^수중/.test(e)))
    add(
      '종족·올드',
      `물가의 ${nm}`,
      `수중 알그룹 → 「날씨 : 비」일 때 턴 종료 시 회복`,
      [[L('', '「날씨 : 비」일 때 턴 종료 시 ', 'heal', { fr: '1/16' })]],
      4
    );
  /* 17. 상태 변화 (지속 시간으로 밸류 조절 · 턴 종료 시까지 ×0.5, 2턴 ×0.7, 3턴 ×0.8, 무제한 ×1) */
  const st2 = C.types.includes('불꽃')
    ? '가열'
    : C.types.includes('물') || C.types.includes('얼음')
      ? '냉각'
      : C.types.includes('전기')
        ? '충전'
        : C.types.includes('격투') || C.types.includes('에스퍼')
          ? '집중'
          : '';
  if (st2) {
    add(
      '상태 변화',
      `${st2} 등장`,
      `「${t1}」 계열 → 등장한 턴만 「${st2}」`,
      [[L('【등장】', '', 'statusself', { cond2: st2, dur: '턴 종료 시까지 ' })]],
      6
    );
    add(
      '상태 변화',
      `${st2} 예열`,
      `2턴째부터 2턴 동안 「${st2}」 (지연형)`,
      [
        [L('【지연 (2턴)】', '', 'statusself', { cond2: st2, dur: '2턴 동안 ' })],
        [L('【1/시】【지연 (2턴)】', '', 'statusself', { cond2: st2, dur: '3턴 동안 ' })]
      ],
      6
    );
    add(
      '상태 변화',
      `${st2} 궁지`,
      `「HP : 1/2 이하」가 되면 3턴 동안 「${st2}」 (1번)`,
      [
        [L('【1/시】【자동】', '「HP : 1/2 이하」일 때 ', 'statusself', { cond2: st2, dur: '3턴 동안 ' })],
        [L('【1/시】【자동】', '「HP : 1/2 이하」일 때 ', 'statusself', { cond2: st2, dur: '' })]
      ],
      5
    );
  }
  if (C.types.includes('물'))
    add(
      '상태 변화',
      `아쿠아링 ${nm}`,
      `물 타입 → 「HP : 1/2 이하」일 때 「아쿠아링」 (1번)`,
      [[L('【1/시】【자동】', '「HP : 1/2 이하」일 때 ', 'statusself', { cond2: '아쿠아링', dur: '' })]],
      5
    );
  if (C.types.includes('풀'))
    add(
      '상태 변화',
      `뿌리박기 ${nm}`,
      `풀 타입 → 늦게 행동했을 때 「뿌리박기」 (1번)`,
      [
        [L('【1/시】【자동】', '상대보다 늦게 행동했을 때 ', 'statusself', { cond2: '뿌리박기', dur: '' })],
        [L('【1/시】【자동】', '「HP : 1/2 이하」일 때 ', 'statusself', { cond2: '뿌리박기', dur: '' })]
      ],
      5
    );
  if (C.types.includes('노말') || C.types.includes('고스트') || spdRole)
    add(
      '상태 변화',
      `대타 ${nm}`,
      `죽어내밀기로 나온 턴 「대타출동」 (1번)`,
      [
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '', 'statusself', { cond2: '대타출동', dur: '턴 종료 시까지 ' })],
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '「HP : 가득」일 때 ', 'statusself', { cond2: '대타출동', dur: '턴 종료 시까지 ' })]
      ],
      5
    );
  if (C.types.includes('고스트'))
    add(
      '상태 변화',
      `길동무 ${nm}`,
      `고스트 → 「HP : 1/4 이하」일 때 턴 종료 시까지 「길동무」`,
      [[L('【1/시】【자동】', '「HP : 1/4 이하」일 때 ', 'statusself', { cond2: '길동무', dur: '턴 종료 시까지 ' })]],
      5
    );
  if (supRole || /디스럽터/.test(R)) {
    add(
      '상태 변화',
      `봉인의 ${nm}`,
      `방해형 → 정면을 2턴 동안 「회복봉인」 (사전 예고)`,
      [[L(ONE, '', 'statusd', { cond2: '회복봉인', dur: '2턴 동안 ' })], [L(ONE, '', 'statusd', { cond2: '회복봉인', dur: '턴 종료 시까지 ' })]],
      6
    );
    add(
      '상태 변화',
      `도발의 ${nm}`,
      `방해형 → 상대가 변화기를 내보냈을 때 2턴 동안 「도발」`,
      [[L('【1/시】【자동】', '상대가 「변화기」를 내보냈을 때 ', 'statusd', { cond2: '도발', dur: '2턴 동안 ' })]],
      5
    );
  }
  if (supRole)
    add(
      '상태 변화',
      `집중 전달`,
      `교대로 물러날 때 아군을 턴 종료 시까지 「집중」`,
      [
        [L('【퇴장 (통상 교대)】', '', 'statusally', { cond2: '집중', dur: '턴 종료 시까지 ' })],
        [L('【1/시】【퇴장 (통상 교대)】', '', 'statusally', { cond2: '집중', dur: '턴 종료 시까지 ' })]
      ],
      5
    );
  /* 18. 특성 변화 */
  const WT_AB = { 맑음: '엽록소', 비: '쓱쓱', 모래바람: '모래헤치기', 눈: '눈치우기' };
  const TY_AB = {
    불꽃: '불꽃몸',
    전기: '정전기',
    독: '독가시',
    풀: '포자',
    물: '쓱쓱',
    얼음: '눈치우기',
    바위: '모래헤치기',
    땅: '모래헤치기',
    강철: '하드록',
    노말: '재생력',
    격투: '철주먹',
    에스퍼: '매직가드',
    비행: '가속',
    고스트: '프레셔',
    악: '틀깨기',
    드래곤: '틀깨기',
    페어리: '불면',
    벌레: '탈피'
  };
  const wab = wt && WT_AB[wt];
  if (wab && C.ability !== wab && idx.abil.get(wab))
    add(
      '특성 변화',
      `${wt}의 ${wab}`,
      `「날씨 : ${wt}」일 때만 특성이 「${wab}」로 (날씨 파티 연계)`,
      [
        [L('', `「날씨 : ${wt}」일 때 `, 'abilself', { abn: wab, dur: '' })],
        [L('【1/시】【자동】', `「날씨 : ${wt}」일 때 `, 'abilself', { abn: wab, dur: '3턴 동안 ' })]
      ],
      7
    );
  const tab = TY_AB[t1] || TY_AB[t2];
  if (tab && C.ability !== tab && idx.abil.get(tab))
    add(
      '특성 변화',
      `${tab} 각성`,
      `「${t1}」 계열 → 「HP : 1/2 이하」일 때 2턴 동안 특성이 「${tab}」로 (1번)`,
      [
        [L('【1/시】【자동】', '「HP : 1/2 이하」일 때 ', 'abilself', { abn: tab, dur: '2턴 동안 ' })],
        [L('【1/시】【자동】', '「HP : 1/4 이하」일 때 ', 'abilself', { abn: tab, dur: '2턴 동안 ' })]
      ],
      6
    );
  if (atkRole || /디스럽터/.test(R)) {
    add(
      '특성 변화',
      `특성 봉쇄`,
      `정면의 특성을 턴 종료 시까지 무효 (사전 예고)`,
      [[L(ONE, '', 'abilnull', { dur: '턴 종료 시까지 ' })], [L(ONE, '「HP : 1/2 이하」일 때 ', 'abilnull', { dur: '턴 종료 시까지 ' })]],
      6
    );
    add(
      '특성 변화',
      `무기력 부여`,
      `정면을 2턴 동안 「특성 : 무기력」으로 (HP 1/2 이하 시 공/특공 반감)`,
      [
        [L(ONE, '', 'abild', { abn: '무기력', dur: '2턴 동안 ' })],
        [L(ONE, '「HP : 1/2 이하」일 때 ', 'abild', { abn: '무기력', dur: '2턴 동안 ' })],
        [L(ONE, '「HP : 1/2 이하」일 때 ', 'abild', { abn: '무기력', dur: '턴 종료 시까지 ' })]
      ],
      5
    );
  }
  if (supRole || noRole || C.types.includes('에스퍼') || C.types.includes('고스트'))
    add(
      '특성 변화',
      `모방의 ${nm}`,
      `죽어내밀기로 나오면 3턴 동안 정면의 특성을 복사 (1번)`,
      [
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '', 'abilcopy', { dur: '3턴 동안 ' })],
        [L('【1/시】【자동】【등장 (죽어내밀기)】', '', 'abilcopy', { dur: '2턴 동안 ' })]
      ],
      5
    );
  if (bulky)
    add(
      '특성 변화',
      `재생의 ${nm}`,
      `단단함 → 「HP : 1/4 이하」일 때 「특성 : 재생력」으로 (1번)`,
      [[L('【1/시】【자동】', '「HP : 1/4 이하」일 때 ', 'abilself', { abn: '재생력', dur: '' })]],
      4
    );
  /* 파티 겹침 검사 */
  for (const o of out) {
    const tg = prTags(o.txt),
      ek = prEffKeys(o.txt);
    o.warn = [];
    for (const q of C.otherPots) {
      const ot = prTags(q.eff);
      const shared = tg.filter(x => ot.includes(x) && !/방호|수세|공세|유일|탈진|보급|N\/시|1\/시|자동|사전|선행/.test(x));
      if (shared.length) o.warn.push(`${q.who}의 「${q.n}」과 트리거 겹침`);
      const same = [...ek].filter(x => prEffKeys(q.eff).has(x));
      if (same.length >= 2) o.warn.push(`${q.who}의 「${q.n}」과 효과 겹침`);
    }
    for (const q of C.otherPots) if (q.n === o.title) o.warn.push('같은 이름이 파티에 있음');
  }
  const groups = [];
  for (const f of PR_FAM) {
    const items = out
      .filter(o => o.fam === f)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    if (items.length) groups.push({ fam: f, items });
  }
  return groups;
}
function openPotRecommend(t, p, onPick, excl) {
  const C = prCtx(t, p);
  const groups = prGenerate(C, excl);
  const flat = groups.flatMap(g => g.items);
  const budget = excl ? PR_BUDGET.excl : PR_BUDGET.race;
  const l = openModal(
    `<div class="mhead"><h2>포텐셜 추천 · ${esc(C.name)}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody">${prCtxHTML(C)}<p class="small faint" style="margin:0 0 8px">DB를 뒤지지 않고 타입·기술·종족치·역할·특성·알그룹에서 계통별로 새 안을 짭니다. 모든 안은 <b>수지 검사</b>(효과값 − 조건값 ≤ 예산 ${budget})를 통과한 것만 보입니다. 기준점은 DB의 「델타 포스」(상시 비자속 1.5배 = 1.2)이고, 조건을 여러 개 섞으면 가장 센 것만 온전히 치고 나머지는 절반·1/4로만 쳐서, 능력치 상승·우선도·설치기·관통·풀죽음·가열·아군 전체 치유는 값을 높게 잡아 조건이 세지고, 전개·상태 변화·특성 변경은 지속 시간(턴 종료 시까지·2턴)으로 값을 깎습니다. 위력 강화·완화는 「타입 비일치 강화」만, ${excl ? '<b>전용 칸</b>이라 【선행】 입력을 씁니다.' : '종족 포텐셜은 【선행】 대신 【사전】 예고를 씁니다.'}</p>
 ${
   groups
     .map(
       g =>
         `<div class="small" style="margin:10px 0 4px;font-weight:600">${esc(g.fam)} <span class="faint">(${g.items.length})</span></div><div class="egrid">${g.items
           .map(x => {
             const i = flat.indexOf(x);
             return `<div tabindex="0" role="button" data-kbd class="pkr" data-gen="${i}"><div><div class="t1"><b>${esc(x.title)}</b> <span class="small faint">${prBalanceHTML(x.bal, budget)}</span></div><div class="t2">${rich(x.txt)}</div><div class="small" style="margin-top:4px"><span class="okc">${esc(x.why)}</span>${x.warn.map(w => ` <span class="warn">− ${esc(w)}</span>`).join('')}</div></div></div>`;
           })
           .join('')}</div>`
     )
     .join('') || '<div class="empty">기술·타입을 먼저 넣어 주세요. 재료가 있어야 안을 짭니다.</div>'
 }</div>
 <div class="mfoot"><button class="btn" data-build>빈 제작기 열기</button><span class="sp"></span><button class="btn pri" data-x>닫기</button></div>`,
    { wide: true }
  );
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    const g = e.target.closest('[data-gen]');
    if (g) {
      const x = flat[+g.dataset.gen];
      closeModal();
      openPotBuilder(t, p, onPick, excl, { name: x.title, lines: x.lines });
      return;
    }
    if (e.target.closest('[data-build]')) {
      closeModal();
      openPotBuilder(t, p, onPick, excl);
    }
  });
}
/* ===== 제작기 ===== */
function openPotBuilder(t, p, onPick, excl, preset) {
  const C = prCtx(t, p);
  const tyOpts = [
    ...C.types,
    ...[...C.mtypes].filter(x => !C.types.includes(x)),
    ...S.db.types.map(x => x[0]).filter(x => !C.types.includes(x) && !C.mtypes.has(x))
  ];
  const mvOpts = C.moves.map(m => m.n);
  const opt = (arr, sel) => arr.map(v => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const grp = (groups, sel, blank) =>
    (blank ? `<option value="" ${!sel ? 'selected' : ''}>${esc(blank)}</option>` : '') +
    groups
      .map(
        g =>
          `<optgroup label="${esc(g[0])}">${g[1].map(x => `<option value="${esc(x[0])}" ${x[0] === sel ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</optgroup>`
      )
      .join('');
  const lines = preset && preset.lines ? clone(preset.lines) : [{ trig: '', cond: '', eff: 'boost', pr: {} }];
  const l = openModal(
    `<div class="mhead"><h2>포텐셜 제작 · ${esc(C.name)}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody">${prCtxHTML(C)}
 <div class="fgrid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)"><label class="lbl">종류(순서)<input data-kind value="${excl ? '전용' : '05. 속별'}" list="L-kinds2"></label><label class="lbl">이름<input data-name value="${esc((preset && preset.name) || '')}" placeholder="예: ${esc(C.name)}의 ○○"></label></div>
 <div data-lines></div>
 <div class="row" style="margin:6px 0"><button class="btn sm" data-addline>+ 효과 줄 추가 (①②…)</button><span class="small faint">복합 효과일 때만 줄을 나눕니다. 태그는 사전 순서로 자동 정리됩니다.</span></div>
 <div class="preview" data-prev></div><div class="small" data-chk></div></div>
 <div class="mfoot">${PR_HIDDEN ? '' : '<button class="btn" data-rec>← 추천으로</button>'}<span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-use>편집기에 넣기</button></div>`,
    { wide: true }
  );
  const lineHTML = (ln, i) => {
    const E = PB_FLAT.find(e => e[0] === ln.eff);
    const need = E[3];
    const P = Object.assign({}, PB_DEF, { ty: tyOpts[0], mv: mvOpts[0] || '○' }, ln.pr);
    const f = k => {
      if (k === 'ty') return `<label class="lbl">타입<select data-f="ty" data-i="${i}">${opt(tyOpts, P.ty)}</select></label>`;
      if (k === 'mv')
        return `<label class="lbl">기술<input data-f="mv" data-i="${i}" list="L-mv${i}" value="${esc(P.mv)}"><datalist id="L-mv${i}">${opt(mvOpts)}</datalist></label>`;
      if (k === 'mul')
        return `<label class="lbl">배율<input data-f="mul" data-i="${i}" value="${esc(ln.pr.mul || (/guard|multd/.test(ln.eff) ? '0.85' : '1.2'))}" inputmode="decimal" style="width:70px"></label>`;
      if (k === 'cat')
        return `<label class="lbl">분류<select data-f="cat" data-i="${i}">${opt(['물리기', '특수기', '변화기', '전체기', '단일기', '접촉기', '선공기', '후공기'], P.cat)}</select></label>`;
      if (k === 'st')
        return `<label class="lbl">능력<select data-f="st" data-i="${i}">${opt(['공격', '방어', '특공', '특방', '스피드', '명중', '회피', '공격/특공', '방어/특방', '모든 능력'], P.st)}</select></label>`;
      if (k === 'n') return `<label class="lbl">N<input data-f="n" data-i="${i}" value="${esc(P.n)}" inputmode="numeric" style="width:56px"></label>`;
      if (k === 'pr') return `<label class="lbl">확률<select data-f="pr" data-i="${i}">${opt(PB_PR, P.pr)}</select></label>`;
      if (k === 'cond') return `<label class="lbl">상태 이상<select data-f="cond" data-i="${i}">${opt(PB_STATUS, P.cond)}</select></label>`;
      if (k === 'cond2') return `<label class="lbl">상태 변화<select data-f="cond2" data-i="${i}">${opt(PB_STATUS2, P.cond2)}</select></label>`;
      if (k === 'fr')
        return `<label class="lbl">비율<select data-f="fr" data-i="${i}">${opt(['1/16', '1/8', '1/6', '1/4', '1/3', '1/2', '모두'], P.fr)}</select></label>`;
      if (k === 'wt')
        return `<label class="lbl">날씨<select data-f="wt" data-i="${i}">${opt(['맑음', '비', '모래바람', '눈', '짙은안개', '밤', '별하늘', '큰가뭄', '폭우', '난기류', '극한', '깊은밤'], P.wt)}</select></label>`;
      if (k === 'fd')
        return `<label class="lbl">필드<select data-f="fd" data-i="${i}">${opt(['그래스필드', '일렉트릭필드', '미스트필드', '사이코필드'], P.fd)}</select></label>`;
      if (k === 'rm')
        return `<label class="lbl">룸<select data-f="rm" data-i="${i}">${opt(['트릭룸', '매직룸', '원더룸', '블랙룸'], P.rm)}</select></label>`;
      if (k === 'dur')
        return `<label class="lbl">지속<select data-f="dur" data-i="${i}">${PB_DUR.map(x => `<option value="${esc(x[0])}" ${x[0] === (ln.pr.dur || '') ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select></label>`;
      if (k === 'abn')
        return `<label class="lbl">특성<input data-f="abn" data-i="${i}" list="L-abn" value="${esc(P.abn)}" placeholder="특성 이름"><datalist id="L-abn">${S.db.abil.map(r => `<option>${esc(r[1])}</option>`).join('')}</datalist></label>`;
      if (k === 'hz')
        return `<label class="lbl">설치기<select data-f="hz" data-i="${i}">${opt(['스텔스록', '압정뿌리기', '독압정', '끈적끈적네트'], P.hz)}</select></label>`;
      if (k === 'wl')
        return `<label class="lbl">장벽<select data-f="wl" data-i="${i}">${opt(['리플렉터', '빛의장막', '오로라베일', '신비의부적', '흰안개'], P.wl)}</select></label>`;
      if (k === 'rl')
        return `<label class="lbl">역할<select data-f="rl" data-i="${i}">${opt(['어태커', '블로커', '러너', '킬러', '어시스트', '에이스'], P.rl)}</select></label>`;
      if (k === 'txt')
        return `<label class="lbl" style="grid-column:1/-1">효과 문장<input data-f="txt" data-i="${i}" value="${esc(P.txt)}" placeholder="표기 문법대로 직접 적기"></label>`;
      return '';
    };
    return `<div class="panel" style="margin:6px 0;padding:8px"><div class="row small" style="margin-bottom:4px"><b>${lines.length > 1 ? '①②③④⑤'[i] : '효과'}</b><span class="sp"></span>${lines.length > 1 ? `<button class="btn sm ghost" data-del="${i}">✕</button>` : ''}</div>
   <div class="fgrid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><label class="lbl">트리거 태그<select data-f="trig" data-i="${i}">${grp(PB_TRIG, ln.trig, '(없음 · 상시)')}</select></label>
   <label class="lbl">조건<select data-f="cond0" data-i="${i}">${grp(PB_COND, ln.cond, '(없음)')}</select></label>
   <label class="lbl">효과<select data-f="eff" data-i="${i}">${grp(PB_EFF, ln.eff)}</select></label>${need.map(f).join('')}</div></div>`;
  };
  const build = () =>
    tagFix(
      prBuildText(lines.map(ln => ({ trig: ln.trig, cond: ln.cond, eff: ln.eff, pr: Object.assign({ ty: tyOpts[0], mv: mvOpts[0] || '○' }, ln.pr) })))
    );
  const checks = txt => {
    const out = [];
    const ek = prEffKeys(txt);
    const tg = prTags(txt);
    const h = banHits(txt);
    if (h.length) out.push(`<span class="warn">금지 키워드: ${h.map(esc).join(', ')}</span>`);
    tagLint(txt).forEach(x => out.push(`<span class="warn">${esc(x)}</span>`));
    const R = C.roles.join(',');
    if (ek.has('위력 강화') && R && !/어태커|어쌔신|킬러|퀄러|디스럽터|타이트엔드/.test(R))
      out.push(`<span class="warn">위력 강화는 어태커 계열의 영역입니다 (대원칙 3) · 현재 역할 ${esc(R)}</span>`);
    if ((ek.has('공격 상승') || ek.has('특공 상승') || ek.has('스피드 상승')) && R && /어태커/.test(R))
      out.push(`<span class="warn">능력 상승은 에이스·러너·블로커의 영역입니다 (대원칙 3)</span>`);
    const mulm = [...txt.matchAll(/강화\(([\d.]+)배\)/g)].map(m => +m[1]);
    if (mulm.some(v => v >= 1.5) && !tg.length && !/일 때|했을 때/.test(txt))
      out.push(`<span class="warn">조건 없이 1.5배 이상 강화는 「소켓 2」 이상 소지품에 필적합니다 (대원칙 5)</span>`);
    if (/전체기/.test(txt) && WIDE_C4.test(txt)) out.push(`<span class="warn">「전체기」는 「C : +4」 이상으로 만들 수 없습니다 (대원칙 7)</span>`);
    if (/모든 기술|자신의 기술이 급소|자신의 기술에 「우선도/.test(txt) && !/육성/.test(R))
      out.push(`<span class="warn">둘 이상의 기술에 동시에 적용되는 효과는 육성형이 아닌 한 삼갑니다 (대원칙 6)</span>`);
    for (const o of C.otherPots) {
      const ot = prTags(o.eff);
      const shared = tg.filter(x => ot.includes(x) && !/방호|수세|공세|유일|탈진|보급/.test(x));
      if (shared.length)
        out.push(`<span class="warn">${esc(o.who)}의 「${esc(o.n)}」과 트리거 ${shared.map(x => '【' + x + '】').join('')} 겹침 (대원칙 1)</span>`);
      const same = [...ek].filter(x => prEffKeys(o.eff).has(x));
      if (same.length >= 2) out.push(`<span class="warn">${esc(o.who)}의 「${esc(o.n)}」과 효과 겹침: ${esc(same.join('·'))} (대원칙 2)</span>`);
    }
    for (const m of txt.matchAll(/「([^」:]+)」/g)) {
      if (idx.moves.has(m[1]) && !C.moves.some(x => x.n === m[1]))
        out.push(`<span class="warn">기술 「${esc(m[1])}」은 이 포켓몬에게 없습니다</span>`);
    }
    const tyIn = S.db.types
      .map(x => x[0])
      .filter(k =>
        new RegExp(
          '「타입 : ' + k + '」|「' + k + '」(?=「|\\s*기술)|「(공격기|단일기|전체기|물리기|특수기|변화기|접촉기|선공기) : ' + k + '」'
        ).test(txt)
      );
    for (const k of tyIn)
      if (!C.types.includes(k) && !C.mtypes.has(k)) out.push(`<span class="warn">「${esc(k)}」 타입은 자신의 타입·기술에 없습니다</span>`);
    if (/○○/.test(txt)) out.push(`<span class="warn">「○○」 자리를 채워 주세요</span>`);
    return out.length ? out.join('<br>') : '<span class="okc">규칙 점검 이상 없음</span>';
  };
  const upd = () => {
    const txt = build();
    const bal = prBalance(lines, {
      abWt: (C.abilEff.match(/「날씨 : ([^」]+)」/) || [])[1],
      abFd: (C.abilEff.match(/「필드 : ([^」]+)」/) || [])[1]
    });
    const budget = excl ? PR_BUDGET.excl : PR_BUDGET.race;
    $('[data-prev]', l).innerHTML =
      `<b>${esc($('[data-name]', l).value || '(이름 없음)')}</b>${PR_HIDDEN ? '' : ` <span class="small">${prBalanceHTML(bal, budget)}</span>`}<br>` +
      rich(txt);
    $('[data-chk]', l).innerHTML =
      checks(txt) +
      (!PR_HIDDEN && bal.net > budget
        ? `<br><span class="warn">수지 초과: 효과값 ${bal.ev}에 비해 조건값 ${bal.cc}이 약합니다 (예산 ${budget}) · 조건을 더 붙이거나 효과를 줄이세요</span>`
        : '');
  };
  const draw = () => {
    $('[data-lines]', l).innerHTML = lines.map(lineHTML).join('');
    upd();
  };
  draw();
  const setF = el => {
    const ln = lines[+el.dataset.i];
    if (!ln) return;
    const k = el.dataset.f;
    if (k === 'trig') ln.trig = el.value;
    else if (k === 'cond0') ln.cond = el.value;
    else if (k === 'eff') {
      ln.eff = el.value;
      draw();
      return;
    } else ln.pr[k] = el.value;
    upd();
  };
  l.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.f && el.dataset.i != null && el.tagName !== 'SELECT') setF(el);
    else if (el.matches('[data-name]')) upd();
  });
  l.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.f && el.dataset.i != null) setF(el);
  });
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-rec]')) {
      closeModal();
      openPotRecommend(t, p, onPick, excl);
      return;
    }
    if (e.target.closest('[data-addline]')) {
      if (lines.length < 5) {
        lines.push({ trig: '', cond: '', eff: 'rank', pr: {} });
        draw();
      }
      return;
    }
    const d = e.target.closest('[data-del]');
    if (d) {
      lines.splice(+d.dataset.del, 1);
      draw();
      return;
    }
    if (e.target.closest('[data-use]')) {
      const txt = build();
      const name = $('[data-name]', l).value.trim();
      const kind = $('[data-kind]', l).value.trim();
      closeModal();
      onPick({ kind, name, eff: txt });
    }
  });
}

/* ── 조각 10_render_char.js — 서명 · 비공개 · 렌더: 캐릭터 ── */
/* ---------- 내 서명 · 비공개 (화면에서만 숨김: 비밀구가 맞는 브라우저와 GM 만 본다) ---------- */
const ME = { name: '', hash: '', gm: false, acct: false };
async function sha256hex(s) {
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h1 = 0x811c9dc5,
    h2 = 0x1b873593;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 + c, 2246822519) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(4);
}
const meHash = async secret => (await sha256hex('mkm:' + String(secret || ''))).slice(0, 24);
function meLocal() {
  try {
    return JSON.parse(lsGet('mkm_me') || 'null') || {};
  } catch (e) {
    return {};
  }
}
/* 12-29 망령 「포켓몬 제작기도」(디스코드 로그인): 로그인했으면 계정에 붙은 서명을 쓴다. 처음이면 이 브라우저의 비밀구를 계정에 붙여 주인 표시가 이어진다.
   기억해 둔 것으로 먼저 그리고, 서버에 물어 달라졌을 때만 다시 그린다 */
async function meLoad() {
  const o = meLocal();
  const kept = window.OM_DC && OM_DC.signNow('mkm');
  meSet(kept || { name: String(o.name || ''), hash: o.secret ? await meHash(o.secret) : '' }, !!kept);
  const got = window.OM_DC && (await OM_DC.sign('mkm', o.secret, o.name));
  if (got && (got.hash !== ME.hash || got.name !== ME.name || !ME.acct)) meSet(got, true);
}
function meSet(sign, acct) {
  const gh = (window.MKM_CONFIG && MKM_CONFIG.gmHash) || '';
  ME.name = sign.hash ? sign.name : '';
  ME.hash = sign.hash;
  ME.gm = !!(gh && ME.hash === gh);
  ME.acct = acct;
  renderMe();
  if (S.ui.tab) refreshAll();
}
if (window.OM_DC) {
  OM_DC.onChange(() => {
    if ($('#me-dc')) closeModal();
    meLoad();
    shLoggedIn();
  });
}
function renderMe() {
  const b = $('#mebtn');
  if (!b) return;
  b.textContent = ME.hash ? (ME.gm ? 'GM · ' : '서명 · ') + (ME.name || '이름 없음') : '서명 없음';
  b.classList.toggle('on', !!ME.hash);
  b.title = ME.hash ? '비공개 설정에 쓰는 내 서명. 눌러서 바꾸기' : '비공개 트레이너를 만들거나 보려면 서명(이름 + 비밀구)을 적어 두세요';
}
/* 11-25 망령 「같이 보는 사람 지정」: 비공개 폴더에 co=[{h:서명 해시,n:이름}] — 주인 · GM 말고 여기 적힌 서명도 본다. 그 안(하위 폴더 포함)의 비공개 트레이너까지 같이 본다 */
const coHas = o => !!(ME.hash && o && Array.isArray(o.co) && o.co.some(c => c && c.h === ME.hash));
const canSee = o => !o || !o.priv || ME.gm || !!(ME.hash && o.owner === ME.hash) || coHas(o);
const canEditPriv = o => !o.priv || ME.gm || !!(ME.hash && o.owner === ME.hash) || !o.owner;
/* 11-12 08:02 망령 「포켓몬 1체만 숨기기 — 제작기 · 세션 노트 · 웹툴 셋 다, 다른 플레이어에게만 안 보이게」: 포켓몬 문서 p.priv · p.owner(켠 사람 서명). 주인(트레이너 · 포켓몬 서명) · GM 만 본다 */
const canSeeMon = (t, p) =>
  !p ||
  !p.priv ||
  ME.gm ||
  !!(
    ME.hash &&
    (p.owner === ME.hash || (t && t.owner === ME.hash))
  ); /* 서명(owner)이 없으면 GM 만 — 세션 노트에서 켤 때도 같은 브라우저의 제작기 서명을 owner 로 적는다 */
/* 10-24 망령: 폴더 안의 폴더 — 폴더에 parent(상위 폴더 id). 지워졌거나 고리가 생긴 parent 는 맨 위로 본다 */
const fById = id => (id ? S.folders.find(f => f.id === id) : null);
const fPar = f => {
  if (!f || !f.parent) return '';
  const p = fById(f.parent);
  if (!p) return '';
  let c = p,
    n = 0;
  while (c && n++ < 50) {
    if (c.id === f.id) return '';
    c = c.parent ? fById(c.parent) : null;
  }
  return p.id;
};
const fKids = pid => S.folders.filter(f => fPar(f) === (pid || ''));
const fDesc = id => {
  const out = [];
  const walk = p => {
    for (const k of fKids(p)) {
      out.push(k.id);
      walk(k.id);
    }
  };
  walk(id);
  return out;
};
const fPath = f => {
  const a = [];
  let c = f,
    n = 0;
  while (c && n++ < 50) {
    a.unshift(c.name || '이름 없는 폴더');
    c = fById(fPar(c));
  }
  return a.join(' › ');
};
const fVis = f => {
  let c = f,
    n = 0;
  while (c && n++ < 50) {
    if (!canSee(c)) return false;
    c = fById(fPar(c));
  }
  return true;
};
const fShare = f => {
  let c = f,
    n = 0;
  while (c && n++ < 50) {
    if (c.priv && ME.hash && (c.owner === ME.hash || coHas(c))) return true;
    c = fById(fPar(c));
  }
  return false;
}; /* 내가 주인이거나 같이 보는 사람인 비공개 폴더 안 */
const tVis = t => {
  const f = S.folders.find(f => f.id === tFolder(t));
  return (canSee(t) || fShare(f)) && fVis(f);
};
/* 폴더 고르기 목록: 나무 순서 · 들여쓰기 (skip = 그 폴더와 그 아래는 뺀다) */
function fTreeOpts(cur, skip) {
  const out = [];
  const no = new Set(skip ? [skip, ...fDesc(skip)] : []);
  const walk = (p, d) => {
    for (const f of fKids(p)) {
      if (no.has(f.id) || !fVis(f)) continue;
      out.push(
        `<option value="${esc(f.id)}" ${cur === f.id ? 'selected' : ''}>${'  '.repeat(d)}${d ? '└ ' : ''}${esc(f.name || '이름 없는 폴더')}</option>`
      );
      walk(f.id, d + 1);
    }
  };
  walk('', 0);
  return out.join('');
}
function openCo(o) {
  const draw = l => {
    const L = o.co || [];
    $('#co-list', l).innerHTML = L.length
      ? L.map(
          (c, i) =>
            `<div style="display:flex;align-items:center;gap:8px;padding:4px 0"><b>${esc(c.n || '이름 없음')}</b><span class="mono small faint">${esc(String(c.h).slice(0, 12))}…</span><span class="sp"></span><button class="btn sm ghost danger" data-codel="${i}">빼기</button></div>`
        ).join('')
      : '<p class="small muted" style="margin:0">아직 없습니다 — 주인과 GM 만 봅니다.</p>';
  };
  const l =
    openModal(`<div class="mhead"><h2>같이 보는 사람 · ${esc(o.name || '폴더')}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mbody"><p class="small muted" style="margin:0 0 8px">이 비공개 폴더(안의 폴더 · 비공개 트레이너 포함)를 같이 볼 사람의 <b>서명 코드</b>를 적습니다. 상대가 오른쪽 위 「서명」 창에서 「내 서명 코드 보기」를 눌러 나온 글자를 보내 주면 됩니다.</p>
   <div id="co-list" style="margin-bottom:10px"></div>
   <label class="lbl" for="co-n">이름<input id="co-n" maxlength="24" placeholder="표시 이름"></label>
   <label class="lbl" for="co-h" style="margin-top:8px">서명 코드<input id="co-h" class="mono" maxlength="128" placeholder="상대가 보내 준 코드"></label></div>
  <div class="mfoot"><span class="sp"></span><button class="btn pri" data-coadd>넣기</button></div>`);
  draw(l);
  l.addEventListener('click', e => {
    const d = e.target.closest('[data-codel]');
    if (d) {
      o.co = (o.co || []).filter((c, i) => i !== +d.dataset.codel);
      if (!o.co.length) delete o.co;
      save();
      draw(l);
      renderChar();
      return;
    }
    if (e.target.closest('[data-coadd]')) {
      const h = $('#co-h', l).value.trim(),
        n = $('#co-n', l).value.trim();
      if (!/^[0-9a-f]{16,128}$/i.test(h)) {
        toast('서명 코드가 아닙니다 — 상대의 「서명」 창에서 복사한 글자를 그대로 붙여 주세요');
        return;
      }
      if (h === o.owner) {
        toast('이미 주인입니다');
        return;
      }
      o.co = (o.co || []).filter(c => c.h !== h).concat([{ h, n }]);
      save();
      $('#co-h', l).value = '';
      $('#co-n', l).value = '';
      draw(l);
      renderChar();
      toast((n || '그 서명') + ' — 이제 이 폴더를 같이 봅니다');
      return;
    }
    if (e.target.closest('[data-x]')) closeModal();
  });
}
function openMe() {
  const o = meLocal();
  const l = openModal(`<div class="mhead"><h2>내 서명</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><div id="me-dc" hidden></div><p class="small muted" style="margin:0 0 8px">${
   ME.acct
     ? '이 서명은 로그인한 계정에 붙어 있어서 어느 기기에서든 그대로입니다. 비밀구는 예전에 쓰던 다른 서명으로 바꿔 붙일 때만 적으면 됩니다. 비공개로 둔 폴더·트레이너는 나와 GM 에게만 보입니다.'
     : '비공개로 둔 폴더·트레이너는 같은 비밀구를 적은 브라우저와 GM 에게만 보입니다. 이름은 표시용, 비밀구가 열쇠입니다. 다른 기기에서도 같은 비밀구를 적으면 내 것이 보입니다.'
 } (화면에서만 숨기는 방식이라 DB 자체가 비밀이 되지는 않습니다)</p>
  <label class="lbl" for="me-name">이름<input id="me-name" value="${esc(ME.name || o.name || '')}" maxlength="24" placeholder="표시 이름"></label>
  <label class="lbl" for="me-secret" style="margin-top:8px">비밀구<input id="me-secret" type="password" value="${esc(ME.acct ? '' : o.secret || '')}" maxlength="64" placeholder="${ME.acct ? '바꿔 붙일 때만' : '나만 아는 문장'}" autocomplete="off"></label>
  <p class="small" style="margin:10px 0 0"><button type="button" class="btn sm" id="me-fhide">🙈 보이는 폴더 고르기</button> <span class="faint">나와 상관없는 폴더를 이 브라우저에서 숨깁니다${FHIDE.count() ? ` (지금 ${FHIDE.count()}개 숨김)` : ''}</span></p>
  <p class="small faint" style="margin:8px 0 0">GM 은 config.js 의 gmHash 와 비밀구가 맞으면 전부 봅니다. <button type="button" class="btn sm" id="me-gmhash" title="비공개 폴더의 「🤝 같이 보는 사람」에 넣을 내 서명 코드 — 폴더 주인에게 보내 주세요">내 서명 코드 보기</button> <span class="mono small" id="me-gmout"></span></p></div>
 <div class="mfoot">${ME.acct ? '' : '<button class="btn ghost" data-x="clear">서명 지우기</button>'}<span class="sp"></span><button class="btn pri" data-x="ok">저장</button></div>`);
  $('#me-fhide', l).onclick = () => {
    closeModal();
    openFHide();
  };
  if (window.OM_DC) OM_DC.strip($('#me-dc', l), { tab: true });
  $('#me-gmhash', l).onclick = async () => {
    const secret = $('#me-secret', l).value;
    $('#me-gmout', l).textContent = ME.acct && !secret ? ME.hash : await meHash(secret);
  };
  l.addEventListener('click', async e => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const v = x.dataset.x;
    if (v === 'ok') {
      const name = $('#me-name', l).value.trim(),
        secret = $('#me-secret', l).value;
      if (!secret && !ME.acct) {
        toast('비밀구를 적어 주세요');
        return;
      }
      if (ME.acct) await OM_DC.sign('mkm', secret, name, true);
      if (secret) lsSet('mkm_me', JSON.stringify({ name, secret }));
      closeModal();
      await meLoad();
      toast(ME.gm ? 'GM 으로 서명했습니다' : '서명을 저장했습니다');
      return;
    }
    if (v === 'clear') {
      try {
        localStorage.removeItem('mkm_me');
      } catch (e) {}
      closeModal();
      await meLoad();
      return;
    }
    closeModal();
  });
}
document.addEventListener('click', e => {
  if (e.target.closest('#mebtn')) openMe();
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tip]');
  if (!b) return;
  openModal(
    `<div class="mhead"><h2>${esc(b.title || '설명')}</h2></div><div class="mbody"><p class="small" style="margin:0;line-height:1.6">${esc(b.dataset.tip)}</p></div><div class="mfoot"><span class="sp"></span><button class="btn pri" data-x>닫기</button></div>`
  ).addEventListener('click', ev => {
    if (ev.target.closest('[data-x]')) closeModal();
  });
});
/* ---------- 렌더: 캐릭터 ---------- */
const FOLDER_SVG =
  '<svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M2 5.5A1.5 1.5 0 0 1 3.5 4h4l1.6 1.8h7.4A1.5 1.5 0 0 1 18 7.3v7.2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 14.5z"/></svg>';
/* 트레이너가 속한 폴더 id ('' = 폴더 없음 · 지워진 폴더를 가리키면 폴더 없음으로 본다) */
const tFolder = t => (t.folder && S.folders.some(f => f.id === t.folder) ? t.folder : '');
const fOpen = fid => !(S.ui.fclosed || {})[fid || '_none'];
const trVisible = t =>
  tVis(t) &&
  (!S.folders.length ||
    (() => {
      let c = fById(tFolder(t)),
        n = 0;
      if (!c) return fOpen('');
      while (c && n++ < 50) {
        if (!fOpen(c.id)) return false;
        c = fById(fPar(c));
      }
      return true;
    })());
/* 10-24 망령: 폴더 머리를 카드 한 장으로 — 닫힌 폴더는 격자로 촘촘히, 연 폴더만 한 줄 전체. 꾸미기(색 · 아이콘 · 부제 · 무늬 · 배경 그림)는 트레이너 카드와 같은 틀 */
function folderHead(f, name, n, open, pv, kids) {
  const fid = f ? f.id : '',
    key = fid || '_none',
    d = (f && f.deco) || {},
    pk = n.reduce((a, [t]) => a + t.pokemon.length, 0);
  kids = kids || 0;
  const av =
    n
      .slice(0, 8)
      .map(
        ([t]) =>
          `<span class="fch" title="${esc(t.name || '')}"><span class="fav">${safeImg(t.image) ? `<img src="${safeImg(t.image)}" alt="" loading="lazy">` : esc([...(t.name || '?')][0] || '?')}</span><span class="fcn">${esc(t.name || '이름 없음')}</span></span>`
      )
      .join('') + (n.length > 8 ? `<span class="fch more">+${n.length - 8}</span>` : '') || '<span class="fch none">아직 트레이너가 없다</span>';
  const A = pv
    ? ''
    : ` data-ftog="${esc(key)}" data-fdrop="${esc(key)}" ${fid ? 'data-grab' : ''} tabindex="0" role="button" data-kbd aria-expanded="${open}" aria-label="${esc(name)} 폴더 펼치기/접기"`;
  return `<div class="tfh ftile tcard ${f ? tDecoCls(f) : ''} ${fid ? '' : 'fnone'} ${f && f.rule === 'misag' ? 'fmisag' : ''}" style="${f ? tDecoVars(f) : ''}"${A}><span class="caret">▸</span><span class="ficon">${d.icon ? `<b class="fem">${esc(d.icon)}</b>` : FOLDER_SVG}</span>
  <div class="fmain"><div class="fl1">${f && f.rule === 'misag' ? '<span class="fcrest" aria-hidden="true">MISAG<br>UNIV.</span>' : ''}<span class="fname${fid ? '' : ' muted'}">${esc(name)}</span>${f && F_RULE[f.rule] ? `<span class="kindb fmrule" title="${esc(F_RULE[f.rule].tip)}">${esc(F_RULE[f.rule].lab)}</span>` : ''}${fid ? FAV.btn('f', fid) : ''}${f && f.priv ? `<span class="kindb privchip" title="${esc('비공개 · ' + (f.ownerName || '') + (ME.gm ? ' (GM 열람)' : ''))}">🔒</span>` : ''}</div>${d.title ? `<div class="fsub">${esc(d.title)}</div>` : ''}<div class="fmeta" title="${esc((kids ? `하위 폴더 ${kids}개 · ` : '') + `트레이너 ${n.length}명 · 포켓몬 ${pk}체`)}">${kids ? `폴더 ${kids}개 · ${n.length}명 · ${pk}체` : `트레이너 ${n.length}명 · 포켓몬 ${pk}체`}</div></div>
  <div class="fbot"><div class="favs flist" data-n="${n.length}">${av}</div>
  ${pv ? '' : `<div class="facts"><button class="btn sm" data-act="addTin" data-f="${esc(fid)}" title="이 폴더에 트레이너 추가">+ 트레이너</button><button class="btn sm ghost" data-act="chkF" data-f="${esc(fid)}" title="이 폴더 트레이너 · 포켓몬의 ⚠ 경고를 한 화면에">점검</button>${fid ? `<button class="btn sm ghost fsubb" data-act="addFin" data-f="${esc(fid)}" title="이 폴더 안에 폴더 만들기">+ 폴더</button>` : ''}${fid ? `<span class="facts2"><button class="btn sm ghost fic" data-act="moveF" data-f="${esc(fid)}" title="다른 폴더 안으로 옮기기 · 맨 위로 꺼내기" aria-label="폴더 옮기기">📂</button>${folderRuleBtn(f)}<button class="btn sm ghost fic" data-act="decoF" data-f="${esc(fid)}" title="폴더 꾸미기 (색 · 아이콘 · 부제 · 무늬 · 배경 그림)" aria-label="폴더 꾸미기">🎨</button><button class="btn sm ghost fic" data-act="privF" data-f="${esc(fid)}" title="${f && f.priv ? '지금 비공개 — 눌러서 공개로' : '지금 공개 — 눌러서 비공개로 (만든 사람과 GM 에게만 보임)'}" aria-label="${f && f.priv ? '공개로' : '비공개로'}">${f && f.priv ? '🔒' : '🌐'}</button>${f && f.priv ? `<button class="btn sm ghost fic" data-act="coF" data-f="${esc(fid)}" title="${esc('같이 보는 사람 (' + ((f.co || []).map(c => c.n || '이름 없음').join(' · ') || '없음') + ') — 주인 말고 이 폴더를 볼 서명을 적는다')}" aria-label="같이 보는 사람">🤝${(f.co || []).length || ''}</button>` : ''}<button class="btn sm ghost fic" data-act="renF" data-f="${esc(fid)}" title="이름 바꾸기" aria-label="이름 바꾸기">✏️</button><button class="btn sm ghost fic danger" data-act="delF" data-f="${esc(fid)}" title="폴더 삭제 (안의 트레이너는 「폴더 없음」으로)" aria-label="폴더 삭제">🗑</button></span>` : ''}</div>`}</div></div>`;
}
/* ---------- 즐겨찾기 (10-26 망령): 폴더 · 트레이너에 ★ → 왼쪽 레일에서 바로 가기. 이 브라우저(localStorage mkm_fav)에만 ---------- */
const FAV = {
  get() {
    try {
      return JSON.parse(localStorage.getItem('mkm_fav') || '[]') || [];
    } catch (e) {
      return [];
    }
  },
  set(v) {
    lsSet('mkm_fav', JSON.stringify(v));
  },
  has(k, id) {
    return this.get().some(f => f.k === k && f.id === id);
  },
  toggle(k, id) {
    const L = this.get();
    const i = L.findIndex(f => f.k === k && f.id === id);
    if (i >= 0) L.splice(i, 1);
    else L.push({ k, id });
    this.set(L);
    toast(i >= 0 ? '즐겨찾기에서 뺐습니다' : '즐겨찾기에 넣었습니다 ★');
    renderChar();
  },
  btn(k, id) {
    const on = this.has(k, id);
    return `<button type="button" class="favstar${on ? ' on' : ''}" data-act="fav" data-fk="${k}" data-fid="${esc(id)}" title="${on ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기'}" aria-label="즐겨찾기">${on ? '★' : '☆'}</button>`;
  },
  label(f) {
    if (f.k === 'f') {
      const x = fById(f.id);
      return x ? x.name || '폴더' : null;
    }
    const t = S.trainers.find(t => t.id === f.id);
    return t ? t.name || '트레이너' : null;
  },
  go(f) {
    S.ui.fclosed = S.ui.fclosed || {};
    const openChain = fid => {
      let c = fById(fid),
        n = 0;
      while (c && n++ < 50) {
        delete S.ui.fclosed[c.id];
        c = c.parent ? fById(c.parent) : null;
      }
    };
    if (f.k === 'f') {
      openChain(f.id);
    } else {
      const t = S.trainers.find(t => t.id === f.id);
      if (!t) return toast('그 트레이너가 없습니다');
      if (t.folder) openChain(t.folder);
      else delete S.ui.fclosed._none;
      t.open = true;
    }
    if (innerWidth < 1500 && localStorage.getItem('mkm_fav_open') === '1')
      lsSet('mkm_fav_open', '0'); /* 11-03: 좁은 화면에선 레일이 본문 위에 떠 있으니 가고 나면 접는다 */
    save();
    renderChar();
    requestAnimationFrame(() => {
      const el = f.k === 'f' ? document.querySelector(`.tfold[data-fold="${CSS.escape(f.id)}"]`) : document.getElementById('tr-' + f.id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.add('favflash');
        setTimeout(() => el.classList.remove('favflash'), 1400);
      }
    });
  },
  rail() {
    const L = this.get()
      .map(f => ({ f, lab: this.label(f) }))
      .filter(x => x.lab != null);
    const sv = localStorage.getItem('mkm_fav_open');
    const vis = sv ? sv !== '0' : innerWidth >= 1900; /* 11-03: 펼친 레일(210px)이 main 바깥 여백에 들어가는 폭부터 기본 펼침 */
    return `<aside id="mkFav" class="${vis ? '' : 'closed'}"><button type="button" class="favh" data-act="favtog" title="즐겨찾기 접기 · 펴기">★ 즐겨찾기 <small>${L.length}</small></button>${vis ? `<div class="favl">${L.map((x, i) => `<button type="button" class="favi" data-act="favgo" data-i="${i}"><i>${x.f.k === 'f' ? '📁' : '🧑'}</i><span>${esc(x.lab)}</span><em data-act="favdel" data-i="${i}" title="빼기">×</em></button>`).join('') || '<div class="small faint" style="padding:8px 10px;line-height:1.5">폴더 · 트레이너 머리의 ☆ 를 누르면 여기 모입니다. 누르면 바로 갑니다.</div>'}</div>` : ''}</aside>`;
  }
};
/* ---------- 10-28 망령: 나와 상관없는 폴더 숨기기 — 이 브라우저(localStorage mkm_fhide)에만. 숨긴 폴더는 그 아래 폴더 · 트레이너까지 캐릭터 시트에서 안 보인다 ---------- */
const FHIDE = {
  get() {
    try {
      return JSON.parse(localStorage.getItem('mkm_fhide') || '[]') || [];
    } catch (e) {
      return [];
    }
  },
  set(v) {
    lsSet('mkm_fhide', JSON.stringify(v));
  },
  has(id) {
    return this.get().includes(id || '_none');
  },
  toggle(id, on) {
    id = id || '_none';
    const L = this.get().filter(x => x !== id);
    if (on) L.push(id);
    this.set(L);
  },
  count() {
    const L = this.get();
    return L.filter(id => id === '_none' || fById(id)).length;
  }
};
function openFHide() {
  const rows = [];
  const walk = (p, d) => {
    for (const f of fKids(p)) {
      if (!fVis(f)) continue;
      rows.push([f.id, f.name || '이름 없는 폴더', d]);
      walk(f.id, d + 1);
    }
  };
  walk('', 0);
  rows.push(['', '폴더 없음', 0]);
  const n = id => {
    const ids = id ? [id, ...fDesc(id)] : [''];
    return S.trainers.filter(t => tVis(t) && ids.includes(tFolder(t))).length;
  };
  const l = openModal(`<div class="mhead"><h2>보이는 폴더 고르기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><p class="small muted" style="margin:0 0 8px">체크를 끈 폴더는 이 브라우저의 캐릭터 시트에서 숨깁니다 (안의 폴더 · 트레이너까지). 지우는 게 아니라 다른 사람 화면과 오레마스에는 그대로 보입니다.</p>
  <div class="row" style="gap:6px;margin:0 0 6px"><button type="button" class="btn sm ghost" data-fh="all">모두 보이기</button><button type="button" class="btn sm ghost" data-fh="none">모두 숨기기</button></div>
  <div class="fhlist">${rows.map(([id, nm, d]) => `<label class="fhrow" style="padding-left:${d * 18}px"><input type="checkbox" data-fhid="${esc(id)}" ${FHIDE.has(id) ? '' : 'checked'}> ${d ? '└ ' : ''}📁 ${esc(nm)} <small class="faint">${n(id)}명</small></label>`).join('')}</div></div>
 <div class="mfoot"><span class="sp"></span><button class="btn pri" data-x>확인</button></div>`);
  l.addEventListener('change', e => {
    const c = e.target.closest('[data-fhid]');
    if (!c) return;
    FHIDE.toggle(c.dataset.fhid, !c.checked);
    renderChar();
  });
  l.addEventListener('click', e => {
    const a = e.target.closest('[data-fh]');
    if (a) {
      const hide = a.dataset.fh === 'none';
      l.querySelectorAll('[data-fhid]').forEach(c => {
        c.checked = !hide;
        FHIDE.toggle(c.dataset.fhid, hide);
      });
      renderChar();
      return;
    }
    if (e.target.closest('[data-x]')) closeModal();
  });
}
function renderChar() {
  ensureCampus();
  ensureMisagNpc();
  if (misagSync()) save();
  const root = $('#v-char');
  if ((EMB.t || EMB.nu) && embRender(root)) return;
  const inF = fid => S.trainers.map((t, ti) => [t, ti]).filter(([t]) => tFolder(t) === fid && tVis(t));
  const hiddenN = S.trainers.filter(t => !tVis(t)).length;
  /* 11-03: 이름 검색 — 폴더를 가로질러 트레이너 · 포켓몬 이름이 맞는 카드만 (맞는 포켓몬만 남기고 나머지 포켓몬 칸은 숨긴다) */
  const cq = CQ.trim().toLowerCase();
  let hitP = null,
    hitT = null;
  let body;
  if (cq) {
    hitT = new Set();
    hitP = new Set();
    const M = [];
    S.trainers.forEach((t, ti) => {
      if (!tVis(t)) return;
      const tn = String(t.name || '')
        .toLowerCase()
        .includes(cq);
      const ps = t.pokemon.filter(
        p =>
          canSeeMon(t, p) &&
          String(p.name || '')
            .toLowerCase()
            .includes(cq)
      );
      if (tn) hitT.add(t.id);
      for (const p of ps) hitP.add(p.id);
      t._q = !!(tn || ps.length);
      if (t._q) M.push([t, ti]);
    });
    body = `<p class="small muted" style="margin:0 0 8px">「${esc(CQ.trim())}」 — 트레이너 ${hitT.size}명 · 포켓몬 ${hitP.size}체${M.length ? '' : ' · 맞는 카드가 없습니다'}</p><div id="trs" data-sort="trainers" data-fid="">${M.map(([t, ti]) => trainerHTML(t, ti)).join('')}</div>`;
  } else {
    for (const t of S.trainers) delete t._q;
    if (!S.folders.length)
      body = `<div id="trs" data-sort="trainers" data-fid="">${S.trainers.map((t, ti) => (tVis(t) ? trainerHTML(t, ti) : '')).join('') || '<div class="empty">트레이너가 없습니다. 「+ 트레이너」를 눌러 시작하세요.</div>'}</div>`;
    else {
      /* 10-24 망령: 폴더 안의 폴더 — 연 폴더 안에 하위 폴더 카드 격자, 그 아래 트레이너. 닫힌 카드의 얼굴 · 수는 하위 폴더까지 다 센다 */
      const grp = (fid, name) => {
        const f = fById(fid);
        if (f && !fVis(f)) return '';
        if (FHIDE.has(fid)) return '';
        const n = inF(fid),
          open = fOpen(fid),
          key = fid || '_none';
        const kids = fid ? fKids(fid).filter(fVis) : [];
        const all = fid ? n.concat(...fDesc(fid).map(inF)) : n;
        return `<div class="tfold ${open ? 'open' : ''} ${f && f.priv ? 'priv' : ''} ${f && fPar(f) ? 'sub' : ''}" ${fid ? `data-si="${S.folders.indexOf(f)}"` : ''} data-fold="${esc(key)}">${folderHead(f, name, all, open, 0, kids.length)}
   ${open ? `${kids.length ? `<div class="tsubf" data-sort="folders">${kids.map(k => grp(k.id, k.name || '이름 없는 폴더')).join('')}</div>` : ''}<div class="tfb" data-sort="trainers" data-fid="${esc(fid)}">${n.map(([t, ti]) => trainerHTML(t, ti)).join('')}</div>` : ''}</div>`;
      };
      body = `<div id="trs" data-sort="folders">${fKids('')
        .map(f => grp(f.id, f.name || '이름 없는 폴더'))
        .join('')}${grp('', '폴더 없음')}</div>`;
    }
  }
  /* 11-03 감우 (20번 검토 편의 9): 소개 문단은 처음 한 번만 펼쳐 보이고 그 뒤엔 「소개 ▸」 로 접어 둔다 (이 브라우저) · 단추 넷은 좁은 화면에서 한 줄 가로 스크롤 */
  const introOpen = INTRO.first || localStorage.getItem('mkm_intro_open') === '1';
  root.innerHTML = `${hiddenN ? `<p class="small faint" style="margin:0 0 8px">🔒 비공개라서 안 보이는 트레이너 ${hiddenN}명 (내 것이면 「서명」에 같은 비밀구를 적으세요)</p>` : ''}<div class="intro ${introOpen ? '' : 'fold'}"><h1>캐릭터 시트 <button type="button" class="introtog" data-act="introtog" aria-expanded="${introOpen}" title="${introOpen ? '소개 접기' : '소개 보기'}">소개 ${introOpen ? '▾' : '▸'}</button></h1>${introOpen ? `<p>트레이너 폴더마다 자질·포인트·PT 서머리를 관리하고, 그 아래에 포켓몬 시트를 자유롭게 추가합니다. 「+ 폴더」로 세션별 대분류를 만들고 트레이너를 끌어다 넣을 수 있습니다. ${SH.on ? '모든 내용은 공유 DB에 자동 저장되어, 링크를 아는 사람 모두가 같이 보고 고칩니다.' : '모든 내용은 이 브라우저에 자동 저장됩니다.'}</p>` : ''}
 <span class="ibtns"><button class="btn pri" data-act="addT">+ 트레이너</button><button class="btn" data-act="addF">+ 폴더</button>${S.folders.length ? `<button class="btn ghost" data-act="fhide" title="나와 상관없는 폴더를 이 브라우저에서 숨기기">🙈 보이는 폴더${FHIDE.count() ? ` <small>(${FHIDE.count()}개 숨김)</small>` : ''}</button>` : ''}<button class="btn" data-act="impText">복사용 텍스트 붙여넣기</button></span><span class="csearch"><input type="search" id="cq" value="${esc(CQ)}" placeholder="이름 검색 (트레이너 · 포켓몬)" autocomplete="off" aria-label="트레이너 · 포켓몬 이름 검색">${cq ? '<button type="button" class="btn sm ghost" data-act="cqClear" title="검색 지우기">✕</button>' : ''}</span></div>
 ${body}${cq ? '' : FAV.rail()}`;
  if (cq) {
    for (const el of root.querySelectorAll('article.pk')) {
      const sec = el.closest('section.folder');
      const tid = sec ? sec.id.slice(3) : '';
      if (!hitP.has(el.id.slice(3)) && !hitT.has(tid)) el.style.display = 'none';
    }
  }
  fitFlist(root);
}
let CQ = '',
  cqT = null;
const INTRO = { first: localStorage.getItem('mkm_intro_open') == null };
if (INTRO.first) lsSet('mkm_intro_open', '0'); /* 처음 연 날엔 소개를 펼친 채로, 다음부터는 접힘 */
document.addEventListener('input', e => {
  if (!e.target.matches || !e.target.matches('#cq')) return;
  CQ = e.target.value;
  clearTimeout(cqT);
  cqT = setTimeout(() => {
    renderChar();
    const n = $('#cq');
    if (n) {
      n.focus();
      try {
        n.setSelectionRange(n.value.length, n.value.length);
      } catch (_) {}
    }
  }, 250);
});
/* 폴더 카드 트레이너 칩: 한 줄에 이름까지 안 들어가면 얼굴만 (10-24 망령) — 글꼴이 늦게 오거나 창 크기가 바뀌면 다시 잰다 */
function fitFlist(root) {
  const over = l => l.scrollWidth > l.clientWidth + 1;
  const run = () =>
    (root || document).querySelectorAll('.ftile .flist').forEach(l => {
      l.classList.remove('ico');
      l.querySelectorAll('.fch.fx').forEach(x => x.remove());
      const ch = [...l.querySelectorAll('.fch:not(.more):not(.none)')];
      ch.forEach(x => (x.style.display = ''));
      const mo = l.querySelector('.fch.more');
      if (mo) mo.style.display = '';
      if (!l.clientWidth || !over(l)) return;
      l.classList.add('ico');
      if (!over(l)) return;
      const tot = +l.dataset.n || ch.length;
      const x = document.createElement('span');
      x.className = 'fch more fx';
      l.append(x);
      if (mo) mo.style.display = 'none';
      let vis = ch.length;
      while (vis > 1) {
        ch[--vis].style.display = 'none';
        x.textContent = '+' + (tot - vis);
        if (!over(l)) break;
      }
    });
  run();
  setTimeout(run, 350);
}
{
  let ft = null;
  addEventListener('resize', () => {
    clearTimeout(ft);
    ft = setTimeout(() => {
      const r = document.getElementById('v-char');
      if (r) fitFlist(r);
    }, 150);
  });
}
/* 이름 입력 창 */
function askText(title, label, val = '') {
  return new Promise(res => {
    const l = openModal(
      `<div class="mhead"><h2>${esc(title)}</h2></div><div class="mbody"><label class="lbl" for="ask-txt">${esc(label)}<input id="ask-txt" value="${esc(val)}" maxlength="60" autocomplete="off"></label></div><div class="mfoot"><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" data-x="ok">확인</button></div>`,
      { onClose: () => res(null) }
    );
    const inp = $('#ask-txt', l);
    setTimeout(() => {
      inp.focus();
      inp.select();
    }, 40);
    const done = ok => {
      layers[layers.length - 1].onClose = null;
      closeModal();
      res(ok ? inp.value.trim() || null : null);
    };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        done(true);
      }
    });
    l.addEventListener('click', e => {
      const x = e.target.dataset.x;
      if (x) done(x === 'ok');
    });
  });
}
/* 11-03: 포켓몬을 다른 트레이너로 옮기기 / 복사 — 돌려줌 {tid, copy} · null = 취소 */
function askMoveP(T, P) {
  return new Promise(res => {
    const L = S.trainers.filter(t => t !== T && tVis(t));
    const fname = t => {
      const f = fById(tFolder(t));
      return f ? f.name || '이름 없는 폴더' : '폴더 없음';
    };
    const l = openModal(
      `<div class="mhead"><h2>「${esc(P.name || '이름 없음')}」 옮기기 / 복사</h2></div><div class="mbody">${
        L.length
          ? `<label class="lbl">대상 트레이너<select data-mt style="width:100%">${L.map(t => `<option value="${esc(t.id)}">${esc(t.name || '이름 없음')} — ${esc(fname(t))} · ${t.pokemon.length}체</option>`).join('')}</select></label>
 <div class="row small" style="gap:14px;margin-top:8px"><label class="row" style="gap:4px"><input type="radio" name="mvmode" value="move" checked>옮기기 (${esc(T.name || '이름 없음')}에게서 빠진다)</label><label class="row" style="gap:4px"><input type="radio" name="mvmode" value="copy">복사 (양쪽에 남는다)</label></div>`
          : '<p class="muted" style="margin:0">옮길 수 있는 다른 트레이너가 없습니다</p>'
      }</div><div class="mfoot"><span class="sp"></span><button class="btn" data-x="no">취소</button>${L.length ? '<button class="btn pri" data-x="ok">확인</button>' : ''}</div>`,
      { onClose: () => res(null) }
    );
    l.addEventListener('click', e => {
      const x = e.target.dataset.x;
      if (!x) return;
      layers[layers.length - 1].onClose = null;
      const tid = x === 'ok' ? $('[data-mt]', l).value : '';
      const copy = x === 'ok' && ($('input[name="mvmode"]:checked', l) || {}).value === 'copy';
      closeModal();
      res(x === 'ok' && tid ? { tid, copy } : null);
    });
  });
}
const delHint = () =>
  '<br><span class="small muted">지운 직후 5초 안에는 「실행 취소」로' +
  (SH.on && SH.canWrite ? ', 그 뒤에는 「파일 ▾ → 최근 지운 것」에서 (30일)' : '') +
  ' 되살릴 수 있습니다</span>';
/* 11-03 감우 (20번 검토 편의 11): 지운 것을 메모리에 들고 있다가 5초 안에 되돌린다. 되살리면 save() → shWant 에 다시 들어가 공유 DB 에도 그대로 다시 올라간다 */
function undoDel(msg, restore) {
  toastAct(msg, '실행 취소', restore);
}
function rkChip(q, r) {
  return `<span class="rk">${q[0]}<b style="background:${gcol(r)}">${esc(r)}</b></span>`;
}
/* 알그룹 선택지: 올드 타입 일람(실기 포켓몬)에 나오는 알그룹, 원작 도감 순 */
const EGG_ORDER = [
  '괴수',
  '수중1',
  '벌레',
  '비행',
  '육상',
  '요정',
  '식물',
  '인간형',
  '수중3',
  '광물',
  '부정형',
  '수중2',
  '메타몽',
  '드래곤',
  '알미발견'
];
function eggOpts() {
  const g = new Set();
  for (const r of (S.db && S.db.old) || []) for (const x of [r[8], r[9]]) if (x && x !== '-') g.add(String(x).trim());
  const o = i => {
    const k = EGG_ORDER.indexOf(i);
    return k < 0 ? 99 : k;
  };
  return ['-', ...[...g].sort((a, b) => o(a) - o(b) || KO.compare(a, b))];
}
function sel(path, val, opts, o = {}) {
  return `<select data-p="${esc(path)}" ${o.id ? `id="${esc(o.id)}"` : ''} ${o.style ? `style="${o.style}"` : ''}>${opts.map(v => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(v)}</option>`).join('')}${val && !opts.includes(val) ? `<option value="${esc(val)}" selected>${esc(val)}</option>` : ''}</select>`;
}
/* 11-30 망령 「제작기나 세션노트에서 시트에 크기 설정도 할 수 있게」: 포켓몬 크기 — 보통('') · 대형 · 거대. 웹툴 배틀 카드가 크기대로 커진다 */
const POKE_SIZES = [
  ['', '보통'],
  ['대형', '대형 — 배틀 카드 그림이 커짐'],
  ['거대', '거대 — 빈 옆 에리어까지 차지']
];
function sizeSel(P, p, id) {
  const opts = POKE_SIZES.map(([v, l]) => `<option value="${v}" ${(p.size || '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `<label class="lbl" for="sz-${id}" title="웹툴 배틀에서 카드 모양이 달라진다 (룰은 그대로)">크기<select data-p="${P}.size" id="sz-${id}">${opts}</select></label>`;
}
function inp(path, val, o = {}) {
  return `<input data-p="${esc(path)}" value="${esc(val ?? '')}" ${o.id ? `id="${esc(o.id)}"` : ''} ${o.w ? `style="width:${o.w}"` : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.num ? 'inputmode="decimal"' : ''} ${o.list ? `list="${o.list}"` : ''}>`;
}
/* 12-06 망령 「마술의장」: 고유 포텐셜과 따로 한 칸 — 고유 포텐셜 수에 세지 않는다. 의장 목록 · 효과 글은 fx 의 MCODES 하나 (웹툴 지시창에서 고유 포텐셜처럼 발동) */
function mcodeHtml(t, ti) {
  const L = (fxReady() && window.OM_FX.MCODES) || [];
  const cur = t.mcode || '';
  const hit = L.find(x => x.name === cur);
  const opts = [['', '없음'], ...L.map(x => [x.name, x.name])];
  if (cur && !hit) opts.push([cur, cur + ' (목록에 없음)']);
  const desc = hit ? `<p class="small" style="margin:6px 0 0;white-space:pre-line">${esc(hit.eff)}</p>` : '';
  const wait = L.length
    ? ''
    : `<span class="small faint">${FXST === 'fail' ? '효과 엔진을 불러오지 못했습니다 — 「구문 ⟳」' : '효과 엔진을 불러오는 중…'}</span>`;
  return `<h3>『마술의장』<span class="small muted" style="font-weight:400">고유 포텐셜 수에 세지 않음 · 웹툴 지시창에서 고유 포텐셜처럼 발동</span></h3>
  <label class="lbl" for="mc-${ti}">의장<select data-p="T.${ti}.mcode" id="mc-${ti}">${opts
    .map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`)
    .join('')}</select></label>${wait}${desc}`;
}
/* 『고유 포텐셜』 카드 — 트레이너의 얼굴이라 크게: 색 · 아이콘 · 부제(칭호)로 꾸민다 (u.color · u.icon · u.sub, 오레마스 시트 카드도 같은 색으로) */
const UQ_COL = ['#7b4fd6', '#d6336c', '#e8590c', '#e0a800', '#2f9e44', '#0c8599', '#1c7ed6', '#495057'];
/* 11-25 망령 「제목 글씨가 색을 그대로 따라가면 가시성 박살 — 검정 아니면 흰색」: 바탕 색의 밝기로 글자색을 검정/흰색 중에서 */
function fgOn(c) {
  const h = String(c || '')
    .trim()
    .replace('#', '');
  const x =
    h.length === 3
      ? h
          .split('')
          .map(z => z + z)
          .join('')
      : h.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(x)) return '#fff';
  const r = parseInt(x.slice(0, 2), 16),
    g = parseInt(x.slice(2, 4), 16),
    b = parseInt(x.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 >= 150 ? '#111' : '#fff';
}
function uqCard(u, i, ti) {
  const c = safeCss(u.color) || UQ_COL[0];
  return `<div class="uqc ${u.name ? '' : 'vac'}" style="--uc:${c};--ucf:${fgOn(c)}" tabindex="0" role="button" data-kbd data-act="editU" data-i="${ti}" data-j="${i}"><div class="uqh"><span class="uqs">UNIQUE ${i + 1}</span>${u.icon ? `<span class="uqi">${esc(u.icon)}</span>` : ''}<div class="uqt"><b class="uqn">${esc(u.name || '비어 있음 · 눌러서 작성')}</b>${u.sub ? `<span class="uqsub">${esc(u.sub)}</span>` : ''}</div><span class="sp"></span><button type="button" class="btn sm ghost" data-act="decoU" data-i="${ti}" data-j="${i}" title="색 · 아이콘 · 부제 꾸미기">🎨 꾸미기</button><button type="button" class="btn sm ghost" data-act="delU" data-i="${ti}" data-j="${i}" aria-label="삭제">✕</button></div>${u.name && u.eff ? `<div class="uqe">${rich(u.eff)}</div>` : ''}</div>`;
}
function openUqDeco(T, j, done) {
  const u = T.unique[j];
  if (!u) return;
  const st = { color: safeCss(u.color) || UQ_COL[0], icon: u.icon || '', sub: u.sub || '' };
  const l = openModal(`<div class="mhead"><h2>고유 포텐셜 꾸미기</h2></div><div class="mbody"><div class="uqprev" data-uqprev></div>
  <div class="lbl" style="margin-top:12px">색</div><div class="row uqsw" style="gap:6px;align-items:center">${UQ_COL.map(c => `<button type="button" class="uqsw1" data-uc="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<label class="small muted row" style="gap:4px">직접<input type="color" data-ucc value="${st.color.length === 7 ? st.color : '#7b4fd6'}"></label></div>
  <div class="lbl" style="margin-top:10px">타입 색</div><div class="row uqty" style="gap:4px;flex-wrap:wrap">${S.db.types
    .map(x => x[0])
    .filter(x => x && x !== '-' && tyCol(x))
    .map(
      x =>
        `<button type="button" class="uqty1" data-uc="${tyCol(x)}" style="background:${tyCol(x)};color:${(typeInfo(x) && safeCss(typeInfo(x)[2])) || '#fff'}">${esc(x)}</button>`
    )
    .join('')}</div>
  <label class="lbl" style="margin-top:10px">아이콘 <span class="small faint">이모지나 글자 1~2개 (예: ✦ 🜂 龍)</span><input data-uci value="${esc(st.icon)}" maxlength="4" autocomplete="off"></label>
  <label class="lbl" style="margin-top:8px">부제 · 칭호 <span class="small faint">이름 아래 작게 (예: 하늘을 가르는 자)</span><input data-ucs value="${esc(st.sub)}" maxlength="40" autocomplete="off"></label></div>
  <div class="mfoot"><button class="btn ghost" data-ucr>기본으로</button><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" data-x="ok">저장</button></div>`);
  const pv = () => {
    $('[data-uqprev]', l).innerHTML = uqCard(Object.assign({}, u, st), j, -1).replace(/<button[^>]*>.*?<\/button>/g, '');
    l.querySelectorAll('[data-uc]').forEach(x => x.classList.toggle('on', x.dataset.uc === st.color));
  };
  pv();
  l.querySelectorAll('[data-uc]').forEach(
    x =>
      (x.onclick = () => {
        st.color = x.dataset.uc;
        $('[data-ucc]', l).value = st.color;
        pv();
      })
  );
  $('[data-ucc]', l).oninput = e => {
    st.color = e.target.value;
    pv();
  };
  $('[data-uci]', l).oninput = e => {
    st.icon = e.target.value.trim();
    pv();
  };
  $('[data-ucs]', l).oninput = e => {
    st.sub = e.target.value.trim();
    pv();
  };
  $('[data-ucr]', l).onclick = () => {
    st.color = UQ_COL[0];
    st.icon = '';
    st.sub = '';
    $('[data-uci]', l).value = '';
    $('[data-ucs]', l).value = '';
    pv();
  };
  $('[data-x="no"]', l).onclick = () => closeModal();
  $('[data-x="ok"]', l).onclick = () => {
    if (st.color && st.color !== UQ_COL[0]) u.color = st.color;
    else delete u.color;
    if (st.icon) u.icon = st.icon;
    else delete u.icon;
    if (st.sub) u.sub = st.sub;
    else delete u.sub;
    closeModal();
    done();
  };
}
/* 10-22 망령: 트레이너 카드 — 꾸미기(색 · 칭호 · 배경 그림 · 무늬) · 소지 포켓몬 초상 6칸 · 고유 포텐셜 */
const cssu = s => String(s ?? '').replace(/[\s"'()\\<>]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
const TD_PAT = [
  ['', '기본 (옅은 볼 마크)'],
  ['none', '무늬 없음'],
  ['stripe', '줄무늬'],
  ['dot', '점'],
  ['grid', '격자'],
  ['wave', '물결']
]; /* 11-03 (20번 검토 연출 3): 꾸미기 없는 카드도 옅은 볼 마크 — 끄려면 「무늬 없음」 */
function tDecoVars(t) {
  const d = t.deco || {};
  const c = safeCss(d.color);
  const bg = safeImg(d.bg);
  return [c ? `--tc:${c}` : '', bg ? `--tbg:url('${cssu(bg)}')` : ''].filter(Boolean).join(';');
}
function tDecoCls(t) {
  const d = t.deco || {};
  return [safeCss(d.color) ? 'tdc' : '', safeImg(d.bg) ? 'tdb' : '', TD_PAT.some(x => x[0] && x[0] === d.pat) ? 'tdp-' + d.pat : '']
    .filter(Boolean)
    .join(' ');
}
/* 12-31 망령 「8체까지 되게 해」: 카드에 8체까지 보인다 — 미사그는 PL 포켓몬 6 + 각성체 2 (빈칸은 예전처럼 기본 수까지만) */
const TEAM_MAX = 8;
const MISAG_PL_MAX = 6;
function tPartyHTML(t, ti) {
  const ms = t.pokemon.slice(0, TEAM_MAX);
  if (!ms.length && !isMisag(t)) return '';
  const ring = p => {
    const a = tyCol(p.t1) || 'var(--sunk2)',
      b = tyCol(p.t2) || a;
    return `background:conic-gradient(${a} 0 50%,${b} 50% 100%)`;
  };
  const one = (p, j) =>
    `<button type="button" class="tpm ${p.partner ? 'ptn' : ''} ${onBench(p) ? 'bench' : ''}" data-act="tpk" data-i="${ti}" data-j="${j}" title="${esc((p.name || '(이름 없음)') + ' · ' + [p.t1, p.t2].filter(x => x && x !== '-').join('/') + (p.partner ? ' · 파트너' : ''))}"><span class="tpr" style="${ring(p)}"><span class="tpi">${safeImg(p.image) ? `<img src="${safeImg(p.image)}" alt="" loading="lazy">` : `<b>${esc([...(p.name || '?')][0] || '?')}</b>`}</span></span>${p.partner ? '<i class="tps">★</i>' : ''}<small>${esc(p.name || '')}</small>${baseTot(p) ? `<em class="tpc ${prCls(prideOf(p))}" title="프라이드 ${esc(prideOf(p))} · 통솔점 ${prideCost(t, p)}${(p.partner || soloN(t) === 2) && prideCost(t, p) < pnum((prRow(prideOf(p)) || [])[1], 0) ? ' (파트너 할인)' : ''}"><b>${esc(prideOf(p))}</b><i>${prideCost(t, p)}</i></em>` : ''}${awOf(t, p) ? `<i class="tpaw ${awOf(t, p)}">${awOf(t, p) === 'free' ? '대가' : '보조'}</i>` : ''}</button>`;
  const empty = n =>
    Array.from(
      { length: Math.max(0, n) },
      () => '<span class="tpm empty"><span class="tpr"><span class="tpi"></span></span><small>&nbsp;</small></span>'
    ).join('');
  /* 10-28 망령: 미사그 대학 — PL 4체 | 각성체 2체 칸을 나눈다 (대가는 카드 맨 아래 한 줄 — tPenHTML) */
  if (isMisag(t)) {
    const all = t.pokemon.map((p, j) => [p, j]);
    const pl = all.filter(([p]) => !awOf(t, p)),
      aw = all.filter(([p]) => awOf(t, p));
    return `<div class="tparty tpmis" aria-label="소지 포켓몬"><div class="tpg"><span class="tpgl">PL <b>${pl.length}</b>/${MISAG_PL_MAX}</span><div class="tpgr">${pl
      .slice(0, MISAG_PL_MAX)
      .map(([p, j]) => one(p, j))
      .join(
        ''
      )}${empty(4 - pl.length)}${pl.length > MISAG_PL_MAX ? `<span class="tpm more">+${pl.length - MISAG_PL_MAX}</span>` : ''}</div></div><div class="tpg aw"><span class="tpgl">각성체 <b>${aw.length}</b>/2</span><div class="tpgr">${aw
      .slice(0, 2)
      .map(([p, j]) => one(p, j))
      .join('')}${empty(2 - aw.length)}</div></div></div>`;
  }
  return `<div class="tparty" aria-label="소지 포켓몬">${ms.map((p, j) => one(p, j)).join('')}${empty(6 - ms.length)}</div>`;
}
/* 12-31 망령 「대가 ui가 배열을 완전히 깨뜨리고 있잖아」: 대가 글이 길어 카드 높이와 칸 줄을 밀었다 → 파티 칸에서 빼서 카드 폭을 다 쓰는 한 줄로 (넘치면 …, 전체 글은 말풍선과 펼친 시트에) */
function tPenHTML(t) {
  return misagPenLines(t).length ? misagPenHTML(t, 'tc') : '';
}
function tUqHTML(t, ti) {
  const U = (t.unique || []).map((u, j) => ({ u, j })).filter(x => x.u && x.u.name && x.u.name.trim());
  if (!U.length) return '';
  return `<div class="tuql">${U.slice(0, 3)
    .map(({ u, j }) => {
      const c = safeCss(u.color) || UQ_COL[0];
      return `<button type="button" class="tuqc" style="--uc:${c}" data-act="tuq" data-i="${ti}" data-j="${j}" title="${esc(
        String(u.eff || '')
          .replace(/<br\s*\/?>/gi, ' ')
          .slice(0, 300)
      )}"><em>${u.icon ? esc(u.icon) : 'UNIQUE'}</em><b>${esc(u.name)}</b>${u.sub ? `<small>${esc(u.sub)}</small>` : ''}</button>`;
    })
    .join(
      ''
    )}${U.length > 3 ? `<button type="button" class="tuqc more" data-act="tuq" data-i="${ti}" data-j="${U[3].j}" title="나머지 고유 포텐셜 보기">+${U.length - 3}</button>` : ''}</div>`;
}
/* 10-22 망령: 트레이너 카드의 고유 칩 → 고유 정보창. 위쪽 단추로 다른 고유로 넘기고, 편집 · 꾸미기로 바로 간다 */
function openUqInfo(T, j) {
  const U = (T.unique || []).map((u, k) => ({ u, k })).filter(x => x.u && x.u.name && x.u.name.trim());
  if (!U.length) return;
  let cur = U.some(x => x.k === j) ? j : U[0].k;
  const l = openModal(
    `<div class="mhead"><h2>고유 포텐셜 <span class="small muted" style="font-weight:400">${esc(T.name || '')}</span></h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="mbody uqv-body"></div>`
  );
  const body = $('.uqv-body', l);
  const draw = () => {
    const u = T.unique[cur] || {};
    const c = safeCss(u.color) || UQ_COL[0];
    body.innerHTML = `${U.length > 1 ? `<div class="uqv-tabs">${U.map(({ u: x, k }) => `<button type="button" class="uqv-tab ${k === cur ? 'on' : ''}" style="--uc:${safeCss(x.color) || UQ_COL[0]}" data-uqk="${k}">${x.icon ? `<i>${esc(x.icon)}</i>` : ''}${esc(x.name)}</button>`).join('')}</div>` : ''}
   <div class="uqv" style="--uc:${c}"><div class="uqv-h"><span class="uqv-b">${u.icon ? esc(u.icon) : 'UNIQUE'}</span><div><b class="uqv-n">『${esc(u.name)}』</b>${u.sub ? `<div class="uqv-s">${esc(u.sub)}</div>` : ''}</div></div>
    <div class="uqv-e">${u.eff ? fxTxt(u.eff) : '<span class="faint">효과가 비어 있다</span>'}</div>${u.auto ? `<div class="uqv-a small muted">⚙ 자동화 구문 있음</div>` : ''}</div>
   <div class="row" style="margin-top:12px;gap:6px"><span class="sp"></span><button class="btn sm ghost" data-uqdeco>🎨 꾸미기</button><button class="btn sm pri" data-uqedit>편집</button></div>`;
    body.querySelectorAll('[data-uqk]').forEach(
      b =>
        (b.onclick = () => {
          cur = +b.dataset.uqk;
          draw();
        })
    );
    $('[data-uqedit]', body).onclick = () => {
      closeModal();
      openPotEditor(T, null, { unique: cur });
    };
    $('[data-uqdeco]', body).onclick = () => {
      closeModal();
      openUqDeco(T, cur, () => refreshTrainer(T));
    };
  };
  draw();
  l.querySelectorAll('[data-x]').forEach(b => (b.onclick = () => closeModal()));
}
/* 트레이너 상세 (10-26 망령): 백스토리 · 성격 · 말투 · 선호하는 전법 등 — t.bio=[{k,v}] · 오레마스 캐릭터 탭 「상세」에 그대로 */
/* 10-26 망령: 세션 노트 공개 칸과 하나로 — 노트 PC/NPC 시트의 공개 칸 = 이 「상세」(t.bio). 예전 노트 칸(t.rp)은 처음 열 때 여기로 옮겨진다 */
const BIO_DEF = ['백스토리', '성격', '말투', '겉모습', '목표 · 동기', '인간관계', '선호하는 전법', '메모'],
  BIO_NPC = ['PL 이 아는 것'];
const bioDef = t => (t && t.kind === 'npc' ? BIO_DEF.concat(BIO_NPC) : BIO_DEF);
const RP2BIO = (t, k) =>
  ({ bg: '백스토리', goal: '목표 · 동기', bond: '인간관계', style: '말투', note: t && t.kind === 'npc' ? 'PL 이 아는 것' : '메모' })[k];
function bioOf(t) {
  const D = bioDef(t);
  const L = (Array.isArray(t.bio) ? t.bio : []).filter(x => x && (x.k || x.v)).map(x => ({ k: String(x.k || ''), v: String(x.v || '') }));
  const rp = t.rp || {};
  for (const k in rp) {
    const lab = RP2BIO(t, k);
    const v = String(rp[k] || '').trim();
    if (!lab || !v) continue;
    const e = L.find(x => x.k === lab);
    if (!e) L.push({ k: lab, v });
    else if (!String(e.v).trim()) e.v = v;
  }
  for (const k of D) if (!L.some(x => x.k === k)) L.push({ k, v: '' });
  const o = k => {
    const i = D.indexOf(k);
    return i < 0 ? 99 : i;
  };
  return L.sort((a, b) => o(a.k) - o(b.k));
}
const bioN = t => bioOf(t).filter(x => String(x.v || '').trim()).length;
function openBio(T, done) {
  let L = bioOf(T);
  const row = (
    x,
    i
  ) => `<div class="bior" data-bi="${i}" style="border:1px solid var(--line,#ddd);border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px">
  <div class="row" style="gap:6px;align-items:center">${bioDef(T).includes(x.k) ? `<b style="flex:1">${esc(x.k)}</b>` : `<input data-bk value="${esc(x.k)}" placeholder="항목 이름 (예: 외모 · 좋아하는 것 · 대사)" style="flex:1;min-width:0">`}${bioDef(T).includes(x.k) ? '' : `<button type="button" class="btn sm ghost danger" data-bdel aria-label="이 항목 지우기">✕</button>`}</div>
  <textarea data-bv rows="${x.k === '백스토리' ? 7 : 3}" placeholder="${esc(x.k === '말투' ? '예) 존댓말 · 말끝을 흐림 · 자주 쓰는 말' : x.k === '선호하는 전법' ? '예) 날씨 파티 · 교대전 · 먼저 깔고 버틴다' : x.k === '성격' ? '예) 겁이 많지만 동료를 위해서는 물러서지 않는다' : '')}">${esc(x.v)}</textarea></div>`;
  const l = openModal(
    `<div class="mhead"><h2>상세 · ${esc(T.name || '트레이너')}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mbody"><p class="small muted" style="margin:0">빈 칸은 보이지 않는다 · 세션 노트 PC/NPC 시트의 공개 칸과 같은 칸 · 오레마스 캐릭터 탭 「상세」에도 나온다 (「제작기 동기화」 뒤)</p><div data-bl style="display:flex;flex-direction:column;gap:8px;margin-top:8px"></div>
   <button type="button" class="btn sm" data-badd style="margin-top:8px">+ 항목</button></div>
  <div class="mfoot"><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-bsave>저장</button></div>`,
    { wide: true }
  );
  const read = () => {
    $$('[data-bi]', l).forEach(el => {
      const x = L[+el.dataset.bi];
      if (!x) return;
      const k = $('[data-bk]', el);
      if (k) x.k = k.value.trim();
      x.v = $('[data-bv]', el).value;
    });
  };
  const draw = () => {
    $('[data-bl]', l).innerHTML = L.map(row).join('');
  };
  draw();
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-badd]')) {
      read();
      L.push({ k: '', v: '' });
      draw();
      const ins = $$('[data-bk]', l);
      if (ins.length) ins[ins.length - 1].focus();
      return;
    }
    const d = e.target.closest('[data-bdel]');
    if (d) {
      read();
      L.splice(+d.closest('[data-bi]').dataset.bi, 1);
      draw();
      return;
    }
    if (e.target.closest('[data-bsave]')) {
      read();
      T.bio = L.map(x => ({ k: x.k.trim() || '메모', v: x.v.replace(/\s+$/, '') })).filter(x => x.v.trim());
      delete T.rp;
      delete T.rpAt;
      closeModal();
      done && done();
      toast('상세를 저장했습니다');
    }
  });
}
function openTDeco(T, done, FD) {
  const d = T.deco || {};
  const st = {
    color: safeCss(d.color) || '',
    title: d.title || '',
    bg: safeImg(d.bg) || '',
    pat: d.pat || '',
    icon: d.icon || ''
  }; /* FD: 폴더 꾸미기 (10-24) */
  const l =
    openModal(`<div class="mhead"><h2>${FD ? '폴더 꾸미기' : '트레이너 카드 꾸미기'}</h2></div><div class="mbody"><div class="tdprev" data-tdprev></div>
  <div class="lbl" style="margin-top:12px">카드 색</div><div class="row uqsw" style="gap:6px;align-items:center"><button type="button" class="uqsw1 none" data-tc="" aria-label="기본" title="기본">✕</button>${UQ_COL.map(c => `<button type="button" class="uqsw1" data-tc="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<label class="small muted row" style="gap:4px">직접<input type="color" data-tcc value="${st.color.length === 7 ? st.color : '#7b4fd6'}"></label></div>
  ${FD ? `<div class="lbl" style="margin-top:10px">아이콘 <span class="small faint">이모지 · 글자 하나 (비우면 폴더 모양)</span></div><div class="row" style="gap:4px;flex-wrap:wrap;align-items:center"><input data-tci value="${esc(st.icon)}" maxlength="4" style="width:64px;text-align:center" autocomplete="off">${['📁', '⭐', '🔥', '💧', '🌿', '⚡', '🌙', '👑', '🎲', '⚔️', '🏆', '🎀'].map(x => `<button type="button" class="btn sm ghost" data-tcip="${x}">${x}</button>`).join('')}</div>` : ''}
  <label class="lbl" style="margin-top:10px">${FD ? '부제 <span class="small faint">이름 아래 작게 (예: 3월 세션 · 화요일 팀)</span>' : '칭호 <span class="small faint">이름 아래 작게 (예: 무진의 떠돌이 박사)</span>'}<input data-tct value="${esc(st.title)}" maxlength="40" autocomplete="off"></label>
  <div class="lbl" style="margin-top:10px">무늬</div><div class="row" style="gap:6px;flex-wrap:wrap">${TD_PAT.map(([k, n]) => `<button type="button" class="btn sm ${st.pat === k ? 'pri' : ''}" data-tp="${k}">${n}</button>`).join('')}</div>
  <div class="lbl" style="margin-top:10px">배경 그림 <span class="small faint">카드 오른쪽에 흐리게 · 클릭 · 끌어다 놓기 · 붙여넣기 · 주소</span></div>
  <div class="row" style="gap:6px;flex-wrap:nowrap"><input data-tcb value="${esc(/^data:/.test(st.bg) ? '' : st.bg)}" placeholder="${/^data:/.test(st.bg) ? '(올린 그림)' : 'https://…'}" style="flex:1;min-width:0" autocomplete="off"><label class="btn sm">파일<input type="file" accept="image/*" data-tcf hidden></label><button type="button" class="btn sm ghost" data-tcx title="배경 그림 지우기">✕</button></div></div>
  <div class="mfoot"><button class="btn ghost" data-tcr>기본으로</button><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" data-x="ok">저장</button></div>`);
  const pv = () => {
    const tt = Object.assign({}, T, { deco: st });
    if (FD) {
      const n = S.trainers.map((t, ti) => [t, ti]).filter(([t]) => tFolder(t) === T.id);
      $('[data-tdprev]', l).innerHTML = `<div class="tfold">${folderHead(tt, T.name || '이름 없는 폴더', n, false, 1)}</div>`;
      l.querySelectorAll('[data-tc]').forEach(x => x.classList.toggle('on', x.dataset.tc === st.color));
      l.querySelectorAll('[data-tp]').forEach(x => x.classList.toggle('pri', x.dataset.tp === st.pat));
      return;
    }
    $('[data-tdprev]', l).innerHTML =
      `<div class="folder tdpw"><header class="fh tcard ${tDecoCls(tt)}" style="${tDecoVars(tt)}"><span class="avatar">${safeImg(T.image) ? `<img src="${safeImg(T.image)}" alt="">` : esc([...(T.name || '?')][0] || '?')}</span><div class="tmain"><div class="tl1"><span class="tname">${esc(T.name)}</span></div>${st.title ? `<div class="ttitle">${esc(st.title)}</div>` : ''}<div class="tl3"><span class="row trk">${QUAL.map(q => rkChip(q, T.ranks[q])).join('')}</span></div></div>${tPartyHTML(T, -1).replace(/data-act="tpk"/g, '')}</header></div>`;
    l.querySelectorAll('[data-tc]').forEach(x => x.classList.toggle('on', x.dataset.tc === st.color));
    l.querySelectorAll('[data-tp]').forEach(x => x.classList.toggle('pri', x.dataset.tp === st.pat));
  };
  pv();
  const setBg = f => {
    if (!f || !/^image\//.test(f.type)) return;
    readImg(f, 1000, 'image/webp', u => {
      st.bg = u;
      $('[data-tcb]', l).value = '';
      $('[data-tcb]', l).placeholder = '(올린 그림)';
      pv();
      /* 10-23 이그레스: 고르자마자 공유 저장소에 올려 주소로 바꾼다 (저장을 먼저 누르면 예전처럼 저장 뒤에 옮긴다) */
      if (shHostOn())
        hostImg(FD ? 'fb' : 'tb', T.id, u)
          .then(url => {
            if (st.bg !== u) return;
            st.bg = url;
            $('[data-tcb]', l).value = url;
            pv();
          })
          .catch(e => console.warn('[배경 그림]', e));
    });
  };
  l.querySelectorAll('[data-tc]').forEach(
    x =>
      (x.onclick = () => {
        st.color = x.dataset.tc;
        if (st.color) $('[data-tcc]', l).value = st.color;
        pv();
      })
  );
  $('[data-tcc]', l).oninput = e => {
    st.color = e.target.value;
    pv();
  };
  $('[data-tct]', l).oninput = e => {
    st.title = e.target.value.trim();
    pv();
  };
  if (FD) {
    $('[data-tci]', l).oninput = e => {
      st.icon = e.target.value.trim();
      pv();
    };
    l.querySelectorAll('[data-tcip]').forEach(
      x =>
        (x.onclick = () => {
          st.icon = x.dataset.tcip;
          $('[data-tci]', l).value = st.icon;
          pv();
        })
    );
  }
  l.querySelectorAll('[data-tp]').forEach(
    x =>
      (x.onclick = () => {
        st.pat = x.dataset.tp;
        pv();
      })
  );
  $('[data-tcb]', l).onchange = e => {
    const v = e.target.value.trim();
    if (!v || /^https?:\/\//.test(v)) {
      st.bg = v;
      pv();
    } else toast('https:// 로 시작하는 주소를 넣어 주세요');
  };
  $('[data-tcf]', l).onchange = e => setBg(e.target.files[0]);
  $('[data-tcx]', l).onclick = () => {
    st.bg = '';
    $('[data-tcb]', l).value = '';
    $('[data-tcb]', l).placeholder = 'https://…';
    pv();
  };
  const box = $('.mbox', l) || l;
  box.addEventListener('dragover', e => {
    e.preventDefault();
  });
  box.addEventListener('drop', e => {
    const f = e.dataTransfer && [...e.dataTransfer.files].find(x => /^image\//.test(x.type));
    if (f) {
      e.preventDefault();
      e.stopPropagation();
      setBg(f);
    }
  });
  box.addEventListener('paste', e => {
    const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.type.startsWith('image/'));
    if (it) {
      e.preventDefault();
      e.stopPropagation();
      setBg(it.getAsFile());
    }
  });
  $('[data-tcr]', l).onclick = () => {
    st.color = '';
    st.title = '';
    st.bg = '';
    st.pat = '';
    st.icon = '';
    if (FD) $('[data-tci]', l).value = '';
    $('[data-tct]', l).value = '';
    $('[data-tcb]', l).value = '';
    pv();
  };
  $('[data-x="no"]', l).onclick = () => closeModal();
  $('[data-x="ok"]', l).onclick = () => {
    const o = {};
    if (st.color) o.color = st.color;
    if (st.title) o.title = st.title;
    if (st.bg) o.bg = st.bg;
    if (st.pat) o.pat = st.pat;
    if (FD && st.icon) o.icon = st.icon;
    if (Object.keys(o).length) T.deco = o;
    else delete T.deco;
    closeModal();
    done();
    if (o.bg && /^data:/.test(o.bg) && shHostOn())
      hostImg(FD ? 'fb' : 'tb', T.id, o.bg)
        .then(url => {
          if (!T.deco || T.deco.bg !== o.bg) return;
          T.deco.bg = url;
          save();
          if (FD) renderChar();
          else refreshTrainer(T);
        })
        .catch(e => toast('배경 그림을 공유 저장소에 올리지 못해 시트 안에 넣었습니다 (' + e.message + ')'));
  };
}
/* html2canvas 1.4 는 color(srgb …) · oklch 같은 새 색 함수를 못 읽는다 (color-mix 의 계산 값이 그 꼴) → 복제본의 계산된 색을 rgba 로 바꿔 넣는다 (::before · ::after 는 규칙으로) */
/* 12-14: 빛깔 고치기는 js/pngfix.js 한 벌(웹툴과 같이 씀) */
const PNG_BAD = window.OM_PNGFIX.bad;
const pngRgb = window.OM_PNGFIX.rgb;
const pngFix = window.OM_PNGFIX;
/* 11-03 감우 (20번 검토 연출 2): 한 장 요약 그림 — 테마 배경색 · 바깥 24px 여백 · 아래 각주(트레이너 이름 · 날짜) */
function pngBg() {
  const r = getComputedStyle(MKROOT());
  const v = (r.getPropertyValue('--bg') || '').trim() || (r.getPropertyValue('--surface') || '').trim() || '#fff';
  return PNG_BAD.test(v) ? pngRgb(v) : v;
}
function pngFrame(cdoc, cw, t, p, bg) {
  const W = cdoc.defaultView;
  const ink = W ? W.getComputedStyle(cw).color : '';
  cw.style.padding = '24px';
  cw.style.boxSizing = 'border-box';
  cw.style.background = bg;
  cw.style.overflow = 'visible';
  cw.style.maxHeight = 'none';
  cw.style.height = 'auto';
  cw.style.flex = 'none';
  const f = cdoc.createElement('div');
  f.setAttribute(
    'style',
    `margin-top:14px;padding-top:8px;border-top:1px solid rgba(127,127,127,.35);display:flex;justify-content:space-between;gap:12px;font-size:12px;opacity:.75;color:${ink || 'inherit'}`
  );
  const d = new Date();
  const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  f.innerHTML = `<span>${typeof t === 'string' ? esc(t) : `${esc(t.name || '트레이너')} · ${esc(pokeTitle(p))}`}</span><span>망켓몬 제작기 · ${ds}</span>`;
  cw.appendChild(f);
} /* t 가 글이면 그 글이 각주 (11-17 트레이너 · 던전 한 장 요약) */
/* 한 장 요약을 감싼 .pcd-wrap 을 찍는다 (카드 바깥 24px 여백 + 각주). 높이는 카드 + 여백 48 + 각주 자리 */
function pngOpts(el, bg, t, p) {
  const wrap = el.parentNode;
  return {
    backgroundColor: bg,
    scale: 2,
    useCORS: true,
    width: wrap.clientWidth,
    height: el.offsetHeight + 48 + 42,
    scrollX: 0,
    scrollY: 0,
    onclone: (cd, cw) => {
      try {
        pngDetails(cd);
      } catch (e) {}
      try {
        pngFrame(cd, cw, t, p, bg);
        pngFix(cd, cw);
      } catch (e) {}
    }
  };
}
/* 12-01 20:18 망령 「PNG로 저장할 땐 현재 테마를 안 따라가고 망각으로 고정되는 것 같은데 · 기존 포켓몬 쪽도」: 밝은 테마는 화면 전체를 뒤집어 보여 주는 것(html[data-lt] 의 filter)인데
   html2canvas 가 filter 를 못 읽어 뒤집기 전(어두운) 빛깔로 찍혔다 — 찍은 그림을 같은 식(invert 1 → hue-rotate 180°)으로 뒤집고(pngFlip),
   되뒤집어 보이던 그림 칸(초상 등 — 계산된 filter 에 invert 가 있는 것)은 찍힌 그대로 다시 덮는다. 그 칸의 자리는 틀 · 펼침까지 끝난 복제본에서 잰다(pngKeepBoxes).
   세션 노트 cardshot.js · 웹툴 sheet_ui.js OM_PNGLIGHT 와 같은 식. PNG 를 찍는 네 곳은 모두 pngShot 으로 */
const pngLightTheme = () => document.documentElement.hasAttribute('data-lt');
/* 12-11 21:18 망령 「제작기 화이트 모드의 이미지에선 아직도 반전술식」: 틀(pngFrame)이 바깥 칸에 inline background 를 넣으면
   vtheme.css 의 「뒤집힌 칸 안쪽은 filter:none」 규칙에 걸려 복제본에서는 그림 칸의 invert 가 사라진다 — 그래서 틀을 씌우기 전에 고르고(pngInverted), 자리는 틀 뒤에 잰다.
   html2canvas 가 ::before · ::after 를 옮겨 만든 칸(html2canvaspseudoelement)은 inline 스타일 때문에 화면에 없던 invert 가 붙으므로 뺀다 */
function pngInverted(cd, cw) {
  const view = cd.defaultView;
  return [...cw.querySelectorAll('*')].filter(node => !/pseudoelement/i.test(node.tagName) && /invert/.test(view.getComputedStyle(node).filter));
}
function pngKeepBoxes(cw, nodes) {
  const base = cw.getBoundingClientRect();
  return nodes.map(node => node.getBoundingClientRect()).map(box => [box.left - base.left, box.top - base.top, box.width, box.height]);
}
function pngFlip(shot, boxes, scale) {
  const out = document.createElement('canvas');
  out.width = shot.width;
  out.height = shot.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(shot, 0, 0);
  const image = ctx.getImageData(0, 0, out.width, out.height);
  const px = image.data;
  for (let k = 0; k < px.length; k += 4) {
    const r = 255 - px[k];
    const g = 255 - px[k + 1];
    const b = 255 - px[k + 2];
    px[k] = -0.574 * r + 1.43 * g + 0.144 * b;
    px[k + 1] = 0.426 * r + 0.43 * g + 0.144 * b;
    px[k + 2] = 0.426 * r + 1.43 * g - 0.856 * b;
  }
  ctx.putImageData(image, 0, 0);
  boxes
    .map(box => box.map(v => v * scale))
    .filter(([, , w, h]) => w > 0 && h > 0)
    .forEach(([x, y, w, h]) => ctx.drawImage(shot, x, y, w, h, x, y, w, h));
  return out;
}
async function pngShot(el, bg, t, p) {
  const opts = pngOpts(el, bg, t, p);
  const keep = [];
  const frame = opts.onclone;
  opts.onclone = (cd, cw) => {
    const inverted = pngLightTheme() ? pngInverted(cd, cw) : [];
    frame(cd, cw);
    keep.push(...pngKeepBoxes(cw, inverted));
  };
  const shot = await window.html2canvas(el.parentNode, opts);
  return pngLightTheme() ? pngFlip(shot, keep, opts.scale) : shot;
}
/* 11-25 망령 「PNG 로 한장 요약 내보냈더니 난리」: html2canvas 는 접힌 <details> 안쪽을 자리 없이 겹쳐 그린다 — 복제본에서 접힌 것은 summary 만 남기고, details · summary 를 보통 div 로 바꾼다 (펼친 것은 내용 그대로) */
function pngDetails(cd) {
  for (const d of [...cd.querySelectorAll('details')]) {
    const open = d.open;
    const box = cd.createElement('div');
    for (const a of d.attributes) if (a.name !== 'open') box.setAttribute(a.name, a.value);
    if (open) box.setAttribute('data-open', '1');
    for (const c of [...d.childNodes]) {
      if (c.nodeType === 1 && c.tagName === 'SUMMARY') {
        const s = cd.createElement('div');
        for (const a of c.attributes) s.setAttribute(a.name, a.value);
        s.classList.add('pngsum');
        while (c.firstChild) s.appendChild(c.firstChild);
        box.appendChild(s);
      } else if (open) box.appendChild(c);
    }
    d.replaceWith(box);
  }
}

/* 10-22 망령: 포켓몬 한 장 요약 — 이름·타입·특성·기술·능력치·상성·전용·포텐셜을 한 화면에 (PNG 로 저장) */
function fxTxt(s) {
  return esc(brN(s))
    .replace(/\n/g, '<br>')
    .replace(/「([^」<]{1,40})」/g, '<span class="cq">「$1」</span>')
    .replace(/『([^』<]{1,40})』/g, '<span class="cq2">『$1』</span>')
    .replace(/【([^】<]{1,30})】/g, '<span class="cq3">【$1】</span>');
}
/* 11-01 망령 「한 장 보기 — 메모가 보기 어렵고 포텐셜 아래로 가 있다, 위치 조정하고 꾸며」: 메모는 왼쪽 칸(받는 상성 아래) 카드로.
   【제목】 줄은 머리띠(뒤 글은 부제), 「이름: 값」 줄은 이름표 + 값, 그 밖의 줄은 문단 */
function pcdMemoHTML(memo, edBtn) {
  const L = String(memo || '')
    .replace(/\r/g, '')
    .split('\n');
  const out = [];
  let kv = [];
  const flush = () => {
    if (kv.length) {
      out.push(`<dl class="pcd-mkv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${fxTxt(v)}</dd>`).join('')}</dl>`);
      kv = [];
    }
  };
  for (const raw of L) {
    const x = raw.trim();
    if (!x) {
      flush();
      continue;
    }
    let m = x.match(/^【([^】]{1,24})】\s*(.*)$/);
    if (m) {
      flush();
      const [nm, ...rest] = m[2].split(/\s*·\s*/);
      out.push(
        `<div class="pcd-mhd"><span class="pcd-mtag">${esc(m[1])}</span>${nm ? `<b>${esc(nm)}</b>` : ''}${rest.length ? `<span class="pcd-msub">${rest.map(esc).join(' · ')}</span>` : ''}</div>`
      );
      continue;
    }
    m = x.match(/^([^:：\s][^:：]{0,11})\s*[:：]\s*(.+)$/);
    if (m && !/^https?$/i.test(m[1])) {
      kv.push([m[1], m[2]]);
      continue;
    }
    flush();
    out.push(`<p>${fxTxt(x)}</p>`);
  }
  flush();
  return `<div class="pcd-memo"><div class="pcd-h">메모${edBtn || ''}</div>${out.length ? `<div class="pcd-mbody">${out.join('')}</div>` : '<div class="small faint">비어 있다</div>'}</div>`;
}
/* 12-22 망령 「한 장으로 표시할 때 종 외에 별명도」: 하프 · 천부 같은 특수 개체는 별명에 개체명을 적는다 → 시트처럼 별명을 앞에, 종 이름은 뒤에 작게 */
function pokeNames(p) {
  const species = (p.name || '').trim();
  const nick = (p.nick || '').trim();
  return { main: nick || species, species: nick && nick !== species ? species : '' };
}
function pokeNameHTML(p) {
  const { main, species } = pokeNames(p);
  return `${esc(main || '(이름 없음)')}${species ? `<span class="pcd-spc" title="종 이름">${esc(species)}</span>` : ''}`;
}
/* 그림 각주 · 디스코드 제목에 쓰는 글자 — 「별명 (종)」 */
function pokeTitle(p) {
  const { main, species } = pokeNames(p);
  return (main || '포켓몬') + (species ? ` (${species})` : '');
}
function pokeCardHTML(t, p, ed) {
  const E = (k, v, tt, x) =>
    ed
      ? `<button type="button" class="pce${x ? ' ' + x : ''}" data-pce="${k}"${v != null ? ` data-v="${esc(v)}"` : ''} title="${esc(tt || '고치기')}">${x === 'add' ? '＋' : x === 'del' ? '×' : '✎'}</button>`
      : '';
  /* 10-24 망령: 한 장 요약에서 바로 고치기 · 더하기 (ed) */ const tys = [p.t1, p.t2, p.t3].filter(x => x && x !== '-').flatMap(tyParts);
  const ab = idx.abil.get(p.ability),
    it = itemRow(p);
  const tot = p.base.reduce((a, b) => a + (+b || 0), 0);
  const cap = moveCap(t, p);
  const mv = p.moves
    .filter(m => m.name && !m.hide)
    .map(m => {
      const r = mvRowOv(m) || [];
      /* 「숨김」 기술은 한 장 요약에 안 나온다 */ const g = i => r[i] ?? '';
      const ti = typeInfo(g(5));
      return {
        name: m.name,
        ty: g(5),
        bg: (ti && safeCss(ti[1])) || 'var(--sunk2)',
        fg: (ti && safeCss(ti[2])) || 'var(--ink)',
        cat: g(6),
        pow: g(7),
        acc: g(8),
        range: g(9),
        prio: g(11),
        eff: g(13)
      };
    });
  const all = S.db.types.map(x => x[0]).filter(x => x && x !== '-' && tyChart()[x]);
  const mul = {};
  for (const a of all) mul[a] = tyMult(a, tys);
  const grp = [
    [8, '8배', 'x8'],
    [4, '4배', 'x4'],
    [2, '2배', 'x2'],
    [0.5, '1/2', 'h'],
    [0.25, '1/4', 'q'],
    [0.125, '1/8', 'e'],
    [0, '무효', 'z']
  ]
    .map(([v, l, c]) => ({
      l,
      c,
      list: all.filter(a =>
        v === 8
          ? mul[a] >= 8
          : v === 4
            ? mul[a] === 4
            : v === 2
              ? mul[a] === 2
              : v === 0.5
                ? mul[a] === 0.5
                : v === 0.25
                  ? mul[a] === 0.25
                  : v === 0.125
                    ? mul[a] > 0 && mul[a] <= 0.125
                    : mul[a] === 0
      )
    }))
    .filter(g => g.list.length);
  const pots = p.pots.map((n, i) => ({ n, i, k: potKindOf(p, i), e: potEffOf(p, i) })).filter(x => x.n && x.n !== '-');
  const XL = exclAll(p);
  const sub = [roleOf(p), classOf(p), prideOf(p) ? '프라이드 ' + prideOf(p) : ''].filter(Boolean).join(' · ');
  return `<div class="pcd" style="${pkVars(p)}"><div class="pcd-l">
  <div class="pcd-hd"><div class="pcd-img">${safeImg(p.image) ? `<img src="${safeImg(p.image)}" alt="">` : '<span class="pav ph0"></span>'}</div>
   <div class="pcd-ttl"><div class="pcd-nm">${p.partner ? '<span class="pstar">★</span>' : ''}${pokeNameHTML(p)}${genderGlyph(p.gender)}<span class="lvb">Lv.${lv(t, p)}</span>${E('name', null, '이름 고치기')}</div>
    <div class="pcd-sub">${esc(sub)}</div>
    <div class="pcd-tags"><span class="chips">${tchip(p.t1)}${tchip(p.t2)}${tchip(p.t3)}</span>${E('types', null, '타입 · 테라 · 알그룹 고치기')}${p.tera && p.tera !== '-' ? `<span class="pcd-k">테라</span><span class="chips">${tchip(p.tera)}</span>` : ''}${[p.egg1, p.egg2].some(x => x && x !== '-') ? `<span class="pcd-k">알그룹</span><span class="pcd-v">${esc([p.egg1, p.egg2].filter(x => x && x !== '-').join(' · '))}</span>` : ''}</div>
   </div></div>${t.name ? `<div class="pcd-trn"><span class="pcd-k">트레이너</span><b>${esc(t.name)}</b></div>` : ''}${awOf(t, p) ? `<div class="pcd-aw"><span class="tpaw ${awOf(t, p)}">${esc(AW_LAB[awOf(t, p)])}</span>${misagPenHTML(t, 'pcd')}</div>` : ''}
  <div class="pcd-ab"><span class="pcd-k">특성</span><b>${esc(p.ability || '-')}</b>${E('abil', null, '특성 고르기')}${ab ? `<div class="pcd-e">${fxTxt(ab[2])}</div>` : ''}</div>
  ${p.item || ed ? `<div class="pcd-ab"><span class="pcd-k">도구</span>${itemIco(p.item)}<b>${esc(p.item || '-')}</b>${E('item', null, '도구 고르기')}${ed && p.item ? E('itemx', null, '도구 빼기', 'del') : ''}${it ? `<div class="pcd-e">${fxTxt(it[4])}</div>` : ''}</div>` : ''}${(
    p.items2 || []
  )
    .filter(x => x.item)
    .map(x => {
      const r = itemRow(x);
      return `<div class="pcd-ab"><span class="pcd-k">도구</span>${itemIco(x.item)}<b>${esc(x.item)}</b>${r ? `<div class="pcd-e">${fxTxt(r[4])}</div>` : ''}</div>`;
    })
    .join('')}
  <div class="pcd-st">${STATS.map((sn, i) => {
    const eb = effB(t, p)[i];
    const tip = buTip(t, p, i);
    const v = +eb || 0,
      g = grade(eb);
    return `<div class="pcd-sr" ${tip ? `title="${esc(tip)}"` : ''}><span class="pcd-sl">${sn}</span><span class="pcd-bar"><i style="width:${Math.min(100, (v / 180) * 100)}%;background:${gcol(g)}"></i></span><b class="pcd-g" style="background:${gcol(g)}">${tip ? '▲' : ''}${esc(g)}</b><span class="num pcd-sv">${p.base[i] === '' ? '-' : v}</span><span class="num faint pcd-sa">${p.base[i] === '' ? '' : stat(t, p, i)}</span></div>`;
  }).join(
    ''
  )}<div class="pcd-tot small muted">${E('base', null, '종족치 고치기')}종족치 합 <b class="num">${tot}</b>${cap.cap != null ? ` · 기술 ${capTxt(cap, '-', '/')}` : ''}</div></div>
   <div class="pcd-ty"><div class="pcd-h">받는 상성</div>${grp.length ? grp.map(g => `<div class="pcd-tg ${g.c}"><span>${g.l}</span><div class="chips">${g.list.map(a => tchip(a)).join('')}</div></div>`).join('') : '<div class="small faint">타입이 없다</div>'}</div>${p.memo || ed ? pcdMemoHTML(p.memo, E('memo', null, '메모 고치기')) : ''}</div>
  <div class="pcd-flow"><div class="pcd-mvc">${mv.length || ed ? `<div class="pcd-h">기술 <span class="faint">${mv.length}</span>${E('mvadd', null, '기술 검색 · 추가 · 빼기', 'add')}</div>${mv.map(m => `<div class="pcd-m" style="--mb:${m.bg};--mf:${m.fg}"><div class="pcd-mh"><b>${esc(m.name)}</b><span class="pcd-mt">${esc(m.ty)}</span>${E('mved', m.name, '다른 기술로 바꾸기')}${E('mvdel', m.name, '이 기술 빼기', 'del')}</div><div class="pcd-mm">${esc(m.cat || '-')} · 위력 ${esc(m.pow || '-')} · 명중 ${esc(m.acc || '-')} · ${esc(m.range || '-')}${m.prio && +m.prio ? ` · 우선 ${esc(m.prio)}` : ''}</div>${m.eff && m.eff !== '-' ? `<div class="pcd-e">${fxTxt(m.eff)}</div>` : ''}</div>`).join('')}` : ''}
  </div><div class="pcd-ptc">${XL.length || ed ? `<div class="pcd-h">${exLab(t)}${E('exadd', null, exLab(t) + ' 더하기', 'add')}</div>${XL.map(x => `<div class="pcd-x"${x.ty && tyCol(x.ty) ? ` style="--c1:${tyCol(x.ty)}"` : ''}><b>『${esc(x.name)}』</b>${E('exed', x === p.excl ? 'excl' : 'x' + (p.exclX || []).indexOf(x), '전용 포텐셜 고치기')}<div class="pcd-e">${fxTxt(x.eff)}</div></div>`).join('')}` : ''}
  ${(() => {
    /* 11-09 망령 「포켓몬에 필드 전개가 있으면 한 장 요약에서 전용 포텐셜 아래에」 */ const FL = fieldsFix(p.fields);
    if (!FL.length) return '';
    return `<div class="pcd-h">필드 전개 <span class="faint">${FL.length}</span></div>${FL.map(f => {
      const ti = typeInfo(fldTypeKo(f.color));
      const col = ti ? safeCss(ti[1]) : '';
      const img = safeImg(f.img);
      return `<div class="pcd-x pcd-fld" style="${col ? `--fc:${col};` : ''}border-left:3px solid var(--fc,#6a6f7a);padding-left:8px">${img ? `<img class="pcd-fimg" src="${img}" alt="" style="display:block;width:100%;max-height:120px;object-fit:cover;border-radius:6px;margin:2px 0 6px">` : ''}<b><span class="mkfk k${f.type}">${FLD_KINDS[f.type]}</span> 《${esc(f.name)}》</b> <span class="faint small">${esc(f.loc || '')}${f.loc ? ' · ' : ''}${f.count > 0 ? f.count + '턴' : '무한'}${f.auto ? ' · ⚙ 구문' : ''}</span>${f.eff ? `<div class="pcd-e">${fxTxt(f.eff)}</div>` : ''}</div>`;
    }).join('')}`;
  })()}
  ${pots.length || ed ? `<div class="pcd-h">포텐셜 <span class="faint">${pots.length}</span>${p.pots.some(n => !n) ? E('potadd', null, '빈 칸에 포텐셜 더하기', 'add') : ''}</div><div class="pcd-ptg">${pots.map(x => `<div class="pcd-p"><span class="pcd-pk">${esc(x.k || SLOTS[x.i] || '')}</span><b>『${esc(x.n)}』</b>${E('poted', x.i, '포텐셜 고치기')}${E('potdel', x.i, '이 포텐셜 빼기', 'del')}<div class="pcd-e">${fxTxt(x.e)}</div></div>`).join('')}</div>` : ''}
  </div></div></div>`;
}
/* 11-17 망령 「던전도 한 장 요약 · 트레이너도」: 그림 파일 저장을 포켓몬 한 장 요약과 같은 길로 (html2canvas · 테마 배경 · 바깥 여백 · 각주) */
async function h2cLoad() {
  if (window.html2canvas) return;
  await new Promise((ok, no) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
    sc.onload = ok;
    sc.onerror = () => no(new Error('html2canvas 를 불러오지 못했다'));
    document.head.appendChild(sc);
  });
}
async function cardPng(el, file, foot) {
  try {
    await h2cLoad();
    const bg = pngBg();
    const cv = await pngShot(el, bg, String(foot || ''), null);
    const a = document.createElement('a');
    a.download = String(file || '한장요약').replace(/[\\/:*?"<>|]/g, '_') + '.png';
    a.href = cv.toDataURL('image/png');
    a.click();
  } catch (err) {
    toast('PNG 로 저장하지 못했습니다 (' + err.message + ')');
  }
}
/* 11-17 망령 「디코로 버튼은 다 만들고」: 트레이너 · 던전 한 장 요약도 포켓몬 요약과 같은 길로 디스코드에 (그림 webp → 저장소 oremas/dc/<방>/ → om_dc_card) */
/* 디스코드에 카드 한 장을 보내고 대답을 기다려 알린다 — 한 장 요약(cardDc)과 포켓몬 카드가 같이 쓴다(12-14 겹친 것 모음) */
async function dcCardSend(SB, tg, card) {
  const r1 = await SB.rpc('om_dc_card', Object.assign({ p_room: tg.room, p_secret: tg.secret }, card));
  if (r1.error) {
    const m = r1.error.message || '';
    throw new Error(
      /PGRST202|Could not find the function/i.test(m + (r1.error.code || ''))
        ? '디스코드 연동 함수가 아직 없어요 — Supabase 에 supabase/patch_2026-11-02_게시판_디스코드.sql 을 (다시) 실행해 주세요'
        : m
    );
  }
  let r = null;
  for (let i = 0; i < 12; i++) {
    await new Promise(z => setTimeout(z, 900));
    const q = await SB.rpc('om_dc_card_result', { p_room: tg.room, p_secret: tg.secret, p_id: r1.data });
    if (q.error) break;
    r = q.data;
    if (r && !r.wait) break;
  }
  if (!r || r.wait) toast('디스코드로 보냈어요 (대답은 아직 — 디스코드에서 확인해 주세요)');
  else if (r.status >= 200 && r.status < 300) toast('디스코드에 올렸어요');
  else {
    let c = 0,
      m = '';
    try {
      const j = JSON.parse(r.body || '{}');
      c = j.code;
      m = j.message || '';
    } catch (e) {}
    toast(
      '디스코드가 거절했어요 — ' +
        (c === 10003
          ? '스레드를 찾지 못했어요 (웹툴 설정 「디스코드」에서 스레드 링크 다시)'
          : c === 10015
            ? '웹후크가 없어요 (웹툴 설정 「디스코드」에서 다시 이어 주세요)'
            : r.error || m || '오류 ' + r.status)
    );
  }
}
async function cardDc(b, el, o) {
  if (!b || b.disabled) return;
  const lab = b.textContent;
  b.disabled = true;
  b.textContent = '방 찾는 중…';
  try {
    const tg = await dcTarget();
    if (!tg) throw new Error('이 브라우저가 들어간 웹툴 방이 없어요 — 웹툴 방에 한 번 들어온 뒤 다시 눌러 주세요');
    if (!tg.secret) throw new Error('이 브라우저는 그 웹툴 방(「' + tg.room + '」)에 앉은 적이 없어요 — 웹툴에서 GM 이나 자리로 한 번 들어와 주세요');
    b.textContent = '그리는 중…';
    await h2cLoad();
    const bg = pngBg();
    const cv = await pngShot(el, bg, String(o.foot || ''), null);
    const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
    if (!blob) throw new Error('그림을 만들지 못했어요');
    b.textContent = '올리는 중…';
    const SB = dcSb();
    const path = 'dc/' + tg.room + '/' + String(o.id || 'card').replace(/[^\w-]/g, '') + '_' + Date.now().toString(36) + '.webp';
    const up = await SB.storage.from('oremas').upload(path, blob, { upsert: false, contentType: 'image/webp', cacheControl: '31536000' });
    if (up.error) throw new Error('그림을 올리지 못했어요: ' + up.error.message);
    const url = SB.storage.from('oremas').getPublicUrl(path).data.publicUrl;
    b.textContent = '보내는 중…';
    await dcCardSend(SB, tg, {
      p_title: o.title || '한 장 요약',
      p_sub: o.sub || '',
      p_img: url,
      p_who: o.who || { n: o.title || '' }
    });
  } catch (err) {
    toast(String((err && err.message) || err));
  }
  b.disabled = false;
  b.textContent = lab;
}
const TCV = [
  ['ty', '타입'],
  ['bs', '종족치'],
  ['ab', '특성'],
  ['mv', '기술'],
  ['ex', '전용'],
  ['pt', '포텐셜']
]; /* 11-26 트레이너 한 장 요약 요소 보이기 · 숨기기 (숨긴 것 = .pcd.tcv-키) */
/* 트레이너 한 장 요약 — 그림 · 이름 · 칭호 · 자질 · 통솔점 · 기술점 · 지시 체계 · 『고유 포텐셜』 · 필드 전개 · 기능 확장 · SP · 공유 폼체인지 · 파티(포켓몬마다 작은 카드). 상세(백스토리 등)는 넣지 않는다 (공개 범위가 칸마다 달라서) */
function trainerCardHTML(t) {
  const tn = t.name || '(이름 없음)';
  const use = pointUse(t);
  const pu = ptSockets(t),
    pm = ptMax(t);
  const pn = (ptItems().find(r => r[2] === 'pride') || [])[0];
  const pr = pn ? { u: Math.round((use[pn] || 0) * 100) / 100, m: +t.base[pn] || 0 } : null;
  const U = (t.unique || []).filter(u => u && ((u.name || '').trim() || (u.eff || '').trim()));
  const FL = fieldsFix(t.fields);
  /* 11-26 망령 「팀 한장 요약에 고유는 왜 없어」: 이름 없이 효과만 적은 고유도 보이게 (이름 칸이 비면 「고유 n」) */ const EX = (t.ext || []).filter(
    e => e && e.mv
  );
  const SP = (t.sps || []).filter(e => e && e.name);
  const SF = (t.sforms || []).filter(f => f && f.name);
  const sub = [
    (t.deco || {}).title,
    t.kind === 'npc' ? 'NPC' : 'PC',
    (t.pl || '').trim() ? 'PL ' + t.pl.trim() : '',
    isMisag(t) ? '미사그 대학 (4+2)' : t.solo ? `1인 기준 (${soloN(t)}체)` : ''
  ]
    .filter(Boolean)
    .join(' · ');
  const mon = p => {
    const tys = [p.t1, p.t2, p.t3].filter(x => x && x !== '-');
    const mv = (p.moves || [])
      .filter(m => m && m.name && !m.hide)
      .map(m => {
        const r = mvRowOv(m) || [];
        const ti = typeInfo(r[5] || '');
        return {
          n: m.name,
          ty: r[5] || '',
          cat: r[6] || '',
          pow: r[7] || '',
          bg: (ti && safeCss(ti[1])) || 'var(--sunk2)',
          fg: (ti && safeCss(ti[2])) || 'var(--ink)'
        };
      });
    const XL = exclAll(p);
    const aw = awOf(t, p);
    /* 11-25 망령 「한장 요약 여백이 많이 남는다 — 포켓몬 카드를 큼직하게 꽉 채우고 특성 · 포텐셜 효과 · 전용 효과도」: 카드 2열, 특성 효과 · 전용 효과 · 포텐셜(이름 + 효과) */
    const ab = idx.abil && idx.abil.get(p.ability);
    const pots = (p.pots || [])
      .map((n, i) => ({ n, i, k: String(potKindOf(p, i) || SLOTS[i] || '').replace(/^[\d.]+\s*/, ''), e: potEffOf(p, i) }))
      .filter(x => x.n && x.n !== '-');
    return `<div class="tcd-m${p.partner ? ' ptn' : ''}" style="${pkVars(p)}"><div class="tcd-mh"><div class="tcd-mi">${safeImg(p.image) ? `<img src="${safeImg(p.image)}" alt="">` : '<span class="pav ph0"></span>'}</div><div class="tcd-mb">
   <div class="tcd-mn">${p.partner ? '<span class="pstar">★</span>' : ''}<b>${pokeNameHTML(p)}</b>${genderGlyph(p.gender)}<span class="lvb">Lv.${lv(t, p)}</span>${prideOf(p) ? `<span class="tcd-pr">${esc(prideOf(p))}</span>` : ''}${aw ? `<span class="tpaw ${aw}">${esc(AW_LAB[aw])}</span>` : ''}${onBench(p) ? '<span class="kindb">대기</span>' : ''}${p.sub ? '<span class="kindb">서브</span>' : ''}</div>
   <div class="chips">${tys.map(x => tchip(x)).join('')}${roleOf(p) ? `<span class="pcd-v small">${esc(roleOf(p))}</span>` : ''}</div>
   ${
     mv.length
       ? `<div class="tcd-mvs">${mv
           .map(
             m =>
               `<span class="tcd-mv" style="--mb:${m.bg};--mf:${m.fg}" title="${esc([m.ty, m.cat, m.pow && m.pow !== '-' ? '위력 ' + m.pow : ''].filter(Boolean).join(' · '))}"><i>${esc(
                 String(m.cat || '')
                   .replace(/기$/, '')
                   .slice(0, 2) || '·'
               )}</i>${esc(m.n)}</span>`
           )
           .join('')}</div>`
       : ''
   }
   ${p.item ? `<div class="tcd-ml"><span class="pcd-k">도구</span>${esc(p.item)}</div>` : ''}</div></div>
   ${
     (p.base || []).some(v => v !== '' && v != null)
       ? `<div class="tcd-bs" title="종족치 (괄호 = 실수치)">${STATS.map((sn, i) => {
           const eb = effB(t, p)[i];
           const v = +eb || 0,
             g = grade(eb);
           const tip = buTip(t, p, i);
           return `<span class="tcd-b" style="--gc:${gcol(g)}" title="${esc(sn + ' ' + (p.base[i] === '' ? '-' : v) + (p.base[i] === '' ? '' : ' · 실수치 ' + stat(t, p, i)) + ' · ' + g + (tip ? ' · ' + tip : ''))}"><i>${['H', 'A', 'B', 'C', 'D', 'S'][i]}</i><b class="num">${p.base[i] === '' ? '-' : v}</b><em>${tip ? '▲' : ''}${esc(g)}</em></span>`;
         }).join('')}<span class="tcd-bt"><i>합</i><b class="num">${(p.base || []).reduce((a, v) => a + (+v || 0), 0)}</b></span></div>`
       : ''
   }
   <div class="tcd-s tcd-ab"><div class="tcd-sh"><span class="pcd-k">특성</span><b>${esc(p.ability || '-')}</b></div>${ab && ab[2] ? `<div class="tcd-e">${fxTxt(ab[2])}</div>` : ''}</div>
   ${XL.map(x => `<div class="tcd-s tcd-x"${x.ty && tyCol(x.ty) ? ` style="--c1:${tyCol(x.ty)}"` : ''}><div class="tcd-sh"><span class="pcd-k">${esc(exLab(t))}</span><b>『${esc(x.name)}』</b></div>${x.eff ? `<div class="tcd-e">${fxTxt(x.eff)}</div>` : ''}</div>`).join('')}
   ${pots.length ? `<details class="tcd-s tcd-ps"><summary class="tcd-sh"><span class="pcd-k">포텐셜</span><span class="faint small">${pots.length}</span><span class="tcd-pn">${pots.map(x => esc(x.n)).join(' · ')}</span></summary>${pots.map(x => `<div class="tcd-p"><span class="tcd-pk">${esc(x.k)}</span><b>『${esc(x.n)}』</b>${x.e ? ` <span class="tcd-e">${fxTxt(x.e)}</span>` : ''}</div>`).join('')}</details>` : ''}</div>`;
  };
  const c1 = safeCss((t.deco || {}).color) || '#7b4fd6';
  return `<div class="pcd tcd" style="--c1:${c1};--c2:${c1}">
 <div class="pcd-l">
  <div class="pcd-hd"><div class="pcd-img">${safeImg(t.image) ? `<img src="${safeImg(t.image)}" alt="">` : '<span class="pav ph0"></span>'}</div>
   <div class="pcd-ttl"><div class="pcd-nm">${esc(tn)}</div><div class="pcd-sub">${esc(sub)}</div>
    <div class="pcd-tags">${pr && !ruleOff(t, 'lead') ? `<span class="pcd-k">통솔점</span><span class="pcd-v num">${pr.u}/${pr.m}</span>` : ''}${ruleOff(t, 'sock') ? `<span class="pcd-k">계제</span><span class="pcd-v num">${mongGye(t)}</span>` : `<span class="pcd-k">PT 기술점</span><span class="pcd-v num">${pu}/${pm}</span>`}<span class="pcd-k">기본 Lv</span><span class="pcd-v num">${baseLevel(t.ranks['육성'])}</span></div></div></div>
  <div class="tcd-rk"><div class="pcd-h">자질</div>${QUAL.map(q => `<div class="tcd-rr"><span class="pcd-sl">${esc(q)}</span>${rkChip(q, t.ranks[q])}<span class="small muted">${esc((t.detail || {})[q] || '')}</span></div>`).join('')}${tcdOrdHTML(t)}</div>
  ${isMisag(t) && misagPenHTML(t, 'pcd') ? `<div class="pcd-aw">${misagPenHTML(t, 'pcd')}</div>` : ''}
  ${
    U.length
      ? `<div class="pcd-h">『고유 포텐셜』 <span class="faint">${U.length}</span></div>${U.map((u, ui) => {
          const c = safeCss(u.color) || UQ_COL[0];
          return `<div class="pcd-x tcd-uq" style="--c1:${c};--uc:${c};--ucf:${fgOn(c)}">${u.icon ? `<span class="tcd-uqi">${esc(u.icon)}</span>` : ''}${(u.name || '').trim() ? `<b>『${esc(u.name)}』</b>` : `<b class="faint">고유 ${ui + 1}</b>`}${u.sub ? ` <span class="faint small">${esc(u.sub)}</span>` : ''}<div class="pcd-e">${fxTxt(u.eff || '')}</div></div>`;
        }).join('')}`
      : ''
  }
  </div><div class="tcd-r">
  <div class="pcd-h">파티 <span class="faint">${t.pokemon.length}</span></div><div class="tcd-pt">${t.pokemon.map(mon).join('') || '<div class="small faint">포켓몬이 없다</div>'}</div>
  ${FL.length ? `<div class="pcd-h">필드 전개 <span class="faint">${FL.length}</span></div>${FL.map(f => `<div class="pcd-x"><b><span class="mkfk k${f.type}">${FLD_KINDS[f.type]}</span> 《${esc(f.name)}》</b> <span class="faint small">${esc(f.loc || '')}${f.loc ? ' · ' : ''}${f.count > 0 ? f.count + '턴' : '무한'}</span>${f.eff ? `<div class="pcd-e">${fxTxt(f.eff)}</div>` : ''}</div>`).join('')}` : ''}
  ${
    EX.length
      ? `<div class="pcd-h">기능 확장 <span class="faint">${EX.length}</span></div><div class="tcd-ex">${EX.map(e => {
          const r = idx.moves && idx.moves.get(e.mv);
          return `<div class="pcd-x">${r ? tchip(r[5]) : ''}<b>「기능 확장 : ${esc(e.mv)}」</b>${r ? ` <span class="faint small">${esc(r[6] || '')} · 위력 ${esc(r[7] || '-')} · 명중 ${esc(r[8] || '-')}</span>` : ''}${r && r[13] && r[13] !== '-' ? `<div class="pcd-e">${fxTxt(r[13])}</div>` : ''}</div>`;
        }).join('')}</div>`
      : ''
  }
  ${SP.length ? `<div class="pcd-h">SP · 서포터 <span class="faint">${SP.length}</span></div>${SP.map(e => `<div class="pcd-x"><b>『${esc(e.name)}』</b> <span class="faint small">${e.prob >= 100 ? '확정' : esc(e.prob) + '%'}</span>${e.eff ? `<div class="pcd-e">${fxTxt(e.eff)}</div>` : ''}</div>`).join('')}` : ''}
  ${SF.length ? `<div class="pcd-h">공유 폼체인지 <span class="faint">${SF.length}</span></div>${SF.map(f => `<div class="pcd-x"><b>${esc(f.name)}</b>${f.kind ? ` <span class="faint small">${esc(f.kind)}</span>` : ''}${f.cond ? `<div class="pcd-e">${fxTxt(f.cond)}</div>` : ''}</div>`).join('')}` : ''}
  </div></div>`;
}
/* 11-26 망령 「팀 한장 요약에 트레이너 4식 6령은 왜 없어」: 지시 체계 이름만 있던 자리에 4식(명령) · 6령(지령) 항목과 횟수를 칩으로. 못 쓰는 칸(0)은 흐리게, 1인 기준 · 미사그는 고른 것만 횟수. 지시 체계를 안 정했으면 그렇다고 적는다 (오레마스 방 설정을 따름) */
function tcdOrdHTML(t) {
  let O = null;
  try {
    O = ordSnap(t);
  } catch (e) {}
  if (!O || !O.preset)
    return `<div class="tcd-rr"><span class="pcd-sl">지시 체계</span><span class="small muted">정하지 않음 — 오레마스 방 설정을 따름</span></div>`;
  const row = (kind, lab, nm) => {
    const L = (O[kind] || []).filter(x => x.avail || x.ex);
    if (!L.length) return '';
    return `<div class="tcd-rr tcd-or"><span class="pcd-sl">${lab}</span><span class="tcd-ocs">${nm ? `<span class="faint small">${esc(nm)}</span>` : ''}${L.map(x => `<span class="tcd-oc${x.n ? '' : ' z'}" title="${esc((TORD.KO[x.k] || x.k) + (x.ex ? ' · 예외 계열 ' + x.ex : '') + (x.off ? ' · 각성체 대가로 뺌' : '') + (x.n ? '' : ' · 이번엔 0'))}">${esc(x.nm)}<b class="num">${x.n}</b></span>`).join('')}</span></div>`;
  };
  return `<div class="tcd-rr"><span class="pcd-sl">지시 체계</span><b class="small">${esc(O.presetName)}</b></div>${row('o', '4식', O.oName)}${row('c', '6령', O.cName)}`;
}
function openTrainerCard(t) {
  const TID = t.id;
  const cur = () => S.trainers.find(x => x.id === TID) || t;
  const l = openModal(
    `<div class="mhead"><h2>한 장 요약 <span class="small muted">트레이너</span></h2><span class="sp"></span><span class="tcd-vt" title="요소마다 보이기 · 숨기기 (PNG · 디코로 그림에도 그대로) — 이 브라우저가 기억">${TCV.map(([k, n]) => `<button class="btn xs" data-tcv="${k}">${n}</button>`).join('')}</span><button class="btn sm ghost" data-tcexp title="모든 포켓몬의 포텐셜 효과를 펼치거나 접는다 (PNG · 디코로 그림에도 펼친 그대로)">포텐셜 펼치기</button><button class="btn sm" data-tcdc title="이 요약을 그림으로 만들어 디스코드의 정해 둔 스레드에 올린다 (웹툴 설정 「디스코드」 탭에서 이어 둔 곳)">디코로</button><button class="btn sm" data-tcpng title="이 요약을 그림 파일로 저장">PNG 저장</button><button class="btn ghost" data-x>닫기</button></div><div class="mbody pcd-wrap">${trainerCardHTML(cur())}</div>`,
    { wide: true }
  );
  $('.mbox', l).classList.add('pcdbox');
  l.querySelectorAll('[data-x]').forEach(b => (b.onclick = () => closeModal()));
  l.querySelectorAll('.tcd-m').forEach((el, j) => {
    el.style.cursor = 'pointer';
    el.title = '눌러서 이 포켓몬 한 장 요약';
    el.onclick = e => {
      if (e && e.target && e.target.closest && e.target.closest('details')) return;
      const T = cur();
      const P = T.pokemon[j];
      if (P) openPokeCard(T, P);
    };
  });
  if (RO_EMB) {
    l.querySelectorAll('[data-x]').forEach(
      b =>
        (b.onclick = () => {
          closeModal();
          try {
            window.parent.postMessage({ mkm: 'close' }, '*');
          } catch (_) {}
        })
    );
  }
  $('[data-tcdc]', l) &&
    ($('[data-tcdc]', l).onclick = () => {
      const T = cur();
      cardDc($('[data-tcdc]', l), $('.pcd', l), {
        id: 't_' + T.id,
        title: T.name || '트레이너',
        sub: '트레이너 한 장 요약',
        who: { n: T.name || '', img: /^https?:\/\//.test(T.image || '') ? T.image : '' },
        foot: `${T.name || '트레이너'} · 트레이너 한 장 요약`
      });
    });
  $('[data-tcpng]', l).onclick = () =>
    cardPng($('.pcd', l), (cur().name || '트레이너') + '_한장요약', `${cur().name || '트레이너'} · 트레이너 한 장 요약`);
  /* 11-26 망령 「포텐셜 보이게 한장 요약 해서 디코로」: 포텐셜 접힘 상자를 한꺼번에 펼치기 · 접기 */
  {
    const xb = $('[data-tcexp]', l);
    let X = false;
    try {
      X = localStorage.getItem('mk_tcx') === '1';
    } catch (e) {} /* 11-26 망령 「열기를 눌러둬도 접혀 있어서 두번 열어야」: 펼침도 이 브라우저가 기억 · 열 때 그대로 */
    const D = () => [...l.querySelectorAll('details.tcd-ps')];
    const setX = (o, save) => {
      X = !!o;
      D().forEach(d => (d.open = X));
      if (xb) xb.textContent = X ? '포텐셜 접기' : '포텐셜 펼치기';
      if (save)
        try {
          localStorage.setItem('mk_tcx', X ? '1' : '0');
        } catch (_) {}
    };
    setX(X);
    if (xb)
      xb.onclick = () => {
        const d = D();
        setX(!(d.length && d.every(x => x.open)), true);
      };
    l._tcx = setX;
  }
  /* 11-26 망령 「트레이너 한장 펼치기는 각 요소들 마다 펴고 접을 수 있으면 — 타입/종족치/특성/기술폭/전용」: 요소마다 보이기 · 숨기기 (카드 전체에 · 이 브라우저가 기억) */
  {
    const pcd = $('.pcd', l);
    let H = {};
    try {
      H = JSON.parse(localStorage.getItem('mk_tcv') || '{}') || {};
    } catch (e) {}
    const paint = () => {
      for (const [k] of TCV) {
        pcd.classList.toggle('tcv-' + k, !!H[k]);
        const bt = $(`[data-tcv="${k}"]`, l);
        if (bt) {
          bt.classList.toggle('pri', !H[k]);
          bt.classList.toggle('ghost', !!H[k]);
          bt.setAttribute('aria-pressed', H[k] ? 'false' : 'true');
        }
      }
    };
    paint();
    l.querySelectorAll('[data-tcv]').forEach(
      bt =>
        (bt.onclick = e => {
          e.stopPropagation();
          const k = bt.dataset.tcv;
          H[k] = !H[k];
          try {
            localStorage.setItem('mk_tcv', JSON.stringify(H));
          } catch (_) {}
          paint();
          if (k === 'pt' && !H[k] && l._tcx) l._tcx(true, true);
        })
    );
  }
}
/* 11-03 감우 (20번 검토 편의 1): 새 트레이너 · 포켓몬 카드로 스크롤하고 이름 칸에 커서 (터치 화면에선 자판이 튀어 오르지 않게 초점만 안 준다) */
function goNew(cardId, inputId) {
  requestAnimationFrame(() => {
    const el = document.getElementById(cardId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('newflash');
    setTimeout(() => el.classList.remove('newflash'), 1200);
    const inp = document.getElementById(inputId);
    if (inp && !matchMedia('(pointer:coarse)').matches) {
      inp.focus({ preventScroll: true });
      try {
        inp.select();
      } catch (e) {}
    }
  });
}
function goPoke(T, P) {
  T.open = true;
  P.open = true;
  save();
  refreshTrainer(T);
  requestAnimationFrame(() => {
    const el = document.getElementById('pk-' + P.id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
function openPokeCard(t, p) {
  const l = openModal(
    `<div class="mhead"><h2>한 장 요약</h2><span class="sp"></span><button class="btn sm" data-pced title="이 요약에서 바로 고치고 더한다 (✎ · ＋ · ×)">✎ 편집</button><button class="btn sm ghost" data-pcgo title="제작기에서 이 포켓몬 시트로 이동">시트로</button><button class="btn sm" data-pcdc title="이 요약을 그림으로 만들어 디스코드의 정해 둔 스레드에 올린다 (웹툴 설정 「디스코드」 탭에서 이어 둔 곳)">디코로</button><button class="btn sm" data-pcpng title="이 요약을 그림 파일로 저장">PNG 저장</button><button class="btn sm ghost pcdelb" data-pcmore title="이 포켓몬 시트를 지운다 (5초 안 실행 취소)">삭제</button><button class="btn ghost" data-x>닫기</button></div>${pcdTabs(p, null)}<div class="mbody pcd-wrap">${pokeCardHTML(t, p)}</div>`,
    { wide: true }
  );
  $('.mbox', l).classList.add('pcdbox');
  l.querySelectorAll('[data-x]').forEach(b => (b.onclick = () => closeModal()));
  if (RO_EMB) {
    l.querySelectorAll('[data-pced],[data-pcgo],[data-pcmore]').forEach(b => b.remove());
    /* 11-17 망령 「디코로 버튼은 다 만들고」: 보기 창에도 디코로는 남긴다 */ l.querySelectorAll('[data-x]').forEach(
      b =>
        (b.onclick = () => {
          closeModal();
          try {
            window.parent.postMessage({ mkm: 'close' }, '*');
          } catch (_) {}
        })
    );
  } /* 읽기 전용: 보기 · PNG 저장 · 디코로 · 닫기만, 닫으면 세션 노트 창도 닫는다 */
  /* 10-24 망령: 「✎ 편집」 — 요약 위에서 이름 · 특성 · 도구 · 기술 · 포텐셜 · 메모를 고치고 더한다. 고르기 창은 시트와 같은 것을 쓴다 */
  let ED = false;
  const wrap = $('.pcd-wrap', l);
  const depth = layers.length;
  /* 11-06 망령 「한 장 요약 편집이 저장이 안 되고 날아간다」: 연 뒤에 공유 DB 가 시트를 새 객체로 다시 만들면(처음 연결 · 노트 안 제작기) 붙잡고 있던 t · p 가 떨어져 나가 고친 것이 어디에도 안 남았다 → 매번 id 로 지금 것을 다시 찾는다 */
  const PID = p.id;
  const fresh = () => {
    for (const T of S.trainers) {
      const P = (T.pokemon || []).find(x => x.id === PID);
      if (P) {
        t = T;
        p = P;
        return true;
      }
    }
    return false;
  };
  /* 11-07 망령 「한 장 요약에서 폼 체인지가 있으면 탭을 하나 더 — 그 기준으로도 보게」: FK = 보고 있는 폼 번호 (null 은 원래 모습). 폼 탭에서는 편집을 끈다(고치는 것은 원래 모습 기준) */
  let FK = null;
  const cur = () => (FK == null ? p : formCardView(p, FK));
  const draw = () => {
    if (!fresh()) return;
    if (FK != null && !(p.forms || [])[FK]) FK = null;
    if (FK != null) ED = false;
    const tb = $('.pcd-tabs', l);
    if (tb) tb.outerHTML = pcdTabs(p, FK);
    else if ((p.forms || []).some(f => f)) $('.pcd-wrap', l).insertAdjacentHTML('beforebegin', pcdTabs(p, FK));
    const sc = wrap.scrollTop;
    wrap.innerHTML = pokeCardHTML(t, cur(), ED);
    wrap.classList.toggle('pcd-ed', ED);
    wrap.scrollTop = sc;
    $('[data-pced]', l).classList.toggle('pri', ED);
    $('[data-pced]', l).textContent = ED ? '✓ 편집 끝' : '✎ 편집';
  };
  const done = () => {
    const old = p;
    if (fresh() && old !== p) {
      const keep = JSON.parse(JSON.stringify(old));
      delete keep.open;
      delete keep.tab;
      Object.assign(p, keep);
    }
    save();
    try {
      refreshTrainer(t);
    } catch (e) {}
    draw();
  };
  const back = () => {
    const iv = setInterval(() => {
      if (!l.isConnected) {
        clearInterval(iv);
        return;
      }
      if (layers.length <= depth) {
        clearInterval(iv);
        done();
      }
    }, 200);
  };
  const askStr = (title, v, multi) =>
    new Promise(res => {
      const m = openModal(
        `<div class="mhead"><h2>${esc(title)}</h2></div><div class="mbody">${multi ? `<textarea data-as rows="6" style="width:100%">${esc(v || '')}</textarea>` : `<input data-as value="${esc(v || '')}" style="width:100%">`}</div><div class="mfoot"><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" data-x="ok">확인</button></div>`
      );
      const inp = $('[data-as]', m);
      setTimeout(() => {
        inp.focus();
        inp.select && inp.select();
      }, 30);
      if (!multi)
        inp.addEventListener('keydown', e => {
          if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            const v2 = inp.value;
            closeModal();
            res(v2);
          }
        });
      m.addEventListener('click', e => {
        const x = e.target.closest('[data-x]');
        if (!x) return;
        const v2 = x.dataset.x === 'ok' ? inp.value : null;
        closeModal();
        res(v2);
      });
    });
  $('[data-pced]', l).onclick = () => {
    ED = !ED;
    if (ED) FK = null;
    draw();
  };
  l.addEventListener('click', e => {
    const b = e.target.closest('[data-pcfk]');
    if (!b) return;
    const k = b.dataset.pcfk;
    FK = k === '' ? null : +k;
    draw();
  });
  wrap.addEventListener('click', async e => {
    const b = e.target.closest('[data-pce]');
    if (!b || !ED) return;
    e.preventDefault();
    fresh();
    const k = b.dataset.pce,
      v = b.dataset.v;
    if (k === 'name') {
      const n = await askStr('이름', p.name);
      if (n != null) {
        p.name = n.trim();
        done();
      }
      return;
    }
    if (k === 'memo') {
      const n = await askStr('메모', p.memo, true);
      if (n != null) {
        p.memo = n;
        done();
      }
      return;
    }
    if (k === 'abil') {
      openPicker('abil', {
        hideOldOnly: !isOld(p),
        chosen: () => new Set([p.ability]),
        onPick: n => {
          p.ability = n;
        }
      });
      return back();
    }
    if (k === 'item') {
      openPicker('items', {
        onPick: n => {
          p.item = n;
        }
      });
      return back();
    }
    if (k === 'itemx') {
      p.item = '';
      return done();
    }
    if (k === 'mvadd') {
      openPicker('moves', {
        title: '기술 검색·추가',
        multi: true,
        hideOldOnly: !isOld(p),
        chosen: () => new Set(p.moves.map(m => m.name)),
        onPick: n => {
          const m = { name: n, half: false };
          p.moves.push(m);
          if (isBigMv(t, p, m)) toast(`「${n}」 소켓 ${moveSock(p, m)} · ${bigMvRule(t)} · 경고만 띄우고 넣었습니다`);
          else if (followWide(p)) toast(followWideTxt(followWide(p)));
        },
        onRemove: n => {
          p.moves = p.moves.filter(m => m.name !== n);
        }
      });
      return back();
    }
    if (k === 'mved') {
      const ix = p.moves.findIndex(m => m.name === v);
      if (ix < 0) return;
      openPicker('moves', {
        title: `「${v}」 대신 넣을 기술`,
        hideOldOnly: !isOld(p),
        onPick: n => {
          if (p.moves.some((m, j) => j !== ix && m.name === n)) return toast('이미 있는 기술입니다');
          p.moves[ix] = Object.assign({}, p.moves[ix], { name: n });
        }
      });
      return back();
    }
    if (k === 'types') {
      const TY = S.db.types.map(x => x[0]);
      const ty = TY.includes('-') ? TY : ['-', ...TY];
      const EG = eggOpts();
      const sl = (f, lab, opts) =>
        `<label class="lbl">${lab}<select data-tf="${f}">${opts.map(o => `<option value="${esc(o)}" ${o === (p[f] || '-') ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
      const m = openModal(
        `<div class="mhead"><h2>타입 · 알그룹</h2></div><div class="mbody"><div class="fgrid">${sl('t1', '타입1', ty)}${sl('t2', '타입2', ty)}${sl('t3', '타입3', ty)}${sl('tera', '테라', ty)}${sl('egg1', '알그룹1', EG)}${sl('egg2', '알그룹2', EG)}</div></div><div class="mfoot"><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" data-x="ok">확인</button></div>`
      );
      m.addEventListener('click', ev => {
        const x = ev.target.closest('[data-x]');
        if (!x) return;
        if (x.dataset.x === 'ok')
          m.querySelectorAll('[data-tf]').forEach(se => {
            p[se.dataset.tf] = se.value;
          });
        closeModal();
        if (x.dataset.x === 'ok') done();
      });
      return;
    }
    if (k === 'base') {
      const m = openModal(
        `<div class="mhead"><h2>종족치</h2></div><div class="mbody"><div class="fgrid">${STATS.map((sn, i) => `<label class="lbl">${sn}<input type="number" min="0" step="1" data-bs="${i}" value="${esc(p.base[i] ?? '')}"></label>`).join('')}</div><div class="small muted" data-bst style="margin-top:6px"></div></div><div class="mfoot"><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" data-x="ok">확인</button></div>`
      );
      const sum = () => {
        $('[data-bst]', m).textContent = '합 ' + [...m.querySelectorAll('[data-bs]')].reduce((a, i) => a + (+i.value || 0), 0);
      };
      sum();
      m.addEventListener('input', sum);
      m.addEventListener('click', ev => {
        const x = ev.target.closest('[data-x]');
        if (!x) return;
        if (x.dataset.x === 'ok')
          m.querySelectorAll('[data-bs]').forEach(i => {
            const v2 = i.value.trim();
            p.base[+i.dataset.bs] = v2 === '' ? '' : String(Math.max(0, Math.round(+v2) || 0));
          });
        closeModal();
        if (x.dataset.x === 'ok') done();
      });
      return;
    }
    if (k === 'mvdel') {
      const ix = p.moves.findIndex(m => m.name === v);
      if (ix >= 0) {
        p.moves.splice(ix, 1);
        done();
      }
      return;
    }
    if (k === 'potadd') {
      const ix = p.pots.findIndex(n => !n);
      if (ix < 0) return toast('포텐셜 빈 칸이 없습니다');
      openPotEditor(t, p, ix);
      return back();
    }
    if (k === 'poted') {
      openPotEditor(t, p, +v);
      return back();
    }
    if (k === 'potdel') {
      const x = +v;
      if (!(await ask(`포텐셜 「${esc(p.pots[x] || '')}」을(를) 뺄까요?`, '빼기'))) return;
      const was = p.pots[x];
      p.pots[x] = '';
      p.potEff[x] = '';
      p.potKind[x] = '';
      autoForget(p, was);
      return done();
    }
    if (k === 'exadd') {
      if (!p.excl || !p.excl.name) {
        openPotEditor(t, p, 'excl');
        return back();
      }
      p.exclX = p.exclX || [];
      p.exclX.push({ name: '', eff: '' });
      save();
      openPotEditor(t, p, { ex: p.exclX.length - 1 });
      return back();
    }
    if (k === 'exed') {
      openPotEditor(t, p, v === 'excl' ? 'excl' : { ex: +String(v).slice(1) });
      return back();
    }
  });
  $('[data-pcgo]', l).onclick = () => {
    closeModal();
    goPoke(t, p);
  };
  /* 10-24 망령: 트레이너 카드의 포켓몬 동그라미 → 한 장 요약에서도 바로 지울 수 있게 */
  const pcdel = async () => {
    const j = t.pokemon.indexOf(p);
    if (j < 0) return;
    if (
      !(await ask(
        `포켓몬 시트 「${esc(p.name || '이름 없음')}」을(를) 삭제할까요?<br><span class="small muted">${esc(t.name || '')} 의 ${j + 1}번째 포켓몬 · 5초 안에 「실행 취소」로 되돌릴 수 있습니다</span>`,
        '삭제'
      ))
    )
      return;
    t.pokemon.splice(j, 1);
    save();
    closeModal();
    renderChar();
    undoDel(`「${p.name || '이름 없음'}」 삭제`, () => {
      const T2 = S.trainers.find(x => x.id === t.id);
      if (!T2) return toast('트레이너가 사라져 되살리지 못했습니다');
      T2.pokemon.splice(Math.min(j, T2.pokemon.length), 0, p);
      save();
      renderChar();
      goNew('pk-' + p.id);
    });
  };
  $('[data-pcmore]', l).onclick = () =>
    pcdel(); /* 11-03 20:13 망령 「한 장 요약은 왜 ⋯ 로 둬」: ⋯ 메뉴 없이 삭제 단추를 바로 (확인 창 · 5초 실행 취소는 그대로) */
  $('[data-pcpng]', l).onclick = async () => {
    if (ED) {
      ED = false;
      draw();
    }
    const el = $('.pcd', l);
    try {
      if (!window.html2canvas)
        await new Promise((ok, no) => {
          const sc = document.createElement('script');
          sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
          sc.onload = ok;
          sc.onerror = () => no(new Error('html2canvas 를 불러오지 못했다'));
          document.head.appendChild(sc);
        });
      const bg = pngBg();
      const cv = await pngShot(el, bg, t, cur());
      const a = document.createElement('a');
      a.download = (cur().name || '포켓몬') + '.png';
      a.href = cv.toDataURL('image/png');
      a.click();
    } catch (err) {
      toast('PNG 로 저장하지 못했습니다 (' + err.message + ')');
    }
  };
  /* 11-02 망령 「한 장 요약 「시트로」 옆에 디코로 — 지정해 둔 스레드에」: 그림(webp) → 저장소 oremas/dc/<방>/ → 웹툴 방의 om_dc_card (서버가 웹후크로 보낸다).
    방 · 신분: 세션 노트 안이면 그 캠페인에 이어 둔 웹툴 방 · 노트의 웹툴 신분, 따로 열었으면 이 브라우저가 들어간 웹툴 방 (supabase/patch_2026-11-02_게시판_디스코드.sql) */
  $('[data-pcdc]', l).onclick = async () => {
    const b = $('[data-pcdc]', l);
    if (b.disabled) return;
    if (ED) {
      ED = false;
      draw();
    }
    const lab = b.textContent;
    b.disabled = true;
    b.textContent = '방 찾는 중…';
    try {
      const tg = await dcTarget();
      if (!tg) throw new Error('이 브라우저가 들어간 웹툴 방이 없어요 — 웹툴 방에 한 번 들어온 뒤 다시 눌러 주세요');
      if (!tg.secret)
        throw new Error('이 브라우저는 그 웹툴 방(「' + tg.room + '」)에 앉은 적이 없어요 — 웹툴에서 GM 이나 자리로 한 번 들어와 주세요');
      b.textContent = '그리는 중…';
      const el = $('.pcd', l);
      if (!window.html2canvas)
        await new Promise((ok, no) => {
          const sc = document.createElement('script');
          sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
          sc.onload = ok;
          sc.onerror = () => no(new Error('html2canvas 를 불러오지 못했다'));
          document.head.appendChild(sc);
        });
      const bg = pngBg();
      const cv = await pngShot(el, bg, t, cur());
      const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
      if (!blob) throw new Error('그림을 만들지 못했어요');
      b.textContent = '올리는 중…';
      const SB = dcSb();
      const path = 'dc/' + tg.room + '/' + (p.id || 'card') + '_' + Date.now().toString(36) + '.webp';
      const up = await SB.storage.from('oremas').upload(path, blob, { upsert: false, contentType: 'image/webp', cacheControl: '31536000' });
      if (up.error) throw new Error('그림을 올리지 못했어요: ' + up.error.message);
      const url = SB.storage.from('oremas').getPublicUrl(path).data.publicUrl;
      b.textContent = '보내는 중…';
      const av = /^https?:\/\//.test(t.image || '') ? t.image : '';
      await dcCardSend(SB, tg, {
        p_title: pokeTitle(p),
        p_sub: t.name || '',
        p_img: url,
        p_who: { n: t.name || p.name || '', img: av }
      });
    } catch (err) {
      toast(String((err && err.message) || err));
    }
    b.disabled = false;
    b.textContent = lab;
  };
}
/* ---- 11-02 디코로: 웹툴 방 · 신분 찾기 (세션 노트 · 웹툴과 같은 주소라 localStorage 를 같이 본다) ---- */
let DCSB = null;
const dcSb = () => DCSB || (DCSB = supabase.createClient(MKM_CONFIG.supabaseUrl, MKM_CONFIG.supabaseKey, { auth: { persistSession: false } }));
const dcLS = (k, d) => {
  try {
    const v = localStorage.getItem(k) ?? sessionStorage.getItem(k);
    return v == null ? d : JSON.parse(v);
  } catch (e) {
    return d;
  }
};
async function dcWho(room) {
  const C = [];
  const a = dcLS('om_acct', null);
  if (a && a.token) C.push('u:' + a.token);
  const r = (dcLS('om_rooms', []) || []).find(x => x && x.id === room);
  if (r && r.gm) C.push(r.gm);
  const si = dcLS('om_seat_' + room, null);
  if (si && si.secret) C.push(si.secret);
  let seat = '';
  for (const s of C) {
    try {
      const q = await dcSb().rpc('om_whoami', { p_room: room, p_secret: s });
      if (!q.error && q.data) {
        if (q.data === 'gm') return s;
        if (!seat) seat = s;
      }
    } catch (e) {}
  }
  return seat;
}
async function dcTarget() {
  /* 세션 노트 안(같은 주소의 부모 창): 그 캠페인에 이어 둔 웹툴 방 */
  try {
    const P = window.parent;
    if (P && P !== window && P.NT && P.NT_PHONE) {
      const room = ((((P.NT.ST || {}).campInfo || {}).data || {}).om || {}).room;
      if (room) {
        try {
          await P.NT_PHONE.load();
        } catch (e) {}
        const id = P.NT_PHONE.PH && P.NT_PHONE.PH.id;
        return { room, secret: id && id.room === room && id.secret ? id.secret : await dcWho(room) };
      }
    }
  } catch (e) {}
  /* 따로 연 제작기: 이 브라우저가 들어간 웹툴 방 (하나면 그것, 여럿이면 고른다 — 고른 방은 기억) */
  const rooms = new Map();
  for (const r of dcLS('om_rooms', []) || []) if (r && r.id) rooms.set(r.id, r.name || r.id);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('om_seat_')) {
        const id = k.slice(8);
        if (id && !rooms.has(id)) rooms.set(id, id);
      }
    }
  } catch (e) {}
  if (!rooms.size) return null;
  const last = dcLS('mk_dc_room', '');
  let room = last && rooms.has(last) ? last : rooms.size === 1 ? [...rooms.keys()][0] : '';
  if (!room)
    room = await new Promise(res => {
      const m = openModal(
        `<div class="mhead"><h2>어느 웹툴 방의 디스코드로?</h2></div><div class="mbody"><div class="small muted" style="margin-bottom:8px">그 방의 설정 「디스코드」 탭에서 이어 둔 스레드로 가요. 고른 방은 기억해요.</div>${[...rooms].map(([id, n]) => `<button class="btn" style="display:block;width:100%;margin:4px 0;text-align:left" data-dcr="${esc(id)}">${esc(n)} <span class="small muted">${esc(id)}</span></button>`).join('')}</div><div class="mfoot"><span class="sp"></span><button class="btn" data-x>취소</button></div>`
      );
      m.addEventListener('click', e => {
        const x = e.target.closest('[data-dcr]');
        if (x) {
          closeModal();
          res(x.dataset.dcr);
          return;
        }
        if (e.target.closest('[data-x]')) {
          closeModal();
          res('');
        }
      });
    });
  if (!room) return null;
  const secret = await dcWho(room);
  if (secret)
    try {
      localStorage.setItem('mk_dc_room', JSON.stringify(room));
    } catch (e) {}
  return { room, secret };
}
/* 지시 체계 (10-23 망령): 명령 = ORDER(4식), 지령 = COMMAND(6령). t.orders={preset,tc,base}. 오레마스로 가져가면 이 설정으로 횟수가 채워진다 (오레마스 OM_ORDERS 와 같은 표) */
const TORD = (() => {
  const CL = [
    '기본-일반',
    '기본-숙달',
    '기본-숙달 (지시 A)',
    '십계-영창 (지시 B)',
    '십계-영창 (지시 A)',
    '십계-영창 (지시 AA)',
    '특수-방해',
    '특수-야생',
    '십계-영창 (지시 C)',
    '십계-결계 (지시 D)',
    '기본-4식 (지시 D)'
  ];
  const OL = ['협회식 4식', '5계', '칙령', '주인의 칙령'];
  const LORD = {
    0: ['물러나!', '피해라!', '버텨라!', '바꿔라!', '맞춰라!'],
    1: ['지킬 수 없다!', '피할 수 없다!', '버틸 수 없다!', '맞출 수 없다!'],
    2: ['물리결계', '특수결계', '정화의 법계', '치유의 법계', '윤회의 법계', '파계'],
    3: ['주인의 칙령']
  };
  const OK = {
    0: ['retreat', 'dodge', 'endure', 'return', 'snipe'],
    1: ['retreat', 'dodge', 'endure', 'snipe'],
    2: ['retreat', 'dodge', 'endure', 'return', 'snipe', 'special'],
    3: ['retreat']
  };
  const ALL = ['attack', 'defense', 'specialattack', 'specialdefense', 'speed', 'heal', 'accuracy', 'evasion'];
  const CK = {
    0: ALL,
    1: ALL,
    2: ALL,
    3: ALL.slice(0, 5),
    4: ['attack', 'defense', 'specialattack', 'specialdefense', 'speed', 'accuracy', 'evasion'],
    5: ['attack', 'defense', 'specialattack', 'specialdefense', 'speed', 'accuracy', 'evasion'],
    6: ALL,
    7: ['attack', 'defense'],
    8: ALL.slice(0, 5),
    9: [],
    10: []
  };
  const SP = ['공격', '방어', '특공', '특방', '민첩', '회복', '저격', '회피'];
  const YC = ['검의 영창', '방패의 영창', '관의 영창', '잔의 영창', '날개의 영창', '촛불의 영창', '장막의 영창'];
  const LCMD = {
    0: SP.map(x => x + '지령'),
    1: SP.map(x => '숙달' + x + '지령'),
    2: SP.map(x => '숙달' + x + '지령'),
    3: YC.slice(0, 5),
    4: YC,
    5: YC,
    6: SP.map(x => '방해' + x + '지령'),
    7: ['주인의 호령 : 능력', '주인의 호령 : 회복'],
    8: YC.slice(0, 5),
    9: [],
    10: []
  };
  const PRE = [
    ['assoc', '협회식'],
    ['ten', '십계'],
    ['wild', '야생'],
    ['jam', '방해'],
    ['manual', '직접 고름']
  ];
  const tordOf = tc => ((tc >= 3 && tc <= 5) || tc === 8 || tc === 9 ? 2 : tc === 6 ? 1 : tc === 7 ? 3 : 0);
  const rankLv = r => {
    const b = String(r || '')
      .replace(/[+\-]/g, '')
      .toUpperCase();
    const m = { E: 0, D: 0, C: 1, B: 2, A: 3, AA: 4, AAA: 5, S: 6, EX: 6 };
    return m.hasOwnProperty(b) ? m[b] : 1;
  };
  const presetTc = (p, r) => {
    const lv = rankLv(r);
    if (p === 'assoc') return lv >= 3 ? 2 : lv >= 2 ? 1 : lv >= 1 ? 0 : 10;
    if (p === 'ten') return lv >= 4 ? 5 : lv >= 3 ? 4 : lv >= 2 ? 3 : lv >= 1 ? 8 : 9;
    if (p === 'wild') return 7;
    if (p === 'jam') return 6;
    return NaN;
  };
  const zeros = (o, c) => {
    let z = [];
    if (o === 0) z = ['special'];
    if (o === 1) z = ['return', 'special'];
    if (o === 2) z = ['heal'];
    if (o === 3) z = ['dodge', 'endure', 'return', 'snipe', 'special'];
    if (o === 0 && (c <= 1 || c === 10)) z.push('snipe', 'accuracy', 'evasion');
    if (o === 0 && c === 2) z.push('snipe');
    if (o === 2 && c === 3) z.push('special', 'accuracy', 'evasion');
    if (o === 2 && c === 4) z.push('special');
    if (o === 2 && (c === 8 || c === 9)) z.push('endure', 'return', 'snipe', 'special', 'accuracy', 'evasion');
    return z;
  };
  const LO = ['retreat', 'dodge', 'endure', 'return', 'snipe', 'special'],
    LC = ALL;
  const KO = {
    retreat: '물러나',
    dodge: '피해라',
    endure: '버텨라',
    return: '바꿔라',
    snipe: '맞춰라',
    special: '특수',
    attack: '공격',
    defense: '방어',
    specialattack: '특공',
    specialdefense: '특방',
    speed: '스피드',
    heal: '회복',
    accuracy: '명중',
    evasion: '회피'
  };
  const nameOf = (kind, fam, k) => {
    const keys = (kind === 'o' ? OK : CK)[fam] || [];
    const i = keys.indexOf(k);
    return i < 0 ? '' : ((kind === 'o' ? LORD : LCMD)[fam] || [])[i] || '';
  };
  return { CL, OL, LORD, OK, CK, LCMD, PRE, tordOf, presetTc, zeros, LO, LC, KO, nameOf, rankLv };
})();
/* 1인 기준(2체): ORDER 는 soloOrd.o 개, COMMAND 는 soloOrd.c 개만 골라 쓴다 — 고른 항목만 기준 횟수, 나머지 0. t.orders.pick={o:[키],c:[키]} */
function soloOrdN(kind, t) {
  const n = soloOrdN0(kind, t);
  return kind === 'c' && soloA(t) ? Math.max(n, 3) : n;
}
function soloOrdN0(kind, t) {
  if (soloN(t) === 3) {
    const R3 = RULES().solo3 || SOLO3_DEF;
    const v3 = parseInt(R3[kind], 10);
    return v3 >= 0 ? v3 : +SOLO3_DEF[kind];
  }
  const R = RULES().soloOrd || SOLO_ORD_DEF;
  const v = parseInt(R[kind], 10);
  return v >= 0 ? v : +SOLO_ORD_DEF[kind];
}
/* 10-29 망령: 미사그 대학 트레이너도 「2체 기준」으로 합칠 때 들고 갈 ORDER · COMMAND 를 같은 수만큼 t.orders.pick 에 고른다 (6체 배틀에서는 안 쓴다) */
/* 10-27 망령: 1인 기준(2 · 3체)에서 지시 A 이상은 COMMAND(지령)를 3개 고르고, 그중 하나는 회피나 명중이어야 한다 */
const SOLO_A_MUST = ['evasion', 'accuracy'];
function soloA(t) {
  return (!!soloN(t) || isMisag(t)) && TORD.rankLv((t.ranks || {})['지시']) >= 3;
}
function soloMustOk(t, pk, avail) {
  if (!soloA(t)) return true;
  const can = SOLO_A_MUST.filter(k => avail.includes(k));
  return !can.length || pk.some(k => can.includes(k));
}
function tOrdPick(t, kind) {
  const pk = ((t.orders || {}).pick || {})[kind];
  return Array.isArray(pk) ? pk : [];
}
function ordAvail(t, kind) {
  const o = t.orders || {};
  if (!o.preset) return [];
  const tc = tOrdTc(t),
    to = TORD.tordOf(tc),
    z = TORD.zeros(to, tc),
    ty = o.type || {},
    def = kind === 'o' ? to : tc;
  return (kind === 'o' ? TORD.LO : TORD.LC).filter(k => {
    const v = ty[kind + '_' + k];
    const f = v == null ? def : +v;
    return !!TORD.nameOf(kind, f, k) && (f !== def || !z.includes(k));
  });
}
function tOrdTc(t) {
  const o = t.orders || {};
  if (o.preset === 'manual') return Math.max(0, Math.min(TORD.CL.length - 1, +o.tc || 0));
  return TORD.presetTc(o.preset, (t.ranks || {})['지시']);
}
/* 10-29 망령 「4식 6령 설정도 (노트 학생증의) 고유 아래에」: 노트가 읽는 지시 체계 요약 — tOrdHTML 칩과 같은 규칙.
   {preset, presetName, rk, oName, cName, base, o:[{k,nm,n,ex,off,pick}], c:[…], mode:'solo'|'misag'|'', pickN:{o,c}, offN:{o,c}|null} */
function ordSnap(t) {
  const o = t.orders || {};
  const p = o.preset || '';
  if (!p) return { preset: '' };
  const base = o.base == null || o.base === '' ? 1 : +o.base;
  const tc = tOrdTc(t),
    to = TORD.tordOf(tc),
    z = TORD.zeros(to, tc),
    ty = o.type || {};
  const row = kind => {
    const keys = kind === 'o' ? TORD.LO : TORD.LC,
      def = kind === 'o' ? to : tc,
      L = kind === 'o' ? TORD.OL : TORD.CL;
    const out = [];
    for (const k of keys) {
      const v = ty[kind + '_' + k];
      const f = v == null ? def : +v;
      const ex = f !== def;
      const nm = TORD.nameOf(kind, f, k);
      if (!nm && !ex) continue;
      const avail = !(!nm || (!ex && z.includes(k)));
      const off = isMisag(t) && misagOrdOff(t, kind).includes(k);
      const pick = tOrdPick(t, kind).includes(k);
      const zero = !avail || (t.solo && !pick) || off;
      out.push({ k, nm: nm || TORD.KO[k], n: zero ? 0 : base, ex: ex ? L[f] : '', off, pick, avail });
    }
    return out;
  };
  return {
    preset: p,
    presetName: (TORD.PRE.find(x => x[0] === p) || [])[1] || p,
    rk: (t.ranks || {})['지시'] || '',
    oName: TORD.OL[to] || '',
    cName: TORD.CL[tc] || '',
    base,
    o: row('o'),
    c: row('c'),
    mode: t.solo ? 'solo' : isMisag(t) ? 'misag' : '',
    pickN: { o: soloOrdN('o', t), c: soloOrdN('c', t) },
    offN: isMisag(t) ? misagOrdNeed(t) : null
  };
}
/* 11-11 망령 「4식 6령도 설정에서 3체 때 추가로 들고 갈 거 설정을 할 수 있어야」: 미사그 서브(1인 3체) — 2체 몫(pick) 에 더해 3+3 때 추가로 들고 갈 항목(pick3). 개수 = 1인 기준 (3체) 고르기 수 − 2체 고르기 수 */
function misag3OrdN(kind, t) {
  const R3 = RULES().solo3 || SOLO3_DEF;
  const v3 = parseInt(R3[kind], 10);
  const n3 = (v3 >= 0 ? v3 : +SOLO3_DEF[kind]) + (kind === 'c' && soloA(t) ? 1 : 0);
  return Math.max(0, n3 - soloOrdN(kind, t));
} /* 11-11 망령 「인당 기본 4식 2 · 6령 3, 지시 A 는 추가 지령 하나 더 → 6령 4」 */
function tOrdPick3(t, kind) {
  const pk = ((t.orders || {}).pick3 || {})[kind];
  return Array.isArray(pk) ? pk : [];
}
function pick3Bar(t, ti, kind, L) {
  const n = misag3OrdN(kind, t);
  if (!n || !L.length) return '';
  const pk = tOrdPick3(t, kind).filter(k => L.some(x => x[0] === k));
  const ok = pk.length === Math.min(n, L.length);
  return `<div class="ordpick ${ok ? '' : 'need'}"><span class="small"><b>3체 기준 (서브)</b> <span class="muted" title="2명이서 3+3 으로 합칠 때 — 위 2체 몫에 더해 들고 갈 것">· 3+3 때 추가로 들고 갈 것</span> · ${L.length}개 중 <b>${n}</b>개 <b class="num">${pk.length}/${n}</b></span>${L.map(([k, nm]) => `<button type="button" class="ordpb ${pk.includes(k) ? 'on' : ''}" data-act="tordPick3" data-i="${ti}" data-kind="${kind}" data-key="${k}" aria-pressed="${pk.includes(k)}">${esc(nm)}</button>`).join('')}</div>`;
}
function tOrdHTML(t, ti) {
  const o = t.orders || {};
  const p = o.preset || '';
  const rk = (t.ranks || {})['지시'] || 'C';
  const base = o.base == null || o.base === '' ? 1 : +o.base;
  const opts =
    `<option value="" ${!p ? 'selected' : ''}>정하지 않음 (오레마스 방 설정)</option>` +
    TORD.PRE.map(([k, n]) => {
      const tc = TORD.presetTc(k, rk);
      return `<option value="${k}" ${p === k ? 'selected' : ''}>${n}${isNaN(tc) ? '' : ' → ' + esc(TORD.CL[tc])}</option>`;
    }).join('');
  let prev = '';
  if (p) {
    const tc = tOrdTc(t),
      to = TORD.tordOf(tc),
      z = TORD.zeros(to, tc);
    const ty = o.type || {};
    const avl = { o: [], c: [] };
    const chips = kind => {
      const keys = kind === 'o' ? TORD.LO : TORD.LC,
        def = kind === 'o' ? to : tc,
        L = kind === 'o' ? TORD.OL : TORD.CL;
      let exn = 0;
      const h = keys
        .map(k => {
          const v = ty[kind + '_' + k];
          const f = v == null ? def : +v;
          const ex = f !== def;
          if (ex) exn++;
          const nm = TORD.nameOf(kind, f, k);
          const avail = !(!nm || (!ex && z.includes(k)));
          const zero = !avail || (t.solo && !tOrdPick(t, kind).includes(k)) || (isMisag(t) && misagOrdOff(t, kind).includes(k));
          if (!nm && !ex) return '';
          if (avail) avl[kind].push([k, nm]);
          return `<label class="ordc ed ${zero ? 'z' : ''} ${ex ? 'ex' : ''}" title="${esc(TORD.KO[k])} — 눌러서 이 항목만 다른 계열로${ex ? ' (지금 예외: ' + L[f] + ')' : ''}"><span>${esc(nm || TORD.KO[k])}</span><b>${zero ? 0 : base}</b>${ex ? '<i>예외</i>' : ''}<select data-tordx="${ti}" data-kind="${kind}" data-key="${k}" aria-label="${esc(TORD.KO[k])} 계열">${L.map((n, i) => `<option value="${i}" ${f === i ? 'selected' : ''}>${esc(n)}${i === def ? ' (기본)' : ''} — ${esc(TORD.nameOf(kind, i, k) || '없음')}</option>`).join('')}</select></label>`;
        })
        .join('');
      const add = keys.filter(k => ty[kind + '_' + k] == null && !TORD.nameOf(kind, def, k) && L.some((_, i) => TORD.nameOf(kind, i, k)));
      return (
        h +
        (add.length
          ? `<label class="ordc add" title="이 계열에 없는 항목을 다른 계열에서 가져온다"><span>＋ 다른 계열 항목</span><select data-tordadd="${ti}" data-kind="${kind}"><option value="">고르기</option>${add.map(k => L.map((n, i) => (TORD.nameOf(kind, i, k) ? `<option value="${k}:${i}">${esc(TORD.KO[k])} — ${esc(TORD.nameOf(kind, i, k))} (${esc(n)})</option>` : '')).join('')).join('')}</select></label>`
          : '') +
        (exn
          ? `<button type="button" class="btn xs ghost" data-act="tordReset" data-i="${ti}" data-kind="${kind}" title="예외 계열을 모두 지우고 기본으로">예외 ${exn}개 되돌리기</button>`
          : '')
      );
    };
    /* 1인 기준: 쓸 수 있는 항목 중 정해진 수만 고른다 */
    /* 미사그 대학: 각성체 대가(지시)로 빼는 항목을 GM이 고른다 */
    const offBar = kind => {
      const n = misagOrdNeed(t)[kind];
      if (!isMisag(t) || !n) return '';
      const L = avl[kind],
        pk = misagOrdOff(t, kind).filter(k => L.some(x => x[0] === k));
      return `<div class="ordpick off ${pk.length === Math.min(n, L.length) ? '' : 'need'}"><span class="small"><b>각성체 대가</b> · ${L.length}개 중 <b>${n}</b>개 빼기 <b class="num">${pk.length}/${n}</b></span>${L.map(([k, nm]) => `<button type="button" class="ordpb ${pk.includes(k) ? 'on' : ''}" data-act="tordOff" data-i="${ti}" data-kind="${kind}" data-key="${k}" aria-pressed="${pk.includes(k)}">${esc(nm)}</button>`).join('')}</div>`;
    };
    const pickBar = kind => {
      const mg = isMisag(t) && !t.solo;
      if (!t.solo && !mg) return offBar(kind);
      if (!avl[kind].length) return '';
      const L = mg ? avl[kind].filter(x => !misagOffNow(t, kind).includes(x[0])) : avl[kind],
        n = soloOrdN(kind, t),
        pk = tOrdPick(t, kind).filter(k => L.some(x => x[0] === k));
      const must = kind === 'c' && soloA(t) && L.some(x => SOLO_A_MUST.includes(x[0]));
      const mOk =
        kind !== 'c' ||
        soloMustOk(
          t,
          pk,
          L.map(x => x[0])
        );
      const ok = pk.length === Math.min(n, L.length) && mOk;
      return (
        (mg ? offBar(kind) : '') +
        `<div class="ordpick ${ok ? '' : 'need'}"><span class="small"><b>${mg ? '2체 기준' : '1인 기준' + (soloN(t) === 3 ? ' (3체)' : '')}</b>${mg ? ' <span class="muted" title="6체(4+2) 배틀에서는 위 횟수 그대로 · 2체로 합칠 때만 고른 항목을 쓰고 나머지는 0회">· 2체로 합칠 때 들고 갈 것</span>' : ''} · ${L.length}개 중 <b>${n}</b>개 고르기 <b class="num">${pk.length}/${n}</b>${must ? ` · <b class="${mOk ? '' : 'warn'}" title="지시 A 이상 1인 기준: 지령 셋 중 하나는 회피나 명중">회피 · 명중 중 1개 필수${mOk ? ' ✓' : ''}</b>` : ''}</span>${L.map(([k, nm]) => `<button type="button" class="ordpb ${pk.includes(k) ? 'on' : ''}" data-act="tordPick" data-i="${ti}" data-kind="${kind}" data-key="${k}" aria-pressed="${pk.includes(k)}">${esc(nm)}</button>`).join('')}</div>` +
        (mg
          ? pick3Bar(
              t,
              ti,
              kind,
              L.filter(x => !pk.includes(x[0]))
            )
          : '')
      );
    };
    prev = `<div class="ordp"><div><span class="ordk o">ORDER</span><b>명령 (4식)</b><span class="small muted">${esc(TORD.OL[to])} · 칩을 눌러 항목마다 계열을 바꾼다</span></div><div class="ordl">${chips('o')}</div>${pickBar('o')}
   <div><span class="ordk c">COMMAND</span><b>지령 (6령)</b><span class="small muted">${esc(TORD.CL[tc])}</span></div><div class="ordl">${chips('c') || '<span class="small muted">이 계열엔 지령(『6령』 · 『영창』)이 없다</span>'}</div>${pickBar('c')}</div>`;
  }
  return `<div class="tord"><div class="tordh"><b>지시 체계</b><span class="ordk o">ORDER</span><span class="ordk c">COMMAND</span><span class="small muted">지시 ${esc(rk)}</span></div>
  <label class="plrow"><span>지령 종류</span><select data-tord="${ti}" data-k="preset">${opts}</select></label>
  ${p === 'manual' ? `<label class="plrow"><span>계열</span><select data-tord="${ti}" data-k="tc">${TORD.CL.map((n, i) => `<option value="${i}" ${+o.tc === i ? 'selected' : ''}>${i + 1}. ${esc(n)}</option>`).join('')}</select></label>` : ''}
  ${p ? `<label class="plrow"><span>기준 횟수</span><input type="number" min="0" max="9" style="width:64px;flex:none" data-tord="${ti}" data-k="base" value="${base}"><span class="small muted" style="font-weight:400">항목마다 이 횟수</span></label>${prev}` : '<p class="small muted" style="margin:6px 0 0">고르면 오레마스로 가져갈 때 명령(4식)·지령(6령) 계열과 횟수가 자동으로 맞춰진다.</p>'}</div>`;
}
/* 10-28 망령: 미사그 대학 (4+2) 「각성체 대가」 패널 — 등급은 각성 (대가)의 프라이드에서 매번 계산, 고른 것만 t.misagPen 에 */
function misagOut(t) {
  if (!isMisag(t)) return undefined;
  const P = misagPen(t),
    e = misagEff(t);
  const it = [];
  if (e.통솔) {
    for (const k of [...(mHasB(e.통솔) ? [P.b] : []), ...(mHasA(e.통솔) ? [P.a] : [])]) {
      const r = k && misagItem(k);
      if (r) it.push({ key: r[0], grade: r[1], desc: r[2], need: r[3] || '' });
    }
  }
  return {
    grade: misagGrade(t),
    pen: e,
    dist: misagDistPen(t),
    distAw: misagDistAw(t),
    distPl: misagDistPl(t),
    distSolo: (d => (d == null ? d : +d + distExtraAw(t)))(tplSolo('육성', '분배레벨', t.ranks['육성'])),
    /* 11-22 「각성체 분배는 4렙에서 안 늘어나」: 세션 노트 PT 서머리 「각성체 n/m」의 m 에도 조정 · 【준비】 몫 */ excl: misagExclPen(t),
    uq: misagUqPen(t),
    ordOff: e.지시 ? { o: misagOrdOff(t, 'o'), c: misagOrdOff(t, 'c') } : { o: [], c: [] },
    items: it,
    type: P.type || '',
    role: String(P.role || '').trim(),
    note: String(P.note || '').trim(),
    two: misagTwoOut(t)
  };
}
/* 10-30 망령 「세션 노트에도 이어지게」: 2체 기준 요약 — 각성체 2체 몫 검사 글 · 2체 기준으로 고른 4식 · 6령(대가로 뺀 것 제외) · 3계제권 · 검사 켜짐 */
function misagTwoOut(t) {
  let O = null;
  try {
    O = ordSnap(t);
  } catch (e) {}
  const pk = kind => (O && O.preset ? (O[kind] || []).filter(x => x.pick && x.avail && !x.off) : []);
  return {
    checks: misagChecks(t).filter(x => /^(2체 기준|각성체 2체 몫)/.test(x)),
    pick: { o: pk('o').map(x => x.k), c: pk('c').map(x => x.k) },
    names: { o: pk('o').map(x => x.nm), c: pk('c').map(x => x.nm) },
    need: O && O.pickN ? O.pickN : { o: soloOrdN('o', t), c: soloOrdN('c', t) },
    g3: misagG3(t.ranks['육성']) || null,
    b1: mOn('twoB1'),
    role: mOn('twoRole')
  };
}
/* 10-28 망령: 각성체 대가를 짧은 줄로 — 트레이너 카드(서머리)와 각성체 한 장 요약에 띄운다 */
function misagPenLines(t) {
  if (!isMisag(t)) return [];
  const o = misagOut(t),
    e = o.pen,
    out = [];
  const KO = k => TORD.KO[k] || k;
  if (e.지시) {
    const nd = misagOrdNeed(t);
    const off = [...o.ordOff.c, ...o.ordOff.o].map(KO);
    out.push([
      '지시',
      e.지시,
      `${[nd.c ? `지령 −${nd.c}` : '', nd.o ? `명령 −${nd.o}` : ''].filter(Boolean).join(' · ')}${off.length ? ` (${off.join(', ')})` : ''}`
    ]);
  }
  if (e.육성) out.push(['육성', e.육성, `분배레벨 −${o.dist} (각성체 −${misagDistAw(t)} · PL −${misagDistPl(t)})`]);
  if (e.통솔)
    for (const it of o.items)
      out.push([
        '통솔',
        it.grade,
        `${it.key} ${it.desc}${it.need === 'type' && o.type ? ` [${o.type}]` : ''}${it.need === 'role' && o.role ? ` [${o.role}]` : ''}`
      ]);
  if (e.통솔 && !o.items.length) out.push(['통솔', e.통솔, '항목을 아직 안 골랐다']);
  if (e.능력) out.push(['능력', e.능력, `전용 −${o.excl}${o.uq ? ` · 고유 점수 −${o.uq}` : ''}`]);
  return out;
}
function misagPenHTML(t, cls) {
  const L = misagPenLines(t),
    g = misagGrade(t);
  if (!isMisag(t)) return '';
  return `<div class="mpen ${cls || ''}"><span class="mpen-h">각성체 대가 ${g && g !== '?' ? `<b class="mgr g${g}">${g}</b>` : '<i>없음</i>'}</span>${L.map(([c, lv, x]) => `<span class="mpen-i" title="${esc(c + ' ' + lv + ' · ' + x)}"><b>${esc(c)} ${esc(lv)}</b>${esc(x)}</span>`).join('')}${String(misagPen(t).note || '').trim() && g ? `<q class="mpen-q" title="${esc(misagPen(t).note)}">${esc(String(misagPen(t).note).trim())}</q>` : ''}</div>`;
}
function misagHTML(t, ti) {
  MR();
  const P = misagPen(t),
    g = misagGrade(t),
    e = misagEff(t),
    B = `T.${ti}.misagPen`;
  const nm = L =>
    L.map(p => `${esc(p.name || '(이름 없음)')} <span class="faint">${esc(prideOf(p) || '-')}</span>`).join(', ') || '<span class="warn">없음</span>';
  const gLab = g === '?' ? '<span class="warn">등급표에 없음</span>' : g ? `<b class="mgr g${g}">${g}</b>` : '<span class="faint">없음</span>';
  const catHint = {
    지시: `지령 (6령) ${mnum('ordB')}개 · A면 명령 (4식) ${mnum('ordA')}개 더`,
    육성: `분배레벨 −${mnum('distB')} · A면 −${mnum('distA')} 더 (각성체 1/3 · PL 2/3)`,
    통솔: 'B 항목 1택 · A면 A 항목도 1택',
    능력: `전용 포텐셜 총 개수 −${mnum('exclB')} · A면 고유 포텐셜 점수 −${mnum('uqA')} 또는 전용 −${mnum('exclA')} 더`
  };
  const pick =
    g === 'B' || g === 'A'
      ? `<label class="plrow"><span>대가 분류</span><select data-p="${B}.cat"><option value="" ${!P.cat ? 'selected' : ''}>고르기</option>${MISAG_CATS.map(c => `<option value="${c}" ${P.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>${
          g === 'A' && P.cat
            ? `<label class="plrow"><span>A 몫 분류</span><select data-p="${B}.catA"><option value="" ${!P.catA || P.catA === P.cat ? 'selected' : ''}>B 몫과 같은 분류 (${esc(P.cat)})</option>${MISAG_CATS.filter(
                c => c !== P.cat
              )
                .map(c => `<option value="${c}" ${P.catA === c ? 'selected' : ''}>${c} (A만)</option>`)
                .join('')}</select></label>`
            : ''
        }${P.cat && catHint[P.cat] ? '' : `<p class="small muted" style="margin:2px 0 0">${MISAG_CATS.map(c => `${c}: ${esc(catHint[c])}`).join(' · ')}</p>`}`
      : g === 'EX'
        ? `<div class="mgex"><span class="small muted">EX — GM이 분류마다 대가를 정합니다</span>${MISAG_CATS.map(
            c =>
              `<label class="row small" style="gap:4px">${c}<select data-p="${B}.ex.${c}">${[
                ['', '없음'],
                ['B', 'B'],
                ['A', 'A (B 포함)'],
                ['A만', 'A만']
              ]
                .map(([v, l]) => `<option value="${v}" ${(P.ex[c] || '') === v ? 'selected' : ''}>${l}</option>`)
                .join('')}</select></label>`
          ).join('')}</div>`
        : '';
  const lines = [];
  const nd = misagOrdNeed(t);
  if (e.지시)
    lines.push(
      `<li><b>지시 ${e.지시}</b> · ${[nd.c ? `지령 (6령) ${nd.c}개` : '', nd.o ? `명령 (4식) ${nd.o}개` : ''].filter(Boolean).join(' · ')}를 뺍니다 — 위 「지시 체계」에서 고르기 (지금 ${misagOrdOff(t, 'c').length}${nd.o ? ' · ' + misagOrdOff(t, 'o').length : ''})</li>`
    );
  if (e.육성)
    lines.push(
      `<li><b>육성 ${e.육성}</b> · 분배레벨 −${misagDistPen(t)} — 각성체 2체 몫 −${misagDistAw(t)} · PL 4체 몫 −${misagDistPl(t)} (1/3 반올림 · 포인트 표 「분배레벨」 소모에 들어가고, 모자라면 음수만큼 레벨을 깎습니다)</li>`
    );
  if (e.통솔) {
    const types = S.db.types.map(x => x[0]).filter(x => x && x !== '-');
    const roles = [...new Set(t.pokemon.map(p => roleOf(p)).filter(Boolean))];
    const isel = (lv, k) =>
      `<select data-p="${B}.${k}"><option value="" ${!P[k] ? 'selected' : ''}>${lv} 항목 고르기</option>${misagItems(lv)
        .map(r => `<option value="${esc(r[0])}" ${P[k] === r[0] ? 'selected' : ''}>${esc(r[0])} — ${esc(r[2])}</option>`)
        .join('')}</select>`;
    const used = [...(mHasB(e.통솔) ? [P.b] : []), ...(mHasA(e.통솔) ? [P.a] : [])].map(misagItem).filter(Boolean);
    lines.push(
      `<li><b>통솔 ${e.통솔}</b><div class="mgsel">${mHasB(e.통솔) ? isel('B', 'b') : ''}${mHasA(e.통솔) ? isel('A', 'a') : ''}${used.some(r => r[3] === 'type') ? `<label class="row small" style="gap:4px">특정 타입${sel(B + '.type', P.type || '', ['', ...types])}</label>` : ''}${used.some(r => r[3] === 'role') ? `<label class="row small" style="gap:4px">꺼지는 역할<input data-p="${B}.role" value="${esc(P.role || '')}" list="mg-roles-${t.id}" style="width:120px" placeholder="예: 에이스"></label><datalist id="mg-roles-${t.id}">${roles.map(r => `<option value="${esc(r)}">`).join('')}</datalist>` : ''}</div>${used.length ? `<div class="small muted">${used.map(r => `${esc(r[0])} ${esc(r[2])}`).join(' · ')}${used.some(r => /^A/.test(r[1])) ? ' — 배틀 중 판정은 오레마스' : ''}</div>` : ''}</li>`
    );
  }
  if (e.능력)
    lines.push(
      `<li><b>능력 ${e.능력}</b> · 전용 포텐셜 총 개수 −${misagExclPen(t)}${mHasA(e.능력) ? `<div class="mgsel"><label class="row small" style="gap:4px">A 대가<select data-p="${B}.abA"><option value="" ${misagAbA(t) === 'uq' ? 'selected' : ''}>고유 포텐셜 점수 −${mnum('uqA')}</option><option value="excl" ${misagAbA(t) === 'excl' ? 'selected' : ''}>전용 포텐셜 −${mnum('exclA')} 더</option></select></label></div>${misagAbA(t) === 'uq' ? `<span class="small muted">고유 포텐셜 점수 −${misagUqPen(t)} (지금 ${uqScore(t)} / ${uqScoreCap(t.ranks['능력']) - misagUqPen(t)})</span>` : `<span class="small muted">B 몫 −${mnum('exclB')} + A 몫 −${mnum('exclA')}</span>`}` : ''}</li>`
    );
  const W = misagChecks(t);
  return `<div class="panel misagp"><h3>각성체 대가<span class="small muted" style="font-weight:400">미사그 대학 (4+2) · 등급 ${gLab}</span><span class="sp"></span><button class="btn sm ghost" type="button" data-tip="각성체 2체는 GM이 짜고 통솔점을 쓰지 않습니다. 각성 (대가) 1체의 프라이드가 B면 B 대가 하나, A면 같은 분류의 B + A 대가를 PL 쪽이 치릅니다(C는 없음, EX는 GM이 조합). 숫자는 테이블·계산식 「미사그 대학」에서 고칩니다." title="설명">?</button></h3>
  <p class="small" style="margin:0 0 6px">${AW_LAB.free} ${nm(awList(t, 'free'))} · ${AW_LAB.c} ${nm(awList(t, 'c'))}</p>${(() => {
    const g = misagG3(t.ranks['육성']);
    return g
      ? `<p class="small muted" style="margin:0 0 6px">3계제권 · 육성 ${esc(strip(t.ranks['육성'] || ''))}: 각성체 2체 모두 『계제』『속별』 ${esc(g.aw)}개 · PL 4체 중 3개 습득 개체 ${esc(g.pl)}</p>`
      : '';
  })()}
  ${pick}${lines.length ? `<ul class="mgl">${lines.join('')}</ul>` : ''}
  ${g ? `<label class="lbl mgnote">대가 코멘트 <span class="faint">트레이너 카드 · 목록 · 각성체 한 장 요약에 같이 뜬다 · 오레마스에도 넘어간다</span><textarea data-p="${B}.note" rows="2" maxlength="300" placeholder="예: 각성의 대가로 기억 한 조각을 내주었다. 지시가 가끔 들리지 않는다.">${esc(P.note || '')}</textarea></label>` : ''}
  ${W.map(x => `<p class="small warn" style="margin:6px 0 0">⚠ ${esc(x)}</p>`).join('')}</div>`;
}
function trainerHTML(t, ti) {
  if (EMB.one && t.id === EMB.t && t.pokemon.some(x => x.id === EMB.p)) return embOneHTML(t, ti); /* 10-30 노트 「포켓몬 고치기」 = 그 포켓몬 칸만 */
  const P = `T.${ti}`;
  const use = pointUse(t);
  const iv = investCheck(t);
  const pu = ptSockets(t),
    pm = ptMax(t);
  const tOpen = t.open || !!t._q; /* 11-03 이름 검색 중에는 맞는 트레이너를 펼쳐 보인다 (상태는 안 바꿈) */
  return `<section class="folder ${tOpen ? 'open' : ''}" id="tr-${t.id}" data-ti="${ti}" data-si="${ti}">
 <header class="fh tcard ${tDecoCls(t)}" style="${tDecoVars(t)}" data-tog="${P}" data-grab tabindex="0" role="button" data-kbd aria-expanded="${!!t.open}" aria-label="${esc(t.name || '트레이너')} 펼치기/접기"><span class="caret">▸</span><span class="avatar">${safeImg(t.image) ? `<img src="${safeImg(t.image)}" alt="">` : esc([...(t.name || '?')][0] || '?')}</span>
  <div class="tmain"><div class="tl1"><span class="tname">${esc(t.name)}</span>${FAV.btn('t', t.id)}${t.kind === 'npc' ? '<span class="plchip npc" title="NPC — 오레마스 관계도에 NPC 노드로 들어간다">NPC</span>' : ''}${t.priv ? `<span class="kindb privchip" title="${esc('비공개 · ' + (t.ownerName || '') + (ME.gm ? ' (GM 열람)' : ''))}">🔒</span>` : ''}${(t.pl || '').trim() ? `<span class="plchip" title="PL">PL <b>${esc(t.pl.trim())}</b></span>` : ''}</div>${(t.deco || {}).title ? `<div class="ttitle">${esc(t.deco.title)}</div>` : ''}
   <div class="tl3"><span class="row trk">${QUAL.map(q => rkChip(q, t.ranks[q])).join('')}</span><span class="small muted tmeta">${tMetaHTML(t, use)}</span></div></div>
  ${tPartyHTML(t, ti)}${tUqHTML(t, ti)}<span class="sp"></span>
  <div class="tacts">${S.folders.length ? `<select class="tmove" data-tmove="${ti}" aria-label="폴더 이동" title="폴더 이동"><option value="">폴더 없음</option>${[fTreeOpts(tFolder(t))].join('')}</select>` : ''}<button class="btn sm ghost" data-act="decoT" data-i="${ti}" title="카드 색 · 칭호 · 배경 그림 · 무늬">🎨 꾸미기</button><button class="btn sm ghost" data-act="privT" data-i="${ti}" title="비공개 트레이너는 만든 사람(같은 비밀구)과 GM 에게만 보입니다">${t.priv ? '공개로' : '비공개'}</button><button class="btn sm ghost" data-act="cardT" data-i="${ti}" title="이 트레이너를 한 장으로 — 자질 · 고유 · 파티 · 필드 · 기능 확장 (PNG 저장)">▤ 한 장</button><button class="btn sm ghost" data-act="dupT" data-i="${ti}">복제</button>${SH.on ? `<button class="btn sm ghost" data-act="histT" data-i="${ti}" title="공유 DB 에 남은 옛 판 보기 · 되돌리기">이력</button>` : ''}<button class="btn sm ghost danger" data-act="delT" data-i="${ti}">삭제</button></div>${tPenHTML(t)}</header>
 ${
   tOpen
     ? `<div class="fb"><div class="tgrid">
  <div class="panel"><h3>프로필<span class="sp"></span><button class="btn sm" data-act="bioT" data-i="${ti}" title="백스토리 · 성격 · 말투 · 선호하는 전법 · 그 밖에 — 오레마스 캐릭터 탭에 그대로 보인다">상세${bioN(t) ? ` <b class="num">${bioN(t)}</b>` : ''}</button></h3><label class="lbl" for="tn-${t.id}">이름${inp(P + '.name', t.name, { id: 'tn-' + t.id })}</label>
   <div class="imgbox" style="margin-top:8px">${safeImg(t.image) ? `<img src="${safeImg(t.image)}" alt="트레이너 이미지">` : '<span class="small">이미지 없음</span>'}</div>
   <div class="row" style="margin-top:6px"><label class="btn sm" for="img-${t.id}" tabindex="0" role="button" data-kbd>이미지 삽입</label><input type="file" id="img-${t.id}" accept="image/*" data-img="${ti}" hidden><button type="button" class="btn sm ghost" data-act="imgCut" data-i="${ti}" title="포트레이트 따기를 열어 자른 뒤 넣는다">✂ 자르기</button>${t.image ? `<button class="btn sm ghost" data-act="noimg" data-i="${ti}">제거</button>` : ''}</div>
   <h3 style="margin-top:14px"><span style="white-space:nowrap;flex:none">스탠딩</span> <span class="small muted" style="font-weight:normal">오레마스 무대용 · 전신 투명 PNG</span></h3>
   ${standsHtml(t, 't:' + ti)}</div>
  <div class="tright"><div class="panel"><h3>자질<span class="sp"></span><button class="btn sm" data-act="tpl" data-i="${ti}" title="랭크 템플릿(테이블·계산식 탭)을 포인트 기본값에 다시 적용">템플릿 다시 적용</button></h3>
   <table><tr><th>자질</th><th>랭크 <span class="small faint" style="font-weight:400">직접 입력 가능</span></th><th>상세 사항</th></tr>${QUAL.map(q => `<tr><td><b>${q}</b></td><td>${inp(`${P}.ranks.${q}`, t.ranks[q], { w: '76px', list: 'mk-ranks' })}</td><td>${inp(`${P}.detail.${q}`, t.detail[q], { ph: '메모' })}</td></tr>`).join('')}</table>
   <datalist id="mk-ranks">${RANKS.map(r => `<option value="${r}">`).join('')}</datalist><div class="invest ${iv.msg.length ? 'bad' : ''}">${iv.msg.length ? iv.msg.map(esc).join(' · ') : `자질 투자 ${iv.steps}/${iv.allow}회 · 규칙 이상 없음`}</div>
   <p class="small muted" style="margin:6px 0 0">육성 ${esc(t.ranks['육성'])} → 기본 레벨 <b>${baseLevel(t.ranks['육성'])}</b> · 포켓몬 기술 소켓 상한 ${esc((sockRow(t.ranks['육성']) || [])[6] ?? '-')}</p>
   <label class="plrow"><span>PL</span>${inp(P + '.pl', t.pl, { ph: '플레이어 이름' })}</label>
   <label class="plrow" title="오레마스 방으로 가져갈 때 관계도·휴대폰에서 PC(플레이어)인지 NPC 인지"><span>구분</span><select data-p="${P}.kind"><option value="pc" ${t.kind !== 'npc' ? 'selected' : ''}>PC (플레이어 캐릭터)</option><option value="npc" ${t.kind === 'npc' ? 'selected' : ''}>NPC</option></select></label>${tOrdHTML(t, ti)}</div>
  <div class="panel"><h3>포인트<span class="sp"></span>${soloN(t) === 3 ? `<span class="small muted" title="1인 기준 (3체) 파트너 수 — 테이블·계산식 「1인 기준 (3체)」">파트너 ${t.pokemon.filter(p => p.partner).length}/${esc((RULES().solo3 || SOLO3_DEF).partner)}</span>` : ''}${tInMisag(t) ? '<span class="kindb fmrule" title="미사그 규칙 폴더 안이라 미사그 대학 (4+2) 고정 — 폴더 밖으로 옮기거나 폴더 규칙(📜)을 바꾸면 6체 기준으로 돌아간다">🎓 폴더 규칙</span>' : ''}<select data-p="${P}.solo" class="solosel" ${tInMisag(t) ? 'disabled' : ''} title="6체 기준 / 1인 기준 — 바꾸면 포인트 기본값을 그 기준 템플릿으로 다시 맞춘다">${[
    ['', '6체 기준'],
    ['2', '1인 기준 (2체)'],
    ['3', '1인 기준 (3체)'],
    ['m', '미사그 대학 (4+2)']
  ]
    .map(([v, l]) => `<option value="${v}" ${(isMisag(t) ? 'm' : String(soloN(t) || '')) === v ? 'selected' : ''}>${l}</option>`)
    .join('')}</select></h3><table><tr><th>항목</th><th class="n">기본</th><th class="n">소모</th><th class="n">잔여</th></tr>
   ${ptItems()
     .map(([k, d, a]) => {
       if (t.base[k] == null) t.base[k] = +d || 0;
       const dm = (a === 'rank' ? rankDump(t) : 0) + (a === 'dist' ? distExtra(t) : 0);
       const r = (+t.base[k] || 0) + dm - (use[k] || 0);
       if (ptItemOff(t, a))
         return `<tr class="muted"><td>${esc(k)}</td><td class="n" colspan="3" title="${esc(F_RULE.mong.tip)}">몽환 세계 · 쓰지 않음</td></tr>`;
       return `<tr><td>${esc(k)}${
         a === 'dist'
           ? `<div class="row small" style="gap:4px;flex-wrap:nowrap" title="강자 NPC · 보상 등으로 늘리거나 줄인 분배레벨 몫 (−도 된다). 【준비】 「분배 레벨 : ±N」 포텐셜 · 고유는 저절로 더한다"><span class="muted">조정</span>${inp(P + '.distAdj', t.distAdj ?? '', { w: '44px', num: 1, ph: '0' })}${inp(P + '.distNote', t.distNote ?? '', { w: '80px', ph: '사유' })}</div>${(() => {
               const tip = distExtraTip(t);
               return tip
                 ? `<div class="small muted" title="${esc(tip)}">+ ${distExtra(t)} (${esc(tip.length > 36 ? tip.slice(0, 36) + '…' : tip)})</div>`
                 : '';
             })()}`
           : ''
       }</td><td class="n">${inp(`${P}.base.${seg(k)}`, t.base[k], { w: '52px', num: 1 })}</td><td class="n">${use[k] || 0}</td><td class="n ${r < 0 ? 'warn' : ''}">${r}</td></tr>`;
     })
     .join('')}</table>
   <div class="row" style="margin-top:8px"><b class="small">포인트 사용 항목</b><span class="sp"></span><button class="btn sm" data-act="addPt" data-i="${ti}">+ 항목</button></div>
   <p class="small muted" style="margin:6px 0 0">자동 소모 · ${
     ptItems()
       .filter(x => x[2])
       .map(([n, , a]) => `${esc(n)} ${autoUse(t, a)} (${esc(PTI_AUTO[a] || a)})`)
       .join(' · ') || '없음'
   }</p>
   ${
     t.pts
       .map((n, i) => {
         const r = idx.points.get(n);
         return `<div class="row small" style="margin-top:4px"><span style="flex:1;min-width:0"><b>${esc(n)}</b> <span class="muted">${r ? esc(r[3] + ' −' + r[6]) : ''}</span></span><button class="btn sm ghost" data-act="delPt" data-i="${ti}" data-j="${i}" aria-label="삭제">✕</button></div>`;
       })
       .join('') || '<p class="small faint" style="margin:4px 0 0">사용한 항목이 없습니다.</p>'
   }${sk3Html(t, ti)}</div>
 </div></div>
 <div class="panel uqpanel"><h3>『고유 포텐셜』<span class="small muted" style="font-weight:400">능력 ${esc(t.ranks['능력'])} · 최대 ${esc(abilLimits(t.ranks['능력']).u)}개${
   isMisag(t)
     ? (() => {
         const sc = uqScore(t),
           cp = uqScoreCap(t.ranks['능력']) - misagUqPen(t);
         return ` · 점수 <b class="num ${sc > cp ? 'warn' : ''}">${sc}</b> / ${cp}${misagUqPen(t) ? ` <span class="warn">(각성체 대가 −${misagUqPen(t)})</span>` : ''}`;
       })()
     : ''
 }</span><span class="sp"></span><button class="btn sm" data-act="addU" data-i="${ti}">+ 고유 포텐셜</button></h3><div class="uql">
  ${t.unique.map((u, i) => uqCard(u, i, ti)).join('') || '<p class="small faint" style="margin:4px 0 0">아직 없습니다 — 「+ 고유 포텐셜」</p>'}</div></div>
 <div class="panel mcpanel">${mcodeHtml(t, ti)}</div>
 <div class="panel">${fieldsHtml(t, `data-i="${ti}"`, 't')}</div>
 <div class="panel mksppanel">${spHtml(t, ti)}</div>
 <div class="panel mksppanel">${extHtml(t, ti)}</div>
  <div class="panel mksppanel">${formsHtml(t, ti, null, 's', `T.${ti}`, 1)}</div>   <!-- 11-14 공유 폼체인지 -->   <!-- 10-27 망령: 기능 확장 · 해석 차단 기본값 -->   <!-- 10-26 망령: SP · 서포터는 필드 전개처럼 따로 가로 칸 -->
 ${isMisag(t) ? misagHTML(t, ti) : ''}<div class="panel ptbar"><h3>PT 기술점<b class="num ${pu > pm && !ruleOff(t, 'sock') ? 'warn' : ''}">${pu}</b>${ruleOff(t, 'sock') ? `<span class="kindb fmrule" title="${esc(F_RULE.mong.tip)}">몽환 세계 · 상한 없음 · ${mongGye(t)}계제</span>` : `<span class="small muted">/ 최대치</span>${inp(P + '.ptMax', t.ptMax, { w: '58px', num: 1, ph: String(ptMaxDef(t)) })}`}${t.solo ? `<span class="small muted">1인 기준 (${soloN(t)}체)</span>` : ''}${isMisag(t) ? `<span class="small muted">PL 4체 · 각성체 <b class="num ${ptSockets(t, true) > misagGmCap(t) ? 'warn' : ''}">${ptSockets(t, true)}</b> / ${misagGmCap(t)}</span>` : ''}<button class="btn sm pttyb" type="button" data-act="ptType" data-i="${ti}" title="이 PT의 타입 구성 · 공통 약점 · 보완 후보">🛡 타입 일관성</button><span class="sp"></span>${(() => {
   const L = abilLimits(t.ranks['능력'], t.solo);
   const xp = misagExclPen(t);
   const n = t.pokemon.reduce((a, p) => a + exclAll(p).length, 0);
   const per = strip(t.ranks['능력']) === 'AAA' ? 2 : 1;
   const over = t.pokemon.filter(p => exclAll(p).length > per).map(p => p.name || '(이름 없음)');
   return `<span class="small" style="font-weight:500">전용 포텐셜 <b class="num ${n > L.x - xp ? 'warn' : ''}">${n}</b> / ${esc(L.xs)}${xp ? ` <span class="warn">− ${xp} (각성체 대가)</span>` : ''}${over.length ? ` <span class="warn">· 1체에 ${per}개 초과: ${esc(over.join(', '))}</span>` : ''} <span class="faint">· 능력 ${esc(t.ranks['능력'])}</span></span>`;
 })()}${ruleOff(t, 'disc') ? '' : `<span class="small muted">· 할인 ${discUsed(t)} / ${esc(t.base['「기술 할인점」'] ?? '-')}</span>`}<button class="btn sm ghost" type="button" data-tip="PT 기술점은 각 포켓몬의 기술 소켓 합계이며, 『올드 타입』 계열은 기술 4개에 ${oldSock()}점으로 고정됩니다(테이블·계산식 탭에서 변경). 최대치를 비워 두면 육성 랭크의 「최대치」를 씁니다. 기술 옆 「할인」을 체크하면 「기술 할인점」이 1점씩 소모됩니다. 각 포켓몬의 역할·특성·소지품·종족치·프라이드·기술 소켓·전용 포텐셜은 아래 포켓몬 줄에 있습니다." title="설명">?</button></h3>
  ${ruleOff(t, 'sock') ? '' : `<div class="meter ${pu > pm ? 'over' : ''}"><i style="width:${pm ? Math.min(100, (pu / pm) * 100) : 0}%"></i></div>`}${leadBar(t)}
  ${ptChecks(t)
    .map(x => `<p class="small warn" style="margin:6px 0 0">⚠ ${esc(x)}</p>`)
    .join('')}</div>
 ${(() => {
   const K = itemSockMk(t);
   const over = K.cap != null && K.u > K.cap + 1e-9;
   const left = K.cap != null ? Math.round((K.cap - K.u) * 10) / 10 : null; /* 11-04 망령: PT 소지품 소켓 */
   return `<div class="panel ptbar isockbar"><h3>소지품 소켓<b class="num ${over ? 'warn' : ''}">${K.u}</b><span class="small muted">/ ${K.cap != null ? K.cap : '—'}</span>${left != null ? `<span class="small ${over ? 'warn' : 'muted'}">${over ? `${-left} 넘음` : `${left} 남음`}</span>` : ''}<span class="small muted" title="${esc(K.list.join('\n') || '지닌 소지품 없음')}">지시 ${esc(K.rk || '-')}${K.sn ? ` · 1인 기준 (${K.sn}체)` : ''} 기본 ${K.cap0 != null ? K.cap0 : '—'}${K.unk ? ` · 소켓 모름 ${K.unk}` : ''}</span><span class="sp"></span>
   <label class="small muted" title="보상 · 시나리오 등으로 늘거나 준 소켓 (−도 된다 · 0.5 단위)">조정 ${inp(P + '.isockAdj', t.isockAdj ?? '', { w: '52px', num: 1, ph: '0' })}</label><label class="small muted">사유 ${inp(P + '.isockNote', t.isockNote ?? '', { w: '150px', ph: '예: 호감도 보상' })}</label></h3>
   <div class="meter ${over ? 'over' : ''}"><i style="width:${K.cap ? Math.min(100, (K.u / K.cap) * 100) : 0}%"></i></div>${isMisag(t) ? isockTri(t, K) : ''}</div>`;
 })()}
 <div class="plist" data-sort="poke" data-i="${ti}">${
   isMisag(t)
     ? (() => {
         const all = t.pokemon.map((p, pi) => [p, pi]);
         const pl = all.filter(([p]) => !awOf(t, p)),
           aw = all.filter(([p]) => awOf(t, p));
         return `<div class="pgrp"><b>PL 포켓몬</b><span>${pl.length} / ${MISAG_PL_MAX} · PL이 짠다</span></div>${pl.map(([p, pi]) => pokeHTML(t, ti, p, pi)).join('') || '<p class="small faint pgrp-e">아직 없다</p>'}<div class="pgrp aw"><b>각성체</b><span>${aw.length} / 2 · GM이 짠다 · 통솔점을 쓰지 않는다</span>${aw.length < 2 ? `<button class="btn sm pgrp-add" type="button" data-act="addAw" data-i="${ti}">+ 각성체</button>` : ''}</div>${misagPenHTML(t, 'pl')}${aw.map(([p, pi]) => pokeHTML(t, ti, p, pi)).join('') || '<p class="small faint pgrp-e">포켓몬 시트의 「각성체」 칸에서 각성 (대가) · (보조)를 고르면 이쪽으로 온다</p>'}`;
       })()
     : t.pokemon.map((p, pi) => pokeHTML(t, ti, p, pi)).join('')
 }</div>
 <div class="row"><button class="btn pri" data-act="addP" data-i="${ti}">+ 포켓몬 시트</button>${isMisag(t) && t.pokemon.filter(p => awOf(t, p)).length < 2 ? `<button class="btn" data-act="addAw" data-i="${ti}" title="미사그 대학 · 각성체 칸에 바로 들어가는 시트">+ 각성체 시트</button>` : ''}<button class="btn" data-act="addOld" data-i="${ti}">+ 올드 타입 일람에서 추가</button><button class="btn" data-act="impP" data-i="${ti}">복사용 텍스트로 불러오기</button></div>
 </div>`
     : ''
 }</section>`;
}
const tyCol = n => {
  const ti = typeInfo(tyParts(n)[0] || '');
  return (ti && safeCss(ti[1])) || '';
};
const pkVars = p => {
  const a = tyCol(p.t1),
    b = tyCol(p.t2) || a;
  return `--c1:${a || 'var(--sunk2)'};--c2:${b || 'var(--sunk2)'}`;
};
/* 능력치 육각형: 위부터 시계 방향 HP·공격·방어·스피드·특방·특공 (원작 순서) */
const RADAR_ORD = [0, 1, 2, 5, 4, 3];
function radarBig(p) {
  const R = 62,
    cx = 90,
    cy = 82;
  const pt = (i, r) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  const P2 = a => a.map(v => v.toFixed(1)).join(',');
  const ring = f => [0, 1, 2, 3, 4, 5].map(i => P2(pt(i, R * f))).join(' ');
  const vals = RADAR_ORD.map(i => Math.min(1, (+p.base[i] || 0) / 180));
  const any = vals.some(v => v > 0);
  const lab = RADAR_ORD.map((si, i) => {
    const [x, y] = pt(i, R + 13);
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" class="rl">${STATS[si]}</text><text x="${x.toFixed(1)}" y="${(y + 15).toFixed(1)}" text-anchor="middle" class="rn">${esc(p.base[si] || '-')}</text>`;
  }).join('');
  return `<svg class="radar big" viewBox="0 0 180 172" role="img" aria-label="종족치 육각형"><polygon points="${ring(1)}" class="rg"/><polygon points="${ring(2 / 3)}" class="rg"/><polygon points="${ring(1 / 3)}" class="rg"/>${[
    0, 1, 2, 3, 4, 5
  ]
    .map(i => {
      const [x, y] = pt(i, R);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="rg"/>`;
    })
    .join('')}${any ? `<polygon points="${vals.map((v, i) => P2(pt(i, Math.max(2, v * R)))).join(' ')}" class="rv"/>` : ''}${lab}</svg>`;
}
function radar(p) {
  const R = 25,
    cx = 28,
    cy = 28;
  const pt = (i, r) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    return (cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1);
  };
  const ring = f => [0, 1, 2, 3, 4, 5].map(i => pt(i, R * f)).join(' ');
  const vals = RADAR_ORD.map(i => Math.min(1, (+p.base[i] || 0) / 180));
  const any = vals.some(v => v > 0);
  const poly = vals.map((v, i) => pt(i, Math.max(1.5, v * R))).join(' ');
  return `<svg class="radar" viewBox="0 0 56 56" aria-hidden="true"><polygon points="${ring(1)}" class="rg"/><polygon points="${ring(0.5)}" class="rg"/>${[0, 1, 2, 3, 4, 5].map(i => `<line x1="${cx}" y1="${cy}" x2="${pt(i, R).replace(',', ' ').split(' ')[0]}" y2="${pt(i, R).split(',')[1]}" class="rg"/>`).join('')}${any ? `<polygon points="${poly}" class="rv"/>` : ''}</svg>`;
}
const genderGlyph = g =>
  g === '♂'
    ? '<span class="gen m" title="수컷">♂</span>'
    : g === '♀'
      ? '<span class="gen f" title="암컷">♀</span>'
      : g === '무성'
        ? '<span class="gen n" title="무성">⚲</span>'
        : '';
function miniGrades(p, t) {
  const eb = t ? effB(t, p) : p.base;
  return `<div class="minig">${STATS.map((s, i) => {
    const g = grade(eb[i]);
    const tip = t ? buTip(t, p, i) : '';
    return `<span class="mg" title="${s} ${esc(p.base[i] || '-')}${tip ? ' — ' + esc(tip) : ''}"><small>${s}</small><b style="background:${gcol(g)}">${esc(g)}</b></span>`;
  }).join('')}</div>`;
}
/* 목록 카드의 폼 보기: 폼 이름 버튼을 누르면 카드 요약(이름·타입·특성·종족치·그림)이 그 폼으로 보인다. 저장은 안 하고 한 번 더 누르거나 「원래」로 돌아온다 */
const FV = {};
function formView(p) {
  const k = FV[p.id];
  const f = k != null && (p.forms || [])[k];
  if (!f) return p;
  const has = v => v && v !== '-';
  return Object.assign({}, p, {
    name: f.name || p.name,
    t1: has(f.t1) ? f.t1 : p.t1,
    t2: has(f.t1) ? f.t2 || '-' : p.t2,
    t3: has(f.t1) ? '-' : p.t3,
    ability: f.ability || p.ability,
    base: (f.base || []).some(x => String(x) !== '') ? f.base : p.base,
    image: f.image || p.image,
    _form: f
  });
}
/* 11-07 망령: 한 장 요약의 폼 탭 — formView 와 같게 이름 · 타입 · 특성 · 종족치 · 그림을 바꾸고, 폼 포텐셜은 그 칸에 덮어쓴다 */
function formCardView(p, k) {
  const f = (p.forms || [])[k];
  if (!f) return p;
  const prev = FV[p.id];
  FV[p.id] = k;
  const v = formView(p);
  if (prev == null) delete FV[p.id];
  else FV[p.id] = prev;
  v.pots = (p.pots || []).slice();
  v.potEff = (p.potEff || []).slice();
  v.potKind = (p.potKind || []).slice();
  for (const x of f.pots || [])
    if (x && x.name) {
      const i = +x.slot || 0;
      v.pots[i] = x.name;
      v.potEff[i] = x.eff || '';
      v.potKind[i] = '';
    }
  {
    const mv = f.mvRep ? [] : (p.moves || []).map(m => Object.assign({}, m));
    for (const x of f.mvs || []) {
      if (!x || !x.to) continue;
      const i = x.from && !f.mvRep ? mv.findIndex(m => m && m.name === x.from) : -1;
      if (i >= 0) mv[i] = { name: x.to, half: !!mv[i].half };
      else mv.push({ name: x.to, half: false });
    }
    v.moves = mv;
  } /* 11-14 폼 기술 */
  {
    const ex = (f.exs || []).filter(x => x && x.name);
    if (ex.length || f.exRep) {
      const base = f.exRep ? [] : [...(p.exclX || [])];
      if (f.exRep) v.excl = { name: '', eff: '' };
      v.exclX = [...base, ...ex.map(x => ({ name: x.name, eff: x.eff || '' }))];
    }
  }
  /* 11-14 폼 전용 */ return v;
}
function pcdTabs(p, k) {
  const fs = p.forms || [];
  if (!fs.some(f => f)) return '';
  const b = (v, lab, tt, on) => `<button type="button" class="pcd-tab${on ? ' on' : ''}" data-pcfk="${v}" title="${esc(tt)}">${esc(lab)}</button>`;
  return `<div class="pcd-tabs">${b('', '원래 모습', '원래 모습 기준으로 보기 (편집은 여기서)', k == null)}${fs.map((f, i) => (f ? b(i, f.name || '폼 ' + (i + 1), (f.kind || '폼체인지') + ' 기준으로 보기' + (f.cond ? ' — ' + f.cond : ''), k === i) : '')).join('')}</div>`;
}
function formBtns(p, ti, pi) {
  const fs = (p.forms || []).filter(f => f);
  if (!fs.length) return '';
  const k = FV[p.id];
  return `<div class="fmbs">${(p.forms || []).map((f, i) => (f ? `<button type="button" class="fmb ${k === i ? 'on' : ''}" data-act="fview" data-i="${ti}" data-j="${pi}" data-k="${i}" title="${esc((f.kind || '폼체인지') + (k === i ? ' — 눌러서 원래 모습으로' : ' — 눌러서 이 폼으로 보기'))}">${esc(f.name || '폼 ' + (i + 1))}</button>` : '')).join('')}${k != null && (p.forms || [])[k] ? `<button type="button" class="fmb back" data-act="fview" data-i="${ti}" data-j="${pi}" data-k="-1" title="원래 모습으로">↩ 원래</button>` : ''}</div>`;
}
function pokeHTML(t, ti, p, pi) {
  if (!canSeeMon(t, p))
    return `<article class="pk privp" id="pk-${p.id}" data-si="${pi}"><div class="ph" style="cursor:default"><span class="pno"><small>No.</small>${String(pi + 1).padStart(3, '0')}</span><b class="pname" style="opacity:.7">🔒 숨긴 포켓몬</b><span class="small muted" style="margin-left:8px">주인과 GM 만 볼 수 있어요</span></div></article>`;
  const v = formView(p);
  const P = `T.${ti}.pokemon.${pi}`;
  const c = moveCap(t, p);
  const filled = p.moves.filter(m => m.name).length;
  const npot = p.pots.filter(x => x).length + exclAll(p).length;
  const tot = v.base.reduce((a, b) => a + (+b || 0), 0);
  const XL = exclAll(p);
  const abr = v.ability && idx.abil ? idx.abil.get(v.ability) : null;
  const abE = abr ? oneLn(abr[2]) : '';
  return `<article class="pk ${p.open ? 'open' : ''} ${p.partner ? 'ptnr' : ''} ${onBench(p) ? 'bench' : ''}" id="pk-${p.id}" data-si="${pi}" style="${pkVars(v)}">
 <div class="ph" data-tog="${P}" data-grab tabindex="0" role="button" data-kbd aria-expanded="${!!p.open}"><span class="pno"><small>No.</small>${String(pi + 1).padStart(3, '0')}</span>
  <div class="row pmain" style="min-width:0;gap:9px;flex-wrap:nowrap"><button type="button" class="pavb" data-act="pimgPick" data-i="${ti}" data-j="${pi}" title="포켓몬 이미지 넣기 (클릭 · 끌어다 놓기 · 붙여넣기)">${safeImg(v.image) ? `<img class="pav" src="${safeImg(v.image)}" alt="">` : '<span class="pav ph0" aria-hidden="true"></span>'}${v.partner ? '<i class="pstb" aria-hidden="true">★</i>' : ''}${awOf(t, p) ? `<i class="pawb ${awOf(t, p)}" title="미사그 대학 각성체 · GM 제작 · 통솔점 0">각성<b>${awOf(t, p) === 'c' ? '보조' : '대가'}</b></i>` : ''}</button><div style="min-width:0"><div class="pname">${v.partner ? '<span class="pstar" title="파트너">★</span>' : ''}<span class="pnm">${esc(p.nick || v.name || '(이름 없음)')}</span>${onBench(p) ? '<span class="pbench" title="대기(벤치) — 통솔점 · 【1/시】 · 기술점 셈에서 뺀다">대기</span>' : ''}${p.nick ? `<span class="pnk faint" title="종 이름" style="font-size:11px;font-weight:400;margin-left:5px;white-space:nowrap">${esc(v.name || '')}</span>` : ''}${genderGlyph(v.gender)}${formBtns(p, ti, pi)}</div><div class="pnrow"><span class="chips pntypes">${tchip(v.t1)}${tchip(v.t2)}${tchip(v.t3)}</span><span class="lvb">Lv.${lv(t, v)}</span></div><div class="psub pscs"><span class="psc psr">${esc(roleOf(v) || '역할 없음')}</span>${classOf(v) ? `<span class="psc psk">${esc(classOf(v))}</span>` : ''}${prideOf(p) ? `<span class="psc psp" title="프라이드 ${esc(prideOf(p))}${prideIsAuto(p) ? ' (자동)' : ''} · 통솔점 ${prideCost(t, p)}점"><i>프라이드</i><b>${esc(prideOf(p))}</b></span>` : ''}${pokeChecks(t, p).some(c => c.w) ? ' <span class="warn" title="기본·능력치 탭의 경고를 확인하세요">⚠</span>' : ''}</div></div></div>
  <div class="hide-s ptyab"><div class="pab"><span class="pabk">특성</span><b>${esc(v.ability || '특성 없음')}</b>${v.item ? `<span class="faint"> · ${esc(v.item)}</span>` : ''}</div>${abE ? `<div class="pabe" title="${esc(abE)}">${esc(abE)}</div>` : ''}</div>
  <div class="pexcl ${XL.length ? '' : 'none'} ${XL.length > 1 ? 'multi' : ''}">${XL.map(x => {
    const e = oneLn(x.eff);
    return `<div class="pxi"><div class="pxn"><span class="pxk">전용</span><b>${esc(x.name)}</b></div>${e ? `<div class="pxe" title="${esc(e)}">${esc(e)}</div>` : ''}</div>`;
  }).join('')}</div>
  <div class="hide-s pkstat">${radar(v)}<div style="min-width:0">${miniGrades(v, t)}<div class="psub" style="margin-top:3px">종족치 합 <b class="num">${tot || '-'}</b>${(() => {
    const pl = v._form ? null : planRange(v);
    if (!pl || !tot) return '';
    return `<span class="${pl.ok || ruleOff(t, 'pride') ? 'faint' : 'warn'}" title="계산 종족치 / 계단 기준"> · 계산 ${fmtN(pl.ct)}/${pl.v}</span>`;
  })()} · 기술 <span class="${c.cap != null && c.used > c.cap ? 'warn' : ''}">${capTxt(c, '-', '/')}</span> · 포텐셜 ${npot}</div></div></div>
  <div class="pact"><!-- 11-03 20:06 망령 「칸이 늘어나며 삭제가 … 로 가고 눌러도 안 보인다 · 두 줄로 해서 다 뜨게」: ⋯ 메뉴를 없애고 이력 · 삭제를 바로, 3개씩 두 줄 --><button class="btn sm ghost" data-act="pcard" data-i="${ti}" data-j="${pi}" title="이 포켓몬을 한 장으로 요약해서 본다 (PNG 저장)">한 장</button><button class="btn sm ghost" data-act="copy" data-i="${ti}" data-j="${pi}" title="복사용 텍스트 복사">복사</button><button class="btn sm ${p.priv ? 'pri' : 'ghost'}" data-act="privP" data-i="${ti}" data-j="${pi}" title="${p.priv ? '숨김 — 주인과 GM 만 이 포켓몬을 본다 (제작기 · 세션 노트 · 웹툴). 누르면 공개' : '다른 플레이어에게 이 포켓몬만 숨긴다 (서명 필요)'}">${p.priv ? '🔒 숨김' : '숨기기'}</button><button class="btn sm ghost" data-act="dupP" data-i="${ti}" data-j="${pi}">복제</button><button class="btn sm ghost" data-act="moveP" data-i="${ti}" data-j="${pi}" title="다른 트레이너에게 옮기거나 복사">옮기기</button>${SH.on ? `<button class="btn sm ghost" data-act="histP" data-i="${ti}" data-j="${pi}" title="공유 DB 에 남은 옛 판 보기 · 되돌리기">이력</button>` : ''}<button class="btn sm ghost pdel" data-act="delP" data-i="${ti}" data-j="${pi}" title="이 포켓몬 시트 삭제 (5초 안 실행 취소)">삭제</button></div></div>
 ${
   p.open
     ? `<div class="pbody"><nav class="ptabs">${[
         ['base', '기본<span class="wide-only">·능력치</span>', ''],
         ['moves', '기술', filled],
         ['pots', '포텐셜', npot],
         ['tune', '상세<span class="wide-only"> 조정</span>', tuneCount(p) || ''],
         ['text', '<span class="wide-only">복사용 </span>텍스트', '']
       ]
         .map(
           ([k, n, cn]) =>
             `<button data-ptab="${k}" data-i="${ti}" data-j="${pi}" class="${p.tab === k ? 'on' : ''}">${n}${cn !== '' ? `<span class="cnt">${cn}</span>` : ''}</button>`
         )
         .join('')}</nav>
 ${p.tab === 'moves' ? movesTab(t, ti, p, pi, P, c) : p.tab === 'pots' ? potsTab(t, ti, p, pi) : p.tab === 'tune' ? tuneTab(t, ti, p, pi) : p.tab === 'text' ? textTab(t, ti, p, pi, P) : baseTab(t, ti, p, pi, P)}</div>`
     : ''
 }</article>`;
}
function baseTab(t, ti, p, pi, P) {
  const ab = idx.abil.get(p.ability),
    it = itemRow(p),
    own = ownItemOn(p);
  const types = S.db.types.map(x => x[0]);
  const tot = p.base.reduce((a, b) => a + (+b || 0), 0);
  const id = p.id;
  return `<div class="bgrid"><div style="display:flex;flex-direction:column;gap:10px;min-width:0">
  <div class="row" style="gap:12px;align-items:center;flex-wrap:nowrap"><div class="pimg" data-act="pimgPick" data-i="${ti}" data-j="${pi}" data-pdrop="${ti}.${pi}" role="button" tabindex="0" data-kbd title="클릭하거나 그림을 끌어다 놓거나 Ctrl+V로 붙여넣기">${safeImg(p.image) ? `<img src="${safeImg(p.image)}" alt="포켓몬 이미지">` : '<span class="small">이미지<br>클릭 · 끌어다 놓기 · 붙여넣기</span>'}</div>
   <div style="display:flex;flex-direction:column;gap:6px;min-width:0"><div class="row"><label class="btn sm" for="pimg-${id}" tabindex="0" role="button" data-kbd>이미지 삽입</label><input type="file" id="pimg-${id}" accept="image/*" data-pimg="${ti}.${pi}" hidden><button type="button" class="btn sm ghost" data-act="pimgCut" data-i="${ti}" data-j="${pi}" title="포트레이트 따기를 열어 자른 뒤 넣는다">✂ 자르기</button>${p.image ? `<button class="btn sm ghost" data-act="noPimg" data-i="${ti}" data-j="${pi}">제거</button>` : ''}</div>
   <button class="btn sm" data-act="pickOld" data-i="${ti}" data-j="${pi}" title="시트 「올드 타입 일람」의 타입·특성·알그룹·종족치를 채웁니다">올드 타입 일람에서 자동 입력</button></div></div>
  ${pStandsHtml(p, ti, pi)}
  ${pNobleHtml(p, ti, pi)}
  <div class="fgrid">
   <label class="lbl" for="nm-${id}" style="grid-column:span 2">이름 <span class="faint">종</span>${inp(P + '.name', p.name, { id: 'nm-' + id })}</label>
   <label class="lbl" for="nk-${id}" style="grid-column:span 2">별명 <span class="faint" title="종 이름과 따로 붙이는 이름 — 노트 · 웹툴에도 이 이름으로 보여요">비우면 종 이름</span>${inp(P + '.nick', p.nick || '', { id: 'nk-' + id })}</label>
   <label class="lbl" for="dist-${id}">레벨 <span class="faint">기본 ${baseLevel(t.ranks['육성'])} + 분배${(() => {
     const L = lvBonusList(t, p);
     return L.length
       ? ` <span title="${esc(L.map(x => x.by + ' ' + (x.n > 0 ? '+' : '') + x.n).join(' · '))}">+ ${lvBonusLabel(L)} ${L.reduce((a, x) => a + x.n, 0)}</span>`
       : '';
   })()}</span><span class="row"><b class="num" style="font-size:15px">${lv(t, p)}</b>${inp(P + '.dist', p.dist, { id: 'dist-' + id, w: '56px', num: 1 })}</span></label>
   ${
     isMisag(t) && p.awaken === 'c' && misagSubPr(t)
       ? `<label class="lbl" for="pr-${id}">프라이드 <span class="faint">${p.subPrX ? '각성 (보조) · 예외로 직접 지정' : `각성 (보조) · 통솔 ${esc(strip(t.ranks['통솔']) || '-')} 로 정해짐`}</span><select data-p="${P}.subPrX" id="pr-${id}" title="각성 (보조) 프라이드는 통솔표(테이블·계산식 「미사그 대학」)대로 정해진다. 학장 같은 특수 NPC 만 예외 값을 골라 둔다"><option value="" ${p.subPrX ? '' : 'selected'}>${esc(misagSubPr(t))} (통솔대로)</option>${[
           [PR().oldLow.lab],
           ...PR().rows
         ]
           .filter(r => r && r[0])
           .map(
             r =>
               `<option value="${esc(r[0])}" ${String(p.subPrX || '').toUpperCase() === String(r[0]).toUpperCase() ? 'selected' : ''}>${esc(r[0])} (예외)</option>`
           )
           .join('')}</select></label>`
       : `<label class="lbl" for="pr-${id}">프라이드 <span class="faint">통솔점 ${prideCost(t, p)}</span><select data-p="${P}.pride" id="pr-${id}"><option value="" ${prideIsAuto(p) ? 'selected' : ''}>자동 (${esc(prideAuto(p))})</option>${[
           ...(isOld(p) || (isMisag(t) && p.awaken === 'c' && misagSubPr(t) === String(PR().oldLow.lab || 'D')) ? [[PR().oldLow.lab]] : []),
           ...PR().rows
         ]
           .filter(r => r && r[0])
           .map(r => `<option ${!prideIsAuto(p) && prKey(p.pride) === r[0] ? 'selected' : ''}>${esc(r[0])}</option>`)
           .join('')}</select></label>`
   }
   <label class="lbl" for="pt-${id}">파트너<span class="row small" style="min-height:30px"><input type="checkbox" id="pt-${id}" data-p="${P}.partner" ${p.partner ? 'checked' : ''}>통솔점 1 할인</span></label>
   <label class="lbl" for="bn-${id}" title="대기(벤치) — 통솔점 · 【1/시】 · PT 기술점 셈에서 뺀다 (기술 할인점 · 분배레벨 · 전용은 그대로)">대기<span class="row small" style="min-height:30px"><input type="checkbox" id="bn-${id}" data-p="${P}.bench" ${p.bench ? 'checked' : ''}>벤치 · 셈에서 뺌</span></label>
   ${isMisag(t) && !awOf(t, p) ? `<label class="lbl" for="sb-${id}" title="서브 — 2명이서 할 때 3+3 으로 합치는 1인 3체(각성체 2 + 서브 1)에 데려가는 PL 포켓몬. 트레이너마다 ${subMax(t)}체${subMax(t) > 1 ? '(통솔 A 이상 — 나설 때 1체만 고름)' : ''} · 프라이드는 각성체(보조) ${esc(subPrCap(t) || '')} 이하 · PT 기술점은 PL 4체 몫의 ${esc(MR().subRatio || MISAG_DEF.subRatio)} 까지">서브<span class="row small" style="min-height:30px"><input type="checkbox" id="sb-${id}" data-p="${P}.sub" ${p.sub ? 'checked' : ''}>3+3 때 데려감</span></label>` : ''}
   ${
     isMisag(t)
       ? `<label class="lbl" for="aw-${id}">각성체 <span class="faint">미사그 · GM 제작</span><select data-p="${P}.awaken" id="aw-${id}">${[
           ['', '아님 (PL)'],
           ['free', '각성 (대가) · 프라이드로 대가'],
           ['c', `각성 (보조) · 대가 없음 · 프라이드 ${misagSubPr(t) || '통솔대로'}`]
         ]
           .map(([v, l]) => `<option value="${v}" ${(p.awaken || '') === v ? 'selected' : ''}>${l}</option>`)
           .join('')}</select></label>`
       : ''
   }
   ${['t1', 't2', 't3', 'tera'].map((k, n) => `<label class="lbl" for="${k}-${id}"${n ? '' : ' style="grid-column-start:1"'}>${['타입1', '타입2', '타입3', '테라스탈'][n]}${sel(`${P}.${k}`, p[k], types, { id: k + '-' + id })}</label>`).join('')}
   <label class="lbl" for="e1-${id}" style="grid-column-start:1">알그룹1${sel(P + '.egg1', p.egg1 || '-', eggOpts(), { id: 'e1-' + id })}</label><label class="lbl" for="e2-${id}">알그룹2${sel(P + '.egg2', p.egg2 || '-', eggOpts(), { id: 'e2-' + id })}</label>
   <label class="lbl" for="ge-${id}">성별${sel(P + '.gender', p.gender, ['-', '♂', '♀', '무성'], { id: 'ge-' + id })}</label>
   ${sizeSel(P, p, id)}
  </div>
  <div class="fgrid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
   <div class="lbl">특성<div class="abrow"><button class="pickbtn" data-act="pickAbil" data-i="${ti}" data-j="${pi}">${p.ability ? `<b>${esc(p.ability)}</b><span class="sp"></span><span class="faint small">${nz(p.abSockOv) ? `소켓 ${esc(p.abSockOv)} <span title="직접 지정 — DB ${ab ? esc(ab[0]) : '없음'}">(직접)</span>` : ab ? abSockLabel(p, ab) : 'DB에 없음'}</span>` : '<span class="ph0">특성 검색…</span>'}</button><label class="absock small muted" title="이 포켓몬만 특성 소켓을 직접 정해요 (비우면 특성 DB 값). 계산 종족치의 특성 TO 에 들어가요">소켓${inp(P + '.abSockOv', p.abSockOv, { w: '48px', num: 1, ph: ab ? String(tripleTypeNote(p) ? abSock(p) : ab[0]) : '-' })}</label></div></div>
   <div class="lbl">소지품<button class="pickbtn" data-act="pickItem" data-i="${ti}" data-j="${pi}">${p.item ? `${itemIco(p.item)}<b>${esc(p.item)}</b>${ilockChip(p.item)}<span class="sp"></span><span class="faint small">${own ? '오리지널 · 시트에만' : it ? '소켓 ' + esc(it[5]) : 'DB에 없음'}</span>` : '<span class="ph0">소지품 검색…</span>'}</button></div>
  </div>
  ${ab ? `<div class="effbox"><b>${esc(p.ability)}</b> ${rich(ab[2])}<span class="faint">${esc(tripleTypeNote(p))}</span><span class="fxrow">${fxAutoBtn(p, 'trait', p.ability, ti, pi)}</span></div>` : p.ability ? `<div class="effbox">DB에 없는 특성입니다. ${ME.gm ? `<button class="btn sm" data-act="newAbil" data-i="${ti}" data-j="${pi}">이 이름으로 오리지널 특성 만들기 (DB)</button>` : '「DB」 탭의 특성 DB 에서 만든다.'}<span class="fxrow">${fxAutoBtn(p, 'trait', p.ability, ti, pi)}</span></div>` : ''}
  ${it ? `<div class="effbox">${itemIco(p.item)}<b>${esc(p.item)}</b> ${rich(it[4])} ${own ? `<span class="faint">· 오리지널 (이 포켓몬만)${it[3] === 'O' ? ' · 소모품' : ''}</span> <button class="btn sm" data-act="ownItem" data-i="${ti}" data-j="${pi}">수정</button>` : it[6] && it[6] !== '-' ? `<span class="faint">· ${esc(it[6])}</span>` : ''}<span class="fxrow">${fxAutoBtn(p, 'item', p.item, ti, pi)}</span></div>` : p.item ? `<div class="effbox"><b>${esc(p.item)}</b> DB에 없는 소지품입니다. <button class="btn sm" data-act="ownItem" data-i="${ti}" data-j="${pi}">이 포켓몬만 쓰는 오리지널로 효과 적기</button><span class="fxrow">${fxAutoBtn(p, 'item', p.item, ti, pi)}</span></div>` : ''}
  ${itemSlotsHtml(p, ti, pi)}
  ${formsHtml(t, ti, p, pi, P)}
 </div>
 <div class="panel" style="min-width:0"><h3>능력치<span class="sp"></span><span class="small muted">종족치 합 <b class="num">${tot}</b>${(() => {
   const et = effB(t, p).reduce((a, b) => a + (+b || 0), 0);
   return et !== tot ? ` → 특성 · 포텐셜 반영 <b class="num">${et}</b>` : '';
 })()}${(() => {
   const pl = planRange(p);
   if (!pl) return '';
   return ` · 계산 <b class="num${pl.ok ? '' : ' warn'}">${fmtN(pl.ct)}</b> / ${esc(pl.lab)} ${pl.v}`;
 })()}</span></h3>
  <div class="stwrap"><div class="bigr">${radarBig(p)}</div><div class="stats">${STATS.map((s, i) => {
    const eb = effB(t, p)[i];
    const tip = buTip(t, p, i);
    const g = grade(eb);
    const v = +eb || 0;
    return `<div class="st s${i}${tip ? ' bup' : ''}"><span class="k">${s}</span>${inp(`${P}.base.${i}`, p.base[i], { num: 1, ph: '종족치' })}<div class="bar" data-drag="${P}.base.${i}" title="${esc(statTip(t, p, i))}"><i style="width:${Math.min(100, (v / 200) * 100)}%"></i>${statMarks(p, i)}<b class="knob" style="left:${Math.min(100, (v / 200) * 100)}%" aria-hidden="true"></b></div><span class="v">${stat(t, p, i)}</span><span class="gb" style="background:${gcol(g)}" ${tip ? `title="${esc(tip)}"` : ''}>${tip ? '▲' : ''}${esc(g)}</span></div>`;
  }).join('')}</div>${(() => {
    const U = baseUp(t, p).up;
    return U.length
      ? `<div class="bupnote small">${U.map(u => `<span><b>${STATS[u.i]}</b> ${u.from} ${esc(grade(u.from))} → <b class="num">${u.to}</b> ${esc(grade(u.to))} <span class="faint">${esc(u.by.join(' · '))}</span></span>`).join('')}</div>`
      : '';
  })()}</div>
  <div class="stfoot"><span>물리 내구 <b class="num">${(stat(t, p, 0) * stat(t, p, 2)).toLocaleString()}</b></span><span>특수 내구 <b class="num">${(stat(t, p, 0) * stat(t, p, 4)).toLocaleString()}</b></span><span class="faint">실수치 = 테이블(더블) 식 · Lv.${lv(t, p)}${p.ivs ? ' · 개체값 포함' : ''}</span>${isOld(p) ? '' : '<span class="stlg faint"><span><i class="lg-on"></i>줄무늬 = 계산에 더해지는 부분</span><span><i class="lg-dl"></i>쌍두 할인 (빼 줌)</span><span><i class="lg-off"></i>옅은 칸 = 그 구간이지만 지금은 0</span><span><i class="lg-fl"></i>하한</span><span>막대 위 숫자 = 그 칸 때문에 붙는 값</span><span>○ 손잡이를 끌어서 조절</span></span>'}</div>
  ${ivHtml(t, ti, p, pi)}
  ${calcPanel(t, p, P)}${(() => {
    const ck = pokeChecks(t, p).filter(c => c.w || c.k !== 'calc');
    return ck.length
      ? `<div class="checks">${ck.map(c => `<div class="${c.w ? 'warn' : 'muted'}">${c.w ? '⚠ ' : '· '}${esc(c.t)}</div>`).join('')}</div>`
      : '';
  })()}</div></div>`;
}
/* 11-28 망령 「결정력 계산기도 제작기에 · 기술 아래에 띄워주는 식으로」: 기술 줄 아래 「결정력」 — 식은 js/power.js (세션 노트와 같이 씀) */
function powerCtx(t, p) {
  const bu = baseUp(t, p);
  return {
    base: effB(t, p),
    lv: lv(t, p),
    ivs: p.ivs,
    add: bu.add,
    cp: bu.cp,
    types: [p.t1, p.t2, p.t3].filter(x => x && x !== '-'),
    ability: p.ability
  };
}
function powerLine(o, m) {
  const D = window.MKM_POWER && window.MKM_POWER.calc(o, mvRowOv(m));
  return D
    ? `<div class="small mvpow" title="결정력 = ${esc(D.why)}">결정력 <b class="num">${D.v.toLocaleString()}</b> <span class="faint">${esc(D.why)}</span></div>`
    : '';
}
function movesTab(t, ti, p, pi, P, c) {
  const ms = p.moves;
  const pwo = powerCtx(t, p);
  const over = c.cap != null && c.used > c.cap;
  return `<div class="capline"><b>${c.mode === 'count' ? '기술 개수' : '기술 소켓'}</b><span class="num ${over ? 'warn' : ''}">${capTxt(c, '종족치 입력 필요')}</span>${c.mode === 'count' ? `<span class="small muted">『${esc(classOf(p))}』 · PT 기술점 ${c.pt} 고정</span>` : ''}${c.cap ? `<div class="meter ${over ? 'over' : ''}"><i style="width:${Math.min(100, (c.used / c.cap) * 100)}%"></i></div>` : ''}
  <span class="small muted">상한 직접 지정</span>${inp(P + '.sockMax', p.sockMax, { w: '56px', num: 1, ph: String(c.auto ?? '') })}${(() => {
    const b = sockBonus(p);
    return `<span class="small muted" title="전용 · 포텐셜 · 특성 글의 「특성/기술 소켓 +0.5」를 자동으로 읽어요. 직접 적으면 그 값이 우선이에요${b.src.length ? '\n' + b.src.join('\n') : ''}">보너스 특성${inp(P + '.sockBonAb', p.sockBonAb, { w: '44px', num: 1, ph: String(b.manual ? '' : b.ab || 0) })} 기술${inp(P + '.sockBonMv', p.sockBonMv, { w: '44px', num: 1, ph: String(b.manual ? '' : b.mv || 0) })}${b.src.length ? ` <span class="faint">${esc(b.src.join(' · '))}</span>` : ''}</span>`;
  })()}<span class="sp"></span><button class="btn pri sm" data-act="pickMove" data-i="${ti}" data-j="${pi}">+ 기술 검색·추가</button></div>
 ${(() => {
   const W = pokeChecks(t, p).filter(c => c.k === 'mv');
   return W.length ? `<div class="checks">${W.map(c => `<div class="warn">⚠ ${esc(c.t)}</div>`).join('')}</div>` : '';
 })()}
 <div class="mlist" data-sort="moves" data-i="${ti}" data-j="${pi}">${
   ms
     .map((m, i) => {
       const r = idx.moves.get(m.name);
       const V = mvView(m, r);
       const OV = mvOvOn(m);
       const R = r || OV;
       const ovc = k =>
         OV && m.ov[k] != null && String(m.ov[k]).trim() !== ''
           ? ' style="color:var(--acc,#c58b00)" title="이 포켓몬만 (DB: ' +
             esc(r ? String(r[{ type: 5, cat: 6, pow: 7, acc: 8, prio: 11, range: 9 }[k]] ?? '') : '-') +
             ')"'
           : '';
       return `<div class="mv" data-si="${i}" data-grab style="border-left-color:${(R && tyCol(V.type)) || 'var(--line)'}"><div class="row mvt" style="gap:3px;flex-wrap:nowrap">${R ? tchip(V.type) + `<span class="mcat ${V.cat === '물리' ? 'phy' : V.cat === '특수' ? 'spe' : 'sta'}">${esc(V.cat || '')}</span>` : '<span class="kindb">DB 없음</span>'}</div><div class="mvn"><div class="nm"><span class="mvchip">${R ? tchip(V.type) : '<span class="kindb">DB 없음</span>'}</span>${esc(m.name)}${
         OV
           ? ` <span class="kindb" title="이 포켓몬만 덮어쓴 칸: ${esc(
               MV_OV_KEYS.filter(k => m.ov[k] != null && String(m.ov[k]).trim() !== '')
                 .map(
                   k =>
                     ({
                       type: '타입',
                       cat: '분류',
                       pow: '위력',
                       acc: '명중',
                       prio: '우선도',
                       range: '범위',
                       contact: '접촉',
                       eff: '효과',
                       auto: '구문'
                     })[k]
                 )
                 .join(' · ')
             )}">개별</span>`
           : ''
       }</div><div class="small muted rgwrap">${R ? rangeGrid(V.range) + esc(V.cat + ' · ' + V.range + (V.contact && V.contact !== '-' ? ' · 접촉 ' + V.contact : '')) : ''}</div>${R ? powerLine(pwo, m) : ''}</div>
  <div class="st2"${ovc('pow')}>${R ? esc(V.pow) : '-'}<small>위력</small></div><div class="st2"${ovc('acc')}>${R ? esc(V.acc) : '-'}<small>명중</small></div><div class="st2"${ovc('prio')}>${R ? esc(V.prio) : '-'}<small>우선도</small></div><div class="st2${isBigMv(t, p, m) ? ' warn' : ''}"${isBigMv(t, p, m) ? ` title="${esc(bigMvRule(t))}"` : ''}>${isBigMv(t, p, m) ? '⚠ ' : ''}${moveSock(p, m)}<small>소켓</small></div>
  <div class="ef">${R ? rich(V.eff) : ''}</div><div class="row mva" style="gap:2px;flex-wrap:nowrap"><label class="small row" title="「기술 할인점」 1점을 써서 이 기술의 소켓을 0.5 할인합니다 (올드 타입 계열은 교배기·유전기 습득용)" style="gap:2px"><input type="checkbox" data-p="${P}.moves.${i}.half" ${m.half ? 'checked' : ''}>할인</label><label class="small row" title="켜면 이 기술은 한 장 요약 · 오레마스 한 장 요약 · 남의 도감에 안 나온다 (시트 · 배틀에는 그대로)" style="gap:2px"><input type="checkbox" data-p="${P}.moves.${i}.hide" ${m.hide ? 'checked' : ''}>숨김</label>
  ${R ? `<button class="btn sm ghost" data-act="mvOv" data-i="${ti}" data-j="${pi}" data-k="${i}" title="DB 는 그대로 두고 이 포켓몬의 이 기술만 바꾼다 (위력 · 효과 · 구문 …)">이 포켓몬만</button>${ME.gm ? `<button class="btn sm ghost" data-act="mvEdit" data-name="${esc(m.name)}" title="GM — 기술 DB 줄을 고친다 (이 기술을 가진 모든 포켓몬이 같이 바뀐다)">DB 수정</button>` : ''}` : ''}<button class="btn sm ghost danger" data-act="mvDel" data-i="${ti}" data-j="${pi}" data-k="${i}" aria-label="삭제">✕</button></div></div>`;
     })
     .join('') || '<div class="empty">기술이 없습니다. 「기술 검색·추가」로 DB에서 찾거나 오리지널 기술을 만드세요.</div>'
 }</div>${mvExtHtml(t, ti, p, pi)}`;
}
/* 11-01 망령 「제작기에서 기술 추가할 때 기능 확장 설정이 없는 듯」: 포켓몬 기술 탭에도 「기능 확장」 — 이 포켓몬이 쓰는 것(who = 이 포켓몬)과 PT 전원 것을 같이 보이고, 여기서 더하면 who 가 이 포켓몬.
   값은 트레이너 t.ext 그대로(트레이너 「기능 확장」 칸과 같은 목록) — 기술 소켓에는 안 센다 */
function mvExtHtml(t, ti, p, pi) {
  const L = (t.ext || []).map((e, k) => [e, k]).filter(([e]) => !e.who || e.who === p.id);
  return `<div class="mksp mvext"><div class="row" style="gap:6px;align-items:baseline;flex-wrap:wrap"><b class="small">기능 확장</b><span class="small muted">트레이너가 주는 「기능 확장 : 기술」 — 소켓에 안 세고, 오레마스 배틀 기술 목록 맨 뒤에 붙는다 · 트레이너 「기능 확장」 칸과 같은 목록</span><span class="sp"></span><button type="button" class="btn sm" data-act="extAddP" data-i="${ti}" data-j="${pi}">+ 이 포켓몬 기능 확장</button></div>
 ${L.map(([e, k]) => extRow(t, ti, e, k)).join('') || '<p class="small faint" style="margin:4px 0 0">아직 없습니다 — 「+ 이 포켓몬 기능 확장」으로 기술 DB 에서 고른다 (예: 『항법술』 = 안개제거 · 【1/시】)</p>'}</div>`;
}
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

/* ── 조각 12_events_char.js — 이벤트: 캐릭터 ── */
/* ---------- 이벤트: 캐릭터 ---------- */
function getRef(path) {
  const a = path.split('.').map(unseg);
  let o = S;
  if (a[0] === 'T') {
    o = S.trainers;
    a.shift();
  }
  for (let i = 0; i < a.length - 1; i++) {
    o = o == null ? o : o[a[i]];
  }
  return [o, a[a.length - 1]];
}
function trOf(el) {
  const s = el.closest('[data-ti]');
  return s ? S.trainers[+s.dataset.ti] : null;
}
let rfBusy = false;
/* 11-06 망령 「대가 코멘트 칸 입력하다가 커서가 자꾸 꺼진다」: 다른 창 · 다른 사람의 저장이 들어올 때마다(shRender) 지금 글을 쓰는 트레이너 카드를 통째로 다시 그려서 한글 조합 · 커서가 끊겼다 → 쓰는 동안은 미뤘다가 그 카드에서 손을 떼면 다시 그린다 */
const RF_PEND = new Set();
document.addEventListener('focusout', e => {
  if (!RF_PEND.size) return;
  setTimeout(() => {
    const a = document.activeElement;
    const typing = a && a.matches && a.matches('input,textarea,select');
    for (const t of [...RF_PEND]) {
      const el = $('#tr-' + t.id);
      if (typing && el && el.contains(a)) continue;
      RF_PEND.delete(t);
      if (el && S.trainers.includes(t)) refreshTrainer(t);
    }
  }, 0);
});
function focusKey(f) {
  if (!f || f === document.body || !f.closest || !f.closest('#v-char')) return null;
  if (f.dataset && f.dataset.p) return `[data-p="${CSS.escape(f.dataset.p)}"]`;
  if (f.id) return '#' + CSS.escape(f.id);
  const a = f.closest('[data-act],[data-ptab],[data-tog]');
  if (!a) return null;
  const at = ['data-act', 'data-ptab', 'data-tog', 'data-i', 'data-j', 'data-k']
    .filter(x => a.hasAttribute(x))
    .map(x => `[${x}="${CSS.escape(a.getAttribute(x))}"]`)
    .join('');
  return at || null;
}
function withFocus(fn) {
  const f = document.activeElement;
  const key = focusKey(f);
  let ss = null,
    se = null;
  try {
    ss = f.selectionStart;
    se = f.selectionEnd;
  } catch (e) {}
  fn();
  if (!key) return;
  const n = document.querySelector(key);
  if (n && n !== document.activeElement) {
    n.focus({ preventScroll: true });
    try {
      if (ss != null) n.setSelectionRange(ss, se);
    } catch (e) {}
  }
}
function refreshTrainer(t) {
  try {
    stMgrRedraw();
  } catch (e) {}
  if (rfBusy) return;
  const ti = S.trainers.indexOf(t);
  const el = $('#tr-' + t.id);
  if (!el || !el.parentNode || ti < 0) return renderChar();
  rfBusy = true;
  try {
    withFocus(() => {
      try {
        el.outerHTML = trainerHTML(t, ti);
      } catch (e) {
        renderChar();
      }
    });
  } finally {
    rfBusy = false;
  }
}
/* 룰북 iframe 을 남은 창 높이에 딱 맞춘다 (휴대폰 아래 탭 막대는 뺀다) — 10-23 망령. 12-06: 로그 정리기 탭은 세션 노트로 옮겨 걷음 */
function fitLog() {
  const f = $('#ruleFrame'),
    v = $('#v-rule');
  if (f && v && !v.hidden) fitFrame(f);
}
function fitFrame(f) {
  const top = f.getBoundingClientRect().top + window.scrollY;
  let bot = 0;
  const tb = $('#mk .tabs');
  if (tb) {
    const r = tb.getBoundingClientRect();
    if (getComputedStyle(tb).position === 'fixed' && r.top > innerHeight / 2) bot = r.height;
  }
  f.style.height = Math.max(420, Math.floor(innerHeight - top - bot)) + 'px';
}
addEventListener('resize', () => {
  clearTimeout(fitLog.t);
  fitLog.t = setTimeout(fitLog, 80);
});
function refreshAll() {
  stApply();
  if (S.ui.tab === 'rule') {
    const f = $('#ruleFrame');
    if (f && !f.getAttribute('src')) f.src = 'rulebook.html?v=202701021800en';
    requestAnimationFrame(fitLog);
    return;
  }
  if (S.ui.tab === 'notes') {
    if (window.MKM_NOTES) MKM_NOTES.render();
    return;
  }
  if (S.ui.tab === 'dg') {
    if (window.MK_DG) MK_DG.render({ soft: true });
    return;
  }
  if (S.ui.tab === 'char') renderChar();
  else if (S.ui.tab === 'type') renderType();
  else if (S.ui.tab === 'db') renderDB();
  else renderTbl();
}
let rT = null;
let composing = false;
$('#v-char').addEventListener('compositionstart', () => {
  composing = true;
  clearTimeout(rT);
});
$('#v-char').addEventListener('compositionend', e => {
  composing = false;
  const t = trOf(e.target);
  if (t && e.target.tagName !== 'TEXTAREA') {
    clearTimeout(rT);
    rT = setTimeout(() => refreshTrainer(t), 550);
  }
});
$('#v-char').addEventListener('input', e => {
  if (e.target.dataset.ownf) return ownFieldEdit(e.target);
  if (e.target.dataset.tuneitem) {
    const t = S.trainers[+e.target.dataset.i];
    const P = t && t.pokemon[+e.target.dataset.j];
    if (!P) return;
    const T0 = tuneOf(P, true);
    T0.item = e.target.value;
    T0.itemName = T0.item.trim() ? P.item : '';
    save();
    const pv = $('#tunePrev-' + P.id);
    if (pv && fxReady()) pv.innerHTML = tuneItemPrev(T0.item);
    return;
  }
  const p = e.target.dataset.p;
  if (!p) return;
  if (/^T\.\d+\.rp\./.test(p)) {
    const tt = S.trainers[+p.split('.')[1]];
    if (tt && (!tt.rp || typeof tt.rp !== 'object')) tt.rp = {};
  }
  const [o, k] = getRef(p);
  if (!o) return;
  o[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (k === 'sub' && o[k]) subKeepMax(S.trainers[+p.split('.')[1]], o);
  if (k === 'sub' && !o[k]) delete o.sub;
  {
    const c = e.target.closest('article.pk,section.folder');
    SVF.id = c ? c.id : null;
  }
  save();
  const t = trOf(e.target);
  if (e.target.tagName === 'TEXTAREA' || e.isComposing || composing) return;
  clearTimeout(rT);
  rT = setTimeout(() => t && refreshTrainer(t), 550);
});
/* 11-11 서브는 트레이너마다 1체 · 12-08 통솔 A 이상은 2체(subMax) — 넘치면 먼저 골라 둔 것부터 끈다 */
function subKeepMax(tt, o) {
  if (!tt) return;
  const others = tt.pokemon.filter(q => q && q !== o && q.sub);
  while (others.length > subMax(tt) - 1) delete others.shift().sub;
}
/* 10-25 망령: 능력치 막대를 좌우로 끌어 종족치 조절 (0~200 눈금 · 놓으면 저장하고 다시 그림) */
{
  let dg = null;
  const valAt = (bar, x) => {
    const r = bar.getBoundingClientRect();
    return Math.max(1, Math.min(200, Math.round(((x - r.left) / r.width) * 200)));
  };
  const mv = e => {
    if (!dg || e.pointerId !== dg.id) return;
    const v = valAt(dg.bar, e.clientX);
    dg.o[dg.k] = String(v);
    if (dg.inp) dg.inp.value = v;
    const fi = dg.bar.querySelector('i');
    if (fi) fi.style.width = Math.min(100, v / 2) + '%';
    const kn = dg.bar.querySelector('.knob');
    if (kn) kn.style.left = Math.min(100, v / 2) + '%';
    dg.bar.classList.add('dragging');
    dg.bar.title = '종족치 ' + v;
  };
  $('#v-char').addEventListener('pointerdown', e => {
    const bar = e.target.closest('.bar[data-drag]');
    if (!bar || e.button !== 0) return;
    const path = bar.dataset.drag;
    const [o, k] = getRef(path);
    if (!o) return;
    e.preventDefault();
    try {
      bar.setPointerCapture(e.pointerId);
    } catch (err) {}
    dg = { bar, o, k, id: e.pointerId, t: trOf(bar), inp: bar.parentNode.querySelector(`[data-p="${CSS.escape(path)}"]`) };
    clearTimeout(rT);
    mv(e);
  });
  $('#v-char').addEventListener('pointermove', mv);
  const end = e => {
    if (!dg || e.pointerId !== dg.id) return;
    const t = dg.t;
    dg.bar.classList.remove('dragging');
    dg = null;
    save();
    if (t) refreshTrainer(t);
  };
  $('#v-char').addEventListener('pointerup', end);
  $('#v-char').addEventListener('pointercancel', end);
}
$('#v-char').addEventListener('change', e => {
  const el = e.target;
  /* 10-27 망령: 기능 확장 · 해석 차단 */
  if (el.dataset.ext) {
    const t = S.trainers[+el.dataset.i];
    const x = t && (t.ext || [])[+el.dataset.k];
    if (!x) return;
    const f = el.dataset.ext;
    if (f === 'lim') x.lim = Math.max(0, Math.min(9, Math.round(+el.value) || 0));
    else if (f === 'kind') x.kind = el.value === 'extra' ? 'extra' : 'act';
    else if (f === 'who') x.who = String(el.value || '');
    else if (f === 'src')
      x.src = String(el.value || '')
        .trim()
        .slice(0, 60);
    save();
    refreshTrainer(t);
    return;
  }
  if (el.dataset.tdexfw != null) {
    const t = S.trainers[+el.dataset.i];
    if (!t) return;
    t.dexFw = el.value === '0' ? '' : el.value;
    save();
    refreshTrainer(t);
    return;
  }
  if (el.dataset.tdexp != null) {
    const t = S.trainers[+el.dataset.i];
    if (!t) return;
    const o = Object.assign({}, t.dexFwParts || {});
    if (el.checked) o[el.dataset.dexp] = 1;
    else delete o[el.dataset.dexp];
    t.dexFwParts = o;
    save();
    return;
  }
  if (el.dataset.dexfw) {
    const t = S.trainers[+el.dataset.i];
    const P = t && t.pokemon[+el.dataset.j];
    if (!P) return;
    const o = Object.assign({}, P.dexFwParts || {});
    if (el.checked) o[el.dataset.dexp] = 1;
    else delete o[el.dataset.dexp];
    P.dexFwParts = o;
    save();
    return;
  }
  if (el.dataset.ownf) return ownFieldEdit(el, true);
  if (el.dataset.tunest) {
    const t = S.trainers[+el.dataset.i];
    const P = t && t.pokemon[+el.dataset.j];
    if (!P) return;
    const v = el.value.replace(/\s+/g, '');
    if (v && !fracOk(v)) {
      toast('비율을 1/6 처럼 적어 주세요');
      el.value = '';
      return;
    }
    tuneStSet(P, el.dataset.tunest, v);
    save();
    refreshTrainer(t);
    return;
  }
  if (stChange(el)) return;
  if (npChange(el)) return;
  if (el.dataset.ivs) {
    const [a, b, k] = el.dataset.ivs.split('.').map(Number);
    const t = S.trainers[a];
    const P = t && t.pokemon[b];
    if (!P) return;
    let v = Math.round(+el.value);
    if (!isFinite(v)) v = 0;
    if (!P.ivs) P.ivs = [0, 0, 0, 0, 0, 0];
    P.ivs[k] = v;
    P.ivs = ivNorm(P.ivs, P);
    P.ivLog = Object.assign({}, P.ivLog || {}, { e: 1 });
    save();
    refreshTrainer(t);
    return;
  }
  if (el.dataset.tordx != null || el.dataset.tordadd != null) {
    const t = S.trainers[+(el.dataset.tordx ?? el.dataset.tordadd)];
    if (!t || !t.orders) return;
    const kind = el.dataset.kind;
    let k = el.dataset.key,
      f = +el.value;
    if (el.dataset.tordadd != null) {
      if (!el.value) return;
      [k, f] = el.value.split(':');
      f = +f;
    }
    const o = Object.assign({}, t.orders);
    const tc = tOrdTc(t),
      def = kind === 'o' ? TORD.tordOf(tc) : tc;
    const ty = Object.assign({}, o.type || {});
    if (f === def) delete ty[kind + '_' + k];
    else ty[kind + '_' + k] = f;
    if (Object.keys(ty).length) o.type = ty;
    else delete o.type;
    t.orders = o;
    save();
    refreshTrainer(t);
    return;
  }
  if (el.dataset.tord != null) {
    const t = S.trainers[+el.dataset.tord];
    if (!t) return;
    const k = el.dataset.k;
    const o = Object.assign({}, t.orders || {});
    if (k === 'preset') {
      if (!el.value) {
        delete t.orders;
        save();
        refreshTrainer(t);
        return;
      }
      o.preset = el.value;
      if (o.preset === 'manual' && o.tc == null) {
        const tc = TORD.presetTc((t.orders || {}).preset, (t.ranks || {})['지시']);
        o.tc = isNaN(tc) ? 0 : tc;
      }
    } else if (k === 'tc') o.tc = +el.value || 0;
    else o.base = Math.max(0, Math.min(9, Math.round(+el.value || 0)));
    if (o.base == null) o.base = 1;
    t.orders = o;
    save();
    refreshTrainer(t);
    return;
  }
  if (el.dataset.tmove != null) {
    const t = trOfRow(el.closest('section.folder')) || S.trainers[+el.dataset.tmove];
    if (t) {
      t.folder = el.value;
      S.ui.fclosed = S.ui.fclosed || {};
      delete S.ui.fclosed[el.value || '_none'];
      save();
      renderChar();
      const f = S.folders.find(x => x.id === el.value);
      toast(`「${t.name}」 → ${f ? f.name : '폴더 없음'}`);
    }
    return;
  }
  if (el.dataset.p) {
    const t = trOf(el);
    const m = el.dataset.p.match(/^T\.\d+\.ranks\.(.+)$/);
    if (m && t) {
      if (el.tagName === 'INPUT') {
        const v = el.value.trim().toUpperCase().replace(/\s+/g, '').replace(/＋/g, '+').replace(/[－−]/g, '-') || 'C';
        el.value = v;
        t.ranks[m[1]] = v;
      }
      applyTpl(t, m[1]);
      save();
    }
    if (t && /^T\.\d+\.dist(Adj|Note)$/.test(el.dataset.p)) {
      if (/Adj$/.test(el.dataset.p)) {
        const v = String(t.distAdj ?? '').trim();
        const n = v === '' ? NaN : Math.round(parseFloat(v.replace(/[＋+]/, '').replace('−', '-')));
        if (isFinite(n) && n !== 0) t.distAdj = n;
        else delete t.distAdj;
      } else if (!String(t.distNote || '').trim()) delete t.distNote;
      save();
      refreshTrainer(t);
    } /* 11-22 분배레벨 조정 */
    if (t && /^T\.\d+\.isock(Adj|Note)$/.test(el.dataset.p)) {
      if (/Adj$/.test(el.dataset.p)) {
        const v = String(t.isockAdj ?? '').trim();
        const n = v === '' ? NaN : Math.round(parseFloat(v.replace(/[＋+]/, '')) * 2) / 2;
        if (isFinite(n) && n !== 0) t.isockAdj = n;
        else delete t.isockAdj;
      } else if (!String(t.isockNote || '').trim()) delete t.isockNote;
      save();
      refreshTrainer(t);
    } /* 11-04 소지품 소켓 조정 */
    if (t && /^T\.\d+\.solo$/.test(el.dataset.p)) {
      for (const [n, d] of ptItems()) t.base[n] = +d || 0;
      t.misag = t.solo === 'm';
      if (t.solo === '' || t.solo === '0' || t.solo === 'm') t.solo = false;
      else if (t.solo === '2') t.solo = true;
      else if (t.solo === '3') t.solo = 3;
      applyTpl(t);
      save();
      toast(
        isMisag(t)
          ? '미사그 대학 (4+2) — PL 4체 통솔점을 맞췄습니다 · 포켓몬 「기본」 탭에서 각성체 2체를 고르세요'
          : soloN(t) === 3
            ? '1인 기준 (3체) — 6체 기준의 절반으로 맞췄습니다'
            : soloN(t)
              ? '1인 기준 (2체) 템플릿을 적용했습니다'
              : '6체 기준 템플릿을 적용했습니다'
      );
    }
    {
      const am = el.dataset.p.match(/^T\.\d+\.pokemon\.(\d+)\.awaken$/);
      if (am && t && awClassSync(t, t.pokemon[+am[1]])) save();
    }
    if (t && awSubSync(t)) save();
    clearTimeout(rT);
    if (t) setTimeout(() => refreshTrainer(t), 0);
    return;
  }
  if (el.dataset.img) {
    const f = el.files[0];
    if (!f) return;
    setTrainerImg(S.trainers[+el.dataset.img], f);
  }
  if (el.dataset.stf) {
    const f = el.files[0];
    if (!f) return;
    const t = S.trainers[+el.dataset.stf];
    uploadStand(t, f)
      .then(u => {
        const inp = $('#stu-' + t.id);
        if (inp) inp.value = u;
        const l = $('#stl-' + t.id);
        if (l && !l.value) l.value = f.name.replace(/\.[^.]+$/, '');
        toast('올렸습니다 — 「추가」를 누르세요');
      })
      .catch(e => toast('올리지 못했습니다: ' + e.message));
    el.value = '';
  }
  if (el.dataset.pstf) {
    const f = el.files[0];
    if (!f) return;
    const [a, b] = el.dataset.pstf.split('.').map(Number);
    const t = S.trainers[a],
      p = t && t.pokemon[b];
    if (!p) return;
    uploadStand(p, f)
      .then(u => {
        const inp = $('#pstu-' + p.id);
        if (inp) inp.value = u;
        const l = $('#pstl-' + p.id);
        if (l && !l.value) l.value = f.name.replace(/\.[^.]+$/, '');
        toast('올렸습니다 — 「추가」를 누르세요');
      })
      .catch(e => toast('올리지 못했습니다: ' + e.message));
    el.value = '';
    return;
  }
  if (el.dataset.pimg) {
    const f = el.files[0];
    if (!f) return;
    const [a, b] = el.dataset.pimg.split('.').map(Number);
    setPokeImg(a, b, f);
  }
});
/* 스탠딩 그림을 공유 저장소(Supabase Storage, 버킷 oremas — 오레마스와 같은 프로젝트)에 올리고 공개 주소를 돌려준다 */
/* 10-26 용량 점검: 올리는 그림은 전부 webp 로 줄인다 (긴 변 2048 · 품질 .86 · 투명 배경 유지). gif · svg 는 그대로. 줄인 게 더 크면 원본 */
async function shrinkUpload(blob, maxSide) {
  try {
    if (!/^image\/(png|jpe?g|webp|bmp)$/i.test(blob.type || '')) return blob;
    const bmp = await createImageBitmap(blob);
    const sc = Math.min(1, (maxSide || 2048) / Math.max(bmp.width, bmp.height));
    if (sc >= 1 && blob.type === 'image/webp') return blob;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(bmp.width * sc));
    cv.height = Math.max(1, Math.round(bmp.height * sc));
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const out = await new Promise(r => cv.toBlob(r, 'image/webp', 0.86));
    return out && out.size < blob.size ? out : blob;
  } catch (e) {
    return blob;
  }
}
/* 12-22: 보관 표시는 「max-age=초」 꼴이어야 브라우저가 1년 동안 다시 받지 않는다 — 숫자만 보내서 그동안 올린 그림은 볼 때마다 서버에 다시 물었다 */
async function putImg(path, blob) {
  const c = window.MKM_CONFIG || {};
  if (!c.supabaseUrl || !c.supabaseKey) throw new Error('공유 저장소 설정이 없습니다 (js/config.js)');
  blob = await shrinkUpload(blob, 2048);
  const ty = blob.type || 'image/png';
  const ext = ty.includes('png') ? 'png' : ty.includes('webp') ? 'webp' : ty.includes('gif') ? 'gif' : 'jpg';
  const full = `${path}.${ext}`;
  const base = c.supabaseUrl.replace(/\/$/, '');
  const r = await fetch(`${base}/storage/v1/object/oremas/${full}`, {
    method: 'POST',
    headers: { apikey: c.supabaseKey, Authorization: 'Bearer ' + c.supabaseKey, 'Content-Type': ty, 'cache-control': 'max-age=31536000' },
    body: blob
  });
  if (!r.ok) {
    let m = '';
    try {
      m = (await r.json()).message || '';
    } catch (e) {}
    if (/bucket not found/i.test(m)) m = '그림 저장소(버킷 oremas)가 없습니다 — supabase/schema.sql 을 다시 실행해 주세요';
    throw new Error(m || 'HTTP ' + r.status);
  }
  return `${base}/storage/v1/object/public/oremas/${full}`;
}
/* 스탠딩 그림(트레이너·포켓몬)을 공유 저장소(Supabase Storage, 버킷 oremas — 오레마스와 같은 프로젝트)에 원본 그대로 올리고 공개 주소를 돌려준다. 투명 배경이 그대로 남는다 */
async function uploadStand(o, f) {
  if (!/^image\//.test(f.type)) throw new Error('그림 파일만');
  if (f.size > 5 * 1024 * 1024) throw new Error('5MB 이하만');
  return putImg(`stands/${o.id}_${Date.now().toString(36)}`, f);
}
/* 시트 이미지(data URL)를 공유 저장소로: 문서가 1.5MB 를 넘지 않게 */
async function hostImg(tag, id, dataUrl) {
  const b = await (await fetch(dataUrl)).blob();
  return putImg(`maker/${tag}_${id}_${Date.now().toString(36)}`, b);
}
const shHostOn = () => {
  try {
    return !!(SH.on && SH.canWrite);
  } catch (e) {
    return false;
  }
};
/* 10-23 이그레스: 예전에 시트 안(data URL)에 넣은 그림을 공유 저장소로 옮기고 주소만 남긴다 — 시트를 받을 때마다 그림까지 받지 않게.
   공유 DB 를 다 읽은 뒤 한 장씩 천천히. 못 옮긴 그림은 그대로 두고 다음에 열 때 다시 해 본다 */
let shMigBusy = false;
async function shMigrateImgs() {
  if (shMigBusy || !shHostOn()) return;
  shMigBusy = true;
  let n = 0;
  const isD = u => /^data:image\//.test(String(u || ''));
  const jobs = [];
  for (const f of S.folders) if (f.deco && isD(f.deco.bg)) jobs.push([f.deco, 'bg', 'fb', f.id, null]);
  for (const t of S.trainers) {
    if (isD(t.image)) jobs.push([t, 'image', 't', t.id, t]);
    if (t.deco && isD(t.deco.bg)) jobs.push([t.deco, 'bg', 'tb', t.id, t]);
    for (const p of t.pokemon || []) {
      if (isD(p.image)) jobs.push([p, 'image', 'p', p.id, t]);
      for (const fm of p.forms || []) if (fm && isD(fm.image)) jobs.push([fm, 'image', 'p', fm.id || p.id, t]);
    }
    for (const fm of t.sforms || []) if (fm && isD(fm.image)) jobs.push([fm, 'image', 'p', fm.id || t.id, t]);
  }
  try {
    for (const [o, k, tag, id, t] of jobs) {
      if (!shHostOn()) break;
      const u = o[k];
      try {
        const url = await hostImg(tag, id, u);
        if (o[k] !== u) continue;
        o[k] = url;
        n++;
        save();
        if (t) refreshTrainer(t);
      } catch (e) {
        console.warn('[그림 옮기기]', e);
      }
    }
  } finally {
    shMigBusy = false;
  }
  if (n) {
    renderAll();
    toast(`예전 시트 그림 ${n}장을 공유 저장소로 옮겼습니다`);
  }
}
/* 10-23 이그레스: 공유 중이면 먼저 저장소에 올리고 주소만 저장한다 (예전엔 그림째 한 번 저장한 뒤 바꿔서, 그림 든 시트가 모두에게 한 번씩 갔다). 못 올리면 예전처럼 시트 안에 */
const IMG_TK = new WeakMap();
function setImgOf(o, tag, u, t) {
  if (!shHostOn()) {
    o.image = u;
    save();
    refreshTrainer(t);
    return;
  }
  const tk = {};
  IMG_TK.set(o, tk);
  toast('그림을 공유 저장소에 올리는 중…');
  hostImg(tag, o.id, u)
    .then(url => {
      if (IMG_TK.get(o) !== tk) return;
      o.image = url;
      save();
      refreshTrainer(t);
    })
    .catch(e => {
      if (IMG_TK.get(o) !== tk) return;
      o.image = u;
      save();
      refreshTrainer(t);
      toast('그림을 공유 저장소에 올리지 못해 시트 안에 넣었습니다 (' + e.message + ')');
    });
}
/* 10-21 망령: 폼체인지·메가진화 그림도 포켓몬 그림처럼 (클릭 · 끌어다 놓기 · 붙여넣기) */
function setFormImg(key, f) {
  const ps = String(key).split('.');
  const a = +ps[0],
    k = +ps[2];
  const t = S.trainers[a];
  const SHF = ps[1] === 's';
  const p = SHF ? null : t && t.pokemon[+ps[1]];
  const fm = SHF ? t && (t.sforms || [])[k] : p && (p.forms || [])[k];
  /* 11-14 「i.s.k」 = 트레이너 공유 폼 */ if (!fm || !f || !/^image\//.test(f.type)) return false;
  if (!fm.id) fm.id = ((SHF ? t.id : p.id) || uid()) + '_f' + uid();
  readImg(f, 480, 'image/webp', u => {
    setImgOf(fm, 'p', u, t);
    toast(`「${fm.name || '폼'}」 그림을 넣었습니다`);
  });
  return true;
}
document.addEventListener(
  'drop',
  e => {
    const z = e.target.closest && e.target.closest('[data-fdrop]');
    if (!z) return;
    const f = e.dataTransfer && e.dataTransfer.files && [...e.dataTransfer.files].find(x => /^image\//.test(x.type));
    if (!f) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setFormImg(z.dataset.fdrop, f);
  },
  true
);
document.addEventListener(
  'dragover',
  e => {
    const z = e.target.closest && e.target.closest('[data-fdrop]');
    document.querySelectorAll('.fmrow.fdz').forEach(x => {
      if (x !== z) x.classList.remove('fdz');
    });
    if (z) {
      e.preventDefault();
      z.classList.add('fdz');
    }
  },
  true
);
document.addEventListener(
  'dragleave',
  e => {
    const z = e.target.closest && e.target.closest('[data-fdrop]');
    if (z && !z.contains(e.relatedTarget)) z.classList.remove('fdz');
  },
  true
);
document.addEventListener('drop', () => document.querySelectorAll('.fmrow.fdz').forEach(x => x.classList.remove('fdz')));
document.addEventListener(
  'paste',
  e => {
    const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.type.startsWith('image/'));
    if (!it) return;
    const ae = document.activeElement;
    if (ae && ae.matches && ae.matches('input,textarea,select')) return;
    const z = (ae && ae.closest && ae.closest('[data-fdrop]')) || (window.__hoverFm && window.__hoverFm.isConnected ? window.__hoverFm : null);
    if (!z) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setFormImg(z.dataset.fdrop, it.getAsFile());
  },
  true
);
document.addEventListener('mouseover', e => {
  window.__hoverFm = (e.target.closest && e.target.closest('[data-fdrop]')) || null;
});
function setTrainerImg(t, f) {
  readImg(f, 640, 'image/webp', u => setImgOf(t, 't', u, t));
}
/* 11-28 망령 「포트레이트 따기 … 곧바로 연계」: 「이미지 삽입」 옆 「✂ 자르기」 — 웹툴 사이트의 포트레이트 따기(OM_CUTTER · /oremas/js/cutter.js)에서 자른 그림을 같은 길로 넣는다. 이미 그림이 있으면 그 그림으로 시작한다 */
async function cutImage(label, now, use, multi) {
  if (!window.OM_CUTTER) return toast('포트레이트 따기를 불러오지 못했습니다');
  const fs = await window.OM_CUTTER.open({ label, src: /^(https?:|data:|blob:)/.test(now || '') ? now : '', multi: !!multi });
  if (fs.length) use(multi ? fs : fs[0]);
}
function setPokeImg(a, b, f) {
  const t = S.trainers[a],
    p = t && t.pokemon[b];
  if (!p || !f || !/^image\//.test(f.type)) return false;
  readImg(f, 480, 'image/webp', u => {
    setImgOf(p, 'p', u, t);
    toast('이미지를 넣었습니다');
  });
  return true;
}
/* 끌어다 놓기 · 붙여넣기 (포켓몬 카드 위에서) */
document.addEventListener('dragover', e => {
  if (e.target.closest && e.target.closest('[data-pdrop],.pk')) e.preventDefault();
});
document.addEventListener('drop', e => {
  const z = e.target.closest && (e.target.closest('[data-pdrop]') || e.target.closest('.pk'));
  if (!z) return;
  const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (!f) return;
  e.preventDefault();
  const key =
    z.dataset.pdrop ||
    (() => {
      const art = z.closest('.pk');
      const pl = art && art.closest('.plist');
      if (!pl) return null;
      return pl.dataset.i + '.' + [...pl.querySelectorAll(':scope>.pk')].indexOf(art);
    })();
  if (!key) return;
  const [a, b] = key.split('.').map(Number);
  setPokeImg(a, b, f);
});
document.addEventListener('paste', e => {
  const it = [...((e.clipboardData && e.clipboardData.items) || [])].find(x => x.type.startsWith('image/'));
  if (!it) return;
  const ae = document.activeElement;
  if (ae && ae.matches && ae.matches('input,textarea,select') && !ae.matches('[data-pdrop]')) return;
  const art = (ae && ae.closest && ae.closest('.pk')) || window.__hoverPk;
  if (!art) return;
  const pl = art.closest('.plist');
  if (!pl) return;
  const b = [...pl.querySelectorAll(':scope>.pk')].indexOf(art);
  if (b < 0) return;
  e.preventDefault();
  setPokeImg(+pl.dataset.i, b, it.getAsFile());
});
document.addEventListener('mouseover', e => {
  const art = e.target.closest && e.target.closest('.pk');
  if (art) window.__hoverPk = art;
});
/* 포켓몬 스탠딩 (오레마스 무대 · RP 에서 포켓몬이 말할 때) — 트레이너와 같은 모양 */
function pStandsHtml(p, ti, pi) {
  return `<div class="pstands"><div class="row" style="gap:6px;align-items:baseline"><b class="small">스탠딩</b><span class="small muted">오레마스 무대용 · 투명 PNG 그대로 · 없으면 위 이미지로 선다</span></div>${standsHtml(p, 'p:' + ti + '.' + pi)}</div>`;
}
/* 12-13 망령 「제작기에서도 보구 컷씬 — 웹툴과 서로 연동」: 포켓몬 보구 일러스트(p.np = 그림 주소) 한 칸. 가로 그림(예시 1216×832).
   오레마스가 시트를 읽어 갈 때 방 포켓몬의 np 로 따라가고, 채팅 「/보구 이름」 이 이 그림을 띄운다. 보구 이름은 이 포켓몬의 전용 포텐셜 이름 */
function pNobleHtml(p, ti, pi) {
  const ex =
    p.excl && p.excl.name && p.excl.name !== '전용 포텐셜'
      ? `『${esc(String(p.excl.name).replace(/『|』/g, ''))}』`
      : '전용 포텐셜이 없으면 「보구 해방」';
  const pic = p.np ? `<img src="${esc(p.np)}" alt="보구 일러스트" loading="lazy">` : '<span class="small muted">아직 없음</span>';
  return `<div class="pnoble"><div class="row" style="gap:6px;align-items:baseline"><b class="small">⚔ 보구 일러스트</b><span class="small muted">오레마스 <code>/보구 ${esc(p.nick || p.name || '이름')}</code> · 가로 그림 (예: 1216×832) · 이름: ${ex}</span></div>
  <div class="row" style="gap:8px;align-items:center;margin-top:6px"><div class="pnoblep">${pic}</div><div class="row" style="gap:4px"><label class="btn sm" tabindex="0" role="button" data-kbd>${p.np ? '교체' : '그림 올리기'}<input type="file" accept="image/png,image/webp,image/gif,image/jpeg" data-npfile="${ti}.${pi}" hidden></label>${p.np ? `<button type="button" class="btn sm ghost danger" data-act="npDel" data-i="${ti}" data-j="${pi}">지우기</button>` : ''}</div></div></div>`;
}
/* 보구 일러스트 파일 고르기 — 처리했으면 true. 스탠딩과 같은 공유 저장소(버킷 oremas)에 올린다 */
function npChange(el) {
  if (!el.dataset.npfile) return false;
  const [a, b] = el.dataset.npfile.split('.').map(Number);
  const t = S.trainers[a];
  const p = t && t.pokemon[b];
  const f = el.files[0];
  el.value = '';
  if (!p || !f) return true;
  if (!/^image\//.test(f.type) || f.size > 5 * 1024 * 1024) {
    toast('5MB 이하 그림 파일만');
    return true;
  }
  toast('올리는 중…');
  putImg(`np/${p.id}_${Date.now().toString(36)}`, f)
    .then(u => {
      p.np = u;
      save();
      refreshTrainer(t);
      toast('보구 일러스트를 넣었습니다');
    })
    .catch(er => toast('올리지 못했습니다: ' + er.message));
  return true;
}
/* 시트에서 미리 보는 스탠딩: 지금 복장의 것만, 기본 그림을 꼭 넣어 limit 장 */
function standPreview(st, active, limit) {
  const on = Math.min(active, st.length - 1);
  const mates = st.map((s, k) => k).filter(k => window.OM_STANDS.outfitOf(st[k]) === window.OM_STANDS.outfitOf(st[on]));
  return [on, ...mates.filter(k => k !== on)].slice(0, limit).sort((x, y) => x - y);
}
/* 스탠딩 카드 한 장. more = 관리 창에서만 붙는 순서 · 복장 단추 (js/stands.js) */
function standCard(s, k, on, key, more) {
  const K = `data-sk="${key}"`;
  return `<div class="stc ${on ? 'on' : ''}" ${more.attr}><div class="stcp" data-ofpic data-act="sdef" ${K} data-k="${k}" title="눌러서 기본 그림으로">${s.src ? `<img src="${esc(s.src)}" alt="" loading="lazy">` : ''}${on ? '<span class="stcon">기본</span>' : ''}${s.src ? `<button type="button" class="stzm" data-act="szoom" ${K} data-k="${k}" title="크게 보기">🔍</button>` : ''}</div>${more.tools}
   <div class="stcf"><input type="text" value="${esc(s.label || '')}" data-sl="${key}:${k}" placeholder="라벨" aria-label="라벨"><input type="number" value="${+s.point || 0}" data-spt="${key}:${k}" title="보정 — 위로 올릴 px (음수면 내림)" aria-label="보정"></div>
   <div class="stcf"><select data-skd="${key}:${k}" title="오레마스 무대에 서는 모양 — 자동: 그림 비율 · 스탠딩: 틀 없이 전신 · 초상: 네모 틀">${[
     ['', '모양 자동'],
     ['stand', '스탠딩'],
     ['portrait', '초상 틀']
   ]
     .map(([v, n]) => `<option value="${v}" ${(s.kind || '') === v ? 'selected' : ''}>${n}</option>`)
     .join(
       ''
     )}</select><label class="btn sm ghost" title="그림만 바꾸기" tabindex="0" role="button" data-kbd>교체<input type="file" accept="image/png,image/webp,image/gif,image/jpeg" data-srep="${key}:${k}" hidden></label><button type="button" class="btn sm ghost" data-act="scut" ${K} data-k="${k}" title="이 그림을 포트레이트 따기에서 다시 자르거나 배경을 지워 바꾼다" aria-label="자르기">✂</button><button type="button" class="btn sm ghost danger" data-act="sdel" ${K} data-k="${k}" aria-label="삭제">×</button></div></div>`;
}
/* 스탠딩 편집 (트레이너·포켓몬 공통): 카드에서 라벨·보정·모양을 바로 고치고, 그림 여러 장·폴더째 끌어 놓아 한 번에 올린다 (파일 이름 = 라벨, 같은 라벨은 그림만 교체) */
function standsHtml(o, key, full) {
  const st = o.stands || [],
    a = +o.standActive || 0;
  const K = `data-sk="${key}"`;
  const SO = window.OM_STANDS;
  const state = { stands: st, active: a };
  /* 12-06 망령 「칸도 널널한데 2장만 보여줄 이유가 있어? 4~5장은 들어가는 거 아닌가」: 시트에서 미리 보는 스탠딩 5장 (휴대폰 두 칸 판은 4장 — css) */
  const LIM = 5;
  const card = (s, k) =>
    standCard(s, k, k === a, key, full ? { attr: SO.cardAttr(key, state, k), tools: SO.tools(key, state, k) } : { attr: '', tools: '' });
  return `<div class="stdw" data-sdz="${key}"><div class="stdz"><div class="stdzt"><b>그림을 여기로 끌어 놓기</b><span class="small muted">여러 장 · 폴더째 · 파일 이름이 라벨 · 같은 라벨은 그림만 바뀜</span></div>
  <div class="row" style="gap:4px"><label class="btn sm pri" tabindex="0" role="button" data-kbd>파일 고르기<input type="file" accept="image/png,image/webp,image/gif,image/jpeg" multiple data-sfiles="${key}" hidden></label><label class="btn sm" tabindex="0" role="button" data-kbd>폴더 올리기<input type="file" webkitdirectory multiple data-sfiles="${key}" hidden></label><button type="button" class="btn sm ghost" data-act="scut" ${K} title="포트레이트 따기에서 자르거나 배경을 지운 뒤 스탠딩으로 올린다">✂ 자르기</button><span class="small muted" data-sprog="${key}"></span></div></div>
  ${
    st.length
      ? `${full ? SO.bar(key, state) : ''}<div class="stgrid${full ? ' full' : ''}">${
          full
            ? SO.grid(key, state, card)
            : standPreview(st, a, LIM)
                .map(k => card(st[k], k))
                .join('')
        }</div>${!full && st.length > 1 ? `<button type="button" class="btn sm stmgr" data-act="smgr" ${K}>스탠딩 관리 · 순서 · 복장 · 전체 ${st.length}장</button>` : ''}`
      : '<div class="small muted" style="margin-top:6px">아직 없음 — 없으면 오레마스에서 위 이미지(초상)로 선다</div>'
  }
  <details class="stmore"><summary class="small muted">그림 주소로 추가</summary><div class="row" style="gap:4px;margin-top:4px"><input type="text" data-sul="${key}" placeholder="라벨" style="width:100px"><input type="text" data-suu="${key}" placeholder="https://…" style="flex:1;min-width:120px"><button type="button" class="btn sm" data-act="sadd" ${K}>추가</button></div></details></div>`;
}
/* 스탠딩 한 장의 그림만 바꾸기 (「교체」 · 「✂」 공통) */
function stReplace(R, s, f) {
  toast('올리는 중…');
  uploadStand(R.o, f)
    .then(u => {
      s.src = u;
      save();
      refreshTrainer(R.t);
      toast('그림을 바꿨습니다');
    })
    .catch(er => toast('올리지 못했습니다: ' + er.message));
}
/* 11-28 망령 「할거 다 해」: 스탠딩에도 「✂」 — 줄의 것(data-k)은 그 그림을 다시 잘라 바꾸고, 위의 것은 자른 그림들을 새 스탠딩으로 올린다 */
function stCut(b) {
  const key = b.dataset.sk;
  if (b.dataset.k == null) return cutImage('스탠딩', '', fs => stUpload(key, fs), true);
  const R = stRef(key);
  const s = R.o && (R.o.stands || [])[+b.dataset.k];
  if (s) cutImage('스탠딩 「' + (s.label || '기본') + '」', s.src, f => stReplace(R, s, f));
}
/* 스탠딩 칸 입력 (시트 · 관리 창 공통) — 처리했으면 true */
function stChange(el) {
  if (el.dataset.sfiles) {
    const fs = [...el.files];
    el.value = '';
    stUpload(el.dataset.sfiles, fs);
    return true;
  }
  if (el.dataset.srep || el.dataset.sl != null || el.dataset.spt != null || el.dataset.skd != null) {
    const ref = el.dataset.srep || el.dataset.sl || el.dataset.spt || el.dataset.skd;
    const c = ref.lastIndexOf(':');
    const R = stRef(ref.slice(0, c));
    const s = R.o && (R.o.stands || [])[+ref.slice(c + 1)];
    if (!s) return true;
    if (el.dataset.srep) {
      const f = el.files[0];
      el.value = '';
      if (f) stReplace(R, s, f);
      return true;
    }
    if (el.dataset.sl != null) s.label = el.value.trim() || '기본';
    else if (el.dataset.spt != null) s.point = +el.value || 0;
    else {
      if (el.value) s.kind = el.value;
      else delete s.kind;
    }
    save();
    return true;
  }
  return false;
}
const stState = o => ({ stands: o.stands || [], active: +o.standActive || 0 });
function stSet(o, next) {
  o.stands = next.stands;
  o.standActive = next.active;
}
/* 새 그림 한 장: 관리 창에서 보고 있는 복장으로 넣는다. 같은 이름이 있어 그림만 바꿨으면 true */
function stPut(o, key, item) {
  const state = stState(o);
  const next = window.OM_STANDS.put(state, item, window.OM_STANDS.uploadTo(key, state));
  stSet(o, next);
  return next.rep;
}
async function stAct(b) {
  const R = stRef(b.dataset.sk);
  const o = R.o;
  if (!o) return;
  o.stands = o.stands || [];
  const k2 = +b.dataset.k;
  if (b.dataset.act === 'sdef') o.standActive = k2;
  else if (b.dataset.act === 'sdel') {
    const s = o.stands[k2];
    if (!s || !(await ask(`스탠딩 「${esc(s.label || '기본')}」을(를) 지울까요?`, '삭제'))) return;
    stSet(o, window.OM_STANDS.remove(stState(o), k2));
  } else {
    const u = (((b.closest('.stdw') || document).querySelector(`[data-suu="${b.dataset.sk}"]`) || {}).value || '').trim();
    if (!/^https?:\/\//.test(u)) {
      toast('그림 주소(https://…)가 필요합니다. 파일은 끌어 놓거나 「파일 고르기」로');
      return;
    }
    const l =
      (((b.closest('.stdw') || document).querySelector(`[data-sul="${b.dataset.sk}"]`) || {}).value || '').trim() ||
      decodeURIComponent(u.split('?')[0].split('/').pop() || '').replace(/\.[^.]+$/, '') ||
      '기본';
    stPut(o, b.dataset.sk, { label: l, src: u, point: 0 });
  }
  save();
  refreshTrainer(R.t);
}
/* 12-06 망령 「넣어 둔 스탠딩 크게 볼 수 있는 기능도」: 카드 그림의 🔍 → 화면 가득 크게 (◀ ▶ · ← → 로 넘기기 · 바깥 · Esc 로 닫기 · 투명 부분은 체크 무늬) */
function stZoom(key, k0) {
  const R = stRef(key);
  const L = ((R.o && R.o.stands) || []).filter(s => s && s.src);
  if (!L.length) return;
  const all = (R.o.stands || []).map((s, i) => [s, i]).filter(([s]) => s && s.src);
  let i = Math.max(
    0,
    all.findIndex(([, j]) => j === k0)
  );
  const ov = document.createElement('div');
  ov.className = 'stzoom';
  ov.innerHTML = `<div class="stzbox"><img alt=""><div class="stzcap"><b></b><span></span></div></div><button type="button" class="stznav p" title="앞 (←)">‹</button><button type="button" class="stznav n" title="다음 (→)">›</button><button type="button" class="stzx" title="닫기 (Esc)">✕</button>`;
  const paint = () => {
    const [s] = all[i];
    ov.querySelector('img').src = s.src;
    ov.querySelector('.stzcap b').textContent = s.label || '기본';
    ov.querySelector('.stzcap span').textContent = `${R.o.name || ''} · ${i + 1} / ${all.length}`;
    ov.querySelectorAll('.stznav').forEach(x => (x.hidden = all.length < 2));
  };
  const go = d => {
    i = (i + d + all.length) % all.length;
    paint();
  };
  const close = () => {
    ov.remove();
    document.removeEventListener('keydown', key2, true);
  };
  const key2 = e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
  };
  ov.addEventListener('click', e => {
    if (e.target.closest('.stznav.p')) return go(-1);
    if (e.target.closest('.stznav.n')) return go(1);
    if (e.target === ov || e.target.closest('.stzx')) close();
  });
  document.addEventListener('keydown', key2, true);
  document.body.appendChild(ov);
  paint();
  requestAnimationFrame(() => ov.classList.add('on'));
}
/* 11-07 망령 「스탠딩이 세로로 쭉 늘어난다 — 기본은 2개만, 더 보려면 관리 창」: 시트에는 기본 그림 + 1장, 나머지는 「스탠딩 관리」 창에서 (창 안 입력 · 버튼은 stChange · stAct 를 같이 쓴다) */
function openStMgr(key) {
  const R = stRef(key);
  if (!R.o) return;
  const l = openModal(
    `<div class="mhead"><h2>스탠딩 관리 — ${esc(R.o.name || '')}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="mbody" data-stmgr="${key}">${standsHtml(R.o, key, true)}</div>`,
    { wide: true, onClose: () => window.OM_STANDS.forget(key) }
  );
  l.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) {
      closeModal();
      return;
    }
    const b = e.target.closest('[data-act]');
    if (b && ['sdef', 'sdel', 'sadd'].includes(b.dataset.act)) await stAct(b);
    if (b && b.dataset.act === 'scut') stCut(b);
    if (b && b.dataset.act === 'szoom') stZoom(b.dataset.sk, +b.dataset.k);
  });
  l.addEventListener('change', e => stChange(e.target));
  window.OM_STANDS.bind(l, {
    key,
    get: () => stState(stRef(key).o),
    set: next => {
      const now = stRef(key);
      stSet(now.o, next);
      save();
      refreshTrainer(now.t);
    },
    redraw: stMgrRedraw,
    toast
  });
}
function stMgrRedraw() {
  const mb = document.querySelector('[data-stmgr]');
  if (!mb) return;
  const R = stRef(mb.dataset.stmgr);
  if (R.o) mb.innerHTML = standsHtml(R.o, mb.dataset.stmgr, true);
}
function stRef(key) {
  const [w, x] = String(key).split(':');
  if (w === 't') {
    const t = S.trainers[+x];
    return { o: t, t };
  }
  const [a, c] = String(x).split('.').map(Number);
  const t = S.trainers[a];
  return { o: t && t.pokemon[c], t };
}
const isImgF = f => f && (/^image\//.test(f.type || '') || /\.(png|webp|gif|jpe?g)$/i.test(f.name || ''));
/* 끌어 놓은 파일·폴더 → 그림 파일 목록. items 는 drop 순간에만 읽히니 await 전에 entry 로 바꿔 둔다 */
async function dropImgFiles(dt) {
  const ents = [...(dt.items || [])].map(it => it.kind === 'file' && it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  const plain = [...(dt.files || [])];
  if (!ents.length) return plain.filter(isImgF);
  const out = [];
  const walk = async e => {
    if (e.isFile) {
      const f = await new Promise((r, j) => e.file(r, j));
      if (isImgF(f)) out.push(f);
    } else if (e.isDirectory) {
      const rd = e.createReader();
      for (;;) {
        const xs = await new Promise((r, j) => rd.readEntries(r, j));
        if (!xs.length) break;
        for (const x of xs) await walk(x);
      }
    }
  };
  for (const e of ents) await walk(e);
  return out;
}
async function stUpload(key, files) {
  const R = stRef(key);
  if (!R.o) return;
  files = files
    .filter(isImgF)
    .sort((x, y) => (x.webkitRelativePath || x.name).localeCompare(y.webkitRelativePath || y.name, 'ko', { numeric: true }));
  if (!files.length) {
    toast('그림 파일이 없습니다');
    return;
  }
  const urls = [];
  let done = 0,
    fail = 0,
    nx = 0;
  const tick = () => {
    const pg = $(`[data-sprog="${key}"]`);
    if (pg) pg.textContent = done < files.length ? `올리는 중 ${done}/${files.length}${fail ? ` · 실패 ${fail}` : ''}` : '';
  };
  tick();
  const work = async () => {
    while (nx < files.length) {
      const k = nx++;
      try {
        urls[k] = await uploadStand(R.o, files[k]);
      } catch (e) {
        fail++;
        toast(files[k].name + ' — ' + e.message);
      }
      done++;
      tick();
    }
  };
  await Promise.all([work(), work(), work()]);
  const o = R.o;
  o.stands = o.stands || [];
  const had = o.stands.length;
  let add = 0,
    rp = 0;
  files.forEach((f, k) => {
    const u = urls[k];
    if (!u) return;
    const label = f.name.replace(/\.[^.]+$/, '').trim() || '기본';
    if (stPut(o, key, { label, src: u, point: 0 })) rp++;
    else add++;
  });
  if (!had && o.stands.length) o.standActive = 0;
  if (add || rp) {
    save();
    refreshTrainer(R.t);
  }
  toast(`스탠딩 ${add}장 추가${rp ? ` · ${rp}장 교체` : ''}${fail ? ` · ${fail}장 실패` : ''}`);
}
document.addEventListener(
  'dragover',
  e => {
    const z = e.target.closest && e.target.closest('[data-sdz]');
    if (!z || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    z.classList.add('over');
  },
  true
);
document.addEventListener(
  'dragleave',
  e => {
    const z = e.target.closest && e.target.closest('[data-sdz]');
    if (z && !z.contains(e.relatedTarget)) z.classList.remove('over');
  },
  true
);
document.addEventListener(
  'drop',
  e => {
    const z = e.target.closest && e.target.closest('[data-sdz]');
    if (!z) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    z.classList.remove('over');
    dropImgFiles(e.dataTransfer).then(fs => stUpload(z.dataset.sdz, fs));
  },
  true
);
function readImg(f, max, type, cb) {
  const rd = new FileReader();
  rd.onload = () => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'),
        s = Math.min(1, max / Math.max(im.width, im.height));
      c.width = Math.max(1, Math.round(im.width * s));
      c.height = Math.max(1, Math.round(im.height * s));
      const g = c.getContext('2d');
      if (type === 'image/jpeg') {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
      }
      g.drawImage(im, 0, 0, c.width, c.height);
      let u = c.toDataURL(type, 0.85);
      if (type !== 'image/jpeg' && /^data:image\/jpeg/.test(u)) u = c.toDataURL('image/png');
      cb(u);
    };
    im.onerror = () => toast('이미지를 읽지 못했습니다');
    im.src = rd.result;
  };
  rd.readAsDataURL(f);
}
$('#v-char').addEventListener('click', async e => {
  if (Date.now() - dragEnd < 300) return;
  const ft = e.target.closest('[data-ftog]');
  if (ft && !e.target.closest('button,input,select,label,textarea')) {
    S.ui.fclosed = S.ui.fclosed || {};
    const k = ft.dataset.ftog;
    S.ui.fclosed[k] = !S.ui.fclosed[k];
    if (S.ui.fclosed[k]) {
      const ids = k === '_none' ? [''] : [k, ...fDesc(k)];
      for (const id of ids) if (id) S.ui.fclosed[id] = true;
      for (const t of S.trainers)
        if (ids.includes(tFolder(t))) {
          t.open = false;
          for (const p of t.pokemon) p.open = false;
        }
    }
    save();
    renderChar();
    return;
  }
  const tg = e.target.closest('[data-tog]');
  if (tg && !e.target.closest('button,input,select,label,textarea')) {
    const [o, k] = getRef(tg.dataset.tog);
    o[k].open = !o[k].open;
    save();
    const t = trOf(tg);
    t ? refreshTrainer(t) : renderChar();
    return;
  }
  const pt = e.target.closest('[data-ptab]');
  if (pt) {
    const T = S.trainers[+pt.dataset.i];
    T.pokemon[+pt.dataset.j].tab = pt.dataset.ptab;
    save();
    refreshTrainer(T);
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const i = +b.dataset.i,
    j = +b.dataset.j,
    k = b.dataset.k,
    T = S.trainers[i],
    P = T && T.pokemon[j];
  const rf = () => {
    save();
    T ? refreshTrainer(T) : renderChar();
  };
  /* 11-14 폼 칸의 주인: 포켓몬(P.forms) 또는 트레이너 공유 폼(data-j="s" → T.sforms) */
  const FO =
    b.dataset.j === 's'
      ? T
        ? {
            get forms() {
              return T.sforms || (T.sforms = []);
            },
            set forms(v) {
              T.sforms = v;
            }
          }
        : null
      : P;
  if (TUNE_ACTS[b.dataset.act]) {
    if (P) await TUNE_ACTS[b.dataset.act]({ T, P, b, rf });
    return;
  }
  switch (b.dataset.act) {
    case 'fav':
      FAV.toggle(b.dataset.fk, b.dataset.fid);
      break;
    case 'fhide':
      openFHide();
      break;
    case 'cqClear':
      CQ = '';
      renderChar();
      break;
    case 'introtog': {
      const open = INTRO.first || localStorage.getItem('mkm_intro_open') === '1';
      INTRO.first = false;
      lsSet('mkm_intro_open', open ? '0' : '1');
      renderChar();
      break;
    }
    case 'histT':
      if (T) openHistory('trainers', T.id, '트레이너 ' + (T.name || '이름 없음'));
      break;
    case 'histP':
      if (T && P) openHistory('pokemon', P.id, `${T.name || '이름 없음'} › ${P.name || '이름 없음'}`);
      break;
    case 'chkF':
      openFolderCheck(b.dataset.f || '');
      break;
    case 'favtog':
      lsSet('mkm_fav_open', localStorage.getItem('mkm_fav_open') === '0' ? '1' : '0');
      renderChar();
      break;
    case 'favgo': {
      const L = FAV.get().filter(f => FAV.label(f) != null);
      const f = L[+b.dataset.i];
      if (f) FAV.go(f);
      break;
    }
    case 'favdel': {
      e.stopPropagation();
      const L = FAV.get().filter(f => FAV.label(f) != null);
      L.splice(+b.dataset.i, 1);
      FAV.set(L);
      renderChar();
      break;
    }
    case 'addT': {
      const t = newTrainer();
      S.trainers.push(t);
      S.ui.fclosed = S.ui.fclosed || {};
      delete S.ui.fclosed._none;
      save();
      renderChar();
      goNew('tr-' + t.id, 'tn-' + t.id);
      break;
    }
    case 'addF': {
      const name = await askText('새 폴더', '폴더 이름 (예: 3월 세션, PL 홍길동)');
      if (name) {
        S.folders.push({ id: uid(), name });
        save();
        renderChar();
      }
      break;
    }
    case 'addTin': {
      const t = newTrainer();
      t.folder = b.dataset.f || '';
      S.trainers.push(t);
      S.ui.fclosed = S.ui.fclosed || {};
      delete S.ui.fclosed[b.dataset.f || '_none'];
      save();
      renderChar();
      goNew('tr-' + t.id, 'tn-' + t.id);
      break;
    }
    case 'decoF': {
      const f = S.folders.find(x => x.id === b.dataset.f);
      if (!f) break;
      openTDeco(
        f,
        () => {
          save();
          renderChar();
        },
        1
      );
      break;
    }
    case 'renF': {
      const f = S.folders.find(x => x.id === b.dataset.f);
      if (!f) break;
      const name = await askText('폴더 이름 바꾸기', '폴더 이름', f.name);
      if (name) {
        f.name = name;
        save();
        renderChar();
      }
      break;
    }
    case 'delF': {
      const f = S.folders.find(x => x.id === b.dataset.f);
      if (!f) break;
      const n = S.trainers.filter(t => t.folder === f.id).length;
      const up = fById(fPar(f));
      const kids = fKids(f.id);
      if (
        await ask(
          `폴더 「${esc(f.name)}」를 삭제할까요?<br><span class="small muted">안에 있던 트레이너 ${n}명${kids.length ? `과 하위 폴더 ${kids.length}개` : ''}는 지워지지 않고 ${up ? `상위 폴더 「${esc(up.name || '')}」` : '「폴더 없음」'}으로 옮겨집니다. 5초 안에 「실행 취소」로 되돌릴 수 있습니다.</span>`,
          '폴더 삭제'
        )
      ) {
        const at = S.folders.indexOf(f);
        const movedT = S.trainers.filter(t => t.folder === f.id);
        S.trainers.forEach(t => {
          if (t.folder === f.id) t.folder = up ? up.id : '';
        });
        kids.forEach(k => {
          if (up) k.parent = up.id;
          else delete k.parent;
        });
        S.folders = S.folders.filter(x => x !== f);
        save();
        renderChar();
        undoDel(`폴더 「${f.name || ''}」 삭제`, () => {
          if (S.folders.includes(f)) return;
          S.folders.splice(Math.min(at, S.folders.length), 0, f);
          movedT.forEach(t => {
            if (S.trainers.includes(t)) t.folder = f.id;
          });
          kids.forEach(k => {
            if (S.folders.includes(k)) k.parent = f.id;
          });
          S.ui.fclosed = S.ui.fclosed || {};
          delete S.ui.fclosed[f.id];
          save();
          renderChar();
          toast('되살렸습니다');
        });
      }
      break;
    }
    case 'addFin': {
      const p = fById(b.dataset.f);
      if (!p) break;
      const name = await askText('하위 폴더', `「${p.name || ''}」 안에 만들 폴더 이름`);
      if (name) {
        const at = S.folders.indexOf(p) + 1 + fDesc(p.id).length;
        S.folders.splice(at, 0, { id: uid(), name, parent: p.id });
        S.ui.fclosed = S.ui.fclosed || {};
        delete S.ui.fclosed[p.id];
        save();
        renderChar();
      }
      break;
    }
    case 'ruleF': {
      const f = fById(b.dataset.f);
      if (f) openFolderRule(f);
      break;
    }
    case 'moveF': {
      const f = fById(b.dataset.f);
      if (!f) break;
      const v = await askFolder(`「${f.name || ''}」 옮기기`, '어느 폴더 안으로 옮길까요?', fPar(f), f.id);
      if (v == null) break;
      if (v) f.parent = v;
      else delete f.parent;
      S.ui.fclosed = S.ui.fclosed || {};
      if (v) delete S.ui.fclosed[v];
      save();
      renderChar();
      const p = fById(v);
      toast(`「${f.name}」 → ${p ? fPath(p) : '맨 위'}`);
      break;
    }
    case 'delT':
      if (await ask(`트레이너 「${esc(T.name)}」와 소속 포켓몬 ${T.pokemon.length}체를 모두 삭제할까요?${delHint()}`, '삭제')) {
        const at = S.trainers.indexOf(T);
        S.trainers = S.trainers.filter(x => x !== T);
        save();
        renderChar();
        undoDel(`「${T.name || '이름 없음'}」 삭제`, () => {
          if (S.trainers.includes(T)) return;
          S.trainers.splice(Math.min(at, S.trainers.length), 0, T);
          save();
          renderChar();
          goNew('tr-' + T.id);
          toast('되살렸습니다');
        });
      }
      break;
    case 'privP': {
      if (!P) break;
      if (!P.priv && !ME.hash) {
        toast('먼저 「서명」에 이름과 비밀구를 적어 주세요 — 숨긴 포켓몬은 같은 서명과 GM 만 봅니다');
        break;
      }
      if (P.priv) {
        delete P.priv;
        delete P.owner;
      } else {
        P.priv = true;
        P.owner = ME.hash;
      }
      save();
      renderChar();
      toast(P.priv ? `「${P.name || '이름 없음'}」 숨김 — 주인과 GM 만 봅니다 (세션 노트 · 웹툴도)` : `「${P.name || '이름 없음'}」 공개`);
      break;
    }
    case 'cardT': {
      openTrainerCard(T);
      break;
    }
    case 'dupT': {
      const c = clone(T);
      c.id = uid();
      c.name += ' (복사)';
      c.pokemon.forEach(p => (p.id = uid()));
      S.trainers.splice(i + 1, 0, c);
      save();
      renderChar();
      break;
    }
    case 'noimg':
      T.image = '';
      rf();
      break;
    case 'imgCut':
      cutImage('트레이너 그림', T && T.image, f => setTrainerImg(T, f));
      break;
    case 'ivHatch':
      if (P) openIvHatch(T, P);
      break;
    case 'ivClear':
      if (P && (await ask('개체값을 비울까요? (0 으로)', '비우기'))) {
        delete P.ivs;
        delete P.ivLog;
        rf();
      }
      break;
    case 'fldAdd':
    case 'fldEdit': {
      if (e.target.closest('[data-act="fldDel"]')) break;
      const o = P || T;
      if (!o) break;
      openFieldEditor(o, b.dataset.act === 'fldEdit' ? +b.dataset.k : null, rf);
      break;
    }
    case 'extAdd': {
      if (!T) break;
      T.ext = T.ext || [];
      openPicker('moves', {
        title: '기능 확장 기술',
        multi: true,
        hideOrig: false,
        chosen: () => new Set((T.ext || []).map(x => x.mv)),
        onPick: n => {
          if ((T.ext || []).length >= 12) return toast('기능 확장은 12개까지');
          T.ext.push({ mv: n, lim: 1, kind: 'act', who: '', src: '' });
          rf();
        },
        onRemove: n => {
          T.ext = (T.ext || []).filter(x => x.mv !== n);
          rf();
        }
      });
      break;
    }
    case 'extAddP': {
      if (!T || !P) break;
      T.ext = T.ext || [];
      const pid = P.id;
      openPicker('moves', {
        title: `기능 확장 기술 · ${P.name || '이 포켓몬'}`,
        multi: true,
        hideOrig: false,
        chosen: () => new Set((T.ext || []).filter(x => x.who === pid).map(x => x.mv)),
        onPick: n => {
          if ((T.ext || []).length >= 12) return toast('기능 확장은 12개까지');
          T.ext.push({ mv: n, lim: 1, kind: 'act', who: pid, src: '' });
          rf();
        },
        onRemove: n => {
          T.ext = (T.ext || []).filter(x => !(x.mv === n && x.who === pid));
          rf();
        }
      });
      break;
    } /* 11-01 망령: 기술 탭에서 이 포켓몬 기능 확장 */
    case 'extDel': {
      const x = T && (T.ext || [])[+b.dataset.k];
      if (!x) break;
      T.ext = T.ext.filter(y => y !== x);
      rf();
      break;
    }
    case 'spAdd':
    case 'spEdit': {
      if (e.target.closest('[data-act="spDel"]')) break;
      if (!T) break;
      openSpEditor(T, b.dataset.act === 'spEdit' ? +b.dataset.k : null, rf);
      break;
    }
    case 'deckAdd': {
      if (!T) break;
      T.deck = T.deck || [];
      openPicker('cards', {
        title: '덱에 넣을 카드',
        multi: true,
        chosen: () => new Set((T.deck || []).map(x => x.n)),
        onPick: n => {
          const r = idx.cards && idx.cards.get(n);
          T.deck.push({ n, q: Math.max(1, Math.round(+(r && r[7])) || 1) });
          rf();
        },
        onRemove: n => {
          T.deck = T.deck.filter(x => x.n !== n);
          rf();
        }
      });
      break;
    }
    case 'deckQ': {
      if (!T || !T.deck) break;
      const x = T.deck[+b.dataset.k];
      if (!x) break;
      x.q = Math.max(0, Math.min(99, (+x.q || 0) + (+b.dataset.d || 0)));
      rf();
      break;
    }
    case 'deckCard': {
      if (!T || !T.deck) break;
      const x = T.deck[+b.dataset.k];
      if (!x) break;
      if (!ME.gm) {
        toast('카드는 「DB」 탭의 카드 DB 에서 고친다');
        break;
      }
      {
        const i = S.db.cards.findIndex(r => r[1] === x.n);
        if (i >= 0) openEdit('cards', i, { onSaved: rf });
        else openEdit('cards', -1, { preset: { 1: x.n }, onSaved: rf });
      }
      break;
    }
    case 'sk3Pick': {
      if (!T) break;
      openSk3Pick(T, b.dataset.k, rf);
      break;
    }
    case 'vaultAdd': {
      if (!T) break;
      openVaultPick(T, rf);
      break;
    }
    case 'vaultCard': {
      const x = T && (T.vault || [])[+b.dataset.k];
      if (!x) break;
      if (!ME.gm) {
        toast('카드는 「DB」 탭의 카드 DB 에서 고친다');
        break;
      }
      {
        const i = S.db.cards.findIndex(r => r[1] === x.n);
        if (i >= 0) openEdit('cards', i, { onSaved: rf });
        else openEdit('cards', -1, { preset: { 1: x.n }, onSaved: rf });
      }
      break;
    }
    case 'vaultDel': {
      const x = T && (T.vault || [])[+b.dataset.k];
      if (!x) break;
      const inS = Object.entries(T.sk3 || {})
        .filter(([, v]) => v === x.n)
        .map(([k]) => k);
      const com = skCommon().some(r => r[1] === x.n);
      if (
        !(await ask(
          `「${x.n}」 을(를) 보관소에서 뺄까요?${inS.length && !com ? ` (${inS.map(k => SK3N[k]).join(' · ')} 칸에서도 빠집니다)` : ''}`,
          '빼기'
        ))
      )
        break;
      T.vault = T.vault.filter(y => y !== x);
      if (!com) {
        T.sk3 = Object.assign({}, T.sk3);
        for (const k of inS) delete T.sk3[k];
      }
      rf();
      break;
    }
    case 'deckDel': {
      if (!T || !T.deck) break;
      T.deck.splice(+b.dataset.k, 1);
      rf();
      break;
    }
    case 'tordOff': {
      const t = T;
      if (!t) break;
      const kind = b.dataset.kind,
        k = b.dataset.key,
        n = misagOrdNeed(t)[kind] || 0;
      const P0 = misagPen(t);
      let L = misagOrdOff(t, kind).slice();
      if (L.includes(k)) L = L.filter(x => x !== k);
      else {
        L.push(k);
        while (L.length > n) L.shift();
      }
      P0.ordOff = Object.assign({}, P0.ordOff, { [kind]: L });
      rf();
      break;
    }
    case 'tordPick3': {
      const t = T;
      if (!t || !t.orders) break;
      const kind = b.dataset.kind,
        k = b.dataset.key,
        n = misag3OrdN(kind, t);
      const o = Object.assign({}, t.orders);
      const pk = Object.assign({}, o.pick3 || {});
      let L = (Array.isArray(pk[kind]) ? pk[kind] : []).slice();
      if (L.includes(k)) L = L.filter(x => x !== k);
      else {
        L.push(k);
        while (L.length > n) L.shift();
      }
      pk[kind] = L;
      o.pick3 = pk;
      t.orders = o;
      rf();
      break;
    } /* 11-11 미사그 3체 추가 */
    case 'tordPick': {
      const t = T;
      if (!t || !t.orders) break;
      const kind = b.dataset.kind,
        k = b.dataset.key,
        n = soloOrdN(kind, t);
      const o = Object.assign({}, t.orders);
      const pk = Object.assign({}, o.pick || {});
      let L = (Array.isArray(pk[kind]) ? pk[kind] : []).slice();
      if (L.includes(k)) L = L.filter(x => x !== k);
      else {
        L.push(k);
        const need = kind === 'c' && soloA(t);
        while (L.length > n) {
          let i = 0;
          if (need && L.filter(x => SOLO_A_MUST.includes(x)).length === 1) {
            const j = L.findIndex(x => !SOLO_A_MUST.includes(x) && x !== k);
            if (j >= 0) i = j;
          }
          L.splice(i, 1);
        }
      }
      /* 지시 A: 넘쳐서 하나 뺄 때 하나뿐인 회피 · 명중은 남긴다 */ pk[kind] = L;
      o.pick = pk;
      if (o.pick3 && Array.isArray(o.pick3[kind]) && o.pick3[kind].includes(k) && L.includes(k))
        o.pick3 = Object.assign({}, o.pick3, { [kind]: o.pick3[kind].filter(x => x !== k) });
      t.orders = o;
      rf();
      break;
    }
    case 'spDel': {
      const x = T && (T.sps || [])[+b.dataset.k];
      if (!x) break;
      if (await ask(`SP 『${esc(x.name)}』를 지울까요?`, '삭제')) {
        T.sps = T.sps.filter(y => y !== x);
        rf();
      }
      break;
    }
    case 'fldDel': {
      const o = P || T;
      const f = o && (o.fields || [])[+b.dataset.k];
      if (!f) break;
      if (await ask(`필드 《${esc(f.name)}》를 지울까요?`, '삭제')) {
        o.fields = o.fields.filter(y => y !== f);
        rf();
      }
      break;
    }
    case 'sdef':
    case 'sdel':
    case 'sadd':
      await stAct(b);
      break;
    case 'scut':
      stCut(b);
      break;
    case 'szoom':
      stZoom(b.dataset.sk, +b.dataset.k);
      break;
    case 'smgr':
      openStMgr(b.dataset.sk);
      break;
    case 'decoU':
      e.stopPropagation();
      openUqDeco(T, j, rf);
      break;
    case 'stadd': {
      const l = ($('#stl-' + T.id) || {}).value || '',
        u = (($('#stu-' + T.id) || {}).value || '').trim();
      if (!/^https?:\/\//.test(u)) {
        toast('그림 주소(https://…)가 필요합니다. 파일은 「올리기」로');
        break;
      }
      T.stands = T.stands || [];
      T.stands.push({ label: l.trim() || '기본', src: u, point: 0 });
      if (T.stands.length === 1) T.standActive = 0;
      rf();
      break;
    }
    case 'stdef':
      T.standActive = +b.dataset.k;
      rf();
      break;
    case 'stkind': {
      const st = T.stands[+b.dataset.k];
      if (!st) break;
      const nx = { '': 'stand', stand: 'portrait', portrait: '' }[st.kind || ''];
      if (nx) st.kind = nx;
      else delete st.kind;
      rf();
      break;
    }
    case 'stedit': {
      const st = T.stands[+b.dataset.k];
      if (!st) break;
      const l = await askText('스탠딩 라벨', '라벨', st.label);
      if (l == null) break;
      const u = await askText('그림 주소', '주소', st.src);
      if (u == null || !/^https?:\/\//.test(u)) break;
      const pt = await askText('보정 (위로 올릴 px, 음수면 내림)', '보정', String(st.point || 0));
      st.label = l.trim() || st.label;
      st.src = u.trim();
      st.point = +pt || 0;
      rf();
      break;
    }
    case 'stdel': {
      T.stands.splice(+b.dataset.k, 1);
      if (T.standActive >= T.stands.length) T.standActive = Math.max(0, T.stands.length - 1);
      rf();
      break;
    }
    case 'tpl':
      if (await ask('테이블·계산식 탭의 랭크 템플릿 값으로 포인트 기본값을 덮어쓸까요?', '적용', false)) {
        applyTpl(T);
        rf();
        toast('템플릿을 적용했습니다');
      }
      break;
    case 'addPt':
      openPicker('points', {
        title: '포인트 사용 항목',
        onPick: n => {
          T.pts.push(n);
          rf();
        }
      });
      break;
    case 'delPt':
      T.pts.splice(j, 1);
      rf();
      break;
    case 'ptType':
      ptTypeModal(T);
      break;
    case 'addU':
      T.unique.push({ name: '', eff: '' });
      rf();
      openPotEditor(T, null, { unique: T.unique.length - 1 });
      break;
    case 'editU':
      if (e.target.closest('[data-act="delU"],[data-act="decoU"]')) break;
      openPotEditor(T, null, { unique: j });
      break;
    case 'delU':
      e.stopPropagation();
      T.unique.splice(j, 1);
      rf();
      break;
    case 'addP': {
      const p = newPoke();
      applySheetTpl(T, p);
      T.pokemon.push(p);
      rf();
      goNew('pk-' + p.id, 'nm-' + p.id);
      break;
    }
    /* 10-29 망령: 미사그 — 각성체를 바로 추가 (대가 쪽이 비었으면 대가, 아니면 보조) */
    case 'addAw': {
      const p = newPoke();
      applySheetTpl(T, p);
      p.awaken = T.pokemon.some(x => awOf(T, x) === 'free') ? 'c' : 'free';
      T.pokemon.push(p);
      awClassSync(T, p);
      rf();
      goNew('pk-' + p.id, 'nm-' + p.id);
      break;
    }
    case 'stpl': {
      const n = applySheetTpl(T, P);
      rf();
      toast(n ? `템플릿 포텐셜 ${n}개를 넣었습니다` : '더 넣을 템플릿 포텐셜이 없습니다');
      break;
    }
    case 'moreP': {
      if (!T || !P) break;
      popMenu(b, [
        SH.on ? { label: '이력', title: '공유 DB 에 남은 옛 판 보기 · 되돌리기', attrs: `data-act="histP" data-i="${i}" data-j="${j}"` } : null,
        { label: '🗑 삭제', danger: true, title: '이 포켓몬 시트 삭제', attrs: `data-act="delP" data-i="${i}" data-j="${j}"` }
      ]);
      break;
    }
    case 'delP':
      if (await ask(`포켓몬 시트 「${esc(P.name || '이름 없음')}」을(를) 삭제할까요?${delHint()}`, '삭제')) {
        const at = T.pokemon.indexOf(P);
        T.pokemon = T.pokemon.filter(x => x !== P);
        rf();
        undoDel(`「${P.name || '이름 없음'}」 삭제`, () => {
          if (T.pokemon.includes(P)) return;
          T.pokemon.splice(Math.min(at, T.pokemon.length), 0, P);
          save();
          S.trainers.includes(T) ? refreshTrainer(T) : renderChar();
          goNew('pk-' + P.id);
          toast('되살렸습니다');
        });
      }
      break;
    case 'dupP': {
      const c = clone(P);
      c.id = uid();
      T.pokemon.splice(j + 1, 0, c);
      rf();
      break;
    }
    case 'moveP': {
      const r = await askMoveP(T, P);
      if (!r) break;
      const D = S.trainers.find(x => x.id === r.tid);
      if (!D) break;
      if (r.copy) {
        const c = clone(P);
        c.id = uid();
        c.open = false;
        D.pokemon.push(c);
        toast(`「${P.name || '이름 없음'}」을(를) ${D.name || '이름 없음'}에게 복사했습니다`);
      } else {
        T.pokemon = T.pokemon.filter(x => x !== P);
        D.pokemon.push(P);
        toast(`「${P.name || '이름 없음'}」을(를) ${D.name || '이름 없음'}에게 옮겼습니다`);
      }
      D.open = true;
      save();
      renderChar();
      break;
    }
    case 'noPimg':
      P.image = '';
      rf();
      break;
    case 'npDel':
      if (P && (await ask('보구 일러스트를 지울까요?', '삭제'))) {
        P.np = '';
        rf();
      }
      break;
    case 'pimgCut':
      cutImage('포켓몬 그림', P && P.image, f => setPokeImg(+b.dataset.i, +b.dataset.j, f));
      break;
    case 'pstadd': {
      const l = ($('#pstl-' + P.id) || {}).value || '',
        u = (($('#pstu-' + P.id) || {}).value || '').trim();
      if (!/^https?:\/\//.test(u)) {
        toast('그림 주소(https://…)가 필요합니다. 파일은 「올리기」로');
        break;
      }
      P.stands = P.stands || [];
      P.stands.push({ label: l.trim() || '기본', src: u, point: 0 });
      if (P.stands.length === 1) P.standActive = 0;
      rf();
      break;
    }
    case 'pstdef':
      P.standActive = +b.dataset.k;
      rf();
      break;
    case 'pstkind': {
      const st = (P.stands || [])[+b.dataset.k];
      if (!st) break;
      const nx = { '': 'stand', stand: 'portrait', portrait: '' }[st.kind || ''];
      if (nx) st.kind = nx;
      else delete st.kind;
      rf();
      break;
    }
    case 'pstedit': {
      const st = (P.stands || [])[+b.dataset.k];
      if (!st) break;
      const l = await askText('스탠딩 라벨', '라벨', st.label);
      if (l == null) break;
      const u = await askText('그림 주소', '주소', st.src);
      if (u == null || !/^https?:\/\//.test(u)) break;
      const pt = await askText('보정 (위로 올릴 px, 음수면 내림)', '보정', String(st.point || 0));
      st.label = l.trim() || st.label;
      st.src = u.trim();
      st.point = +pt || 0;
      rf();
      break;
    }
    case 'pstdel': {
      P.stands.splice(+b.dataset.k, 1);
      if (P.standActive >= P.stands.length) P.standActive = Math.max(0, P.stands.length - 1);
      rf();
      break;
    }
    case 'coF': {
      const o = S.folders.find(x => x.id === b.dataset.f);
      if (!o) break;
      if (!(ME.gm || (ME.hash && o.owner === ME.hash))) {
        toast('폴더 주인(또는 GM)만 바꿀 수 있습니다');
        break;
      }
      openCo(o);
      break;
    }
    case 'privT':
    case 'privF': {
      const o = b.dataset.act === 'privT' ? T : S.folders.find(x => x.id === b.dataset.f);
      if (!o) break;
      if (!ME.hash) {
        toast('먼저 오른쪽 위 「서명」에 이름과 비밀구를 적어 주세요');
        openMe();
        break;
      }
      if (!canEditPriv(o)) {
        toast('만든 사람(또는 GM)만 바꿀 수 있습니다');
        break;
      }
      if (o.priv) {
        o.priv = false;
      } else {
        o.priv = true;
        if (!o.owner) {
          o.owner = ME.hash;
          o.ownerName = ME.name;
        }
      }
      save();
      renderChar();
      toast(o.priv ? '비공개로 두었습니다 · 같은 비밀구를 적은 브라우저와 GM 만 봅니다' : '공개로 바꿨습니다');
      break;
    }
    case 'fx': {
      e.stopPropagation();
      const sl = b.dataset.slot;
      fxOpen(T, P, b.dataset.kind, b.dataset.name, sl === '' ? null : /^\d+$/.test(sl) ? +sl : sl);
      break;
    }
    case 'decoT': {
      e.stopPropagation();
      openTDeco(T, rf);
      break;
    }
    case 'bioT': {
      e.stopPropagation();
      openBio(T, rf);
      break;
    }
    case 'tpk': {
      e.stopPropagation();
      if (!P) break;
      openPokeCard(T, P);
      break;
    }
    case 'tuq': {
      e.stopPropagation();
      openUqInfo(T, j);
      break;
    }
    case 'fimgPick': {
      e.stopPropagation();
      let inp = $('#fimg-any');
      if (!inp) {
        inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.id = 'fimg-any';
        inp.hidden = true;
        inp.addEventListener('change', () => {
          const f = inp.files[0];
          if (f) setFormImg(inp.dataset.fimg, f);
        });
        MKROOT().appendChild(inp);
      }
      inp.dataset.fimg = `${b.dataset.i}.${b.dataset.j}.${b.dataset.k}`;
      inp.value = '';
      inp.click();
      break;
    }
    case 'fimgDel': {
      const fm = (FO.forms || [])[+b.dataset.k];
      if (fm) {
        fm.image = '';
        rf();
      }
      break;
    }
    case 'pimgPick': {
      e.stopPropagation();
      let inp = $('#pimg-any');
      if (!inp) {
        inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.id = 'pimg-any';
        inp.hidden = true;
        inp.addEventListener('change', () => {
          const f = inp.files[0];
          if (!f) return;
          const [a, b] = String(inp.dataset.pimg).split('.').map(Number);
          setPokeImg(a, b, f);
        });
        MKROOT().appendChild(inp);
      }
      inp.dataset.pimg = `${i}.${j}`;
      inp.value = '';
      inp.click();
      break;
    }
    case 'pickOld':
      openOldFill(T, P);
      break;
    case 'addForm':
      FO.forms = FO.forms || [];
      FO.forms.push(newForm());
      rf();
      break;
    case 'tordReset': {
      const t = T;
      if (!t || !t.orders || !t.orders.type) break;
      const ty = Object.assign({}, t.orders.type);
      for (const k of Object.keys(ty)) if (k.startsWith(b.dataset.kind + '_')) delete ty[k];
      t.orders = Object.assign({}, t.orders);
      if (Object.keys(ty).length) t.orders.type = ty;
      else delete t.orders.type;
      save();
      refreshTrainer(t);
      break;
    }
    case 'addFormOld':
      openPicker('old', {
        title: '올드 타입 일람에서 폼 고르기',
        onPick: n => {
          const r = idx.old.get(n);
          if (!r) return;
          FO.forms = FO.forms || [];
          FO.forms.push(formFromOld(r));
          rf();
          toast(`「${r[1]}」 폼을 넣었습니다`);
        }
      });
      break;
    case 'delForm': {
      const k = +b.dataset.k;
      const f = (FO.forms || [])[k];
      if (!f) break;
      if (await ask(`폼 「${esc(f.name || '이름 없음')}」을(를) 지울까요?`, '삭제')) {
        FO.forms = FO.forms.filter(x => x !== f);
        rf();
      }
      break;
    }
    case 'addFormPot': {
      const f = (FO.forms || [])[+b.dataset.k];
      if (!f) break;
      f.pots = f.pots || [];
      const used = f.pots.map(x => +x.slot);
      let sl = [4, 5, 6, 7, 8].find(i => !used.includes(i));
      if (sl == null) sl = 0;
      f.pots.push({ slot: sl, name: '', eff: '' });
      rf();
      break;
    }
    case 'delFormPot': {
      const f = (FO.forms || [])[+b.dataset.k];
      if (!f) break;
      const [gone] = f.pots.splice(+b.dataset.x, 1);
      autoForget(P, gone && gone.name);
      rf();
      break;
    }
    case 'addFormEx': {
      const f = (FO.forms || [])[+b.dataset.k];
      if (!f) break;
      f.exs = f.exs || [];
      if (f.exs.length >= 6) {
        toast('폼 전용은 6개까지');
        break;
      }
      f.exs.push({ name: '', eff: '' });
      rf();
      break;
    }
    case 'delFormEx': {
      const f = (FO.forms || [])[+b.dataset.k];
      if (!f) break;
      (f.exs || []).splice(+b.dataset.x, 1);
      rf();
      break;
    }
    case 'addFormMv': {
      const f = (FO.forms || [])[+b.dataset.k];
      if (!f) break;
      f.mvs = f.mvs || [];
      f.mvs.push({ from: '', to: '' });
      rf();
      break;
    }
    case 'delFormMv': {
      const f = (FO.forms || [])[+b.dataset.k];
      if (!f) break;
      (f.mvs || []).splice(+b.dataset.x, 1);
      rf();
      break;
    }
    case 'pickFormMv': {
      const f = (FO.forms || [])[+b.dataset.k];
      const x = f && (f.mvs || [])[+b.dataset.x];
      if (!x) break;
      openPicker('moves', {
        title: '폼일 때 기술',
        hideOldOnly: !(P && isOld(P)),
        onPick: n => {
          x.to = n;
          rf();
        }
      });
      break;
    }
    case 'fxForm': {
      e.stopPropagation();
      const f = (FO.forms || [])[+b.dataset.k];
      const arr = f && (b.dataset.fk === 'e' ? f.exs : f.pots);
      const x = arr && arr[+b.dataset.x];
      if (!x || !x.name) break;
      if (!fxReady()) {
        toast('구문 편집기를 아직 불러오는 중입니다');
        break;
      }
      const K = OM_FX;
      const nm = FXK(x.name);
      const mon = { auto: {} };
      const r0 = b.dataset.fk === 'p' ? potRow(x.name) : null;
      const tx = x.eff || (r0 ? r0[2] : '');
      if (String(x.auto || '').trim()) mon.auto[nm] = { dsl: x.auto, ops: K.parse(x.auto).ops };
      else {
        try {
          const W = window.MKM_POTLINT;
          const fx = W && tx.trim() ? W.fixAll(tx) : '';
          const sg = fx ? W.suggest(fx) : null;
          const dsl = sg && (sg.lines || []).join('\n');
          if (dsl) {
            mon.auto[nm] = { dsl, ops: K.parse(dsl).ops };
            toast('추천 구문을 채워 두었습니다 — 저장해야 들어갑니다');
          }
        } catch (e2) {}
      } /* 추천기: 글에서 읽은 구문을 미리 채움 */
      OM_FX_UI.openEditor({
        mon,
        kind: 'pot',
        name: x.name,
        text: tx,
        save: auto => {
          if (auto && auto.dsl) x.auto = auto.dsl;
          else delete x.auto;
          save();
          rf();
          toast(auto ? '구문을 저장했습니다' : '구문을 지웠습니다');
        }
      });
      break;
    } /* 11-26 공유 폼 포텐셜 · 전용 구문 */
    case 'pickFormPot': {
      const f = (FO.forms || [])[+b.dataset.k];
      const x = f && f.pots[+b.dataset.x];
      if (!x) break;
      openPicker('pots', {
        onPick: n => {
          x.name = n;
          x.eff = '';
          rf();
        }
      });
      break;
    }
    case 'pickFormAbil': {
      const f = (FO.forms || [])[+b.dataset.k];
      if (!f) break;
      openPicker('abil', {
        hideOldOnly: !(P && isOld(P)),
        onPick: n => {
          f.ability = n;
          rf();
        }
      });
      break;
    }
    case 'addOld':
      openOldFill(T, null);
      break;
    case 'copy':
      copyStr(copyText(T, P));
      break;
    case 'pcard':
      e.stopPropagation();
      openPokeCard(T, P);
      break;
    case 'fview': {
      if (!P) break;
      const n = +k;
      if (n < 0 || FV[P.id] === n) delete FV[P.id];
      else FV[P.id] = n;
      refreshTrainer(T);
      break;
    }
    case 'sessT':
      copySession([T]);
      break;
    case 'impP':
      openImport(T);
      break;
    case 'impText':
      openImport(null);
      break;
    case 'pickAbil':
      openPicker('abil', {
        hideOldOnly: !isOld(P),
        chosen: () => new Set([P.ability]),
        onPick: n => {
          P.ability = n;
          rf();
        }
      });
      break;
    case 'newAbil':
      if (!ME.gm) break;
      openEdit('abil', -1, {
        preset: { 1: P.ability },
        onSaved: n => {
          P.ability = n;
          rf();
        }
      });
      break;
    case 'pickItem':
      openPicker('items', {
        onPick: n => {
          P.item = n;
          if (P.itemOwn && P.itemOwn.name === n) delete P.itemOwn;
          rf();
        },
        onOrig: q =>
          openOwnItem(P, q, () => {
            closeModal();
            rf();
          })
      });
      break;
    case 'ownItem':
      openOwnItem(P, P.item, rf);
      break;
    case 'addItemX':
      P.items2 = P.items2 || [];
      if (P.items2.length < 2) {
        P.items2.push({ item: '' });
        rf();
      }
      break;
    case 'delItemX': {
      const x = (P.items2 || [])[+k];
      if (!x) break;
      if (x.item && !(await ask(`소지품 ${+k + 2}번 칸(「${esc(x.item)}」)을 지울까요?`, '지우기'))) break;
      P.items2.splice(+k, 1);
      rf();
      break;
    }
    case 'pickItemX': {
      const x = (P.items2 || [])[+k];
      if (!x) break;
      openPicker('items', {
        onPick: n => {
          x.item = n;
          delete x.itemOwn;
          rf();
        },
        onOrig: q =>
          openOwnItem(x, q, () => {
            closeModal();
            rf();
          })
      });
      break;
    }
    case 'ownItemX': {
      const x = (P.items2 || [])[+k];
      if (x) openOwnItem(x, x.item, rf);
      break;
    }
    case 'pickMove':
      openPicker('moves', {
        title: '기술 검색·추가',
        multi: true,
        hideOldOnly: !isOld(P),
        chosen: () => new Set(P.moves.map(m => m.name)),
        onPick: n => {
          const m = { name: n, half: false };
          P.moves.push(m);
          if (isBigMv(T, P, m)) toast(`「${n}」 소켓 ${moveSock(P, m)} · ${bigMvRule(T)} · 경고만 띄우고 넣었습니다`);
          else if (followWide(P)) toast(followWideTxt(followWide(P)));
          rf();
        },
        onRemove: n => {
          P.moves = P.moves.filter(m => m.name !== n);
          rf();
        }
      });
      break;
    case 'mvDel':
      P.moves.splice(+k, 1);
      rf();
      break;
    case 'mvOv':
      openMvOv(T, P, k, rf);
      break; /* 11-08 포켓몬별 기술 덮어쓰기 */
    case 'mvEdit':
      if (!ME.gm) break;
      {
        const n = b.dataset.name;
        const ix = S.db.moves.findIndex(r => r[2] === n);
        if (ix >= 0) openEdit('moves', ix, { onSaved: () => renderChar() });
        break;
      }
    case 'editPot':
      if (e.target.closest('[data-act="potDel"]')) break;
      openPotEditor(T, P, k === 'excl' ? 'excl' : String(k)[0] === 'x' ? { ex: +String(k).slice(1) } : +k);
      break;
    case 'addEx':
      P.exclX = P.exclX || [];
      P.exclX.push({ name: '', eff: '' });
      save();
      refreshTrainer(T);
      openPotEditor(T, P, { ex: P.exclX.length - 1 });
      break;
    case 'addPot': {
      const ix = P.pots.findIndex(n => !n);
      if (ix >= 0) openPotEditor(T, P, ix);
      break;
    }
    case 'potDel':
      e.stopPropagation();
      if (String(k)[0] === 'x') {
        const [gone] = P.exclX.splice(+String(k).slice(1), 1);
        autoForget(P, gone && gone.name);
        rf();
        break;
      }
      {
        const x = +k;
        const was = P.pots[x];
        P.pots[x] = '';
        P.potEff[x] = '';
        P.potKind[x] = '';
        autoForget(P, was);
        rf();
      }
      break;
  }
});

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

/* ── 조각 13_drag_import.js — 드래그 정렬 · 올드 타입 · 텍스트 불러오기 ── */
/* ---------- 드래그 정렬 (기술·포텐셜·포켓몬) ---------- */
let drag = null,
  dragEnd = 0;
const NOGRAB = 'button,input,select,textarea,label,a,[contenteditable]';
document.addEventListener('pointerdown', e => {
  if (e.button > 0 || drag) return;
  const g = e.target.closest('[data-grab]');
  if (!g || e.target.closest(NOGRAB)) return;
  const item = g.closest('[data-si]'),
    list = item && item.parentElement;
  if (!list || list.dataset.sort == null) return;
  drag = { item, list, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType !== 'mouse' };
  if (e.pointerType === 'mouse') e.preventDefault();
  else
    drag.timer = setTimeout(() => {
      if (drag && !drag.on) startDrag();
    }, 350);
});
function startDrag() {
  drag.on = true;
  drag.item.classList.add('dragging');
  MKROOT().classList.add('drag-on');
  if (navigator.vibrate)
    try {
      navigator.vibrate(15);
    } catch (_) {}
}
document.addEventListener(
  'pointermove',
  e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      const d = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      if (drag.touch) {
        if (d > 8) {
          clearTimeout(drag.timer);
          drag = null;
        }
        return;
      }
      if (d < 6) return;
      startDrag();
    }
    e.preventDefault();
    if (drag.list.dataset.sort === 'trainers' && S.folders.length) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const fh = el && el.closest('[data-fdrop]');
      $$('.tfh.over').forEach(x => {
        if (x !== fh) x.classList.remove('over');
      });
      if (fh) {
        fh.classList.add('over');
        drag.fdrop = fh.dataset.fdrop;
        if (e.clientY < 70) MKROOT().scrollBy(0, -16);
        else if (e.clientY > innerHeight - 70) MKROOT().scrollBy(0, 16);
        return;
      }
      drag.fdrop = null;
      const ol = el && el.closest('[data-sort="trainers"]');
      if (ol && ol !== drag.list) {
        ol.appendChild(drag.item);
        drag.list = ol;
      }
    }
    /* 10-24 망령: 폴더를 다른 폴더 카드 가운데에 놓으면 그 안으로 (가장자리면 순서만 바꾼다). 「폴더 없음」 카드에 놓으면 맨 위로 꺼낸다 */
    if (drag.list.dataset.sort === 'folders') {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const fh = el && el.closest('.tfh[data-fdrop]');
      const me = S.folders[+drag.item.dataset.si];
      let ok = null;
      if (fh && me && !drag.item.contains(fh)) {
        const k = fh.dataset.fdrop;
        const r = fh.getBoundingClientRect();
        const mx = r.width * 0.2,
          my = Math.min(r.height * 0.25, 40);
        const mid = e.clientX > r.left + mx && e.clientX < r.right - mx && e.clientY > r.top + my && e.clientY < r.bottom - my;
        if (k === '_none' ? mid && !!fPar(me) : mid && k !== me.id && !fDesc(me.id).includes(k) && fPar(me) !== k) ok = k;
      }
      $$('.tfh.over,.tfh.nest').forEach(x => {
        if (!ok || x !== fh) x.classList.remove('over', 'nest');
      });
      drag.fdrop = ok;
      if (ok) {
        fh.classList.add('over', 'nest');
        if (e.clientY < 70) MKROOT().scrollBy(0, -16);
        else if (e.clientY > innerHeight - 70) MKROOT().scrollBy(0, 16);
        return;
      }
    }
    const { item, list } = drag;
    const sibs = [...list.children].filter(x => x !== item && x.dataset.si != null);
    let before = null;
    for (const x of sibs) {
      const r = x.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        before = x;
        break;
      }
    }
    if (before) {
      if (item.nextElementSibling !== before) list.insertBefore(item, before);
    } else {
      const last = sibs[sibs.length - 1];
      if (last && last.nextElementSibling !== item) last.after(item);
    }
    if (e.clientY < 70) MKROOT().scrollBy(0, -16);
    else if (e.clientY > innerHeight - 70) MKROOT().scrollBy(0, 16);
  },
  { passive: false }
);
document.addEventListener(
  'touchmove',
  e => {
    if (drag && drag.on) e.preventDefault();
  },
  { passive: false }
);
document.addEventListener('contextmenu', e => {
  if (drag && drag.touch) e.preventDefault();
});
function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;
  clearTimeout(d.timer);
  if (!d.on) return;
  d.item.classList.remove('dragging');
  MKROOT().classList.remove('drag-on');
  dragEnd = Date.now();
  $$('.tfh.over,.tfh.nest').forEach(x => x.classList.remove('over', 'nest'));
  if (d.list.dataset.sort === 'folders' && d.fdrop != null) {
    const f = S.folders[+d.item.dataset.si];
    if (f) {
      const k = d.fdrop === '_none' ? '' : d.fdrop;
      if (k) f.parent = k;
      else delete f.parent;
      S.ui.fclosed = S.ui.fclosed || {};
      if (k) delete S.ui.fclosed[k];
      save();
      renderChar();
      const p = fById(k);
      toast(`「${f.name || '폴더'}」 → ${p ? fPath(p) + ' 안으로' : '맨 위로'}`);
    }
    return;
  }
  if (d.list.dataset.sort === 'trainers' && S.folders.length) {
    moveTrainersFromDom(d);
    return;
  }
  const order = [...d.list.children].filter(x => x.dataset.si != null).map(x => +x.dataset.si);
  if (order.every((v, i) => !i || order[i - 1] < v)) return;
  applySort(d.list, order);
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
/* 폴더가 있을 때: 화면에 보이는 순서·소속대로 트레이너 목록을 다시 짠다 (접힌 폴더의 트레이너는 그대로 유지) */
/* 10-26 망령: 줄의 번호(data-si)가 아니라 id(section#tr-<id>)로 찾는다 — 공유 저장소에서 트레이너가 끼어들어 번호가 밀리면 엉뚱한 트레이너의 폴더가 바뀌던 사고를 막는다 */
const trOfRow = x => {
  const id = x && x.id && x.id.startsWith('tr-') ? x.id.slice(3) : null;
  return (id && S.trainers.find(t => t.id === id)) || (x && x.dataset.si != null ? S.trainers[+x.dataset.si] : null);
};
function moveTrainersFromDom(d) {
  const moved = trOfRow(d.item);
  if (d.fdrop != null) {
    if (moved) {
      moved.folder = d.fdrop === '_none' ? '' : d.fdrop;
      S.trainers = S.trainers.filter(t => t !== moved).concat([moved]);
      S.ui.fclosed = S.ui.fclosed || {};
      const f = S.folders.find(x => x.id === moved.folder);
      toast(`「${moved.name}」 → ${f ? f.name : '폴더 없음'}`);
    }
    save();
    renderChar();
    return;
  }
  const seen = new Set(),
    order = [];
  /* 11-08 22:15 망령 「종종 트레이너가 폴더 이동이 된다」: 예전엔 끌어서 놓을 때마다 화면의 모든 줄을 돌며 「보이는 칸의 폴더」를 모든 트레이너에게 다시 적었다 → 폴더 문서가 아직 안 왔거나(공유 저장소 순서) 지워진 폴더의 트레이너는 「폴더 없음」 칸에 그려져 있다가, 다른 트레이너 하나를 옮기기만 해도 폴더가 비워졌다.
    이제 폴더는 끌어서 옮긴 그 트레이너만 바꾸고, 나머지는 순서만 맞춘다 */
  $$('#trs [data-sort="trainers"]').forEach(l => {
    const fid = l.dataset.fid || '';
    [...l.children].forEach(x => {
      if (x.dataset.si == null) return;
      const t = trOfRow(x);
      if (t && !seen.has(t)) {
        seen.add(t);
        if (t === moved && tFolder(t) !== fid) {
          t.folder = fid;
          const f = S.folders.find(q => q.id === fid);
          toast(`「${t.name}」 → ${f ? f.name : '폴더 없음'}`);
        }
        order.push(t);
      }
    });
  });
  S.trainers.forEach(t => {
    if (!seen.has(t)) order.push(t);
  });
  S.trainers = order;
  save();
  renderChar();
}
function applySort(list, order) {
  const re = a => order.map(i => a[i]);
  const kind = list.dataset.sort;
  if (kind === 'trainers') {
    /* 10-26 점검: 안 보이는(남의 비공개) 트레이너가 정렬에서 빠져 지워지던 것 */ const picked = order.map(i => S.trainers[i]).filter(Boolean);
    const rest = S.trainers.filter(t => !picked.includes(t));
    S.trainers = picked.concat(rest);
    save();
    renderChar();
    return;
  }
  if (kind === 'folders') {
    const slots = [...order].sort((a, b) => a - b);
    const nf = S.folders.slice();
    slots.forEach((p, k) => {
      nf[p] = S.folders[order[k]];
    });
    S.folders = nf;
    save();
    renderChar();
    return;
  }
  /* 10-24: 하위 폴더 줄은 그 폴더들 자리끼리만 */ const T = S.trainers[+list.dataset.i];
  if (!T) return;
  if (kind === 'poke') T.pokemon = re(T.pokemon);
  else {
    const P = T.pokemon[+list.dataset.j];
    if (!P) return;
    if (kind === 'moves') P.moves = re(P.moves);
    else if (kind === 'pots') {
      const full = [...order, ...P.pots.map((_, i) => i).filter(i => !order.includes(i))];
      for (const a of ['pots', 'potEff', 'potKind']) P[a] = full.map(i => P[a][i]);
      for (const f of P.forms || [])
        for (const x of (f && f.pots) || []) {
          const ni = full.indexOf(+x.slot);
          if (ni >= 0) x.slot = ni;
        } /* 11-14 폼의 포텐셜 교체 칸도 따라 옮긴다 */
    }
  }
  save();
  refreshTrainer(T);
}

/* ---------- 올드 타입 일람 자동 입력 ---------- */
const REGF = ['알로라', '가라르', '히스이', '팔데아'];
function oldKind(r) {
  if (r[10] === 'O') return '메가진화';
  if (REGF.some(x => String(r[1]).startsWith(x + ' '))) return '리전 폼';
  return '올드 타입';
}
function abilName(a) {
  if (!a || a === '-') return '';
  if (idx.abil.has(a)) return a;
  const n = a.replace(/\s/g, '');
  for (const k of idx.abil.keys()) if (k.replace(/\s/g, '') === n) return k;
  return a;
}
function applyOld(p, r, ab, setKind) {
  p.pride = '';
  p.name = r[1];
  p.t1 = r[3] || '-';
  p.t2 = r[4] || '-';
  p.t3 = '-';
  p.ability = ab;
  p.egg1 = r[8] || '-';
  p.egg2 = r[9] || '-';
  p.base = r.slice(11, 17).map(v => String(v ?? ''));
  if (setKind) {
    let i = potIdx(p, '분류', 1);
    if (i < 0) i = !p.pots[1] ? 1 : p.pots.findIndex(x => !x);
    if (i >= 0) {
      p.pots[i] = oldKind(r);
      p.potEff[i] = '';
      p.potKind[i] = '';
    }
  }
}
function openOldFill(T, P) {
  openPicker('old', {
    title: '올드 타입 일람에서 포켓몬 선택',
    onPick: n => {
      const r = idx.old.get(n);
      if (r) setTimeout(() => openOldConfirm(T, P, r), 0);
    }
  });
}
function openOldConfirm(T, P, r) {
  const abs = [
    [r[5], '특성1'],
    [r[6], '특성2'],
    [r[7], '숨겨진 특성']
  ].filter(([a]) => a && a !== '-');
  const k = oldKind(r);
  const tot = r.slice(11, 17).reduce((a, b) => a + (+b || 0), 0);
  const l =
    openModal(`<div class="mhead"><h2>「${esc(r[1])}」 자동 입력</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><div class="row">${tchip(r[3])}${tchip(r[4])}<span class="small muted">${esc(r[0])} · ${esc(r[2])} · 알그룹 ${esc(r[8])}${r[9] && r[9] !== '-' ? ' / ' + esc(r[9]) : ''}</span></div>
 <div class="small num">${STATS.map((s, i) => esc(s) + ' <b>' + esc(r[11 + i]) + '</b>').join(' · ')} · 합 <b>${tot}</b></div>
 <b class="small">특성 선택</b><div class="olab">${
   abs
     .map(([a, lab], i) => {
       const n = abilName(a);
       const ar = idx.abil.get(n);
       return `<label class="oab"><input type="radio" name="oab" value="${esc(n)}" ${i === 0 ? 'checked' : ''}><span><b>${esc(n)}</b> <span class="kindb">${lab}</span>${ar ? '' : ' <span class="warn small">DB에 없음</span>'}<br><span class="small muted">${ar ? rich(ar[2]) : ''}</span></span></label>`;
     })
     .join('') || '<span class="small muted">특성 정보가 없습니다.</span>'
 }</div>
 <label class="row small"><input type="checkbox" id="ok-kind" ${!P || !classOf(P) || OLDK.includes(classOf(P)) ? 'checked' : ''}>포텐셜 #2(분류)를 『${esc(k)}』로 지정</label>
 ${P && P.name ? '<p class="small muted" style="margin:0">이름·타입·특성·알그룹·종족치를 덮어씁니다. 기술·다른 포텐셜·이미지는 그대로 둡니다.</p>' : ''}</div>
 <div class="mfoot"><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-ok autofocus>${P ? '입력' : '새 시트로 추가'}</button></div>`);
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (!e.target.closest('[data-ok]')) return;
    const ab = ($('input[name=oab]:checked', l) || {}).value || '';
    let p = P;
    if (!p) {
      p = newPoke();
      applySheetTpl(T, p);
      T.pokemon.push(p);
    }
    applyOld(p, r, ab, $('#ok-kind', l).checked);
    p.open = true;
    p.tab = 'base';
    T.open = true;
    save();
    closeModal();
    refreshTrainer(T);
    toast(`「${r[1]}」 데이터를 입력했습니다`);
  });
}

/* ---------- 텍스트 불러오기 ---------- */
function openImport(T) {
  const l = openModal(`<div class="mhead"><h2>복사용 텍스트 불러오기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody"><p class="small muted" style="margin:0">시트의 「복사용 텍스트」를 붙여넣으세요. 한 줄에 하나씩 여러 체를 한 번에 넣을 수 있습니다. DB에 없는 기술은 텍스트 안의 데이터로 오리지널 기술이 자동 등록됩니다.</p>
 ${T ? '' : `<label class="lbl" for="imp-t">넣을 트레이너<select id="imp-t">${S.trainers.map((t, i) => `<option value="${i}">${esc(t.name)}</option>`).join('')}<option value="new">새 트레이너 만들기</option></select></label>`}
 <textarea id="imp-txt" rows="8" placeholder="싱잉 플로라;105;풀;독;-;-;음절초;…#" autofocus></textarea><div class="small" id="imp-info"></div></div>
 <div class="mfoot"><button class="btn" data-ex>예시 텍스트 넣기</button><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-go>불러오기</button></div>`);
  const ta = $('#imp-txt', l);
  const info = () => {
    const n = splitCopies(ta.value).length;
    $('#imp-info', l).innerHTML = n ? `<span class="okc">포켓몬 ${n}체 인식</span>` : '<span class="muted">인식된 텍스트가 없습니다</span>';
  };
  ta.addEventListener('input', info);
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-ex]')) {
      ta.value = EXAMPLE;
      info();
      return;
    }
    if (e.target.closest('[data-go]')) {
      const list = splitCopies(ta.value);
      if (!list.length) return toast('복사용 텍스트를 찾지 못했습니다');
      let tr = T;
      if (!tr) {
        const v = $('#imp-t', l).value;
        if (v === 'new') {
          tr = newTrainer();
          S.trainers.push(tr);
        } else tr = S.trainers[+v];
      }
      list.forEach(s => {
        const p = parseCopy(s, tr);
        tr.pokemon.push(p);
      });
      tr.open = true;
      save();
      closeModal();
      renderChar();
      toast(`${list.length}체를 불러왔습니다`);
    }
  });
}
function splitCopies(txt) {
  return String(txt)
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(isCopyText);
}

/* ── 조각 14_render_db.js — 렌더: DB 관리 · 맵툴 연동 ── */
/* ---------- 렌더: DB 관리 ---------- */
const dbs = {
  k: 'moves',
  q: '',
  type: '',
  cat: '',
  kind: '',
  mine: false,
  lim: 150,
  f: {},
  pmin: '',
  pmax: '',
  fopen: false,
  src: '',
  fold: {}
}; /* src · fold: 카드 DB 출처 거르기 · 접힌 폴더 (11-01) */
/* 11-01 카드 출처: 비우면 「출처 없음」. 정렬은 공용 → 이름순 → 출처 없음 */
const cardSrc = r => String((r && r[11]) || '').trim();
const srcOrder = (a, b) => (a === '공용' ? -1 : b === '공용' ? 1 : !a ? 1 : !b ? -1 : a.localeCompare(b, 'ko'));
/* 11-01 망령 「카드 DB 는 출처(사용자 이름 혹은 공용)로 폴더링」: 출처별 폴더(접기 · 펼치기) + 출처 거르기 */
function cardResults() {
  const k = 'cards',
    D = DBS[k];
  const all = filterRows(k, dbs);
  const live = S.db.cards.filter(r => r[1] !== '');
  const srcs = [...new Set(live.map(cardSrc))].sort(srcOrder);
  const pick = dbs.src || '';
  const rows = pick === '' ? all : all.filter(r => cardSrc(r) === (pick === '(없음)' ? '' : pick));
  const groups = [...new Set(rows.map(cardSrc))].sort(srcOrder);
  const cell = (r, c) =>
    c === 6
      ? `<td style="width:44px">${cardImg(r[c]) ? `<img src="${esc(cardImg(r[c]))}" alt="" loading="lazy" style="width:36px;height:50px;object-fit:cover;border-radius:4px;display:block">` : `<span style="display:block;width:36px;height:50px;border-radius:4px;background:${cardCol(r[5])}"></span>`}</td>`
      : c === D.eff
        ? `<td class="ef"><div class="efc">${rich(r[c])}</div></td>`
        : c === D.key
          ? `<td class="b">${esc(r[c])}${S.custom[k].includes(r[c]) ? ' <span class="kindb">오리지널</span>' : ''}</td>`
          : c === 10
            ? `<td>${cardIcons(r[10]).length ? `<span class="mkdic" style="--dcc:${cardCol(r[5])}">${cardIcons(r[10]).map(esc).join(' · ')}</span>` : ''}</td>`
            : c === 11
              ? `<td class="small">${esc(cardSrc(r) || '—')}</td>`
              : `<td>${esc(r[c] ?? '')}</td>`;
  const nc = D.show.length;
  const cnt = x => live.filter(r => cardSrc(r) === (x === '(없음)' ? '' : x)).length;
  return `<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 6px"><span class="small muted">출처</span>${['', ...srcs.map(x => x || '(없음)')].map(x => `<button type="button" class="btn xs ${pick === x ? 'pri' : 'ghost'}" data-cardsrc="${esc(x)}">${x === '' ? '전체' : esc(x)} <span class="faint">${x === '' ? live.length : cnt(x)}</span></button>`).join('')}<span class="sp"></span><span class="small muted">${rows.length}건 · 폴더 이름을 누르면 접힌다 · 행을 누르면 수정 창</span></div>
 <div class="dbt"><table class="cardsrc"><tr>${D.show.map(c => `<th>${esc(D.cols[c])}</th>`).join('')}</tr>
 ${
   groups
     .map(g => {
       const gr = rows.filter(r => cardSrc(r) === g);
       const gk = g || '(없음)';
       const shut = !!dbs.fold[gk];
       return (
         `<tr class="csrch" data-cardfold="${esc(gk)}" style="cursor:pointer"><td colspan="${nc}">${shut ? '▸' : '▾'} 📁 <b>${esc(g || '출처 없음')}</b> <span class="faint">${gr.length}장</span></td></tr>` +
         (shut
           ? ''
           : gr
               .map(r => {
                 const i = S.db[k].indexOf(r);
                 return `<tr data-dbedit="${i}" tabindex="0" data-kbd style="cursor:pointer">${D.show.map(c => cell(r, c)).join('')}</tr>`;
               })
               .join(''))
       );
     })
     .join('') || `<tr><td colspan="${nc}" class="muted">카드가 없습니다</td></tr>`
 }
 </table></div>`;
}
/* 11-03 감우 (20번 검토 편의 6): DB 표 머리 누르면 그 칸으로 정렬 — 숫자가 많은 칸은 숫자로(빈 칸 · 「-」는 맨 뒤), 아니면 가나다 · 한 번 더 누르면 내림차순 · 세 번째엔 해제. 검색 순위(이름 일치 우선)보다 열 정렬이 우선 */
function dbSorted(k, rows) {
  const so = dbs.sort;
  if (!so || so.k !== k) return rows;
  const c = so.c;
  const nums = rows.map(r => {
    const v = String(r[c] ?? '').trim();
    if (v === '' || v === '-') return null;
    const n = numOf(v);
    return n.length ? n[0] : null;
  });
  const numeric = nums.filter(x => x != null).length >= Math.max(1, rows.length * 0.5);
  return rows
    .map((r, i) => [r, i])
    .sort((a, b) => {
      const va = a[0][c],
        vb = b[0][c];
      if (numeric) {
        const na = nums[a[1]],
          nb = nums[b[1]];
        if (na == null && nb == null) return a[1] - b[1];
        if (na == null) return 1;
        if (nb == null) return -1;
        return (na - nb) * so.d || a[1] - b[1];
      }
      const sa = String(va ?? ''),
        sb = String(vb ?? '');
      if (!sa && sb) return 1;
      if (sa && !sb) return -1;
      return KO.compare(sa, sb) * so.d || a[1] - b[1];
    })
    .map(x => x[0]);
}
/* 수정 창의 ‹ › 가 따라가는 순서 = 표에 보이는 순서 (카드 DB 는 출처 폴더 순, 접힌 폴더는 건너뜀) */
function dbNavKeys() {
  const k = dbs.k,
    D = DBS[k];
  if (k === 'cards') {
    const all = filterRows(k, dbs);
    const pick = dbs.src || '';
    const rows = pick === '' ? all : all.filter(r => cardSrc(r) === (pick === '(없음)' ? '' : pick));
    const groups = [...new Set(rows.map(cardSrc))].sort(srcOrder);
    return groups.flatMap(g => (dbs.fold[g || '(없음)'] ? [] : rows.filter(r => cardSrc(r) === g).map(r => r[D.key])));
  }
  return dbSorted(k, filterRows(k, dbs)).map(r => r[D.key]);
}
/* 11-03 망령 「DB 기술 · 특성 · 포텐셜 쪽에 구문 항목 맨 오른쪽 칸에」: 그 이름의 레디메이드 행(레디메이드 DB = 기본 + 제작기 수정)의 구문을 보여 준다.
   칸을 누르면 그 레디메이드 행 수정 창 · 없으면 새 레디메이드 행(이름 · 효과 글 채움). 구문 자체는 레디메이드 DB 한 곳에만 있다 */
const DB_FXK = { moves: n => ['기술 : ' + n], abil: n => ['특성 : ' + n, n], pots: n => [n] };
function dbFxRow(k, name) {
  const f = DB_FXK[k];
  if (!f || !name) return null;
  const rows = S.db.rm || [];
  for (const key of f(String(name).replace(/『|』/g, '').trim())) {
    const r = rows.find(x => x && x[0] === key);
    if (r) return r;
  }
  return null;
}
function dbFxCell(k, r) {
  const D = DBS[k];
  const name = r[D.key];
  if (!lazyOk('rm')) return `<td class="ef"><span class="faint">…</span></td>`;
  const x = dbFxRow(k, name);
  const key = x
    ? x[0]
    : DB_FXK[k](
        String(name || '')
          .replace(/『|』/g, '')
          .trim()
      )[0];
  let tip = x ? '눌러서 레디메이드 구문 고치기' : '구문 없음 — 눌러서 레디메이드 행 만들기';
  /* 기술은 레디메이드가 없으면 오레마스가 효과 글을 읽어 자동으로 돌린다(moveauto.js) — 그 결과를 흐리게 보여 준다 */
  let auto = '';
  if (!(x && String(x[2] || '').trim()) && k === 'moves' && window.OM_MOVEAUTO) {
    try {
      const MA = window.OM_MOVEAUTO;
      const a = MA.parse({ name: r[2], type: r[5], cat: r[6], range: r[9], tag: r[12] || r[1], eff: r[13] });
      const d = MA.auto(a) ? MA.describe(a) : '';
      const nn = (a.notes || []).length;
      if (d || nn) {
        auto = `<span class="muted">글에서 읽음 · </span>${esc(d || '자동 없음')}${nn ? ` <span class="kindb">손으로 ${nn}</span>` : ''}`;
        tip = '효과 글에서 자동으로 읽은 것 (레디메이드 없음) — 눌러서 레디메이드 구문으로 덮어쓰기';
      }
    } catch (e) {}
  }
  return `<td class="ef dbfx" data-rmgo="${esc(key)}" data-rmeff="${esc(r[D.eff] || '')}" title="${esc(tip)}"><div class="efc" style="white-space:pre-line;font-size:12px">${x && String(x[2] || '').trim() ? esc(x[2]) : auto || '<span class="faint">—</span>'}${x && x[3] === 'O' ? ' <span class="kindb">손으로</span>' : ''}</div></td>`;
}
function dbResults() {
  const k = dbs.k,
    D = DBS[k];
  if (k === 'cards') return cardResults();
  const rows = dbSorted(k, filterRows(k, dbs));
  const so = dbs.sort && dbs.sort.k === k ? dbs.sort : null;
  return `<p class="small muted" style="margin:0 0 6px">${rows.length}건${rows.length > dbs.lim ? ` · 앞 ${dbs.lim}건 표시` : ''} · 행을 누르면 수정 창이 열립니다${so ? ` · 「${esc(D.cols[so.c])}」 ${so.d > 0 ? '오름차순' : '내림차순'}` : ' · 표 머리를 누르면 정렬'}</p>
 <div class="dbt"><table><tr>${D.show.map(c => `<th class="dbth ${so && so.c === c ? 'on' : ''}" data-dbsort="${c}" title="${esc(D.cols[c])} 기준으로 정렬 (다시 누르면 내림차순 · 한 번 더 누르면 해제)" tabindex="0" data-kbd>${esc(D.cols[c])}${so && so.c === c ? `<i>${so.d > 0 ? '▲' : '▼'}</i>` : ''}</th>`).join('')}${DB_FXK[k] ? '<th title="그 이름의 레디메이드 자동화 구문 (레디메이드 DB) — 칸을 누르면 고친다">구문</th>' : ''}</tr>
 ${rows
   .slice(0, dbs.lim)
   .map(r => {
     const i = S.db[k].indexOf(r);
     return `<tr data-dbedit="${i}" tabindex="0" data-kbd style="cursor:pointer">${D.show
       .map(c =>
         c === D.eff
           ? `<td class="ef"><div class="efc">${rich(r[c])}</div></td>`
           : c === D.key
             ? `<td class="b">${k === 'items' ? itemIco(r[c]) : ''}${esc(r[c])}${k !== 'abil' && S.custom[k].includes(r[c]) ? ' <span class="kindb">오리지널</span>' : ''}${k === 'moves' && mvOldOnly(r) ? ' <span class="kindb">올드 전용</span>' : ''}</td>`
             : k === 'abil' && c === 5
               ? `<td>${abKindChip(r)}</td>`
               : k === 'cards' && c === 6
                 ? `<td style="width:44px">${cardImg(r[c]) ? `<img src="${esc(cardImg(r[c]))}" alt="" loading="lazy" style="width:36px;height:50px;object-fit:cover;border-radius:4px;display:block">` : `<span style="display:block;width:36px;height:50px;border-radius:4px;background:${cardCol(r[5])}"></span>`}</td>`
                 : k === 'st' && c === 12
                   ? `<td style="width:40px">${r[c] ? `<img src="${esc(stIcon(r[c]))}" alt="" loading="lazy" style="width:32px;height:32px;object-fit:contain;display:block">` : ''}</td>`
                   : k === 'rm' && c === 4
                     ? `<td style="white-space:nowrap">${(() => {
                         const v = String(r[4] == null ? '' : r[4]).trim();
                         if (v !== '' && +v > 0) return `<b>${esc(v)}%</b>`;
                         const F = window.OM_FX;
                         if (!F || !F.rmChance) return '<span class="faint">—</span>';
                         let t = r[1] || '';
                         if (!t && F.effOf) {
                           const mm = String(r[0] || '').match(/^(특성|소지품)\s*:\s*(.+)$/);
                           t = mm ? F.effOf(mm[1] === '특성' ? 'trait' : 'item', mm[2]) : F.effOf('trait', r[0]) || '';
                         }
                         const d = F.rmChance({ text: t });
                         return d ? `<span class="muted" title="효과 글에서 읽은 확률">글 ${d}%</span>` : '<span class="faint">—</span>';
                       })()}</td>`
                     : k === 'items' && c === 7
                       ? `<td class="ef"><div class="efc" style="white-space:pre-line;font-size:12px">${r[c] ? esc(r[c]) : '<span class="faint">—</span>'}</div></td>`
                       : (k === 'moves' && c === 5) || (k === 'old' && (c === 3 || c === 4))
                         ? `<td>${tchip(r[c])}</td>`
                         : `<td>${esc(r[c])}</td>`
       )
       .join('')}${DB_FXK[k] ? dbFxCell(k, r) : ''}</tr>`;
   })
   .join('')}</table>
 ${rows.length > dbs.lim ? `<div style="padding:8px"><button class="btn" data-dbmore>더 보기</button></div>` : ''}</div>`;
}
function renderDB() {
  const k = dbs.k;
  const head = `<div class="intro"><h1>DB 관리</h1><p>기술·특성·소지품·포텐셜·올드 타입·포인트·레디메이드·상태 변화 DB를 검색하고 추가·수정·삭제합니다. 바뀐 내용은 캐릭터 시트의 검색 창과 계산, 맵툴 토큰 갱신에 바로 반영됩니다.</p></div>
 <div class="subtabs">${Object.entries(DBS)
   .map(
     ([kk, d]) =>
       `<button data-dbk="${kk}" class="${kk === k ? 'on' : ''}">${d.t} DB<span class="c">${(kk === 'rm' || kk === 'st') && !lazyOk(kk) ? (FXST === 'fail' ? '!' : '…') : S.db[kk].length}</span></button>`
   )
   .join('')}<button data-dbk="mt" class="${k === 'mt' ? 'on' : ''}">맵툴 DB 갱신</button></div>`;
  if (k === 'mt') {
    dbs.ex = mtStrings();
    $('#v-db').innerHTML = head + mtPanel();
    return;
  }
  const D = DBS[k];
  $('#v-db').innerHTML =
    head +
    `
 ${k === 'rm' && !rmLoaded() ? `<div class="panel row" style="margin-bottom:10px"><span class="small ${FXST === 'fail' ? 'warn' : 'muted'}" style="flex:1;min-width:200px">${FXST === 'fail' ? '레디메이드 기본 행(자동화 스크립트 js/fx/)을 불러오지 못했습니다. 아래에는 이 DB에서 직접 추가한 행만 보입니다.' : '레디메이드 기본 행을 불러오는 중입니다…'}</span>${FXST === 'fail' ? '<button class="btn sm" data-fxretry>다시 불러오기</button>' : ''}</div>` : ''}
 ${k === 'st' ? `<div class="panel row" style="margin-bottom:10px;gap:6px;flex-wrap:wrap"><span class="small muted" style="flex:1;min-width:220px">${stLoaded() ? '오레마스는 배틀 화면 DB 창의 「제작기 새로고침」으로 고친 상태를 가져갑니다. 맵툴 「상태 변화 DB」의 「백업 · 불러오기」 JSON 과 같은 꼴이에요.' : FXST === 'fail' ? '<span class="warn">상태 변화 기본 표(js/fx/states.js)를 불러오지 못했습니다.</span>' : '상태 변화 기본 표를 불러오는 중입니다…'}</span><button class="btn sm" data-dbact="stimp">맵툴 JSON 불러오기</button><button class="btn sm" data-dbact="stexp">JSON 내보내기</button></div>` : ''}
 ${k === 'abil' || k === 'items' || k === 'old' || k === 'moves' ? `<div class="panel row" style="margin-bottom:10px"><span class="small muted" style="flex:1;min-width:200px">이 DB는 맵툴 라이브러리 토큰(${k === 'abil' ? 'Lib:traits_multiple · Lib:pokemon' : k === 'items' ? 'Lib:item' : k === 'moves' ? 'Lib:skill · 기술 목록 문자열' : 'Lib:pokemon 「list_oldtype」'})과 연동됩니다. 고친 뒤 「맵툴 DB 갱신」에서 토큰을 새로 받으세요.</span><button class="btn sm" data-dbk="mt">맵툴 DB 갱신 열기</button></div>` : ''}
 ${orphPanel(k)}
 <div class="row dbbar"><input id="dbq" type="search" enterkeyhint="search" placeholder="${D.t} 검색" value="${esc(dbs.q)}" style="flex:1 1 220px"><button type="button" class="btn ftog" data-dbftog aria-expanded="${dbs.fopen}">필터<b class="fn">${fCount(k, dbs) ? ' ' + fCount(k, dbs) : ''}</b></button><button class="btn pri" data-dbact="add">+ 새 항목</button></div>
 <div class="row xfrow fwrap ${dbs.fopen ? 'on' : ''}" style="margin-bottom:8px">
  ${k === 'moves' ? `<select id="dbtype"><option value="">모든 타입</option>${S.db.types.map(t => `<option ${dbs.type === t[0] ? 'selected' : ''}>${esc(t[0])}</option>`).join('')}</select><select id="dbcat"><option value="">모든 분류</option>${['물리', '특수', '변화'].map(c => `<option ${dbs.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select>` : ''}
  ${k === 'pots' ? xfHTML(k, dbs) + kindSelect(k, dbs, 'id="dbkind"') : k === 'items' || k === 'old' ? kindSelect(k, dbs, 'id="dbkind"') + xfHTML(k, dbs) : xfHTML(k, dbs)}
  ${k === 'abil' ? '' : `<label class="row small"><input type="checkbox" id="dbmine" ${dbs.mine ? 'checked' : ''}>오리지널만 (${S.custom[k].length})</label>`}
  <span class="sp"></span><button class="btn" data-dbact="reset">원본으로 되돌리기</button></div>
 <div id="dbres">${dbResults()}</div>`;
}
function renderDBkeep() {
  keepFocus($('#v-db'), renderDB);
}
/* 10-27 망령: 기본 DB 새 판에서 이름이 바뀌었거나 빠져 붙을 행이 없는 수정. 지우지 않고 여기 모아 둔다 */
const orphOf = k => [...(SH.orph_ed || new Map())].filter(([, d]) => d && d.kind === k);
function orphPanel(k) {
  const L = orphOf(k);
  if (!L.length) return '';
  const D = DBS[k];
  return `<div class="panel" style="margin-bottom:10px;border-color:var(--warn)"><div class="small" style="margin-bottom:6px"><b class="warn">붙을 행이 없는 수정 ${L.length}개</b> <span class="muted">· 기본 DB 새 판에서 이름이 바뀌었거나 빠진 행입니다. 공유 DB 에 그대로 남아 있어요. 새 이름에 옮겨 붙이거나, 추가 행으로 살리거나, 버리세요.</span></div>
 ${L.map(
   ([id, d]) =>
     `<div class="row" style="gap:6px;flex-wrap:wrap;padding:4px 0;border-top:1px solid var(--line)"><b style="min-width:120px">${esc(d.key)}</b><span class="small muted" style="flex:1 1 200px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${
       D.eff >= 0
         ? esc(
             String(d.row[D.eff] || '')
               .replace(/\s+/g, ' ')
               .slice(0, 80)
           )
         : ''
     }</span><button class="btn sm" data-orph="move" data-id="${esc(id)}">옮겨 붙이기</button><button class="btn sm" data-orph="add" data-id="${esc(id)}">추가 행으로 살리기</button><button class="btn sm danger" data-orph="drop" data-id="${esc(id)}">버리기</button></div>`
 ).join('')}</div>`;
}
async function orphAct(act, id) {
  const d = SH.orph_ed && SH.orph_ed.get(id);
  if (!d) return;
  const k = d.kind,
    D = DBS[k];
  if (act === 'drop') {
    if (!(await ask(`「${esc(d.key)}」 수정을 버릴까요? 공유 DB 에서도 지워집니다.`, '버리기'))) return;
  } else if (act === 'add') {
    if (S.db[k].some(r => r[D.key] === d.key)) return toast('같은 이름 행이 이미 있습니다 · 「옮겨 붙이기」를 쓰세요');
    S.db[k].unshift(clone(d.row));
    if (d.custom && !S.custom[k].includes(d.key)) S.custom[k].push(d.key);
  } else if (act === 'move') {
    const n = ((await askText('옮겨 붙이기', `「${d.key}」 수정을 붙일 ${D.cols[D.key]} (지금 DB에 있는 이름)`, d.key)) || '').trim();
    if (!n) return;
    const i = S.db[k].findIndex(r => r[D.key] === n);
    if (i < 0) return toast(`「${n}」 이(가) ${D.t} DB에 없습니다`);
    if (!(await ask(`「${esc(n)}」 행을 「${esc(d.key)}」 수정 내용으로 바꿀까요? (이름은 「${esc(n)}」 그대로)`, '옮겨 붙이기', false))) return;
    const nr = clone(d.row);
    nr[D.key] = n;
    S.db[k][i] = nr;
    if (d.custom && !S.custom[k].includes(n)) S.custom[k].push(n);
  }
  SH.orph_ed.delete(id);
  SH.ed.delete(id);
  reindex();
  save(true);
  renderDB();
  toast(act === 'drop' ? '버렸습니다' : '반영했습니다');
}
$('#v-db').addEventListener('click', async e => {
  const t = e.target;
  const kb = t.closest('[data-dbk]');
  if (kb) {
    Object.assign(dbs, { k: kb.dataset.dbk, q: '', type: '', cat: '', kind: '', mine: false, lim: 150, f: {}, pmin: '', pmax: '', sort: null });
    renderDB();
    return;
  }
  {
    const cs = t.closest('[data-cardsrc]');
    if (cs) {
      dbs.src = cs.dataset.cardsrc;
      const r = $('#dbres');
      if (r) r.innerHTML = dbResults();
      return;
    }
    const cf = t.closest('[data-cardfold]');
    if (cf) {
      const g = cf.dataset.cardfold;
      dbs.fold[g] = !dbs.fold[g];
      const r = $('#dbres');
      if (r) r.innerHTML = dbResults();
      return;
    }
  } /* 11-01 카드 출처 폴더 */
  if (t.closest('[data-dbmore]')) {
    dbs.lim += 300;
    const r = $('#dbres');
    if (r) r.innerHTML = dbResults();
    return;
  }
  {
    const th = t.closest('[data-dbsort]');
    if (th) {
      const c = +th.dataset.dbsort;
      const so = dbs.sort && dbs.sort.k === dbs.k ? dbs.sort : null;
      dbs.sort = !so || so.c !== c ? { k: dbs.k, c, d: 1 } : so.d > 0 ? { k: dbs.k, c, d: -1 } : null;
      const r = $('#dbres');
      if (r) r.innerHTML = dbResults();
      return;
    }
  }
  const ft = t.closest('[data-dbftog]');
  if (ft) {
    dbs.fopen = !dbs.fopen;
    $('#v-db .fwrap').classList.toggle('on', dbs.fopen);
    ft.setAttribute('aria-expanded', dbs.fopen);
    return;
  }
  if (t.closest('[data-xfreset]')) {
    Object.assign(dbs, { f: {}, pmin: '', pmax: '', kind: '', type: '', cat: '', lim: 150 });
    renderDB();
    return;
  }
  const ce = t.closest('[data-copyex]');
  if (ce) {
    copyStr(dbs.ex[+ce.dataset.copyex][1]);
    return;
  }
  const rg = t.closest('[data-rmgo]');
  if (rg) {
    e.stopPropagation && e.stopPropagation();
    const key = rg.dataset.rmgo;
    const i = (S.db.rm || []).findIndex(x => x && x[0] === key);
    if (i >= 0) openEdit('rm', i);
    else openEdit('rm', -1, { preset: { 0: key, 1: rg.dataset.rmeff || '' } });
    return;
  }
  const ed = t.closest('[data-dbedit]');
  if (ed) {
    openEdit(dbs.k, +ed.dataset.dbedit, { nav: dbNavKeys });
    return;
  }
  const ob = t.closest('[data-orph]');
  if (ob) {
    orphAct(ob.dataset.orph, ob.dataset.id);
    return;
  }
  const mb = t.closest('[data-mt]');
  if (mb) {
    mb.dataset.mt === 'build' ? mtDownload(mb.dataset.k) : mtImport(mb.dataset.k);
    return;
  }
  const a = t.closest('[data-dbact]');
  if (!a) return;
  const k = dbs.k;
  if (a.dataset.dbact === 'add') openEdit(k, -1);
  if (a.dataset.dbact === 'stexp') {
    const o = stObjOf(S.db.st);
    const txt = JSON.stringify(o);
    try {
      await navigator.clipboard.writeText(txt);
    } catch (err) {}
    const u = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' }));
    const el = document.createElement('a');
    el.href = u;
    el.download = '상태변화DB.json';
    document.body.appendChild(el);
    el.click();
    el.remove();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
    toast(`상태 ${Object.keys(o.st).length}개를 내보냈습니다 (클립보드에도 복사)`);
    return;
  }
  if (a.dataset.dbact === 'stimp') {
    const l = openModal(
      `<div class="mhead"><h2>맵툴 상태 변화 DB 불러오기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mbody"><p class="small muted" style="margin:0 0 6px">맵툴 「상태 변화 DB」 창의 「백업 · 불러오기」에서 내보낸 JSON 을 붙여 넣거나 파일을 고르세요. 지금 표를 통째로 바꿉니다 (모두에게 공유).</p><input type="file" accept=".json,.txt,application/json" data-stf><textarea data-stt rows="10" placeholder='{"v":1,"groups":[…],"st":{…}}' style="width:100%;font-family:var(--mono,monospace);font-size:12px"></textarea><div class="small" data-stmsg></div></div>
  <div class="mfoot"><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" data-stgo>불러오기</button></div>`,
      { wide: true }
    );
    const ta = $('[data-stt]', l),
      msg = $('[data-stmsg]', l);
    const chk = () => {
      try {
        let o = JSON.parse(ta.value);
        if (o && o.db && o.db.st) o = o.db;
        if (!o || !o.st || typeof o.st !== 'object') throw new Error('st 칸이 없습니다');
        const n = Object.keys(o.st).length;
        const old = new Set(S.db.st.map(r => r[0]));
        const add = Object.keys(o.st).filter(k => !old.has(k)).length;
        const gone = [...old].filter(k => !o.st[k]).length;
        msg.innerHTML = `상태 ${n}개 · 새로 ${add}${gone ? ` · JSON 에 없는 ${gone}개는 그대로 둠` : ''}`;
        return o;
      } catch (err) {
        msg.innerHTML = ta.value.trim() ? `<span class="warn">읽지 못했습니다: ${esc(err.message)}</span>` : '';
        return null;
      }
    };
    ta.addEventListener('input', chk);
    $('[data-stf]', l).addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      ta.value = await f.text();
      chk();
    });
    l.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) return closeModal();
      if (!e.target.closest('[data-stgo]')) return;
      const o = chk();
      if (!o) return toast('JSON 을 확인해 주세요');
      const keep = S.db.st.filter(r => r[0] && !o.st[r[0]]);
      const icon = new Map(S.db.st.map(r => [r[0], r[12] || '']));
      S.db.st = stRowsOf(o)
        .map(r => {
          if (!r[12] && icon.get(r[0])) r[12] = icon.get(r[0]);
          return r;
        })
        .concat(keep);
      const base = new Set((DEF.st || []).map(r => r[0]));
      S.custom.st = S.db.st.map(r => r[0]).filter(k => !base.has(k));
      reindex();
      save(true);
      stApply();
      closeModal();
      renderDB();
      toast(`상태 변화 DB 를 불러왔습니다 (${S.db.st.length}개)`);
    });
    return;
  }
  if (
    a.dataset.dbact === 'reset' &&
    (await ask(
      `${DBS[k].t} DB를 원본 시트 값으로 되돌릴까요? 추가하거나 고친 내용(오리지널 ${S.custom[k].length}건 포함)이 사라집니다.<br><span class="small muted">되돌리기 전에 백업 파일을 먼저 내려받습니다</span>`,
      '되돌리기'
    ))
  ) {
    try {
      await impAutoBackup();
    } catch (e) {}
    S.db[k] = clone(DEF[k]);
    S.custom[k] = [];
    reindex();
    save(true);
    renderDB();
    toast('원본으로 되돌렸습니다');
  }
});
let dqT;
$('#v-db').addEventListener('input', e => {
  if (e.target.id === 'dbq') {
    clearTimeout(dqT);
    dqT = setTimeout(() => {
      dbs.q = e.target.value;
      dbs.lim = 150;
      const r = $('#dbres');
      if (r) r.innerHTML = dbResults();
    }, 220);
  } else if (e.target.dataset.pr) {
    clearTimeout(dqT);
    dqT = setTimeout(() => {
      dbs[e.target.dataset.pr] = e.target.value.trim();
      dbs.lim = 150;
      const r = $('#dbres');
      if (r) r.innerHTML = dbResults();
      const fb = $('[data-dbftog] .fn');
      if (fb) fb.textContent = fCount(dbs.k, dbs) ? ' ' + fCount(dbs.k, dbs) : '';
    }, 300);
  }
});
$('#v-db').addEventListener('change', e => {
  const id = e.target.id;
  if (e.target.dataset.xf) {
    dbs.f[e.target.dataset.xf] = e.target.value;
    if (e.target.dataset.xf === 'grp') dbs.kind = '';
    dbs.lim = 150;
    renderDBkeep();
    return;
  }
  if (e.target.dataset.pr) {
    if (dbs[e.target.dataset.pr] === e.target.value.trim()) return;
    dbs[e.target.dataset.pr] = e.target.value.trim();
    dbs.lim = 150;
    renderDBkeep();
    return;
  }
  if (e.target.dataset.mtfile) {
    const fs = [...e.target.files];
    e.target.value = '';
    (async () => {
      for (const f of fs) await mtLoad(f, e.target.dataset.mtfile);
    })();
    return;
  }
  if (e.target.dataset.mtopt) {
    const [kk, o] = e.target.dataset.mtopt.split('.');
    if (MT[kk]) {
      MT[kk].opt[o] = e.target.checked;
      renderDB();
    }
    return;
  }
  if (id === 'dbtype') dbs.type = e.target.value;
  else if (id === 'dbcat') dbs.cat = e.target.value;
  else if (id === 'dbkind') dbs.kind = e.target.value;
  else if (id === 'dbmine') dbs.mine = e.target.checked;
  else return;
  renderDBkeep();
});

/* ---------- 맵툴 연동 (Lib:traits_multiple · Lib:item · Lib:pokemon) ---------- */
const MT = { traits: null, item: null, pokemon: null, move: null };
const MT_INFO = {
  traits: { lib: 'Lib:traits_multiple', t: '특성 DB → 특성별 속성' },
  item: { lib: 'Lib:item', t: '소지품 DB → 소지품별 속성' },
  pokemon: { lib: 'Lib:pokemon', t: 'list_trait_name · list_trait_effect · list_oldtype' },
  move: { lib: 'Lib:skill', t: '기술 DB → 기술별 속성 · skill_meta · skill_info', re: /^lib:(moves?|skills?|waza|기술)$/i }
};
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const xun = s =>
  String(s).replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (m, a) =>
    a[0] === '#'
      ? String.fromCodePoint(a[1] === 'x' || a[1] === 'X' ? parseInt(a.slice(2), 16) : +a.slice(1))
      : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[a.toLowerCase()]
  );
const mtTxt = s =>
  String(s ?? '')
    .replace(/\r/g, '')
    .replace(/\\n|\n/g, '<br>');
const mtSemi = s => mtTxt(s).replace(/;/g, '；');
const mtProtected = k => /^[A-Za-z0-9_\-]/.test(k) || /list$/i.test(k) || k === 'entry_ment';
const mtGarbage = k => (/[,;]/.test(k) && k.length > 30) || /[<>]/.test(k);
const KO = new Intl.Collator('ko');
function mtTraitNames() {
  return [...new Set(S.db.abil.map(r => r[1]).filter(Boolean))].sort(KO.compare);
}
function oldNames() {
  return [...new Set(S.db.old.filter(r => r[1] && r[10] !== 'O').map(r => r[1]))];
}
function mvVal(r) {
  const g = i => String(r[i] ?? '').trim(),
    d = i => g(i) || '-';
  let pw = g(7),
    nt = g(16);
  if (pw && !/^-?\d+$/.test(pw)) {
    nt = '위력 ' + pw + (nt && nt !== '-' ? ' / ' + nt : '');
    pw = '0';
  }
  const t = g(5),
    en = !t || t === '-' ? '' : (typeInfo(t) || [])[3] || '';
  return mtTxt(
    [g(2), d(5), d(6), pw || '-', d(8), d(9), d(10), d(11), d(12), d(13), d(14), d(15), nt || '-', d(17), en, g(18) || 1, g(19) || 1].join(';')
  );
}
const pyJson = v =>
  Array.isArray(v)
    ? '[' + v.map(pyJson).join(', ') + ']'
    : v && typeof v === 'object'
      ? '{' +
        Object.entries(v)
          .map(([k, x]) => JSON.stringify(k) + ': ' + pyJson(x))
          .join(', ') +
        '}'
      : JSON.stringify(v);
function itemVal(r) {
  return (r[3] === 'O' ? '소모품/' : '') + mtSemi(r[4]) + ';' + mtSemi(r[5]) + ';' + mtSemi(r[6]) + ';';
}
function mtWant(kind) {
  const m = new Map();
  if (kind === 'traits')
    for (const r of S.db.abil) {
      if (r[1] && !m.has(r[1])) m.set(r[1], mtTxt(r[2]));
    }
  if (kind === 'item')
    for (const r of S.db.items) {
      if (r[1] && !m.has(r[1])) m.set(r[1], itemVal(r));
    }
  if (kind === 'move') {
    const meta = {};
    for (const r of S.db.moves) {
      if (r[2] && !m.has(r[2])) {
        m.set(r[2], mvVal(r));
        meta[r[2]] = [r[0], r[1], r[3], r[4]].map(x => String(x ?? ''));
      }
    }
    m.set('skill_meta', pyJson(meta));
    m.set('skill_info', pyJson({ src: '망켓몬 캐릭터 제작기', n: Object.keys(meta).length }));
  }
  if (kind === 'pokemon') {
    const n = mtTraitNames();
    m.set('list_trait_name', n.join(','));
    m.set('list_trait_effect', n.map(x => mtSemi(idx.abil.get(x)[2])).join(';'));
    m.set('list_oldtype', JSON.stringify(oldNames()));
  }
  return m;
}
function mtStrings() {
  const it = S.db.items.filter(r => r[1]);
  const w = mtWant('pokemon');
  return [
    ['특성 이름 목록 · Lib:pokemon list_trait_name', w.get('list_trait_name')],
    ['특성 효과 목록 · Lib:pokemon list_trait_effect', w.get('list_trait_effect')],
    ['소지품 이름 목록 (「;」 구분 · 소지품 DB 입력 매크로 이름 칸)', it.map(r => r[1]).join(';')],
    ['소지품 효과 목록 (「#」 구분 · 효과;소켓;비고;)', it.map(itemVal).join('#')],
    ['올드 타입 목록 · Lib:pokemon list_oldtype (메가진화 제외)', w.get('list_oldtype')],
    [
      '기술 목록 · Lib:skill 「데이터 입력」에 붙여넣기',
      [...new Map(S.db.moves.filter(r => r[2]).map(r => [r[2], r])).values()].map(mvVal).join('\n')
    ]
  ];
}
function mtParse(xml) {
  const a = xml.indexOf('<propertyMapCI>');
  if (a < 0) return null;
  const s0 = xml.indexOf('<store>', a),
    e = xml.indexOf('</store>', s0);
  if (s0 < 0 || e < 0) return null;
  const s = s0 + 7;
  const body = xml.slice(s, e);
  const re =
    /<entry>\s*<string>([^<]*)<\/string>\s*<net\.rptools\.CaseInsensitiveHashMap_-KeyValue>\s*<key>([^<]*)<\/key>(?:\s*<value class="string">([^<]*)<\/value>)?\s*<\/net\.rptools\.CaseInsensitiveHashMap_-KeyValue>\s*<\/entry>/g;
  const ents = [];
  let m;
  while ((m = re.exec(body))) ents.push({ a: m.index, b: re.lastIndex, str: m[1], key: xun(m[2]), val: m[3] == null ? null : xun(m[3]) });
  return { s, e, ents, ind: (body.match(/\n([ \t]*)<entry>/) || [0, '      '])[1] };
}
function mtEntry(ind, key, val, str) {
  const i2 = ind + '  ',
    i3 = ind + '    ';
  return `<entry>\n${i2}<string>${str != null ? str : xesc(key.toLowerCase())}</string>\n${i2}<net.rptools.CaseInsensitiveHashMap_-KeyValue>\n${i3}<key>${xesc(key)}</key>\n${i3}<value class="string">${xesc(val)}</value>\n${i2}</net.rptools.CaseInsensitiveHashMap_-KeyValue>\n${ind}</entry>`;
}
function mtCompare(kind) {
  const T = MT[kind],
    want = mtWant(kind);
  const byK = new Map();
  for (const en of T.p.ents) {
    const lk = en.key.toLowerCase();
    if (!byK.has(lk)) byK.set(lk, en);
  }
  const add = [],
    chg = [];
  let same = 0;
  for (const [k, v] of want) {
    const en = byK.get(k.toLowerCase());
    if (!en) add.push(k);
    else if (en.val !== v) chg.push(k);
    else same++;
  }
  const only = [],
    garbage = [];
  if (kind !== 'pokemon') {
    const wl = new Set([...want.keys()].map(k => k.toLowerCase()));
    for (const en of T.p.ents) {
      if (mtGarbage(en.key)) garbage.push(en.key);
      else if (!wl.has(en.key.toLowerCase()) && !mtProtected(en.key)) only.push(en.key);
    }
  }
  return { want, tok: T.p.ents.length, same, add, chg, only, garbage };
}
function mtBuildXml(kind) {
  const T = MT[kind],
    c = mtCompare(kind);
  const wl = new Map();
  for (const [k, v] of c.want) wl.set(k.toLowerCase(), v);
  const chg = new Set(c.chg.map(k => k.toLowerCase()));
  const del = new Set([...(T.opt.garbage ? c.garbage : []), ...(T.opt.delOnly ? c.only : [])]);
  const body = T.xml.slice(T.p.s, T.p.e);
  let out = '',
    last = 0;
  const done = new Set();
  for (const en of T.p.ents) {
    const gap = body.slice(last, en.a);
    last = en.b;
    const lk = en.key.toLowerCase();
    if (del.has(en.key)) {
      if (gap.trim()) out += gap;
      continue;
    }
    out += gap;
    if (chg.has(lk) && !done.has(lk)) {
      out += mtEntry(T.p.ind, en.key, wl.get(lk), en.str);
      done.add(lk);
    } else out += body.slice(en.a, en.b);
  }
  for (const k of c.add) out += '\n' + T.p.ind + mtEntry(T.p.ind, k, c.want.get(k));
  out += body.slice(last);
  return { xml: T.xml.slice(0, T.p.s) + out + T.xml.slice(T.p.e), c, del: del.size };
}
function loadJSZip() {
  return window.JSZip ? Promise.resolve(window.JSZip) : Promise.reject(new Error('nozip'));
}
async function mtLoad(file, hint) {
  let Z;
  try {
    Z = await loadJSZip();
  } catch (e) {
    return toast('압축 라이브러리를 불러오지 못했습니다');
  }
  try {
    const zip = await Z.loadAsync(await file.arrayBuffer());
    const path = Object.keys(zip.files).find(n => /(^|\/)content\.xml$/.test(n));
    if (!path) throw new Error('nocontent');
    const xml = await zip.file(path).async('string');
    mtSet(xml, { fileName: file.name, zip, path }, hint);
  } catch (e) {
    toast('rptok 파일을 읽지 못했습니다');
  }
}
function mtSet(xml, o, hint) {
  const name = xun((xml.match(/<name>([^<]*)<\/name>/) || [])[1] || '');
  const kind =
    Object.keys(MT_INFO).find(k => MT_INFO[k].lib.toLowerCase() === name.toLowerCase() || (MT_INFO[k].re && MT_INFO[k].re.test(name))) ||
    (MT_INFO[hint] ? hint : null);
  if (!kind) {
    toast(`「${name || o.fileName}」은(는) 연동하는 라이브러리 토큰이 아닙니다`);
    return null;
  }
  const p = mtParse(xml);
  if (!p) {
    toast('토큰 속성을 찾지 못했습니다');
    return null;
  }
  MT[kind] = Object.assign({ name, xml, p, opt: { garbage: true, delOnly: false } }, o);
  if (dbs.k === 'mt') renderDB();
  toast(`${MT_INFO[kind].lib} 토큰을 읽었습니다 · 속성 ${p.ents.length}개`);
  return kind;
}
function mtCard(kind) {
  const I = MT_INFO[kind],
    T = MT[kind];
  let body;
  if (!T)
    body = `<p class="small muted" style="margin:0">맵툴에서 「${I.lib}」 토큰을 오른쪽 클릭 → 「Save…」로 저장한 .rptok 파일을 올려 주세요.</p>`;
  else {
    const c = mtCompare(kind);
    const pk = kind === 'pokemon';
    body = `<div class="small"><b>${esc(T.fileName)}</b> <span class="muted">· ${esc(T.name)}</span></div>
  <div class="mtstat"><span>DB에서 만든 항목</span><b class="num">${c.want.size}</b><span>토큰 속성 수</span><b class="num">${c.tok}</b><span>내용 같음</span><b class="num">${c.same}</b><span>새로 추가</span><b class="num ${c.add.length ? 'okc' : ''}">${c.add.length}</b><span>내용 변경</span><b class="num ${c.chg.length ? 'okc' : ''}">${c.chg.length}</b>${pk ? '' : `<span>토큰에만 있음</span><b class="num">${c.only.length}</b><span>잘못 들어간 목록형 키</span><b class="num ${c.garbage.length ? 'warn' : ''}">${c.garbage.length}</b>`}</div>
  ${c.add.length || c.chg.length ? `<details><summary class="small">바뀌는 항목 ${c.add.length + c.chg.length}개 보기</summary><div class="small mtlist">${[...c.add.map(k => '＋ ' + k), ...c.chg.map(k => '～ ' + k)].slice(0, 400).map(esc).join('<br>')}</div></details>` : '<span class="small okc">DB와 토큰 내용이 같습니다.</span>'}
  ${
    pk
      ? ''
      : `${c.garbage.length ? `<label class="row small"><input type="checkbox" data-mtopt="${kind}.garbage" ${T.opt.garbage ? 'checked' : ''}>잘못 들어간 목록형 키 ${c.garbage.length}개 지우기</label>` : ''}
  ${c.only.length ? `<label class="row small"><input type="checkbox" data-mtopt="${kind}.delOnly" ${T.opt.delOnly ? 'checked' : ''}>DB에 없는 항목 ${c.only.length}개 지우기 <span class="faint">(영문·…List 같은 매크로용 키는 제외)</span></label><details><summary class="small">토큰에만 있는 항목</summary><div class="small mtlist">${c.only.map(esc).join(', ')}</div></details>` : ''}`
  }
  <div class="row"><button class="btn pri sm" data-mt="build" data-k="${kind}">갱신한 토큰 받기</button><button class="btn sm" data-mt="imp" data-k="${kind}" title="토큰에만 있는 항목을 이 제작기 DB로 가져옵니다">토큰 → DB 가져오기</button></div>`;
  }
  return `<div class="panel"><h3>${I.lib}</h3><span class="small muted" style="margin-top:-6px">${I.t}</span>${body}<div class="row"><label class="btn sm ${T ? 'ghost' : ''}" for="mtf-${kind}">${T ? '다른 파일 올리기' : '토큰 파일 올리기'}</label><input type="file" id="mtf-${kind}" data-mtfile="${kind}" accept=".rptok,.zip" hidden></div></div>`;
}
function mtPanel() {
  return `<div class="panel" style="margin-bottom:10px"><h3>맵툴 라이브러리 토큰 갱신<span class="sp"></span><label class="btn pri sm" for="mtf-all">토큰 파일 한꺼번에 올리기</label><input type="file" id="mtf-all" data-mtfile="auto" accept=".rptok,.zip" multiple hidden></h3>
 <p class="small muted" style="margin:0">맵툴에서 라이브러리 토큰을 .rptok으로 저장해 올리면, 이 제작기의 특성·소지품·올드 타입·기술 DB로 토큰 속성을 고친 새 토큰 파일을 만들어 줍니다. 토큰 이름(Lib:…)을 읽어 알맞은 칸에 자동으로 들어갑니다. 받은 파일을 맵툴 맵에 끌어다 놓고 예전 라이브러리 토큰을 지우면 갱신이 끝납니다. 매크로·이미지·다른 속성은 그대로 둡니다.</p></div>
 <div class="mtgrid">${Object.keys(MT_INFO).map(mtCard).join('')}</div>
 <div class="panel" style="margin-top:10px"><h3>문자열 직접 복사<span class="small muted" style="font-weight:400">토큰 파일 없이 맵툴의 DB 입력 매크로에 붙여넣을 때</span></h3><div class="exgrid">${dbs.ex.map(([l, v], n) => `<div><div class="row"><b class="small">${esc(l)}</b><span class="sp"></span><span class="small faint num">${v.length.toLocaleString()}자</span><button class="btn sm" data-copyex="${n}">복사</button></div><textarea readonly>${esc(v.length > 20000 ? v.slice(0, 20000) + ' …(복사 버튼을 쓰세요)' : v)}</textarea></div>`).join('')}</div></div>`;
}
async function saveBlob(name, blob, alt) {
  try {
    if (window.claude && claude.use) {
      const d = await claude.use('downloads');
      if (d) {
        try {
          await d.save({ filename: name, data: blob });
          return 'ok';
        } catch (e) {
          if (e && e.code === 'declined') return 'declined';
          if (!alt) throw e;
          await d.save({ filename: alt, data: blob });
          return 'alt';
        }
      }
    }
  } catch (e) {
    if (e && e.code === 'declined') return 'declined';
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'ok';
  } catch (e) {
    return 'fail';
  }
}
async function mtDownload(kind) {
  const T = MT[kind];
  if (!T) return;
  const { xml, c, del } = mtBuildXml(kind);
  if (!c.add.length && !c.chg.length && !del) return toast('바뀐 내용이 없습니다');
  if (!T.zip) return toast('압축 파일 정보가 없습니다');
  T.zip.file(T.path, xml);
  const blob = await T.zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/octet-stream' });
  const base = String(T.fileName || MT_INFO[kind].lib.replace(':', '_')).replace(/\.(rptok|zip)$/i, '');
  const r = await saveBlob(base + '.rptok', blob, base + '.rptok.zip');
  if (r === 'alt') toast('.rptok 저장이 막혀 .zip으로 받았습니다 · 끝의 .zip을 지우고 맵툴에 넣으세요');
  else if (r === 'ok') toast(`추가 ${c.add.length} · 변경 ${c.chg.length}${del ? ` · 삭제 ${del}` : ''} — 토큰을 만들었습니다`);
  else if (r === 'fail') toast('이 화면에서는 파일 저장을 할 수 없습니다');
}
async function mtImport(kind) {
  const T = MT[kind];
  if (!T) return;
  let rows = [],
    dk = kind === 'item' ? 'items' : kind === 'move' ? 'moves' : 'abil';
  if (kind === 'pokemon') {
    const g = k => {
      const e = T.p.ents.find(x => x.key.toLowerCase() === k);
      return (e && e.val) || '';
    };
    const n = g('list_trait_name').split(','),
      ef = g('list_trait_effect').split(';');
    if (n.length !== ef.length) return toast('list_trait_name과 list_trait_effect의 개수가 달라 가져올 수 없습니다');
    n.forEach((k, i) => {
      if (k.trim()) rows.push([k.trim(), ef[i]]);
    });
  } else for (const en of T.p.ents) if (en.val != null && !mtGarbage(en.key) && !mtProtected(en.key)) rows.push([en.key, en.val]);
  const br = v => String(v).replace(/<br\s*\/?>/gi, '\n');
  const parseItem = v => {
    const c = v.startsWith('소모품/');
    const p = (c ? v.slice(4) : v).split(';');
    return { c, eff: br(p[0] || ''), sock: p[1] || '', note: p[2] || '' };
  };
  const isNew = ([k]) => !idx[dk].has(k);
  const mvF = v => {
    const f = br(v)
      .split(';')
      .map(x => x.trim());
    while (f.length < 17) f.push('');
    return f;
  };
  const tmeta = (() => {
    if (kind !== 'move') return {};
    const e = T.p.ents.find(x => x.key === 'skill_meta');
    try {
      return e && e.val ? JSON.parse(e.val) : {};
    } catch (_) {
      return {};
    }
  })();
  const mvRow = (k, f, old) => {
    const r = old || [String(3), '#오리지널, #가져옴', k, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''];
    [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].forEach((c, j) => (r[c] = f[j + 1]));
    const pm = /^위력 (.+?)(?: \/ (.*))?$/.exec(r[16]);
    if (r[7] === '0' && pm) {
      r[7] = pm[1];
      r[16] = pm[2] || '-';
    }
    r[18] = f[15];
    r[19] = f[16];
    const mm = tmeta[k];
    if (Array.isArray(mm)) {
      if (mm[0] != null) r[0] = String(mm[0]);
      if (mm[1]) r[1] = String(mm[1]);
      if (mm[2] != null) r[3] = String(mm[2]);
      if (mm[3] != null) r[4] = String(mm[3]);
    }
    return r;
  };
  const differs = ([k, v]) => {
    const r = idx[dk].get(k);
    if (!r) return false;
    if (dk === 'moves') return mvVal(r) !== v;
    return dk === 'abil' ? (kind === 'pokemon' ? mtSemi(r[2]) : mtTxt(r[2])) !== v : itemVal(r) !== v;
  };
  const nNew = rows.filter(isNew).length,
    nDiff = rows.filter(differs).length;
  if (!nNew && !nDiff) return toast('가져올 항목이 없습니다');
  const m = await new Promise(res => {
    const l = openModal(
      `<div class="mhead"><h2>토큰 → DB 가져오기</h2></div><div class="mbody"><p style="margin:0">${esc(T.name)}에서 DB에 없는 항목 <b>${nNew}</b>개, 내용이 다른 항목 <b>${nDiff}</b>개를 찾았습니다.</p><p class="small muted" style="margin:0">가져온 새 항목은 「오리지널」로 표시됩니다.${dk === 'abil' ? ' 특성 소켓 값은 비어 있으니 DB에서 채워 주세요.' : ''}</p></div><div class="mfoot"><button class="btn" data-m="">취소</button><span class="sp"></span><button class="btn" data-m="new" ${nNew ? '' : 'disabled'}>새 항목만 추가</button><button class="btn acc" data-m="all">다른 내용도 토큰 값으로 덮어쓰기</button></div>`,
      { onClose: () => res('') }
    );
    l.addEventListener('click', e => {
      const v = e.target.dataset.m;
      if (v == null) return;
      layers[layers.length - 1].onClose = null;
      closeModal();
      res(v);
    });
  });
  if (!m) return;
  let add = 0,
    chg = 0;
  for (const row of rows) {
    const [k, v] = row;
    if (isNew(row)) {
      if (dk === 'moves') S.db.moves.push(mvRow(k, mvF(v)));
      else if (dk === 'abil') S.db.abil.push(['', k, br(v), 'X', 'X']);
      else {
        const p = parseItem(v);
        S.db.items.push(['기타', k, '', p.c ? 'O' : '-', p.eff, p.sock, p.note]);
      }
      if (!S.custom[dk].includes(k)) S.custom[dk].push(k);
      add++;
      reindex();
    } else if (m === 'all' && differs(row)) {
      const r = idx[dk].get(k);
      if (dk === 'moves') mvRow(k, mvF(v), r);
      else if (dk === 'abil') r[2] = br(v);
      else {
        const p = parseItem(v);
        r[3] = p.c ? 'O' : r[3] === 'O' ? '-' : r[3];
        r[4] = p.eff;
        r[5] = p.sock;
        r[6] = p.note;
      }
      chg++;
    }
  }
  reindex();
  save(true);
  renderDB();
  toast(`DB에 추가 ${add} · 덮어쓰기 ${chg}`);
}

/* ── 조각 15_tables_tabs.js — 렌더: 테이블 · 탭 ── */
/* ---------- 렌더: 테이블 ---------- */
function misagPanel() {
  const M = MR();
  const f = (k, l, w, note) =>
    `<label class="row small" style="gap:4px">${l}<input data-p="db.rules.misag.${k}" value="${esc(M[k] ?? '')}" style="width:${w || '52px'}">${note ? `<span class="faint">${note}</span>` : ''}</label>`;
  const ex = (() => {
    const r = sockRow('C');
    const six = r ? +r[4] || 0 : 0;
    const gm = (() => {
      const v = (S.db.soloSock || {}).C;
      return v != null && v !== '' ? +v : Math.round((six / 3) * 2) / 2;
    })();
    const cmd = TPL_DEF.find(x => x[0] === '통솔' && x[1] === 'C' && misagCmd(x[2]));
    return `예: 육성 C · 통솔 C → PL PT 기술점 ${Math.round((six - gm) * 100) / 100} · 각성체 ${gm}${cmd ? ` · PL 통솔점 ${mRound((+cmd[3] || 0) * fracNum(M.cmdRatio, 4 / 6))}` : ''} · 분배레벨 6체 값 그대로`;
  })();
  return `<div class="panel" style="grid-column:1/-1"><h3>미사그 대학 (4+2) · 각성체와 대가<span class="sp"></span><button class="btn sm" data-tact="ruMgAdd">+ 통솔 항목</button><button class="btn sm" data-tact="ruMgReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">포인트 칸에서 「미사그 대학 (4+2)」를 고른 트레이너에 쓰입니다. 각성체(GM 제작)는 통솔점을 쓰지 않고, 각성 (대가) 1체의 프라이드 등급만큼 PL 쪽이 대가를 치릅니다. 각성 (보조)는 대가가 없고 프라이드는 통솔을 따릅니다 (아래 「각성 (보조) 프라이드」 · 11-03: D → D · C → C · B → B · A → B+). 미사그에서는 「통솔 D 현대종 한 단계 아래」 보정을 쓰지 않습니다. A는 같은 분류의 B를 포함합니다.</p>
  <div class="row" style="gap:12px;flex-wrap:wrap"><b class="small">구성 · 자원</b>${f('free', '각성 (대가) 수')}${f('fixC', '각성 (보조) 수')}${f('subPr', '각성 (보조) 프라이드 (통솔:프라이드)', '190px')}${f('cmdItems', '4/6로 나눌 항목', '90px')}${f('subRatio', '서브 몫 (PL 4체 대비 · 통솔점 · PT 기술점)', '60px')}${f('subRound', '서브 맞춤 floor/round/ceil', '60px')}${f('cmdRatio', '비율', '52px')}${f('cmdUnit', '단위')}<label class="row small" style="gap:4px">맞춤<select data-p="db.rules.misag.cmdRound">${[
    ['floor', '내림'],
    ['round', '반올림'],
    ['ceil', '올림']
  ]
    .map(([v, l]) => `<option value="${v}" ${M.cmdRound === v ? 'selected' : ''}>${l}</option>`)
    .join('')}</select></label>${f('distCap', '분배레벨 1체 상한 ±')}</div>
  <div class="row" style="gap:12px;flex-wrap:wrap;margin-top:6px"><b class="small">2체 · 3계제권</b>${f('g3', '3계제권 육성:각성체 개수:PL 3개 개체 수 (쉼표)', '230px')}<label class="row small" style="gap:4px">B-1 이면 각성체 둘 다 지정 타입<select data-p="db.rules.misag.twoB1">${[
    ['1', '검사'],
    ['0', '안 함']
  ]
    .map(([v, l]) => `<option value="${v}" ${String(M.twoB1 ?? '1') === v ? 'selected' : ''}>${l}</option>`)
    .join('')}</select></label><label class="row small" style="gap:4px">각성체 역할 중복 불가<select data-p="db.rules.misag.twoRole">${[
    ['1', '검사'],
    ['0', '안 함']
  ]
    .map(([v, l]) => `<option value="${v}" ${String(M.twoRole ?? '1') === v ? 'selected' : ''}>${l}</option>`)
    .join('')}</select></label></div>
  <div class="row" style="gap:12px;flex-wrap:wrap;margin-top:6px"><b class="small">등급</b>${f('grade', '프라이드:등급 (쉼표 · 「-」는 대가 없음)', '300px')}</div>
  <div class="row" style="gap:12px;flex-wrap:wrap;margin-top:6px"><b class="small">대가 숫자</b>${f('ordB', '지시 B · 6령 빼기')}${f('ordA', '지시 A 추가 · 4식 빼기')}${f('distB', '육성 B · 분배레벨 −')}${f('distA', '육성 A 추가 · 분배레벨 −')}${f('typeN', '통솔 B-1 타입 수')}${f('exclB', '능력 B · 전용 −')}${f('awExcl', '각성체 전용 (2체 합 · 1체에도 최대 · 능력 AA 이상은 ×2)')}${f('plCut', '각성체 상시 자유 대신 PL 전용 − (능력:개수)', '150px')}${f('uqA', '능력 A 추가 · 고유 점수 −')}${f('exclA', '능력 A 추가 (전용으로 고르면) · 전용 −')}${f('uqOn', '고유 점수 상시')}${f('uqOnce', '단발')}</div>
  <p class="small muted" style="margin:6px 0">${esc(ex)} · PT 기술점 각성체 몫은 위 「1인 기준 (2체) PT 기술점」 표, 각성체 2체 분배레벨은 기초 템플릿의 「1인」 칸을 씁니다. 전용 포텐셜은 각성체 1체에 「각성체 전용」 개수(능력 D 면 1체만)를 따로 받고, 능력 표 개수는 PL 4체 몫입니다. 3계제권은 시트에 안내만 합니다(계제 · 속별 개수 자동 검사는 아직 없음). 오레마스는 통솔 항목 이름 B-2 · A-1 · A-2 로 배틀 중 포텐셜 발동을 막습니다.</p>
  <div class="tw"><table><tr><th>통솔 항목</th><th>등급</th><th>설명</th><th>대상</th><th></th></tr>${(M.items || [])
    .map(
      (r, i) =>
        `<tr><td><input data-p="db.rules.misag.items.${i}.0" value="${esc(r[0] ?? '')}" style="width:64px"></td><td><select data-p="db.rules.misag.items.${i}.1">${['B', 'A'].map(v => `<option ${String(r[1]).toUpperCase() === v ? 'selected' : ''}>${v}</option>`).join('')}</select></td><td><input data-p="db.rules.misag.items.${i}.2" value="${esc(r[2] ?? '')}" style="width:100%;min-width:260px"></td><td><select data-p="db.rules.misag.items.${i}.3">${[
          ['', '없음'],
          ['type', '특정 타입'],
          ['role', '역할']
        ]
          .map(([v, l]) => `<option value="${v}" ${(r[3] || '') === v ? 'selected' : ''}>${l}</option>`)
          .join('')}</select></td><td><button class="btn sm ghost danger" data-tact="ruMgDel" data-i="${i}">×</button></td></tr>`
    )
    .join('')}</table></div></div>`;
}
function rulesPanels() {
  const R = RULES(),
    I = R.invest;
  const inp = (k, l, w, ph) =>
    `<label class="row small" style="gap:4px">${l}<input data-p="db.rules.invest.${k}" value="${esc(I[k] ?? '')}" style="width:${w || '56px'}" ${ph ? `placeholder="${esc(ph)}"` : ''}></label>`;
  return `${misagPanel()}<div class="panel" style="grid-column:1/-1"><h3>룰 상수 · 자질 투자 규칙<span class="sp"></span><button class="btn sm" data-tact="ruInvReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">기본·능력치 탭 「자질」의 투자 점검에 쓰입니다. 자질 이름은 지시·육성·통솔·능력, 여러 개는 쉼표, 조합은 「+」로 적습니다.</p>
  <div class="row" style="gap:14px;flex-wrap:wrap">${inp('allow', '투자 횟수 (기본)')}${inp('allowD', '「D」 조정 시 투자 횟수')}${inp('dMax', '「D」로 내릴 수 있는 자질 수')}${inp('dPair', '「D」 조정 시 합산 제한 자질', '110px', '육성+통솔')}${inp('dPairMax', '그 합 상한')}${inp('banPair', '「A」 이상 동시 금지 조합', '150px', '육성+능력')}${inp('banAA', '「AA」 금지 자질', '120px', '육성,통솔')}</div></div>
 <div class="panel" style="grid-column:1/-1"><h3>룰 상수 · 고유·전용 포텐셜 개수<span class="sp"></span><button class="btn sm" data-tact="ruAbilAdd">+ 행</button><button class="btn sm" data-tact="ruAbilReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">능력 랭크별 『고유 포텐셜』 칸 수와 전용 포텐셜 개수입니다. 「고유 칸 수」만큼 트레이너에 빈 고유 칸이 생기고, 전용 개수는 포켓몬 시트의 점검에 쓰입니다. 1인 기준 (2체) 트레이너는 오른쪽 두 칸을 씁니다.</p>
  <div class="tw"><table><tr><th>능력 랭크</th><th class="n">고유 칸 수</th><th>고유 표시</th><th class="n">전용 개수</th><th>전용 설명</th><th class="n">1인 전용</th><th>1인 전용 설명</th><th></th></tr>${R.abil.map((r, i) => `<tr>${[0, 1, 2, 3, 4, 5, 6].map(j => `<td${j === 1 || j === 3 || j === 5 ? ' class="n"' : ''}><input data-p="db.rules.abil.${i}.${j}" value="${esc(r[j] ?? '')}" style="width:${j === 0 ? '56px' : j === 1 || j === 3 || j === 5 ? '52px' : '100%'};${j === 4 || j === 6 ? 'min-width:200px' : j === 2 ? 'min-width:110px' : ''}"></td>`).join('')}<td><button class="btn sm ghost danger" data-tact="ruAbilDel" data-i="${i}">×</button></td></tr>`).join('')}</table></div></div>
 <div class="panel" style="grid-column:1/-1"><h3>룰 상수 · 타입 상성표 (PT 일관성)<span class="sp"></span><button class="btn sm" data-tact="ruTyAdd">+ 타입</button><button class="btn sm" data-tact="ruTyReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">타입 배분 탭의 공통 약점 · 못 막는 타입 계산에만 쓰입니다. 공격 타입마다 효과가 굉장한 / 별로인 / 없는 방어 타입을 쉼표로 적습니다.</p>
  <div class="tw" style="max-height:420px;overflow:auto"><table><tr><th>공격 타입</th><th>2배</th><th>1/2배</th><th>무효</th><th></th></tr>${R.ty.map((r, i) => `<tr>${[0, 1, 2, 3].map(j => `<td><input data-p="db.rules.ty.${i}.${j}" value="${esc(r[j] ?? '')}" style="width:${j === 0 ? '72px' : '100%'};${j ? 'min-width:150px' : ''}"></td>`).join('')}<td><button class="btn sm ghost danger" data-tact="ruTyDel" data-i="${i}">×</button></td></tr>`).join('')}</table></div></div>`;
}
function roTable(title, head, rows) {
  return `<div class="panel"><h3>${title}</h3><div class="tw" style="max-height:360px;overflow:auto"><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td class="num">${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div></div>`;
}
function renderTbl() {
  $('#v-tbl').innerHTML =
    `<div class="intro"><h1>테이블·계산식</h1><p>시트 「테이블(더블)」의 계산 규칙과 랭크 템플릿, 포텐셜 태그 사전입니다. 템플릿과 태그 사전은 여기서 고치면 바로 적용됩니다.</p></div>
 <div class="cgrid">
 <div class="panel" style="grid-column:1/-1" id="banBox">${banBoxHTML()}</div>
 <div class="panel" style="grid-column:1/-1"><h3>실수치 계산식 · 테이블(더블) Q198:Q203</h3><div class="formula">레벨 = 육성 랭크 레벨(랭크→레벨 표 D열) + 분배 레벨<br>HP = ⌊ ⌊종족치 × 2 + 개체치 + 노력치/4⌋ × 레벨/100 ⌋ + 10 + 레벨<br>그 외 = ⌊ ( ⌊ ⌊종족치 × 2 + 개체치 + 노력치/4⌋ × 레벨/100 ⌋ + 5 ) × 성격 보정 ⌋<br><span class="faint">이 제작기는 개체치·노력치·성격을 쓰지 않으므로 각각 0 · 0 · 1.0으로 계산합니다. 복사용 텍스트의 노력치 칸은 빈칸으로 유지됩니다.</span></div></div>
 <div class="panel" style="grid-column:1/-1"><h3>랭크별 기초 템플릿<span class="sp"></span><button class="btn sm" data-tact="tplAdd">+ 행</button><button class="btn sm" data-tact="tplReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">자질 랭크를 바꾸면 해당 자질의 행이 트레이너 포인트 기본값에 자동으로 들어갑니다. 「공통 / *」 행은 새 트레이너와 「템플릿 다시 적용」 때 들어갑니다. 트레이너의 「1인 기준 (2체)」가 켜져 있으면 「값 (1인)」을, 꺼져 있으면 「값 (6체)」를 씁니다. 1인 값은 룰북 「1인 기준 (2체)」 장의 시안이 기본값으로 들어가 있고, 빈 칸은 다시 열 때 기본값(없으면 6체 값)으로 채워집니다. 비고가 「추정」「시안」인 값은 룰북을 보고 맞춰 주세요.</p>
  <div class="tw"><table><tr><th>자질</th><th>랭크</th><th>항목</th><th class="n">값 (6체)</th><th class="n">값 (1인)</th><th class="n" title="비워 두면 6체 값 × 비율(아래 「1인 기준 (3체)」)로 계산">값 (3체)</th><th>비고</th><th></th></tr>${S.db.tpl.map((r, i) => `<tr><td>${sel(`db.tpl.${i}.0`, r[0], ['공통', ...QUAL], { style: 'width:76px' })}</td><td><input data-p="db.tpl.${i}.1" value="${esc(r[1])}" style="width:60px"></td><td><input data-p="db.tpl.${i}.2" value="${esc(r[2])}" list="L-tplitems"></td><td class="n"><input data-p="db.tpl.${i}.3" value="${esc(r[3])}" inputmode="decimal" style="width:60px"></td><td class="n"><input data-p="db.tpl.${i}.5" value="${esc(r[5] ?? '')}" inputmode="decimal" style="width:60px"></td><td class="n"><input data-p="db.tpl.${i}.6" value="${esc(r[6] ?? '')}" inputmode="decimal" style="width:60px" placeholder="${esc(String(s3val(r[3], r[5])))}" title="비워 두면 자동 (${esc(String(s3val(r[3], r[5])))})"></td><td><input data-p="db.tpl.${i}.4" value="${esc(r[4])}"></td><td><button class="btn sm ghost danger" data-tact="tplDel" data-i="${i}" aria-label="삭제">✕</button></td></tr>`).join('')}</table></div>
  <datalist id="L-tplitems">${ptItems()
    .map(r => `<option value="${esc(r[0])}">`)
    .join('')}</datalist></div>
 ${prideRulePanel()}
 <div class="panel" style="grid-column:1/-1"><h3>트레이너 포인트 항목<span class="sp"></span><button class="btn sm" data-tact="ptiAdd">+ 항목</button><button class="btn sm" data-tact="ptiApply" title="모든 트레이너의 기본값을 이 표와 랭크 템플릿으로 다시 맞춥니다">모든 트레이너에 적용</button><button class="btn sm" data-tact="ptiReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">캐릭터 시트의 「포인트」 표에 나오는 항목입니다. 기본값은 새 트레이너에 들어가고, 자질 랭크에 따라 바뀌는 값은 아래 「랭크별 기초 템플릿」이 덮어씁니다. 이름을 바꾸면 모든 트레이너의 같은 항목 이름도 함께 바뀝니다.</p>
  <div class="tw"><table><tr><th>항목 이름</th><th class="n">기본값</th><th>자동 소모</th><th></th></tr>${ptItems()
    .map(
      (r, i) =>
        `<tr><td><input data-pti="${i}.0" value="${esc(r[0])}"></td><td class="n"><input data-pti="${i}.1" value="${esc(r[1])}" inputmode="decimal" style="width:64px"></td><td><select data-pti="${i}.2">${Object.entries(
          PTI_AUTO
        )
          .map(([v, l]) => `<option value="${v}" ${(r[2] || '') === v ? 'selected' : ''}>${esc(l)}</option>`)
          .join('')}</select></td><td><button class="btn sm ghost danger" data-tact="ptiDel" data-i="${i}" aria-label="삭제">✕</button></td></tr>`
    )
    .join('')}</table></div></div>
 <div class="panel" style="grid-column:1/-1"><h3>소지품 해금 표<span class="sp"></span><button class="btn sm" data-tact="ilAdd">+ 장소</button></h3>
  <p class="small muted" style="margin:0 0 6px">비워 두면 모든 소지품이 「기본」입니다. 장소마다 특제 품목을 쉼표로 적고, 조건이 채워지면 「열림」으로 바꾸세요. 소지품 검색 창에 잠김·열림 표시와 「해금」「장소」 필터가 생기고, 포켓몬 시트의 소지품 칸에도 표시됩니다.</p>
  <div class="tw"><table><tr><th>장소</th><th>특제 품목 (쉼표)</th><th>해금 조건</th><th>상태</th><th></th></tr>${(S.db.ilock || []).map((r, i) => `<tr><td><input data-p="db.ilock.${i}.0" value="${esc(r[0])}" style="width:150px"></td><td><input data-p="db.ilock.${i}.1" value="${esc(r[1])}" list="L-inames" style="width:100%;min-width:280px"></td><td><input data-p="db.ilock.${i}.2" value="${esc(r[2])}" style="min-width:200px"></td><td>${sel(`db.ilock.${i}.3`, r[3] || '잠김', ['잠김', '열림'], { style: 'width:76px' })}</td><td><button class="btn sm ghost danger" data-tact="ilDel" data-i="${i}" aria-label="삭제">✕</button></td></tr>`).join('')}</table></div>
  <datalist id="L-inames">${S.db.items
    .filter(r => r[1])
    .map(r => `<option value="${esc(r[1])}">`)
    .join('')}</datalist></div>
 <div class="panel" style="grid-column:1/-1"><h3>기술 소켓 규칙</h3><div class="row"><label class="row small" for="oldsock">『올드 타입』 계열(${OLDK.map(esc).join('·')})의 PT 기술점<input id="oldsock" data-p="db.oldSock" value="${esc(S.db.oldSock ?? 5.5)}" inputmode="decimal" style="width:64px"></label><span class="small muted">룰북: 기술 4개만 익히고 PT 전체 기술 소켓에서 고정 5.5점 소모 · 「기술 할인」을 체크하면 교배기·유전기 1개 습득</span></div>
  <div class="row" style="margin-top:8px;gap:14px"><span class="small"><b>1인 기준 (2체) PT 기술점</b> · 육성 랭크별</span>${['D', 'C', 'B', 'A'].map(r => `<label class="row small" style="gap:4px">${r}<input data-p="db.soloSock.${r}" value="${esc((S.db.soloSock || {})[r] ?? '')}" inputmode="decimal" style="width:56px"></label>`).join('')}<span class="small muted">룰북 「1인 기준 (2체)」 장 시안 · 6체 기준(32 / 34 / 35.5 / 37)의 1/3</span></div>
  <div class="row" style="margin-top:8px;gap:14px">${(() => {
    const R = RULES();
    if (!R.soloOrd) R.soloOrd = clone(SOLO_ORD_DEF);
    return `<span class="small"><b>1인 기준 (2체) 지시 고르기</b> · 트레이너가 고르는 수</span><label class="row small" style="gap:4px">ORDER (4식 중)<input data-p="db.rules.soloOrd.o" value="${esc(R.soloOrd.o ?? '')}" inputmode="numeric" style="width:48px">개</label><label class="row small" style="gap:4px">COMMAND (6령 중)<input data-p="db.rules.soloOrd.c" value="${esc(R.soloOrd.c ?? '')}" inputmode="numeric" style="width:48px">개</label><span class="small muted">「1인 기준 (2체)」을 켠 트레이너는 시트의 지시 체계에서 이만큼만 골라 쓴다 · 고르지 않은 항목은 0회</span>`;
  })()}</div>
  <div class="row" style="margin-top:8px;gap:12px;flex-wrap:wrap">${(() => {
    const R = RULES();
    if (!R.solo3) R.solo3 = clone(SOLO3_DEF);
    const Q = R.solo3;
    const inp3 = (k, w, lab, mode) =>
      `<label class="row small" style="gap:4px">${lab}<input data-p="db.rules.solo3.${k}" value="${esc(Q[k] ?? '')}" inputmode="${mode || 'decimal'}" style="width:${w}px"></label>`;
    return `<span class="small"><b>1인 기준 (3체)</b> · 6체 기준 자원 × 비율</span>${inp3('ratio', 52, '비율')}${inp3('unit', 48, '템플릿 단위')}<label class="row small" style="gap:4px">맞춤<select data-p="db.rules.solo3.round">${[
      ['ceil', '올림'],
      ['round', '반올림'],
      ['floor', '내림']
    ]
      .map(([v, l]) => `<option value="${v}" ${Q.round === v ? 'selected' : ''}>${l}</option>`)
      .join(
        ''
      )}</select></label>${inp3('ptUnit', 48, 'PT 기술점 단위')}<label class="row small" style="gap:4px">2체와 6체가 같은 항목은 그대로<select data-p="db.rules.solo3.keep"><option value="1" ${Q.keep === '1' ? 'selected' : ''}>예</option><option value="0" ${Q.keep !== '1' ? 'selected' : ''}>아니오</option></select></label>${inp3('partner', 40, '파트너', 'numeric')}${inp3('o', 40, 'ORDER 고르기', 'numeric')}${inp3('c', 40, 'COMMAND 고르기', 'numeric')}
    <span class="small muted" style="flex-basis:100%">예: 통솔 C 통솔점 6 → ${s3val(6, '')} · PT 기술점 육성 C ${(sockRow('C') || [])[4] ?? '?'} → ${s3num((+(sockRow('C') || [])[4] || 0) * (+Q.ratio || 0.5), 'ptUnit')} · 【1/시】 3 → ${s3val(3, '1')} · 파트너 할인은 파트너에게만(6체와 같음). 「랭크별 기초 템플릿」의 「값 (3체)」에 숫자를 넣으면 그 값이 먼저다.</span>`;
  })()}</div></div>
 <div class="panel" style="grid-column:1/-1"><h3>포켓몬 시트 템플릿<span class="sp"></span><button class="btn sm" data-tact="stplAll" title="모든 트레이너의 포켓몬 시트에서 빠진 템플릿 포텐셜만 빈 슬롯에 넣습니다 (와일드 역할은 건너뜀)">모든 포켓몬에 적용</button><button class="btn sm" data-tact="stplAdd">+ 행</button><button class="btn sm" data-tact="stplReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">새 포켓몬 시트를 만들 때와 「시트 템플릿 적용」을 누를 때 들어가는 포텐셜입니다. 자질이 「기본」인 행은 항상, 나머지는 트레이너의 해당 자질이 그 랭크일 때 추가됩니다. 랭크는 「B」라고 쓰면 B 이상, 「C~B」처럼 쓰면 그 범위만입니다. 같은 이름이 여러 행이면 아래 행이 이깁니다.<br><b>대상</b> · 「전원」 「파트너」 「N체」(트레이너 포켓몬 중 N체까지) 「파트너 N체」. 「2체/1체」처럼 「/」로 나누면 1인 기준(2체) 트레이너는 뒤쪽을 씁니다. 1인 기준에서는 2체 모두 파트너로 봅니다.<br>같은 큰 종류(역할·종족 등)가 이미 채워져 있으면 그만큼 빼고 넣습니다. 『전용』은 능력 랭크에 따라 「+ 전용 칸」으로 따로 넣습니다.</p>
  <div class="tw"><table><tr><th>자질</th><th>랭크</th><th>종류(순서)</th><th>포텐셜 이름</th><th>대상</th><th>비고</th><th></th></tr>${(S.db.stpl || []).map((r, i) => `<tr><td>${sel(`db.stpl.${i}.0`, r[0], ['기본', ...QUAL], { style: 'width:76px' })}</td><td><input data-p="db.stpl.${i}.1" value="${esc(r[1])}" style="width:60px" ${r[0] === '기본' ? 'disabled placeholder="-"' : 'placeholder="B · C~B"'}></td><td><input data-p="db.stpl.${i}.2" value="${esc(r[2])}" list="L-stplk" style="width:120px"></td><td><input data-p="db.stpl.${i}.3" value="${esc(r[3])}" list="L-stpln"></td><td><input data-p="db.stpl.${i}.5" value="${esc(r[5] ?? '')}" list="L-stplt" placeholder="전원" style="width:92px"></td><td><input data-p="db.stpl.${i}.4" value="${esc(r[4])}"></td><td><button class="btn sm ghost danger" data-tact="stplDel" data-i="${i}" aria-label="삭제">✕</button></td></tr>`).join('')}</table></div>
  <datalist id="L-stplt">${['전원', '파트너', '1체', '2체', '파트너 1체', '파트너 2체', '2체/1체', '4체/전원'].map(k => `<option value="${k}">`).join('')}</datalist><datalist id="L-stplk">${[...new Set(S.db.pots.map(r => r[0]))].map(k => `<option value="${esc(k)}">`).join('')}</datalist><datalist id="L-stpln">${S.db.pots
    .filter(r => /포텐셜|○/.test(r[1]))
    .map(r => `<option value="${esc(r[1])}">`)
    .join('')}</datalist></div>
 ${rulesPanels()}
 <div class="panel" style="grid-column:1/-1"><h3>포텐셜 태그 사전<span class="sp"></span><button class="btn sm" data-tact="tagAdd">+ 태그</button><button class="btn sm" data-tact="tagReset">기본값</button></h3>
  <p class="small muted" style="margin:0 0 6px">포텐셜·특성 편집 창의 태그 버튼이 이 목록으로 만들어집니다. 변형은 「|」로 구분하면 버튼을 눌렀을 때 고를 수 있습니다.</p>
  <div class="tw"><table><tr><th>태그</th><th>설명</th><th>변형 (| 구분)</th><th></th></tr>${S.db.tags.map((r, i) => `<tr><td><input data-p="db.tags.${i}.0" value="${esc(r[0])}" style="width:110px"></td><td><input data-p="db.tags.${i}.1" value="${esc(r[1])}" style="width:100%;min-width:260px"></td><td><input data-p="db.tags.${i}.2" value="${esc(r[2])}" style="min-width:200px"></td><td><button class="btn sm ghost danger" data-tact="tagDel" data-i="${i}" aria-label="삭제">✕</button></td></tr>`).join('')}</table></div></div>
 ${roTable('소켓 등급표 · B103:H110', ['등급', '종족치 480', '525', '570', '최대치', '개인치', '기술 소켓 상한'], S.db.sock)}
 ${roTable('랭크 → 레벨 · B112:E133', ['랭크', 'C열', '레벨', 'E열'], S.db.lvl)}
 ${roTable('종족치 등급 · B149:C175', ['이상', '등급'], S.db.grade)}
 ${roTable('타입', ['타입', '색', '글자', '영문'], S.db.types)}
 </div>`;
}
$('#v-tbl').addEventListener('input', e => {
  const pt = e.target.dataset.pti;
  if (pt) {
    const [i, c] = pt.split('.').map(Number);
    if (c === 1) {
      S.db.ptItems[i][1] = e.target.value;
      save(true);
    }
    return;
  }
  const p = e.target.dataset.p;
  if (!p) return;
  const [o, k] = getRef(p);
  o[k] = e.target.value;
  save(true);
});
$('#v-tbl').addEventListener('change', e => {
  const pt = e.target.dataset.pti;
  if (pt) {
    const [i, c] = pt.split('.').map(Number);
    const row = S.db.ptItems[i];
    if (c === 0) {
      const old = row[0],
        nw = e.target.value.trim();
      if (!nw || nw === old) {
        e.target.value = old;
        return;
      }
      if (S.db.ptItems.some((r, j) => j !== i && r[0] === nw)) {
        toast('같은 이름의 항목이 있습니다');
        e.target.value = old;
        return;
      }
      row[0] = nw;
      for (const t of S.trainers) {
        if (old in t.base) {
          t.base[nw] = t.base[old];
          delete t.base[old];
        }
        if (t.extra && old in t.extra) {
          t.extra[nw] = t.extra[old];
          delete t.extra[old];
        }
      }
      for (const r of S.db.tpl) if (r[2] === old) r[2] = nw;
      save();
      toast('항목 이름을 바꿨습니다');
    } else if (c === 2) row[2] = e.target.value;
    else row[1] = e.target.value;
    save(true);
    return;
  }
  if (e.target.dataset.p) {
    save(true);
    if (/^db\.stpl\.\d+\.0$/.test(e.target.dataset.p)) renderTbl();
  }
});
/* 금지어 칸 */
$('#v-tbl').addEventListener('click', async e => {
  const b = e.target.closest('[data-bw]');
  if (!b) return;
  const k = b.dataset.bw,
    i = +b.dataset.i;
  const L = banList();
  if (k === 'add') {
    const inp = $('#banNew');
    const ws = inp.value
      .split(/[,，\n]/)
      .map(x => x.trim())
      .filter(Boolean);
    if (!ws.length) return toast('금지어를 적어 주세요');
    const have = new Set(L.map(x => x.w));
    const nw = ws.filter(w => !have.has(w));
    if (!nw.length) return toast('이미 있는 금지어입니다');
    banSet([...L, ...nw.map(w => ({ w }))]);
    inp.value = '';
    banRefresh();
    toast(`금지어 ${nw.length}개 추가`);
    return;
  }
  if (k === 'del') {
    const w = L[i] && L[i].w;
    if (!w) return;
    L.splice(i, 1);
    banSet(L);
    BANED = -1;
    banRefresh();
    toast(`「${w}」 금지어를 뺐습니다`);
    return;
  }
  if (k === 'ed') {
    BANED = i;
    banRefresh();
    return;
  }
  if (k === 'edx') {
    BANED = -1;
    banRefresh();
    return;
  }
  if (k === 'edok') {
    const v = ($('#banEd') || {}).value;
    const w = String(v || '').trim();
    if (!w) {
      BANED = -1;
      return banRefresh();
    }
    if (L.some((x, j) => j !== i && x.w === w)) return toast('이미 있는 금지어입니다');
    const old = L[i].w;
    L[i] = old === w ? L[i] : { w };
    banSet(L);
    BANED = -1;
    banRefresh();
    if (old !== w) toast(`「${old}」 → 「${w}」`);
    return;
  }
  if (k === 'reset') {
    if (!(await ask('금지어를 룰 시트 기본 목록으로 되돌릴까요? 추가하거나 고친 것은 사라집니다.', '되돌리기'))) return;
    S.db.ban = DEF.ban || '';
    save(true);
    BANED = -1;
    banRefresh();
    toast('기본 목록으로 되돌렸습니다');
    return;
  }
  if (k === 'scan') {
    const R = banScan();
    const o = $('#banScanOut');
    o.classList.toggle('muted', !R.length);
    o.innerHTML = R.length
      ? `<b class="warn">${R.length}곳에서 걸렸습니다</b><ul class="banhits">${R.map(r => `<li><b>${esc(r.t)}</b> · ${esc(r.p)} · 『${esc(r.n)}』 — <span class="warn">${r.h.map(esc).join(', ')}</span><div class="faint">${banMark(r.eff).replace(/\\n|\n/g, ' / ')}</div></li>`).join('')}</ul>`
      : '<span class="okc">저장된 캐릭터에는 금지어가 없습니다</span>';
    return;
  }
});
/* 10-22 망령: 한글 조합 중에 다시 그리면 자모가 쪼개진다 (ㄱㅗㅇ…) — 조합이 끝난 뒤에 */
$('#v-tbl').addEventListener('compositionend', e => {
  if (e.target.id === 'banQ') {
    BANQ = e.target.value;
    banRefresh(true);
  }
});
$('#v-tbl').addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'banQ') {
    BANQ = e.target.value;
    if (e.isComposing) return;
    banRefresh(true);
    return;
  }
  if (id === 'banTest') {
    const v = e.target.value;
    const h = banHits(v);
    $('#banTestOut').innerHTML = !v.trim()
      ? ''
      : h.length
        ? `<span class="warn">걸림: ${h.map(esc).join(', ')}</span><div class="bantest">${banMark(v).replace(/\n/g, '<br>')}</div>`
        : '<span class="okc">걸리는 금지어가 없습니다</span>';
  }
});
$('#v-tbl').addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (e.target.id === 'banNew' && e.key === 'Enter') {
    e.preventDefault();
    $('[data-bw="add"]').click();
  }
  if (e.target.id === 'banEd') {
    if (e.key === 'Enter') {
      e.preventDefault();
      $('[data-bw="edok"]').click();
    }
    if (e.key === 'Escape') {
      BANED = -1;
      banRefresh();
    }
  }
});
$('#v-tbl').addEventListener('change', e => {
  if (e.target.id === 'banRawTa') {
    BANED = -1;
    const t = $('#banBox details');
    const open = t && t.open;
    banRefresh();
    const t2 = $('#banBox details');
    if (t2 && open) t2.open = true;
  }
});
$('#v-tbl').addEventListener('click', async e => {
  const b = e.target.closest('[data-tact]');
  if (!b) return;
  const a = b.dataset.tact,
    i = +b.dataset.i;
  if (a === 'tplAdd') S.db.tpl.push(['지시', 'C', '', '', '', '']);
  if (a === 'tplDel') S.db.tpl.splice(i, 1);
  if (a === 'prReset') {
    if (!(await ask('종족치 · 프라이드 규칙을 룰북 기본값으로 되돌릴까요?', '되돌리기'))) return;
    S.db.pride = clone(PRIDE_DEF);
    S.db.prideExV = 1;
  }
  if (a === 'prRowAdd') {
    prideMigrate(S.db);
    S.db.pride.rows.push(['', '', '', '', '1', '']);
  }
  if (a === 'prRowDel') {
    prideMigrate(S.db);
    S.db.pride.rows.splice(i, 1);
  }
  if (a === 'ptiAdd') {
    let n = '새 항목',
      k = 2;
    while (S.db.ptItems.some(r => r[0] === n)) n = '새 항목 ' + k++;
    S.db.ptItems.push([n, '0', '']);
  }
  if (a === 'ptiDel') {
    const n = S.db.ptItems[i][0];
    if (!(await ask(`포인트 항목 「${esc(n)}」을(를) 지울까요? 트레이너에 적힌 값도 함께 지워집니다.`, '삭제'))) return;
    S.db.ptItems.splice(i, 1);
    for (const t of S.trainers) delete t.base[n];
    save();
  }
  if (a === 'ptiReset') {
    if (!(await ask('포인트 항목을 기본값으로 되돌릴까요?', '되돌리기'))) return;
    S.db.ptItems = clone(PTI_DEF);
  }
  if (a === 'ptiApply') {
    if (!(await ask('모든 트레이너의 포인트 기본값을 이 표와 랭크 템플릿 값으로 덮어쓸까요?', '적용', false))) return;
    for (const t of S.trainers) {
      for (const [n, d] of ptItems()) t.base[n] = +d || 0;
      applyTpl(t);
    }
    save();
    toast('모든 트레이너에 적용했습니다');
  }
  if (a === 'ilAdd') {
    S.db.ilock = S.db.ilock || [];
    S.db.ilock.push(['', '', '', '잠김']);
  }
  if (a === 'ilDel') S.db.ilock.splice(i, 1);
  if (a === 'stplAdd') S.db.stpl.push(['육성', 'B', '', '', '', '전원']);
  if (a === 'stplAll') {
    if (
      !(await ask(
        '모든 트레이너의 포켓몬 시트에 템플릿을 적용할까요? 빈 슬롯에 빠진 포텐셜만 넣고, 이미 적힌 포텐셜은 건드리지 않습니다. 와일드 역할 포켓몬은 건너뜁니다.',
        '적용',
        false
      ))
    )
      return;
    const [n, k] = stplApplyAll();
    save(true);
    renderTbl();
    toast(n ? `포켓몬 ${k}체에 포텐셜 ${n}개를 넣었습니다` : '더 넣을 템플릿 포텐셜이 없습니다');
    return;
  }
  if (a === 'stplDel') S.db.stpl.splice(i, 1);
  if (a === 'stplReset') {
    if (!(await ask('포켓몬 시트 템플릿을 기본값으로 되돌릴까요?', '되돌리기'))) return;
    S.db.stpl = clone(STPL_DEF);
    S.db.stplV = STPL_V;
  }
  if (a === 'ruMgReset') {
    if (!(await ask('미사그 대학 규칙을 기본값으로 되돌릴까요?', '되돌리기'))) return;
    RULES().misag = clone(MISAG_DEF);
  }
  if (a === 'ruMgAdd') {
    MR().items.push(['', 'B', '', '']);
  }
  if (a === 'ruMgDel') {
    MR().items.splice(i, 1);
  }
  if (a === 'ruInvReset') {
    if (!(await ask('자질 투자 규칙을 기본값으로 되돌릴까요?', '되돌리기'))) return;
    RULES().invest = clone(INVEST_DEF);
  }
  if (a === 'ruAbilReset') {
    if (!(await ask('고유·전용 포텐셜 개수를 기본값으로 되돌릴까요?', '되돌리기'))) return;
    RULES().abil = clone(ABIL_DEF);
  }
  if (a === 'ruTyReset') {
    if (!(await ask('타입 상성표를 기본값으로 되돌릴까요?', '되돌리기'))) return;
    RULES().ty = rulesDef().ty;
  }
  if (a === 'ruAbilAdd') RULES().abil.push(['', '1', '1', '0', '', '0', '']);
  if (a === 'ruAbilDel') RULES().abil.splice(i, 1);
  if (a === 'ruTyAdd') RULES().ty.push(['', '', '', '']);
  if (a === 'ruTyDel') RULES().ty.splice(i, 1);
  if (a === 'tagAdd') S.db.tags.push(['새 태그', '', '']);
  if (a === 'tagDel') S.db.tags.splice(i, 1);
  if (a === 'tplReset') {
    if (!(await ask('랭크 템플릿을 기본값으로 되돌릴까요?', '되돌리기'))) return;
    S.db.tpl = clone(TPL_DEF);
    S.db.tplV = TPL_V;
  }
  if (a === 'tagReset') {
    if (!(await ask('태그 사전을 기본값으로 되돌릴까요?', '되돌리기'))) return;
    S.db.tags = clone(TAGS_DEF);
  }
  save(true);
  renderTbl();
});

/* ---------- 탭 ---------- */
/* 타입 배분 */
const TY_BASE = 18;
function tyParts(v) {
  if (!v || v === '-') return [];
  return (String(v).match(/[^()]+/g) || []).map(x => x.trim()).filter(x => x && x !== '-');
}
function tyOpt() {
  const o = S.ui.ty || (S.ui.ty = {});
  if (o.scope == null) o.scope = '';
  if (!o.mode) o.mode = 'slot';
  if (o.t3 == null) o.t3 = 1;
  if (o.tera == null) o.tera = 0;
  if (!o.sort) o.sort = 'cnt';
  if (!Array.isArray(o.pick)) o.pick = [];
  return o;
}
function tyMonTypes(p, o) {
  const ks = ['t1', 't2'];
  if (o.t3) ks.push('t3');
  if (o.tera) ks.push('tera');
  const out = [];
  for (const k of ks) for (const x of tyParts(p[k])) if (!out.includes(x)) out.push(x);
  return out;
}
function tyFmt(n) {
  return Math.abs(n - Math.round(n)) < 1e-9 ? String(Math.round(n)) : n.toFixed(1);
}
function tyPct(n, d) {
  return d ? ((n / d) * 100).toFixed(1) + '%' : '-';
}

/* 원작 18타입 상성표 기본값 (공격 타입 → {2배 타입, 1/2배 타입, 무효 타입}). PT 일관성(공통 약점) 계산에만 쓴다 · 고치는 곳은 테이블·계산식 탭 「룰 상수」 */
const TY_CHART = {
  '노말': [[], ['바위', '강철'], ['고스트']],
  '불꽃': [['풀', '얼음', '벌레', '강철'], ['불꽃', '물', '바위', '드래곤'], []],
  '물': [['불꽃', '땅', '바위'], ['물', '풀', '드래곤'], []],
  '전기': [['물', '비행'], ['전기', '풀', '드래곤'], ['땅']],
  '풀': [['물', '땅', '바위'], ['불꽃', '풀', '독', '비행', '벌레', '드래곤', '강철'], []],
  '얼음': [['풀', '땅', '비행', '드래곤'], ['불꽃', '물', '얼음', '강철'], []],
  '격투': [['노말', '얼음', '바위', '악', '강철'], ['독', '비행', '에스퍼', '벌레', '페어리'], ['고스트']],
  '독': [['풀', '페어리'], ['독', '땅', '바위', '고스트'], ['강철']],
  '땅': [['불꽃', '전기', '독', '바위', '강철'], ['풀', '벌레'], ['비행']],
  '비행': [['풀', '격투', '벌레'], ['전기', '바위', '강철'], []],
  '에스퍼': [['격투', '독'], ['에스퍼', '강철'], ['악']],
  '벌레': [['풀', '에스퍼', '악'], ['불꽃', '격투', '독', '비행', '고스트', '강철', '페어리'], []],
  '바위': [['불꽃', '얼음', '비행', '벌레'], ['격투', '땅', '강철'], []],
  '고스트': [['에스퍼', '고스트'], ['악'], ['노말']],
  '드래곤': [['드래곤'], ['강철'], ['페어리']],
  '악': [['에스퍼', '고스트'], ['격투', '악', '페어리'], []],
  '강철': [['얼음', '바위', '페어리'], ['불꽃', '물', '전기', '강철'], []],
  '페어리': [['격투', '드래곤', '악'], ['불꽃', '독', '강철'], []]
};
/* 방어 타입 목록(t1·t2)에 공격 타입 atk 가 들어갈 때의 배율 */
let TYC = null,
  TYCK = '';
function tyChart() {
  const rows = RULES().ty;
  const k = JSON.stringify(rows);
  if (TYC && TYCK === k) return TYC;
  const out = {};
  for (const r of rows) if (r && String(r[0] || '').trim()) out[String(r[0]).trim()] = [ruleList(r[1]), ruleList(r[2]), ruleList(r[3])];
  TYC = out;
  TYCK = k;
  return out;
}
function tyMult(atk, defs) {
  const c = tyChart()[atk];
  if (!c) return 1;
  let m = 1;
  for (const d of defs) {
    if (c[2].includes(d)) return 0;
    if (c[0].includes(d)) m *= 2;
    else if (c[1].includes(d)) m *= 0.5;
  }
  return m;
}
/* PT 한 벌의 타입 일관성: 구성·공통 약점·못 막는 타입 */
function ptTypeReport(t) {
  const ps = t.pokemon.filter(p => canSeeMon(t, p));
  const n = ps.length;
  const cnt = {},
    who = {};
  const atkTypes = Object.keys(tyChart());
  const defs = ps.map(p => [...tyParts(p.t1), ...tyParts(p.t2)].filter((x, i, a) => a.indexOf(x) === i));
  ps.forEach((p, i) => {
    for (const x of defs[i]) {
      cnt[x] = (cnt[x] || 0) + 1;
      (who[x] = who[x] || []).push(p.name || '(이름 없음)');
    }
  });
  const comp = Object.keys(cnt)
    .sort((a, b) => cnt[b] - cnt[a] || KO.compare(a, b))
    .map(x => ({ x, n: cnt[x], who: who[x] }));
  const weak = [],
    open = [];
  for (const a of atkTypes) {
    const w = [],
      r = [];
    ps.forEach((p, i) => {
      if (!defs[i].length) return;
      const mu = tyMult(a, defs[i]);
      if (mu >= 2) w.push(p.name || '(이름 없음)');
      if (mu < 1) r.push(p.name || '(이름 없음)');
    });
    if (w.length >= 2 || (n > 0 && w.length === n)) weak.push({ x: a, n: w.length, who: w });
    if (!r.length && n) open.push(a);
  }
  weak.sort((a, b) => b.n - a.n || KO.compare(a.x, b.x));
  return { n, kinds: comp.length, comp, weak, open, typed: defs.filter(d => d.length).length };
}
function ptTypeCard(t) {
  const r = ptTypeReport(t);
  const nm = esc(t.name || '트레이너');
  if (!r.n)
    return `<div class="ptc"><div class="ptch"><button type="button" class="lk" data-yact="open" data-v="${esc(t.id)}">${nm}</button><span class="small faint">포켓몬 없음</span></div></div>`;
  const half = Math.max(2, Math.ceil(r.n / 2));
  const weakTxt = r.weak.length
    ? r.weak
        .map(
          w =>
            `<span class="cb ${w.n >= half ? 'bad' : ''}" title="${w.who.map(esc).join('\n')}">${tchip(w.x)}<b>${w.n}</b>${w.n === r.n ? '<small>전원</small>' : ''}</span>`
        )
        .join('')
    : '<span class="small ok">2체 이상이 같이 약한 타입 없음</span>';
  const openTxt = r.open.length ? r.open.map(tchip).join('') : '<span class="small ok">모든 타입을 누군가는 반감·무효로 받습니다</span>';
  return `<div class="ptc"><div class="ptch"><button type="button" class="lk" data-yact="open" data-v="${esc(t.id)}" title="캐릭터 시트에서 열기">${nm}</button><span class="small muted">${r.n}체 · 타입 ${r.kinds}종${t.solo ? ' · 1인 기준 (' + soloN(t) + '체)' : ''}${isMisag(t) ? ' · 미사그 (4+2)' + (misagGrade(t) ? ' · 대가 ' + misagGrade(t) : '') : ''}${r.typed < r.n ? ` · 타입 미입력 ${r.n - r.typed}체` : ''}</span><span class="ptstrip">${t.pokemon
    .map(p => {
      const a = typeInfo(tyParts(p.t1)[0]),
        b = typeInfo(tyParts(p.t2)[0]) || a;
      return `<i style="background:linear-gradient(135deg,${(a && safeCss(a[1])) || 'var(--sunk2)'} 50%,${(b && safeCss(b[1])) || 'var(--sunk2)'} 50%)" title="${esc(p.name || '')} · ${esc([p.t1, p.t2].filter(x => x && x !== '-').join('/'))}"></i>`;
    })
    .join('')}</span></div>
  <div class="ptcr"><span class="k">구성</span><span class="v">${r.comp.map(e => `<span class="cb" title="${e.who.map(esc).join('\n')}">${tchip(e.x)}<b>${e.n}</b></span>`).join('')}</span></div>
  <div class="ptcr"><span class="k">공통 약점</span><span class="v">${weakTxt}</span></div>
  <div class="ptcr"><span class="k">못 막는 타입</span><span class="v">${openTxt}</span></div></div>`;
}
/* 10-24 망령: 캐릭터 시트 PT 기술점 칸 「🛡 타입 일관성」 — 지금 PT 카드 + 보완 후보(공통 약점 · 못 막는 타입을 반감·무효로 받는 단일 타입) */
function ptTypeFill(t) {
  const r = ptTypeReport(t);
  const tg = [...new Set([...r.weak.map(w => w.x), ...r.open])];
  if (!tg.length) return { tg, list: [] };
  const wk = new Set(r.weak.map(w => w.x));
  const list = Object.keys(tyChart())
    .map(d => {
      const cov = tg.filter(a => tyMult(a, [d]) < 1);
      const worse = [...wk].filter(a => tyMult(a, [d]) >= 2);
      return { d, cov, worse };
    })
    .filter(x => x.cov.length)
    .sort((a, b) => b.cov.length - b.worse.length - (a.cov.length - a.worse.length) || b.cov.length - a.cov.length || KO.compare(a.d, b.d))
    .slice(0, 6);
  return { tg, list };
}
function ptTypeModal(t) {
  const r = ptTypeReport(t);
  const f = ptTypeFill(t);
  const fill = !r.n
    ? ''
    : !f.tg.length
      ? '<p class="small ok" style="margin:0">공통 약점도 못 막는 타입도 없어서 따로 보완할 곳이 없습니다</p>'
      : f.list.length
        ? `<div class="ptfill">${f.list.map(x => `<div class="ptcr"><span class="k">${tchip(x.d)}</span><span class="v"><span class="small muted">막아 줌</span>${x.cov.map(tchip).join('')}${x.worse.length ? `<span class="small warn" style="margin-left:4px">겹치는 약점</span>${x.worse.map(tchip).join('')}` : ''}</span></div>`).join('')}</div>`
        : '<p class="small muted" style="margin:0">단일 타입 하나로 막을 수 있는 게 없습니다</p>';
  const l =
    openModal(`<div class="mhead"><h2>타입 일관성 · ${esc(t.name || '트레이너')}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="mbody">${ptTypeCard(t)}
  ${r.n ? `<h3 class="small" style="margin:12px 0 6px">보완 후보 <span class="faint" style="font-weight:400">공통 약점 · 못 막는 타입을 반감·무효로 받는 타입 (막는 수 − 겹치는 약점 순)</span></h3>${fill}` : ''}
  <p class="small faint" style="margin:10px 0 0">원작 18타입 상성 · 타입1·타입2만 봅니다. 타입 탭에서 다른 트레이너와 같이 볼 수 있습니다.</p></div>`);
  l.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-yact="open"]')) closeModal();
  });
}
function renderType() {
  const root = $('#v-type');
  if (!root) return;
  const o = tyOpt();
  const folders = S.folders.filter(f => S.trainers.some(t => tFolder(t) === f.id));
  const hasNone = S.trainers.some(t => !tFolder(t));
  const tsel = o.scope.startsWith('t:') ? o.scope.slice(2) : '';
  if (tsel && !S.trainers.some(t => t.id === tsel)) o.scope = '';
  if (o.scope && !tsel && o.scope !== '_none' && !S.folders.some(f => f.id === o.scope)) o.scope = '';
  const inScope = t => !o.scope || (tsel ? t.id === tsel : o.scope === '_none' ? !tFolder(t) : tFolder(t) === o.scope);
  const groups = [];
  for (const f of S.folders) {
    if (!fVis(f)) continue;
    const ts = S.trainers.filter(t => tFolder(t) === f.id && inScope(t) && tVis(t));
    if (ts.length) groups.push([f.name || '이름 없는 폴더', ts]);
  }
  {
    const ts = S.trainers.filter(t => !tFolder(t) && inScope(t) && tVis(t));
    if (ts.length) groups.push([S.folders.length ? '폴더 없음' : '', ts]);
  }
  const base = S.db.types.slice(0, TY_BASE).map(x => x[0]);
  const rows = [];
  const tot = {};
  const names = {};
  let mons = 0,
    slots = 0;
  const combos = new Map();
  for (const [, ts] of groups)
    for (const t of ts) {
      const r = { t, c: {}, n: t.pokemon.length, mn: {} };
      for (const p of t.pokemon) {
        const ty = tyMonTypes(p, o);
        mons++;
        if (!ty.length) continue;
        const w = o.mode === 'mon' ? 1 / ty.length : 1;
        for (const x of ty) {
          r.c[x] = (r.c[x] || 0) + w;
          tot[x] = (tot[x] || 0) + w;
          slots += w;
          (r.mn[x] = r.mn[x] || []).push(p.name || '(이름 없음)');
          (names[x] = names[x] || []).push((p.name || '(이름 없음)') + ' · ' + (t.name || '트레이너'));
        }
        const ck = [...tyParts(p.t1), ...tyParts(p.t2)].filter((x, i, a) => a.indexOf(x) === i);
        if (ck.length) {
          const key = ck.join('/');
          const e = combos.get(key) || { k: ck, n: 0, who: [] };
          e.n++;
          e.who.push((p.name || '(이름 없음)') + ' · ' + (t.name || '트레이너'));
          combos.set(key, e);
        }
      }
      rows.push(r);
    }
  const extra = Object.keys(tot)
    .filter(x => !base.includes(x))
    .sort((a, b) => KO.compare(a, b));
  const cols = base.concat(extra);
  const used = base.filter(x => tot[x] > 0).length;
  const avg = slots / TY_BASE;
  const missing = base.filter(x => !tot[x]);
  const many = avg > 0 ? cols.filter(x => (tot[x] || 0) >= avg * 2 && (tot[x] || 0) >= 2) : [];
  const few = base.filter(x => tot[x] > 0 && tot[x] <= Math.max(1, avg / 2));
  const order = o.sort === 'cnt' ? cols.slice().sort((a, b) => (tot[b] || 0) - (tot[a] || 0) || cols.indexOf(a) - cols.indexOf(b)) : cols;
  const mx = Math.max(1, ...cols.map(x => tot[x] || 0));
  const seg = (act, cur, list, label) =>
    `<span class="tyseg" role="radiogroup" aria-label="${esc(label)}">${list.map(([v, l]) => `<button type="button" role="radio" aria-checked="${cur === v}" data-yact="${act}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</span>`;
  const scopes = [['', '전체']]
    .concat(folders.map(f => [f.id, f.name || '이름 없는 폴더']))
    .concat(hasNone && S.folders.length ? [['_none', '폴더 없음']] : []);
  const scopeCur = tsel ? 't' : o.scope;
  const bar = x => {
    const v = tot[x] || 0;
    return `<div class="tybar ${v ? '' : 'zero'}" title="${esc(x)} ${tyFmt(v)} · ${tyPct(v, slots)}${names[x] ? '\n' + names[x].map(esc).join('\n') : ''}"><span>${tchip(x)}</span><span class="tr"><span class="fl" style="width:${((v / mx) * 100).toFixed(1)}%;background:${(typeInfo(x) && safeCss(typeInfo(x)[1])) || 'var(--muted)'}"></span>${avg > 0 && !extra.includes(x) ? `<span class="avg" style="left:${Math.min(100, (avg / mx) * 100).toFixed(1)}%"></span>` : ''}</span><span class="nv">${tyFmt(v)}<span>${tyPct(v, slots)}</span></span></div>`;
  };
  const cmx = Math.max(1, ...rows.flatMap(r => cols.map(x => r.c[x] || 0)));
  const cell = (r, x) => {
    const v = r.c[x] || 0;
    if (!v) return `<td class="c z">·</td>`;
    const a = Math.round(14 + (v / cmx) * 40);
    return `<td class="c" style="background:color-mix(in srgb,var(--blue) ${a}%,transparent)" title="${esc(r.t.name || '트레이너')} · ${esc(x)} ${tyFmt(v)}\n${(r.mn[x] || []).map(esc).join(', ')}">${tyFmt(v)}</td>`;
  };
  const head = `<tr><th class="tn">트레이너</th>${cols.map(x => `<th>${tchip(x)}</th>`).join('')}<th class="n">포켓몬</th><th class="n">타입 종류</th></tr>`;
  let body = '';
  for (const [gn, ts] of groups) {
    if (gn && groups.length > 1) body += `<tr class="tyfh"><td class="tn">${esc(gn)}</td><td colspan="${cols.length + 2}"></td></tr>`;
    for (const t of ts) {
      const r = rows.find(z => z.t === t);
      const kinds = cols.filter(x => r.c[x]).length;
      body += `<tr><td class="tn"><button type="button" class="lk" data-yact="open" data-v="${esc(t.id)}" title="캐릭터 시트에서 열기">${esc(t.name || '트레이너')}</button></td>${cols.map(x => cell(r, x)).join('')}<td class="n">${r.n}</td><td class="n">${kinds}</td></tr>`;
    }
  }
  const foot = `<tfoot><tr><td class="tn">합계</td>${cols.map(x => `<td>${tyFmt(tot[x] || 0)}</td>`).join('')}<td class="n">${mons}</td><td class="n">${used}</td></tr><tr><td class="tn">비율</td>${cols.map(x => `<td class="small">${tot[x] ? tyPct(tot[x], slots) : '-'}</td>`).join('')}<td></td><td></td></tr></tfoot>`;
  const cl = [...combos.values()].sort((a, b) => b.n - a.n || KO.compare(a.k.join('/'), b.k.join('/')));
  const empty = !mons;
  root.innerHTML = `<div class="intro"><h1>타입 배분</h1><p>트레이너별 포켓몬 타입 현황입니다. 캐릭터 시트의 타입1·타입2(·타입3)를 그대로 셉니다. 막대의 점선은 18타입에 고르게 나눴을 때의 평균입니다. 칸에 마우스를 올리면 해당 포켓몬이 보입니다.</p></div>
 <div class="tyctl"><span><span class="lab">범위</span>${seg('scope', scopeCur, scopes, '범위')}</span>
  <span><span class="lab">세는 방법</span>${seg(
    'mode',
    o.mode,
    [
      ['slot', '타입마다 1'],
      ['mon', '포켓몬당 1']
    ],
    '세는 방법'
  )}</span>
  <span><span class="lab">정렬</span>${seg(
    'sort',
    o.sort,
    [
      ['cnt', '많은 순'],
      ['dex', '타입 순']
    ],
    '정렬'
  )}</span>
  <label class="small row" style="gap:4px"><input type="checkbox" data-yact="t3" ${o.t3 ? 'checked' : ''}>타입3 포함</label>
  <label class="small row" style="gap:4px"><input type="checkbox" data-yact="tera" ${o.tera ? 'checked' : ''}>테라스탈 포함</label>
  <span><span class="lab">트레이너</span><select data-ysel="trainer" style="max-width:220px"><option value="">전체 (폴더 범위)</option>${(S.folders
    .length
    ? [
        ...S.folders.filter(fVis).map(f => [f.name || '이름 없는 폴더', S.trainers.filter(t => tFolder(t) === f.id && tVis(t))]),
        ['폴더 없음', S.trainers.filter(t => !tFolder(t) && tVis(t))]
      ]
    : [['', S.trainers.filter(tVis)]]
  )
    .filter(([, ts]) => ts.length)
    .map(
      ([g, ts]) =>
        (g ? `<optgroup label="${esc(g)}">` : '') +
        ts.map(t => `<option value="t:${esc(t.id)}" ${o.scope === 't:' + t.id ? 'selected' : ''}>${esc(t.name || '트레이너')}</option>`).join('') +
        (g ? '</optgroup>' : '')
    )
    .join('')}</select></span></div>
 ${(() => {
   const all = groups.flatMap(([, ts]) => ts);
   const picked = tsel ? all : all.filter(t => o.pick.includes(t.id));
   return `<div class="panel" style="margin-bottom:12px"><h3>PT별 타입 일관성 <span class="small muted" style="font-weight:400">타입 구성과 공통 약점 (원작 18타입 상성 · 타입1·타입2만)</span></h3>
  <p class="small faint" style="margin:2px 0 8px">보고 싶은 트레이너를 골라 주세요. 「구성」은 PT 안의 타입별 마릿수, 「공통 약점」은 2체 이상이 함께 2배 이상으로 맞는 공격 타입, 「못 막는 타입」은 PT의 누구도 반감·무효로 받지 못하는 공격 타입입니다.</p>
  ${tsel ? '' : `<div class="tchips" style="margin-bottom:8px">${all.map(t => `<button type="button" class="${o.pick.includes(t.id) ? 'on' : ''}" data-yact="pick" data-v="${esc(t.id)}">${esc(t.name || '트레이너')}<span class="faint"> ${t.pokemon.length}</span></button>`).join('')}${all.length > 1 ? `<button type="button" class="ghost" data-yact="pickAll">모두</button><button type="button" class="ghost" data-yact="pickNone">지우기</button>` : ''}</div>`}
  ${picked.length ? `<div class="ptcs">${picked.map(ptTypeCard).join('')}</div>` : `<div class="empty">위에서 트레이너를 고르면 그 PT의 타입 일관성이 여기에 뜹니다.</div>`}</div>`;
 })()}
 ${
   empty
     ? `<div class="empty">${rows.length ? '이 범위의 트레이너에게 아직 포켓몬 시트가 없습니다. 캐릭터 시트에서 포켓몬을 추가하고 타입을 고르면 여기에 바로 집계됩니다.' : '이 범위에 트레이너가 없습니다.'}</div>`
     : `
 <div class="tystats"><div class="tystat"><div class="k">트레이너</div><div class="v">${rows.length}<small>명</small></div></div>
  <div class="tystat"><div class="k">포켓몬</div><div class="v">${mons}<small>체</small></div></div>
  <div class="tystat"><div class="k">${o.mode === 'mon' ? '타입 점수 합' : '타입 슬롯'}</div><div class="v">${tyFmt(slots)}</div></div>
  <div class="tystat"><div class="k">쓰인 타입</div><div class="v">${used}<small>/ 18</small></div></div>
  <div class="tystat"><div class="k">타입당 평균</div><div class="v">${avg.toFixed(1)}</div></div></div>
 <div class="tynotes">
  ${missing.length ? `<div class="tynote"><b>아직 없는 타입 ${missing.length}</b>${missing.map(tchip).join('')}</div>` : `<div class="tynote"><b>18타입이 모두 한 번 이상 나왔습니다.</b></div>`}
  ${many.length ? `<div class="tynote"><b>평균의 2배 이상</b>${many.map(x => tchip(x) + `<span class="small muted">${tyFmt(tot[x])}</span>`).join('')}</div>` : ''}
  ${few.length ? `<div class="tynote"><b>평균의 절반 이하</b>${few.map(x => tchip(x) + `<span class="small muted">${tyFmt(tot[x])}</span>`).join('')}</div>` : ''}
 </div>
 <div class="tygrid"><div class="panel"><h3>전체 타입 분포${(() => {
   const z = order.filter(x => !(tot[x] > 0)).length;
   return z
     ? `<span class="sp"></span><button type="button" class="btn sm ghost" data-yact="zero" data-v="${o.zero ? '' : '1'}" aria-pressed="${!!o.zero}" title="0 인 타입 막대 보이기 · 숨기기">${o.zero ? '0 인 타입 숨기기' : `0 인 타입 ${z}개 보기`}</button>`
     : '';
 })()}</h3><div class="tybars">${
   order
     .filter(x => o.zero || tot[x] > 0)
     .map(bar)
     .join('') || '<div class="small faint">아직 타입이 없습니다</div>'
 }</div>${!o.zero && order.some(x => !(tot[x] > 0)) ? `<p class="small faint" style="margin:6px 0 0">0 인 타입 ${order.filter(x => !(tot[x] > 0)).length}개는 숨겼습니다 — 위 「아직 없는 타입」 칩에 있어요</p>` : ''}</div>
  <div class="panel"><h3>타입 조합 <span class="small muted">(타입1/타입2)</span></h3><p class="small faint" style="margin:2px 0 0">같은 조합이 2체 이상이면 붉게 표시합니다.</p><div class="tycombo">${cl.map(e => `<span class="cb ${e.n > 1 ? 'dup' : ''}" title="${e.who.map(esc).join('\n')}">${e.k.map(tchip).join('')}<b>${e.n}</b></span>`).join('') || '<span class="small faint">없음</span>'}</div></div></div>
 <div class="panel"><h3>트레이너별 현황</h3><div class="tw"><table class="tymx"><thead>${head}</thead><tbody>${body}</tbody>${foot}</table></div></div>`
 }`;
}
$('#v-type').addEventListener('click', e => {
  const b = e.target.closest('[data-yact]');
  if (!b || b.tagName === 'INPUT') return;
  const o = tyOpt(),
    a = b.dataset.yact,
    v = b.dataset.v;
  if (a === 'open') {
    const t = S.trainers.find(x => x.id === v);
    if (!t) return;
    t.open = true;
    showTab('char');
    setTimeout(() => {
      const el = document.getElementById('tr-' + t.id);
      if (el) el.scrollIntoView({ block: 'start' });
    }, 30);
    return;
  }
  if (a === 'pick') {
    const i = o.pick.indexOf(v);
    if (i < 0) o.pick.push(v);
    else o.pick.splice(i, 1);
    save();
    renderType();
    return;
  }
  if (a === 'pickAll') {
    o.pick = S.trainers.map(t => t.id);
    save();
    renderType();
    return;
  }
  if (a === 'pickNone') {
    o.pick = [];
    save();
    renderType();
    return;
  }
  if (a === 'zero') {
    o.zero = v ? 1 : 0;
    save();
    renderType();
    return;
  } /* 11-03 (20번 검토 연출 5): 0 인 타입 막대는 숨기고 「전부 보기」 */
  if (a === 'scope' || a === 'mode' || a === 'sort') {
    o[a] = v;
    save();
    renderType();
  }
});
$('#v-type').addEventListener('change', e => {
  const a = e.target.dataset.yact;
  if (a === 't3' || a === 'tera') {
    tyOpt()[a] = e.target.checked ? 1 : 0;
    save();
    renderType();
  }
  if (e.target.dataset.ysel === 'trainer') {
    tyOpt().scope = e.target.value || '';
    save();
    renderType();
  }
});
function showTab(tab) {
  if (!$('#v-' + tab)) tab = 'char';
  S.ui.tab = tab;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#v-char').hidden = tab !== 'char';
  $('#v-type').hidden = tab !== 'type';
  $('#v-db').hidden = tab !== 'db';
  $('#v-tbl').hidden = tab !== 'tbl';
  {
    const vn = $('#v-notes');
    if (vn) vn.hidden = tab !== 'notes';
  }
  {
    const vr = $('#v-rule');
    if (vr) vr.hidden = tab !== 'rule';
  }
  {
    const vd = $('#v-dg');
    if (vd) vd.hidden = tab !== 'dg';
  }
  refreshAll();
  save();
  MKROOT().scrollTo(0, 0);
}
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]');
  if (b) showTab(b.dataset.tab);
});
/* 좁은 화면: 파일 메뉴(엑셀·백업)는 「파일」 버튼으로 펼친다 */
const MTOP = () => $('[data-toolsbtn]').closest('.top');
function toolsOpen(on) {
  const top = MTOP();
  top.classList.toggle('tools-open', on);
  $('[data-toolsbtn]').setAttribute('aria-expanded', on);
}
document.addEventListener('click', e => {
  const tb = e.target.closest('[data-toolsbtn]');
  if (tb) {
    toolsOpen(!MTOP().classList.contains('tools-open'));
    return;
  }
  if (MTOP().classList.contains('tools-open') && (!e.target.closest('.tools') || e.target.closest('.tools .btn')))
    setTimeout(() => toolsOpen(false), 0);
});
/* 버튼이 아닌 줄(포켓몬 머리·포텐셜 줄·검색 결과·파일 라벨)도 Enter·Space로 누를 수 있게 */
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-kbd]') && !e.repeat) {
    e.preventDefault();
    e.target.click();
  }
});

/* ── 조각 16_backup_history.js — 백업 · 엑셀 · 변경 이력 ── */
/* ---------- 백업 · 엑셀 ---------- */
function customDB() {
  const o = {};
  for (const k in DBS) o[k] = S.db[k].filter(r => S.custom[k].includes(r[DBS[k].key]));
  return o;
}
function backupObj() {
  return {
    app: 'mangketmon-maker',
    v: 3,
    saved: new Date().toISOString(),
    trainers: S.trainers,
    folders: S.folders.map(folderOut),
    custom: S.custom,
    customRows: customDB(),
    dbEdits: [...dbEditDocs().values()],
    ban: S.db.ban ?? '',
    tpl: S.db.tpl,
    tplV: S.db.tplV || 0,
    tags: S.db.tags,
    tagsV: S.db.tagsV || 0,
    stpl: S.db.stpl,
    stplV: S.db.stplV || 0,
    oldSock: S.db.oldSock,
    ptItems: S.db.ptItems,
    ptiV: S.db.ptiV || 0,
    pride: S.db.pride,
    prideExV: S.db.prideExV || 0,
    ilock: S.db.ilock || [],
    soloSock: S.db.soloSock || clone(SOLO_SOCK_DEF),
    tplSoloV: S.db.tplSoloV || 0,
    rules: RULES()
  };
}
const folderOut = f => {
  const o = { id: f.id, name: f.name || '' };
  if (f.parent) o.parent = f.parent;
  if (f.deco && typeof f.deco === 'object' && Object.keys(f.deco).length) o.deco = clone(f.deco);
  if (f.priv) o.priv = true;
  if (f.rule) o.rule = f.rule;
  if (f.owner) {
    o.owner = f.owner;
    o.ownerName = f.ownerName || '';
  }
  if (Array.isArray(f.co) && f.co.length) o.co = clone(f.co);
  return o;
};
/* dbEdits: 원본 DB와 다른 행(수정·추가·삭제). 덮어쓰기는 원본에서 다시 짓고, 추가는 지금 DB 위에 얹는다 */
/* 11-06 감우: 기본 DB 에 칸이 새로 생겼을 때(특성 「구분」 · 「비고」) 예전에 고친 행(칸이 모자람)이 그 칸을 빈칸으로 덮지 않게 — 모자란 끝 칸만 기본 행에서 채운다 */
const padRow = (row, base) => {
  const r = clone(row);
  if (Array.isArray(base)) for (let j = r.length; j < base.length; j++) r[j] = base[j];
  return r;
};
function applyDbEdits(edits, fromDefault) {
  for (const k in DBS) {
    const eds = edits.filter(d => d && d.kind === k);
    if (!eds.length && !fromDefault) continue;
    const K = DBS[k].key;
    let rows = fromDefault ? clone(DEF[k] || []) : S.db[k];
    const cust = new Set(fromDefault ? [] : S.custom[k] || []);
    for (const d of eds) {
      const i = rows.findIndex(r => r[K] === d.key);
      if (d.deleted) {
        if (i >= 0) rows.splice(i, 1);
        cust.delete(d.key);
        continue;
      }
      if (!Array.isArray(d.row)) continue;
      if (i >= 0) rows[i] = padRow(d.row, rows[i]);
      else rows.splice(d.pos >= 0 ? Math.min(d.pos, rows.length) : 0, 0, clone(d.row));
      if (d.custom) cust.add(d.key);
    }
    S.db[k] = rows;
    S.custom[k] = [...cust];
  }
}
const freshIds = list =>
  list.map(t => {
    t.id = uid();
    (t.pokemon || []).forEach(p => {
      p.id = uid();
    });
    return t;
  });
function restore(o, mode) {
  if (!o || o.app !== 'mangketmon-maker') {
    if (o && o.db && o.trainers) {
      const tr = (o.trainers || []).map(fixT);
      if (mode === 'add') {
        S.trainers = S.trainers.concat(freshIds(tr));
      } else {
        S.db = o.db;
        for (const k in DEF) if (!S.db[k]) S.db[k] = clone(DEF[k]);
        if (!S.db.tags) S.db.tags = clone(TAGS_DEF);
        if (!S.db.tpl) S.db.tpl = clone(TPL_DEF);
        S.trainers = tr;
      }
    } else throw new Error('형식');
  } else {
    if (Array.isArray(o.dbEdits)) applyDbEdits(o.dbEdits, mode !== 'add');
    if (o.ban != null && mode !== 'add') S.db.ban = o.ban;
    for (const k in DBS) {
      for (const r of (o.customRows && o.customRows[k]) || []) {
        const key = r[DBS[k].key];
        const i = S.db[k].findIndex(x => x[DBS[k].key] === key);
        if (i >= 0) S.db[k][i] = r;
        else S.db[k].unshift(r);
        if (!S.custom[k].includes(key)) S.custom[k].push(key);
      }
    }
    if (o.tpl) {
      S.db.tpl = o.tpl;
      if (o.tplSoloV != null) S.db.tplSoloV = +o.tplSoloV || 0;
    }
    if (o.soloSock && typeof o.soloSock === 'object') S.db.soloSock = o.soloSock;
    if (o.rules && typeof o.rules === 'object') S.db.rules = o.rules;
    if (o.tags) S.db.tags = o.tags;
    if (o.stpl) {
      S.db.stpl = stplMigrate(o.stpl, o.stplV);
      S.db.stplV = STPL_V;
    }
    if (o.oldSock != null) S.db.oldSock = o.oldSock;
    if (o.ptItems) S.db.ptItems = o.ptItems;
    if (o.pride) {
      S.db.pride = o.pride;
      S.db.prideExV = o.prideExV || 0;
      prideMigrate(S.db);
    }
    if (Array.isArray(o.ilock)) S.db.ilock = o.ilock;
    if (Array.isArray(o.folders)) {
      const fs = o.folders
        .filter(f => f && f.id)
        .map(f =>
          folderOut({
            id: String(f.id),
            name: String(f.name || ''),
            parent: f.parent ? String(f.parent) : '',
            deco: f.deco && typeof f.deco === 'object' ? f.deco : null,
            priv: !!f.priv,
            owner: f.owner ? String(f.owner) : '',
            ownerName: String(f.ownerName || ''),
            co: Array.isArray(f.co) ? f.co.filter(c => c && c.h).map(c => ({ h: String(c.h), n: String(c.n || '') })) : []
          })
        );
      if (mode === 'add') {
        for (const f of fs) if (!S.folders.some(x => x.id === f.id)) S.folders.push(f);
      } else S.folders = fs;
    }
    tplNormalize(S.db);
    const tr = (o.trainers || []).map(fixT);
    S.trainers = mode === 'add' ? S.trainers.concat(freshIds(tr)) : tr;
  }
  S.trainers.forEach(fixT);
  dedupeIds();
  reindex();
  save(true);
  refreshAll();
}
/* 백업 불러오기: 바뀌는 내용 미리보기 · 「지금 목록에 추가」가 빨간 기본 버튼 · 덮어쓰기는 두 번 눌러야 함 · 불러오기 전 지금 데이터 자동 백업 */
function impStamp() {
  const d = new Date(),
    p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
async function impAutoBackup() {
  const j = JSON.stringify(backupObj());
  try {
    localStorage.setItem('mkm_auto_backup_before_import', j);
  } catch (e) {}
  await saveFile(`망켓몬_제작기_자동백업_${impStamp()}.json`, j);
}
function impDiff(o) {
  const ft = o && Array.isArray(o.trainers) ? o.trainers : [],
    cur = S.trainers;
  const pk = l => l.reduce((n, t) => n + ((t && t.pokemon) || []).length, 0);
  const trl = l =>
    l.length
      ? '<ul class="impl">' +
        l
          .map(t => `<li>${esc((t && t.name) || '(이름 없음)')} <span class="muted small">· 포켓몬 ${((t && t.pokemon) || []).length}</span></li>`)
          .join('') +
        '</ul>'
      : '<div class="muted small">없음</div>';
  const fe = o && Array.isArray(o.dbEdits) ? o.dbEdits.filter(d => d && DBS[d.kind]) : [];
  const fk = new Set(fe.map(d => d.kind + '|' + d.key));
  const edl = (d, base) => {
    const K = DBS[d.kind].key,
      has = (base[d.kind] || []).some(r => r[K] === d.key);
    return `<li>${esc(DBS[d.kind].t)} 「${esc(d.key)}」 <b>${d.deleted ? '삭제' : has ? '수정' : '추가'}</b></li>`;
  };
  const cr = [];
  if (o && o.customRows)
    for (const k in DBS) for (const r of o.customRows[k] || []) cr.push(`<li>${esc(DBS[k].t)} 「${esc(r[DBS[k].key])}」 <b>직접 추가한 줄</b></li>`);
  const SETN = {
    tpl: '랭크별 기초 템플릿',
    tags: '포텐셜 태그 사전',
    stpl: '포켓몬 시트 템플릿',
    oldSock: '『올드 타입』 PT 기술점',
    soloSock: '1인 기준 (2체) PT 기술점',
    ptItems: '트레이너 포인트 항목',
    pride: '프라이드 규칙',
    ilock: '소지품 해금 표',
    rules: '룰 상수 (자질 투자 · 포텐셜 개수 · 상성표)'
  };
  const sets = Object.keys(SETN)
    .filter(k => o && o[k] != null)
    .map(k => SETN[k]);
  const lost = [...dbEditDocs().values()].filter(d => !fk.has(d.kind + '|' + d.key) && DBS[d.kind]);
  const DEFB = {};
  for (const k in DBS) DEFB[k] = DEF[k] || [];
  const det = (title, n, body, open) => `<details class="impd"${open ? ' open' : ''}><summary>${title} <b>${n}</b></summary>${body}</details>`;
  const ul = a => (a.length ? '<ul class="impl">' + a.join('') + '</ul>' : '<div class="muted small">없음</div>');
  const add =
    det('추가되는 트레이너', ft.length + '명', trl(ft), true) +
    det('바뀌는 DB 줄', fe.length + cr.length + '줄', ul(fe.map(d => edl(d, S.db)).concat(cr)), fe.length + cr.length <= 30) +
    (sets.length ? det('파일 값으로 바뀌는 설정', sets.length + '종', ul(sets.map(s => `<li>${esc(s)}</li>`)), false) : '') +
    '<div class="small" style="margin-top:4px">지워지는 트레이너 <b>없음</b></div>';
  const rep =
    det('<span class="impbad">지워지는 지금 트레이너</span>', cur.length + '명', trl(cur), true) +
    det('새로 들어오는 트레이너', ft.length + '명', trl(ft), false) +
    det(
      '<span class="impbad">사라지는 지금 DB 수정</span>',
      lost.length + '줄',
      ul(lost.map(d => `<li>${esc(DBS[d.kind].t)} 「${esc(d.key)}」</li>`)),
      false
    ) +
    det('파일에서 들어오는 DB 줄', fe.length + cr.length + '줄', ul(fe.map(d => edl(d, DEFB)).concat(cr)), false);
  return { ft: ft.length, fp: pk(ft), cur: cur.length, cp: pk(cur), add, rep };
}
function chooseMode(o) {
  return new Promise(res => {
    const D = impDiff(o);
    let armed = false;
    const l = openModal(
      `<div class="mhead"><h2>백업 불러오기</h2></div><div class="mbody">
<p style="margin:0 0 8px">파일: 트레이너 <b>${D.ft}</b>명 · 포켓몬 <b>${D.fp}</b>마리${o && o.saved ? ` <span class="muted small">(${esc(String(o.saved).replace('T', ' ').slice(0, 16))} 저장)</span>` : ''}<br>지금: 트레이너 <b>${D.cur}</b>명 · 포켓몬 <b>${D.cp}</b>마리</p>
<div class="impbox"><div class="imph">「지금 목록에 추가」를 누르면</div>${D.add}</div>
<div class="impbox"><div class="imph impbad">「전체 덮어쓰기」를 누르면</div>${D.rep}</div>
<p class="small muted" style="margin:8px 0 0">어느 쪽을 눌러도, 불러오기 전에 지금 데이터를 「망켓몬_제작기_자동백업_날짜.json」 파일로 먼저 저장합니다.</p></div>
<div class="mfoot"><button class="btn" data-m="">취소</button><span class="sp"></span><button class="btn" data-m="replace">전체 덮어쓰기</button><button class="btn impadd" data-m="add" autofocus>지금 목록에 추가</button></div>`,
      { wide: true, onClose: () => res('') }
    );
    l.addEventListener('click', e => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      const m = b.dataset.m;
      if (m === 'replace' && !armed) {
        armed = true;
        b.classList.add('impbadbtn');
        b.textContent = D.cur ? `정말 덮어쓰기? (지금 트레이너 ${D.cur}명 삭제)` : '정말 덮어쓰기?';
        return;
      }
      layers[layers.length - 1].onClose = null;
      closeModal();
      res(m);
    });
  });
}
/* 「파일 ▾」 메뉴의 단추 → 하는 일 */
const FILE_ACTS = {
  bakOut: () => saveFile('망켓몬_제작기_백업.json', JSON.stringify(backupObj())),
  xlsxOut: () => exportXlsx(),
  deleted: () => openDeleted(),
  images: () => openImages(),
  tidyFx: () => openTidyFx()
};
document.addEventListener('click', e => {
  const b = e.target.closest('#tools [data-act]');
  const go = b && FILE_ACTS[b.dataset.act];
  if (go) go();
});
/* ---------- 11-03 변경 이력 · 최근 지운 것 (supabase/patch_2026-11-03_제작기.sql 의 보안 정의자 RPC) ---------- */
const RPC_HINT = '공유 DB 에 패치 SQL(supabase/patch_2026-11-03_제작기.sql)을 실행해야 쓸 수 있는 기능입니다';
async function shRpc(name, args) {
  if (!SH.on || !SH.db || !SH.db.rpc) throw Object.assign(new Error('공유 DB 에 연결되어 있지 않습니다'), { code: 'no_share' });
  return await SH.db.rpc(name, args);
}
const rpcMsg = e =>
  e && e.code === 'no_rpc'
    ? RPC_HINT
    : e && e.code === 'no_share'
      ? '공유 DB 에 연결되어 있지 않습니다'
      : '불러오지 못했습니다: ' + ((e && e.message) || e);
const fmtAt = t => {
  const d = new Date(t);
  return isNaN(d) ? String(t || '') : d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};
/* 12-29 망령 「오히려 DB가 관리 더 중요해」: 그 판을 쓴(지운 것이면 지운) 계정 이름 */
const byWho = who => (who ? ` <span class="muted">· ${esc(who)}</span>` : '');
const OP_KO = { UPDATE: '고침', DELETE: '삭제', SNAPSHOT: '되돌리기 전' };
function histSummary(kind, doc) {
  const d = (doc && doc.data) || {};
  try {
    if (kind === 'trainers')
      return `${d.name || '이름 없음'} · 포켓몬 ${(d.pids || []).length}체${
        d.ranks
          ? ` · ${Object.entries(d.ranks)
              .filter(([, v]) => v)
              .map(([k, v]) => k[0] + v)
              .join(' ')}`
          : ''
      }`;
    if (kind === 'pokemon') {
      const b = (d.base || []).map(v => +v || 0);
      return `${d.name || '이름 없음'} · 종족치 합 ${b.reduce((a, v) => a + v, 0)} · 기술 ${(d.moves || []).filter(m => m && m.name).length} · 포텐셜 ${(d.pots || []).filter(x => x && x !== '-').length}${d.ability ? ' · ' + d.ability : ''}${d.item ? ' · ' + d.item : ''}`;
    }
    if (kind === 'folders') return `${doc.name || '이름 없는 폴더'}`;
  } catch (e) {}
  return '';
}
async function openHistory(kind, id, label) {
  const path = kind + '/' + id;
  toast('이력을 불러오는 중…');
  let L, last;
  try {
    [L, last] = await Promise.all([shRpc('mk_history', { doc_path: path, lim: 40 }), shRpc('mk_who', { doc_path: path }).catch(() => '')]);
  } catch (e) {
    toast(rpcMsg(e));
    return;
  }
  L = Array.isArray(L) ? L : [];
  const cur = shWant().get(path);
  const l = openModal(
    `<div class="mhead"><h2>이력 — ${esc(label)}</h2><span class="small muted">${L.length}판 · 30일 보관 · 5분 안에 거듭 고친 것은 한 판으로 남습니다</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody">${cur ? `<div class="hrow now"><b>지금</b>${byWho(last)}<span class="small muted">${esc(histSummary(kind, cur))}</span></div>` : ''}${L.length ? L.map(h => `<div class="hrow"><span class="small"><b>${esc(fmtAt(h.at))}</b> <span class="muted">${esc(OP_KO[h.op] || h.op)}</span>${byWho(h.who)}</span><span class="small muted" style="flex:1;min-width:0">${esc(histSummary(kind, h.data))}</span><button type="button" class="btn xs" data-hid="${esc(h.hid)}">이 판으로 되돌리기</button></div>`).join('') : '<div class="empty">남은 옛 판이 없습니다</div>'}</div>`,
    { wide: true }
  );
  l.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) return closeModal();
    const b = e.target.closest('[data-hid]');
    if (!b) return;
    const h = L.find(x => String(x.hid) === b.dataset.hid);
    if (!h || !h.data) return;
    if (!SH.canWrite) return toast('읽기 전용이라 되돌릴 수 없습니다');
    if (!(await ask(`${esc(fmtAt(h.at))} 판으로 되돌릴까요?<br><span class="small muted">지금 값은 이력에 먼저 남깁니다</span>`, '되돌리기', false)))
      return;
    try {
      await shRpc('mk_snapshot', { doc_path: path });
    } catch (e) {
      console.warn('[이력] 스냅샷 실패', e);
    }
    histRestore(kind, id, h.data);
    closeAllModals();
    toast('되돌렸습니다 — 곧 공유 DB 에 저장됩니다');
  });
}
/* 옛 판 · 지운 문서를 지금 화면에 적용 (받은 문서와 같은 길로 → 다음 저장 때 shWant 가 올린다) */
function histRestore(kind, id, doc) {
  const d = clone(doc);
  if (kind === 'trainers') {
    shPutTrainer(id, d);
    const t = S.trainers.find(x => x.id === id);
    if (t) t.open = true;
  } else if (kind === 'pokemon') {
    shPutPoke(id, d);
    for (const t of S.trainers) {
      const p = t.pokemon.find(x => x.id === id);
      if (p) {
        p.open = true;
        t.open = true;
      }
    }
  } else if (kind === 'folders') shApplyDoc('folders', id, d);
  SH.synced.delete(kind + '/' + id);
  save();
  renderChar();
}
async function openDeleted() {
  if (!SH.on) return toast('공유 DB 에 연결되어 있지 않습니다');
  toast('최근 지운 것을 불러오는 중…');
  let T, P, F;
  try {
    [T, P, F] = await Promise.all([
      shRpc('mk_deleted', { doc_kind: 'trainers' }),
      shRpc('mk_deleted', { doc_kind: 'pokemon' }),
      shRpc('mk_deleted', { doc_kind: 'folders' })
    ]);
  } catch (e) {
    toast(rpcMsg(e));
    return;
  }
  T = Array.isArray(T) ? T : [];
  P = Array.isArray(P) ? P : [];
  F = Array.isArray(F) ? F : [];
  const pById = new Map(P.map(x => [x.id, x]));
  const tname = tid => {
    const t = S.trainers.find(x => x.id === tid);
    if (t) return t.name || '이름 없음';
    const d = T.find(x => x.id === tid);
    return d ? `${(d.data && d.data.data && d.data.data.name) || '이름 없음'} (지워짐)` : '(트레이너 없음)';
  };
  const row = (kind, x, extra) =>
    `<div class="hrow"><span class="small"><b>${esc(fmtAt(x.at))}</b>${byWho(x.who)}</span><span class="small" style="flex:1;min-width:0"><b>${esc(histSummary(kind, x.data).split(' · ')[0])}</b> <span class="muted">${esc(histSummary(kind, x.data).split(' · ').slice(1).join(' · '))}${extra ? ' · ' + esc(extra) : ''}</span></span><button type="button" class="btn xs" data-rs="${kind}" data-id="${esc(x.id)}">되살리기</button></div>`;
  const l = openModal(
    `<div class="mhead"><h2>최근 지운 것</h2><span class="small muted">30일 안에 지운 문서 · 트레이너 ${T.length} · 포켓몬 ${P.length} · 폴더 ${F.length}</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="mbody">${T.length ? `<h3 class="small" style="margin:0 0 4px">트레이너 <span class="muted">(같이 지운 포켓몬도 함께 되살린다)</span></h3>${T.map(x => row('trainers', x, `지운 포켓몬 ${((x.data && x.data.data && x.data.data.pids) || []).filter(id => pById.has(id)).length}체 함께`)).join('')}` : ''}
 ${P.length ? `<h3 class="small" style="margin:10px 0 4px">포켓몬</h3>${P.map(x => row('pokemon', x, '→ ' + tname(x.data && x.data.tid))).join('')}` : ''}
 ${F.length ? `<h3 class="small" style="margin:10px 0 4px">폴더</h3>${F.map(x => row('folders', x)).join('')}` : ''}
 ${T.length || P.length || F.length ? '' : '<div class="empty">최근 30일 안에 지운 것이 없습니다</div>'}</div>`,
    { wide: true }
  );
  l.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) return closeModal();
    const b = e.target.closest('[data-rs]');
    if (!b) return;
    if (!SH.canWrite) return toast('읽기 전용이라 되살릴 수 없습니다');
    const kind = b.dataset.rs,
      id = b.dataset.id;
    const L = kind === 'trainers' ? T : kind === 'pokemon' ? P : F;
    const x = L.find(y => y.id === id);
    if (!x || !x.data) return;
    if (kind === 'trainers') {
      const d = clone(x.data);
      const pids = (d.data && d.data.pids) || [];
      histRestore('trainers', id, d);
      let n = 0;
      for (const pid of pids) {
        const pd = pById.get(pid);
        if (pd && pd.data && !S.trainers.some(t => t.pokemon.some(p => p.id === pid))) {
          histRestore('pokemon', pid, pd.data);
          n++;
        }
      }
      toast(`트레이너를 되살렸습니다${n ? ` · 포켓몬 ${n}체 함께` : ''}`);
    } else if (kind === 'pokemon') {
      const d = clone(x.data);
      if (!S.trainers.some(t => t.id === d.tid)) {
        const to = await askTrainerPick('되살릴 포켓몬을 넣을 트레이너');
        if (!to) return;
        d.tid = to;
      }
      histRestore('pokemon', id, d);
      toast('포켓몬을 되살렸습니다');
    } else {
      histRestore('folders', id, x.data);
      toast('폴더를 되살렸습니다');
    }
    closeAllModals();
  });
}
function askTrainerPick(title) {
  return new Promise(res => {
    const L = S.trainers.filter(tVis);
    if (!L.length) {
      toast('트레이너가 없습니다');
      return res(null);
    }
    const l = openModal(
      `<div class="mhead"><h2>${esc(title)}</h2></div><div class="mbody"><select data-tp style="width:100%">${L.map(t => `<option value="${esc(t.id)}">${esc(t.name || '이름 없음')} · ${t.pokemon.length}체</option>`).join('')}</select></div><div class="mfoot"><span class="sp"></span><button class="btn" data-x="no">취소</button><button class="btn pri" data-x="ok">확인</button></div>`,
      { onClose: () => res(null) }
    );
    l.addEventListener('click', e => {
      const x = e.target.dataset.x;
      if (!x) return;
      layers[layers.length - 1].onClose = null;
      const v = $('[data-tp]', l).value;
      closeModal();
      res(x === 'ok' ? v : null);
    });
  });
}
$('#bakIn').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let o;
  try {
    o = JSON.parse(await f.text());
  } catch (err) {
    toast('백업 파일 형식이 맞지 않습니다');
    return;
  }
  if (!o || (o.app !== 'mangketmon-maker' && !(o.db && o.trainers))) {
    toast('백업 파일 형식이 맞지 않습니다');
    return;
  }
  const m = await chooseMode(o);
  if (!m) return;
  try {
    await impAutoBackup();
  } catch (err) {}
  try {
    restore(o, m);
    toast(
      m === 'add' ? '지금 목록에 추가했습니다 · 이전 데이터는 자동 백업 파일로 저장됨' : '전체 덮어썼습니다 · 이전 데이터는 자동 백업 파일로 저장됨'
    );
  } catch (err) {
    toast('백업 파일 형식이 맞지 않습니다');
  }
});
/* 엑셀(xlsx) 읽기·쓰기 — 외부 라이브러리 없이 JSZip으로 직접 처리 (오프라인 동작) */
const xlCol = i => {
  let s = '';
  i++;
  while (i) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
};
const xlIdx = ref => {
  const m = String(ref).match(/^[A-Z]+/);
  let n = 0;
  for (const ch of m ? m[0] : 'A') n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
};
const xlEsc = v =>
  String(v)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
function xlSheet(aoa, cols) {
  let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
  if (cols && cols.length)
    x +=
      '<cols>' + cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${((c && c.wch) || 10) + 1}" customWidth="1"/>`).join('') + '</cols>';
  x += '<sheetData>';
  aoa.forEach((row, r) => {
    if (!row || !row.length) return;
    x += `<row r="${r + 1}">`;
    row.forEach((v, c) => {
      if (v == null || v === '') return;
      const ref = xlCol(c) + (r + 1);
      if (typeof v === 'number' && isFinite(v)) x += `<c r="${ref}"><v>${v}</v></c>`;
      else {
        const t = String(v).slice(0, 32767);
        x += `<c r="${ref}" t="inlineStr"${/\n/.test(t) ? ' s="1"' : ''}><is><t xml:space="preserve">${xlEsc(t)}</t></is></c>`;
      }
    });
    x += '</row>';
  });
  return x + '</sheetData></worksheet>';
}
async function xlWrite(sheets) {
  const Z = await loadJSZip();
  const z = new Z();
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  z.file(
    '[Content_Types].xml',
    H +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        )
        .join('') +
      '</Types>'
  );
  z.file(
    '_rels/.rels',
    H +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
  );
  z.file(
    'xl/workbook.xml',
    H +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      sheets.map((s, i) => `<sheet name="${xlEsc(s.name).replace(/"/g, '&quot;')}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      '</sheets></workbook>'
  );
  z.file(
    'xl/_rels/workbook.xml.rels',
    H +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
        )
        .join('') +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  );
  z.file(
    'xl/styles.xml',
    H +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
  );
  sheets.forEach((s, i) => z.file(`xl/worksheets/sheet${i + 1}.xml`, xlSheet(s.aoa, s.cols)));
  return z.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function xlRead(buf) {
  const Z = await loadJSZip();
  const z = await Z.loadAsync(buf);
  const DP = new DOMParser();
  const X = async p => {
    const f = z.file(p) || z.file(Object.keys(z.files).find(n => n.toLowerCase() === p.toLowerCase()) || '\0');
    return f ? DP.parseFromString(await f.async('string'), 'application/xml') : null;
  };
  const tag = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  const wb = await X('xl/workbook.xml');
  if (!wb) throw new Error('notxlsx');
  const rels = await X('xl/_rels/workbook.xml.rels');
  const rm = {};
  if (rels) for (const r of tag(rels, 'Relationship')) rm[r.getAttribute('Id')] = r.getAttribute('Target');
  const ssd = await X('xl/sharedStrings.xml');
  const ss = ssd
    ? tag(ssd, 'si').map(si =>
        tag(si, 't')
          .filter(t => !t.parentNode || t.parentNode.localName !== 'rPh')
          .map(t => t.textContent)
          .join('')
      )
    : [];
  const out = { SheetNames: [], rows: {} };
  for (const sh of tag(wb, 'sheet')) {
    const name = sh.getAttribute('name');
    const id = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let t = rm[id] || '';
    t = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
    const d = t ? await X(t) : null;
    const rows = [];
    if (d)
      for (const row of tag(d, 'row')) {
        const ri = (+row.getAttribute('r') || rows.length + 1) - 1;
        const arr = [];
        for (const c of tag(row, 'c')) {
          const ref = c.getAttribute('r');
          const ci = ref ? xlIdx(ref) : arr.length;
          const ty = c.getAttribute('t');
          let v = null;
          if (ty === 'inlineStr')
            v = tag(c, 't')
              .map(x => x.textContent)
              .join('');
          else {
            const ve = tag(c, 'v')[0];
            v = ve ? ve.textContent : null;
            if (ty === 's' && v != null) v = ss[+v] ?? '';
          }
          if (v != null) arr[ci] = v;
        }
        rows[ri] = arr;
      }
    out.SheetNames.push(name);
    out.rows[name] = rows;
  }
  return out;
}
const shName = (s, used) => {
  let n =
    String(s || '시트')
      .replace(/[\[\]:*?/\\]/g, ' ')
      .replace(/^'+|'+$/g, '')
      .slice(0, 28)
      .trim() || '시트';
  let b = n,
    i = 2;
  while (used.has(n.toLowerCase())) n = b.slice(0, 25) + ' ' + i++;
  used.add(n.toLowerCase());
  return n;
};
async function exportXlsx() {
  const wb = [],
    used = new Set(['_backup']);
  const all = [
    [
      '트레이너',
      '#',
      '이름',
      'Lv',
      '타입1',
      '타입2',
      '타입3',
      '테라',
      '특성',
      '소지품',
      ...STATS.map(s => s + ' 종족치'),
      ...STATS.map(s => s + ' 실수치'),
      '역할',
      '분류',
      '기술',
      '포텐셜',
      '전용 포텐셜',
      '복사용 텍스트'
    ]
  ];
  for (const t of S.trainers) {
    const aoa = [
      ['트레이너', t.name],
      ['지시', t.ranks['지시'], '육성', t.ranks['육성'], '통솔', t.ranks['통솔'], '능력', t.ranks['능력']],
      ['포인트', ...Object.entries(t.base).flatMap(([k, v]) => [k, v])],
      ['PT 기술점', ptSockets(t), '최대치', ptMax(t)],
      ['고유 포텐셜', ...t.unique.filter(u => u.name).flatMap(u => [u.name, brN(u.eff)])],
      [],
      all[0].slice(1)
    ];
    t.pokemon.forEach((p, i) => {
      const r = [
        i + 1,
        p.name,
        lv(t, p),
        p.t1,
        p.t2,
        p.t3,
        p.tera,
        p.ability,
        p.item,
        ...p.base.map(v => (v === '' ? '' : +v)),
        ...STATS.map((_, k) => stat(t, p, k)),
        roleOf(p),
        classOf(p),
        p.moves.map(m => m.name).join('\n'),
        p.pots.filter(x => x).join('\n'),
        exclAll(p)
          .map(x => x.name)
          .join('\n'),
        copyText(t, p)
      ];
      aoa.push(r);
      all.push([t.name, ...r]);
    });
    wb.push({
      name: shName(t.name, used),
      aoa,
      cols: [
        { wch: 6 },
        { wch: 16 },
        { wch: 5 },
        ...Array(6).fill({ wch: 7 }),
        { wch: 12 },
        ...Array(12).fill({ wch: 7 }),
        { wch: 10 },
        { wch: 10 },
        { wch: 18 },
        { wch: 18 },
        { wch: 16 },
        { wch: 60 }
      ]
    });
  }
  wb.push({ name: shName('전체 포켓몬', used), aoa: all });
  const cr = customDB();
  const ca = [];
  for (const k in DBS) {
    if (!cr[k].length) continue;
    ca.push([DBS[k].t + ' DB (오리지널)']);
    ca.push(DBS[k].cols);
    cr[k].forEach(r => ca.push(r));
    ca.push([]);
  }
  if (ca.length) wb.push({ name: shName('오리지널 DB', used), aoa: ca });
  const js = JSON.stringify(backupObj());
  const ch = [['이 시트는 제작기로 다시 불러올 때 쓰는 백업 데이터입니다. 수정하지 마세요.']];
  for (let i = 0; i < js.length; i += 30000) ch.push([js.slice(i, i + 30000)]);
  wb.push({ name: '_backup', aoa: ch });
  let blob;
  try {
    blob = await xlWrite(wb);
  } catch (e) {
    return toast('엑셀 파일을 만들지 못했습니다');
  }
  await saveFile('망켓몬_캐릭터시트.xlsx', blob);
}
$('#xlsxIn').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const wb = await xlRead(await f.arrayBuffer());
    if (wb.rows['_backup']) {
      const js = wb.rows['_backup']
        .slice(1)
        .map(r => (r && r[0]) || '')
        .join('');
      const o = JSON.parse(js);
      const m = await chooseMode(o);
      if (m) {
        try {
          await impAutoBackup();
        } catch (err) {}
        restore(o, m);
        toast('엑셀을 불러왔습니다 · 이전 데이터는 자동 백업 파일로 저장됨');
      }
      return;
    }
    const found = [];
    for (const sn of wb.SheetNames) {
      const rows = wb.rows[sn];
      const list = [];
      for (const r of rows)
        for (const c of r || []) {
          if (c == null) continue;
          for (const s of String(c).split(/\r?\n/)) if (isCopyText(s)) list.push(s.trim());
        }
      if (list.length) found.push([sn, list]);
    }
    if (!found.length) return toast('엑셀에서 복사용 텍스트를 찾지 못했습니다');
    const tot = found.reduce((a, [, l]) => a + l.length, 0);
    if (
      !(await ask(
        `시트 ${found.length}개에서 포켓몬 ${tot}체의 복사용 텍스트를 찾았습니다. 시트마다 트레이너 폴더를 새로 만들어 불러올까요?`,
        '불러오기',
        false
      ))
    )
      return;
    for (const [sn, list] of found) {
      const t = newTrainer();
      t.name = sn;
      list.forEach(s => t.pokemon.push(Object.assign(parseCopy(s, t), { open: false })));
      S.trainers.push(t);
    }
    save();
    showTab('char');
    toast(`${tot}체를 불러왔습니다`);
  } catch (err) {
    toast('엑셀 파일을 읽지 못했습니다');
  }
});

/* ── 조각 17_share.js — 공유 저장소 ── */
/* ---------- 공유 저장소 (여러 사람이 함께 보고 고치기) ----------
   trainers/<id>  {ord, data:트레이너(포켓몬 제외, pids=포켓몬 순서)}
   pokemon/<id>   {tid, data:포켓몬}
   dbedit/<kind>.<hex(key)>  {kind,key,row|deleted,custom,pos}  — 원본 DB와 다른 행만
   meta/settings  {tpl,tags,tagsV,ban}
   펼침·탭 같은 화면 상태(open, tab)는 사람마다 따로 둔다. */
const SH = {
  on: false,
  ready: false,
  db: null,
  canWrite: true,
  init: {},
  buf: {},
  ed: new Map(),
  meta: null,
  synced: new Map(),
  flushing: false,
  again: false,
  dbDirty: true,
  dbDocs: null,
  last: ''
};
const SH_KINDS = ['trainers', 'pokemon', 'dbedit', 'meta', 'folders'];
const UIK = new Set([
  'open',
  'tab',
  'effTxt',
  'baseUp',
  'statAdd',
  'statCp',
  'lvUp'
]); /* 10-26 점검: 공유에서 받은 effTxt · baseUp 이 눌러붙어 옛 값이 다시 올라가던 것 */
const nowHM = () => new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
function shStatus(t) {
  SH.last = t;
  const el = $('#saved');
  if (el) el.innerHTML = `<span class="shpill ${SH.canWrite ? '' : 'ro'}">공유</span> ${esc(t)}`;
  shDot();
}
/* 11-03: 상단 상태 점 — 「파일 ▾」 안의 #saved 는 좁은 화면에서 안 보여서. 누르면 자세히(실패한 시트 · 다시 시도 · 다시 연결) */
function shState() {
  const cfg = window.MKM_STORE && MKM_STORE.configured();
  if (!SH.on) {
    if (cfg) return { k: 'off', s: '연결 안 됨', t: '공유 DB 에 연결하지 못했습니다 · 이 브라우저에만 저장 중' };
    return { k: 'local', s: '이 브라우저', t: '공유 DB 설정이 없어 이 브라우저에만 저장합니다' };
  }
  if (!SH.ready) return { k: 'busy', s: '연결 중', t: '공유 저장소를 읽는 중…' };
  if (!SH.canWrite)
    return {
      k: 'ro',
      s: '읽기 전용',
      t: SH.initFail ? '공유 DB 를 다 읽지 못해 읽기 전용 · 「다시 연결」로 다시 시도' : '읽기 전용 · 고친 내용은 공유되지 않습니다'
    };
  if (SH.net === 'off') return { k: 'off', s: '연결 끊김', t: '실시간 연결이 끊겼습니다 · 남의 수정이 안 보일 수 있어요 (「다시 연결」)' };
  const bad = SH.bad ? SH.bad.size : 0;
  if (bad) return { k: 'warn', s: `실패 ${bad}건`, t: `저장 실패 ${bad}건 · ${SH_ERR_KO[SH.lastErr] || SH.lastErr || ''}` };
  if (SH.flushing || (shTimer && SH.retryAt))
    return {
      k: 'busy',
      s: SH.retryAt ? '다시 시도 중' : '저장 중',
      t: SH.retryAt ? `잠시 뒤 다시 저장합니다 (${SH_ERR_KO[SH.lastErr] || SH.lastErr || ''})` : '저장 중…'
    };
  if (SH.pendT) return { k: 'busy', s: '저장 대기', t: '곧 저장합니다' };
  return { k: 'ok', s: '저장됨', t: '공유 DB 와 맞습니다 · ' + (SH.last || '') };
}
function shDot() {
  const el = $('#shdot');
  if (!el) return;
  const st = shState();
  el.className = 'shdot ' + st.k;
  el.title = st.t;
  const b = el.querySelector('b');
  if (b) b.textContent = st.s;
  el.setAttribute('aria-label', '저장 · 연결 상태: ' + st.s);
}
function shBadNames() {
  const out = [];
  for (const p of (SH.bad || new Map()).keys()) {
    const i = p.indexOf('/'),
      kind = p.slice(0, i),
      id = p.slice(i + 1);
    let n = '';
    if (kind === 'trainers') {
      const t = S.trainers.find(x => x.id === id);
      n = '트레이너 ' + (t ? t.name || '이름 없음' : id);
    } else if (kind === 'pokemon') {
      let f = null;
      for (const t of S.trainers) {
        const q = t.pokemon.find(x => x.id === id);
        if (q) {
          f = `${t.name || '이름 없음'} › ${q.name || '이름 없음'}`;
          break;
        }
      }
      n = '포켓몬 ' + (f || id);
    } else if (kind === 'dbedit') {
      const d = (SH.ed && SH.ed.get(id)) || {};
      n = `DB 행 ${d.kind ? (DBS[d.kind] || {}).t || d.kind : ''} ${d.key || id}`;
    } else if (kind === 'meta') n = '설정 ' + id.replace(/^set\./, '');
    else if (kind === 'folders') {
      const f = fById(id);
      n = '폴더 ' + (f ? f.name || '이름 없음' : id);
    } else n = p;
    out.push(n);
  }
  return out;
}
function openShInfo() {
  const st = shState();
  const bad = shBadNames();
  const cfg = window.MKM_STORE && MKM_STORE.configured();
  const l =
    openModal(`<div class="mhead"><h2>저장 · 연결 상태</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="mbody shinfo">
 <dl><dt>지금</dt><dd><span class="shdot ${st.k}" style="pointer-events:none"><i></i><b>${esc(st.s)}</b></span> ${esc(st.t)}</dd>
 <dt>마지막</dt><dd>${esc(SH.last || '—')}</dd>${SH.lastErr ? `<dt>마지막 오류</dt><dd>${esc(SH_ERR_KO[SH.lastErr] || SH.lastErr)}${SH.netCode ? ` <span class="muted">(${esc(SH.netCode)})</span>` : ''}</dd>` : ''}
 ${bad.length ? `<dt>실패한 항목</dt><dd><ul>${bad.map(x => `<li>${esc(x)}</li>`).join('')}</ul></dd>` : ''}</dl>
 ${!SH.on && !cfg ? '<p class="small muted">js/config.js 에 공유 DB 설정이 없어 혼자 쓰기 모드입니다.</p>' : ''}</div>
 <div class="mfoot"><span class="sp"></span>${SH.on && SH.canWrite ? '<button class="btn" data-retry>다시 시도</button>' : ''}${cfg ? '<button class="btn pri" data-reconn>다시 연결</button>' : ''}</div>`);
  l.addEventListener('click', async e => {
    if (e.target.closest('[data-x]')) return closeModal();
    if (e.target.closest('[data-retry]')) {
      if (SH.bad) SH.bad.clear();
      SH.bigWarn = false;
      closeModal();
      toast('다시 저장합니다…');
      shFlush();
      return;
    }
    if (e.target.closest('[data-reconn]')) {
      closeModal();
      shReconnect();
    }
  });
}
/* 「다시 연결」: 켜져 있으면 실시간 채널을 다시 붙이고 전부 맞춘다 · 처음 연결에 실패했거나 다 못 읽어 읽기 전용이면 새로고침 없이 처음부터 다시 */
async function shReconnect() {
  if (SH.on && SH.ready && !SH.initFail) {
    toast('다시 연결하는 중…');
    SH.net = 'ok';
    try {
      SH.db.reconnect ? SH.db.reconnect() : SH.db.resyncAll();
    } catch (e) {}
    shDot();
    shFlush();
    return;
  }
  if (SH.reconnecting) return;
  SH.reconnecting = true;
  toast('공유 DB 에 다시 연결하는 중…');
  try {
    for (const u of SH.unsubs || [])
      try {
        u();
      } catch (e) {}
    SH.unsubs = [];
    Object.assign(SH, {
      on: false,
      ready: false,
      live: false,
      starting: false,
      initFail: false,
      failed: false,
      canWrite: true,
      init: {},
      buf: {},
      synced: new Map(),
      net: 'ok',
      db: null
    });
    SH.bad = new Map();
    shDot();
    await shInit();
  } finally {
    SH.reconnecting = false;
    shDot();
  }
}
document.addEventListener('click', e => {
  if (e.target.closest && e.target.closest('#shdot')) openShInfo();
});
const canon = o =>
  JSON.stringify(o, (k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map(x => [x, v[x]])
        )
      : v
  );
function fnv(s) {
  let h = 2166136261;
  for (const c of String(s)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16);
}
function keySeg(k) {
  const h = [...new TextEncoder().encode(String(k))].map(b => b.toString(16).padStart(2, '0')).join('');
  return h.length <= 180 ? h : 'h' + fnv(k) + h.slice(0, 40);
}
/* 오레마스가 시트를 가져갈 때 쓰는 효과 글 사본 (10-21 망령): 특성·포텐셜이 오레마스 DB 에 없거나 제작기에서 새로 만든 것이어도 시트에 보이는 글 그대로 */
function effSnap(p) {
  try {
    const ab = p.ability ? idx.abil && idx.abil.get(p.ability) : null;
    const it = itemRow(p);
    return {
      ab: ab ? String(ab[2] || '') : '',
      it: it ? String(it[4] || '') : '',
      itAuto: it ? String(it[7] || '') : '',
      itCons: it && it[3] === 'O' ? 1 : 0,
      its2: (p.items2 || []).map(x => {
        const r = itemRow(x);
        return r ? { it: String(r[4] || ''), itAuto: String(r[7] || ''), itCons: r[3] === 'O' ? 1 : 0 } : null;
      }),
      pots: (p.pots || []).map((n, i) => (n && n !== '-' ? String(potEffOf(p, i) || '') : '')),
      kinds: (p.pots || []).map((n, i) => (n && n !== '-' ? String(potKindOf(p, i) || '') : '')),
      /* 11-03: 폼의 특성 · 포텐셜 글도 (오레마스 formsOf 가 자기 DB 에서만 찾아 제작기 신규 특성이 빈 글이 됐다). p.forms 와 같은 차례 */
      forms: (p.forms || []).map(f => {
        if (!f) return null;
        const fa = f.ability ? idx.abil && idx.abil.get(f.ability) : null;
        return {
          ab: fa ? String(fa[2] || '') : '',
          pots: (f.pots || []).map(x => {
            if (!x || !x.name) return '';
            if (x.eff) return String(x.eff);
            const r = idx.pots && idx.pots.get(x.name);
            return r ? String(r[2] || '') : '';
          }),
          kinds: (f.pots || []).map(x => {
            if (!x || !x.name) return '';
            const r = idx.pots && idx.pots.get(x.name);
            return r ? String(r[0] || '') : '';
          })
        };
      })
    };
  } catch (e) {
    return null;
  }
}
function stripUI(o) {
  const c = {};
  for (const k in o) {
    if (UIK.has(k) || k[0] === '_' || k === 'pokemon') continue;
    c[k] = clone(o[k]);
  }
  return c;
}
let DEFJ = null,
  DEFJN = -1;
function defJ() {
  const rn = (DEF.rm || []).length * 100000 + (DEF.st || []).length;
  if (DEFJ && DEFJN === rn) return DEFJ;
  DEFJN = rn;
  DEFJ = {};
  for (const k in DBS) {
    const m = new Map();
    for (const r of DEF[k] || []) {
      const key = r[DBS[k].key];
      if (key !== '' && !m.has(key)) m.set(key, rowJ(r));
    }
    DEFJ[k] = m;
  }
  return DEFJ;
}
/* 행 비교: 뒤쪽 빈 칸은 없는 것과 같다 (10-24 레디메이드 「확률」 칸을 더해도 예전 행이 「바뀐 행」으로 잡히지 않게) */
function rowJ(r) {
  const a = Array.isArray(r) ? r.slice() : r;
  if (Array.isArray(a)) while (a.length && (a[a.length - 1] === '' || a[a.length - 1] == null)) a.pop();
  return JSON.stringify(a);
}
const MASS_DEL = 30;
/* 공유 모드: 표를 지을 때의 기본 행 수와 지금 기본 행 수가 같아야 비교한다 (레디메이드 · 상태 변화는 기본 행이 늦게 생긴다) */
function builtOk(k) {
  if (!(k === 'rm' || k === 'st')) return true;
  let on = false;
  try {
    on = !!(SH && SH.on && SH.ready);
  } catch (e) {}
  if (!on) return true;
  return !!(SH.builtN && SH.builtN[k] === (DEF[k] || []).length && (DEF[k] || []).length > 0);
}
function dbEditDocs(out = new Map()) {
  const dj = defJ();
  for (const k in DBS) {
    if (!lazyOk(k) || !builtOk(k)) continue;
    /* 레디메이드 기본 행이 아직 없으면 비교하지 않는다 (915행이 전부 「바뀐 행」으로 잡히는 것 방지) */ const seen = new Set(),
      cust = new Set(S.custom[k] || []);
    S.db[k].forEach((r, ix) => {
      const key = r[DBS[k].key];
      if (key === '' || key == null || seen.has(key)) return;
      seen.add(key);
      const d = dj[k].get(key);
      if (d === rowJ(r) && !cust.has(key)) return;
      const ks = k + '.' + keySeg(key);
      const pv = SH && SH.ed && SH.ed.get(ks);
      /* 11-04 21:38 망령 「갑자기 웹툴 렉이 심하다」: 직접 추가한 행(custom)의 pos 를 창마다 자기 줄 번호(ix)로 올려서, 줄 순서가 다른 창끼리 카드 행 수십 개를 1초마다 서로 덮는 줄다리기가 됐다(공유 DB 과부하).
      받은 문서와 행이 같으면 받은 pos 를 그대로 쓴다 — 모든 창이 같은 값으로 멈춘다 */
      /* 11-04 22:01 감우: 남이 그 행을 지우거나 고쳐서 받은 사본(pv)이 내 행과 다르면 ix 로 떨어져, shRebuildDB 가 「마지막으로 올린 것(synced)과 pos 가 다르다 → 아직 안 올린 내 수정」으로 잡고
      지운 카드를 되살리거나 옛 행으로 덮었다(열린 제작기마다 10초 안에). 내가 마지막으로 올린 문서의 행이 지금 내 행과 같으면 그 pos 를 쓴다 */
      let sv = null;
      if (!d && !(pv && !pv.deleted && Array.isArray(pv.row) && rowJ(pv.row) === rowJ(r))) {
        const sj = SH && SH.synced && SH.synced.get('dbedit/' + ks);
        if (sj)
          try {
            const o = JSON.parse(sj);
            if (o && !o.deleted && Array.isArray(o.row) && rowJ(o.row) === rowJ(r) && o.pos != null && +o.pos >= 0) sv = +o.pos;
          } catch (e) {}
      }
      const pos = d
        ? -1
        : pv && !pv.deleted && Array.isArray(pv.row) && rowJ(pv.row) === rowJ(r) && pv.pos != null && +pv.pos >= 0
          ? +pv.pos
          : sv != null
            ? sv
            : ix;
      out.set('dbedit/' + ks, { kind: k, key, row: r, custom: cust.has(key), pos });
    });
    {
      const miss = [...dj[k].keys()].filter(key => !seen.has(key));
      if ((k === 'rm' || k === 'st') && miss.length >= MASS_DEL) {
        console.warn('[DB] ' + k + ' 기본 행 ' + miss.length + '개가 비어 있음 — 한꺼번에 지운 것으로 보지 않는다');
        continue;
      }
      for (const key of miss) out.set('dbedit/' + k + '.' + keySeg(key), { kind: k, key, deleted: true });
    }
  }
  return out;
}
function shDbDocs() {
  if (SH.dbDocs && !SH.dbDirty) return SH.dbDocs;
  const out = dbEditDocs();
  const st = shSettings();
  for (const g in META_G) {
    const o = {};
    for (const k of META_G[g]) o[k] = st[k];
    out.set('meta/set.' + g, o);
  }
  SH.dbDocs = out;
  SH.dbDirty = false;
  return out;
}
/* 테이블 탭 설정은 묶음마다 문서 하나(meta/set.tpl …). 두 사람이 서로 다른 표를 동시에 고쳐도 한쪽이 지워지지 않는다. 예전 문서 meta/settings 는 읽기만 하고 그대로 둔다 */
const META_G = {
  tpl: ['tpl', 'tplV', 'tplSoloV'],
  tags: ['tags', 'tagsV'],
  ban: ['ban'],
  stpl: ['stpl', 'stplV'],
  oldSock: ['oldSock'],
  soloSock: ['soloSock'],
  ptItems: ['ptItems', 'ptiV'],
  pride: ['pride', 'prideExV'],
  ilock: ['ilock'],
  rules: ['rules']
};
function shMetaGroups() {
  const st = shSettings(),
    out = {};
  for (const g in META_G) {
    const o = {};
    for (const k of META_G[g]) o[k] = st[k];
    out[g] = o;
  }
  return out;
}
function shMetaMerge() {
  const L = SH.metaL && typeof SH.metaL === 'object' ? SH.metaL : null;
  const G = SH.metaG || {};
  if (!L && !Object.keys(G).length) return null;
  const m = Object.assign({}, L || {});
  for (const g in G) Object.assign(m, G[g] || {});
  return m;
}
function shSettings() {
  return {
    tpl: S.db.tpl || [],
    tplV: S.db.tplV || 0,
    tags: S.db.tags || [],
    tagsV: S.db.tagsV || 0,
    ban: S.db.ban ?? '',
    stpl: S.db.stpl || [],
    stplV: S.db.stplV || 0,
    oldSock: S.db.oldSock ?? 5.5,
    ptItems: S.db.ptItems || PTI_DEF,
    ptiV: S.db.ptiV || 0,
    pride: S.db.pride || PRIDE_DEF,
    prideExV: S.db.prideExV || 0,
    tplSoloV: S.db.tplSoloV || 0,
    soloSock: S.db.soloSock || SOLO_SOCK_DEF,
    ilock: S.db.ilock || [],
    rules: RULES()
  };
}
function shWant() {
  const out = new Map();
  S.folders.forEach((f, i) => {
    f._ord = i;
    const d = { ord: i, name: f.name || '' };
    if (f.parent) d.parent = f.parent;
    if (f.priv) d.priv = true;
    if (f.rule) d.rule = f.rule;
    if (f.deco && Object.keys(f.deco).length) d.deco = f.deco;
    if (f.owner) {
      d.owner = f.owner;
      d.ownerName = f.ownerName || '';
    }
    if (Array.isArray(f.co) && f.co.length) d.co = f.co;
    if (f.dgRoot) d.dgRoot = true;
    if (f.dgId) d.dgId = String(f.dgId);
    out.set('folders/' + f.id, d);
  }); /* 11-16 던전 야생 폴더 표시 */
  S.trainers.forEach((t, i) => {
    t._ord = i;
    const d = stripUI(t);
    d.pids = t.pokemon.map(p => p.id);
    if (isMisag(t)) d.misagOut = misagOut(t);
    else delete d.misagOut;
    try {
      d.ptUse = ptSnap(t);
    } catch (e) {
      delete d.ptUse;
    }
    try {
      d.ordOut = ordSnap(t);
    } catch (e) {
      delete d.ordOut;
    }
    /* 10-29 노트 대학 시트 PT 서머리가 읽는 사본 */ /* 10-28 미사그 대학: 오레마스가 읽는 각성체 대가 요약 */ out.set('trainers/' + t.id, {
      ord: i,
      data: d
    });
    t.pokemon.forEach(p => {
      const bu = baseUp(t, p);
      out.set('pokemon/' + p.id, {
        tid: t.id,
        data: Object.assign(
          stripUI(p),
          { effTxt: effSnap(p) },
          bu.up.length
            ? { baseUp: { base: bu.base.map(v => (v === '' ? '' : +v)), up: bu.up.map(u => ({ i: u.i, from: u.from, to: u.to, by: u.by })) } }
            : {},
          (bu.add || []).some(v => v) ? { statAdd: bu.add.slice() } : {},
          (bu.cp || []).some(v => v != null) ? { statCp: bu.cp.slice() } : {},
          (() => {
            const L = lvBonusList(t, p);
            return L.length ? { lvUp: { n: L.reduce((a, x) => a + x.n, 0), by: L.map(x => x.by) } } : {};
          })()
        )
      });
    });
  });
  for (const [id, d] of SH.orph_ed || [])
    out.set('dbedit/' + id, d); /* 붙을 행이 없는 수정도 지우지 않는다. 같은 이름 행이 다시 생기면 아래 줄이 덮는다 */
  for (const [p, b] of shDbDocs()) out.set(p, b);
  /* 레디메이드 기본 행을 아직 못 읽었으면, 받아 둔 레디메이드 수정 행은 그대로 둔다 (지우지 않게) */
  for (const lk of ['rm', 'st'])
    if (!lazyOk(lk) || !builtOk(lk))
      for (const [id, d] of SH.ed)
        if (d && d.kind === lk) out.set('dbedit/' + id, d); /* 11-03: 기본 행이 생긴 뒤 아직 다시 짓지 않은 표도 받아 둔 수정 행을 그대로 둔다 */
  if (SH.metaL) out.set('meta/settings', SH.metaL);
  return out;
}
async function runPool(jobs, n) {
  let i = 0;
  const w = async () => {
    while (i < jobs.length) {
      const j = jobs[i++];
      await j();
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, w));
}
const SH_ERR_KO = {
  invalid_argument: '저장이 거부됨(권한 없음 또는 항목이 너무 큼)',
  resource_exhausted: '저장 요청이 너무 잦음',
  quota_exceeded: '공유 저장소 용량 초과',
  unavailable: '일시적인 연결 문제',
  revoked: '접근 권한이 바뀜',
  need_login: '로그인하고 승인을 받은 계정만 저장됩니다',
  not_granted: '공유 저장소 사용이 허용되지 않음',
  capability_disabled: '공유 저장소를 쓸 수 없는 화면'
};
function shErr(e) {
  const c = (e && e.code) || 'unknown';
  const m = SH_ERR_KO[c] || '알 수 없는 오류: ' + ((e && e.message) || c);
  SH.lastErr = c;
  if (c === 'revoked' || c === 'not_granted' || c === 'capability_disabled') {
    SH.canWrite = false;
  }
  if (c === 'unavailable') {
    SH.net = 'off';
    SH.netCode = (e && e.message) || c;
  }
  shDot();
  if (!SH.toasted) SH.toasted = new Set();
  if (!SH.toasted.has(c) && c !== 'unavailable' && c !== 'resource_exhausted') {
    SH.toasted.add(c);
    toast('공유 저장: ' + m);
  }
  console.warn('[공유 저장소]', c, e && e.message);
  return c;
}
/* 11-03 버그: 올린 뒤 SH.synced 만 갱신하고 SH.ed · SH.metaG(받은 사본)는 그대로 둬서, 뒤에 남의 dbedit · meta 가 오면 shRebuildDB 가 옛 사본으로 S.db 를 다시 지어 화면이 되돌아가고
   다음 저장이 내 dbedit 행을 지우거나 설정 기본값을 다시 올렸다. 올리기(또는 남의 저장이 내 값과 같아 「올라간 것」으로 친 때)에 성공하면 받은 사본에도 같은 값을 적는다 */
function shTrack(p, o) {
  const i = p.indexOf('/'),
    kind = p.slice(0, i),
    id = p.slice(i + 1);
  if (kind === 'dbedit') {
    if (o) SH.ed.set(id, clone(o));
    else SH.ed.delete(id);
  } else if (kind === 'meta') {
    if (id === 'settings') SH.metaL = o ? clone(o) : null;
    else if (id.startsWith('set.')) {
      SH.metaG = SH.metaG || {};
      if (o) SH.metaG[id.slice(4)] = clone(o);
      else delete SH.metaG[id.slice(4)];
    } else return;
    SH.meta = shMetaMerge();
  }
}
let shTimer = null,
  shBack = 0,
  shLastFlush = 0;
/* 12-22 망령 「목표는 무료로 운용하기 · 기능적 하자가 심각해지면 안 돼」(Supabase 실시간 메시지 · 전송량): 고치는 동안 0.8초마다 올리던 것을 2.5초마다로.
  올릴 때마다 그 문서가 같은 종류를 보고 있는 창 수만큼 실시간으로 나간다. 이 브라우저 저장(0.3초)과 닫기 전 올리기 · 「지금 올리기」(flushNow)는 그대로.
  올리는 사이에 또 고친 것(SH.again)도 바로 잇지 않고 이 간격을 지켜 다음 차례에 올린다 */
const SH_FLUSH_GAP_MS = 2500;
/* 12-29: 로그인 안 해서 못 올린 것을 로그인하자마자 다시 올린다 */
function shLoggedIn() {
  if (SH.lastErr !== 'need_login' || !OM_DC.token()) return;
  SH.lastErr = '';
  SH.toasted.delete('need_login');
  shSchedule(300);
}
function shSchedule(ms) {
  clearTimeout(shTimer);
  SH.pendT = true;
  shTimer = setTimeout(() => {
    SH.pendT = false;
    shFlush();
  }, ms);
  shDot();
}
async function shFlush() {
  if (!SH.on || !SH.ready) return;
  if (!SH.canWrite) {
    shStatus('읽기 전용 · 고친 내용은 공유되지 않습니다');
    return;
  }
  if (SH.flushing) {
    SH.again = true;
    return;
  }
  const wait = SH_FLUSH_GAP_MS - (Date.now() - shLastFlush);
  if (wait > 0) {
    shSchedule(wait);
    return;
  }
  /* 11-09 감우 57 (망령 「잎사귀법의 1.33 으로 고쳤는데 2배로 돌아갔다」): 읽기만 하던 낡은 창(제작기를 연 뒤 남이 고친 행을 표에 다시 짓지 못한 창)이 떠날 때(beforeunload) · 시작할 때 「내 표와 올라간 값이 다르다」를 내 수정으로 보고
    남의 수정을 옛 값으로 덮었다(15:12:18 특성 행 · 레디메이드 행 · 포켓몬 시트). 이 창에서 고친 것(save — userEdit)이 없으면 아무것도 올리지 않는다. 처음 빈 DB 를 채울 때(autoOk)만 예외 */
  if (!SH.userEdit && !SH.autoOk) {
    const n = shDirtyPaths().length;
    if (n) {
      console.warn(
        '[공유 저장소] 이 창에서 고친 것이 없는데 올라간 값과 다른 문서가 ' + n + '개 — 남의 수정을 덮지 않게 올리지 않는다',
        shDirtyPaths().slice(0, 10)
      );
      shStatus('연결됨 · 이 창에서 고친 것 없음');
    }
    return;
  }
  const UE0 = SH.userEdit || 0;
  SH.flushing = true;
  shLastFlush = Date.now();
  let retry = false,
    hard = 0,
    did = false;
  SH.bad = SH.bad || new Map();
  try {
    if (SH.db && SH.db.fresh)
      try {
        await SH.db.fresh(60000, SH_KINDS);
      } catch (e) {} /* 11-03: meta · dbedit · folders 도 표 통째 쓰기라 낡은 탭이 덮지 않게 먼저 맞춘다 */
    SH.again = false;
    const want = shWant();
    const jobs = [];
    for (const [p, b] of want) {
      const j = canon(b);
      if (SH.synced.get(p) === j || SH.bad.get(p) === j) continue;
      if (j.length > 1500000) {
        if (shHostBig(p)) continue;
        if (!SH.bigWarn) {
          SH.bigWarn = true;
          toast('한 항목이 너무 커서 공유 저장하지 못했습니다 · 메모나 효과 글을 줄여 주세요');
        }
        SH.bad.set(p, j);
        continue;
      }
      jobs.push(async () => {
        try {
          const o = JSON.parse(j);
          await SH.db.doc(p).set(o);
          SH.synced.set(p, j);
          shTrack(p, o);
          SH.bad.delete(p);
          if (p.startsWith('trainers/')) rcvNote(p.slice(9), o.data);
        } catch (e) {
          const c = shErr(e);
          if (c === 'unavailable' || c === 'resource_exhausted') retry = true;
          else {
            if (c !== 'need_login') SH.bad.set(p, j); /* 로그인하면 다시 올린다 */
            hard++;
          }
        }
      });
    }
    for (const p of [...SH.synced.keys()])
      if (!want.has(p))
        jobs.push(async () => {
          try {
            await SH.db.doc(p).delete();
            SH.synced.delete(p);
            shTrack(p, null);
          } catch (e) {
            const c = shErr(e);
            if (c === 'unavailable' || c === 'resource_exhausted') retry = true;
            else hard++;
          }
        });
    if (jobs.length) {
      shStatus(`저장 중… (${jobs.length})`);
      await runPool(jobs, 2);
      did = true;
    }
  } finally {
    SH.flushing = false;
  }
  if (retry) {
    shBack = Math.min(30000, (shBack || 1500) * 2);
    SH.retryAt = Date.now() + shBack;
    shStatus(`잠시 뒤 다시 저장합니다 (${SH_ERR_KO[SH.lastErr] || SH.lastErr})`);
    shSchedule(shBack);
    return;
  }
  if (!hard && !SH.again && (SH.userEdit || 0) === UE0) {
    SH.userEdit = 0;
    SH.autoOk = 0;
  } /* 다 올렸으면 표시를 지운다 — 그 사이에 또 고쳤으면 남긴다 */
  SH.retryAt = 0;
  if (SH.net === 'off' && !hard) SH.net = 'ok';
  shBack = 0;
  shStatus(hard ? `저장 실패 ${hard}건 · ${SH_ERR_KO[SH.lastErr] || SH.lastErr}` : '저장됨 ' + nowHM());
  if (did && !hard) savedFx();
  if (SH.again) shSchedule(300);
}
/* 1.5MB 를 넘는 문서: 안에 든 그림(data URL)을 공유 저장소로 옮기고 주소만 남긴 뒤 다시 저장한다 */
function shHostBig(path) {
  SH.hosting = SH.hosting || new Set();
  if (SH.hosting.has(path)) return true;
  const [kind, id] = [path.slice(0, path.indexOf('/')), path.slice(path.indexOf('/') + 1)];
  let o = null,
    tag = '';
  if (kind === 'trainers') {
    o = S.trainers.find(t => t.id === id);
    tag = 't';
  } else if (kind === 'pokemon') {
    for (const t of S.trainers) {
      o = t.pokemon.find(p => p.id === id);
      if (o) break;
    }
    tag = 'p';
  }
  if (!o || !/^data:/.test(String(o.image || ''))) return false;
  SH.hosting.add(path);
  toast('그림이 커서 공유 저장소로 옮기는 중…');
  hostImg(tag, o.id, o.image)
    .then(u => {
      o.image = u;
      save();
      renderAll();
      toast('그림을 공유 저장소로 옮겼습니다');
    })
    .catch(e => {
      toast('그림을 옮기지 못했습니다: ' + e.message + ' · 이미지를 작게 바꿔 주세요');
      SH.bad.set(path, canon(shWant().get(path)));
    })
    .finally(() => SH.hosting.delete(path));
  return true;
}
function replaceFields(o, d, keep) {
  for (const k of Object.keys(o)) if (!keep.has(k) && k[0] !== '_' && !(k in d)) delete o[k];
  for (const k in d) if (!keep.has(k)) o[k] = clone(d[k]);
}
const KEEP_T = new Set(['open', 'pokemon']),
  KEEP_P = new Set(['open', 'tab']);
/* 11-02 망령 「대학 시트에서 각성체 · PT 가 날아갔다」: 오래 열어 둔(실시간이 끊겨 남의 새 포켓몬을 못 받은) 제작기가 트레이너 문서를 통째로 다시 올려
   pids · ptUse(노트 PT 서머리) · misagOut 이 그 옛 목록으로 줄어든 일. 포켓몬 문서(tid)는 멀쩡했다.
   ① 받은 트레이너 문서의 pids · ptUse.mons 에 이 화면에 붙어 있는 포켓몬이 빠져 있으면 → 잠시 뒤 지금 값으로 다시 올린다 (shHeal)
   ② 올리기 전에 마지막으로 맞춘 지 1분 넘었으면 공유 DB 와 먼저 맞춘다 (store.fresh) */
function rcvNote(id, data) {
  if (!data) return;
  const pu = data.ptUse && data.ptUse.mons;
  (SH.rcvT = SH.rcvT || new Map()).set(id, { pids: new Set(data.pids || []), mons: pu && typeof pu === 'object' ? new Set(Object.keys(pu)) : null });
}
function shHeal() {
  if (!SH.on || !SH.ready || !SH.canWrite || !SH.rcvT) return;
  let n = 0;
  for (const t of S.trainers) {
    const r = SH.rcvT.get(t.id);
    if (!r) continue;
    if (t.pokemon.some(p => !r.pids.has(p.id) || (r.mons && !r.mons.has(p.id)))) {
      SH.synced.delete('trainers/' + t.id);
      n++;
    }
  }
  if (n) {
    console.info('[공유 저장소] 포켓몬 목록이 빠진 트레이너 ' + n + '명을 다시 올립니다');
    shSchedule(300);
  }
}
function shPutTrainer(id, d) {
  let t = S.trainers.find(x => x.id === id);
  const data = clone(d.data || {});
  rcvNote(id, data);
  const pids = data.pids || [];
  delete data.pids;
  if (!t) {
    t = { id, open: false, pokemon: [] };
    S.trainers.push(t);
  }
  replaceFields(t, data, KEEP_T);
  t.id = id;
  t._ord = +d.ord || 0;
  t._pids = pids;
  fixT(t);
  const all = new Map(t.pokemon.map(p => [p.id, p]));
  for (const [pid, p] of SH.orph)
    if (p._tid === id) {
      all.set(pid, p);
      SH.orph.delete(pid);
    }
  const list = pids.map(x => all.get(x)).filter(Boolean);
  for (const p of all.values()) if (!list.includes(p)) list.push(p);
  t.pokemon = list;
}
function shPutPoke(id, d) {
  let p = null,
    owner = null;
  for (const t of S.trainers) {
    const x = t.pokemon.find(q => q.id === id);
    if (x) {
      p = x;
      owner = t;
      break;
    }
  }
  if (!p) p = SH.orph.get(id);
  if (!p) p = { id, open: false, tab: 'base' };
  {
    const dd = clone(d.data || {});
    delete dd.effTxt;
    delete dd.baseUp;
    delete dd.statAdd;
    delete dd.statCp;
    delete dd.lvUp;
    replaceFields(p, dd, KEEP_P);
  }
  p.id = id;
  p._tid = d.tid;
  fixP(p);
  const t = S.trainers.find(x => x.id === d.tid);
  if (owner && owner !== t) owner.pokemon = owner.pokemon.filter(q => q !== p);
  if (t) {
    if (!t.pokemon.includes(p)) {
      const pos = (t._pids || []).indexOf(id);
      if (pos >= 0) {
        const after = t.pokemon.filter(q => (t._pids || []).indexOf(q.id) >= 0 && (t._pids || []).indexOf(q.id) < pos).length;
        t.pokemon.splice(after, 0, p);
      } else t.pokemon.push(p);
    }
    SH.orph.delete(id);
    try {
      awSubSync(t);
    } catch (e) {}
  } else SH.orph.set(id, p);
}
function shDelTrainer(id) {
  S.trainers = S.trainers.filter(t => t.id !== id);
}
function shDelPoke(id) {
  for (const t of S.trainers) t.pokemon = t.pokemon.filter(p => p.id !== id);
  SH.orph.delete(id);
}
/* 11-03 저녁 버그: 아래 「미전송 보존」은 공유 DB 를 다 읽은 뒤(SH.live)에만. 처음 읽을 때는 SH.synced 가 비어 있어 지난 세션 사본(localStorage)의 dbedit 행 전부가 「미전송」으로 잡혀
   매번 열 때마다 수백 행을 다시 올리고(노트 「저장하고 닫기」가 변경 없이도 9초 대기), 남이 그사이 고친 행을 내 옛 사본으로 덮었다 */
function shRebuildDB() {
  /* 아직 올리지 않은 내 설정 묶음은 받은 값으로 덮지 않는다 */ const keepG = {};
  SH.kept = new Set();
  if (SH.live) {
    const loc = shMetaGroups();
    for (const g in loc) {
      const p = 'meta/set.' + g;
      if (SH.synced.has(p) && SH.synced.get(p) !== canon(loc[g])) {
        keepG[g] = clone(loc[g]);
        SH.kept.add(p);
      }
    }
  }
  const keepNonDb = {};
  for (const k in DEF) if (!(k in DBS)) keepNonDb[k] = clone(DEF[k]);
  /* 11-03: 아직 못 올린 내 DB 수정 행(dbedit)도 받은 사본 위에 얹는다 — 올리기 전에 남의 dbedit 가 오면 내 수정이 화면에서 사라지고 다음 저장이 그 행을 지우던 버그 */
  const ED = new Map(SH.ed);
  if (SH.live) {
    try {
      const okK = k => lazyOk(k) && Array.isArray(S.db[k]) && S.db[k].length > 0 && builtOk(k);
      /* 아직 한 번도 짓지 않은 표(레디메이드 · 상태 변화 기본 행이 방금 생긴 때)는 비교하지 않는다 */ const loc = dbEditDocs();
      for (const [p, d] of loc) {
        if (!okK(d.kind)) continue;
        if (SH.synced.get(p) !== canon(d)) {
          ED.set(p.slice(7), d);
          SH.kept.add(p);
        }
      }
      for (const p of SH.synced.keys())
        if (p.startsWith('dbedit/') && !loc.has(p)) {
          const d = ED.get(p.slice(7));
          if (d && okK(d.kind)) {
            ED.delete(p.slice(7));
            SH.kept.add(p);
          }
        }
    } catch (e) {
      console.warn('[공유 저장소] 미전송 수정 행 보존 실패', e);
    }
  }
  /* 11-03 23:35 망령 「레디메이드 DB 다 어디 갔니?」(제작기 레디메이드 DB 1행): 레디메이드 · 상태 변화의 기본 행은 fx 스크립트를 읽은 뒤에야 생기는데, 그 전에 직접 추가한 행(작살잡이) 하나만 있는 표를
    「다 지운 것」으로 잘못 읽어 기본 행 전부에 「지움」 수정 행(dbedit deleted)을 올렸다. 한 번에 이렇게 많이 지운 것은 사람이 한 일이 아니니 지움 표시를 버린다 — 다음 저장 때 공유 DB 에서도 그 문서가 지워진다 */
  SH.healed = SH.healed || {};
  for (const lk of ['rm', 'st']) {
    if (!lazyOk(lk)) continue;
    const dels = [...ED].filter(([id, d]) => d && d.kind === lk && d.deleted);
    if (dels.length >= MASS_DEL) {
      for (const [id] of dels) ED.delete(id);
      if (!SH.healed[lk]) {
        SH.healed[lk] = dels.length;
        SH.autoOk = 1;
        setTimeout(() => {
          try {
            shSchedule(1500);
          } catch (e) {}
        }, 600);
        setTimeout(() => toast(`${DBS[lk].t} DB 기본 행 ${dels.length}개에 잘못 붙은 「지움」 표시를 되돌렸습니다 (공유 DB 에도 저장)`), 400);
      }
    }
  }
  const byKind = {};
  for (const [id, d] of ED) {
    if (d && d.kind) (byKind[d.kind] = byKind[d.kind] || []).push([id, d]);
  }
  /* 10-27 망령: DB 새 판이 올라와도 고친 것을 잃지 않게.
    · 기본 DB에 이름이 없어진 수정 → 버리지 않고 SH.orph_ed 에 남긴다 (공유 DB 에서도 지우지 않음 · DB 탭에서 살리기/옮겨 붙이기/버리기)
    · 직접 추가한 행과 같은 이름이 기본 DB에 생기면 → 추가한 행이 그 자리의 기본 행을 덮는다 (줄 순서와 상관없이)
    · 기본 DB 안에 같은 이름이 둘이면 수정은 첫 줄에만 */
  SH.orph_ed = new Map();
  for (const k in DBS) {
    const eds = byKind[k] || [];
    const mods = new Map(),
      del = new Set(),
      adds = [],
      cust = [];
    const key = r => r[DBS[k].key];
    const has = new Set((DEF[k] || []).map(key));
    for (const [id, d] of eds) {
      if (d.deleted) del.add(d.key);
      else if (Array.isArray(d.row)) {
        if (d.pos >= 0 && !has.has(d.key)) adds.push(d);
        else if (has.has(d.key)) mods.set(d.key, d.row);
        else if (lazyOk(k)) SH.orph_ed.set(id, d);
      }
      if (d.custom && !d.deleted && (has.has(d.key) || d.pos >= 0)) cust.push(d.key);
    }
    const used = new Set();
    let rows = (DEF[k] || [])
      .filter(r => !del.has(key(r)))
      .map(r => {
        const kk = key(r);
        if (mods.has(kk) && !used.has(kk)) {
          used.add(kk);
          return padRow(mods.get(kk), r);
        }
        return clone(r);
      });
    adds.sort((a, b) => a.pos - b.pos);
    for (const a of adds) rows.splice(Math.min(a.pos, rows.length), 0, clone(a.row));
    S.db[k] = rows;
    S.custom[k] = cust;
  }
  Object.assign(S.db, keepNonDb);
  const m = SH.meta;
  S.db.tpl = m && m.tpl ? ((m.tplV || 0) >= TPL_V ? clone(m.tpl) : verMerge(m.tpl, TPL_DEF, tplKey)) : clone(TPL_DEF);
  S.db.tplV = TPL_V;
  S.db.tags = m && m.tags ? ((m.tagsV || 0) >= TAGS_V ? clone(m.tags) : verMerge(m.tags, TAGS_DEF, tagKey)) : clone(TAGS_DEF);
  S.db.tagsV = TAGS_V;
  S.db.ban = m && m.ban != null ? m.ban : DEF.ban;
  {
    const _sv = (m && m.stplV) || 0;
    S.db.stpl = stplMigrate(m && m.stpl ? clone(m.stpl) : null, _sv);
    S.db.stplV = STPL_V;
    if (_sv < 4 && _sv > 0) SH.purge = true;
  }
  S.db.oldSock = m && m.oldSock != null ? m.oldSock : 5.5;
  S.db.ptItems = m && m.ptItems ? clone(m.ptItems) : clone(PTI_DEF);
  S.db.ptiV = (m && m.ptiV) || 0;
  ptiMigrate(S.db);
  S.db.pride = m && m.pride ? clone(m.pride) : clone(PRIDE_DEF);
  S.db.prideExV = (m && m.prideExV) || 0;
  prideMigrate(S.db);
  S.db.tplSoloV = (m && m.tplSoloV) || 0;
  S.db.soloSock = m && m.soloSock ? clone(m.soloSock) : null;
  S.db.ilock = m && Array.isArray(m.ilock) ? clone(m.ilock) : [];
  S.db.rules = m && m.rules && typeof m.rules === 'object' ? clone(m.rules) : null;
  tplNormalize(S.db);
  for (const g in keepG) Object.assign(S.db, keepG[g]);
  SH.builtN = {};
  for (const k in DBS)
    SH.builtN[k] = (DEF[k] || []).length; /* 이 표를 기본 행 몇 줄로 지었나 — 기본 행이 나중에 생긴 표는 다시 짓기 전까지 비교하지 않는다 */
  SH.dbDirty = true;
  reindex();
}
/* base = 마지막으로 맞춘 문서, mine = 지금 내 화면의 문서, theirs = 방금 받은 남의 문서. 문서 칸과 data 안의 칸 하나하나를 비교해 내가 바꾼 칸만 내 값으로. 바꾼 칸이 없으면 null */
function shMerge(base, mine, theirs) {
  const out = clone(theirs);
  let any = false;
  const M = (o, b, m, top) => {
    b = b || {};
    m = m || {};
    for (const k of new Set([...Object.keys(m), ...Object.keys(b)])) {
      if (top && k === 'data') continue;
      if (canon(m[k]) === canon(b[k])) continue;
      any = true;
      if (m[k] === undefined) delete o[k];
      else o[k] = clone(m[k]);
    }
  };
  M(out, base, mine, true);
  out.data = out.data || {};
  M(out.data, base.data, mine.data, false);
  return any ? out : null;
}
function shApplyDoc(kind, id, d) {
  if (kind === 'trainers') {
    d ? shPutTrainer(id, d) : shDelTrainer(id);
    return 't';
  }
  if (kind === 'pokemon') {
    d ? shPutPoke(id, d) : shDelPoke(id);
    return 't';
  }
  if (kind === 'dbedit') {
    d ? SH.ed.set(id, d) : SH.ed.delete(id);
    return 'd';
  }
  if (kind === 'meta') {
    if (id === 'settings') SH.metaL = d || null;
    else if (id.startsWith('set.')) {
      SH.metaG = SH.metaG || {};
      if (d) SH.metaG[id.slice(4)] = d;
      else delete SH.metaG[id.slice(4)];
    } else return '';
    SH.meta = shMetaMerge();
    return 'd';
  }
  if (kind === 'folders') {
    if (d) {
      let f = S.folders.find(x => x.id === id);
      if (!f) {
        f = { id };
        S.folders.push(f);
      }
      f.name = String(d.name || '');
      f._ord = +d.ord || 0;
      f.priv = !!d.priv;
      if (d.rule) f.rule = String(d.rule);
      else delete f.rule;
      if (d.parent) f.parent = String(d.parent);
      else delete f.parent;
      if (d.deco && typeof d.deco === 'object') f.deco = d.deco;
      else delete f.deco;
      if (d.owner) {
        f.owner = String(d.owner);
        f.ownerName = String(d.ownerName || '');
      } else {
        delete f.owner;
        delete f.ownerName;
      }
      if (Array.isArray(d.co) && d.co.length) f.co = d.co.filter(c => c && c.h).map(c => ({ h: String(c.h), n: String(c.n || '') }));
      else delete f.co;
      if (d.dgRoot) f.dgRoot = true;
      else delete f.dgRoot;
      if (d.dgId) f.dgId = String(d.dgId);
      else delete f.dgId;
    } else {
      S.folders = S.folders.filter(x => x.id !== id);
    }
    return 't';
  }
}
/* 11-02 망령 「트레이너 문서가 1초마다 다시 써진다」: 같은 ord 가 둘 이상이면(예: 49 칼데아스 · 카구야 히메) 창마다 지금 순서대로 남아 서로 다른 ord 를 올리고, 그걸 받은 창이 또 고쳐 올리는 줄다리기가 됐다.
   ord 가 같으면 id 순 → 모든 창이 같은 순서 · 같은 ord 로 한 번 맞춘 뒤 멈춘다. 이 줄다리기 중에 옛 화면의 창이 트레이너 문서를 통째로 덮은 것이 21:18 사고 */
function ordCmp(a, b) {
  return a._ord - b._ord || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
function shAfter(paths, what) {
  if (what.t) {
    S.trainers.forEach((t, i) => {
      if (t._ord == null) t._ord = i;
    });
    S.trainers.sort(ordCmp);
    S.folders.forEach((f, i) => {
      if (f._ord == null) f._ord = i;
    });
    S.folders.sort(ordCmp);
  }
  if (what.d) shRebuildDB();
  const want = shWant();
  let reup = false;
  for (const p of paths) {
    if (SH.kept && SH.kept.has(p)) {
      /* 11-03: 내 미전송 수정을 남긴 문서 — 서버 값과 다르므로 다음 저장 때 내 값을 다시 올린다 */ SH.synced.delete(p);
      reup = true;
      continue;
    }
    if (want.has(p)) SH.synced.set(p, canon(want.get(p)));
    else SH.synced.delete(p);
  }
  if (reup) shSchedule(300);
  /* 병합한 문서는 「받은 그대로」를 올라간 값으로 적어 둔다 → 합친 결과가 다음 저장 때 올라간다 */
  if (SH.mergeBase && SH.mergeBase.size) {
    for (const [p, j] of SH.mergeBase) SH.synced.set(p, j);
    SH.mergeBase.clear();
    shSchedule(300);
  }
  try {
    lsSet(K_T, JSON.stringify({ trainers: S.trainers, folders: S.folders, ui: S.ui }));
    if (what.d) lsSet(K_DB, JSON.stringify({ db: S.db, custom: S.custom }));
  } catch (e) {}
  shRender(what);
  mkmChanged();
  if (what.t && SH.ready) {
    clearTimeout(SH.healT);
    SH.healT = setTimeout(shHeal, 4000);
  }
}
let shRT = null,
  shRW = {};
function shRender(what) {
  shRW.t = shRW.t || what.t;
  shRW.d = shRW.d || what.d;
  clearTimeout(shRT);
  shRT = setTimeout(() => {
    const w = shRW;
    shRW = {};
    if (drag) return shRender(w);
    if (S.ui.tab === 'char') {
      if (w.t || w.d) {
        const a = document.activeElement;
        const typing = a && a.matches && a.matches('input,textarea,select') && $('#v-char').contains(a);
        if (typing) {
          const t = trOf(a);
          for (const tr of S.trainers)
            if (tr !== t) {
              const el = $('#tr-' + tr.id);
              if (el) refreshTrainer(tr);
            }
          if (t) RF_PEND.add(t);
          if ($$('#trs section.folder').length !== S.trainers.filter(trVisible).length) renderChar();
        } else renderChar();
      }
    } else if (S.ui.tab === 'type') {
      if ((w.t || w.d) && !layers.length) renderType();
    } else if (w.d && !layers.length) {
      if (S.ui.tab === 'db') {
        const q = $('#dbq');
        const f = q && document.activeElement === q;
        renderDB();
        if (f) {
          const n = $('#dbq');
          n.focus();
          n.setSelectionRange(n.value.length, n.value.length);
        }
      } else if (!$('#v-tbl').contains(document.activeElement)) renderTbl();
    }
  }, 120);
}
async function shInit() {
  let db = null;
  try {
    db = window.MKM_STORE ? await MKM_STORE.connect() : null;
  } catch (e) {
    console.warn('[공유 DB]', e);
    toast('공유 DB에 연결하지 못했습니다: ' + ((e && e.message) || e));
  }
  if (!db) {
    if (window.MKM_RULEBOOK)
      try {
        MKM_RULEBOOK.attach(null);
      } catch (e) {}
    if (window.MKM_STORE && MKM_STORE.configured()) SH.failed = true;
    const el = $('#saved');
    if (el)
      el.textContent =
        window.MKM_STORE && MKM_STORE.configured()
          ? '공유 DB 연결 실패 · 이 브라우저에만 저장'
          : '이 브라우저에만 저장 (js/config.js에 공유 DB 설정 없음)';
    shDot();
    return;
  }
  SH.db = db;
  SH.on = true;
  SH.orph = new Map();
  SH.unsubs = [];
  SH.net = 'ok';
  if (db.onState)
    try {
      db.onState((st, code) => {
        SH.net = st === 'off' ? 'off' : 'ok';
        if (st === 'off') SH.netCode = code || '';
        shDot();
      });
    } catch (e) {}
  if (window.MKM_NOTES)
    try {
      MKM_NOTES.attach(db);
    } catch (e) {}
  if (window.MKM_RULEBOOK)
    try {
      MKM_RULEBOOK.attach(db, () => SH.canWrite !== false);
    } catch (e) {}
  shStatus('공유 저장소 연결 중…');
  SH.canWrite = db.canWrite !== false && !RO_EMB;
  for (const kind of SH_KINDS) {
    SH.init[kind] = false;
    SH.unsubs.push(
      db.collection(kind).onSnapshot(
        snap => {
          if (!SH.ready) {
            SH.buf[kind] = snap.docs.map(d => [d.id, d.data()]);
            SH.init[kind] = true;
            if (SH_KINDS.every(k => SH.init[k])) shStart();
            return;
          }
          const paths = [],
            what = {};
          let W = null;
          for (const ch of snap.docChanges()) {
            const id = ch.doc.id,
              p = kind + '/' + id;
            let d = ch.type === 'removed' ? null : ch.doc.data();
            if (d) {
              const dj = canon(d);
              if (SH.synced.get(p) === dj) continue;
              W = W || shWant();
              const w = W.get(p);
              if (w && canon(w) === dj) {
                SH.synced.set(p, dj);
                shTrack(p, d);
                continue;
              }
            }
            if (!d && !SH.synced.has(p)) continue;
            /* 칸 단위 3-way 병합 (점검 6-3): 아직 못 올린 내 수정이 있는 시트에 남의 저장이 오면, 내가 바꾼 칸은 내 것으로 두고 나머지 칸만 받는다. 합친 결과는 shAfter 뒤에 다시 올린다 */
            if (d && (kind === 'trainers' || kind === 'pokemon')) {
              W = W || shWant();
              const mine = W.get(p),
                bj = SH.synced.get(p);
              if (mine && bj && canon(mine) !== bj) {
                const theirs = canon(d);
                const mg = shMerge(JSON.parse(bj), mine, d);
                if (mg) {
                  d = mg;
                  (SH.mergeBase = SH.mergeBase || new Map()).set(p, theirs);
                }
              }
            }
            const w = shApplyDoc(kind, id, d ? clone(d) : null);
            if (w) what[w] = true;
            paths.push(p);
          }
          if (paths.length) shAfter(paths, what);
        },
        e => {
          shErr(e);
          if (!SH.ready && !SH.init[kind]) {
            SH.initFail = true;
            SH.buf[kind] = [];
            SH.init[kind] = true;
            if (SH_KINDS.every(k => SH.init[k])) shStart();
          }
        }
      )
    );
  }
} /* 처음 읽기에 실패한 종류가 있으면 읽기 전용으로 시작한다 — 빈 목록으로 보고 기본값을 올려 모두의 설정을 덮지 않게. 이미 읽은 종류의 실시간 오류는 받은 내용을 지우지 않는다 */
async function shStart() {
  if (SH.ready || SH.starting) return;
  SH.starting = true;
  if (SH.initFail) {
    SH.canWrite = false;
    toast('공유 DB를 다 읽지 못해 읽기 전용으로 열었습니다 · 새로고침해 주세요');
  }
  const B = SH.buf;
  const empty = SH_KINDS.every(k => !(B[k] || []).length);
  const ui = new Map();
  for (const t of S.trainers) {
    ui.set(t.id, { open: t.open });
    for (const p of t.pokemon) ui.set(p.id, { open: p.open, tab: p.tab });
  }
  if (empty) {
    const has = S.trainers.length || Object.keys(DBS).some(k => (S.custom[k] || []).length);
    let up = false;
    if (!up && has && !SH.initFail) {
      lsSet('mkm_local_before_share', JSON.stringify(backupObj()));
      saveFile('망켓몬_제작기_이_브라우저_백업.json', JSON.stringify(backupObj()));
    }
    if (!up && !SH.initFail) {
      S.trainers = SH.canWrite ? [sampleTrainer()] : [];
      S.folders = [];
      SH.ed = new Map();
      SH.meta = null;
      SH.metaL = null;
      SH.metaG = {};
      shRebuildDB();
    }
    SH.synced = new Map();
    SH.ready = true;
    SH.live = true;
    SH.dbDirty = true;
    renderAll();
    SH.autoOk = 1;
    await shFlush();
    return;
  }
  /* 지난번 공유 DB 에 못 붙어 이 브라우저에만 저장한 수정이 있으면, 공유 DB 내용으로 바꾸기 전에 백업 파일로 남긴다 (백업 불러오기 「지금 목록에 추가」로 되살린다) */
  if (lsGet('mkm_unsynced') && S.trainers.length) {
    const j = JSON.stringify(backupObj());
    lsSet('mkm_local_before_share', j);
    try {
      saveFile(`망켓몬_제작기_미전송_${impStamp()}.json`, j);
    } catch (e) {}
    toast('지난번 공유 DB에 못 올린 수정을 백업 파일로 저장했습니다');
  }
  lsSet('mkm_unsynced', '');
  S.trainers = [];
  S.folders = [];
  SH.orph = new Map();
  SH.ed = new Map();
  SH.meta = null;
  SH.metaL = null;
  SH.metaG = {};
  for (const [id, d] of B.folders || []) shApplyDoc('folders', id, clone(d));
  S.folders.sort(ordCmp);
  for (const [id, d] of B.meta || []) shApplyDoc('meta', id, d);
  for (const [id, d] of B.dbedit || []) shApplyDoc('dbedit', id, clone(d));
  for (const [id, d] of B.trainers || []) shApplyDoc('trainers', id, clone(d));
  for (const [id, d] of B.pokemon || []) shApplyDoc('pokemon', id, clone(d));
  for (const t of S.trainers) {
    const u = ui.get(t.id);
    if (u) t.open = u.open;
    for (const p of t.pokemon) {
      const v = ui.get(p.id);
      if (v) {
        p.open = v.open;
        p.tab = v.tab;
      }
    }
  }
  const paths = [];
  for (const k of SH_KINDS) for (const [id] of B[k] || []) paths.push(k + '/' + id);
  SH.synced = new Map();
  SH.ready = true;
  shAfter(paths, { t: true, d: true });
  SH.live = true;
  if (SH.purge) {
    SH.purge = false;
    SH.synced.delete('meta/set.stpl');
    const n = stplPurge();
    if (n) {
      SH.dbDirty = true;
      toast(`템플릿 『계제 포텐셜』 칸 ${n}개를 비웠습니다 (종족 포텐셜로 대체)`);
    }
  }
  renderAll();
  shStatus(SH.canWrite ? '연결됨 · 함께 수정 중' : '읽기 전용 · 보기만 가능합니다');
  shFlush();
  setTimeout(shMigrateImgs, 4000);
}
function renderAll() {
  if (S.ui.tab === 'char') renderChar();
  else refreshAll();
}

const MKROOT = () => document.getElementById('mk') || document.body;
/* ── 조각 18_notes_link.js — 세션 노트 연동 ── */
/* ---------- 세션 노트 연동: 같은 페이지의 세션 노트가 트레이너를 바로 읽는다 ---------- */
let mkmT = null;
function mkmChanged() {
  clearTimeout(mkmT);
  mkmT = setTimeout(() => window.dispatchEvent(new CustomEvent('mkm-change')), 120);
}
/* 11-15 던전 생성 탭(js/dungen.js)이 쓰는 것 */
/* 11-16 망령 「세션 노트에 잘 정비해 둔 포켓몬 제작 UI 를 왜 내다 버리나」: 던전 야생 시트 = 제작기 트레이너 · 포켓몬 그대로 (던전 탭이 만들고, 고치기는 노트처럼 ?focus=&p=&embed=1 한 장 창) */
async function flushNow(ms) {
  const t0 = Date.now();
  ms = ms || 9000;
  let need;
  try {
    need = shDirtyPaths();
  } catch (e) {
    return false;
  }
  if (!need.length) return true;
  clearTimeout(shTimer);
  SH.pendT = false;
  let kicked = false;
  while (shDirtyPaths(need).length) {
    if (!SH.flushing) {
      shLastFlush = 0;
      shFlush();
    } else if (!kicked) SH.again = true;
    kicked = true;
    await new Promise(r => setTimeout(r, 100));
    if (Date.now() - t0 > ms) return false;
  }
  return true;
}
window.MKM_ENV = {
  db: () => SH.db,
  me: () => ME,
  toast,
  openModal,
  closeModal,
  cardPng,
  cardDc,
  openTrainerCard: t => openTrainerCard(t),
  data: () => S.db,
  prideCost: k => {
    const r = prRow(k);
    return r ? pnum(r[1], null) : null;
  },
  S: () => S,
  newTrainer,
  newPoke,
  fixP,
  save,
  uid,
  flushNow,
  closeLayer: l => {
    const i = layers.findIndex(o => o.l === l);
    if (i < 0) {
      if (l && l.remove) l.remove();
      return;
    }
    const [o] = layers.splice(i, 1);
    o.l.remove();
    if (!layers.length) document.documentElement.classList.remove('modal-on');
    o.onClose && o.onClose();
  },
  shOn: () => !!(SH.on && SH.ready),
  canWrite: () => !!(SH.on && SH.ready && SH.canWrite),
  lvOf: (t, p) => {
    try {
      return lv(t, p);
    } catch (e) {
      return null;
    }
  },
  itemSock: t => itemSockMk(t),
  prideOf: p => {
    try {
      return prideOf(p);
    } catch (e) {
      return p.pride || '';
    }
  }
};
window.MKM = {
  bundle: () => sessionBundle(S.trainers),
  open(id) {
    const t = S.trainers.find(x => x.id === id);
    if (!t) return false;
    if (S.ui.tab !== 'char') showTab('char');
    t.open = true;
    save();
    renderChar();
    const el = document.getElementById('tr-' + id);
    if (el) {
      const r = MKROOT(),
        hd = r.querySelector('.top');
      r.scrollTo({
        top: Math.max(0, el.getBoundingClientRect().top - r.getBoundingClientRect().top + r.scrollTop - (hd ? hd.offsetHeight : 0) - 10)
      });
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 1600);
    }
    return true;
  }
};

/* ---------- 세션 노트에서 고치기 (10-29 망령 「포켓몬 고치기는 제작기 기능 참고」) ----------
   ?focus=<트레이너 id>&p=<포켓몬 id>&embed=1 — 노트가 iframe 으로 연다. 그 트레이너 한 명만 펼쳐 보여 주고(위 막대 · 다른 트레이너 숨김), 포켓몬을 펼쳐 그 자리로 간다.
   노트가 닫기 전에 {mkm:'flush'} 를 보내면 공유 DB 에 다 올린 뒤 {mkm:'flushed', ok} 로 답한다 */
const EMB = (() => {
  try {
    const q = new URLSearchParams(location.search);
    const t = q.get('focus') || '';
    const p = q.get('p') || '';
    const add = q.get('add') || '',
      nu = q.get('new') || '';
    return {
      t,
      p,
      sec: q.get('sec') || '',
      embed: q.get('embed') === '1',
      one: (!!p || !!add) && q.get('all') !== '1',
      done: false,
      add: t && /^(pl|aw)$/.test(add) ? add : '',
      nu: /^(misag|misagnpc)$/.test(nu) ? nu : '',
      made: false
    };
  } catch (e) {
    return { t: '' };
  }
})();
if (EMB.embed) {
  document.documentElement.classList.add('mk-emb');
  const st = document.createElement('style');
  st.textContent =
    'html.mk-emb header.top{display:none!important}html.mk-emb main{padding-top:10px!important}html.mk-emb .favrail,html.mk-emb #verbar,html.mk-emb #tabs{display:none!important}html.mk-emb .embtrs>.folder{margin-top:0}.embone{border:0!important;background:none!important;box-shadow:none!important;padding:0!important}.embhd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 10px;padding:8px 10px;border:1px solid var(--line,#444);border-radius:8px;background:var(--panel,transparent)}.embhd>b{font-size:15px}.embone .plist{margin:0}.embone .pk>.ph .caret{display:none}';
  document.head.appendChild(st);
}
/* 10-30 망령 「미사그에서 아예 제작할 수 있도록 트레이너 추가, 포켓몬/각성체 추가」: 노트가 iframe 으로 연다.
   ?new=misag&embed=1 = 미사그 캠퍼스 폴더에 새 트레이너를 만들어 펼친다. ?focus=<트레이너>&add=pl|aw&embed=1 = 그 트레이너에 PL 포켓몬 · 각성체 시트를 하나 더해 그 한 장만 연다.
   공유 DB 를 다 읽은 뒤 한 번만 만든다(그 전에 만들면 공유 DB 내용으로 바뀌며 사라진다). 만든 것은 부모(노트)에 {mkm:'made', kind, id, tid} 로 알린다 */
const embReady = () => !((SH.on || (window.MKM_STORE && MKM_STORE.configured() && !SH.failed)) && !SH.ready);
function embMake() {
  if (EMB.made || !(EMB.nu || EMB.add)) return '';
  if (!embReady()) return '공유 DB 에서 불러오는 중…';
  if (SH.on && SH.canWrite === false) return '읽기 전용으로 열려 있어 만들 수 없습니다 (서명 · 공유 DB 연결을 확인하세요)';
  const tell = o => {
    try {
      if (window.parent !== window) window.parent.postMessage(Object.assign({ mkm: 'made' }, o), '*');
    } catch (_) {}
  };
  if (EMB.nu) {
    EMB.made = true;
    const NPC = EMB.nu === 'misagnpc' && S.folders.some(f => f.id === MISAG_NPC_FID);
    const t = newTrainer();
    t.name = NPC ? '새 NPC' : '새 학생';
    t.open = true;
    t.folder = NPC ? MISAG_NPC_FID : MISAG_FID;
    t.misag = true;
    t.misagF = true;
    t.solo = false;
    for (const [n, d] of ptItems()) t.base[n] = +d || 0;
    applyTpl(t);
    if (NPC) {
      t.kind = 'npc';
      t.npcF = true;
      if (ME.gm && ME.hash) {
        t.priv = true;
        t.owner = ME.hash;
        t.ownerName = ME.name;
        t.npcP = true;
      }
    } /* 10-30: 노트 「＋ 새 NPC」 = 캠퍼스 / NPC 폴더에 비공개 NPC */
    S.trainers.push(t);
    save();
    EMB.t = t.id;
    EMB.p = '';
    EMB.one = false;
    tell({ kind: 'trainer', id: t.id, name: t.name });
    return '';
  }
  const T = S.trainers.find(x => x.id === EMB.t);
  if (!T) return '';
  EMB.made = true;
  const p = newPoke();
  applySheetTpl(T, p);
  if (EMB.add === 'aw') {
    p.awaken = T.pokemon.some(x => x.awaken === 'free') ? 'c' : 'free';
    awClassSync(T, p);
  }
  T.open = true;
  T.pokemon.push(p);
  save();
  EMB.p = p.id;
  EMB.one = true;
  tell({ kind: 'poke', id: p.id, tid: T.id, aw: p.awaken || '' });
  return '';
}
/* 11-09 망령 「노트 카드에서 그 칸을 누르면 바로 그 칸을 고치게」: 노트가 ?sec= 로 보낸다 (포켓몬 한 장 embed)
   head = 이름 · 레벨 · 프라이드 · 타입 · 알그룹 · stat = 능력치 · ab = 특성(고르는 창까지) · item = 소지품 · ex.<excl|x0…> = 전용(편집 창까지) · pot.<n> = 포텐셜(편집 창까지) · mv.<n> = 기술 */
const EMB_SECT = { head: 'base', stat: 'base', ab: 'base', item: 'base', ex: 'pots', pot: 'pots', mv: 'moves' };
function embSec() {
  const m = /^(head|stat|ab|item|ex|pot|mv)(?:\.([\w-]+))?$/.exec(EMB.sec || '');
  return m ? { k: m[1], a: m[2] || '' } : null;
}
function embGoSec(p, es) {
  const pk = document.getElementById('pk-' + p.id);
  if (!pk || !es) return;
  const q = s => {
    try {
      return pk.querySelector(s);
    } catch (e) {
      return null;
    }
  };
  let el = null,
    go = null;
  if (es.k === 'head') {
    const n = q('#nm-' + CSS.escape(p.id));
    el = n && n.closest('.fgrid');
  } else if (es.k === 'stat') {
    const s = q('.stwrap');
    el = s && (s.closest('.panel') || s);
  } else if (es.k === 'ab') {
    el = q('[data-act="pickAbil"]');
    go = el;
  } else if (es.k === 'item') el = q('[data-act="pickItem"]');
  else if (es.k === 'ex' || es.k === 'pot') {
    el = q(`[data-act="editPot"][data-k="${CSS.escape(es.a)}"]`);
    go = el;
  } else if (es.k === 'mv') el = q(`.mv[data-si="${CSS.escape(es.a)}"]`);
  el = el || pk;
  try {
    el.scrollIntoView({ block: 'center' });
  } catch (e) {}
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 1600);
  if (go && !RO_EMB) setTimeout(() => go.click(), 250);
}
function embRender(root) {
  const wait = embMake();
  if (wait) {
    root.innerHTML = `<div class="empty">${esc(wait)}</div>`;
    return true;
  }
  const ti = S.trainers.findIndex(x => x.id === EMB.t);
  if (ti < 0) {
    root.innerHTML = `<div class="empty">${SH.on && !SH.ready ? '공유 DB 에서 트레이너를 불러오는 중…' : '이 트레이너를 찾지 못했습니다 (비공개라면 「서명」을 확인하세요)'}</div>`;
    return true;
  }
  const t = S.trainers[ti];
  if (!EMB.done) {
    t.open = true;
    const p = EMB.p && t.pokemon.find(x => x.id === EMB.p);
    if (p) {
      p.open = true;
      if (!p.tab) p.tab = 'base';
      const es = embSec();
      if (es) p.tab = EMB_SECT[es.k];
    }
  }
  root.innerHTML = `<div id="trs" class="embtrs">${trainerHTML(t, ti)}</div>`;
  fitFlist(root);
  if (
    !EMB.done &&
    !((EMB.sec === 'pcard' || EMB.sec === 'tcard') && SH.on && !SH.ready) &&
    !(embSec() && EMB.p && !t.pokemon.some(x => x.id === EMB.p))
  ) {
    EMB.done = true;
    if (EMB.sec === 'tcard') {
      /* 11-17 세션 노트 「▤ 한 장 요약」(트레이너) */ setTimeout(() => openTrainerCard(t), 150);
    } else if (EMB.sec === 'pcard') {
      const pp = EMB.p && t.pokemon.find(x => x.id === EMB.p);
      if (pp) setTimeout(() => openPokeCard(t, pp), 150);
    } else if (embSec() && EMB.p) {
      const pp = t.pokemon.find(x => x.id === EMB.p);
      if (pp) setTimeout(() => embGoSec(pp, embSec()), 150);
    } else if (!EMB.one)
      setTimeout(() => {
        const el =
          (EMB.sec && document.querySelector('#tr-' + t.id + ' .' + EMB.sec.replace(/[^a-z]/g, ''))) ||
          document.getElementById(EMB.p ? 'pk-' + EMB.p : 'tr-' + t.id);
        if (el && EMB.sec) {
          el.classList.add('flash');
          setTimeout(() => el.classList.remove('flash'), 1600);
        }
        if (el) {
          const hd = document.querySelector('header.top');
          const off = EMB.embed || !hd ? 0 : hd.offsetHeight;
          window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - off - 8) });
        }
      }, 120);
  }
  return true;
}
/* 10-30 망령 「포켓몬 고치기를 누르면 제작기가 이상하게 떠 — 그 포켓몬 고치는 칸만 나오면 될 거 아니야」:
   ?p= 가 있으면 그 포켓몬 시트 한 장만 (위에 트레이너 이름 · 통솔점 · PT 기술점 한 줄). 「트레이너 전체 보기」로 예전처럼 */
function embOneHTML(t, ti) {
  const pi = t.pokemon.findIndex(x => x.id === EMB.p);
  const p = t.pokemon[pi];
  p.open = true;
  if (!p.tab) p.tab = 'base';
  return `<section class="folder open embone" id="tr-${t.id}" data-ti="${ti}" data-si="${ti}"><div class="embhd"><b>${esc(t.name || '')}</b><span class="small muted">${tMetaHTML(t)}</span><span class="sp" style="flex:1"></span><button type="button" class="btn sm ghost" data-emball title="이 트레이너의 다른 포켓몬 · 자질 · 포인트까지 펼쳐 봐요">트레이너 전체 보기</button></div><div class="plist">${pokeHTML(t, ti, p, pi)}</div></section>`;
}
document.addEventListener('click', e => {
  if (e.target.closest && e.target.closest('[data-emball]')) {
    e.preventDefault();
    EMB.one = false;
    renderChar();
    setTimeout(() => {
      const el = document.getElementById('pk-' + EMB.p);
      if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 8) });
    }, 60);
  }
});
/* 아직 안 올라간 문서 경로 목록 (only 를 주면 그 경로만 본다) */
function shDirtyPaths(only) {
  const out = [];
  if (!SH.on || !SH.ready || !SH.canWrite) return out;
  try {
    const W = shWant();
    if (only) {
      for (const p of only) {
        const b = W.get(p);
        const j = b ? canon(b) : null;
        if (j == null ? SH.synced.has(p) : SH.synced.get(p) !== j && !(SH.bad && SH.bad.get(p) === j)) out.push(p);
      }
      return out;
    }
    for (const [p, b] of W) {
      const j = canon(b);
      if (SH.synced.get(p) !== j && !(SH.bad && SH.bad.get(p) === j)) out.push(p);
    }
    for (const p of SH.synced.keys()) if (!W.has(p)) out.push(p);
  } catch (_) {}
  return out;
}
/* 11-03 저녁: 올릴 게 없으면 바로 답하고, 있으면 「지금 안 올라간 것」만 올라갈 때까지 기다린다 (다른 올리기 · fresh 재동기화가 돌고 있어도 응답을 막지 않게) */
window.addEventListener('message', async e => {
  const d = e.data;
  if (!d || d.mkm !== 'flush' || e.source !== window.parent) return;
  if (RO_EMB) {
    try {
      e.source.postMessage({ mkm: 'flushed', ok: true, ro: true }, '*');
    } catch (_) {}
    return;
  }
  const t0 = Date.now();
  let ok = true;
  try {
    const need = shDirtyPaths();
    if (need.length) {
      clearTimeout(shTimer);
      SH.pendT = false;
      let kicked = false;
      while (shDirtyPaths(need).length) {
        if (!SH.flushing) {
          shLastFlush = 0;
          shFlush();
        } else if (!kicked) {
          SH.again = true;
        }
        kicked = true;
        await new Promise(r => setTimeout(r, 100));
        if (Date.now() - t0 > 9000) {
          ok = false;
          break;
        }
      }
    }
  } catch (x) {
    ok = false;
  }
  try {
    e.source.postMessage({ mkm: 'flushed', ok, ro: SH.on && SH.ready && !SH.canWrite }, '*');
  } catch (_) {}
});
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
/* ── 조각 19_start.js — 시작 · 폰 숫자 칸 ── */
/* ---------- 시작 ---------- */
/* 12-06 망령 「제작기에 로그 정리기를 지우고 세션 노트에 로그 보관소」: 예전 링크(?tab=log · ?oremas=방ID · ?view=로그ID)는 세션 노트의 로그 정리기로 넘긴다 */
const LOG_MOVED = (() => {
  const q = new URLSearchParams(location.search);
  if (q.get('tab') !== 'log' && !q.get('oremas') && !q.get('view')) return false;
  const to = new URLSearchParams();
  for (const k of ['oremas', 'view']) if (q.get(k)) to.set(k, q.get(k));
  location.replace('/mangketmon-notes/logtool/index.html' + (to.toString() ? '?' + to : ''));
  return true;
})();
if (!LOG_MOVED) load();
/* 주소의 ?tab= 은 한 번 쓰고 지운다 */
{
  const q = new URLSearchParams(location.search);
  const tb = q.get('tab');
  if (tb && !LOG_MOVED) {
    if ($('#v-' + tb)) S.ui.tab = tb;
    q.delete('tab');
    try {
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    } catch (e) {}
  }
}
showTab(
  EMB.t || EMB.nu ? 'char' : S.ui.tab || 'char'
); /* 10-30 망령 「편집 버튼 누르면 DB 가 떠」: 노트에서 연 제작기(?focus=)는 마지막 탭과 상관없이 캐릭터 시트로 */
loadFx();
meLoad();
shInit();
/* 아직 공유 DB 에 올라가지 않은 수정이 있으면 탭을 닫기 전에 한 번 묻는다 (그 사이 저장을 한 번 더 시도) */
window.addEventListener('beforeunload', e => {
  if (!SH.on || !SH.ready || !SH.canWrite) return;
  if (!SH.userEdit && !SH.flushing) return;
  /* 11-09 감우 57: 이 창에서 고친 게 없으면 떠날 때 올리지 않는다 */ let dirty = !!SH.flushing;
  try {
    if (!dirty)
      for (const [p, b] of shWant()) {
        const j = canon(b);
        if (SH.synced.get(p) !== j && !(SH.bad && SH.bad.get(p) === j)) {
          dirty = true;
          break;
        }
      }
  } catch (_) {}
  if (dirty) {
    try {
      shFlush();
    } catch (_) {}
    e.preventDefault();
    e.returnValue = '';
  }
});
/* ---------- 폰: 숫자 칸 −/+ (포인트 기본값 · 분배 레벨 · 종족치). 손가락 화면에서만 버튼이 보인다. 꾹 누르면 계속 바뀐다 ---------- */
(() => {
  const RE = /\.(base\.[^.]+|dist)$/;
  const root = document.getElementById('v-char');
  if (!root) return;
  const wrap = () => {
    for (const i of root.querySelectorAll('input[data-p]')) {
      if (!RE.test(i.dataset.p) || i.parentElement.classList.contains('stp')) continue;
      const w = document.createElement('span');
      w.className = 'stp';
      i.replaceWith(w);
      const mk = d => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'stpb';
        b.dataset.stp = d;
        b.tabIndex = -1;
        b.textContent = d > 0 ? '+' : '−';
        b.setAttribute('aria-label', d > 0 ? '1 올리기' : '1 내리기');
        return b;
      };
      w.append(mk(-1), i, mk(1));
    }
  };
  let q = 0;
  new MutationObserver(() => {
    if (q) return;
    q = requestAnimationFrame(() => {
      q = 0;
      wrap();
    });
  }).observe(root, { childList: true, subtree: true });
  wrap();
  const step = (sel, d) => {
    const i = root.querySelector(sel);
    if (!i) return;
    const v = parseFloat(i.value);
    i.value = String(Math.max(0, Math.round(((isNaN(v) ? 0 : v) + d) * 10) / 10));
    i.dispatchEvent(new Event('input', { bubbles: true }));
  };
  let T = null;
  const stop = () => {
    if (!T) return;
    clearTimeout(T.t);
    clearInterval(T.iv);
    const i = root.querySelector(T.sel);
    T = null;
    if (i) i.dispatchEvent(new Event('change', { bubbles: true }));
  };
  root.addEventListener('pointerdown', e => {
    const b = e.target.closest('.stpb');
    if (!b) return;
    e.preventDefault();
    const i = b.parentElement.querySelector('input[data-p]');
    if (!i) return;
    stop();
    const sel = `input[data-p="${CSS.escape(i.dataset.p)}"]`;
    const d = +b.dataset.stp;
    step(sel, d);
    T = {
      sel,
      t: setTimeout(() => {
        if (T) T.iv = setInterval(() => step(sel, d), 90);
      }, 420)
    };
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave'])
    root.addEventListener(
      ev,
      e => {
        if (T && (ev !== 'pointerleave' || (e.target.closest && e.target.closest('.stpb')))) stop();
      },
      true
    );
  root.addEventListener('click', e => {
    if (e.target.closest('.stpb')) e.preventDefault();
  });
})();
