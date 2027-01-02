/* ⚠ 만들어지는 파일 — js/fx/fx/ 의 조각을 고치고 `node tools/parts.js` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */
/* ── 조각 00_head.js — 머리 · 상수 · 작은 도우미 ── */
/* ---------- 효과 엔진 (레디메이드 자동화) ----------
   맵툴 Lib:readymade 의 매크로를 「명령(op)」 목록으로 옮긴 것(data/readymade.js)을 실행한다.
   · 한국어 구문(DSL) ↔ op 목록 양방향 변환 (parse / unparse) — 포텐셜·특성·소지품에 손으로 써 넣거나, 생성기로 만든다.
   · 효과는 포켓몬의 m.fx 에 이름 붙은 항목으로 남고(위력 강화·완화, 우선도, 면역, 감소 무시, 비례 무시, 하늘 위 …),
     공격 창·HP 창·행동 순서·턴 종료가 자동으로 읽는다. 횟수·턴이 다 되면 저절로 사라진다.
   · 모두 순수 함수: 배틀 사본(b)과 문맥(ctx)을 받아 고치고 로그 줄을 돌려준다. 선택·확인이 필요하면 ctx.ask 로 묻는다 (async).
   대상(tgt): self 자신 · ally 아군 전체 · enemy 상대 전체 · others 자신 이외 · all 전체 · ally1 아군 1체 · adj 옆에 선 아군 · enemy1 상대 1체 · front 정면(맞은편 같은 에리어) ·
            randother 자신 이외 무작위 · randally 자신 제외 아군 무작위 · randenemy 상대 무작위 · randall 전원 무작위 · area 지정 에리어(지령) */
'use strict';
/* 10-26 제보(렌): 「상승」(랭크 +N)과 「강화」(배율 ×)를 가른다. lv '' = 랭크+배율(예전 그대로) · 'rank' = 랭크만 · 'mod' = 배율만. 글자도 한 곳에서 */
const iuLabel = iu => {
  const lv = iu.lv || '';
  if (iu.all) return lv === 'rank' ? '랭크 변화 무시' : lv === 'mod' ? '배율 변화 무시' : '변화 모두 무시';
  if (iu.dn) return lv === 'rank' ? '감소(랭크) 무시' : lv === 'mod' ? '저하(배율) 무시' : '감소·저하 무시';
  return lv === 'rank' ? '상승(랭크) 무시' : lv === 'mod' ? '강화(배율) 무시' : '상승·강화 무시';
};
const iuLv = w => (w === 'rank' ? ' 랭크' : w === 'mod' ? ' 배율' : '');
window.OM_FX = (() => {
  const DB = () => window.OM_DB || {},
    B = () => window.OM_BATTLE;
  /* 특성 바꾸기 · 되돌리기 (10-24 망령): 이름만 바꾸면 효과 글(abilityEff)이 예전 특성 그대로 남는다 — 새 특성은 DB 글, 되돌릴 땐 원래 글(제작기 사본 포함)로 */
  const abEff = n => {
    const a = (DB().traits || {})[n] || {};
    return String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
  };
  /* 특성이 그 포켓몬 자신에게 건 효과가 들어 있는 칸 (열쇠 「특성 ← 포켓몬」 · sp 는 열쇠에 주인이 없어 이름으로) · 하나뿐인 칸 */
  const AB_FX_LISTS = ['mods', 'noind', 'prio', 'immune', 'nodrop', 'chance', 'mults', 'sp', 'iuL', 'rkx', 'syncx', 'cmults', 'bases'];
  const AB_FX_ONE = ['float', 'ignoreUp'];
  /* 기한 · 횟수가 끝났거나 「이번 턴」 · 「다음 기술」 · 「N턴 동안」이면 상시가 아니다 — 특성이 돌아와도 다시 걸지 않는다 */
  const abFxStays = e => !(e.until >= 0 || e.turn >= 0 || e.next || e.temp || e.uses === 0);
  /* 10-26 (서서 VS 마리 시험): 특성이 바뀌면 옛 특성이 걸어 둔 자기 효과(내진의 땅 반감 등)를 푼다
     01-02 (작업 908 남은 것 「특성 파괴가 풀려도 상시 효과가 안 돌아온다」): 푼 것 중 상시 효과를 { 칸: [효과] } 로 돌려준다 — 특성이 돌아오면 putAbFx 가 다시 건다. 없으면 null */
  function dropAbFx(m, old) {
    if (!old || !m || !m.fx) return null;
    const F = fx(m);
    const key = old + ' ← ' + m.name;
    const hit = (k, e) => e && (k === 'sp' ? e.name === old : e.key === key || [' (', ' [', '|'].some(c => String(e.key || '').startsWith(key + c)));
    const kept = {};
    for (const k of AB_FX_LISTS) {
      const off = F[k].filter(e => hit(k, e));
      if (!off.length) continue;
      if (k === 'mults') for (const e of off) unmult(m, e);
      F[k] = F[k].filter(e => !hit(k, e));
      if (k === 'bases') baseSync(m);
      const stay = off.filter(abFxStays);
      if (stay.length) kept[k] = stay;
    }
    for (const k of AB_FX_ONE) {
      if (!F[k] || F[k].name !== old) continue;
      if (abFxStays(F[k])) kept[k] = [F[k]];
      F[k] = null;
    }
    return Object.keys(kept).length ? kept : null;
  }
  /* 풀었던 상시 효과를 다시 건다. 그새 같은 것이 걸렸으면 겹치지 않는다. 다시 건 개수를 돌려준다 */
  function putAbFx(m, kept) {
    if (!kept) return 0;
    const F = fx(m);
    let n = 0;
    for (const k of AB_FX_LISTS) {
      const have = new Set(F[k].map(e => e.key));
      for (const e of (kept[k] || []).filter(x => !have.has(x.key))) {
        F[k].push(e);
        holdApply(m, k, e);
        n++;
      }
    }
    for (const k of AB_FX_ONE) {
      if (!kept[k] || F[k]) continue;
      F[k] = kept[k][0];
      n++;
    }
    return n;
  }
  function setAb(m, n, by) {
    const old0 = m.ability;
    if (old0 && old0 !== (n || '')) abLeave(m);
    if (m.abilityOrig == null) {
      m.abilityOrig = m.ability || '';
      m.abilityEffOrig = m.abilityEff || '';
    }
    if (by != null) m.abilityBy = by;
    m.ability = n || '';
    m.abilityEff = abEff(n);
    if (m.abilityOrig === m.ability) resetAb(m);
  }
  function resetAb(m) {
    if (m.abilityOrig == null) return false;
    if (m.ability && m.ability !== m.abilityOrig) abLeave(m);
    m.ability = m.abilityOrig;
    m.abilityEff = m.abilityEffOrig != null ? m.abilityEffOrig : abEff(m.ability);
    delete m.abilityOrig;
    delete m.abilityEffOrig;
    delete m.abilityBy;
    abReturn(m);
    return true;
  }
  const STAT_KO = {
    attack: '공격',
    defense: '방어',
    specialattack: '특공',
    specialdefense: '특방',
    speed: '스피드',
    accuracy: '명중',
    evasion: '회피',
    critical: '급소',
    critical_buff: '급소방호'
  };
  const KO_STAT = {};
  for (const k in STAT_KO) KO_STAT[STAT_KO[k]] = k;
  KO_STAT['특수공격'] = 'specialattack';
  KO_STAT['특수방어'] = 'specialdefense';
  KO_STAT['민첩'] = 'speed';
  KO_STAT['속도'] = 'speed';
  const TGT_KO = {
    koed: '쓰러뜨린 상대',
    any1: '아무나 1체',
    self: '자신',
    ally: '아군 전체',
    allyx: '아군',
    enemy: '상대 전체',
    others: '자신 이외',
    all: '전체',
    ally1: '아군 1체',
    ally1s: '자신 포함 아군 1체',
    adj: '옆 아군',
    enemy1: '상대 1체',
    foept: '상대 PT 전체',
    front: '정면',
    syncally: '동조된 아군',
    syncfoe: '동조된 상대',
    randother: '자신 이외 무작위 1체',
    randally: '자신 제외 아군 무작위 1체',
    randenemy: '상대 무작위 1체',
    randall: '전원 무작위 1체',
    area: '지정 에리어',
    diag: '대각',
    hitopp: '맞은대상옆'
  };
  /* 11-23 09:16 망령 「구문 낱말 아군 자체의 뜻 바꿔야지 · 다 바꿔라」: 낱말 「아군」 = 자신 제외(allyx) · 자신까지면 「아군전체」(ally). 글의 「아군의」 = 자신 제외 · 「아군 전체의」 = 자신 포함과 같은 뜻 */
  const KO_TGT = {
    쓰러뜨린상대: 'koed',
    쓰러뜨린대상: 'koed',
    대상: 'enemy1',
    맞은대상: 'enemy1',
    정면: 'front',
    정면의상대: 'front',
    대각: 'diag',
    대각의상대: 'diag',
    맞은대상옆: 'hitopp',
    반대에리어: 'hitopp',
    옆아군: 'adj',
    옆에선아군: 'adj',
    자신: 'self',
    아군전체: 'ally',
    아군전원: 'ally',
    아군: 'allyx',
    상대전체: 'enemy',
    상대: 'enemy',
    상대PT: 'foept',
    상대PT전체: 'foept',
    자신이외: 'others',
    자신제외아군전체: 'allyx',
    자신제외아군: 'allyx',
    전체: 'all',
    아군1체: 'ally1',
    아군1: 'ally1',
    자신포함아군1체: 'ally1s',
    자신포함아군1: 'ally1s',
    상대1체: 'enemy1',
    상대1: 'enemy1',
    아무나1체: 'any1',
    누구나1체: 'any1',
    무작위1: 'randother',
    자신이외무작위: 'randother',
    상대무작위: 'randenemy',
    전원무작위: 'randall',
    무작위1체: 'randother',
    자신이외무작위1체: 'randother',
    자신이외무작위1: 'randother',
    상대무작위1체: 'randenemy',
    상대무작위1: 'randenemy',
    전원무작위1체: 'randall',
    전원무작위1: 'randall',
    아군무작위: 'randally',
    아군무작위1체: 'randally',
    자신제외아군무작위: 'randally',
    자신제외아군무작위1체: 'randally',
    아군무작위1: 'randally',
    무작위아군: 'randally',
    무작위아군1체: 'randally',
    에리어: 'area',
    지정에리어: 'area',
    동조아군: 'syncally',
    동조된아군: 'syncally',
    동조상대: 'syncfoe',
    동조된상대: 'syncfoe'
  };
  const TYPE_KO = {
    Normal: '노말',
    Fire: '불꽃',
    Water: '물',
    Electric: '전기',
    Grass: '풀',
    Ice: '얼음',
    Fighting: '격투',
    Poison: '독',
    Ground: '땅',
    Flying: '비행',
    Psychic: '에스퍼',
    Bug: '벌레',
    Rock: '바위',
    Ghost: '고스트',
    Dragon: '드래곤',
    Dark: '악',
    Steel: '강철',
    Fairy: '페어리',
    God: '신',
    Shadow: '그림자',
    Wild: '야생'
  };
  const KO_TYPE = {};
  for (const k in TYPE_KO) KO_TYPE[TYPE_KO[k]] = k;
  const NEG = [
    'Poison',
    'Toxic',
    'Burn',
    'Paralysis',
    'Freeze',
    'Sleep',
    'SyrupBomb',
    'Confusion',
    'Flinch',
    'Embrago',
    'Silence',
    'Seal',
    'Powder',
    'Oblivion',
    'TraitBroken',
    'Taunt',
    'Encore',
    'Attract',
    'HealBlock',
    'Disable',
    'Torrment',
    'MeanLook',
    'Bind',
    'OctoLock',
    'Block',
    'Curse',
    'LeechSeed',
    'SaltCure',
    'Nightmare',
    'Yawn',
    'Fear',
    'DeathCount',
    'LockOn',
    'Telekinesis'
  ];
  const FUTURE = [
    'FutureSight',
    'SpontaneousCombustion',
    'ThunderClouds',
    'Rockfallism',
    'StormWarning',
    'TsunamiWarning',
    'InsectInvasion',
    'DoomDesire',
    'SwarmAttack',
    'DarknessOfTheEnd'
  ];
  const ABN = ['Poison', 'Toxic', 'Burn', 'Paralysis', 'Freeze', 'Sleep'];
  /* 「신비의부적」이 상태 이상 말고도 막는 상태. 12-06 망령 「공포」: 「신비의부적」「대타출동」 지속 중이면 실패 (대타출동은 NEG 에 넣어 막는다) */
  const SAFEGUARD_ST = ['Confusion', 'Fear'];
  /* 12-06 망령 「마술의장」: 트레이너마다 고유 포텐셜과 따로 한 칸(제작기 t.mcode = 이름) — 능력 자질의 고유 포텐셜 수에 세지 않고, 웹툴은 고유 포텐셜처럼 발동한다
    (오레마스 import.js 가 unique 끝에 mc:1 로 붙인다). 『마술예장 칼데아』 = 지령 횟수를 쓰지 않고 공격 · 특공 지령의 효과만 낸다 */
  const MCODES = [
    {
      name: '마술예장 칼데아',
      eff: '【1/시】【선행】/이 포텐셜을 『공격(특공) 지령』으로 취급한다.',
      auto: '선택:\n- 공격 지령 → 랭크 지정에리어 공격+1 임시\n- 특공 지령 → 랭크 지정에리어 특공+1 임시'
    },
    { name: '마술협회 제복', eff: '【1/시】【사전】/아군의 【보급】 『포텐셜』 또는 「특성」 하나를 회복시킨다.', auto: '보급회복 지정에리어 하나' },
    {
      name: '아틀라스원 제복',
      eff: '【1/시】【사전】/아군의 「상태 이상」을 치유하고 【탈진】 하나를 회복시킨다.',
      auto: '치유 지정에리어 독,맹독,화상,마비,얼음,잠듦\n탈진회복 지정에리어 하나'
    }
  ];
  /* 11-06 망령: 「독」을 조건·치유·면역으로 쓰면 「맹독」도 포함 (「맹독」 지정은 맹독만) */
  /* 12-10 망령 (쿨레르보 『정을 베는 죄악』 · 『유대 끊기』): 『유대』를 가진 포켓몬 = 포텐셜 · 전용 이름이 「…유대」(사랑의 유대 · 영혼의 유대) */
  function bondOf(m) {
    const L = [].concat((m && m.pots) || [], m && m.excl ? [m.excl] : [], (m && m.exclX) || []);
    return L.some(p => /유대$/.test(String((p && (p.name || p)) || '').replace(/[『』\s]/g, '')));
  }
  /* 12-10 망령 (라게르타 『언니 속성』): 「아군이 (『유대』를 가진) 「알그룹 : X(♀)」일 때」 — 자신을 뺀 필드 위 같은 편 중 그 알그룹 · 성별(· 유대)인 포켓몬이 살아 있을 때 (xOk 의 aeg) */
  const ALLY_EGG_RE =
    /아군이\s*(『\s*유대\s*』\s*(?:를|을)\s*가진\s*)?「\s*알그룹\s*[:：]\s*([^」()（）♂♀]+?)\s*(?:[(（]\s*(♂|♀)\s*[)）])?\s*」\s*일\s*때/;
  function allyEggOf(cl) {
    const q = String(cl || '').match(ALLY_EGG_RE);
    if (!q) return null;
    const e = q[2]
      .split(/[,·\/]/)
      .map(x => x.trim())
      .filter(Boolean);
    return { e, g: q[3] || '', bd: q[1] ? 1 : 0 };
  }
  /* 「특성 : X」가 발동중 = 그 특성 이름의 조건부 배율(cmults)이 지금 켜져 있다 */
  function allyEggOn(a, own) {
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    const nq = x => String(x || '').replace(/\s/g, '');
    const want = a.e.map(nq);
    const gOf = x => {
      const g = String((x && x.gender) || '').trim();
      return g === '♂' || g === '♀' ? g : '무성';
    };
    return (
      !!own &&
      Object.values(B0.mons || {}).some(
        x =>
          x &&
          x.id !== own.id &&
          x.entry &&
          x.hp &&
          x.hp.cur > 0 &&
          x.side === own.side &&
          [].concat(x.egg || []).some(g => want.includes(nq(g))) &&
          (!a.g || gOf(x) === a.g) &&
          (!a.bd || bondOf(x))
      )
    );
  }
  function traitOn(m, tn) {
    const nq = x =>
      String(x || '')
        .replace(/[『』「」\s]/g, '')
        .replace(/^특성:/, '');
    const L = ((m && m.fx && m.fx.cmults) || []).filter(e => nq(e.name) === nq(tn));
    return L.some(e => {
      try {
        return dynOk(e, m, null, {}) || !!(e.alt && xOk(e.alt, m, null, {}));
      } catch (er) {
        return false;
      }
    });
  }
  /* 12-10: 상태가 새로 걸린 턴 (조건 토큰 상태된턴:X) — 웹툴이 직접 거는 「난동부리기」도 같은 칸에 적는다 */
  function stOnMark(m, en) {
    if (!m) return;
    m.stOn = Object.assign({}, m.stOn || {}, { [en]: curTurn() });
  }
  const hasSt = (m, k) => {
    const s = (m && m.states) || {};
    if (k === '이상' || k === '상태이상') return ABN.some(x => !!s[x]);
    return !!s[k] || (k === 'Poison' && !!s.Toxic);
  }; /* 11-10: 상태:이상 = 상태 이상 아무거나 (근성 · 속보 · 이상한비늘 …) */
  const stWide = l => (Array.isArray(l) && l.includes('Poison') && !l.includes('Toxic') ? l.concat(['Toxic']) : l);
  const stDB = () => (DB().states || {}).st || {};
  const stKo = k => (stDB()[k] || {}).ko || k;
  const stKoW = k => String(stKo(k)).replace(/\s+/g, ''); /* 구문에 쓸 때는 띄어쓰기를 뺀다 */
  /* 조건 낱말로 되돌려 쓰기: 「!」가 붙은 값은 「…아님:」 */
  const stateWord = (label, value) => (String(value)[0] === '!' ? ` ${label}아님:${stKoW(String(value).slice(1))}` : ` ${label}:${stKoW(value)}`);
  function stEn(kor) {
    kor = String(kor || '').trim();
    const st = stDB();
    {
      const kq = kor.replace(/\s+/g, '').match(/^예리:?C?\+?(\d)$/);
      if (kq && st['Keen' + kq[1]]) return 'Keen' + kq[1];
    }
    /* 11-10: 「예리 : +1」 · 「예리 : C+2」 = 예리1 · 예리2 */ if (st[kor]) return kor;
    for (const k in st) if (st[k].ko === kor) return k;
    const nk = kor.replace(/\s+/g, '');
    {
      const AL = { 바인드: 'Bind' };
      if (AL[nk] && st[AL[nk]]) return AL[nk];
    }
    /* 11-23 14:06 망령 「바인드라 되어 있는 걸 다 조이기로」: DB · 시트 글을 전부 「조이기」로 바꿨다 — 이 별칭은 방에 남은 옛 글(불러온 지 오래된 포켓몬)용 */ if (
      nk
    )
      for (const k in st) if (String(st[k].ko || '').replace(/\s+/g, '') === nk) return k;
    return '';
  }
  /* 띄어쓰기가 든 상태 이름(「구멍 안」 등)도 한 낱말로 읽도록, 앞 낱말들을 이어 붙여 가장 긴 상태 이름을 찾는다 */
  function takeState(words) {
    for (let n = Math.min(words.length, 4); n > 1; n--) {
      const j = words.slice(0, n).join('');
      if (stEn(j)) {
        words.splice(0, n);
        return stKo(stEn(j));
      }
    }
    return words.shift();
  }
  const typesOf = m => (m.teraActive && m.teraEn && m.teraEn !== '-' ? [m.teraEn] : (m.types || []).filter(t => t && t !== '-'));
  /* 12-29 망령 「타입추가 특성 자동발동하게」: 바뀐 타입을 되돌리는 길은 이 둘뿐 — typesBack 은 원래 타입으로(한글 타입 · 기한까지 같이),
     typesUndo 는 마지막에 바꾼 것만(「2턴 타입 변경」이 끝나면 그 전에 특성이 더해 둔 타입은 남는다) */
  function typesBack(m) {
    for (const k of ['typesBy', 'typeUntil', 'typesPrev', 'typesTrait']) delete m[k];
    if (!m.typesOrig) return false;
    m.types = m.typesOrig;
    delete m.typesOrig;
    m.typesKo = m.types.map(t => TYPE_KO[t] || t);
    return true;
  }
  function typesUndo(m) {
    const prev = m.typesPrev;
    if (!prev || !m.typesOrig) return typesBack(m);
    m.types = prev.types;
    m.typesBy = prev.by;
    m.typesKo = m.types.map(t => TYPE_KO[t] || t);
    delete m.typesPrev;
    delete m.typeUntil;
    if (m.typesTrait) delete m.typesTrait.hid;
    return true;
  }
  /* 기한이 있는 타입 변경을 걸기 전에 지금 모습을 적어 둔다. 기한이 없는 변경은 적어 둔 것을 지운다 */
  function typesKeep(m, turns) {
    if (turns > 0 && m.typesOrig && m.typeUntil != null) return;
    delete m.typesPrev;
    if (turns > 0 && m.typesOrig) m.typesPrev = { types: m.types.slice(), by: m.typesBy };
  }
  const bareName = x =>
    String(x || '')
      .replace(/[『』]/g, '')
      .trim();
  /* 01-01 망령 「타입추가특이 특성파괴(변경)되었을 때 자동으로 그 타입 빼는」 · 「특성파괴가 해제되었을 때 타입추가특의 타입추가」:
     지금 특성이 기한 없이 더한 타입을 m.typesTrait { by 특성, add 더한 타입, was 그 전에 바꾼 것 } 에 적어 둔다 — 그래야 다른 효과가 더한 타입은 두고 그것만 뺀다.
     hid = 기한이 있는 다른 변경이 지금 그 타입을 덮었다. 타입을 아예 갈아 끼우면 적어 둔 것을 지운다 */
  function typesMark(m, op, name, before, was) {
    const timed = op.turns > 0;
    if (op.mode === 'add' && !timed && bareName(name) === bareName(m.ability)) {
      const add = m.types.filter(t => !before.includes(t));
      if (add.length) m.typesTrait = { by: bareName(name), add, was: was || '' };
      return;
    }
    const rec = m.typesTrait;
    if (!rec || op.mode === 'add') return;
    const left = op.mode === 'set' ? [] : rec.add.filter(t => m.types.includes(t));
    if (left.length === rec.add.length) return;
    if (timed) rec.hid = 1;
    else if (left.length) rec.add = left;
    else delete m.typesTrait;
  }
  /* 적어 둔 것이 없는 진행 중 배틀(01-01 이전에 건 것): 원래 타입에 더하기만 했으면 더한 것으로 본다 */
  function typesOldMark(m, name) {
    if (m.typesTrait || !m.typesOrig || m.typeUntil != null || bareName(m.typesBy) !== bareName(name)) return;
    const orig = m.typesOrig.filter(t => t !== '-');
    const add = m.types.filter(t => t !== '-' && !orig.includes(t));
    if (add.length && orig.every(t => m.types.includes(t))) m.typesTrait = { by: bareName(name), add, was: '' };
  }
  /* 그 특성이 더한 타입만 뺀다. 뺀 것(되돌릴 때 쓴다)을 돌려준다 */
  function typesOffBy(m, name) {
    if (!name) return null;
    typesOldMark(m, name);
    const rec = m.typesTrait;
    if (!rec || rec.by !== bareName(name) || !m.typesOrig) return null;
    const cut = list => {
      const left = list.filter(t => t !== '-' && !rec.add.includes(t));
      return left.length ? left : ['Normal'];
    };
    const same = list => list.join() === m.typesOrig.filter(t => t !== '-').join();
    const was = by => (bareName(by) === rec.by ? rec.was : by);
    delete m.typesTrait;
    if (m.typesPrev) {
      const types = cut(m.typesPrev.types);
      if (same(types)) delete m.typesPrev;
      else m.typesPrev = { types, by: was(m.typesPrev.by) };
    }
    if (!rec.hid) m.types = cut(m.types);
    m.typesBy = was(m.typesBy);
    if (m.typeUntil == null && same(m.types)) typesBack(m);
    else m.typesKo = m.types.map(t => TYPE_KO[t] || t);
    return { by: rec.by, add: rec.add };
  }
  /* 뺐던 것을 다시 더한다. 더한 타입의 한글 이름을 돌려준다 */
  function typesOnBy(m, rec) {
    if (!rec || !rec.add || m.typesTrait) return '';
    const has = m.types.filter(t => t !== '-');
    const add = rec.add.filter(t => !has.includes(t));
    if (!add.length) return '';
    const orig = m.typesOrig || m.types.slice();
    const was = (m.typeUntil != null ? (m.typesPrev || {}).by : m.typesBy) || '';
    if (m.typeUntil != null) {
      const prev = m.typesPrev || { types: orig.filter(t => t !== '-'), by: '' };
      m.typesPrev = { types: [...new Set([...prev.types, ...add])], by: rec.by };
    }
    m.typesTrait = { by: rec.by, add, was };
    m.typesOrig = orig;
    if (m.typeUntil == null) m.typesBy = rec.by;
    m.types = [...has, ...add];
    m.typesKo = m.types.map(t => TYPE_KO[t] || t);
    return add.map(t => TYPE_KO[t] || t).join('/');
  }
  /* 특성이 다른 것으로 바뀌기 직전 · 원래 특성으로 돌아온 직후 (setAb · resetAb · 웹툴 상세 창의 손 변경이 같이 부른다) */
  function abLeave(m) {
    const rec = typesOffBy(m, m.ability);
    const kept = dropAbFx(m, m.ability);
    if (m.abilityOrig != null) return;
    if (rec) m.abilityTy = rec;
    if (kept) m.abilityFx = kept;
  }
  function abReturn(m) {
    const ko = typesOnBy(m, m.abilityTy);
    putAbFx(m, m.abilityFx);
    delete m.abilityTy;
    delete m.abilityFx;
    return ko;
  }
  const frac = (base, v) => {
    v = String(v || '').trim();
    const m = v.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (m) return Math.max(1, Math.floor((base * +m[1]) / +m[2]));
    const n = +v;
    return isNaN(n) ? 0 : Math.floor(n);
  };
  const fx = m => {
    m.fx = m.fx || { mods: [], noind: [], prio: [], immune: [], nodrop: [], roles: [] };
    for (const k of ['mods', 'noind', 'prio', 'immune', 'nodrop', 'roles', 'mults', 'chance', 'sp', 'iuL', 'bases', 'cmults', 'rkx', 'syncx'])
      m.fx[k] = m.fx[k] || [];
    return m.fx;
  };
  /* 11-03 망령 「다 해 보자」: 특수 효과(sp) — 추가 공격 · 변경 보호 · 특성 무시 · 기술 타입 · 지속 연장 · 해석 차단 · 무효 관통 · N할 회피 · 추가 효과 배율 · 끌어오기 · 반사.
    m.fx.sp = [{key, name, sp:종류, …}] — 웹툴 공격 창 · 상성 · 해석이 spOf(m, 종류) 로 읽는다 */
  const SP_KO = {
    secimm: '추가 효과 면역',
    extra: '추가 공격',
    protect: '변경 보호',
    mold: '특성 무시',
    mvtype: '기술 타입',
    ext: '지속 연장',
    nodex: '해석 차단',
    scrappy: '무효 관통',
    evade: '회피',
    secx: '추가 효과',
    redirect: '끌어오기',
    noredirect: '끌어오기 무시',
    bounce: '반사',
    keepdef: '수세 유지',
    topmv: '기술 최고 종족치',
    nouturn: '유턴 무효'
  };
  /* 11-05 망령 「가장 높은 · 낮은 능력치 — 종족치 랭크로 따지자 (실수치는 복잡)」: HP 를 뺀 다섯 능력치의 종족치(= 종족치 랭크 순서)로 고른다.
    같으면 공격 · 방어 · 특공 · 특방 · 스피드 순(원작 비스트부스트와 같은 순서). 종족치가 없으면 공격 */
  const PICK5 = ['attack', 'defense', 'specialattack', 'specialdefense', 'speed'];
  function pickStat(m, lo) {
    const b = Array.isArray(m && m.base) ? m.base.map(v => +v || 0) : null;
    if (!b || b.length < 6) return 'attack';
    let bi = 1;
    for (let i = 2; i <= 5; i++) {
      if (lo ? b[i] < b[bi] : b[i] > b[bi]) bi = i;
    }
    return PICK5[bi - 1];
  }
  /* 「최고×1.2 · 최저+1」 한 조각이 그 포켓몬에게는 어느 능력치에 얼마인지 (「스피드면」 값까지) */
  function pickOf(m, p) {
    const k = pickStat(m, p.lo);
    return { k, v: k === 'speed' && p.spd != null ? p.spd : p.v };
  }
  /* 12-05 망령 「만들어」 (따라큐 『수수께끼 탈』): 해석 차단은 묻는 쪽이 조건을 따지지 않으므로 여기서 자신 쪽 조건(탈미발동 · 상태: …)을 본다 */
  /* 12-07 망령 「매직미러 ② 특성 글이 너무 길다」 → 기술 태그 「#반사 불가」: 그 25개 기술은 어떤 「반사」 로도 되돌리지 않는다.
    기술 DB 태그(제작기 data/db.js)가 기준이고, 태그가 안 실린 옛 기술표(웹툴 data/moves.js 등)를 위해 이름 표도 둔다 */
  const NO_BOUNCE = new Set(
    '가드스왑,하트스왑,파워스왑,스피드스왑,가드셰어,파워셰어,아픔나누기,스킬스왑,역할,미러타입,트릭,바꿔치기,기프트패스,흉내내기,스케치,변신,선취,지휘,순서미루기,록온,마음의눈,사이코시프트,악몽,추억의선물,자연의힘'.split(
      ','
    )
  );
  function noBounce(mv) {
    if (!mv) return false;
    const tags = [...(mv.tags || []), ...String(mv.tag || '').split(/[,]+/)].map(t => String(t).replace(/[#\s]/g, ''));
    return tags.includes('반사불가') || NO_BOUNCE.has(String(mv.name || '').replace(/\s/g, ''));
  }
  function spOf(m, kind) {
    const t = curTurn();
    const live = e => (!kind || e.sp === kind) && !itemOff(m, e) && !(e.until >= 0 && t > e.until);
    const L = ((m && m.fx && m.fx.sp) || []).filter(live);
    return kind === 'nodex' ? L.filter(e => (!hasCond(e) || whileOk({ c: e }, m)) && !nodexNulled(m, e)) : L;
  }
  /* 12-25 (오피 『론디니움 야드』 「【지원】/상대의 「데이터 해석을 무효화」하는 포텐셜을 무효화한다」): 맞은편에 이 글을 가진 포켓몬이 살아 있으면
    (【지원】이면 볼 안에 있을 때, 아니면 필드 위일 때) 포텐셜이 건 해석 차단은 없는 것으로 본다 — 소지품 · 특성의 해석 차단은 그대로 */
  const NODEX_NULL_RE = /상대의\s*「\s*데이터\s*해석을\s*무효화\s*」\s*하는\s*포텐셜을\s*무효화/;
  function nodexNulled(m, e) {
    if (!m || !e || e.item) return false;
    const mine = [...(m.pots || []), m.excl, ...(m.exclX || [])].some(p => p && p.name && String(e.name || '') === String(p.name));
    if (!mine) return false;
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    const tm = teamOf(B0, m);
    return Object.values(B0.mons || {}).some(
      x =>
        x &&
        x.hp &&
        x.hp.cur > 0 &&
        teamOf(B0, x) !== tm &&
        [...(x.pots || []), x.excl, ...(x.exclX || [])].some(
          p => p && !p.ph && NODEX_NULL_RE.test(String(p.eff || '')) && !!x.entry === !/【\s*지원\s*】/.test(String(p.eff || ''))
        )
    );
  }
  /* 12-17 망령 (세레나 / 포로쿠루루 『헌팅 마크』 「「회피 : -1」 이하인 상대가 내보내는 기술의 「유턴」 효과를 무효화한다」): 구문 「유턴무효 [상대랭크:회피≤-1 …]」.
    기술을 쓴 쪽(atk)과 다른 편 필드 위 포켓몬 가운데 그 줄이 걸려 있고 조건(상대 = atk)이 맞는 것 — 웹툴 공격 창 「적용」이 유턴 교대 전에 본다 */
  function noUturnBy(b, atk) {
    if (!b || !atk) return null;
    for (const m of Object.values(b.mons || {})) {
      if (!m || !m.entry || !(m.hp && m.hp.cur > 0) || teamOf(b, m) === teamOf(b, atk)) continue;
      const e = spOf(m, 'nouturn').find(x => xOk(x, m, atk));
      if (e) return { m, e };
    }
    return null;
  }

  const tyK = ts => (ts || []).map(t => TYPE_KO[t] || t).join('·');
  function spCond(e) {
    const x = {};
    for (const k of [
      'tmu',
      'sc',
      'fab',
      'dx',
      'ndx',
      'odx',
      'edx',
      'dg',
      'dsg0',
      'xpt',
      'ast',
      'il',
      'iw',
      'aab',
      'oab',
      'wx',
      'trn',
      'cs',
      'ks',
      'fmn',
      'os',
      'ft',
      'hs',
      'oeg',
      'onm',
      'og'
    ])
      if (e && e[k] != null && e[k] !== '' && e[k] !== 0 && !(Array.isArray(e[k]) && !e[k].length)) x[k] = e[k];
    return condStr(x).trim();
  }
  function spDesc(e) {
    const f = [e.types && e.types.length ? tyK(e.types) + ' 기술' : '', e.tg && e.tg.length ? '「' + e.tg.join('」「') + '」' : '', e.cat || '']
      .filter(Boolean)
      .join(' ');
    switch (e.sp) {
      case 'extra':
        return `${f || '기술'}이 명중하면 ${e.n > 1 ? e.n + '번' : '1번'} 더 공격 (위력 ×${e.pw}${e.sure ? ' · 필중' : ''})`;
      case 'protect':
        return (
          (e.what || ['trait']).map(w => (w === 'item' ? '소지품' : w === 'type' ? '타입' : '특성')).join(' · ') + '이(가) 바뀌거나 없어지지 않는다'
        );
      case 'keeptype':
        return `자신의 「타입 : ${(e.types || []).map(t => TYPE_KO[t] || t).join('/')}」이(가) 반드시 유지된다`;
      case 'wxdemerit':
        return '「날씨」에 의한 디메리트를 받지 않는다';
      case 'mold': {
        const w = [
          e.types && e.types.length ? e.types.map(t => TYPE_KO[t] || t).join('·') : '',
          e.mv && e.mv.length ? '「' + e.mv.join('」「') + '」' : '',
          e.rng === 'single' ? '단일기' : e.rng === 'multi' ? '전체기' : ''
        ]
          .filter(Boolean)
          .join(' ');
        return `자신의 ${w ? w + ' ' : ''}기술이 상대의 특성을 무시한다`;
      }
      case 'mvtype':
        return `${e.mv ? '「' + e.mv + '」' : e.from ? tyK([e.from]) + ' 기술' : '모든 기술'} → ${tyK([e.to])} 기술`;
      case 'ext':
        return `${(e.what || []).join('·') || '날씨 · 필드 · 벽'} 지속 +${e.n}턴`;
      case 'nodex':
        return '자신에 대한 데이터 해석을 막는다';
      case 'scrappy':
        return `${e.types && e.types.length ? tyK(e.types) : '모든'} 기술이 ${[...(e.vs || []).map(t => '타입 : ' + (TYPE_KO[t] || t)), ...(e.float ? ['하늘 위'] : [])].join(' · ')}에게도 명중`;
      case 'evade':
        return `${f || '공격'}을 ${e.pct}% 로 회피`;
      case 'secx': {
        const cs = (condStr(e) + (e.rng === 'single' ? ' 단일기' : e.rng === 'multi' ? ' 전체기' : '')).trim();
        const w = cs ? ' (' + cs + ')' : '';
        if (e.mode === 'sure') return `${f || '기술'}의 추가 효과가 반드시 발동${w}`;
        if (e.mode === 'set') return `${f || '기술'}의 추가 효과 확률 = ${e.n}할${w}`;
        if (e.mode === 'add') return `${f || '기술'}에 「${e.n}할 : ${stKo(e.state)}」 추가 효과를 부여${w}`;
        if (e.mode === 'rep') return `${f || '기술'}의 추가 효과를 「${e.n}할 : ${stKo(e.state)}」로 변경${w}`;
        return `${f || '기술'}의 추가 효과 발생률 ×${e.v}${w}`;
      }
      case 'nofail':
        return `${e.mv && e.mv.length ? '「' + e.mv.join('」「') + '」' : '기술'}이(가) 실패 조건으로 실패하지 않는다`;
      case 'nouturn': {
        const cs = condStr(e).trim();
        return `${cs ? '(' + cs + ') ' : ''}상대가 내보내는 기술의 「유턴」 효과를 무효화한다`;
      }
      case 'secimm': {
        const cs = condStr(e).trim();
        return `기술의 추가 효과를 받지 않는다${cs ? ' (' + cs + ')' : ''}`;
      }
      case 'redirect': {
        const cs = condStr(e).trim();
        return `${f || '단일 대상 기술'}의 대상을 자신으로${cs ? ' (' + cs + ')' : ''}`;
      }
      case 'noredirect':
        return `${f ? f + '의 ' : ''}${e.sure ? '필중기의 ' : ''}기술의 대상을 바꾸는 효과(끌어오기 · 날따름)를 무시`;
      case 'bounce': {
        const f2 = [e.types && e.types.length ? tyK(e.types) : '', e.tg && e.tg.length ? '「' + e.tg.join('」「') + '」' : '']
          .filter(Boolean)
          .join(' ');
        return `${f2 ? f2 + ' ' : ''}${e.cat === '변화' || (!e.cat && !f2) ? '변화기를' : e.cat === '공격' ? '공격을' : e.cat ? e.cat + '기를' : '기술을'} 반사한다${(e.x || []).length ? ` (「${e.x.slice(0, 3).join('」「')}」${e.x.length > 3 ? ` 외 ${e.x.length - 3}` : ''} 제외)` : ''}`;
      }
      case 'keepdef':
        return (
          `${e.hp ? '「HP : ' + e.hp + ' 이하」일 때 ' : ''}${(e.mv || []).length ? '「' + e.mv.join('」「') + '」' : f || '공격 기술'}을 내보내도 【수세】가 적용된다` +
          (spCond(e) ? ` (조건:${spCond(e)})` : '')
        );
      case 'topmv':
        return (
          `${(e.mv || []).length ? '「' + e.mv.join('」「') + '」' : '기술'}을 내보낼 때 「${(e.stats || []).map(k => STAT_KO[k] || k).join('·')}」을 가장 높은 종족치와 같은 랭크로` +
          (spCond(e) ? ` (조건:${spCond(e)})` : '')
        );
      default:
        return e.sp;
    }
  }
  const WEATHERS = ['맑음', '비', '모래바람', '눈', '싸라기눈', '짙은안개', '밤', '별하늘', '설경'];
  /* 11-04 감우 (망령 「높음 두 개 개선」): 빛의점토 · 바위 · 그라운드코트 같은 연장 소지품은 itemExt 가 +3 을 이미 준다 — 같은 소지품이 【소지품】 구문(지속연장)으로 또 건 ext 는 세지 않는다 (리플렉터 5+3+3=11 이던 것) */
  /* 11-13 22:38 망령 제보 「진법술이 황진으로 깐 모래바람 · 트릭룸 기술로 깐 트릭룸에 안 붙었다」:
    망령 22:40 「트릭룸엔 적용 안 되는 게 맞다」 — 룸은 「필드」가 아니다(그대로). 진법술 sp 가 등록돼 있지 않아도(등장 때 못 걸린 경우) 포텐셜 칸에 『진법술』이 있으면 +1 —
    단 그 효과가 자신의 「기술」 · 「특성」에서 나온 것일 때만 (ctx.src 'move'|'trait', 없으면 효과 이름이 자기 특성 · 기술 이름과 같은지) */
  function jinFix(self, name, ctx, what, sx) {
    sx = sx || { n: 0, by: [] };
    if (!self) return sx;
    const nm = x => String(x || '').replace(/[『』「」\s]/g, '');
    if ((sx.by || []).some(n => nm(n) === '진법술')) return sx;
    if (![...(self.pots || []), ...(self.excl ? [self.excl] : []), ...(self.exclX || [])].some(p => p && !p.ph && nm(p.name) === '진법술')) return sx;
    const cl = x =>
      String(x || '')
        .replace(/^특성\s*:\s*/, '')
        .replace(/[『』]/g, '')
        .trim();
    const n = cl(name);
    const src =
      ctx && ctx.src
        ? ctx.src === 'move' || ctx.src === 'trait'
        : !!(n && (n === cl(self.ability) || (self.moves || []).some(x => x && cl(x.name) === n)));
    return src ? { n: (+sx.n || 0) + 1, by: [...(sx.by || []), '진법술'] } : sx;
  }
  function spExt(self, what) {
    let n = 0;
    const by = [];
    const it0 = itemExt(self, what);
    const nm = x =>
      String(x || '')
        .replace(/[『』「」]/g, '')
        .trim();
    for (const e of spOf(self, 'ext')) {
      if (it0 && nm(e.name) === nm(it0)) continue;
      if (hasCond(e) && !dynOk(e, self, null, {})) continue;
      const W = e.what || [];
      if (
        !W.length ||
        W.some(
          x =>
            x === what ||
            (x === '날씨' && WEATHERS.includes(what)) ||
            (x === '필드' && /필드$/.test(what)) ||
            (x === '벽' && ['리플렉터', '빛의장막', '오로라베일'].includes(what))
        )
      ) {
        n += +e.n || 0;
        by.push(e.name);
      }
    }
    return { n, by };
  }
  const alive = m => m && m.hp && m.hp.cur > 0;

  /* ── 조각 01_readymade.js — 레디메이드 찾기 (방 덮어쓰기 → 기본) ── */
  /* ===== 레디메이드 찾기: 방 덮어쓰기(dbx.rm) → 기본 ===== */
  function rmAll() {
    const base = DB().readymade || {};
    const ov = (((window.OM_APP || {}).ST || {}).state || {}).dbx;
    const o = (ov && ov.rm) || {};
    const ed = typeof window.MKM_RM === 'function' ? window.MKM_RM() : null;
    /* 제작기 DB 관리의 레디메이드 행이 기본을 덮고, 방의 dbx.rm 이 그 위를 덮는다 */ const all = Object.assign({}, base, ed || {}, o);
    for (const k in all) if (all[k] && all[k].deleted) delete all[k];
    return all;
  }
  /* 11-28 망령 「주인의 호령 1.5배 자동화 안 되고 있는 듯」: 포텐셜 이름은 「주인의 호령 : 능력」, 레디메이드 줄은 「주인의 호령 / 능력」 — 콜론 이름이 없으면 「X / Y」 줄로 */
  function rm(name) {
    if (!name) return null;
    const all = rmAll();
    name = String(name).replace(/『|』/g, '').trim();
    return all[name] || (/[:：]/.test(name) && all[name.replace(/\s*[:：]\s*/, ' / ')]) || null;
  }
  /* 포켓몬의 포텐셜/특성/소지품에 붙은 자동화: 개별 구문(m.auto[name]) → 레디메이드 */
  /* 11-22 【보급】 회복 대상 글 → 대상. 11-14 망령 「「아군」은 자신을 포함하지 않는다(자신 포함이면 「아군 전체」)」: 맨 「아군(포켓몬)의」 = 자신 뺀 아군 · 「아군 1체」 = 자신 뺀 1체 · 「자신을 포함한 아군 1체」 = 자신도.
    트레이너 고유(uq)는 「자신」이 없으니 아군 = 아군 전체 · 1체 = 자신 포함 1체 */
  function supTgt(w, uq) {
    w = String(w || '').replace(/\s/g, '');
    if (/^(?:자신이외|자신을제외|다른)/.test(w)) return 'allyx';
    if (w === '자신') return 'self';
    if (/^자신을포함한/.test(w)) return 'ally1s';
    if (/1체$/.test(w)) return uq ? 'ally1s' : 'ally1';
    if (/^(?:아군전체|아군전원|PT전원)/.test(w)) return 'ally';
    return uq ? 'ally' : 'allyx';
  }
  /* 회복할 것 고르기 (【보급】 회복 …): op.one 이면 ks 중 하나 — 여럿이면 ctx.choose 로 고르고, 못 고르면 첫째. 아니면 전부 */
  async function restPick(m, ks, op, ctx) {
    if (!op.one) return ks;
    if (ks.length < 2 || !(ctx && ctx.choose)) return [ks[0]];
    let r = null;
    try {
      r = await ctx.choose(
        ks.map(k => `${m.name} 『${String(k).replace(/[『』]/g, '')}』`),
        false
      );
    } catch (e) {}
    const i = Array.isArray(r) ? +r[0] : -1;
    return [ks[i >= 0 && i < ks.length ? i : 0]];
  }
  /* 12-06 망령 「머리 꼬리표만 읽게 하는 게 맞지」: 사용 제한 꼬리표(【보급】 · 【탈진】 · 【소진】)는 효과 글 머리(「…/」 바로 앞 꼬리표 무리 — ① ② 마다)에 있을 때만 그 효과의 제한이다.
    본문의 「【탈진】 하나를 회복」(『아틀라스원 제복』) · 「【보급】 … 회복」(『마술협회 제복』)은 제한이 아니다. 웹툴 battle_ui 도 이 하나로 읽는다 (useTag) */
  const HEAD_TAG_RE = {};
  function headTag(eff, ...names) {
    const k = names.join('|');
    const re = HEAD_TAG_RE[k] || (HEAD_TAG_RE[k] = new RegExp(`【\\s*(?:${k})\\s*】(?=(?:\\s*【(?:[^【】]|【[^【】]*】)*】)*\\s*\\/)`));
    return re.test(String(eff || ''));
  }
  /* 12-06 망령 『아틀라스원 제복』 「【탈진】 하나를 회복」: 지금 【탈진】으로 못 쓰는 포텐셜 이름들 — 웹툴 limOf 와 같은 셈(쓴 턴 potTurn[이름] 부터 다음 턴 끝까지) */
  function talLocked(m, T) {
    const pt = (m && m.potTurn) || {};
    return [...(m.pots || []), m.excl, ...(m.exclX || [])]
      .filter(p => p && p.name && headTag(p.eff, '탈진') && pt[p.name] != null && T - +pt[p.name] <= 1)
      .map(p => p.name);
  }
  /* 11-23 망령 「특성의 확률 / 배율을 변경하는 포텐셜」: 특성 레디메이드 · 시트 구문의 숫자를 그 포켓몬의 포텐셜 글(「「특성 : X」의 배율을 강화(1.33배→1.5배)」 · 「…확률이 증가(3할→5할)」)대로 바꿔 돌려준다. 「상성 : 2~8배」 조건이 붙은 것은 웹툴이 따로 본다 */
  function traitTune(m, name, res) {
    try {
      if (!res || !res.ops || !res.ops.length || !m) return res;
      const nq = x =>
        String(x || '')
          .replace(/[『』\s]/g, '')
          .replace(/^특성:/, '');
      const me = nq(name);
      const T = [];
      for (const p of [...(m.pots || []), m.excl, ...(m.exclX || [])]) {
        const e = String((p && p.eff) || '');
        if (!/특성\s*:/.test(e) || !/→/.test(e)) continue;
        for (const cl of e.split(/\n|(?=[①-⑳])/)) {
          if (/「상성\s*:/.test(cl)) continue;
          const q = cl.match(/「특성\s*:\s*([^」]+)」[^(（]*[(（]\s*([\d.\/]+)\s*(할|배|%)?\s*→\s*([\d.\/]+)\s*(할|배|%)?\s*[)）]/);
          if (!q || nq(q[1]) !== me) continue;
          T.push({ u: q[3] || q[5] || '', from: q[2], to: q[4] });
        }
      }
      if (!T.length) return res;
      const num = v => {
        const a = String(v).split('/');
        return a.length === 2 ? +a[0] / +a[1] : +v;
      };
      const walk = o => {
        if (Array.isArray(o)) {
          o.forEach(walk);
          return;
        }
        if (!o || typeof o !== 'object') return;
        for (const k of Object.keys(o)) {
          const v = o[k];
          if (v && typeof v === 'object') {
            walk(v);
            continue;
          }
          for (const t of T) {
            if (t.u === '할' || t.u === '%') {
              const f = t.u === '할' ? +t.from * 10 : +t.from,
                g = t.u === '할' ? +t.to * 10 : +t.to;
              if ((k === 'p' || k === 'pct' || k === 'chance') && +v === f) o[k] = g;
              else if (k === 'n' && o.sp === 'secx' && +v === +t.from) o[k] = +t.to;
            } else if (t.u === '배') {
              if (typeof v === 'number' && Math.abs(v - +t.from) < 0.006 && k !== 'turns' && k !== 'uses' && k !== 'turn') o[k] = +t.to;
            } else {
              if (typeof v === 'string' && v === t.from) o[k] = t.to;
              else if (typeof v === 'number' && Math.abs(v - num(t.from)) < 1e-6 && /\//.test(t.from)) o[k] = num(t.to);
            }
          }
        }
      };
      const r2 = JSON.parse(JSON.stringify(res));
      walk(r2.ops);
      r2.tuned = 1;
      return r2;
    } catch (e) {
      return res;
    }
  }
  /* 11-23 망령 「계속 작업」 — 특성의 발동 조건을 바꾸는 포텐셜 (자기 포텐셜 · 전용 글):
    sure 「(「S」 상태일 때 · 【사전】 이번 턴) 「특성 : X」가 반드시 발동한다」 · nc 「…「특성 : X」가 「비접촉기」에도 발동한다」 · swap 「「특성 : X」로 상승하는 능력치를 「Y( : +N)」로 변경한다」.
    조건: 「S」 상태일 때 = 그 상태 · 「T」 기술을 내보낸 턴 = 이번 턴 마지막 기술의 태그 · 이름 · 【사전】/【선행】/【N/시】(【자동】 아님) = 이번 턴에 그 포텐셜을 발동했을 때(potTurn._share). 그 밖의 조건(해석한 상대에게 · …했을 때)이 붙은 줄은 읽지 않는다 */
  function traitMods(m, name) {
    const out = { sure: '', sureAlt: null, nc: '', swap: null, wide: '', tgt: '', give: '', selfGate: 0, selfOn: '', cans: [] };
    try {
      if (!m) return out;
      const nq = x =>
        String(x || '')
          .replace(/[『』\s]/g, '')
          .replace(/^특성:/, '');
      const me = nq(name || m.ability);
      if (!me) return out;
      const T = curTurnB();
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      const cur = (B0.mons || {})[m.id] || m;
      const used = n => {
        const S0 = (cur.potTurn || {})._share;
        return !!(S0 && +S0.t === T && (S0.u || []).some(u => u && nq(u.n) === nq(n)));
      };
      for (const p of [...(m.pots || []), m.excl, ...(m.exclX || [])]) {
        const e = String((p && p.eff) || '');
        if (!/특성\s*:/.test(e)) continue;
        const head = (e.match(/^\s*[①-⑳]?\s*((?:【(?:[^【】]|【[^【】]*】)*】\s*)+)/) || ['', ''])[1];
        for (const cl of e.split(/\n|(?=[①-⑳])/)) {
          const tn = cl.match(/「특성\s*:\s*([^」]+)」/);
          if (!tn || nq(tn[1]) !== me) continue;
          const kSure = /「특성\s*:\s*[^」]+」\s*(?:이|가)\s*반드시\s*발동한다/.test(cl),
            kNc = /「특성\s*:\s*[^」]+」\s*(?:이|가)\s*「비접촉기」에도\s*발동한다/.test(cl),
            sw = cl.match(
              /「특성\s*:\s*[^」]+」\s*(?:이|가|으로|로)?\s*(?:상승하는|상승시키는|감소시키는|감소하는|적용하는|강화하는)\s*능력치?(?:를|을)\s*「([^」]+)」\s*(?:으로|로)\s*변경(?:한다|할\s*수\s*있다)/
            ),
            kWide = /「특성\s*:\s*[^」]+」의\s*대상이\s*「범위\s*:\s*자신\s*이외」가\s*된다/.test(cl),
            /* 11-23 망령 「손으로 처리하는 것들도 작업해놔」: 대상을 「대각」으로 · 대상을 선택 · 픽업 소지품을 아군에게 · 자신에게 적용 */ kDiag =
              /「특성\s*:\s*[^」]+」의\s*대상을\s*「대각」(?:으로|로)\s*변경/.test(cl),
            kPick = /「특성\s*:\s*[^」]+」의\s*대상을\s*선택할\s*수\s*있다/.test(cl),
            kGive = /「특성\s*:\s*[^」]+」(?:으로|로)\s*착용할\s*「?\s*소지품\s*」?의\s*대상을\s*아군(?:으로|로)\s*변경/.test(cl),
            kSelf = /「특성\s*:\s*[^」]+」(?:이|가)\s*(?:자신에게(?:도)?|자신을\s*대상으로(?:도)?|자신도)\s*적용(?:된다|한다)/.test(cl);
          /* 11-23 실전 방 시험: 실제 글은 「자신을 대상으로 적용된다」 */ if (
            !kSure &&
            !kNc &&
            !sw &&
            !kWide &&
            !kDiag &&
            !kPick &&
            !kGive &&
            !kSelf
          )
            continue;
          if (kSelf) out.selfGate = 1;
          /* 11-23 망령 「선택형은 발동 여부 물어보고」: 「…할 수 있다」 줄은 웹툴이 등장 때 물어 trOpt[포텐셜] 에 적은 답으로 */ const can =
            !kPick && /할\s*수\s*있다/.test(cl);
          if (can) {
            out.cans.push({ pot: p.name, line: cl.trim(), once: /【\d+\/시】/.test(cl) || /【\d+\/시】/.test(head) });
            if ((cur.trOpt || {})[p.name] !== 1) continue;
          }
          if (/했을\s*때|되었을\s*때|내보내면|확률로/.test(cl)) continue;
          if (/해석(?:한|된|되어)\s*(?:있는\s*)?상대/.test(cl) && !foeAnalyzed(cur))
            continue; /* 11-23 「데이터를 해석한 상대에게」 = 우리 편이 해석한 상대가 필드에 있을 때 */
          if (/「최후의\s*1체」일\s*때/.test(cl)) {
            if (Object.values(B0.mons || {}).some(x => x && x.id !== cur.id && teamOf(B0, x) === teamOf(B0, cur) && alive(x))) continue;
          } else {
            const fm = cl.match(/「([^」:]+)」일\s*때/);
            if (fm) {
              const fn = fm[1].trim(),
                fs = cur.forms || m.forms || [],
                now = +cur.formIdx >= 0 ? String((fs[+cur.formIdx] || {}).name || '') : '';
              if (fs.some(x => x && x.name === fn)) {
                if (now !== fn) continue;
              } else if (/모습$/.test(fn) && fs.length) {
                if (now) continue;
              }
            }
          } /* 11-23 「최후의 1체」일 때 · 「낮의 모습」일 때(폼체인지하지 않은 원래 모습) */
          /* 11-23 18시 망령 타나토스 「①「무덤」 지역일 때 「특성 : 묘지기」가 반드시 발동한다」: 지역 조건 — 반드시 발동 줄이면 판정할 때마다 보게 조건으로 넘기고(sureAlt), 그 밖의 줄은 지금 그 지역이 아니면 건너뛴다 */ let RG =
            null;
          {
            const rg = cl.match(/「([^」:]+)」\s*지역(?:일|에\s*있을|에서)\s*때/) || cl.match(/「지역\s*:\s*([^」]+)」/);
            const ae = rg ? null : allyEggOf(cl);
            if (rg || ae) {
              RG = rg ? { il: rg[1].trim() } : { aeg: ae };
              if (!kSure && !xOk(RG, cur, null, null)) continue;
            }
          }
          const st = cl.match(/「([^」:]+)」\s*상태일\s*때/);
          if (st) {
            const k = stEn(st[1]);
            if (!k || !hasSt(cur, k)) continue;
          }
          const mt = cl.match(/「([^」:]+)」\s*(?:기술)?(?:을|를)\s*내보낸\s*턴/);
          if (mt) {
            const lm = cur.lastMove;
            if (!lm || +lm.turn !== T) continue;
            const md = ((window.OM_DB || {}).moves || {})[lm.name] || {};
            const tags = String(md.tag || '').split(/[,\s#]+/);
            if (nq(lm.name) !== nq(mt[1]) && !tags.includes(mt[1].trim())) continue;
          }
          const tg = (cl.match(/^\s*[①-⑳]?\s*((?:【(?:[^【】]|【[^【】]*】)*】\s*)+)/) || ['', ''])[1] || head;
          if (!can && (/【\s*(사전|선행)\s*】/.test(tg) || (/【\d+\/시】/.test(tg) && !/【\s*자동\s*】/.test(tg))) && !used(p.name)) continue;
          if (kDiag) out.tgt = 'diag';
          if (kPick) out.tgt = 'pick';
          if (kGive) out.give = p.name;
          if (kSelf) out.selfOn = p.name;
          if (kSure) {
            if (RG) {
              if (!out.sure) out.sureAlt = RG;
              if (xOk(RG, cur, null, null)) out.sure = out.sure || p.name;
              else out.surePend = p.name;
            } else {
              out.sure = p.name;
              out.sureAlt = null;
            }
          }
          if (kNc) out.nc = p.name;
          if (kWide) out.wide = p.name;
          if (sw) {
            const q = sw[1].match(/^([^:]+?)\s*(?::\s*([+\-]\d+))?$/);
            const ks = (q ? q[1] : sw[1])
              .split('/')
              .map(x => KO_STAT[x.trim()])
              .filter(Boolean);
            if (ks.length) out.swap = { stats: ks, n: q && q[2] ? +q[2] : null, ko: (q ? q[1] : sw[1]).trim(), by: p.name };
          }
        }
      }
    } catch (e) {}
    return out;
  }
  function traitTune2(m, name, res) {
    try {
      if (!res || !res.ops || !res.ops.length || !m) return res;
      const tm = traitMods(m, name);
      if (!tm.sure && !tm.surePend && !tm.swap && !tm.tgt && !tm.selfGate) return res;
      const r2 = JSON.parse(JSON.stringify(res));
      const walk = ops => {
        for (const o of ops || []) {
          if (!o) continue;
          if (tm.sure && (o.p || o.pl)) {
            o.p = 100;
            delete o.pl;
          }
          /* 11-23 18시 「반드시 발동」: 조건부 배율(묘지기 — 필드특성:미라)은 조건을 뗀다. 지역 조건이 붙은 반드시 발동이면 떼지 않고 「또는 지역:X」(alt)로 — 판정할 때마다 본다 */ if (
            (tm.sure || tm.surePend) &&
            o.k === 'mult' &&
            hasCond(o) &&
            !o.rnd &&
            !(o.picks && o.picks.length)
          ) {
            if (tm.sureAlt) o.alt = tm.sureAlt;
            else if (tm.sure) for (const k of COND_F) delete o[k];
          }
          if (tm.tgt === 'diag' && (o.tgt === 'enemy1' || o.tgt === 'front')) o.tgt = 'diag';
          if (tm.tgt === 'pick' && o.k === 'statefx' && o.pick === 'one') o.pick = 'ask';
          if (tm.selfGate && !tm.selfOn && o.tgt === 'ally') o.tgt = 'allyx';
          if (tm.selfOn && o.tgt === 'allyx') o.tgt = 'ally';
          /* 11-23 08:58 망령 「아군의 는 기본적으로 자신을 제외한다」: 기본이 자신 제외 → 「자신에게 적용」이 켜지면 자신 포함 */ if (
            tm.swap &&
            (o.k === 'rank' || o.k === 'mult') &&
            o.stats
          ) {
            const vs = Object.values(o.stats);
            const v = tm.swap.n != null ? tm.swap.n : vs.length ? vs[0] : 1;
            o.stats = {};
            for (const k of tm.swap.stats) o.stats[k] = v;
          }
          if (o.opts) for (const x of o.opts) walk(x.ops);
        }
      };
      walk(r2.ops);
      r2.tuned = 1;
      return r2;
    } catch (e) {
      return res;
    }
  }
  /* 11-23 망령 「정면으로 고정 한댔잖아」(217번 결정 — 선전포고만 고쳐져 있었다): 특성 글의 대상이 「정면」인데 레디메이드 · 글 해석이 「상대 1체」(고르는 창)로 돼 있으면 정면으로 — 간이계약 · 겁주기 · 견제사격 · 눈총 … 전부. 시트에 직접 쓴 구문(own)은 그대로 */
  function frontFix(m, res) {
    try {
      if (!res || !res.ops || !res.ops.length || res.src === 'own') return res;
      const t = String(res.text || (m && m.abilityEff) || '').replace(/<br\s*\/?>/gi, '\n');
      if (!/「정면」\s*(?:을|를|에게|의\s*「소지품」|의\s*모습)/.test(t)) return res;
      let hit = 0;
      const r2 = JSON.parse(JSON.stringify(res));
      const walk = ops => {
        for (const o of ops || []) {
          if (!o) continue;
          if (o.tgt === 'enemy1') {
            o.tgt = 'front';
            hit = 1;
          }
          if (o.opts) for (const x of o.opts) walk(x.ops);
        }
      };
      walk(r2.ops);
      return hit ? r2 : res;
    } catch (e) {
      return res;
    }
  }
  function autoOf(m, kind, name) {
    const r0 = autoOf0(m, kind, name);
    return kind === 'trait' ? traitTune2(m, name, traitTune(m, name, frontFix(m, r0))) : r0;
  }
  /* 12-25 망령 「오리지널 소지품은 상세 조정에 넣어서 작동」: 시트에 적어 둔 소지품(itemOwn)은 같은 이름의 레디메이드를 쓰지 않는다 */
  function sheetItem(m, name) {
    const nk = v =>
      String(v || '')
        .replace(/『|』/g, '')
        .trim();
    return [m, ...((m && m.items2) || [])].some(
      x => x && x.itemOwn && nk(x.item) === name && nk(x.itemOwn.name) === name && (x.itemOwn.eff || x.itemOwn.auto)
    );
  }
  function autoOf0(m, kind, name) {
    name = String(name || '')
      .replace(/『|』/g, '')
      .trim();
    const own = ((m && m.auto) || {})[name];
    if (own && own.ops && own.ops.length)
      return Object.assign(
        { name, src: 'own' },
        own
      ); /* 11-03 21:58 망령 「어태커 · 에이스 자동화가 안 들어가 있다」: 시트 구문 칸이 비었거나 못 읽는 글(ops 0개)이면 레디메이드로 넘어간다 — 예전엔 빈 시트 구문이 레디메이드를 가렸다 */
    if (kind === 'item' && sheetItem(m, name)) return null;
    if (kind === 'pot' && m && m.tid) {
      const bt = (((window.OM_APP || {}).ST || {}).state || {}).battle;
      const tr = bt && bt.trainers && bt.trainers[m.tid];
      const u =
        tr &&
        (tr.unique || []).find(
          x =>
            x &&
            String(x.name || '')
              .replace(/『|』/g, '')
              .trim() === name
        );
      if (u && u.auto && u.auto.ops && u.auto.ops.length) return Object.assign({ name, src: 'unique' }, u.auto);
    }
    /* 11-15 망령 「(시트 칸의) 닌자는 고유로 임명하려고 임시로 넣어 둔 것」: 「『바닐라』인 아군을 N턴 동안 『닌자』로 임명한다」(전은영 고유 『신출귀몰 종횡무진』) — 구문이 없어도 임명 줄로 */
    if (kind === 'pot' && m && m.tid) {
      const bt = (((window.OM_APP || {}).ST || {}).state || {}).battle;
      const tr = bt && bt.trainers && bt.trainers[m.tid];
      const src = [].concat((tr && tr.unique) || [], m.pots || [], m.excl ? [m.excl] : [], m.exclX || []);
      const u = src.find(
        x =>
          x &&
          String(x.name || '')
            .replace(/『|』/g, '')
            .trim() === name
      );
      const t = u ? String(u.eff || '') : '';
      const ap = t.match(/『\s*([^』]+?)\s*』\s*인\s*아군을\s*(\d+)\s*턴\s*동안\s*『\s*([^』]+?)\s*』\s*(?:으로|로)\s*임명/);
      if (ap && !rm(name)) return { name, src: 'apt', text: t, ops: [{ k: 'appoint', from: ap[1], role: ap[3], turns: +ap[2], tgt: 'allies' }] };
      /* 11-23 저녁 감우 257b 망령 「퀄러는 공용 포텐셜」: 「(발동한 뒤) 필드 위에 있는 한 적진의 『에이스』를 무효화한다」 — 구문 · 레디메이드 줄이 없으면 역할무효 줄로 (웹툴 battle_ui roleNullWhy · roleNullWatch 가 이어받는다) */
      /* 11-26 363 검토 「이 포텐셜을 『X』로 취급한다」(풍작술 · 보법술 · 유인술 · 조준술 …): 구문 · 레디메이드가 없으면 『X』의 레디메이드를 그대로 (조건절 「~때」 · 「임의의」가 붙은 것은 빼고) */
      {
        const al = t
          .split(/\n|(?=[①②③④⑤])/)
          .map(x => x.match(/^[^때]*이\s*포텐셜을\s*[『「]\s*([^』」\/]+?)\s*[』」]\s*(?:으로|로)\s*취급/))
          .find(Boolean);
        const r0 = al ? rm(name) : null;
        if (al && !(r0 && r0.ops && r0.ops.length)) {
          const rx = rm(al[1]);
          if (rx && rx.ops && rx.ops.length) return Object.assign({}, rx, { name, src: 'alias', alias: al[1] });
        }
      }
      /* 11-26 09:45 망령 「반대로 ~가 발동하지 않는다. ~를 무효화한다. 이런 쪽도」: 「(필드 위에 있는 한) (적진|상대)의 『X』를 무효화 · 『X』가 발동하지 않는다」도 같은 장치(rolenull — 가진 포켓몬이 필드에 있는 동안 맞은편의 이름이 X 인 포텐셜을 끈다)로 */
      {
        const rn = t.match(
          /(?:필드\s*위에\s*있는\s*한\s*)?(적진|상대(?:\s*포켓몬)?|대상|적|「\s*정면\s*」)의\s*『\s*([^』]+?)\s*』\s*(?:(?:를|을)\s*무효화|(?:이|가|은|는)\s*발동하지\s*않)/
        );
        const r0 = rn ? rm(name) : null;
        /* 12-25 (오피 『방위병의 돌파』 「【동조 (상대)】/「정면」의 『블로커』를 무효화한다」): 「정면」의 = 맞은편 같은 에리어의 포켓몬만 (front) */
        if (rn && !(r0 && r0.ops && r0.ops.length))
          return { name, src: 'rolenull', text: t, ops: [{ k: 'rolenull', role: rn[2].trim(), ...(/정면/.test(rn[1]) ? { front: 1 } : {}) }] };
      }
      /* 11-15 망령 「(설거인의 흡냉) 아군에게서 빼앗는 거야」: 「「X」 상태일 때 턴 가장 마지막에 「타입 : Y」인 아군의 「HP」를 1/8 드레인 한다」 — 그 타입 아군(자신 제외)에게서 최대 HP 1/8 을 깎아 그만큼 자신이 회복 */
      /* 11-22 망령 「【보급】 횟수를 회복시키는 포텐셜 자동화」: 효과가 「(자신 · 아군 전체 · 아군 (포켓몬) 1체)의 【보급】 (포텐셜의 사용 횟수)을 회복한다」 한 줄뿐이면 구문 없이 보급회복 (리베라 고유 『인연으로 끌어내다』) — 「…때」가 붙은 줄은 battle_ui 계기가 맡는다 */
      {
        const body = t.replace(/^[\s①-⑳]*((?:\s*【(?:[^【】]|【[^【】]*】)*】)+)\s*\/?/, '').trim();
        const sr = body.match(
          /^([^.\n]*?)(자신\s*이외의\s*아군(?:\s*전체)?|자신을\s*제외한\s*아군(?:\s*전체)?|다른\s*아군(?:\s*전체)?|자신|아군\s*전체|아군\s*전원|PT\s*전원|(?:아군|자신을\s*포함한\s*아군)\s*(?:포켓몬\s*)?1\s*체|아군(?:\s*포켓몬)?)의\s*【\s*보급\s*】\s*(포텐셜(?:의\s*(?:사용\s*)?횟수)?)?\s*(?:을|를)\s*회복(?:한다|시킨다)\.?$/
        );
        if (sr && !/때|경우|면\s/.test(sr[1]) && !rm(name)) {
          const w = sr[2].replace(/\s/g, '');
          const uq = !!(tr && (tr.unique || []).includes(u));
          const tg = supTgt(w, uq);
          return { name, src: 'suprest', text: t, ops: [Object.assign({ k: 'suprest', tgt: tg }, /^ally1/.test(tg) && sr[3] ? { one: 1 } : {})] };
        }
      }
      const dr = t.match(
        /(?:「\s*([^」]+?)\s*」\s*상태일\s*때\s*)?턴\s*가장\s*마지막에\s*「\s*타입\s*:\s*([^」]+?)\s*」\s*인\s*아군의\s*「?\s*HP\s*」?\s*(?:을|를)\s*(\d+\/\d+)\s*(?:만큼\s*)?드레인/
      );
      if (dr && !rm(name)) {
        const r0 = parse((dr[1] ? '조건 상태:' + dr[1] + '\n' : '') + '피해 ' + dr[3] + ' 자신제외아군 드레인 대상타입:' + dr[2]);
        if (r0 && r0.ops && r0.ops.length) return { name, src: 'drain', text: t, ops: r0.ops };
      }
    }
    const key = kind === 'trait' ? '특성 : ' + name : kind === 'item' ? '소지품 : ' + name : name;
    const r = rm(key) || (kind !== 'pot' ? rm(name) : null);
    if (!r) return null;
    /* 10-24 망령: 레디메이드 특성 · 소지품은 글(text)이 빈 것이 많아 확률(N할로) · 【등장】 표식을 못 읽었다 — 비었으면 DB 효과 글을 채워 준다 */
    if (!r.text && kind !== 'pot') {
      const t = effOf(kind, name);
      if (t) return Object.assign({ name, src: 'rm', key }, r, { text: t, textDb: 1 });
    }
    return Object.assign({ name, src: 'rm', key }, r);
  }
  /* 특성 · 소지품의 DB 효과 글: 오레마스(OM_DB.traits · items) → 제작기(MKM_DB.abil · items) */
  function effOf(kind, name) {
    try {
      const D = window.OM_DB || {};
      const M = window.MKM_DB || {};
      if (kind === 'trait') {
        const t = (D.traits || {})[name];
        if (t) return String(t.multi || t.single || '');
        const r = (M.abil || []).find(x => x && x[1] === name);
        return r ? String(r[2] || '') : '';
      }
      if (kind === 'item') {
        const t = (D.items || {})[name];
        if (t) return String(t.eff || '');
        const r = (M.items || []).find(x => x && x[1] === name);
        return r ? String(r[4] || '') : '';
      }
    } catch (e) {}
    return '';
  }
  /* 레디메이드 발동 확률: 레디메이드에 적어 둔 확률(p, 1~100)이 먼저, 없으면 효과 글(N할로 · N% 확률 · 저/중/고확률 · 드물게)에서. 0 = 확률 없음 */
  function rmChance(a, text) {
    const p = a && a.p;
    if (p != null && p !== '' && isFinite(+p) && +p > 0) return Math.min(100, +p);
    const t = String((a && a.text) || text || '');
    const c = chanceOf(t);
    if (c) return c;
    const pl = timing(t).percent;
    return pl ? percentOf(pl) : 0;
  }

  /* ── 조각 02_target.js — 대상 고르기 ── */
  /* ===== 대상 고르기 ===== */
  /* 10-24 망령: 개인전 — 트레이너에 solo 가 켜져 있으면 같은 진영이어도 그 트레이너 혼자 한 편 (오레마스 OM_TEAM 과 같은 규칙) */
  function teamOf(b, m) {
    const t = ((b && b.trainers) || {})[m && m.tid];
    return t && t.solo ? 'solo:' + m.tid : (m && m.side) || '';
  }
  /* 11-03 20:44 망령 「커맨더 · 옵저버 같은 【방호】 아군 배율」: 【유일】 — 같은 이름의 효과를 다른 포켓몬에게서 이미 받은 대상은 빼고 건다 (같은 효과가 겹치지 않게) */
  function uqHas(m, name, self) {
    const nm = String(name || '')
      .replace(/『|』/g, '')
      .trim();
    if (!nm || !m || !m.fx) return false;
    const own = nm + ' ← ' + (self && self.name);
    for (const k of HL)
      for (const e of m.fx[k] || []) {
        const kk = String((e && e.key) || '');
        if (kk.startsWith(nm + ' ← ') && !kk.startsWith(own)) return true;
      }
    return false;
  }
  /* 12-22 망령 「한 번만 걸리게 고치기」: 트레이너 고유의 「아군전체」 상시 줄이면 그 트레이너 id — 공격 계산(onceUnique)이 같은 것을 한 번만 세는 표시 */
  function uniqueAuraOf(b, self, name, op) {
    if (op.tgt !== 'ally' || op.turn || op.tl > 0 || +op.uses > 0) return '';
    const bare = x =>
      String(x || '')
        .replace(/『|』/g, '')
        .trim();
    const tr = ((b && b.trainers) || {})[self && self.tid];
    return tr && (tr.unique || []).some(u => u && bare(u.name) === bare(name)) ? self.tid : '';
  }
  /* 11-05 망령 「동조」: 필드 위 아군 · 상대 중 같은 『역할』끼리 맞선 것 (대치 성립). a = 동조된 아군 id, e = 동조된 상대 id, pairs = [아군 id, 상대 id, 역할]. rolesOf 를 안 주면 m.role + 역할 추가(fx.roles) */
  /* 11-05 망령 「역할은 분류로」: 역할 분류(계열). 동조 대치 · 각성체 대가 B-2(역할 막기) 는 이름이 아니라 분류로 맞춘다 (러너를 막으면 닌자 · 하이 러너도) */
  const ROLE_FAM = {
    러너: ['러너', '닌자', '하이 러너'],
    어태커: ['어태커', '하이 어태커', '어쌔신', '타이트엔드'],
    블로커: ['블로커', '하이 블로커', '타이트엔드'],
    와일드: ['와일드', '와일드 보스', '디멘션 보스'],
    에이스: ['에이스', '서브 에이스', '링크 에이스', '킬링 에이스', '슈페리얼 에이스'],
    서포터: ['서포터', '어시스트', '옵저버', '바운서', '커맨더'],
    킬러: ['킬러', '퀄러', '스프린터', '디스럽터']
  };
  const RF_IDX = {};
  for (const k in ROLE_FAM)
    for (const n of ROLE_FAM[k]) {
      const q = n.replace(/\s/g, '');
      (RF_IDX[q] = RF_IDX[q] || []).push(k);
    } /* 11-05 22:12 망령: 어쌔신 = 어태커 · 타이트엔드 = 어태커 · 블로커 양쪽 · 와일드 · 와일드 보스 · 디멘션 보스 = 와일드(야생) · 베테랑 = 베테랑 */
  function roleFams(r) {
    const n = String(r || '')
      .replace(/『|』/g, '')
      .trim();
    const k = n.replace(/\s/g, '');
    if (RF_IDX[k]) return RF_IDX[k].slice();
    if (ROLE_FAM[k]) return [k];
    for (const f in ROLE_FAM) if (k.endsWith(f)) return [f];
    return n ? [n] : [];
  }
  const roleFam = r => roleFams(r)[0] || '';
  const rolesDef = m => {
    const o = new Set(((m && m.fx) || {}).roles || []);
    const r = String((m && m.role) || '')
      .replace(/『|』/g, '')
      .trim();
    if (r) o.add(r);
    return [...o];
  };
  /* 웹툴이 역할 읽기(상위 역할 포함)를 한 번 넘겨 둔다 — 조건 낱말 「동조중」처럼 ctx 없이 판정할 때도 같은 기준 */
  /* 11-27 망령 「비축하기가 스톡이 안 된다 — 턴으로 세지 말고 카운터로, 필드를 떠나기 전까지 그대로이고 추가 · 감소 · 초기화」:
    카운터 상태(턴 경과로 줄지 않는 상태) — 비축 카운터는 상태 「Stockpile」의 수(1~3)가 곧 카운터. 예전 m.stock 도 읽는다 */
  const COUNT_ST = new Set(['Stockpile']);
  const isCountSt = (k, d) => COUNT_ST.has(k) || !!(d && d.prog === 'count');
  function stockOf(m) {
    if (!m) return 0;
    const sv = +((m.states || {}).Stockpile || 0);
    return Math.max(0, Math.min(3, Math.max(+m.stock || 0, sv >= 1000 ? 1 : sv)));
  }
  /* 11-27 19:20 망령 「비축하기의 방/특방 +1은 기술로 내보낼 때만 — 카운터 자체로는 안 오른다」: 오르는 건 구문 줄에 「랭크」가 있을 때(기술 비축하기)만, 오른 만큼을 m.stockUp 에 적어 둔다.
    카운터가 줄면(꿀꺽 · 토해내기 · 손으로) 기술로 올린 몫 안에서만 같이 내린다 (기술 글 「카운터가 감소하면 상승한 능력치가 감소된다」). 돌려주는 값 = 실제로 움직인 랭크 */
  function stockRank(m, d, up) {
    const had = Math.max(0, +m.stockUp || 0);
    const r = d > 0 ? (up ? d : 0) : -Math.min(-d, had);
    if (!r) return 0;
    m.rank = m.rank || {};
    for (const k of ['defense', 'specialdefense']) m.rank[k] = Math.max(-6, Math.min(6, (+m.rank[k] || 0) + r));
    if (had + r > 0) m.stockUp = had + r;
    else delete m.stockUp;
    return r;
  }
  function setStock(m, nv) {
    delete m.stock;
    m.states = m.states || {};
    if (nv > 0) m.states.Stockpile = Math.min(3, nv);
    else delete m.states.Stockpile;
  }
  let SYNC_ROLES = null;
  const syncRoles = fn => {
    if (typeof fn === 'function') SYNC_ROLES = fn;
  };
  /* 11-27 망령 「타입 동조 · 조건부 동조 · 동조의 확정 발동은 꽤 쓰일 여지가 있으니 작업해둬」: 지속 효과 syncx (구문 「동조확장 타입 | 확정」)
    type = 같은 『역할』이 아니어도 같은 「타입」끼리 대치하면 동조 · sure = 맞은편의 필드 위 포켓몬 모두와 동조(확정 발동).
    줄에 조건 낱말(날씨 · HP · 상태 …)이 붙어 있으면 그 조건이 맞을 때만 — 「조건부 동조」. 필드 효과는 「필드 동안」 줄로 모두에게 건다 */
  const SYNCX_KO = { type: '타입', sure: '확정' };
  function syncXOf(m) {
    const o = { type: false, sure: false };
    for (const e of ((m && m.fx) || {}).syncx || []) if (e && !e.syn && SYNCX_KO[e.by] && dynOk(e, m, null, null)) o[e.by] = true;
    return o;
  }
  function syncPairs(b, self, rolesOf) {
    const R = rolesOf || SYNC_ROLES || rolesDef;
    const out = { a: new Set(), e: new Set(), pairs: [] };
    if (!b || !self) return out;
    const tm = teamOf(b, self);
    const live = Object.values(b.mons || {}).filter(m => m.entry && alive(m));
    const al = live.filter(m => teamOf(b, m) === tm),
      en = live.filter(m => teamOf(b, m) !== tm);
    const X = new Map(live.map(m => [m.id, syncXOf(m)]));
    for (const a of al) {
      const ra = [...new Set(R(a).flatMap(roleFams))].filter(r => r && r !== '바닐라');
      const xa = X.get(a.id);
      if (!ra.length && !xa.type && !xa.sure) continue;
      for (const e of en) {
        const xe = X.get(e.id);
        let hit = [...new Set(R(e).flatMap(roleFams))].find(r => ra.includes(r));
        if (!hit && (xa.type || xe.type)) {
          const t = typesOf(a).find(x => typesOf(e).includes(x));
          if (t) hit = '타입 : ' + (TYPE_KO[t] || t);
        }
        if (!hit && xa.sure) hit = '확정'; /* 확정 발동은 가진 쪽만 — 상대에게 동조를 선물하지 않는다 */
        if (hit) {
          out.a.add(a.id);
          out.e.add(e.id);
          out.pairs.push([a.id, e.id, hit]);
        }
      }
    }
    return out;
  }
  /* 11-09 대상타입: run 이 지금 줄의 op.ttype 을 RUNTT 에 두면 대상에서 그 타입만 남긴다 */ let RUNTT = null;
  /* 11-28 망령 「응. 만들어」(선녀 『날개선녀의 천의』 「「소지품 : 아름다운허물」인 아군」): 줄 끝 대상소지품:X · 대상특성:X — 그 소지품을 지닌 · 그 특성인 대상만.
    run 이 지금 줄의 { it, ab } 를 RUNTX 에 둔다 */
  let RUNTX = null;
  function tgtXOk(m) {
    if (!RUNTX) return true;
    const nq = x => String(x || '').replace(/\s/g, '');
    if (RUNTX.it && !RUNTX.it.some(n => holds(m, n) || (itemNames(m).some(x => x.includes(n)) && !itemsDead(m)))) return false;
    if (RUNTX.ab && !RUNTX.ab.map(nq).includes(nq(m && m.ability))) return false;
    if (RUNTX.nw && +(m && m.inT) === curTurn()) return false;
    return true;
  }
  /* 11-28 망령 「레쿠쟈 전용 이번 턴 등장한 상대에게도 걸고 있음」(『천공을 장악한 것』 「이번 턴 등장하지 않은 상대 전체」): 줄 끝 대상미등장 = 이번 턴에 나온(inT = 이번 턴) 포켓몬은 뺀다 */
  const tgtXOf = op => (op.titem || op.tabil || op.tnw ? { it: op.titem || null, ab: op.tabil || null, nw: op.tnw ? 1 : 0 } : null);
  /* 11-23 망령 「【프라이드 : X】 태그 · 상대의 프라이드를 지정하는 포텐셜」: 프라이드 순서 E < D < C < C+ < B < B+ < A < EX.
    priSpec 「B 이하」 · 「A이상」 · 「A」 · 「A, EX」 → {set} 또는 {lo,hi}. effPride = 시트 프라이드 + 배틀 중 올린 단계(m.priUp). priOk(m,spec) */
  const PRI_ORD = ['E', 'D', 'C', 'C+', 'B', 'B+', 'A', 'EX'];
  function priRank(x) {
    return PRI_ORD.indexOf(
      String(x || '')
        .replace(/\s/g, '')
        .toUpperCase()
    );
  }
  function priSpec(s) {
    s = String(s || '')
      .replace(/[「」【】『』]/g, '')
      .replace(/^.*?프라이드\s*[:：]\s*/, '')
      .trim();
    if (!s) return null;
    const m = s.match(/^([A-Ea-e][+]?|EX|ex)\s*(이하|이상|미만|초과)?/);
    if (!m) return null;
    const set = s
      .split(/[,·\/]|\s+또는\s+/)
      .map(x => x.trim().replace(/\s*(이하|이상|미만|초과|인|일|의).*$/, ''))
      .filter(x => priRank(x) >= 0);
    const r = priRank(m[1]);
    if (m[2] === '이하') return { lo: 0, hi: r };
    if (m[2] === '미만') return { lo: 0, hi: r - 1 };
    if (m[2] === '이상') return { lo: r, hi: 99 };
    if (m[2] === '초과') return { lo: r + 1, hi: 99 };
    return { set: set.length ? set.map(priRank) : [r] };
  }
  /* 11-23 「자신을 【프라이드 : EX】 … 으로 만든다」(롱기누스): 그 포켓몬의 프라이드를 그 등급으로 친다 */
  function priSelfSet(m) {
    try {
      const L = [...((m && m.pots) || []), m && m.excl, ...((m && m.exclX) || [])];
      for (const p of L) {
        const e = String((p && p.eff) || '');
        const q = e.match(/자신을\s*【\s*프라이드\s*[:：]\s*([^】]+?)\s*】/);
        if (q && priRank(q[1]) >= 0) return priRank(q[1]);
      }
    } catch (e) {}
    return -1;
  }
  function effPride(m) {
    if (!m) return -1;
    const ss = priSelfSet(m);
    let r = ss >= 0 ? ss : priRank(m.pride);
    if (r < 0) return -1;
    return Math.min(PRI_ORD.length - 1, r + (+m.priUp || 0));
  }
  function priOk(m, spec) {
    const sp = typeof spec === 'string' ? priSpec(spec) : spec;
    if (!sp) return true;
    const t = r => r >= 0 && (sp.set ? sp.set.includes(r) : r >= sp.lo && r <= sp.hi);
    if (t(effPride(m))) return true;
    for (const g of (m && m.priTag) || []) if (t(priRank(g))) return true;
    return false;
  }
  /* 11-23 망령 「막는 쪽 상대 프라이드 조건」: 「「프라이드 : C」인 상대에 의해 「풀죽음」 상태가 되지 않는다」 · 「「프라이드 : A」 이상인 상대에 의해 풀죽지 않는다」 — 상태를 거는 쪽(self)이 상대 편이고 그 프라이드가 맞으면 막는다 */
  function srcPriBlock(m, en, src) {
    if (!m || !src || src === m || (src.side && m.side && src.side === m.side)) return '';
    try {
      const L = [...(m.pots || []), m.excl, ...(m.exclX || [])];
      for (const p of L) {
        const e = String((p && p.eff) || '');
        const re =
          /「\s*프라이드\s*[:：]\s*([^」]+)」\s*((?:이하|이상|미만|초과)?)\s*인\s*상대에\s*의해\s*(?:「([^」]+)」\s*상태(?:가|로)?\s*되지\s*않|(풀죽)지\s*않|(혼란)하지\s*않)/g;
        let q;
        while ((q = re.exec(e))) {
          const w = q[3] || (q[4] ? '풀죽음' : q[5] ? '혼란' : '');
          const k = stEn(w) || w;
          if (k !== en) continue;
          if (priOk(src, q[1] + q[2])) return `『${p.name}』 — 「프라이드 : ${q[1]}${q[2] ? ' ' + q[2] : ''}」인 상대`;
        }
      }
    } catch (er) {}
    return '';
  }
  let RUNTP = null;
  let RUNTN = null;
  /* 11-27 망령 (사건 3 필드 「「특성파괴」 상태인 포켓몬은 저확률로 「혼란」」): 줄 끝 「대상상태:X」 = 그 줄의 대상 중 그 상태인 포켓몬에게만 */
  let RUNTS = null;
  /* 11-27 줄 끝 「각자」(확률 줄): 대상마다 따로 굴린다 — 굴려서 맞은 대상 하나만 남기고 그 줄을 돈다 */
  let RUNONLY = null;
  let RUNSELF = null;
  const abN = m =>
    String((m && m.ability) || '')
      .replace(/[『』\s]/g, '')
      .replace(/^특성:/, '');
  /* 11-21 망령 「해석된 상대에게」: 줄 끝 「대상해석됨」 = 그 줄의 상대 대상은 우리 편이 데이터를 해석한 포켓몬만 (고르기 전에 거른다) */ let RUNTDX = 0;
  async function targets(b, self, tgt, ctx) {
    let r = await targets0(b, self, tgt, ctx);
    if (ctx && typeof ctx.tgtOk === 'function') r = (r || []).filter(m => m && ctx.tgtOk(m));
    /* 11-15 필드 전개 H: 받지 않는 포켓몬을 뺀다 */ const tp = RUNTP;
    if (tp) r = (r || []).filter(m => m && priOk(m, tp));
    if (RUNTN && RUNTN.length) {
      const nq = x => String(x || '').replace(/\s/g, '');
      r = (r || []).filter(m => m && RUNTN.map(nq).includes(nq(m.name)));
    }
    if (RUNTS) r = (r || []).filter(m => m && hasSt(m, RUNTS));
    if (RUNONLY) r = (r || []).filter(m => m && m.id === RUNONLY);
    if (RUNTX) r = (r || []).filter(m => m && tgtXOk(m));
    /* 11-23 대상이름 */ /* 11-23 대상프라이드 */ const tt = RUNTT;
    return tt && tt.length ? (r || []).filter(m => m && typesOf(m).some(t => tt.includes(t))) : r;
  }
  async function targets0(b, self, tgt, ctx) {
    if (ctx && ctx.uniq) {
      const r = await targets(b, self, tgt, Object.assign({}, ctx, { uniq: 0 }));
      return r.filter(m => m === self || !uqHas(m, ctx.name, self));
    }
    const tm = teamOf(b, self);
    /* 11-23 방 시험(219번 3-2): 줄 끝 조건(대상프라이드 · 대상이름 · 대상타입)을 고르기 「전에」 거른다 — 예전엔 고르는 창에 조건에 안 맞는 포켓몬도 떴다(은 『암부닌의 탐문』 「프라이드 : C」 이하인 상대) */ const nq0 =
      x => String(x || '').replace(/\s/g, '');
    const pre = m =>
      (!RUNTP || priOk(m, RUNTP)) &&
      (!(RUNTN && RUNTN.length) || RUNTN.map(nq0).includes(nq0(m.name))) &&
      (!(RUNTT && RUNTT.length) || typesOf(m).some(t => RUNTT.includes(t))) &&
      (!RUNTS || hasSt(m, RUNTS)) &&
      tgtXOk(m) &&
      (!RUNONLY || m.id === RUNONLY);
    /* 12-05 망령 「수로쪽」 (핀 뱃지 『우라바이트』 【퇴장 (상대, 통상 교대)】/대상에게 …): ctx.offIds = 막 필드를 떠난 포켓몬도 대상 후보로 */
    const offOk = m => !!(ctx && ctx.offIds && ctx.offIds.includes(m.id));
    const live = Object.values(b.mons || {}).filter(m => (m.entry || offOk(m)) && alive(m) && (m === self || pre(m)));
    const allies = live.filter(m => teamOf(b, m) === tm),
      enemies = live.filter(m => teamOf(b, m) !== tm && (!RUNTDX || analyzedBy(m, tm)));
    /* 11-23 망령 「해봐」(마지막 라인의 황금 — 「상대 1체」를 두 번 고름): 한 번의 발동 안에서는 같은 낱말(상대1체 · 아군1체 …)로 고른 포켓몬을 다음 줄이 그대로 쓴다 */ const pick =
      async (list, label) => {
        if (!list.length) return [];
        if (list.length === 1) return [list[0]];
        const PK = ctx && ctx._pk;
        if (PK && PK[label]) {
          const h = list.find(m => m.id === PK[label]);
          if (h) return [h];
        }
        if (ctx.pick) {
          const r = await ctx.pick(list, label);
          if (r && PK) PK[label] = r.id;
          return [r].filter(Boolean);
        }
        return [list[0]];
      };
    const rnd = list => (list.length ? [list[Math.floor(Math.random() * list.length)]] : []);
    switch (tgt) {
      case 'self':
        return [self];
      case 'ally':
        return allies.length ? allies : [self];
      case 'allyx':
        return allies.filter(m => m.id !== self.id);
      /* 10-27 드래곤옐 */ case 'enemy':
        return enemies;
      /* 12-28 「상대 PT의 모든 데이터와 「소지품」을 해석한다」(히파르코스 『천공의 눈』): 볼 안의 상대까지 */
      case 'foept':
        return Object.values(b.mons || {}).filter(m => m && alive(m) && teamOf(b, m) !== tm && pre(m));
      case 'others':
        return [...allies, ...enemies].filter(m => m.id !== self.id);
      case 'all':
        return [...allies, ...enemies];
      case 'ally1':
        return pick(
          allies.filter(m => m.id !== self.id),
          '아군 1체'
        );
      case 'ally1s':
        return pick(allies, '아군 1체');
      /* 12-06 「회생의기도」: 빈사인 아군(벤치 포함, 자신 빼고) 1체 */
      case 'deadally':
        return pick(
          Object.values(b.mons || {}).filter(m => m && m.id !== self.id && !alive(m) && teamOf(b, m) === tm),
          '빈사 아군 1체'
        );
      /* 자신 포함 (트레이너 카드 · 10-26) */ case 'enemy1':
        return pick(enemies, '상대 1체');
      case 'any1':
        return pick(
          [...allies, ...enemies].filter(m => m.id !== self.id),
          '포켓몬 1체 (아군 · 상대)'
        );
      /* 11-09 인형극을 시작해보자: 같은 에리어의 포켓몬 1체 — 아군도 된다 */ case 'front': {
        /* 정면: 맞은편 진영의 같은 에리어 (좌 B ↔ 우 B) — 비었으면 상대 1체를 고른다 (10-26 FFA 시험) */ const f = enemies.filter(
          m => m.side !== self.side && m.entry === self.entry
        );
        return f.length ? [f[0]] : pick(enemies, '정면이 비었다 — 상대 1체');
      }
      case 'syncally': {
        const P = syncPairs(b, self, ctx && ctx.rolesOf);
        return allies.filter(m => P.a.has(m.id));
      }
      case 'syncfoe': {
        const P = syncPairs(b, self, ctx && ctx.rolesOf);
        return enemies.filter(m => P.e.has(m.id));
      }
      case 'randother':
        return rnd([...allies, ...enemies].filter(m => m.id !== self.id));
      case 'randally':
        return rnd(allies.filter(m => m.id !== self.id));
      /* 11-22 망령 슬렌더 맨 『납치 괴이』 「무작위 아군을 「강제 교대」」: 필드 위 아군 중 자신 제외 무작위 1체 */ case 'randenemy':
        return rnd(enemies);
      case 'randall':
        return rnd([...allies, ...enemies]);
      case 'diag': {
        /* 11-23 망령 (위대한 조트 『조트의 설교』 「특성 : 선전포고」의 대상을 「대각」으로): 맞은편 진영의 다른 에리어 — 비었으면 상대 1체를 고른다 */ const f =
          enemies.filter(m => m.entry !== self.entry);
        return f.length ? pick(f, '대각의 상대 1체') : pick(enemies, '대각이 비었다 — 상대 1체');
      }
      case 'hitopp': {
        /* 11-24 (탄달로스 「혼란을틈타」 「명중시켰을 때 반대 에리어에 1/16」): 방금 맞힌 대상과 같은 진영의 다른 에리어 — 명중 계기 밖이면 상대 1체를 고른다 */ const hd =
          ctx && ctx.hit && ctx.hit.defId;
        if (!hd) return pick(enemies, '상대 1체');
        const hm = (b.mons || {})[hd];
        return live.filter(m => hm && m.id !== hd && teamOf(b, m) === teamOf(b, hm) && m.id !== self.id);
      }
      case 'koed': {
        /* 11-20 망령 「【함성 (【프라이드 : A】)】/대상의 소지품을 약탈」: 【함성】 계기로 쓰러뜨린 상대 (빈사여도) — 계기 밖이면 상대 1체를 고른다 */ const k =
          ctx && ctx.koId && (b.mons || {})[ctx.koId];
        return k ? [k] : pick(enemies, '상대 1체');
      }
      case 'adj': {
        const AR = ['a', 'b', 'c'];
        const i = AR.indexOf(self.entry);
        return allies.filter(m => m.id !== self.id && i >= 0 && Math.abs(AR.indexOf(m.entry) - i) === 1);
      } /* 옆에 선 아군: 에리어 a-b-c 에서 바로 옆 칸 (B 는 A·C 둘 다) */
      case 'area': {
        if (ctx.area) {
          const m = allies.find(x => x.entry === ctx.area);
          if (m) return [m];
        }
        return pick(allies, '에리어');
      }
      default:
        return [self];
    }
  }

  /* ── 조각 03_run.js — 실행 (run · runOp) ── */
  /* ===== 실행 ===== */
  /* ctx: {b(사본), self(포켓몬), name(효과 이름), area?, pick(list,label)->mon, confirm(q)->bool, choose(labels,multi)->idx[]} */
  /* 지금 필드: run 중이면 그 사본을 본다 (필드의 상태이상 방어 · 매직룸) */
  let RUNB = null;
  let RUNSTK = 0; /* 11-07: 지금 도는 효과의 중첩 한도(stackOf). 2 이상이면 같은 출처 배율 · 랭크도 그 횟수까지 겹친다 */
  /* 11-18 망령 「맥 콘 글린의 환상 ①「필드 : 미스트필드」일 때 필드 위의 모든 포켓몬의 「회복」「드레인」 효과가 발동하지 않는다」: 그 글을 가진 포켓몬이 필드 위에 있고 그 필드면 '누구 『효과』', 아니면 '' (kind: heal · drain) — 웹툴 items · field · battle_ui 도 이것을 본다 */
  const NOHEAL_RE =
    /「필드\s*[:：]\s*([^」]+)」\s*(?:일|인)\s*때\s*필드\s*위의\s*모든\s*포켓몬의\s*((?:「(?:회복|드레인)」\s*(?:과|와|,|·)?\s*)+)효과가\s*발동하지\s*않는다/;
  /* 12-25 망령 (로버트 피츠로이 『기상함장의 경보』 「상대를 「폭풍경보」 상태로 만들 때 자신의 「특방」으로 계산한다」):
    예고 공격도 「위력 ×1 계산:특방 기술:폭풍경보」 줄을 본다 — 맞는 줄이 없으면 그 기술의 공격 · 특공(ak) */
  function futureStat(self, mv, md, ak) {
    const q = {
      move: mv,
      types: md.typeEn ? [md.typeEn] : [],
      tags: md.tags || [],
      cat: ak === 'attack' ? '물리' : '특수',
      pow: +md.pow || 0,
      eff: 1,
      single: true
    };
    return calcStatOf(self, null, q, 'as') || ak;
  }
  function noHeal(m, kind, b0) {
    const b = b0 || RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    /* 11-25 망령 「익스펜션 다 고쳐」: 익스펜션 : 독 「「정면」의 「HP」가 회복되지 않는다」 — 맞은편 진영 같은 에리어에 그 포텐셜을 가진 포켓몬이 나와 있으면 (회복 · 드레인 모두) */
    if (m && m.entry) {
      for (const x of Object.values(b.mons || {})) {
        if (!x || !x.entry || x.side === m.side || x.entry !== m.entry || !x.hp || +x.hp.cur <= 0) continue;
        if ((x.potOff || {})['익스펜션 : 독']) continue;
        if ((x.pots || []).some(q => q && String(q.name || '').replace(/[『』\s]/g, '') === '익스펜션:독')) return `${x.name} 『익스펜션 : 독』`;
      }
    }
    const t = String(((b.field || {}).terrain || {}).type || '').replace(/\s/g, '');
    if (!t) return '';
    const fe = x => x.replace(/필드$/, '');
    for (const x of Object.values(b.mons || {})) {
      if (!x || !x.entry || !x.hp || +x.hp.cur <= 0) continue;
      const src = [
        ...(x.pots || []).filter(q => q && q.eff),
        ...(x.excl ? [x.excl] : []),
        ...(x.exclX || []),
        { name: x.ability, eff: x.abilityEff }
      ];
      for (const q of src) {
        const r = String((q && q.eff) || '').match(NOHEAL_RE);
        if (!r) continue;
        if (fe(r[1].replace(/\s/g, '')) !== fe(t)) continue;
        if (kind && !r[2].includes(kind === 'drain' ? '드레인' : '회복')) continue;
        return `${x.name} 『${String(q.name || '').replace(/[『』]/g, '')}』`;
      }
    }
    return '';
  }
  /* 12-01 망령 「능력반전처럼 회복반전도 상태변화로 만들고 자동화」: 「회복반전」(HealInv) 상태인 포켓몬이 받는 회복 · 드레인은 같은 양의 대미지가 된다.
     누구든 걸리면 반전(『와일드』 제외 없음) · 「회복봉인」과 같이 걸리면 회복 자체가 없으므로 반전도 없다 · 반전 대미지로 빈사가 된다. 돌려줌: 반전이면 '「회복반전」', 아니면 '' */
  function healInv(m) {
    const st = (m && m.states) || {};
    return st.HealInv && !st.HealBlock ? '「회복반전」' : '';
  }
  /* 반전된 회복을 대미지로 적용한다(효과 구문의 회복 · 드레인 · 꿀꺽). 돌려줌: 깎인 양 */
  function healInvHit(m, v, L, name, by) {
    const h = landHit(m, +v || 0);
    const ko = m.hp.cur <= 0 ? ' 빈사!' : '';
    L.push(`${m.name} 「${name}」 — ${by}: 회복이 대미지로 반전 −${h.d}${h.stop} (HP ${m.hp.cur}/${m.hp.max})${ko}${h.broke}`);
    if (m.hp.cur <= 0) m.entry = '';
    return h.d;
  }
  function fieldNow() {
    const b = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    return b.field || {};
  }
  function magicRoom() {
    return +((fieldNow().rooms || {})['매직룸'] || 0) > 0;
  }
  /* 매직룸 동안 소지품에서 온 효과는 잠든다 (이름이 지금 소지품과 같은 항목) */
  /* 11-08 23:12 망령 「금제 · 서투름은 지닌 효과도 전부 꺼」: 소지품 칸 전부(2 · 3번 칸 포함) · 매직룸 또는 그 포켓몬이 금제 · 서투름(OM_FIELD.itemOff) */
  const itemNames = m =>
    m
      ? [m.item, ...(m.items2 || []).map(x => x && x.item)]
          .map(n =>
            String(n || '')
              .replace(/『|』/g, '')
              .trim()
          )
          .filter(Boolean)
      : [];
  function itemsDead(m) {
    const F = window.OM_FIELD;
    return F && F.itemOff ? F.itemOff(m) : magicRoom();
  }
  function itemOff(m, e) {
    return !!(
      m &&
      e &&
      itemNames(m).includes(
        String(e.name || '')
          .replace(/『|』/g, '')
          .trim()
      ) &&
      itemsDead(m)
    );
  }
  /* 11-08 51-2: 지금 효과가 살아 있는 소지품을 지녔나 (매직룸 · 금제 · 서투름이면 없음) · 다 써서 칸에서 뺀다 */
  const holds = (m, n) => !!m && itemNames(m).includes(n) && !itemsDead(m);
  /* 12-01 망령 「에리어 전체 나무열매 소모를 자동으로」: 소지품소모 [이름] [대상] — 이름이 「나무열매」면 그 포켓몬이 지닌 …열매 아무거나, 비우면 주 소지품.
     여럿에게 걸 때(quiet)는 지니지 않은 포켓몬을 말없이 넘긴다 */
  function spendItem(m, want, by, quiet) {
    const clean = v =>
      String(v || '')
        .replace(/『|』/g, '')
        .trim();
    const item = want === '나무열매' ? itemNames(m).find(x => /열매$/.test(x)) || '' : want || clean(m.item);
    if (!item) return quiet ? '' : `${m.name} 「${by}」 — 소모할 소지품이 없다`;
    if (!holds(m, item)) return quiet ? '' : `${m.name} 「${by}」 — 「${item}」을(를) 지니고 있지 않다`;
    return useItem(m, item) || `${m.name}의 「${item}」 — 소모`;
  }
  function useItem(m, n) {
    if (!m) return '';
    const nI = v =>
      String(v || '')
        .replace(/『|』/g, '')
        .trim();
    let k = 0,
      sl = m;
    if (nI(m.item) !== n) {
      const i = (m.items2 || []).findIndex(q => q && nI(q.item) === n);
      if (i < 0) return '';
      k = i + 1;
      sl = m.items2[i];
    }
    m.itemUsed = Object.assign({ name: sl.item, eff: sl.itemEff || '', turn: curTurn() }, k ? { k } : {});
    try {
      removeByName(m, sl.item);
    } catch (e) {}
    sl.item = '';
    sl.itemEff = '';
    if (k) delete sl.itemOwn;
    return `${m.name}의 「${n}」 — 다 써서 없어졌다`;
  }
  /* 11-08 51-2 ㉓ 「특성 파괴」: 걸리면 특성을 접어 두고(m.abBroken) 풀리면 되돌린다 — 저장 직전(웹툴 saveBattle · saveMon) · 교대 정리 · 치유에서 맞춘다 */
  function abSync(m) {
    if (!m) return '';
    const st = m.states || {};
    if (st.TraitBroken && !m.abBroken) {
      if (!m.ability) return '';
      const ty = typesOffBy(m, m.ability);
      m.abBroken = { n: m.ability, e: m.abilityEff || '' };
      if (ty) m.abBroken.ty = ty;
      const kept = dropAbFx(m, m.ability);
      if (kept) m.abBroken.fx = kept;
      m.ability = '';
      m.abilityEff = '';
      return `${m.name} 특성 「${m.abBroken.n}」 — 파괴되어 효과가 없다${ty ? ` (타입 − ${ty.add.map(t => TYPE_KO[t] || t).join('/')})` : ''}`;
    }
    if (!st.TraitBroken && m.abBroken) {
      m.ability = m.abBroken.n;
      m.abilityEff = m.abBroken.e;
      const ty = typesOnBy(m, m.abBroken.ty);
      const n = putAbFx(m, m.abBroken.fx);
      delete m.abBroken;
      return `${m.name} 특성 「${m.ability}」 — 되돌아왔다${ty ? ` (타입 + ${ty})` : ''}${n ? ` · 상시 효과 ${n}개도 다시` : ''}`;
    }
    return '';
  }
  function groundedX(m) {
    const F = window.OM_FIELD;
    return F && F.grounded ? F.grounded(m) : !typesOf(m).includes('Flying');
  }
  /* 땅 위 포켓몬: 미스트필드는 상태 이상·혼란, 일렉트릭필드는 잠듦·하품을 막는다 */
  function sideObj(m, k) {
    return !!(m && m.side && +(((fieldNow().objects || {})[m.side] || {})[k] || 0) > 0);
  }
  /* 11-01 망령 「맑음일 때 얼음이 안 된다 · 밤일 때 잠듦이 안 된다」(맵툴 print_effect_weather): 맑음 · 큰가뭄 → 「얼음」 없음, 밤 · 깊은밤 → 고스트 · 악 타입 「잠듦」 없음 */
  function weatherBlock(m, en) {
    const w = (fieldNow().weather || {}).type;
    if (!w || !m) return '';
    if (holds(m, '만능우산')) return '';
    /* 11-08 51-2 ⑫ 만능우산: 날씨의 효과를 받지 않는다 */ /* 11-07 에어록 · 날씨부정: 필드 위에 있는 한 날씨 효과 없음 */ {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      if (Object.values(B0.mons || {}).some(x => x && x.entry && x.hp && x.hp.cur > 0 && /에어록|날씨부정/.test(String(x.ability || '')))) return '';
    }
    if ((w === '맑음' || w === '큰가뭄') && en === 'Freeze') return w;
    if ((w === '밤' || w === '깊은밤') && en === 'Sleep' && typesOf(m).some(t => t === 'Ghost' || t === 'Dark')) return w;
    return '';
  }
  function terrainBlock(m, en) {
    const t = (fieldNow().terrain || {}).type;
    if (!t || !m || !groundedX(m)) return '';
    if (t === '미스트필드' && (ABN.includes(en) || en === 'Confusion')) return t;
    if (t === '일렉트릭필드' && (en === 'Sleep' || en === 'Yawn')) return t;
    return '';
  }
  /* 지속 턴 +3 소지품 (2026-10-23): 자신이 기술·특성으로 깐 날씨 · 필드 · 벽. 매직룸 중에는 없음 */
  const EXT_ITEM = {
    '맑음': '뜨거운바위',
    '비': '축축한바위',
    '모래바람': '보송보송바위',
    '눈': '차가운바위',
    '싸라기눈': '차가운바위',
    '별하늘': '별이박힌바위',
    '밤': '거무칙칙한바위',
    '짙은안개': '습한바위',
    '필드': '그라운드코트',
    '리플렉터': '빛의점토',
    '빛의장막': '빛의점토',
    '오로라베일': '빛의점토'
  };
  function itemExt(self, what) {
    if (!self || itemsDead(self)) return '';
    return itemNames(self).find(it => EXT_ITEM[what] === it) || '';
  }
  /* 중첩 한도로 읽는 글: 줄(①②…) 맨 앞 태그 묶음에 든 【중첩 (N회)】 만. 『X』이 【중첩 (3회)】일 때 · ①의 【중첩 (3회)】를 생략 처럼 다른 효과를 짚은 말은 한도가 아니다 */
  const STACK_CAP = /(?:^|[\n①-⑳])\s*(?:【[^】]*】\s*)*【\s*중첩\s*[(:：]?\s*(\d+)\s*회\s*\)?\s*】/;
  /* 12-25 망령 「중첩류들 최대수 읽게하고」: 효과 글에 적힌 최대 횟수. 포켓몬 포텐셜 글 → 트레이너 고유 → 레디메이드 글 차례로 보고, 적혀 있지 않으면 0 */
  function stackCap(self, name) {
    const nm = String(name || '')
      .replace(/『|』/g, '')
      .trim();
    const T = [];
    if (self) {
      for (const p of [...(self.pots || []), self.excl, ...(self.exclX || [])])
        if (
          p &&
          String(p.name || '')
            .replace(/『|』/g, '')
            .trim() === nm
        )
          T.push(p.eff);
      try {
        const bt = (((window.OM_APP || {}).ST || {}).state || {}).battle;
        const tr = bt && bt.trainers && bt.trainers[self.tid];
        const u =
          tr &&
          (tr.unique || []).find(
            x =>
              x &&
              String(x.name || '')
                .replace(/『|』/g, '')
                .trim() === nm
          );
        if (u) T.push(u.eff);
      } catch (e) {}
    }
    const r = rm(nm);
    if (r) T.push(r.t || r.text || r.eff || '');
    for (const t of T) {
      const m = String(t || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .match(STACK_CAP);
      if (m) return Math.max(1, +m[1]);
    }
    return 0;
  }
  /* 이 효과가 이번에 몇 번까지 겹치는가: 글의 최대 횟수가 먼저, 글에 없으면 손으로 고른 「중첩」(ctx.stack), 그것도 없으면 1 */
  function stackOf(self, name, ctx) {
    return stackCap(self, name) || +(ctx && ctx.stack) || 1;
  }
  /* m 에 이 이름의 효과가 지금 몇 번 쌓여 있는가 (안 걸려 있으면 0). from 을 주면 그 이름의 포켓몬들이 건 것만 — 웹툴의 「이미 걸려 있다」 창 · 「중첩 3/5」 꼬리표가 본다 */
  function stackNow(m, name, from) {
    const F = m.fx || {};
    const bare = x =>
      String(x || '')
        .replace(/[『』]/g, '')
        .trim();
    const mine = key => {
      const [nm, src] = String(key || '').split(' ← ');
      if (bare(nm) !== bare(name)) return false;
      return !from || from.some(f => src === f || String(src).startsWith(f + ' '));
    };
    const hits = [...(F.mods || []), ...(F.prio || []), ...(F.mults || [])].filter(e => mine(e.key));
    const ranks = Object.keys(F.rkn || {}).filter(k => mine(k.split('|')[0]));
    return Math.max(0, ...hits.flatMap(e => [+e.stack || 1, ...Object.values(e.cnt || {})]), ...ranks.map(k => F.rkn[k]));
  }
  /* 11-08 「조건 명중」: h = {move, defTypes, moveTypes} (웹툴 공격 적용 뒤) */
  function hitOk(op, h) {
    if (!op || !h) return false;
    const nm = x => String(x || '').replace(/\s/g, '');
    if (op.mv && op.mv.length && !op.mv.some(x => nm(x) === nm(h.move))) return false;
    if (op.ft && op.ft.length && !(h.defTypes || []).some(t => op.ft.includes(t))) return false;
    if (op.mt && op.mt.length && !(h.moveTypes || []).some(t => op.mt.includes(t))) return false;
    if (op.mc && h.cat && String(h.cat).replace(/기$/, '') !== op.mc) return false;
    if (op.htg && op.htg.length && !op.htg.some(x => (h.tags || []).includes(x))) return false;
    if (op.hsg === 1 && h.multi) return false;
    if (op.hsg === 2 && !h.multi) return false;
    if (op.hat && String(h.cat || '').replace(/기$/, '') === '변화') return false;
    if (op.hfo && h.foe === false) return false;
    if (op.hit && op.hit.length) {
      const DI = (h.defItems || []).map(nm);
      const has = op.hit.some(x => (nm(x) === '나무열매' ? DI.some(y => /열매$/.test(y)) : DI.includes(nm(x))));
      /* 11-26 「벌레먹기, 불사르기는 나무열매 소지품만」: 상대소지품:나무열매 = …열매 아무거나 */ if (op.hitn ? has : !has) return false;
    }
    if (op.hpr != null && !(+h.prio >= +op.hpr)) return false;
    if (op.hair && !h.air) return false;
    if (op.hro && op.hro.length) {
      const DR = (h.defRoles || []).flatMap(r => [nm(r), ...roleFams(r).map(nm)]);
      const has = op.hro.some(x => DR.includes(nm(x)));
      if (op.hron ? has : !has) return false;
    }
    return true;
  }
  function hitDesc(op) {
    return [
      (op.mv || []).length ? '기술:' + op.mv.join(',') : '',
      (op.ft || []).length ? '상대타입:' + op.ft.map(t => TYPE_KO[t] || t).join(',') : '',
      (op.mt || []).length ? '타입:' + op.mt.map(t => TYPE_KO[t] || t).join(',') : '',
      op.mc ? op.mc + '기' : '',
      (op.htg || []).length ? '태그:' + op.htg.join(',') : '',
      op.hsg === 1 ? '단일기' : op.hsg === 2 ? '전체기' : '',
      op.hat ? '공격' : '',
      op.hfo ? '상대' : '',
      (op.hit || []).length ? '상대소지품:' + (op.hitn ? '!' : '') + op.hit.join(',') : '',
      (op.hro || []).length ? '상대역할:' + (op.hron ? '!' : '') + op.hro.join(',') : '',
      op.hpr != null ? '우선도≥' + op.hpr : '',
      op.hair ? '상대공중' : '',
      op.once ? '한번' : ''
    ]
      .filter(Boolean)
      .join(' ');
  }
  const PCK = new Set(['boost', 'guard', 'eva', 'ignoreup', 'prio', 'noind']); /* 11-09 감우 54-B: 판정마다 굴리는 확률 지속 효과 */
  /* 12-22: 「(줄N)」은 받는 포켓몬마다 센다 — 종류로만 세던 때는 「아군전체」 한 줄이 둘째 아군에게 「(줄2)」로 걸려, 받는 순서가 바뀌면 같은 줄이 두 번 남았다 */
  function lineNo(count, id) {
    count[id] = (count[id] || 0) + 1;
    return count[id];
  }
  async function run(ops, ctx) {
    const L = [];
    try {
      if (ctx && !ctx._pkKeep) ctx._pk = {};
    } catch (e) {}
    const SHEET_ONLY = (ops || []).every(
      o => o && ['baseup', 'statadd', 'none'].includes(o.k)
    ); /* 시트 몫(종족치 · 실수치)은 그것만 있을 때만 알린다 — 다른 효과와 섞이면 조용히 */
    const b = ctx.b;
    const prevB = RUNB;
    RUNB = b;
    const prevS = RUNSTK;
    const self = ctx.self;
    const name = ctx.name || '효과';
    let stop = false;
    /* 12-06: 이 효과의 이계 줄이 불발했는가 — 「조건 전개됨」(①이 발동했을 때) 줄이 본다 */
    let stageMiss = false;
    const BKN = {};
    /* 11-17: 같은 효과 안 같은 종류 줄 차례 (아래 boost) */ const STK = stackOf(self, name, ctx);
    RUNSTK = STK > 1 ? STK : 0;
    /* 11-23 망령 「이런 것도」(샴언니의 인내 · 풀 플레이트 아머): 자신의 특성 · 포텐셜 글에 「「특성 : X」 / 『X』의 배율을 강화(a배→b배)」가 있으면, X 가 거는 배율 줄(위력 · 완화 · 배율)의 a 를 b 로 */
    try {
      const nq = x =>
        String(x || '')
          .replace(/[『』「」\s]/g, '')
          .replace(/^특성:/, '');
      const TX = [self && self.abilityEff, ...((self && self.pots) || []).filter(p => p && !(p.ph && !p.apt)).map(p => p.eff)].map(x =>
        String(x || '').replace(/<br\s*\/?>/gi, '\n')
      );
      const re = /[「『](?:특성\s*[:：]\s*)?([^」』]+)[」』]의\s*배율을\s*강화\s*\(\s*(\d+(?:\.\d+)?)배?\s*(?:→|->|⇒)\s*(\d+(?:\.\d+)?)배\s*\)/g;
      for (const t of TX) {
        let m;
        re.lastIndex = 0;
        while ((m = re.exec(t))) {
          if (/아닌\s*기술에\s*대한\s*$/.test(t.slice(0, m.index))) continue;
          if (nq(m[1]) !== nq(name)) continue;
          const from = +m[2],
            to = +m[3];
          let hit = false;
          ops = (ops || []).map(o => {
            if (o && (o.k === 'boost' || o.k === 'guard') && Math.abs(+o.v - from) < 0.006) {
              hit = true;
              return Object.assign({}, o, { v: to });
            }
            if (o && o.k === 'mult' && o.stats) {
              const st = Object.assign({}, o.stats);
              let h2 = false;
              for (const k in st)
                if (Math.abs(+st[k] - from) < 0.006) {
                  st[k] = to;
                  h2 = true;
                }
              if (h2) {
                hit = true;
                return Object.assign({}, o, { stats: st });
              }
            }
            return o;
          });
          if (hit && !ctx.noRoll) L.push(`「${name}」 배율 강화 (${from}배 → ${to}배)`);
        }
      }
    } catch (e) {}
    const runFilters = op => {
      const prev = [RUNTT, RUNTDX, RUNTP, RUNTN, RUNTS, RUNTX];
      RUNTX = tgtXOf(op);
      RUNTT = op.ttype && op.ttype.length ? op.ttype : null;
      RUNTDX = op.tdx ? 1 : 0;
      RUNTP = op.tpri ? priSpec(op.tpri) : null;
      RUNTN = op.tname && op.tname.length ? op.tname : null;
      RUNTS = op.tst || null;
      return () => ([RUNTT, RUNTDX, RUNTP, RUNTN, RUNTS, RUNTX] = prev);
    };
    for (let op of ops || []) {
      if (stop) break; /* let: 「날씨 무작위」가 op 를 바꿔 끼운다 */
      try {
        /* 11-27 「각자」: 확률 줄을 대상마다 따로 굴린다 (필드 「「특성파괴」 상태인 포켓몬은 저확률로 「혼란」」 — 둘이면 둘 다 굴림) */
        if (op.each && (op.p || op.pl) && !ctx.noRoll && !PCK.has(op.k)) {
          const base = op.p ? +op.p : percentOf(op.pl);
          const lb = op.pl || (op.p % 10 === 0 ? op.p / 10 + '할' : op.p + '%');
          let undo = runFilters(op);
          let ts = [];
          try {
            ts = await targets(b, self, op.tgt || 'self', ctx);
          } finally {
            undo();
          }
          const op1 = Object.assign({}, op, { p: 0, pl: '', each: 0 });
          for (const t of ts) {
            const rr = rollP(self, base, ctx);
            L.push(`${t.name} — ${lb} 판정 ${rr.ok ? '성공' : '실패'} (${rr.r}/${rr.p})${rr.adj}`);
            if (!rr.ok) continue;
            undo = runFilters(op1);
            RUNONLY = t.id;
            try {
              await runOp(op1);
            } finally {
              RUNONLY = null;
              undo();
            }
          }
          continue;
        }
        /* 10-23 망령: 줄 앞의 확률(「5할」 「30%」 「저확률」) — 이 줄만 굴린다 */
        if (
          (op.p || op.pl) &&
          (PCK.has(op.k) || (op.k === 'sp' && op.sp === 'secx' && op.mode === 'rep' && op.mv && op.mv.length)) &&
          !op.remove &&
          op.mode !== 'off' &&
          !op.turn &&
          op.dur !== 'turn'
        ) {
          const base = op.p ? +op.p : percentOf(op.pl);
          op = Object.assign({}, op, { pc: base, pcl: op.pl || (op.p % 10 === 0 ? op.p / 10 + '할' : op.p + '%'), p: 0, pl: '' });
          if (!ctx.noRoll) L.push(`${op.pcl} — 판정할 때마다 굴린다`);
        } else if ((op.p || op.pl) && !ctx.noRoll) {
          const base = op.p ? +op.p : percentOf(op.pl);
          const rr = rollP(self, base, ctx);
          const lb = op.pl || (op.p % 10 === 0 ? op.p / 10 + '할' : op.p + '%');
          if (!rr.ok) {
            L.push(`${lb} 판정 실패 (${rr.r}/${rr.p})${rr.adj} — ${unparse([Object.assign({}, op, { p: 0, pl: '' })])[0] || ''}`);
            continue;
          }
          L.push(`${lb} 판정 성공 (${rr.r}/${rr.p})${rr.adj}`);
        }
        const hs = (op.hold || ctx.hold) && self && op.k !== 'choice' ? holdSnap(b) : null;
        const prevTT = RUNTT,
          prevTD = RUNTDX,
          prevTP = RUNTP,
          prevTN = RUNTN,
          prevTS = RUNTS,
          prevTX = RUNTX,
          prevRS = RUNSELF;
        RUNTT = op.ttype && op.ttype.length ? op.ttype : null;
        RUNTDX = op.tdx ? 1 : 0;
        RUNTP = op.tpri ? priSpec(op.tpri) : null;
        RUNTN = op.tname && op.tname.length ? op.tname : null;
        RUNTS = op.tst || null;
        RUNTX = tgtXOf(op);
        RUNSELF = self || null;
        try {
          await runOp(op);
        } finally {
          RUNTT = prevTT;
          RUNTDX = prevTD;
          RUNTP = prevTP;
          RUNTN = prevTN;
          RUNTS = prevTS;
          RUNTX = prevTX;
          RUNSELF = prevRS;
        }
        if (hs) holdDiff(b, self, hs, name, ctx.uniq, op.ttype && op.ttype.length ? op.ttype : null);
      } catch (e) {
        L.push(`(${op.k} 처리 중 오류: ${e.message})`);
      }
    }
    for (const x of Object.values((b && b.mons) || {})) {
      const t = abSync(x);
      if (t) L.push(t);
    }
    RUNB = prevB;
    RUNSTK = prevS;
    const BL = stop
      ? L.slice()
          .reverse()
          .find(x => /발동하지 않았다/.test(x))
      : '';
    return Object.assign({ lines: L, b }, BL ? { blocked: BL } : {});
    async function runOp(op) {
      /* 11-02 망령 「고유나 포텐셜로 미래예지를 걸면?」: 「상태 미래예지 …」처럼 상태로만 적어도 예고 공격으로 — 상태만 걸면 다음 턴 끝에 「해제」만 뜨고 대미지가 없었다 */
      if (op.k === 'state' && !op.remove && FUTURE.includes(stEn(op.state) || op.state))
        op = Object.assign({}, op, { k: 'future', state: stEn(op.state) || op.state, tgt: op.tgt || 'enemy1' });
      switch (op.k) {
        case 'none':
          break;
        case 'timeuq':
        case 'timedecl':
          L.push(`「${name}」 — 묘수 창(「타임」)에서 쓴다`);
          break;
        case 'sk':
          break;
        case 'tsel':
          break;
        case 'msel':
          if (ctx && ctx.msel) L.push(`「${name}」 지정한 기술 — 『${ctx.msel}』`);
          else L.push(`「${name}」 지정한 기술이 없다 (선행 입력 때 고르지 않았다)`);
          break;
        /* 11-09 망령 「4식을 소모해서 · 지령을 소모해서 — 발동했을 때 남은 것 중 무엇을 소모할지 창」: 소모 4식 | 소모 지령 | 소모 4식지령 [N] — 웹툴(ctx.spend)이 남은 것 목록을 띄우고 1 깎는다. 남은 게 없거나 그만두면 뒤 줄을 멈춘다 */
        case 'spend': {
          const KK = { order: '『4식』', command: '『지령』', any: '『4식』 · 『지령』' };
          if (!ctx.spend) {
            L.push(`${KK[op.what] || '지시'} ${op.n > 1 ? op.n + '개 ' : ''}소모 — 손으로`);
            break;
          }
          const r = await ctx.spend(op.what || 'any', +op.n || 1, self);
          if (!r) {
            L.push(`${KK[op.what] || '지시'} 소모 안 함 — 멈춤`);
            stop = true;
            break;
          }
          L.push(...[].concat(r));
          break;
        } /* 대상 지정 표시 (웹툴 지시 입력이 읽는다) */
        case 'confirm': {
          if (ctx.force) {
            L.push(`(강제 발동 — 확인 「${op.q}」 건너뜀)`);
            break;
          }
          const ok = ctx.confirm ? await ctx.confirm(op.q) : true;
          if (!ok) {
            L.push(`「${name}」 조건을 만족하지 않아 발동하지 않았다 (${op.q})`);
            stop = true;
          }
          break;
        }
        case 'cond': {
          /* 11-09 망령 「혹시 모를 에러나 몇몇 효과를 대비해 강제로 발동도」: ctx.force 면 조건을 보지 않고 넘어간다 */ if (ctx.force) {
            L.push(`(강제 발동 — 「${unparse([op])[0] || '조건'}」 건너뜀)`);
            break;
          }
          let ok = true;
          if (op.c === 'ally_fainted')
            ok = Object.values(b.mons || {}).some(m => teamOf(b, m) === teamOf(b, self) && m.id !== self.id && m.hp.cur <= 0);
          else if (op.c === 'self_state') {
            ok = hasSt(self, op.st);
            if (!ok) {
              L.push(`「${name}」 ${self.name}이(가) 「${stKo(op.st)}」 상태가 아니라 발동하지 않았다`);
              stop = true;
              break;
            }
          } else if (op.c === 'foe_type') {
            /* 11-04 감우 (망령 「높음 두 개 개선」 — 에리식톤 『폭식죄의 요살』 「적진에 「타입 : 풀, 페어리」가 있을 때」): 필드에 나와 있는 상대 중 그 타입이 하나라도 */ const want =
              (op.types || []).map(String);
            ok = Object.values(b.mons || {}).some(
              m => m && m.entry && m.hp && m.hp.cur > 0 && teamOf(b, m) !== teamOf(b, self) && (m.types || []).some(t => want.includes(t))
            );
            if (!ok) {
              L.push(`「${name}」 적진에 「${want.map(t => TYPE_KO[t] || t).join(' · ')}」 타입이 없어 발동하지 않았다`);
              stop = true;
            }
            break;
          } else if (op.c === 'on_hit') {
            /* 11-08: 웹툴이 맞은 대상 정보(ctx.hit)를 줄 때만 본다 — 카드 「발동」으로 손으로 쓰면 그대로 이어 간다 */ if (
              ctx.hit &&
              !hitOk(op, ctx.hit)
            ) {
              L.push(`「${name}」 명중 조건(${hitDesc(op) || '명중'})이 맞지 않아 발동하지 않았다`);
              stop = true;
            }
            break;
          } else if (op.c === 'hazard') {
            const HA = ['압정뿌리기', '독압정', '지뢰원', '끈적끈적네트', '기뢰'];
            const sd = op.foe ? (self.side === 'left' ? 'right' : 'left') : self.side;
            const O = ((b.field || {}).objects || {})[sd] || {};
            const hit = (op.v || []).filter(
              k =>
                +O[k] > 0 &&
                (op.foe || ((!HA.includes(k) || groundedX(self)) && !holds(self, '통굽부츠') && !(k === '끈적끈적네트' && nodropHit(self, 'speed'))))
            );
            /* 자진: 땅 위 전용 설치기는 땅 위 · 통굽부츠면 아님 · 끈적끈적네트는 스피드가 실제로 내려갈 때(감소 무시가 없을 때)만 */ if (
              !hit.length
            ) {
              L.push(
                `「${name}」 ${op.foe ? '적진' : '자진'}에 「${(op.v || []).join(' · ')}」${op.foe ? '' : '(땅 위)'} 조건이 맞지 않아 발동하지 않았다`
              );
              stop = true;
            }
            break;
          } else if (/^(ally|pt_any|pt_all|foe|self)_(type|egg|item)$/.test(op.c) && op.c !== 'self_type') {
            const isT = /_type$/.test(op.c),
              isI = /_item$/.test(op.c);
            const want = isT ? op.types || [] : isI ? op.items || [] : op.eggs || [];
            const itHas = m => {
              const ns = itemNames(m);
              return want.some(w =>
                /^(빈손|없음)$/.test(w)
                  ? !ns.length
                  : ns.some(n => n === w || n.includes(w) || (w === '나무열매' && /열매$/.test(n)) || (w === '쥬얼' && /쥬얼$/.test(n)))
              );
            };
            const has = m => (isT ? typesOf(m).some(t => want.includes(t)) : isI ? itHas(m) : (m.egg || []).some(g => want.includes(g)));
            const me = teamOf(b, self);
            const live = m => m && m.entry && m.hp && m.hp.cur > 0;
            const pool = op.c.startsWith('ally')
              ? Object.values(b.mons || {}).filter(m => live(m) && m.id !== self.id && teamOf(b, m) === me)
              : op.c.startsWith('foe')
                ? Object.values(b.mons || {}).filter(m => live(m) && teamOf(b, m) !== me)
                : op.c.startsWith('pt')
                  ? Object.values(b.mons || {}).filter(m => m && m.tid === self.tid)
                  : [self];
            const ok2 = op.c.startsWith('pt_all') ? pool.length > 0 && pool.every(has) : pool.some(has);
            const lab = want.map(t => (isT ? TYPE_KO[t] || t : t)).join(' · ');
            if (!ok2) {
              const who = { ally: '필드 위 아군에', pt_any: '소지에', pt_all: '소지 전원이 모두', foe: '적진에', self: self.name + '에게' }[
                op.c.replace(/_(type|egg|item)$/, '')
              ];
              const kd = isT ? '타입' : isI ? '소지품' : '알그룹';
              L.push(`「${name}」 ${who} 「${lab}」 ${kd}${op.c.startsWith('pt_all') ? '은 아니라' : '이 없어'} 발동하지 않았다`);
              stop = true;
            }
            break;
          } else if (op.c === 'self_type') {
            const want = op.types || [];
            if (!typesOf(self).some(t => want.includes(t))) {
              L.push(`「${name}」 ${self.name}이(가) 「${want.map(t => TYPE_KO[t] || t).join(' · ')}」 타입이 아니라 발동하지 않았다`);
              stop = true;
            }
            break;
          } else if (op.c === 'used_item') {
            const u = ctx.used;
            if (u) {
              const nm = String(u.name || u || '');
              const okU = (op.v || []).some(v => nm.includes(v) || (v === '나무열매' && /열매$/.test(nm)) || String(u.cat || '') === v);
              if (!okU) {
                L.push(`「${name}」 쓴 소지품(「${nm}」)이 「${(op.v || []).join(' · ')}」이(가) 아니라 발동하지 않았다`);
                stop = true;
              }
            }
            break;
          } else if (op.c === 'base') {
            let opp = null;
            if (ctx.hit && ctx.hit.def) opp = (b.mons || {})[ctx.hit.def] || null;
            if (!opp && ctx.oppId) opp = (b.mons || {})[ctx.oppId] || null;
            /* 11-10: 「공격을 받았을 때」 계기 = 공격한 상대 */ if (!opp) {
              try {
                opp = ((await targets(b, self, 'front', ctx)) || [])[0] || null;
              } catch (e) {}
            }
            if (!brOk(op.br, self, opp)) {
              L.push(`「${name}」 종족치 랭크 조건(${(op.br || []).map(r => r.raw).join(' ')})이 맞지 않아 발동하지 않았다`);
              stop = true;
            }
            break;
          } else if (op.c === 'staged') {
            if (stageMiss) {
              L.push(`「${name}」 이계 전개가 불발해 뒤 효과가 발동하지 않았다`);
              stop = true;
            }
            break;
          } else if (op.c === 'stage' || op.c === 'weather') {
            const ok3 = op.c === 'stage' ? xOk({ iw: op.v }, self, null, null) : dynOk({ wx: op.v }, self, null, null);
            if (!ok3) {
              L.push(
                `「${name}」 ${op.c === 'stage' ? '「' + op.v + '」이(가) 전개되어 있지 않아' : '날씨가 「' + (op.v || []).join(' · ') + '」이(가) 아니라'} 발동하지 않았다`
              );
              stop = true;
            }
            break;
          } else if (op.c === 'toks') {
            let opp = null;
            if (ctx.hit && ctx.hit.def) opp = (b.mons || {})[ctx.hit.def] || null;
            if (!opp && ctx.oppId) opp = (b.mons || {})[ctx.oppId] || null;
            /* 11-10: 「공격을 받았을 때」 계기 = 공격한 상대 */ if (!opp) {
              try {
                opp = ((await targets(b, self, 'front', ctx)) || [])[0] || null;
              } catch (e) {}
            }
            if (!(xOk(op, self, opp, null) && dynOk(op, self, opp, null))) {
              L.push(`「${name}」 조건(${condStr(op).trim()})이 맞지 않아 발동하지 않았다`);
              stop = true;
            }
            break;
          } /* 11-10 조건 토큰 줄 (상대 = 맞은 대상 · 없으면 정면) */ else if (op.c === 'hp_le') ok = self.hp.cur <= frac(self.hp.max, op.frac);
          if (!ok) {
            L.push(`「${name}」 조건(${op.c === 'ally_fainted' ? '빈사 상태인 아군' : 'HP ' + op.frac + ' 이하'})을 만족하지 않아 발동하지 않았다`);
            stop = true;
          }
          break;
        }
        case 'choice': {
          let idx = [0];
          if (op.rnd) idx = [Math.floor(Math.random() * op.opts.length)];
          else if (ctx.choose)
            idx = await ctx.choose(
              op.opts.map(o => o.label),
              !!(op.multi || op.opts.some(o => o.multi))
            );
          if (!idx || !idx.length) {
            stop = true;
            break;
          }
          for (const i of idx) {
            const o = op.opts[i];
            if (!o) continue;
            const pl = timing(o.label).percent;
            const ch = ctx.noRoll || lineChance(o.ops) ? 0 : chanceOf(o.label) || (pl ? percentOf(pl) : 0);
            if (ch && (ch < 100 || (self && self.fx && (self.fx.chance || []).length))) {
              const rr = rollP(self, ch, ctx);
              if (!rr.ok) {
                L.push(`▶ ${o.label} — ${rr.p}% 판정 실패 (${rr.r}/${rr.p})${rr.adj}`);
                continue;
              }
              L.push(`▶ ${o.label} — ${rr.p}% 판정 성공 (${rr.r}/${rr.p})${rr.adj}`);
            } else L.push(`▶ ${o.label}`);
            const r = await run(o.ops, ctx);
            L.push(...r.lines);
          }
          break;
        }
        case 'rkswap': {
          /* 11-10 랭크교환: 자신의 a · b 랭크를 맞바꾼다 / 서로(pair) = 자신과 대상의 a · b 랭크를 맞바꾼다 (가드스왑 꼴) — 임시 랭크(지령) 몫도 같이 */
          const sw = (x, y, k1, k2) => {
            x.rank = x.rank || {};
            y.rank = y.rank || {};
            const t = +x.rank[k1] || 0;
            x.rank[k1] = +y.rank[k2] || 0;
            y.rank[k2] = t;
            if (x.tempRank || y.tempRank) {
              x.tempRank = x.tempRank || {};
              y.tempRank = y.tempRank || {};
              const u = +x.tempRank[k1] || 0;
              x.tempRank[k1] = +y.tempRank[k2] || 0;
              y.tempRank[k2] = u;
            }
          };
          const fmt = (m, k) => {
            const v = +(m.rank || {})[k] || 0;
            return (v > 0 ? '+' : '') + v;
          };
          if (op.pair) {
            const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
            for (const t of ts) {
              if (t.id === self.id) continue;
              for (const k of [op.a, op.b].filter(Boolean)) sw(self, t, k, k);
              L.push(
                `${self.name} ↔ ${t.name} 「${name}」 ${[op.a, op.b]
                  .filter(Boolean)
                  .map(k => STAT_KO[k])
                  .join(' · ')} 랭크 맞바꿈 → ${self.name} ${[op.a, op.b]
                  .filter(Boolean)
                  .map(k => STAT_KO[k] + ' ' + fmt(self, k))
                  .join(' · ')} / ${t.name} ${[op.a, op.b]
                  .filter(Boolean)
                  .map(k => STAT_KO[k] + ' ' + fmt(t, k))
                  .join(' · ')}`
              );
            }
          } else {
            const ts = await targets(b, self, op.tgt || 'self', ctx);
            for (const m of ts) {
              sw(m, m, op.a, op.b);
              L.push(
                `${m.name} 「${name}」 ${STAT_KO[op.a]} ↔ ${STAT_KO[op.b]} 랭크 맞바꿈 → ${STAT_KO[op.a]} ${fmt(m, op.a)} · ${STAT_KO[op.b]} ${fmt(m, op.b)}`
              );
            }
          }
          break;
        }
        case 'rkx': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key = name + ' ← ' + self.name;
            F.rkx = F.rkx.filter(e => !(e.key === key && e.a === op.a && e.b === op.b));
            const e = { key, name, a: op.a, b: op.b, sw: op.sw ? 1 : 0, dir: op.dir || '' };
            F.rkx.push(e);
            L.push(`${m.name} 「${name}」 랭크 변화 ${rkxTxt(e)} — 필드에 있는 동안`);
          }
          break;
        } /* 11-10 랭크전환 */
        case 'syncx': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key = name + ' ← ' + self.name;
            F.syncx = F.syncx.filter(e => !(e.key === key && e.by === op.by));
            F.syncx.push(Object.assign({ key, name, by: op.by }, condCopy(op)));
            const cs = hasCond(op) ? ` (${condStr(op).trim()}일 때)` : '';
            L.push(
              `${m.name} 「${name}」 【동조】 ${op.by === 'type' ? '같은 「타입」끼리도 대치' : '맞은편 모두와 대치(확정)'}${cs} — 필드에 있는 동안`
            );
          }
          break;
        } /* 11-27 동조확장 */
        case 'rank':
        case 'mult': {
          const ts = await targets(b, self, op.tgt, ctx);
          if (op.k === 'mult' && hasCond(op) && !op.rnd && !(op.picks && op.picks.length)) {
            for (const m of ts) {
              const F = fx(m);
              const key = name + ' ← ' + self.name;
              F.cmults = F.cmults.filter(e => e.key !== key);
              F.cmults.push(
                Object.assign({ key, name, stats: Object.assign({}, op.stats), src: self.name }, condCopy(op), op.alt ? { alt: op.alt } : {})
              );
              L.push(`${m.name} 「${name}」 조건부 배율 ${multLabel(op.stats)} (${condStr(op).trim()})`);
            }
            break;
          } /* 11-10 조건부 배율: m.mod 에 넣지 않고 m.fx.cmults 에 두어 statValue 가 판정할 때마다 cmod 로 곱한다 */
          for (const m of ts) {
            let o2 = op;
            if (op.rnd) {
              /* 무작위 능력치 (10-23 망령): 고를 능력 중 n개를 무작위로 */ const pool =
                (op.rnd.pool || '5') === '7'
                  ? ['attack', 'defense', 'specialattack', 'specialdefense', 'speed', 'accuracy', 'evasion']
                  : ['attack', 'defense', 'specialattack', 'specialdefense', 'speed'];
              const pk = [];
              const pp = pool.slice();
              for (let i = 0; i < Math.min(+op.rnd.n || 1, pp.length); i++) pk.push(pp.splice(Math.floor(Math.random() * pp.length), 1)[0]);
              const st = Object.assign({}, op.stats || {});
              for (const k of pk) st[k] = op.rnd.v;
              o2 = Object.assign({}, op, { stats: st });
              L.push(`🎲 무작위 → ${pk.map(k => STAT_KO[k]).join(' · ')}`);
            }
            if (op.picks && op.picks.length) {
              let ref = m;
              if (op.from === 'front') {
                const fr = (await targets(b, self, 'front', ctx))[0];
                if (!fr) {
                  L.push(`${self.name} 「정면」에 상대가 없다 — 능력치를 고를 수 없다`);
                  continue;
                }
                ref = fr;
              }
              const st = Object.assign({}, o2.stats || {});
              const picked = [];
              for (const p of op.picks) {
                const { k, v } = pickOf(ref, p);
                st[k] = st[k] == null ? v : op.k === 'rank' ? st[k] + v : st[k] * v;
                picked.push(Object.assign({ k }, p));
                L.push(`${ref === m ? m.name : ref.name + ' 기준'} 가장 ${p.lo ? '낮은' : '높은'} 능력치 → 「${STAT_KO[k]}」`);
              }
              o2 = Object.assign({}, o2, { stats: st }, ref === m ? { picked } : {});
            }
            o2 = await rankPickSwap(m, o2, self, name, ctx, L);
            L.push(...applyStats(m, o2, self, name));
          }
          break;
        }
        case 'reset': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          if (op.what === 'rank' && (op.only || op.up)) {
            for (const m of ts) {
              const R = m.rank || (m.rank = {});
              const ks = op.only && op.only.length ? op.only : Object.keys(R);
              const done = [];
              for (const k of ks) {
                const v = +R[k] || 0;
                if (!v || (op.up > 0 && v < 0) || (op.up < 0 && v > 0)) continue;
                R[k] = 0;
                done.push(STAT_KO[k] || k);
              }
              L.push(
                done.length
                  ? `${m.name} ${done.join('·')} ${op.up > 0 ? '상승' : op.up < 0 ? '저하' : '랭크'} 초기화`
                  : `${m.name} — 초기화할 ${op.up > 0 ? '상승' : op.up < 0 ? '저하' : '랭크'}이 없다`
              );
            }
            break;
          }
          for (const m of ts) {
            if (op.what !== 'mult') {
              m.rank = {};
              delete m.tempRank;
              if (m.fx) delete m.fx.rkn;
            }
            if (op.what !== 'rank') {
              m.mod = {};
              delete m.tempMod;
              if (m.fx) m.fx.mults = [];
            }
            L.push(`${m.name} ${op.what === 'rank' ? '랭크' : op.what === 'mult' ? '배율' : '랭크·배율'} 초기화`);
          }
          break;
        }
        case 'boost':
        case 'guard':
        case 'eva': {
          const ts = await targets(b, self, op.tgt, ctx);
          for (const m of ts) {
            const F = fx(m);
            const key0 = name + ' ← ' + self.name;
            /* 11-07 망령 「하이 블로커 ② 가 중첩 패치로 사라졌다」: 같은 효과 안의 상시 줄(① 방호수세 ×0.75)과 이번 턴 줄(② 등장 ×0.6667 → 합쳐 0.5)이 같은 열쇠라 ② 가 ① 을 덮거나(그냥) ① 의 값으로 중첩됐다(0.75² = 0.563). 이번 턴 · N턴 줄은 열쇠를 따로 둔다 */
            /* 11-17 시노비 「방검조끼 상대로 C+1 이어야 하는데 C+0」: 단단한발톱(① 위력 ×1 급소+1 · ② 위력 ×1.3 접촉)처럼 한 효과에 같은 종류 상시 줄이 둘이면 열쇠가 같아 ② 가 ① 을 지웠다(급소 +1 이 사라짐) — 둘째 줄부터 「(줄N)」을 붙여 따로 둔다 */ const nth =
              op.remove ? 1 : lineNo(BKN, op.k + '|' + m.id);
            const key =
              key0 +
              (nth > 1 ? ' (줄' + nth + ')' : '') +
              (op.ed ? ' (견딤)' : '') +
              (op.df ? ' (미룸)' : '') +
              (op.turn ? ' (이번 턴)' : op.tl > 0 ? ' (' + op.tl + '턴)' : '');
            if (op.remove) {
              F.mods = F.mods.filter(e => {
                const k = String(e.key || '');
                return (e.kind && e.kind !== op.k) || !(k === key0 || (k.startsWith(key0 + ' (') && !k.endsWith(' (다음 기술)')));
              });
              L.push(`${m.name} 「${name}」 ${op.k === 'boost' ? '위력 강화' : op.k === 'eva' ? '회피 강화' : '위력 완화'} 해제`);
              continue;
            }
            const e = {
              key,
              name,
              kind: op.k,
              v: op.v === 0 || op.v === '0' ? 0 : +op.v || 1,
              types: op.types || [],
              cat: op.cat || 'all',
              eff: op.eff || 'all',
              rng: op.rng || 'all',
              uses: op.uses == null ? -1 : +op.uses,
              turn: op.turn ? +b.turn || 0 : -1,
              until: op.tl > 0 ? (+b.turn || 0) + op.tl - 1 : -1,
              ro: op.ro || [],
              st: op.st || '',
              tg: op.tg || [],
              sb: op.sb || '',
              pmin: +op.pmin || 0,
              pmax: +op.pmax || 0,
              cg: +op.cg || 0,
              cr: +op.cr || 0,
              cx: op.cx || '',
              eg: op.eg || '',
              ed: op.ed ? 1 : 0,
              offst: op.offst || '',
              df: op.df ? (+op.df === 2 ? 2 : 1) : 0,
              hf: op.hf ? 1 : 0,
              mv: op.mv || [],
              ft: op.ft || [],
              acc: +op.acc || 0,
              cs: op.cs || '',
              os: op.os || '',
              wx: op.wx || [],
              trn: op.trn || '',
              hl: +op.hl || 0,
              hg: +op.hg || 0,
              bc: op.bc ? 1 : 0,
              as: op.as || '',
              das: op.das || '',
              es: +op.es || 0,
              pp: op.pp ? 1 : 0,
              ppv: +op.ppv || 0,
              sh: op.sh ? 1 : 0,
              pb: op.pb ? 1 : 0,
              np: op.np ? 1 : 0,
              rc: op.rc ? 1 : 0,
              al: op.al ? 1 : 0,
              src: self.name
            };
            for (const k of [
              'stk',
              'oa',
              'ob',
              'rk',
              'sure',
              'phit',
              'it',
              'iw',
              'il',
              'feg',
              'tmu',
              'sc',
              'nx',
              'fab',
              'tm',
              'ab',
              'dx',
              'ndx',
              'dg',
              'dsg0',
              'xpt',
              'ast',
              'mty',
              'pos',
              'oni',
              'fmn',
              'odx',
              'edx',
              'mr',
              'ks',
              'h1',
              'ork',
              'tmv',
              'xmv',
              'pr',
              'foe',
              'br',
              'at',
              'aab',
              'oab',
              'sg',
              'og',
              'stp',
              'pit',
              'ait',
              'fm',
              'uniq',
              'oeg',
              'onm',
              'syn',
              'obd',
              'sbd',
              'cst',
              'tron',
              'anm' /* 11-23 상대알그룹 · 상대이름 · 아군이름이 위력 · 완화 · 회피 줄에 붙어도 조용히 버려지던 것 */
            ])
              if (op[k] != null && op[k] !== '' && op[k] !== 0 && !(Array.isArray(op[k]) && !op[k].length))
                e[k] = Array.isArray(op[k]) && op[k].slice ? op[k].slice() : op[k];
            const uqT = uniqueAuraOf(b, self, name, op);
            if (uqT) e.uqT = uqT;
            if (op.dmv) e.dmv = String((ctx && ctx.msel) || '') || 1;
            /* 11-09 감우 57: 지정기술 — 고른 기술 이름을 효과에 박아 둔다 (안 골랐으면 1 = 늘 불발) */ if (op.pc) {
              e.pc = +op.pc;
              e.pcl = op.pcl || '';
            }
            if (op.pset) e.pset = +op.pset;
            {
              const old = STK > 1 && F.mods.find(x => x.key === key && (x.kind || e.kind) === e.kind);
              if (old) {
                const n = Math.min(STK, (+old.stack || 1) + 1);
                e.v0 = +old.v0 || +old.v || 1;
                e.stack = n;
                /* 급소 단계(C+1 · 급소 방호)는 곱하지 않고 횟수만큼 더한다 */
                e.cr *= n;
                e.cg *= n;
                e.v = Math.round(Math.pow(e.v0, n) * 1000) / 1000;
              } else if (STK > 1) {
                e.v0 = e.v;
                e.stack = 1;
              }
            }
            /* 11-07 망령 「타이트엔드 위력 1.25배가 없다」: ① 위력 강화와 ② 완화가 같은 열쇠(이름 ← 포켓몬)라 ② 가 ① 을 지웠다 → 같은 종류(위력 · 완화 · 회피)끼리만 바꾼다 */
            F.mods = F.mods.filter(x => x.key !== key || (x.kind && x.kind !== e.kind));
            F.mods.push(e);
            L.push(`${m.name} ${modDesc(e)}${e.stack ? ` (중첩 ${e.stack}/${STK})` : ''}`);
          }
          break;
        }
        case 'state': {
          const en = stEn(op.state) || op.state;
          if (op.whl) {
            L.push(...whileStateAdd(b, self, en, op, name));
            break;
          }
          const ts = await targets(b, self, op.tgt, ctx);
          for (const m of ts)
            L.push(setState(m, en, op.count, op.forced, self, name, op.fireOk || op.roll ? { fireOk: op.fireOk, roll: op.roll } : null));
          break;
        }
        case 'statefx': {
          const en = stEn(op.state) || op.state;
          let ts = await targets(b, self, op.tgt, ctx);
          if (op.self) ts = [self];
          if (op.pick === 'ask' && ts.length > 1 && ctx && ctx.pick) {
            const one = await ctx.pick(ts, '대상 1체');
            ts = one ? [one] : [];
          }
          /* 11-23 「특성의 대상을 선택할 수 있다」 */ if (op.pick === 'one' && ts.length > 1) ts = [ts[Math.floor(Math.random() * ts.length)]];
          const tune = abStateTune(self, name, en);
          if (tune.why.length) L.push(`${self.name} ${tune.why.join(' · ')}`);
          for (const m of ts) {
            const rr = rollP(self, tune.sure ? 100 : +op.chance || 100, ctx);
            if (rr.ok) L.push(setState(m, en, -1, 0, self, name, tune.fireOk ? { fireOk: 1 } : null) + ` (${rr.r}/${rr.p})${rr.adj}`);
            else L.push(`${m.name} 「${stKo(en)}」 실패 (${rr.r}/${rr.p})${rr.adj}`);
          }
          break;
        }
        case 'cure': {
          let ts = await targets(b, self, op.tgt, ctx);
          if (op.self) ts = [self];
          const list = op.states === 'negative' || !op.states ? NEG : stWide(op.states);
          for (const m of ts) {
            if (op.chance && +op.chance < 100) {
              const rr = rollP(self, +op.chance, ctx);
              if (!rr.ok) {
                L.push(`${m.name} 치유 실패 (${rr.r}/${rr.p})${rr.adj}`);
                continue;
              }
            }
            const cured = [];
            for (const k of list)
              if ((m.states || {})[k]) {
                delete m.states[k];
                cured.push(stKo(k));
              }
            const abT = abSync(m);
            /* 10-24 망령: 부가 치유(열탕 · 화염방사의 「얼음」 치유 …)는 걸린 게 없으면 줄을 남기지 않는다 */ if (cured.length)
              L.push(`${m.name} 「${cured.join('」「')}」 해제`);
            else if (list === NEG) L.push(`${m.name} 해제할 상태가 없다`);
            if (abT) L.push(abT);
          }
          break;
        }
        /* 11-18 망령 「오호게츠히메 — 비축 카운터」: 카운터 0~3 (11-27 부터 상태 Stockpile 의 수 = 카운터, stockOf · setStock). 늘면 방어/특방 + 같은 수, 줄면 − 같은 수 (흑안개 뒤라도). 꿀꺽 = 카운터 1/2/3 → 1/4 · 1/2 · 1/1 회복 후 0 (0 이면 실패). 교대하면 0 (웹툴 퇴장 정리) */
        /* 11-18 망령 「쌀공주의 경단 — 꽃가루경단 연속 사용 실패가 걸리지 않는다」: 이번 턴 자신이 내는 그 기술(아군 대상이면 아군 대상만)에 「연속 제한」 실패를 굴리지 않는다 — 웹툴 consecFail 앞에서 본다 */
        case 'noconsec': {
          const F = fx(self);
          F.noConsec = { mv: (op.mv || []).slice(), ally: op.ally ? 1 : 0, t: curTurnB() };
          L.push(
            `${self.name} 「${name}」 이번 턴 ${op.ally ? '아군을 향한 ' : ''}${(op.mv || []).map(x => '「' + x + '」').join('') || '기술'} — 연속 사용 실패가 걸리지 않는다`
          );
          break;
        }
        case 'stock': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const cur = stockOf(m);
            if (op.mode === 'swallow') {
              if (!cur) {
                L.push(`${m.name} 「${name}」 비축 카운터 0 — 실패`);
                stop = true;
                continue;
              }
              if (healInv(m)) healInvHit(m, frac(m.hp.max, ['1/4', '1/2', '1/1'][cur - 1]), L, name, healInv(m));
              else if ((m.states || {}).HealBlock) L.push(`${m.name} 「회복봉인」이라 회복하지 못함`);
              else if (noHeal(m, 'heal', b)) L.push(`${m.name} ${noHeal(m, 'heal', b)} — 회복이 발동하지 않는다`);
              else {
                const v0 = frac(m.hp.max, ['1/4', '1/2', '1/1'][cur - 1]);
                const hc = healCut(m, v0);
                const h = Math.min(hc ? hc.v : v0, m.hp.max - m.hp.cur);
                m.hp.latest = m.hp.cur;
                m.hp.cur += h;
                L.push(`${m.name} 「${name}」 비축 ${cur} → 회복 +${h}${hc ? ` (${hc.why})` : ''} (HP ${m.hp.cur}/${m.hp.max})`);
              }
            }
            const nv = op.mode === 'swallow' || op.mode === 'clear' ? 0 : Math.max(0, Math.min(3, cur + (+op.v || 0)));
            if (!op.mode && +op.v > 0 && cur >= 3) {
              L.push(`${m.name} 비축 카운터가 이미 3 — 더 쌓이지 않는다${op.fail ? ' (실패)' : ''}`);
              if (op.fail) stop = true;
              continue;
            }
            if (!op.mode && +op.v < 0 && cur <= 0) {
              L.push(`${m.name} 비축 카운터가 없다 (0)`);
              if (op.fail) stop = true;
              continue;
            }
            const d = nv - cur;
            setStock(m, nv);
            const rk = stockRank(m, d, !!op.rk);
            L.push(`${m.name} 비축 카운터 ${cur} → ${nv}${rk ? ` (방어/특방 ${rk > 0 ? '+' : ''}${rk})` : ''}`);
          }
          break;
        }
        case 'heal': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            {
              const inv = healInv(m);
              if (inv && !(op.ytype && !typesOf(m).includes(op.ytype))) {
                healInvHit(m, op.value === 'full' ? m.hp.max : frac(m.hp.max, op.value), L, name, inv);
                continue;
              }
            }
            if ((m.states || {}).HealBlock) {
              L.push(`${m.name} 「회복봉인」이라 회복하지 못함`);
              continue;
            }
            {
              const nh = noHeal(m, 'heal', b);
              if (nh) {
                L.push(`${m.name} ${nh} — 회복이 발동하지 않는다`);
                continue;
              }
            }
            if (op.ytype && !typesOf(m).includes(op.ytype)) {
              L.push(`${m.name} ${TYPE_KO[op.ytype] || op.ytype} 타입이 아니라 회복 없음`);
              continue;
            }
            const v0 = op.value === 'full' ? m.hp.max - m.hp.cur : frac(m.hp.max, op.value);
            const hc = healCut(m, v0, name);
            const h = Math.min(hc ? hc.v : v0, m.hp.max - m.hp.cur);
            m.hp.latest = m.hp.cur;
            m.hp.cur += h;
            L.push(`${m.name} 「${name}」 회복 +${h}${hc ? ` (${hc.why})` : ''} (HP ${m.hp.cur}/${m.hp.max})`);
          }
          break;
        }
        case 'dmg': {
          const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
          for (const m of ts) {
            if ((op.odf || op.oat) && typeof window.OM_ORDATK === 'function') {
              let at = false;
              try {
                at = !!window.OM_ORDATK(m);
              } catch (e) {}
              if (op.odf ? at : !at) continue;
            }
            if (op.st && !hasSt(m, op.st)) {
              L.push(`${m.name} 「${stKo(op.st)}」 상태가 아니라 대미지 없음`);
              continue;
            }
            if (op.xtype && typesOf(m).includes(op.xtype)) {
              L.push(`${m.name} ${TYPE_KO[op.xtype] || op.xtype} 타입이라 대미지 없음`);
              continue;
            }
            if (op.otype && !typesOf(m).includes(op.otype)) continue;
            let v = 0;
            if (op.basis === 'cur') v = frac(m.hp.cur, op.value);
            else if (op.basis === 'type') {
              const ats = (op.atypes && op.atypes.length ? op.atypes : [op.atype]).filter(Boolean);
              /* 복합 타입 (10-23 망령): 타입마다 상성을 곱한다 */ const mul = ats.reduce((a, t) => a * B().effectiveness([t], m, {}).value, 1);
              if (mul <= 0) {
                L.push(`${m.name} ${ats.map(t => TYPE_KO[t] || t).join('·')} 타입 효과 없음`);
                continue;
              }
              v = Math.max(1, Math.floor(frac(m.hp.max, op.value) * mul));
            } else if (op.basis === 'last') v = frac((self.lastDealt || {}).total || 0, op.value);
            else if (op.basis === 'taken') {
              if (!(+ctx.taken > 0)) {
                L.push(`${m.name} 「${name}」 — 받은 대미지를 몰라 손으로 (받은 대미지의 ${op.value})`);
                continue;
              }
              v = Math.max(1, frac(+ctx.taken, op.value));
            } else v = frac(m.hp.max, op.value);
            /* 11-23 11:20 망령 「매직가드로 무효화할 수 없는 것: 자신의 「배북」「저주」「대타출동」 등의 체력 소비(비대미지)」: 소비(op.cost)는 비례 대미지 무시를 보지 않는다 */ if (
              !skipsIndirect(op) &&
              noind(m, '')
            ) {
              L.push(`${m.name} 비례 대미지를 받지 않는다 (${noindName(m, '')})`);
              continue;
            }
            const hv = skipsIndirect(op) && !op.keepHalf ? null : indHalf(m, v);
            if (hv) v = hv.v;
            const barrier = raidBarrier(op, m);
            const floor = Math.max(op.nofaint || (!skipsIndirect(op) && noind(m, 'noko')) ? 1 : 0, barrier);
            const d = Math.max(0, Math.min(v, m.hp.cur - floor));
            m.hp.latest = m.hp.cur;
            m.hp.cur -= d;
            L.push(
              `${m.name} 「${name}」 대미지 −${d}${hv ? ` (「${hv.name}」 반감)` : ''}${barrier && d < v ? ` (배리어 ${barrier} 에서 멈춤)` : ''} (HP ${m.hp.cur}/${m.hp.max})${m.hp.cur <= 0 ? ' 빈사!' : ''}`
            );
            if (barrier && m.hp.cur <= barrier) BARRIER.hit(m, barrier, L);
            if (m.hp.cur <= 0) m.entry = '';
            if (op.drain && d > 0 && self && self.id !== m.id && self.hp && self.hp.cur > 0) {
              if (String(m.ability || '').replace(/\s/g, '') === '해감액') {
                const x = Math.min(d, self.hp.cur);
                self.hp.latest = self.hp.cur;
                self.hp.cur -= x;
                L.push(
                  `${self.name} ${m.name}의 「해감액」 — 드레인 대신 대미지 −${x} (HP ${self.hp.cur}/${self.hp.max})${self.hp.cur <= 0 ? ' 빈사!' : ''}`
                );
                if (self.hp.cur <= 0) self.entry = '';
              } else if (hasSt(self, 'HealBlock')) L.push(`${self.name} 「회복봉인」이라 드레인 회복 없음`);
              else if (healInv(self)) healInvHit(self, d, L, name, healInv(self));
              else if (noHeal(self, 'drain', b)) L.push(`${self.name} ${noHeal(self, 'drain', b)} — 드레인이 발동하지 않는다`);
              else {
                const hc = healCut(self, d, '드레인');
                const h = Math.min(hc ? hc.v : d, self.hp.max - self.hp.cur);
                self.hp.cur += h;
                L.push(`${self.name} 「${name}」 드레인 +${h}${hc ? ` (${hc.why})` : ''} (HP ${self.hp.cur}/${self.hp.max})`);
              }
            }
          }
          break;
        }
        case 'weather': {
          const f = field(b);
          if (op.off) {
            if ((f.weather || {}).type === op.w) {
              f.weather = { type: '', count: 0 };
              L.push(`날씨 「${op.w}」 해제`);
            } else L.push(`날씨가 「${op.w}」이(가) 아니라 그대로`);
            break;
          }
          /* 10-26: 「특성 : X」로 전개하는 「날씨」가 「날씨 : Y」가 된다 (폭풍요의 조작 등) */ {
            const ov = [...((self && self.pots) || []), ...(self && self.excl ? [self.excl] : []), ...((self && self.exclX) || [])]
              .map(p =>
                String((p && p.eff) || '').match(/「특성\s*:\s*([^」]+)」(?:로|으로)\s*전개하는\s*「날씨」가\s*「날씨\s*:\s*([^」]+)」가\s*된다/)
              )
              .find(r => r && self && r[1].trim() === String(self.ability || '').trim());
            if (ov && op.w) op = Object.assign({}, op, { w: ov[2].trim() });
          }
          if (op.w === 'random') {
            const W = ['맑음', '비', '모래바람', '눈', '짙은안개', '밤', '별하늘'];
            let pick =
              ''; /* 11-15 망령 「페어리테일로 원하는 날씨」: 『…』 「특성 : X」로 변화하는 날씨를 임의로 지정할 수 있다 【N/시】 — 남았으면 고르기(웹툴 = 주인에게 묻기 · 시뮬 = AI) */
            const PP = [...((self && self.pots) || []), ...(self && self.excl ? [self.excl] : []), ...((self && self.exclX) || [])].find(p => {
              const m0 = String((p && p.eff) || '').match(/「특성\s*:\s*([^」]+)」(?:로|으로)\s*변화하는\s*날씨를\s*임의로\s*지정/);
              return (
                m0 &&
                self &&
                m0[1].trim() ===
                  String(self.ability || '')
                    .replace(/[『』]/g, '')
                    .trim()
              );
            });
            if (PP && ctx && ctx.choose) {
              const lim = +((String(PP.eff).match(/【\s*(\d+)\s*\/\s*시\s*】/) || [])[1] || 0);
              const pu = self.potUses || {};
              const left = lim ? (pu[PP.name] != null ? +pu[PP.name] : lim) : 1;
              if (left > 0) {
                let r = null;
                try {
                  r = await ctx.choose([...W.map(w => '날씨 : ' + w), '무작위로 둔다'], false);
                } catch (e) {}
                const i = Array.isArray(r) ? +r[0] : -1;
                if (i >= 0 && i < W.length) {
                  pick = W[i];
                  if (lim) self.potUses = Object.assign({}, pu, { [PP.name]: left - 1 });
                  L.push(`『${PP.name}』 — 날씨를 「${pick}」(으)로 지정${lim ? ` (남은 ${left - 1}/${lim})` : ''}`);
                }
              }
            }
            op = Object.assign({}, op, { w: pick || W[Math.floor(Math.random() * W.length)] });
          }
          if (op.w && (f.weather || {}).type === op.w) {
            L.push(`날씨 「${op.w}」 — 이미 같은 날씨라 불발`);
            break;
          }
          /* 11-05 망령: 같은 날씨 · 필드 · 룸 · 필드상태가 이미 전개되어 있으면 덮어써 턴을 새로 세지 않고 불발 */ const ext =
            op.w && +op.count < 1000 ? itemExt(self, op.w) : '';
          const sx = op.w && +op.count < 1000 ? jinFix(self, name, ctx, op.w, spExt(self, op.w)) : { n: 0, by: [] };
          f.weather = { type: op.w || '', count: op.w ? (+op.count || 5) + (ext ? 3 : 0) + sx.n : 0 };
          if (sx.n) L.push(`「${sx.by.join('」「')}」 날씨 지속 +${sx.n}턴`);
          L.push(
            op.w
              ? `날씨 「${op.w}」 ${op.count >= 1000 ? '계속' : (+op.count || 5) + (ext ? 3 : 0) + sx.n + '턴'}${ext ? ' (「' + ext + '」 +3)' : ''}`
              : '날씨 초기화'
          );
          break;
        }
        case 'terrain': {
          const f = field(b);
          if (op.off) {
            if (op.room) {
              if (+((f.rooms || {})[op.t] || 0) > 0) {
                delete f.rooms[op.t];
                L.push(`「${op.t}」 철거`);
              } else L.push(`「${op.t}」 — 전개되어 있지 않다`);
            } else if ((f.terrain || {}).type === op.t) {
              f.terrain = { type: '', count: 0 };
              L.push(`「${op.t}」 철거`);
            } else L.push(`「${op.t}」 — 깔려 있지 않다`);
            break;
          }
          if (op.room) {
            if (!op.t) {
              f.rooms = {};
              L.push('룸 초기화');
            } else if (+((f.rooms || {})[op.t] || 0) > 0) L.push(`「${op.t}」 — 이미 전개되어 있어 불발`);
            else {
              f.rooms[op.t] = +op.count || 5;
              L.push(`「${op.t}」 ${op.count >= 1000 ? '계속' : op.count + '턴'}`);
            }
          } else if (op.t && (f.terrain || {}).type === op.t) L.push(`「${op.t}」 — 이미 같은 필드라 불발`);
          else {
            const ext = op.t && +op.count < 1000 ? itemExt(self, '필드') : '';
            const sx = op.t && +op.count < 1000 ? jinFix(self, name, ctx, op.t, spExt(self, op.t)) : { n: 0, by: [] };
            f.terrain = { type: op.t || '', count: op.t ? (+op.count || 5) + (ext ? 3 : 0) + sx.n : 0 };
            if (sx.n) L.push(`「${sx.by.join('」「')}」 필드 지속 +${sx.n}턴`);
            L.push(
              op.t
                ? `「${op.t}」 ${op.count >= 1000 ? '계속' : (+op.count || 5) + (ext ? 3 : 0) + sx.n + '턴'}${ext ? ' (「' + ext + '」 +3)' : ''}`
                : '필드 초기화'
            );
          }
          break;
        }
        case 'etc': {
          const f = field(b);
          if (op.off && op.e) {
            if (+((f.etc || {})[op.e] || 0) > 0) {
              delete f.etc[op.e];
              L.push(`「${op.e}」 철거`);
            } else L.push(`「${op.e}」 — 전개되어 있지 않다`);
            break;
          }
          if (!op.e) {
            f.etc = {};
            L.push('필드의 상태 초기화');
          } else if (+((f.etc || {})[op.e] || 0) > 0) L.push(`「${op.e}」 — 이미 전개되어 있어 불발`);
          else {
            f.etc[op.e] = +op.count || 5;
            L.push(`「${op.e}」 ${op.count >= 1000 ? '계속' : op.count + '턴'}`);
          }
          break;
        }
        case 'clearobj': {
          const f = field(b);
          const sides = op.side === 'both' ? ['left', 'right'] : [op.side === 'enemy' ? (self.side === 'left' ? 'right' : 'left') : self.side];
          const G = OBJ_GROUP[op.what || 'hazard'] || [];
          for (const sd of sides) {
            const o = (f.objects[sd] = f.objects[sd] || {});
            const gone = Object.keys(o).filter(
              k =>
                +o[k] > 0 &&
                (op.what === 'all' ||
                  (op.what === 'name' ? (op.names || []).some(x => x.replace(/\s/g, '') === k.replace(/\s/g, '')) : G.includes(k)))
            );
            for (const k of gone) delete o[k];
            L.push(
              `${sd === 'left' ? '좌측' : '우측'} ${gone.length ? '「' + gone.join('」「') + '」 철거' : (op.what === 'name' ? '「' + (op.names || []).join('」「') + '」' : { hazard: '설치기', wall: '장벽', all: '설치물' }[op.what || 'hazard'] || '설치물') + ' 없음'}`
            );
          }
          break;
        }
        case 'object': {
          const f = field(b);
          const side = op.side === 'enemy' ? (self.side === 'left' ? 'right' : 'left') : self.side;
          f.objects[side] = f.objects[side] || {};
          const cur = +f.objects[side][op.o] || 0;
          if (op.o === '압정뿌리기' || op.o === '독압정') {
            const mx = op.o === '압정뿌리기' ? 3 : 2;
            f.objects[side][op.o] = Math.min(mx, cur + 1);
            L.push(`${side === 'left' ? '좌측' : '우측'} 「${op.o}」 ${f.objects[side][op.o]}겹`);
          } else {
            const ext = +op.count < 1000 && side === self.side ? itemExt(self, op.o) : '';
            const sx =
              +op.count < 1000 && side === self.side
                ? ['리플렉터', '빛의장막', '오로라베일'].includes(op.o)
                  ? jinFix(self, name, ctx, op.o, spExt(self, op.o))
                  : spExt(self, op.o)
                : { n: 0, by: [] };
            f.objects[side][op.o] = (+op.count || 5) + (ext ? 3 : 0) + sx.n;
            if (sx.n) L.push(`「${sx.by.join('」「')}」 「${op.o}」 지속 +${sx.n}턴`);
            L.push(
              `${side === 'left' ? '좌측' : '우측'} 「${op.o}」 ${op.count >= 1000 ? '계속' : (+op.count || 5) + (ext ? 3 : 0) + sx.n + '턴'}${ext ? ' (「' + ext + '」 +3)' : ''}`
            );
          }
          break;
        }
        case 'type': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            if (op.mode === 'reset') {
              typesBack(m);
              L.push(`${m.name} 타입 원래대로`);
              continue;
            }
            {
              const pr = m.id !== self.id && spOf(m, 'protect').find(e => (e.what || []).includes('type'));
              if (pr) {
                L.push(`${m.name} 「${pr.name}」 — 타입이 바뀌지 않는다`);
                continue;
              }
            }
            /* 11-08 망령 「일단 다 해」 51-2 ①: 타입가드 = 「보호 타입」 — 자신 이외로는 타입이 바뀌지 않는다 */ if (
              m.teraActive &&
              m.teraEn &&
              m.teraEn !== '-'
            ) {
              L.push(`${m.name} 「테라스탈」 상태라 타입이 바뀌지 않는다`);
              continue;
            }
            /* 11-02 망령 (상태 「테라스탈」: 다른 효과로 타입이 바뀌지 않는다) */ typesKeep(m, op.turns);
            const before = m.types.slice();
            const byWas = m.typesBy;
            m.typesOrig = m.typesOrig || m.types.slice();
            m.typesBy = name;
            const add = (op.types || []).map(t => KO_TYPE[t] || t);
            if (op.mode === 'set') m.types = add;
            else if (op.mode === 'remove') {
              const left = m.types.filter(t => t !== '-' && !add.includes(t));
              if (left.length === m.types.filter(t => t !== '-').length) {
                L.push(`${m.name} 「${add.map(t => TYPE_KO[t] || t).join('/')}」 타입이 없다`);
                continue;
              }
              m.types = left.length ? left : ['Normal'];
            } else m.types = [...new Set([...m.types.filter(t => t !== '-'), ...add])];
            const KEPT = [];
            for (const e of spOf(m, 'keeptype'))
              for (const ty of e.types || [])
                if ((m.typesOrig || []).includes(ty) && !m.types.includes(ty)) {
                  m.types = [...m.types.filter(t => t !== '-'), ty];
                  KEPT.push(`「${e.name}」 — 「${TYPE_KO[ty] || ty}」 타입은 유지`);
                }
            /* 11-11 망령 「익스펜션 : 고스트 자동화」: 타입유지 — 바뀌어도 그 타입은 남는다 */ m.typesKo = m.types.map(t => TYPE_KO[t] || t);
            /* 11-06 감우: 한글 타입도 같이 — 미사그 A-1 판정이 옛 typesKo 를 보고 「아직 지정 타입」으로 읽던 것 */ if (op.turns > 0)
              m.typeUntil = (+b.turn || 0) + op.turns - 1;
            else delete m.typeUntil;
            typesMark(m, op, name, before, byWas);
            L.push(
              `${m.name} 타입 ${op.mode === 'set' ? '→' : op.mode === 'remove' ? '−' : '+'} ${add.map(t => TYPE_KO[t] || t).join('/')}${op.mode === 'remove' ? ' (남은 타입 ' + m.types.map(t => TYPE_KO[t] || t).join('/') + ')' : ''}${op.turns > 0 ? ' (' + op.turns + '턴)' : ''}`
            );
            if (KEPT.length) L.push(...KEPT.map(x => m.name + ' ' + x));
          }
          break;
        }
        case 'item': {
          const I = window.OM_ITEMS;
          if (!I || !I.itemOp) {
            L.push(
              `소지품 ${{ rob: '파괴(약탈)', break: '파괴', breakall: '모두 파괴', steal: '강탈', give: '건네주기', swap: '맞바꾸기', set: '지정 ' + (op.name || ''), add: '추가 ' + (op.name || '') }[op.mode] || ''} — 배틀 웹툴에서 처리`
            );
            break;
          }
          const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
          const r = I.itemOp(b, self, ts, op, name);
          L.push(...(r.length ? r : [`『${name}』 소지품 — 바뀐 것 없음`]));
          break;
        }
        /* 11-23 14:21 망령 「【보급】/「HP : 1/2」 이하가 되었을 때 「특성 : 오기」가 발동한다 — 자동으로」: 구문 「특성발동 X [대상]」 = 그 특성의 구문(시트 구문 → 레디메이드)을 대상에게 그대로 건다. 구문이 없는 특성은 손으로 하라고 알린다 */
        case 'traitfire': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const a = (ctx._tf || 0) < 3 ? autoOf(m, 'trait', op.tn) : null;
            if (!a || !a.ops || !a.ops.length || a.manual) {
              L.push(`${m.name} 「특성 : ${op.tn}」 발동 — 자동 구문이 없어 효과를 손으로 적용`);
              continue;
            }
            L.push(`${m.name} 「특성 : ${op.tn}」 발동`);
            /* 12-06 망령 (약사여래 전용 「「특성 : 대접」으로 회복한 아군 …」): 특성발동으로 돈 특성도 「특성이 발동했을 때」 계기를 남긴다 (웹툴 trWatch) */
            m.trFire = { n: op.tn, k: Date.now() };
            const r = await run(a.ops, Object.assign({}, ctx, { self: m, name: op.tn, src: 'trait', _tf: (ctx._tf || 0) + 1, _pkKeep: 1, stack: 0 }));
            L.push(...((r && r.lines) || []));
          }
          break;
        }
        case 'trait': {
          if (op.whl) {
            const ts = await targets(b, self, op.tgt || 'self', ctx);
            for (const m of ts) {
              const F = fx(m);
              F.whiles = (F.whiles || []).filter(e => e.key !== 't:' + name);
              F.whiles.push({ key: 't:' + name, kind: 'trait', to: op.tn, c: op.wc || {}, name });
              const r = whileOne(b, m);
              L.push(
                ...(r.length ? r : [`${m.name} 「${name}」 — 조건(${condStr(op.wc || {}).trim()})이 맞는 동안 특성 「${op.tn}」 (지금은 아님)`])
              );
            }
            break;
          }
          const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
          for (const m of ts) {
            if (op.mode === 'reset') {
              resetAb(m);
              delete m.abUntil;
              L.push(`${m.name} 특성 원래대로`);
              continue;
            }
            {
              const pr = m.id !== self.id && spOf(m, 'protect').find(e => (e.what || ['trait']).includes('trait'));
              if (pr) {
                L.push(`${m.name} 「${pr.name}」 — 특성이 바뀌지 않는다`);
                continue;
              }
            }
            setAb(m, op.tn, name);
            if (op.turns > 0) m.abUntil = (+b.turn || 0) + op.turns - 1;
            else delete m.abUntil;
            L.push(`${m.name} 특성 → 「${op.tn}」${op.turns > 0 ? ' (' + op.turns + '턴)' : ''}`);
          }
          break;
        }
        case 'abswap': {
          const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
          for (const t of ts) if (t && t.id !== self.id) L.push(...abSwap(self, t, name));
          break;
        }
        case 'abcopy': {
          const t = (await targets(b, self, op.tgt || 'ally1', ctx)).find(x => x && x.id !== self.id);
          const tn = t && String(t.ability || '');
          if (!tn || tn === String(self.ability || '')) {
            L.push(`${self.name} 「${name}」 — 따라 할 특성이 없다`);
            break;
          }
          setAb(self, tn, name);
          L.push(`${self.name} 특성 → 「${tn}」 (${t.name}의 특성을 따라 함)`);
          break;
        }
        case 'future': {
          const en = stEn(op.state) || 'FutureSight';
          const mv = op.mv || stKo(en);
          const md = (DB().moves || {})[mv] || {};
          const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
          const ak =
            (/공격/.test(String(md.atk || '')) && !/특공/.test(String(md.atk || ''))) || /「공격」/.test(((stDB()[en] || {}).desc || [])[0] || '')
              ? 'attack'
              : 'specialattack';
          const sk = futureStat(self, mv, md, ak);
          const SI = { attack: 1, defense: 2, specialattack: 3, specialdefense: 4, speed: 5 };
          for (const m of ts) {
            const st = m.states || {};
            const had = FUTURE.find(k => st[k]);
            if (had) {
              L.push(`${m.name} 이미 「${stKo(had)}」 예고가 걸려 있어 「${mv}」 실패`);
              continue;
            }
            setState(m, en, 2, true, self, name);
            m.futRsv = {
              st: en,
              mv,
              by: self.name,
              byId: self.id,
              area: self.side + '_' + self.entry,
              A: +((self.stats || [])[SI[sk]] || 0),
              akey: ak,
              lv: +self.lv || 50,
              pw: +op.pow || +md.pow || 120,
              cat: ak === 'attack' ? '물리' : '특수',
              typeEn: md.typeEn || '',
              atkTypes: typesOf(self),
              turn: +b.turn || 0
            };
            L.push(`${m.name} 「${mv}」 예고 — 다음 턴 종료 때 ${self.name}의 ${STAT_KO[sk] || sk} ${m.futRsv.A}로 덮친다 (교대하면 사라짐)`);
          }
          break;
        }
        case 'transform': {
          if (op.mode === 'reset') {
            L.push(untransform(self) || `${self.name} 변신 상태가 아니다`);
            break;
          }
          const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
          const t = ts[0];
          if (!t || t.id === self.id) {
            L.push('변신할 대상이 없다');
            break;
          }
          if (self.xform) {
            L.push(`${self.name} 이미 변신해 있다`);
            break;
          }
          if (t.xform) {
            L.push(`${t.name}은(는) 변신한 포켓몬이라 변신할 수 없다`);
            break;
          }
          const keep = JSON.parse(
            JSON.stringify({
              types: self.types || [],
              ability: self.ability || '',
              abilityEff: self.abilityEff || '',
              stats: self.stats || [],
              rank: self.rank || {},
              moves: self.moves || [],
              image: self.image || ''
            })
          );
          self.xform = Object.assign(keep, { by: t.name, name });
          if (self.ability) removeByName(self, self.ability);
          self.types = [...(t.types || [])];
          self.ability = t.ability || '';
          self.abilityEff = t.abilityEff || '';
          self.stats = [(self.stats || [])[0]].concat((t.stats || []).slice(1));
          self.rank = JSON.parse(JSON.stringify(t.rank || {}));
          self.moves = JSON.parse(JSON.stringify(t.moves || []));
          if (!op.keepImg && t.image) self.image = t.image;
          L.push(`${self.name}은(는) ${t.name}(으)로 변신했다! 타입·특성·능력치(HP 빼고)·랭크·기술을 따라 했다`);
          break;
        }
        case 'noind': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key0 = name + ' ← ' + self.name;
            const key =
              key0 +
              (op.kind && op.kind !== 'recoil' && op.kind !== '' ? ' (' + op.kind + ')' : '') +
              (hasCond(op) ? ' [' + condStr(op).trim() + ']' : '');
            /* 11-09 감우: 한 효과에 비례무시 줄이 여럿이면(반동 · 반동빈사) 서로 덮지 않게 */ if (op.mode === 'off') {
              F.noind = F.noind.filter(e => !(e.key === key0 || String(e.key || '').startsWith(key0 + ' ')));
            } else if (op.mode === 'clear') {
              F.noind = F.noind.filter(e => e.kind !== (op.kind || ''));
            } else {
              F.noind = F.noind.filter(e => e.key !== key);
              F.noind.push(
                Object.assign(
                  { key, name, kind: op.kind || '', until: op.turns > 0 ? (+b.turn || 0) + op.turns - 1 : -1 },
                  condCopy(op),
                  op.uses > 0 ? { uses: +op.uses } : {},
                  op.heal ? { heal: 1 } : {},
                  op.pc ? { pc: +op.pc, pcl: op.pcl || '' } : {}
                )
              );
            }
            L.push(
              `${m.name} ${op.mode === 'on' ? '' : '해제 — '}${NOIND_KO[op.kind || '']}${op.heal ? ' (비례 회복도 반감)' : ''}${op.mode === 'on' && hasCond(op) ? ' (' + condStr(op).trim() + (op.types && op.types.length ? ' 타입:' + op.types.map(t => TYPE_KO[t] || t).join(',') : '') + ')' : ''}${op.uses > 0 ? ' · ' + op.uses + '회' : ''}${op.pc ? ' · ' + (op.pcl || op.pc + '%') + ' 판정마다' : ''}`
            );
          }
          break;
        }
        case 'prio': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key = name + ' ← ' + self.name;
            if (op.mode === 'off') {
              F.prio = F.prio.filter(e => e.key !== key);
            } else {
              const po = STK > 1 && F.prio.find(e => e.key === key);
              const pn = po ? Math.min(STK, (+po.stack || 1) + 1) : 1;
              F.prio = F.prio.filter(e => e.key !== key);
              F.prio.push(
                Object.assign(
                  {
                    key,
                    name,
                    stack: STK > 1 ? pn : undefined,
                    v: (+op.v || 0) * (STK > 1 && (op.mode || 'add') === 'add' ? pn : 1),
                    mode: op.mode || 'add',
                    cat: op.cat || 'all',
                    type: op.type || '',
                    tag: op.tag || '',
                    turn: op.dur === 'turn' ? +b.turn || 0 : -1
                  },
                  condCopy(op),
                  op.pc ? { pc: +op.pc, pcl: op.pcl || '' } : {}
                )
              );
            }
            L.push(
              `${m.name} 우선도 ${op.mode === 'set' ? '= ' : op.v > 0 ? '+' : ''}${op.v} (${op.type ? (TYPE_KO[op.type] || op.type) + ' 타입 ' : ''}${op.cat && op.cat !== 'all' ? op.cat + ' ' : ''}${op.tag ? '「' + op.tag + '」 ' : ''}기술${op.dur === 'turn' ? ' · 이번 턴' : ''})`
            );
          }
          break;
        }
        case 'immune': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key = name + ' ← ' + self.name;
            F.immune = F.immune.filter(e => e.key !== key);
            if (op.mode !== 'off')
              F.immune.push(
                Object.assign(
                  { key, name, states: op.states || [] },
                  condCopy(op),
                  op.byfoe ? { byfoe: 1 } : {},
                  op.turns > 0 ? { until: (+b.turn || 0) + op.turns - 1 } : {}
                )
              );
            L.push(
              `${m.name} 「${(op.states || []).map(s => (s === 'abnormal' ? '상태 이상' : s === 'volatile' ? '상태 변화' : stKo(s))).join('」「')}」 면역${op.byfoe ? ' (상대에 의해)' : ''}${condStr(op)}${op.mode === 'off' ? ' 해제' : ''}`
            );
          }
          break;
        }
        case 'nodrop': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key = name + ' ← ' + self.name;
            F.nodrop = F.nodrop.filter(e => e.key !== key);
            if (op.mode !== 'off')
              F.nodrop.push(
                Object.assign(
                  { key, name, st: op.st || '', until: op.turns > 0 ? (+b.turn || 0) + op.turns - 1 : -1, ytype: op.ytype || '', ro: op.ro || [] },
                  op.mod ? { mod: 1 } : {},
                  op.ncs ? { ncs: op.ncs } : {},
                  op.ndg ? { ndg: 1 } : {},
                  op.nft ? { nft: op.nft } : {}
                )
              );
            L.push(`${m.name} ${op.st ? STAT_KO[op.st] + ' ' : '능력 '}${op.mod ? '감소 · 저하' : '감소'} 무시${op.mode === 'off' ? ' 해제' : ''}`);
          }
          break;
        }
        case 'ignoreup':
          if (hasCond(op) || op.pc) {
            const F = fx(self);
            F.iuL = F.iuL || [];
            const key = name + ' ← ' + self.name + '|' + (op.dir || 'atk') + '|' + (op.scope || 'both');
            F.iuL = F.iuL.filter(e => e.key !== key && !(op.on === 0 && e.name === name));
            if (op.on) {
              F.iuL.push(
                Object.assign(
                  { key, name, dir: op.dir || 'atk', scope: op.scope || 'both', ro: op.ro || [] },
                  op.all ? { all: 1 } : op.dn ? { dn: 1 } : {},
                  op.lv ? { lv: op.lv } : {},
                  condCopy(op),
                  op.pc ? { pc: +op.pc, pcl: op.pcl || '' } : {}
                )
              );
            }
            L.push(
              `${self.name} ${(op.dir || 'atk') === 'both' ? '주고받을 때 상대의' : op.dir === 'recv' ? '받을 때 상대의' : '공격할 때 상대의'} ${scopeKo(op.scope)} ${iuLabel(op)}${op.on ? ' (' + (condStr(op).trim() + (op.types && op.types.length ? ' 타입:' + op.types.map(t => TYPE_KO[t] || t).join(',') : '') + (op.pc ? ' ' + (op.pcl || op.pc + '%') + ' 판정마다' : '')).trim() + ')' : ' 해제'}`
            );
            break;
          }
          {
            const F = fx(self);
            const pv = F.ignoreUp;
            let dir = op.dir || 'atk',
              scope = op.scope || 'both';
            /* 같은 효과의 두 번째 줄(받음 + 공격시)은 덮어쓰지 않고 합친다 */ if (op.on && pv && pv.name === name && pv.dir !== dir) {
              dir = 'both';
              scope = scope === 'both' || pv.scope === 'both' ? 'both' : [...new Set((pv.scope + ',' + scope).split(','))].join(',');
            }
            const dn = op.dn || (pv && pv.name === name && pv.dn);
            const nu = op.on
              ? Object.assign(
                  { dir, scope, ro: op.ro || [], name },
                  op.all || (pv && pv.name === name && pv.all) ? { all: 1 } : dn ? { dn: 1 } : {},
                  op.lv ? { lv: op.lv } : pv && pv.name === name && pv.lv ? { lv: pv.lv } : {}
                )
              : null;
            F.ignoreUp = nu;
            L.push(
              `${self.name} ${dir === 'both' ? '주고받을 때 상대의' : dir === 'recv' ? '받을 때 상대의' : '공격할 때 상대의'} ${scopeKo(op.scope)} ${iuLabel(nu || Object.assign({}, op, { dn: op.dn, all: op.all }))}${op.on ? '' : ' 해제'}`
            );
            break;
          }
        case 'basechg': {
          if (op.whl) {
            const ts = await targets(b, self, op.tgt || 'self', ctx);
            for (const m of ts) {
              if (!Array.isArray(m.base)) {
                L.push(`${m.name} 종족치 정보가 없어 바꾸지 못했다`);
                continue;
              }
              const F = fx(m);
              F.whiles = (F.whiles || []).filter(e => e.key !== 'b:' + name);
              F.whiles.push({ key: 'b:' + name, kind: 'base', ch: op.ch || [], c: op.wc || {}, name });
              const r = whileOne(b, m);
              L.push(...(r.length ? r : [`${m.name} 「${name}」 — 조건(${condStr(op.wc || {}).trim()})이 맞는 동안 종족치 변경 (지금은 아님)`]));
            }
            break;
          }
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            if (!Array.isArray(m.base)) {
              L.push(`${m.name} 종족치 정보가 없어 바꾸지 못했다`);
              continue;
            }
            const F = fx(m);
            const key = name + ' ← ' + self.name;
            const cur = m.base.slice();
            const v = {};
            const parts = [];
            if (op.copy) {
              /* 복사:상대최고 — 필드 위 상대 전체의 HP 를 뺀 다섯 종족치 중 가장 높은 것을 같은 능력으로 (트랜스) */ const foes = Object.values(
                b.mons || {}
              ).filter(x => x && x.entry && x.hp && x.hp.cur > 0 && teamOf(b, x) !== teamOf(b, m) && Array.isArray(x.base));
              let best = null;
              for (const x of foes)
                for (let i = 1; i <= 5; i++) {
                  const val = +x.base[i] || 0;
                  if (!best || val > best.val) best = { i, val, who: x.name };
                }
              if (best) {
                v[best.i] = best.val;
                parts.push(`${BR_SK[best.i]} ${gradeV(cur[best.i])}→${gradeV(best.val)} (${best.who})`);
              } else parts.push('복사할 상대가 없다');
            }
            for (const c of op.ch || []) {
              let val;
              if (c.m === 'val') val = c.n;
              else if (c.m === 'rank') val = RANK_LO[RANKL[c.v]];
              else val = gradeStepV(+(v[c.s] != null ? v[c.s] : cur[c.s]), c.n);
              v[c.s] = Math.max(1, val);
              parts.push(`${BR_SK[c.s]} ${gradeV(cur[c.s])}→${gradeV(v[c.s])}`);
            }
            if (!Object.keys(v).length) {
              L.push(`${m.name} 「${name}」 ${parts.join(' · ') || '바꿀 종족치 없음'}`);
              continue;
            }
            F.bases = F.bases.filter(e => e.key !== key);
            F.bases.push({ key, name, v, ch: op.copy ? [] : op.ch || [], until: op.turns > 0 ? (+b.turn || 0) + op.turns - 1 : -1 });
            const hp0 = m.hp ? m.hp.max : 0;
            baseSync(m);
            L.push(
              `${m.name} 「${name}」 종족치 ${parts.join(' · ')}${m.hp && m.hp.max !== hp0 ? ' · 최대 HP ' + hp0 + '→' + m.hp.max : ''}${op.turns > 0 ? ' (' + op.turns + '턴)' : ''}`
            );
          }
          break;
        }
        case 'potoff': {
          const F = fx(self);
          const nm = String(name)
            .replace(/[『』]/g, '')
            .trim();
          F.whiles = (F.whiles || []).filter(e => e.key !== 'o:' + name);
          F.whiles.push({ key: 'o:' + name, kind: 'off', nm, c: op.wc || {}, name });
          const r = whileOne(b, self);
          L.push(...(r.length ? r : [`${self.name} 『${nm}』 — 조건(${condStr(op.wc || {}).trim()})이 맞는 동안 이 포텐셜 무효 (지금은 아님)`]));
          break;
        }
        case 'float': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            F.float = op.mode === 'off' ? null : { until: op.turns > 0 ? (+b.turn || 0) + op.turns - 1 : -1, name };
            L.push(`${m.name} 하늘 위${op.mode === 'off' ? ' 해제' : ''}`);
          }
          break;
        }
        case 'appoint': {
          /* 11-15 임명: 필드의 같은 편 중 역할 칸이 op.from(바닐라)인 포켓몬을 op.turns 턴 동안 op.role 로 — m.apt[역할] = 마지막 턴 · 시트에 임명용으로 넣어 둔 그 역할 포텐셜(오레마스 import apt)이 그동안 켜진다 */
          const T0 = curTurnB();
          const nm2 = x => String(x || '').replace(/『|』|\s/g, '');
          const roleOf = x => {
            const p = (x.pots || []).find(q => q && /역할/.test(String(q.kind || '')));
            return nm2(p ? p.name : x.role || '');
          };
          const ts = Object.values(b.mons || {}).filter(
            x => x && x.entry && alive(x) && teamOf(b, x) === teamOf(b, self) && roleOf(x) === nm2(op.from)
          );
          if (!ts.length) {
            L.push(`「${name}」 — 필드에 『${op.from}』인 아군이 없다`);
            break;
          }
          for (const x of ts) {
            x.apt = Object.assign({}, x.apt || {});
            x.apt[op.role] = T0 + Math.max(1, +op.turns || 1) - 1;
            L.push(`${x.name} 「${name}」 — ${op.turns}턴 동안 『${op.role}』로 임명 (턴 ${x.apt[op.role]} 까지)`);
          }
          break;
        }
        case 'rolenull': {
          /* 11-23 257b: 이 포켓몬이 필드에 있는 동안 적진의 그 역할 무효 — rnull[역할] = 이 포텐셜 이름. 지금 필드 위 상대의 그 역할 효과는 바로 뗀다 */ self.rnull =
            Object.assign({}, self.rnull || {});
          self.rnull[op.role] = name;
          /* 12-25 「정면」의 『X』 무효 (front): rnullF[역할] 을 같이 적는다 — 웹툴 roleNullBy 가 같은 에리어일 때만 무효로 본다 */
          self.rnullF = Object.assign({}, self.rnullF || {});
          if (op.front) self.rnullF[op.role] = 1;
          else delete self.rnullF[op.role];
          const q2 = x => String(x || '').replace(/『|』|\s/g, '');
          const hit = [];
          for (const x of Object.values(b.mons || {})) {
            if (!x || !x.entry || !alive(x) || teamOf(b, x) === teamOf(b, self)) continue;
            if (op.front && x.entry !== self.entry) continue;
            if (!(x.pots || []).some(q => q && !q.ph && q2(q.name) === q2(op.role))) continue;
            removeByName(x, op.role);
            x.rnOff = Object.assign({}, x.rnOff || {});
            x.rnOff[op.role] = 1;
            hit.push(x.name);
          }
          L.push(
            `${self.name} 「${name}」 — 필드 위에 있는 한 ${op.front ? '「정면」' : '적진'}의 『${op.role}』 무효` +
              (hit.length ? ` (${hit.join(' · ')})` : ' (지금 필드에 해당 없음)')
          );
          break;
        }
        case 'role': {
          const F = fx(self);
          if (op.mode === 'clear') F.roles = [];
          else if (op.mode === 'remove') F.roles = F.roles.filter(r => !(op.roles || []).includes(r));
          else F.roles = [...new Set([...F.roles, ...(op.roles || [])])];
          F.rolesBy = F.roles.length ? name : '';
          L.push(`${self.name} 역할 취급: ${F.roles.join('·') || '없음'}`);
          break;
        }
        case 'pursuit': {
          if (op.immune) {
            const ts = await targets(b, self, op.tgt || 'self', ctx);
            for (const m of ts) {
              m.flags = m.flags || {};
              m.flags.pursuitImmune = !!op.on;
              if (op.on) m.flags.pursuitImmuneBy = name;
              else delete m.flags.pursuitImmuneBy;
              L.push(`${m.name} 이번 턴 상대의 「따라가때리기」를 받지 않는다${op.on ? '' : ' — 해제'}`);
            }
            break;
          }
          self.flags = self.flags || {};
          self.flags.pursuit = !!op.on;
          if (op.on) self.flags.pursuitBy = name;
          else delete self.flags.pursuitBy;
          L.push(`${self.name} 다음 기술에 「따라가때리기」${op.on ? '' : ' 해제'}`);
          break;
        }
        /* 11-07 지마 「포텐셜로 건 효과 끄기 — 에이스가 무효화될 일이 있다」: 효과해제 [대상] [포텐셜|특성|소지품|전부|이름:X] — 그 출처가 건 fx(배율 · 위력 · 무시 · 우선도 · 역할 …)를 뗀다 */
        case 'fxoff': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          const nn = x =>
            String(x || '')
              .replace(/[『』「」]/g, '')
              .trim();
          for (const m of ts) {
            const F = fx(m);
            const have = new Set();
            for (const k of ['mods', 'noind', 'prio', 'immune', 'nodrop', 'chance', 'sp', 'mults', 'iuL', 'syncx'])
              for (const e of F[k] || []) if (e && e.name) have.add(e.name);
            if (F.ignoreUp && F.ignoreUp.name) have.add(F.ignoreUp.name);
            if (F.float && F.float.name) have.add(F.float.name);
            if (F.rolesBy) have.add(F.rolesBy);
            if (m.typesBy) have.add(m.typesBy);
            if (m.abilityBy) have.add(m.abilityBy);
            const t = (b.trainers || {})[m.tid] || {};
            const potN = new Set(
              [
                ...(m.pots || []).map(p => p && p.name),
                ...(m.excl ? [m.excl.name] : []),
                ...(m.exclX || []).map(x => x && x.name),
                ...(t.unique || []).map(u => u && u.name)
              ]
                .filter(Boolean)
                .map(nn)
            );
            const itN = new Set([m.item, ...(m.items2 || []).map(x => x && x.item)].filter(Boolean).map(nn));
            const pick = n => {
              const k = nn(n);
              if (op.name) return k === nn(op.name);
              if (op.what === 'pot') return potN.has(k);
              if (op.what === 'trait') return k === nn(m.ability);
              if (op.what === 'item') return itN.has(k);
              return true;
            };
            const gone = [];
            for (const n of have) if (pick(n) && removeByName(m, n)) gone.push(n);
            L.push(
              gone.length
                ? `${m.name} 「${gone.join('」「')}」 효과 해제`
                : `${m.name} 해제할 ${{ pot: '포텐셜', trait: '특성', item: '소지품' }[op.what] || ''} 효과 없음`
            );
          }
          break;
        }
        case 'resetstates': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const list = op.group === 'condition_abnormal' ? ABN : NEG;
            const c = [];
            for (const k of list)
              if ((m.states || {})[k]) {
                delete m.states[k];
                c.push(stKo(k));
              }
            L.push(`${m.name} ${c.length ? '「' + c.join('」「') + '」 해제' : '해제할 상태 없음'}`);
          }
          break;
        }
        case 'raid': {
          self.raid = Object.assign({}, self.raid || {}, {
            segments: +op.x || (self.raid || {}).segments || 0,
            floor: op.floor,
            cure: op.cure,
            cstat: op.cstat,
            rup: op.rup
          });
          L.push(`${self.name} 레이드 배틀 설정 (구간 ${self.raid.segments || '?'})`);
          break;
        }
        /* 11-26 망령 「3 · 기술 쪽도 막아 · 2도 병행」: 효과 · 기술로 하는 데이터 해석도 해석 차단에 막힌다 — 구문에 「강제」가 있을 때만(글에 「차단을 무시」) 뚫는다 */
        case 'dex': {
          const ts = (await targets(b, self, op.tgt || 'enemy1', ctx)).filter(m => m && teamOf(b, m) !== teamOf(b, self));
          L.push(`「${name}」 데이터 해석${ts.length ? ' → ' + ts.map(m => m.name).join(' · ') : ' — 대상 없음'}`);
          if (ts.length && window.OM_DEX_UI && ctx.viewer !== undefined) {
            const vw = fxDexViewer(self, ctx);
            const one = ts.length === 1;
            ts.forEach((tg, i) =>
              setTimeout(
                () =>
                  window.OM_DEX_UI.analyze(vw, tg.id, {
                    forced: !!op.force,
                    free: true,
                    quiet: !one,
                    via: 'fx',
                    by: name,
                    byMid: (self && self.id) || ''
                  }),
                400 + i * 250
              )
            );
          }
          break;
        }
        case 'reveal': {
          const ts = (await targets(b, self, op.tgt || 'self', ctx)).filter(m => m && teamOf(b, m) === teamOf(b, self));
          const vws = revealViewers(b, self);
          L.push(
            `「${name}」 데이터 ${op.asDex ? '해석시킴' : '공개'}${ts.length ? ' → ' + ts.map(m => m.name).join(' · ') : ' — 대상 없음'}${vws.length ? '' : ' (볼 상대 없음)'}`
          );
          if (ts.length && vws.length && window.OM_DEX_UI && ctx.viewer !== undefined)
            setTimeout(() => revealRun(ts, vws, op, name, self).catch(e => console.warn('reveal', e)), 400);
          break;
        }
        case 'suprest': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          const out = [];
          for (const m of ts) {
            if (!m) continue;
            const pt = m.potTurn || {};
            const S0 = Object.assign({}, pt._sup || {});
            let ks = Object.keys(S0).filter(k => S0[k]);
            if (op.one) ks = ks.filter(k => !/^u:/.test(k));
            if (!ks.length) {
              out.push(`${m.name} (쓴 【보급】 없음)`);
              continue;
            }
            const pickK = await restPick(m, ks, op, ctx);
            for (const k of pickK) delete S0[k];
            m.potTurn = Object.assign({}, pt);
            if (Object.keys(S0).length) m.potTurn._sup = S0;
            else delete m.potTurn._sup;
            out.push(
              `${m.name} ${pickK
                .map(
                  k =>
                    '『' +
                    String(k)
                      .replace(/^u:/, '고유 ')
                      .replace(/[『』]/g, '') +
                    '』'
                )
                .join(' ')}`
            );
          }
          L.push(`「${name}」 【보급】 회복${out.length ? ' → ' + out.join(' · ') : ' — 대상 없음'}`);
          break;
        }
        case 'talrest': {
          const T = +b.turn || 0;
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          const out = [];
          for (const m of ts) {
            if (!m) continue;
            const ks = talLocked(m, T);
            if (!ks.length) {
              out.push(`${m.name} (쓴 【탈진】 없음)`);
              continue;
            }
            const pickK = await restPick(m, ks, op, ctx);
            m.potTurn = Object.assign({}, m.potTurn || {});
            for (const k of pickK) delete m.potTurn[k];
            out.push(`${m.name} ${pickK.map(k => '『' + String(k).replace(/[『』]/g, '') + '』').join(' ')}`);
          }
          L.push(`「${name}」 【탈진】 회복${out.length ? ' → ' + out.join(' · ') : ' — 대상 없음'}`);
          break;
        }
        case 'itemdex': {
          let ts = (await targets(b, self, op.tgt || 'enemy1', ctx)).filter(m => m && teamOf(b, m) !== teamOf(b, self));
          {
            const bl = ts.filter(m => spOf(m, 'nodex').some(e => e.item));
            for (const m of bl) L.push(`${m.name} 「${spOf(m, 'nodex').find(e => e.item).name}」 — 소지품 해석 차단`);
            ts = ts.filter(m => !bl.includes(m));
          }
          L.push(`「${name}」 소지품 해석${ts.length ? ' → ' + ts.map(m => m.name).join(' · ') : ' — 대상 없음'}`);
          if (ts.length && window.OM_DEX_UI && window.OM_DEX_UI.analyzeItem && ctx.viewer !== undefined) {
            const vw = fxDexViewer(self, ctx);
            ts.forEach((tg, i) => setTimeout(() => window.OM_DEX_UI.analyzeItem(vw, tg.id, { by: name }), 400 + i * 200));
          }
          break;
        }
        case 'sp': {
          const ts = op.tgt && op.tgt !== 'self' ? await targets(b, self, op.tgt, ctx) : [self];
          for (const m of ts) {
            const F = fx(m);
            const key = name + '|' + op.sp + '|' + (op.mv || op.to || (op.types || []).join('') || '');
            F.sp = F.sp.filter(e => e.key !== key);
            const e = Object.assign({}, op, { key, name });
            delete e.k;
            delete e.tgt;
            if (op.thisTurn) e.until = +b.turn || 0;
            F.sp.push(e);
            L.push(`${m.name} 「${name}」 ${spDesc(e)}`);
          }
          break;
        }
        case 'stance': {
          const ts = op.tgt && op.tgt !== 'self' ? await targets(b, self, op.tgt, ctx) : [self];
          for (const m of ts) {
            if (op.name) {
              m.stance = op.name;
              L.push(`${m.name} 「${op.name}」가 되었다`);
            } else {
              delete m.stance;
              L.push(`${m.name} 자세를 풀었다`);
            }
          }
          break;
        }
        case 'countdown': {
          L.push(...countdown(b, Math.max(1, +op.n || 1), self, name));
          break;
        }
        case 'forceswitch': {
          const ts = await targets(b, self, op.tgt || 'enemy1', ctx);
          if (!ts.length) {
            L.push(`「${name}」 강제 교대할 대상이 없다`);
            break;
          }
          for (const t of ts) {
            if (ctx.forceSwitch) {
              const r = await ctx.forceSwitch(t, name);
              if (r) L.push(r);
            } else L.push(`${t.name} 「${name}」 강제 교대 — 「퇴장(특수) → 강제 교대」로`);
          }
          break;
        }
        case 'areamove': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            if (ctx.areaMove) {
              const r = await ctx.areaMove(m, name);
              if (r) L.push(r);
            } else L.push(`${m.name} 「${name}」 에리어 이동 — 에리어 교대로`);
          }
          break;
        }
        case 'form': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            if (ctx.formTo) {
              const r = await ctx.formTo(m, op.name, name);
              if (r) L.push(r);
            } else L.push(`${m.name} 「${name}」 폼체인지${op.name ? ' → ' + op.name : ''} — 폼 체인지 창에서`);
          }
          break;
        }
        case 'revive': {
          const ts = await targets(b, self, op.tgt || 'deadally', ctx);
          if (!ts.length) L.push(`「${name}」 빈사인 아군이 없다`);
          const full = op.v === 'full' || reviveFull(self, name);
          for (const m of ts) {
            const mx = +m.hp.max || 0;
            const fr = String(op.v || '1/2').split('/');
            m.hp.cur = full ? mx : Math.max(1, Math.floor((mx * +fr[0]) / (+fr[1] || 1)));
            L.push(`${m.name} 「${name}」로 부활 — HP ${m.hp.cur}/${mx}${full && op.v !== 'full' ? ` (${reviveFull(self, name)})` : ''}`);
          }
          break;
        }
        case 'stage': {
          if (stageUp(op.name)) {
            stageMiss = true;
            L.push(`「${name}」 《${stageName(op.name)}》 — 이미 전개되어 있어 불발`);
            break;
          }
          if (ctx.stageOpen) {
            const r = await ctx.stageOpen(self, op.name, +op.turns || 0, name);
            if (r) L.push(r);
          } else L.push(`「${name}」 《${op.name}》 전개${op.turns ? ' ' + op.turns + '턴' : ''} — 필드 전개에서`);
          break;
        }
        case 'itemuse': {
          const many = !!op.tgt;
          for (const m of many ? await targets(b, self, op.tgt, ctx) : [self]) {
            const line = spendItem(m, op.name, name, many);
            if (line) L.push(line);
          }
          break;
        }
        case 'nocharge': {
          const T = curTurnB();
          const key = name + '|' + (op.mv || []).join(',');
          self.noCharge = (Array.isArray(self.noCharge) ? self.noCharge : []).filter(e => e && e.key !== key && (!e.t || +e.t >= T));
          self.noCharge.push({ key, by: name, mv: (op.mv || []).slice(), t: op.turn ? T : 0 });
          L.push(
            `${self.name} 「${name}」 ${(op.mv || []).length ? '「' + op.mv.join('」「') + '」의' : '기술의'} 「차지」를 생략한다${op.turn ? ' (이번 턴)' : ''}`
          );
          break;
        }
        case 'freeswitch': {
          const ts = op.tgt && op.tgt !== 'self' ? await targets(b, self, op.tgt, ctx) : [self];
          if (!ts.length) {
            L.push('임의 교대 — 맞는 대상이 없다');
            break;
          }
          for (const t of ts) {
            if (ctx.freeSwitch) {
              const r = await ctx.freeSwitch(t, name);
              if (r) L.push(r);
            } else L.push(`${t.name} 임의 교대할 수 있다 — 교대 창에서`);
          }
          break;
        }
        case 'usemove': {
          if (op.tgt && op.tgt !== 'self') {
            const ts = await targets(b, self, op.tgt, ctx);
            if (!ts.length) {
              L.push(`기술 「${op.mv}」 — 맞는 대상이 없다`);
              break;
            }
            for (const t of ts) {
              L.push(`${t.name} 기술 「${op.mv}」를 내보낸다 (추가 공격)`);
              if (ctx.useMove) ctx.useMove(t, op.mv, name, { top: op.top || [] });
            }
            break;
          }
          L.push(
            `${self.name} 기술 「${op.mv}」를 내보낸다` +
              (op.top && op.top.length ? ` (이때 「${op.top.map(k => STAT_KO[k] || k).join('·')}」 가장 높은 종족치와 같은 랭크)` : '')
          );
          if (ctx.useMove) ctx.useMove(self, op.mv, name, { top: op.top || [] });
          break;
        }
        case 'statadd':
          if (!SHEET_ONLY) break;
          L.push(
            `${self.name} 실수치 ${op.stats.join('·')} ${op.copy ? '= ' + op.copy : (op.n > 0 ? '+' : '') + op.n} (제작기 시트의 실수치에 이미 들어가 있다)`
          );
          break;
        case 'statset': {
          const SI = { 공격: 1, 방어: 2, 특공: 3, 특방: 4, 스피드: 5 };
          const ix = op.stats.map(k => SI[k]).filter(i => i != null);
          const keep = m => {
            if (!Array.isArray(m.stats)) return false;
            if (!m.statsOrig) m.statsOrig = m.stats.slice();
            return true;
          };
          const nm = i => ['HP', '공격', '방어', '특공', '특방', '스피드'][i];
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          if (op.mode === 'swap' || op.mode === 'avg') {
            for (const m of ts) {
              if (m.id === self.id || !keep(m) || !keep(self)) continue;
              const ch = [];
              for (const i of ix) {
                const a = +self.stats[i] || 0,
                  c = +m.stats[i] || 0;
                if (op.mode === 'swap') {
                  self.stats[i] = c;
                  m.stats[i] = a;
                } else {
                  const v = Math.floor((a + c) / 2);
                  self.stats[i] = v;
                  m.stats[i] = v;
                }
                ch.push(`${nm(i)} ${self.name} ${a}→${self.stats[i]} · ${m.name} ${c}→${m.stats[i]}`);
              }
              L.push(`실수치 ${op.mode === 'swap' ? '교환' : '평균'} — ${ch.join(' / ')} (교대하면 원래대로)`);
            }
            break;
          }
          for (const m of ts) {
            if (!keep(m)) continue;
            if (op.mode === 'flip') {
              const [i, j] = ix;
              const a = +m.stats[i] || 0,
                c = +m.stats[j] || 0;
              m.stats[i] = c;
              m.stats[j] = a;
              L.push(`${m.name} 실수치 ${nm(i)} ↔ ${nm(j)} (${a} ↔ ${c}) · 교대하면 원래대로`);
              continue;
            }
            if (op.mode === 'copy') {
              const j = SI[op.from];
              if (j == null) continue;
              const ch = [];
              for (const i of ix) {
                if (i === j) continue;
                const a = +m.stats[i] || 0;
                m.stats[i] = +m.stats[j] || a;
                ch.push(`${nm(i)} ${a}→${m.stats[i]}`);
              }
              L.push(`${m.name} 실수치 ${ch.join(' · ')} (= ${op.from} · 교대하면 원래대로)`);
              continue;
            }
            const ch = [];
            for (const i of ix) {
              const a = +m.stats[i] || 0;
              const v = op.mode === 'set' ? +op.n : op.mode === 'mul' ? Math.floor(a * (+op.n || 1)) : a + (+op.n || 0);
              m.stats[i] = Math.max(1, Math.round(v));
              ch.push(`${nm(i)} ${a}→${m.stats[i]}`);
            }
            L.push(`${m.name} 실수치 ${ch.join(' · ')} (교대하면 원래대로)`);
          }
          break;
        }
        case 'baseup':
          if (!SHEET_ONLY) break;
          L.push(
            `${self.name} 종족치 ${op.stats.join('·')} ${op.top ? '가장 높은 종족치와 같은 랭크' : op.max ? '범위 최대' : (op.n > 0 ? '+' : '') + op.n + '랭크'} (제작기 시트의 종족치 · 실수치에 이미 들어가 있다)`
          );
          break;
        case 'stmod':
          L.push(`${self.name} 「${stKo(op.st)}」 사양 ${op.n}/${op.d} (시트에 적힌 값 — 턴 종료 때 자동으로 읽는다)`);
          break;
        case 'stcount': {
          /* 상태 턴 조정 (10-23 망령): 걸려 있는 상태의 남은 턴을 늘리거나 줄인다 (계속되는 상태 · 0 이하가 되면 풀린다) */ const ts = await targets(
            b,
            self,
            op.tgt || 'self',
            ctx
          );
          for (const m of ts) {
            const st = m.states || {};
            const keys =
              op.st === 'all'
                ? Object.keys(st).filter(k => st[k])
                : op.st === 'neg'
                  ? Object.keys(st).filter(k => st[k] && NEG.includes(k))
                  : stWide([op.st]).filter(k => st[k]);
            const out = [];
            for (const k of keys) {
              const v = +st[k];
              if (!(v > 0 && v < 1000)) continue;
              const nv = op.mode === 'set' ? +op.v : v + (+op.v || 0);
              if (nv <= 0) {
                delete st[k];
                out.push(`「${stKo(k)}」 해제`);
              } else {
                st[k] = Math.min(999, nv);
                out.push(`「${stKo(k)}」 ${v}→${st[k]}턴`);
              }
            }
            L.push(`${m.name} ${out.join(' · ') || '조정할 상태가 없다'}`);
          }
          break;
        }
        case 'chance': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key = name + ' ← ' + self.name;
            F.chance = F.chance.filter(e => e.key !== key);
            if (op.mode === 'off') {
              L.push(`${m.name} 「${name}」 확률 보정 해제`);
              continue;
            }
            F.chance.push({
              key,
              name,
              v: +op.v || 0,
              sure: op.sure ? 1 : 0,
              uses: op.uses > 0 ? +op.uses : -1,
              until: op.turns > 0 ? (+b.turn || 0) + op.turns - 1 : -1
            });
            L.push(
              `${m.name} 「${name}」 ${op.sure ? '확률 효과가 반드시 발동' : '발동 확률 ' + (op.v > 0 ? '+' : '') + op.v + '%p'}${op.uses > 0 ? ' · ' + op.uses + '회' : ''}${op.turns > 0 ? ' · ' + op.turns + '턴' : ''}`
            );
          }
          break;
        }
        case 'next': {
          const ts = await targets(b, self, op.tgt || 'self', ctx);
          for (const m of ts) {
            const F = fx(m);
            const key = name + ' ← ' + self.name + ' (다음 기술)';
            F.mods = F.mods.filter(e => e.key !== key);
            F.prio = F.prio.filter(e => e.key !== key);
            const e = {
              key,
              name,
              kind: 'boost',
              v: +op.pw || 1,
              types: [],
              cat: 'all',
              eff: 'all',
              rng: 'all',
              uses: 1,
              turn: -1,
              until: -1,
              ro: [],
              st: '',
              tg: [],
              sb: '',
              pmin: 0,
              pmax: 0,
              cg: 0,
              cr: +op.cr || 0,
              cx: op.cx || '',
              eg: '',
              src: self.name,
              next: 1,
              sure: op.sure ? 1 : 0,
              uturn: op.uturn ? 1 : 0
            };
            if (op.nmv && op.nmv.length) e.nmv = op.nmv.slice();
            if (op.nsk) e.nsk = 1;
            if (op.non) {
              const on = (await targets(b, self, op.non, ctx))[0];
              if (on) {
                e.ntg = on.id;
                e.ntgN = on.name;
              }
            }
            if (op.pp) e.pp = 1;
            if (op.pb) e.pb = 1;
            if (op.bc) e.bc = 1;
            if (op.hoi) e.hoi = 1;
            if (op.hot) e.hot = 1;
            if (op.hoa) e.hoa = 1;
            /* 11-26: 다음기술의 방어관통 · 방어해제 · 분류최대 · 방호무시가 예전엔 mod 로 옮겨지지 않았다 */ F.mods.push(e);
            if (op.prio) F.prio.push({ key, name, v: +op.prio, mode: 'add', cat: 'all', type: '', tag: '', turn: -1, next: 1 });
            if (op.pursuit) {
              m.flags = m.flags || {};
              m.flags.pursuit = true;
              m.flags.pursuitBy = name;
            }
            L.push(`${m.name} 다음 기술에 ${nextDesc(Object.assign({}, op, { ntgN: e.ntgN }))}`);
          }
          break;
        }
        case 'xact':
          L.push(`${self.name} — 가장 마지막에 「${op.mv || (op.ty + ' ' + (op.cat || '') + ' 기술').trim()}」 추가 행동`);
          break; /* 순서에 넣는 것은 웹툴 battle_ui addXact */
        default:
          L.push(`(모르는 명령 ${op.k})`);
      }
    }
  }
  function nextTxt(e, m) {
    const pr = m && m.fx ? (m.fx.prio || []).find(x => x.next && x.key === e.key) : null;
    return nextDesc({
      pp: e.pp,
      pb: e.pb,
      bc: e.bc,
      hoi: e.hoi,
      hot: e.hot,
      hoa: e.hoa,
      sure: e.sure,
      uturn: e.uturn,
      cr: e.cr,
      cx: e.cx,
      pw: e.v,
      prio: pr ? pr.v : 0,
      pursuit: m && m.flags && m.flags.pursuit && m.flags.pursuitBy === e.name
    });
  }
  function nextDesc(op) {
    const p = [];
    if (op.sure) p.push('필중');
    if (op.uturn) p.push('유턴(쓴 뒤 교대)');
    if (op.pursuit) p.push('추격');
    if (op.prio) p.push('우선도 ' + (op.prio > 0 ? '+' : '') + op.prio);
    if (op.cr) p.push('급소 +' + op.cr);
    if (op.cx === 'sure') p.push('확정 급소');
    if (op.pw && +op.pw !== 1) p.push('위력 ×' + op.pw);
    if (op.pb) p.push('「방어」 해제');
    else if (op.pp) p.push('「방어」 관통');
    if (op.bc) p.push('분류 최대');
    if (op.hoi) p.push('포켓몬 【방호】 무시');
    if (op.hot) p.push('트레이너 【방호】 무시');
    if (op.hoa) p.push('특성 【방호】 무시');
    const f = nextFilterTxt(op);
    return (p.join(' · ') || '(없음)') + (f ? ' — ' + f : '');
  }
  /* 12-10 망령 (애니 오클리 『버펄로 빌의 명사수』 「대상에게 다음 내보내는 「크로스플레임」이 필중한다」 · 『곡예 사격』 「이번 턴 내보내는 「필중기」에 「유턴」 효과를 부여한다」):
    다음기술 거르개 — 기술:X(그 기술일 때만) · 필중기(필중기일 때만) · 대상:정면(걸 때의 그 상대에게 쓸 때만). 맞지 않는 기술에는 걸리지도 소모되지도 않는다 */
  function nextFilterWords(words) {
    const nf = {};
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i];
      let m;
      if ((m = w.match(/^기술[:：](.+)$/)))
        nf.nmv = m[1]
          .split(/[,·]/)
          .map(x => x.trim())
          .filter(Boolean);
      else if (w === '필중기') nf.nsk = 1;
      else if ((m = w.match(/^대상[:：](.+)$/))) nf.non = KO_TGT[m[1].replace(/\s/g, '')] || m[1].trim();
      else continue;
      words.splice(i, 1);
    }
    return nf;
  }
  function nextFilterTxt(e) {
    const p = [];
    if (e.nmv && e.nmv.length) p.push('「' + e.nmv.join('」「') + '」');
    if (e.nsk) p.push('필중기');
    if (e.ntgN || e.non) p.push((e.ntgN || TGT_KO[e.non] || e.non) + '에게');
    return p.length ? p.join(' · ') + '일 때만' : '';
  }
  /* q = { mv: 기술 이름, sure: 필중기인가, tgts: [맞는 포켓몬 id] } — 거르개가 있는 「다음 기술」은 q 가 없으면 걸지 않는다 */
  function nextFit(e, q) {
    if (!(e.nmv && e.nmv.length) && !e.nsk && !e.ntg) return true;
    if (!q) return false;
    const nq = x => String(x || '').replace(/\s/g, '');
    if (e.nmv && e.nmv.length && !e.nmv.map(nq).includes(nq(q.mv))) return false;
    if (e.nsk && !q.sure) return false;
    if (e.ntg && !(q.tgts || []).includes(e.ntg)) return false;
    return true;
  }
  /* 확률 굴림 (10-23 망령): 기본 % + 포켓몬의 확률 보정(「확률 +20」 · 「확률 반드시」) + 발동 때 손으로 고친 값(ctx.pSet · ctx.pAdd · ctx.pSure) */
  function rollP(self, base, ctx) {
    ctx = ctx || {};
    let p = +base || 0;
    const t = curTurn();
    let adj = 0,
      sure = false;
    const used = [];
    for (const e of (self && self.fx && self.fx.chance) || []) {
      if (e.until >= 0 && t > e.until) continue;
      if (e.uses === 0) continue;
      if (e.sure) sure = true;
      else adj += +e.v || 0;
      used.push(e);
    }
    if (ctx.pSet != null && ctx.pSet !== '') p = +ctx.pSet;
    if (ctx.pAdd) adj += +ctx.pAdd;
    if (ctx.pSure) sure = true;
    const fin = sure ? 100 : Math.max(0, Math.min(100, p + adj));
    const r = Math.floor(Math.random() * 100) + 1;
    for (const e of used)
      if (e.uses > 0) {
        e.uses--;
      }
    if (self && self.fx && self.fx.chance) self.fx.chance = self.fx.chance.filter(e => e.uses !== 0);
    const note = sure
      ? ' · 반드시 발동'
      : adj
        ? ` · 보정 ${adj > 0 ? '+' : ''}${adj}%p`
        : ctx.pSet != null && ctx.pSet !== ''
          ? ' · 손으로 바꾼 확률'
          : '';
    return { ok: r <= fin, r, p: fin, adj: note };
  }
  /* 줄 앞에 확률이 붙은 구문이 있나 (있으면 효과 글 전체 확률은 굴리지 않는다) */
  function lineChance(ops) {
    return (ops || []).some(o => o && (o.p || o.pl || (o.k === 'choice' && (o.opts || []).some(x => lineChance(x.ops)))));
  }
  /* ── 조각 04_hold_state.js — 필드 위에 있는 한 · 상태 · 랭크 · 분수 강화 읽기 ── */
  /* ===== 「필드 위에 있는 한」 (10-23 망령): 그 효과가 바꾼 것을 기억했다가, 쓴 포켓몬이 필드를 떠나면 되돌린다 ===== */
  const HL = [
    'mods',
    'noind',
    'prio',
    'immune',
    'nodrop',
    'mults',
    'chance',
    'iuL',
    'cmults',
    'syncx',
    'bases'
  ]; /* 11-10: 조건부 배율도 (플라워기프트 · 새는비 — 나가면 풀리고 새로 들어온 포켓몬에게 옮겨 건다) */
  /* 12-03 망령 「특성 : 사출 본래 효과대로 — 필드 위에 있는 한 아군의 「스피드」 종족치를 1랭크 상승」: 「있는한」 종족치변경도 나가면 풀고(baseSync) 새로 들어온 아군에게 옮긴다.
    종족치 항목의 v 는 건 순간 그 포켓몬의 값이라, 옮길 때는 ch(바꾼 폭)로 새 포켓몬 값을 다시 셈한다 (복사:상대최고 처럼 ch 가 없는 것은 옮기지 않는다) */
  function holdCopy(nm, list, e0) {
    const e = JSON.parse(JSON.stringify(e0));
    if (list === 'mults') return multRepick(nm, e);
    if (list !== 'bases') return e;
    if (!Array.isArray(nm.base) || !(e.ch || []).length) return null;
    const cur = nm.base.slice();
    e.v = {};
    for (const c of e.ch) {
      const val = c.m === 'val' ? c.n : c.m === 'rank' ? RANK_LO[RANKL[c.v]] : gradeStepV(+(e.v[c.s] != null ? e.v[c.s] : cur[c.s]), c.n);
      e.v[c.s] = Math.max(1, val);
    }
    return e;
  }
  /* 12-28 망령 「죽어내밀기로 나온 다른 아군의 가장 높은 능력이 아니라 죽었던 아군의 가장 높은 능력을 그대로 강화하네요」 (특성 「지원」):
    「가장 높은(낮은) 능력」 배율은 고른 기록(e.picked)을 들고 다니다가, 옮길 때 새 포켓몬의 능력치로 다시 고른다.
    손으로 고쳐 떼어 낸 능력(e.stats 에 없음)은 건너뛴다 */
  function multRepick(nm, e) {
    if (!(e.picked || []).length) return e;
    const mul = (k, v) => {
      e.stats[k] = Math.round((+e.stats[k] || 1) * v * 1000) / 1000;
      if (Math.abs(e.stats[k] - 1) < 0.002) delete e.stats[k];
    };
    for (const p of e.picked) {
      const old = p.k === 'speed' && p.spd != null ? p.spd : p.v;
      const now = pickOf(nm, p);
      if (now.k === p.k || e.stats[p.k] == null) continue;
      mul(p.k, 1 / old);
      mul(now.k, now.v);
      p.k = now.k;
    }
    return e;
  }
  function holdLabel(list, e) {
    if (list === 'mults')
      return Object.entries(e.stats || {})
        .map(([k, v]) => (STAT_KO[k] || k) + ' ×' + v)
        .join(' · ');
    if (list === 'bases')
      return (
        '종족치 ' +
        Object.entries(e.v || {})
          .map(([i, v]) => BR_SK[i] + ' ' + gradeV(v))
          .join(' · ')
      );
    return '효과';
  }
  /* 옮겨 건 항목을 그 포켓몬 값에 반영 — 배율은 m.mod 에, 종족치는 baseSync */
  function holdApply(nm, list, e) {
    if (list === 'bases') return baseSync(nm);
    if (list !== 'mults') return;
    nm.mod = nm.mod || {};
    for (const k in e.stats || {}) {
      nm.mod[k] = Math.round((+nm.mod[k] || 1) * (+e.stats[k] || 1) * 1000) / 1000;
      if (Math.abs(nm.mod[k] - 1) < 0.002) delete nm.mod[k];
    }
  }
  function holdSnap(b) {
    const s = { mons: {}, f: JSON.parse(JSON.stringify(b.field || {})) };
    for (const id in b.mons || {}) {
      const m = b.mons[id];
      const F = m.fx || {};
      s.mons[id] = {
        keys: HL.map(k => (F[k] || []).map(e => e.key)),
        st: Object.assign({}, m.states || {}),
        rank: Object.assign({}, m.rank || {}),
        iu: F.ignoreUp ? F.ignoreUp.name : '',
        fl: !!F.float,
        ty: !!m.typesOrig,
        ab: m.abilityOrig != null,
        ro: (F.roles || []).slice()
      };
    }
    return s;
  }
  function holdDiff(b, self, s, name, uq, tt) {
    const H = (self.holds = self.holds || []);
    const push = x =>
      H.push(
        Object.assign({ name }, uq ? { uq: 1 } : {}, tt && x.list ? { tt: tt.slice() } : {}, x)
      ); /* 11-23 tt = 그 줄의 대상타입(「대상타입:악」) — 새로 나온 포켓몬에게 옮길 때도 그 타입만 */
    for (const id in b.mons || {}) {
      const m = b.mons[id];
      const o = s.mons[id];
      if (!o) continue;
      const F = m.fx || {};
      HL.forEach((k, i) => {
        for (const e of F[k] || [])
          if (!o.keys[i].includes(e.key))
            push({
              mid: id,
              list: k,
              key: e.key,
              e: JSON.parse(JSON.stringify(e)),
              rel: id === self.id ? 'self' : teamOf(b, m) === teamOf(b, self) ? 'ally' : 'enemy'
            });
      });
      for (const k in m.states || {}) if (o.st[k] == null) push({ mid: id, st: k });
      const dr = {};
      for (const k in Object.assign({}, o.rank, m.rank || {})) {
        const d = (+(m.rank || {})[k] || 0) - (+o.rank[k] || 0);
        if (d) dr[k] = d;
      }
      if (Object.keys(dr).length) push({ mid: id, rank: dr });
      if (F.ignoreUp && F.ignoreUp.name !== o.iu) push({ mid: id, iu: F.ignoreUp.name });
      if (F.float && !o.fl) push({ mid: id, fl: 1 });
      if (m.typesOrig && !o.ty) push({ mid: id, ty: 1 });
      if (m.abilityOrig != null && !o.ab) push({ mid: id, ab: 1 });
      const nr = (F.roles || []).filter(r => !o.ro.includes(r));
      if (nr.length) push({ mid: id, ro: nr });
    }
    const f = b.field || {},
      g = s.f || {};
    if (f.weather && f.weather.type && f.weather.type !== (g.weather || {}).type) push({ fld: 'weather', v: f.weather.type });
    if (f.terrain && f.terrain.type && f.terrain.type !== (g.terrain || {}).type) push({ fld: 'terrain', v: f.terrain.type });
    for (const k in f.rooms || {}) if (!(g.rooms || {})[k]) push({ fld: 'rooms', v: k });
    for (const k in f.etc || {}) if (!(g.etc || {})[k]) push({ fld: 'etc', v: k });
    for (const sd of ['left', 'right'])
      for (const k in (f.objects || {})[sd] || {}) if (!((g.objects || {})[sd] || {})[k]) push({ fld: 'obj', sd, v: k });
  }
  /* 10-26 (서서 VS 마리 시험): 「필드 위에 있는 한」 효과(재앙의그릇 · 승리의별 …)는 나중에 들어온 포켓몬에게도 — 등장할 때 필드의 다른 포켓몬이 걸어 둔 효과를 같은 관계(아군/상대)로 옮겨 건다 */
  function reAura(b, nm) {
    const L = [];
    if (!nm || !nm.entry) return L;
    for (const x of Object.values(b.mons || {})) {
      if (!x || x.id === nm.id || !x.entry || !alive(x) || !(x.holds || []).length) continue;
      const rel = teamOf(b, x) === teamOf(b, nm) ? 'ally' : 'enemy';
      const done = new Set();
      for (const h of x.holds) {
        if (!h.list || !h.e || !h.rel || h.rel === 'self' || h.rel !== rel || done.has(h.list + '|' + h.key)) continue;
        if (h.tt && h.tt.length && !typesOf(nm).some(t => h.tt.includes(t))) continue;
        /* 11-23 대상타입이 붙은 「있는 한」 효과는 그 타입이 나왔을 때만 */ done.add(h.list + '|' + h.key);
        const F = fx(nm);
        if ((F[h.list] || []).some(e => e.key === h.key)) continue;
        if (h.uq && uqHas(nm, h.name, x)) continue;
        const e = holdCopy(nm, h.list, h.e);
        if (!e) continue;
        F[h.list].push(e);
        holdApply(nm, h.list, e);
        x.holds.push(Object.assign({}, h, { mid: nm.id }));
        L.push(`${nm.name} 「${h.name}」 ${holdLabel(h.list, e)} — ${x.name}이(가) 필드에 있는 동안`);
      }
    }
    /* 「있는한」 기록이 없는 상시 효과(특성 · 포텐셜 이름으로 걸린 것)는 같은 관계의 다른 포켓몬에게 걸린 것을 본떠 건다 — 기술 효과는 옮기지 않는다 */
    for (const x of Object.values(b.mons || {})) {
      if (!x || x.id === nm.id || !x.entry || !alive(x)) continue;
      const srcN = new Set(
        [x.ability, ...(x.pots || []).map(p => p && p.name), ...(x.excl ? [x.excl.name] : [])]
          .filter(Boolean)
          .map(n => String(n).replace(/『|』/g, '').trim())
      );
      const rel = teamOf(b, x) === teamOf(b, nm) ? 'ally' : 'enemy';
      for (const y of Object.values(b.mons || {})) {
        if (!y || y.id === nm.id || y.id === x.id || !y.entry || !alive(y) || !y.fx) continue;
        if ((teamOf(b, x) === teamOf(b, y) ? 'ally' : 'enemy') !== rel) continue;
        for (const k of HL)
          for (const e0 of y.fx[k] || []) {
            const kk = String(e0.key || '');
            const kb = kk.replace(/ \(줄\d+\)$/, '');
            const tail = ' ← ' + x.name;
            if (!kb.endsWith(tail) || e0.temp || e0.next || (e0.until != null && +e0.until >= 0) || +e0.turn > 0) continue;
            const nmS = kb.slice(0, -tail.length).trim();
            if (!srcN.has(nmS)) continue;
            if ((x.holds || []).some(h => h.name === nmS && h.list)) continue;
            /* 「있는 한」 기록이 있는 효과는 위에서(【유일】까지 보고) 처리했다 */ const F = fx(nm);
            if ((F[k] || []).some(e => e.key === kk)) continue;
            const e = holdCopy(nm, k, e0);
            if (!e) continue;
            F[k].push(e);
            holdApply(nm, k, e);
            L.push(`${nm.name} 「${nmS}」 ${holdLabel(k, e)} — ${x.name}이(가) 필드에 있는 동안`);
          }
      }
    }
    return L;
  }
  /* 필드를 떠날 때 (교대 · 퇴장 · 빈사): 돌려줌 = 로그 줄 */
  function release(b, self) {
    const H = (self && self.holds) || [];
    if (!H.length) return [];
    const L = [];
    const names = new Set();
    for (const h of H) {
      names.add(h.name);
      const m = h.mid ? b.mons[h.mid] : null;
      if (h.list && m && m.fx) {
        const F = fx(m);
        if (h.list === 'mults') {
          for (const e of F.mults.filter(e => e.key === h.key)) unmult(m, e);
        }
        F[h.list] = F[h.list].filter(e => e.key !== h.key);
        if (h.list === 'bases') baseSync(m);
      } else if (h.st && m && m.states) delete m.states[h.st];
      else if (h.rank && m) {
        m.rank = m.rank || {};
        for (const k in h.rank) {
          const lim = k === 'critical' ? 4 : 6;
          m.rank[k] = Math.max(-lim, Math.min(lim, (+m.rank[k] || 0) - h.rank[k]));
          if (!m.rank[k]) delete m.rank[k];
        }
      } else if (h.iu && m && m.fx && m.fx.ignoreUp && m.fx.ignoreUp.name === h.iu) m.fx.ignoreUp = null;
      else if (h.fl && m && m.fx) m.fx.float = null;
      else if (h.ty && m) typesBack(m);
      else if (h.ab && m) resetAb(m);
      else if (h.ro && m && m.fx) m.fx.roles = (m.fx.roles || []).filter(r => !h.ro.includes(r));
      else if (h.fld) {
        const f = field(b);
        if (h.fld === 'weather' && f.weather.type === h.v) f.weather = { type: '', count: 0 };
        else if (h.fld === 'terrain' && f.terrain.type === h.v) f.terrain = { type: '', count: 0 };
        else if (h.fld === 'rooms') delete f.rooms[h.v];
        else if (h.fld === 'etc') delete f.etc[h.v];
        else if (h.fld === 'obj' && f.objects[h.sd]) delete f.objects[h.sd][h.v];
      }
    }
    self.holds = [];
    if (self.fxDone) for (const n of names) delete self.fxDone[n];
    L.push(`${self.name} 필드를 떠나 「${[...names].join('」「')}」 효과가 풀렸다`);
    return L;
  }
  const NOIND_KO = {
    '': '비례 대미지를 받지 않는다',
    noko: '비례 대미지로는 빈사가 되지 않는다',
    hazard: '설치기를 무시한다',
    hazdmg: '설치기의 비례 대미지를 받지 않는다',
    recoil: '반동 비례 대미지를 받지 않는다',
    recoilko: '반동 비례 대미지로는 빈사가 되지 않는다',
    burn: '「화상」에 의한 비례 대미지를 받지 않는다',
    poison: '「독」에 의한 비례 대미지를 받지 않는다',
    half: '받는 비례 대미지를 반감한다',
    switch: '강제 교대를 받지 않는다',
    freesw: '교대 제한을 받지 않고 반드시 교대할 수 있다'
  };
  const OBJ_GROUP = {
    hazard: [
      '압정뿌리기',
      '독압정',
      '지뢰원',
      '끈적끈적네트',
      '기뢰',
      '트램펄린',
      '스텔스록',
      '불기둥',
      '장미원',
      '가시원',
      '얼음꼬챙이',
      '전기발판',
      '아이스번',
      '저주의묘',
      '악의소굴',
      '전파탑'
    ],
    wall: ['리플렉터', '빛의장막', '오로라베일', '얼음의장벽']
  };
  function field(b) {
    b.field = Object.assign(
      { weather: { type: '', count: 0 }, terrain: { type: '', count: 0 }, rooms: {}, etc: {}, objects: { left: {}, right: {} } },
      b.field || {}
    );
    b.field.objects = b.field.objects || { left: {}, right: {} };
    return b.field;
  }
  /* 11-10 망령 「자신의 「방어/특방」의 랭크 변화를 뒤바꾼다 · 「특방」이 상승할 때 대신 「방어」가 상승한다 · 「특공」 대신 「공격」을 감소시킨다」:
    m.fx.rkx = [{key, name, a, b, sw(서로), dir:'up'|'down'|''}] — 이 포켓몬의 랭크가 바뀔 때 a 대신 b (sw 면 b 대신 a 도). 효과 · 소지품 · 지령 · 위협 모두 이 길(rkRedir)을 지난다 */
  function rkRedir(m, k, v) {
    const L = (m && m.fx && m.fx.rkx) || [];
    if (!L.length || !v || k === 'critical' || k === 'critical_buff') return k;
    for (const e of L) {
      if (e.dir === 'up' && !(v > 0)) continue;
      if (e.dir === 'down' && !(v < 0)) continue;
      if (e.a === k) return e.b;
      if (e.sw && e.b === k) return e.a;
    }
    return k;
  }
  const rkxTxt = e => `${STAT_KO[e.a] || e.a}${e.sw ? '↔' : '→'}${STAT_KO[e.b] || e.b}${e.dir === 'up' ? ' 상승' : e.dir === 'down' ? ' 감소' : ''}`;
  const RK_TO_AB_RE =
    /「\s*(공격|방어|특공|특방|스피드|명중|회피)\s*」\s*(?:이|가)\s*상승(?:하는|할\s*때)\s*대신\s*「\s*특성\s*[:：]\s*([^」]+?)\s*」\s*(?:이|가|으로|로)?\s*(?:된다|변경)/;
  function rkToAb(m, k) {
    try {
      const nq = x => String(x || '').replace(/[『』\s]/g, '');
      const KO = {
        공격: 'attack',
        방어: 'defense',
        특공: 'specialattack',
        특방: 'specialdefense',
        스피드: 'speed',
        명중: 'accuracy',
        회피: 'evasion'
      };
      for (const p of [...(m.pots || []), m.excl, ...(m.exclX || [])]) {
        if (!p || !p.name || (p.ph && !p.apt)) continue;
        if (m.potOff && m.potOff[p.name]) continue;
        const q = String(p.eff || '').match(RK_TO_AB_RE);
        if (!q || KO[q[1]] !== k) continue;
        if (nq(m.ability) === nq(q[2])) continue;
        return { nm: p.name, ab: q[2] };
      }
    } catch (e) {}
    return null;
  }
  /* 상대의 랭크가 오르면 따라 올리는 것 — 한 표(RK_MIRROR) + 한 함수(rankMirror). applyStats 가 오른 몫(UPS)을 넘긴다.
     11-08 51-2 ⑭ 흉내허브: 똑같이 올리고 다 쓴다 · 12-05 특성 편승: 오른 능력마다 +1 (편승으로 오른 것엔 다시 안 걸림 — mirror)
     12-05 망령 「만들어」 (카키네 하시히메 전용 『하시히메의 철륜』): 포텐셜 글 「(「S」상태인) 상대의 능력이 상승했을 때 자신도 똑같이 능력을 상승」 — 【소진】 이면 1턴에 1번(potTurn) */
  const RK_MIRROR_RE = /(?:「\s*([^」]+?)\s*」\s*상태인\s*)?상대의\s*능력이\s*상승했을\s*때\s*자신도\s*똑같이\s*능력을\s*상승/;
  const RK_MIRROR = [
    {
      name: () => '흉내허브',
      has: x => holds(x, '흉내허브'),
      ups: U => Object.assign({}, U),
      after: x => [useItem(x, '흉내허브')]
    },
    {
      name: () => '편승',
      has: x => abN(x) === '편승',
      ups: U => Object.fromEntries(Object.keys(U).map(k => [k, 1])),
      after: () => []
    }
  ];
  function mirrorPots(x, m) {
    const out = [];
    const t = curTurnB();
    for (const p of [...(x.pots || []), x.excl, ...(x.exclX || [])]) {
      if (!p || !p.name || (p.ph && !p.apt)) continue;
      if (x.potOff && x.potOff[p.name]) continue;
      const q = String(p.eff || '').match(RK_MIRROR_RE);
      if (!q) continue;
      if (q[1] && !(m.states || {})[stEn(q[1])]) continue;
      const perTurn = headTag(p.eff, '소진');
      if (perTurn && +(x.potTurn || {})[p.name] === t) continue;
      out.push({
        name: () => p.name,
        has: () => true,
        ups: U => Object.assign({}, U),
        after: () => {
          if (perTurn) x.potTurn = Object.assign({}, x.potTurn || {}, { [p.name]: t });
          return [];
        }
      });
    }
    return out;
  }
  function rankMirror(m, UPS) {
    const L = [];
    for (const x of Object.values(RUNB.mons || {})) {
      if (!x || x.id === m.id || !x.entry || !alive(x) || !x.side || x.side === m.side) continue;
      for (const src of [...RK_MIRROR, ...mirrorPots(x, m)]) {
        if (!src.has(x)) continue;
        L.push(...applyStats(x, { k: 'rank', stats: src.ups(UPS), mirror: 1, forced: 1 }, x, src.name()));
        L.push(...src.after(x));
      }
    }
    return L;
  }
  /* 12-05 망령 「만들어」 (하시히메 『질투희의 증화』 · 『영혼의 장작』): 특성이 거는 상태(statefx)를 자신의 포텐셜 글이 고친다 — 한 표 + 한 함수.
     · 「「타입 : X」일 때 「특성 : A」이 「타입 : 불꽃」도 「화상」으로 만든다」 = 자신이 X 타입이면 불꽃 타입의 화상 면역을 넘긴다
     · 「필드 위의 포켓몬이 「빈사」가 된 턴 「특성 : A」이 반드시 발동한다」 = 이번 턴에 누가 쓰러졌으면(웹툴 b.koTurn) 확률을 굴리지 않는다 */
  const AB_STATE_TUNE = [
    {
      re: /「\s*타입\s*[:：]\s*([^」]+?)\s*」\s*일\s*때\s*「\s*특성\s*[:：]\s*([^」]+?)\s*」\s*(?:이|가)\s*「\s*타입\s*[:：]\s*불꽃\s*」\s*도\s*「\s*화상\s*」\s*(?:으로|로)\s*만든다/,
      hit: (q, self, ab, en) => en === 'Burn' && q[2].replace(/\s/g, '') === ab && typesOf(self).includes(KO_TYPE[q[1].trim()] || q[1].trim()),
      put: { fireOk: 1 }
    },
    {
      re: /필드\s*위의\s*포켓몬이\s*「\s*빈사\s*」\s*(?:가|이)\s*된\s*턴\s*「\s*특성\s*[:：]\s*([^」]+?)\s*」\s*(?:이|가)\s*반드시\s*발동/,
      hit: (q, self, ab) => q[1].replace(/\s/g, '') === ab && !!RUNB && +RUNB.turn > 0 && +RUNB.koTurn === +RUNB.turn,
      put: { sure: 1 }
    }
  ];
  function abStateTune(self, name, en) {
    const out = { why: [] };
    const ab = abN(self);
    if (
      !self ||
      !ab ||
      String(name || '')
        .replace(/[『』\s]/g, '')
        .replace(/^특성:/, '') !== ab
    )
      return out;
    for (const p of [...(self.pots || []), self.excl, ...(self.exclX || [])]) {
      if (!p || !p.name || (p.ph && !p.apt) || (self.potOff && self.potOff[p.name])) continue;
      for (const t of AB_STATE_TUNE) {
        const q = String(p.eff || '').match(t.re);
        if (!q || !t.hit(q, self, ab, en)) continue;
        Object.assign(out, t.put);
        out.why.push(`『${p.name}』`);
      }
    }
    return out;
  }
  /* 12-05 망령 「만들어」 (에리본 『호문맹의 밀향』 「【보급】/「스킬스왑」으로 「특성」이 변경될 때 대신 「특성 : 스위트베일」이 된다」):
     특성교환(스킬스왑) — 서로의 특성을 맞바꾸되, 받는 쪽 포텐셜 글에 「스킬스왑으로 특성이 변경될 때 대신 「특성 : X」」가 있으면 X 가 된다 (【보급】 = 나와 있는 동안 1번, potTurn._sup) */
  const SWAP_INSTEAD_RE = /「\s*스킬스왑\s*」\s*(?:으로|로)\s*「\s*특성\s*」\s*(?:이|가)\s*변경될\s*때\s*대신\s*「\s*특성\s*[:：]\s*([^」]+?)\s*」/;
  function swapInstead(m) {
    for (const p of [...(m.pots || []), m.excl, ...(m.exclX || [])]) {
      if (!p || !p.name || (p.ph && !p.apt) || (m.potOff && m.potOff[p.name])) continue;
      const q = String(p.eff || '').match(SWAP_INSTEAD_RE);
      if (!q) continue;
      const sup = headTag(p.eff, '보급');
      if (sup && ((m.potTurn || {})._sup || {})[p.name]) continue;
      if (sup) m.potTurn = Object.assign({}, m.potTurn || {}, { _sup: Object.assign({}, (m.potTurn || {})._sup || {}, { [p.name]: 1 }) });
      return { ab: q[1], nm: p.name };
    }
    return null;
  }
  function abSwap(self, t, name) {
    const pr = spOf(t, 'protect').find(e => (e.what || ['trait']).includes('trait'));
    if (pr) return [`${t.name} 「${pr.name}」 — 특성이 바뀌지 않는다`];
    const give = [
      [self, String(t.ability || '')],
      [t, String(self.ability || '')]
    ];
    const L = [];
    for (const [m, ab] of give) {
      const ins = swapInstead(m);
      setAb(m, ins ? ins.ab : ab, name);
      L.push(`${m.name} 특성 → 「${m.ability}」${ins ? ` (『${ins.nm}』 — 「${ab}」 대신)` : ''}`);
    }
    return L;
  }
  /* 12-05 망령 「만들어」 (이소벨 가우디 『요정여농의 농담』 「상대가 「비밀이야기」로 감소할 능력치를 「무작위 능력치 : -1」로 변경한다」):
     자신이 그 기술로 상대의 랭크를 내릴 때, 내릴 능력을 다섯(공격 · 방어 · 특공 · 특방 · 스피드) 중 무작위 하나로 바꾸고 양은 글대로 */
  const RK_RAND_RE = /상대가\s*「([^」]+)」\s*(?:으로|로)\s*감소할\s*능력치를\s*「\s*무작위\s*능력치\s*[:：]\s*([+\-]?\d+)\s*」\s*(?:으로|로)\s*변경/;
  function rankRandSwap(m, op, self, name) {
    if (op.k !== 'rank' || op.mode === 'set' || !self || !m || m.id === self.id || !Object.values(op.stats || {}).some(v => +v < 0)) return null;
    for (const p of [...(self.pots || []), self.excl, ...(self.exclX || [])]) {
      if (!p || !p.name || (p.ph && !p.apt) || (self.potOff && self.potOff[p.name])) continue;
      const q = String(p.eff || '').match(RK_RAND_RE);
      if (
        !q ||
        q[1].trim() !==
          String(name || '')
            .replace(/^기술\s*[:：]\s*/, '')
            .trim()
      )
        continue;
      const k = PICK5[Math.floor(Math.random() * PICK5.length)];
      return {
        op: Object.assign({}, op, { stats: { [k]: -Math.abs(+q[2] || 1) } }),
        why: `${self.name} 『${p.name}』 — 내릴 능력을 무작위로 (${STAT_KO[k]})`
      };
    }
    return null;
  }
  /* 12-05 망령 「아탈란테는 왜 손으로 해야되는데?」 (아탈란테 얼터 『자가진화』 「「녹기」를 내보낼 때 「소지품 : 검은진흙」을 소모하여 상승하는 능력치를 임의로 변경할 수 있다」):
     자신이 그 기술로 자기 랭크를 올릴 때 그 소지품을 들고 있으면 물어서 — 고르면 오르는 양을 그 능력 하나로 옮기고 소지품을 쓴다 */
  const RK_PICK_RE =
    /「\s*([^」]+?)\s*」\s*(?:을|를)\s*내보낼\s*때\s*「\s*소지품\s*[:：]\s*([^」]+?)\s*」\s*(?:을|를)\s*소모하여\s*상승하는\s*능력치를\s*임의로\s*변경/;
  async function rankPickSwap(m, op, self, name, ctx, L) {
    if (op.k !== 'rank' || !self || !m || m.id !== self.id || !ctx || !ctx.choose) return op;
    const up = Object.values(op.stats || {}).filter(v => +v > 0);
    if (!up.length) return op;
    const mv = String(name || '')
      .replace(/^기술\s*[:：]\s*/, '')
      .trim();
    for (const p of [...(self.pots || []), self.excl, ...(self.exclX || [])]) {
      if (!p || !p.name || (p.ph && !p.apt) || (self.potOff && self.potOff[p.name])) continue;
      const q = String(p.eff || '').match(RK_PICK_RE);
      if (!q || q[1].trim() !== mv || !holds(self, q[2].trim())) continue;
      let r = null;
      try {
        r = await ctx.choose(['그대로 둔다', ...PICK5.map(k => STAT_KO[k])], false);
      } catch (e) {}
      const i = Array.isArray(r) ? +r[0] : -1;
      if (!(i >= 1 && i <= PICK5.length)) return op;
      const k = PICK5[i - 1];
      L.push(`${self.name} 『${p.name}』 — 「${q[2].trim()}」을 써서 오르는 능력을 「${STAT_KO[k]}」로`);
      L.push(useItem(self, q[2].trim()));
      return Object.assign({}, op, { stats: { [k]: up.reduce((a, v) => Math.max(a, +v), 0) } });
    }
    return op;
  }
  /* 랭크를 올리는 중첩 효과(투혼룡의 기세 「C : +1」 …)가 글의 최대 횟수를 다 썼는가. 안 썼으면 한 번 세어 둔다 (m.fx.rkn — 필드를 떠나거나 랭크가 초기화되면 처음부터) */
  function rankStackFull(m, op, src) {
    if (!RUNSTK || op.k !== 'rank' || op.mirror || op.temp || op.mode === 'set') return false;
    const F = fx(m);
    const key = [src, ...Object.keys(op.stats || {})].join('|');
    const n = +(F.rkn || {})[key] || 0;
    if (n >= RUNSTK) return true;
    F.rkn = Object.assign({}, F.rkn, { [key]: n + 1 });
    return false;
  }
  function applyStats(m, op, self, name) {
    const L = [];
    if (rankStackFull(m, op, name + ' ← ' + self.name)) return [`${m.name} 「${name}」 — 중첩 ${RUNSTK}/${RUNSTK}, 더 쌓이지 않는다`];
    const rr = rankRandSwap(m, op, self, name);
    if (rr) {
      op = rr.op;
      L.push(rr.why);
    }
    const isMult = op.k === 'mult';
    const parts = [];
    const UPS = {};
    for (const k0 in op.stats) {
      let k = k0;
      let v = +op.stats[k0];
      if (!v) continue;
      if (!isMult) {
        /* 랭크 */
        /* 능력반전: 랭크 변화를 거꾸로 (급소·강제 설정은 그대로) */
        if ((m.states || {}).reverse && k !== 'critical' && k !== 'critical_buff' && op.mode !== 'set') {
          v = -v;
          parts.push('능력반전');
        }
        if (op.mode !== 'set' && !op.noRx) {
          const k2 = rkRedir(m, k, v);
          if (k2 !== k) {
            parts.push(`${STAT_KO[k]}→${STAT_KO[k2]}`);
            k = k2;
          }
        } /* 11-10 랭크전환 */
        /* 11-23 21:25 망령 「『광린룡의 변린』 — 특공이 오르는 대신 특성이 바뀌는 거야」: 포텐셜 글 「「능력」이 상승하는 대신 「특성 : X」(이|가) 된다」 — 그 능력 랭크가 오를 때 오르지 않고 특성이 X 가 된다. 이미 X 이면 그대로 오른다(대신할 것이 없다) */
        if (v > 0 && op.mode !== 'set' && !op.mirror && k !== 'critical' && k !== 'critical_buff') {
          const sw = rkToAb(m, k);
          if (sw) {
            setAb(m, sw.ab, sw.nm);
            L.push(`${m.name} 『${sw.nm}』 — 「${STAT_KO[k]}」이(가) 오르는 대신 「특성 : ${sw.ab}」이(가) 되었다`);
            continue;
          }
        }
        if (v < 0 && !op.forced && m.id !== self.id) {
          const nd = nodropHit(m, k) || (sideObj(m, '흰안개') ? '흰안개' : '') || ((m.states || {}).Substitute ? '대타출동' : '');
          if (nd) {
            L.push(`${m.name} ${STAT_KO[k]} 감소 무시 (${nd})`);
            continue;
          }
        }
        if (k === 'critical_buff') {
          m.critBuff = (+m.critBuff || 0) + v;
          parts.push(`급소 방호 ${v > 0 ? '+' : ''}${v}`);
          continue;
        }
        m.rank = m.rank || {};
        const lim = k === 'critical' ? 4 : 6;
        const before = +m.rank[k] || 0;
        const after = Math.max(-lim, Math.min(lim, before + v));
        m.rank[k] = after;
        if (after > before && !op.mirror && k !== 'critical') UPS[k] = after - before;
        if (op.temp) {
          m.tempRank = m.tempRank || {};
          m.tempRank[k] = (+m.tempRank[k] || 0) + (after - before);
        }
        parts.push(`${STAT_KO[k]} ${v > 0 ? '+' : ''}${v}${after !== before + v ? ' (한계 ' + after + ')' : ''}`);
      } else {
        if (v < 1 && !op.forced && m.id !== self.id) {
          const nd = nodropHit(m, k, 1);
          if (nd) {
            L.push(`${m.name} ${STAT_KO[k]} 저하 무시 (${nd})`);
            continue;
          }
        } /* 11-09: 「감소무시 … 저하」 — 남이 건 배율 저하(×1 미만)도 막는다 */
        /* 10-26 망령: 같은 출처(같은 효과 ← 같은 포켓몬)의 같은 능력 배율은 겹치지 않는다 — 상시 · 고유를 다시 눌러 0.75×0.75 가 되던 것 */ {
          const F0 = fx(m);
          const e0 = F0.mults.find(x => x.key === name + ' ← ' + self.name);
          const n0 = e0 && e0.stats && e0.stats[k] != null ? +(e0.cnt || {})[k] || 1 : 0;
          if (n0 && n0 >= (RUNSTK || 1)) {
            L.push(`${m.name} 「${name}」 ${STAT_KO[k]} 배율은 ${RUNSTK ? `중첩 ${n0}/${RUNSTK}, 더 쌓이지 않는다` : '이미 걸려 있다'}`);
            continue;
          }
        }
        m.mod = m.mod || {};
        m.mod[k] = Math.round((+m.mod[k] || 1) * v * 1000) / 1000;
        if (op.temp) {
          m.tempMod = m.tempMod || {};
          m.tempMod[k] = Math.round((+m.tempMod[k] || 1) * v * 1000) / 1000;
        }
        parts.push(`${STAT_KO[k]} ×${v}`);
        /* 배율 출처를 남겨서 나중에 해제할 수 있게 */ const F = fx(m);
        const key = name + ' ← ' + self.name;
        let e = F.mults.find(x => x.key === key);
        if (!e) {
          e = { key, name, stats: {}, temp: !!op.temp };
          F.mults.push(e);
        }
        const had = e.stats[k] != null;
        e.stats[k] = Math.round((+e.stats[k] || 1) * v * 1000) / 1000;
        const picked = (op.picked || []).filter(p => p.k === k);
        if (picked.length) e.picked = [...(e.picked || []), ...picked];
        if (RUNSTK) {
          e.cnt = e.cnt || {};
          e.cnt[k] = (+e.cnt[k] || (had ? 1 : 0)) + 1;
          parts.push(`중첩 ${e.cnt[k]}/${RUNSTK}`);
        }
      }
    }
    if (parts.length) L.push(`${m.name} 「${name}」 ${parts.join(' · ')}${op.temp ? ' (턴 종료까지)' : ''}`);
    if (Object.keys(UPS).length && !op.temp && RUNB && m.side) L.push(...rankMirror(m, UPS));
    return L;
  }
  /* 11-05 망령 「기술 초읽기류 — 미래예지 같은 건 안 건드리고, T 카운트를 +1 하면서 필드의 상태 T 를 줄이는 느낌」:
    필드 위 포켓몬 · 필드의 「남은 턴」을 n 만큼 당긴다 (턴 번호는 그대로).
    · 포켓몬 상태: 턴으로 줄어드는 것(상태 DB prog turn · once, 기술로 주는 것 · 얼음 제외)을 −n, 0 이 되면 풀림. 예고 공격(미래예지 계 futRsv)은 그대로.
      죽음의카운트 0 → 빈사 · 하품 · 동면 0 → 잠듦 · 얼음.
    · 【지연】 · 나온 지 몇 턴(inT)을 n 만큼 앞당김 (= T 카운트 +n) · 지속 턴이 있는 효과(until) · 타입 · 특성 변경 지속도 −n (이미 지났으면 바로 끝).
    · 필드: 날씨 · 필드 · 룸 · 그 밖(중력 …) · 진영 효과(리플렉터 · 순풍 …)를 −n. 설치기(겹 수)는 그대로 */
  function countdown(b, n, self, name) {
    const L = [];
    const t = +b.turn || 0;
    const SD = ((window.OM_DB || {}).states || {}).st || {};
    const live = Object.values(b.mons || {}).filter(m => m && m.entry && alive(m));
    L.push(`${self ? self.name + ' ' : ''}「${name || '초읽기'}」 — 모든 턴 카운트 −${n}`);
    for (const m of live) {
      const st = m.states || (m.states = {});
      const rel = [];
      for (const k of Object.keys(st)) {
        const v = +st[k];
        if (!(v > 0 && v < 1000)) continue;
        if (m.futRsv && m.futRsv.st === k) continue;
        if (k === 'DeathCount') {
          if (v <= n) {
            st[k] = 0;
            delete st[k];
            m.hp.cur = 0;
            L.push(`${m.name} 「죽음의카운트」 0 — 쓰러졌다!`);
          } else {
            st[k] = v - n;
            L.push(`${m.name} 「죽음의카운트」 ${v} → ${v - n}`);
          }
          continue;
        }
        if (k === 'Rage' && abN(m) === '히스테리') continue; /* 11-23 특성 히스테리: 「분노」가 턴 경과로 풀리지 않는다 */
        if (k === 'Yawn' || k === 'Hibernation') {
          if (v <= n) {
            delete st[k];
            const to = k === 'Yawn' ? 'Sleep' : 'Freeze';
            L.push(`${m.name} 「${stKo(k)}」 → ` + setState(m, to, 0, false, self, name));
          } else st[k] = v - n;
          continue;
        }
        const d = SD[k] || {};
        if (!(d.prog === 'turn' || d.prog === 'once') || d.prog === 'move' || k === 'Freeze' || isCountSt(k, d)) continue;
        if (v - n <= 0) {
          delete st[k];
          rel.push(stKo(k));
        } else st[k] = v - n;
      }
      if (rel.length) L.push(`${m.name} 「${rel.join('」「')}」 풀림`);
      if (m.inT != null) m.inT = (+m.inT || t) - n;
      if (m.typeUntil != null) m.typeUntil = +m.typeUntil - n;
      if (m.abUntil != null) m.abUntil = +m.abUntil - n;
      const F = m.fx;
      if (F) {
        const gone = [];
        const dn = arr =>
          (arr || []).filter(e => {
            if (e && e.until >= 0) {
              e.until -= n;
              if (e.until < t) {
                if (e.name) gone.push(e.name);
                return false;
              }
            }
            return true;
          });
        F.mods = dn(F.mods);
        F.noind = dn(F.noind);
        F.nodrop = dn(F.nodrop);
        if (F.chance) F.chance = dn(F.chance);
        if (F.sp) F.sp = dn(F.sp);
        if (F.float && F.float.until >= 0) {
          F.float.until -= n;
          if (F.float.until < t) F.float = null;
        }
        if (gone.length) L.push(`${m.name} 「${[...new Set(gone)].join('」「')}」 끝`);
      }
    }
    const f = field(b);
    const HZ = new Set(((window.OM_FIELD || {}).HAZ || []).map(h => h.k));
    for (const [key, ko] of [
      ['weather', '날씨'],
      ['terrain', '필드']
    ]) {
      const w = f[key] || {};
      if (w.type && w.count > 0 && w.count < 1000) {
        w.count -= n;
        if (w.count <= 0) {
          L.push(`${ko} 「${w.type}」 끝`);
          w.type = '';
          w.count = 0;
        }
      }
    }
    const dec = (o, lab) => {
      for (const k of Object.keys(o || {})) {
        const v = +o[k];
        if (!(v > 0 && v < 1000)) continue;
        if (v - n <= 0) {
          delete o[k];
          L.push(`${lab}「${k}」 끝`);
        } else o[k] = v - n;
      }
    };
    dec(f.rooms, '');
    dec(f.etc, '');
    for (const sd of ['left', 'right']) {
      const o = (f.objects || {})[sd] || {};
      for (const k of Object.keys(o)) {
        if (HZ.has(k)) continue;
        const v = +o[k];
        if (!(v > 0 && v < 1000)) continue;
        if (v - n <= 0) {
          delete o[k];
          L.push(`${sd === 'left' ? '좌측' : '우측'} 「${k}」 끝`);
        } else o[k] = v - n;
      }
    }
    return L;
  }
  function setState(m, en, count, forced, self, name, o) {
    /* o.fireOk (11-25 불꽃특공 「「타입 : 불꽃」이라도 「화상」 상태가 된다」): 불꽃 타입 화상 면역만 넘긴다 */ if (!en)
      return `${m.name} 모르는 상태`;
    m.states = m.states || {};
    if (m.states[en]) return `${m.name} 이미 「${stKo(en)}」`;
    if (!forced) {
      const im = immuneHit(m, en, self);
      if (im) return `${m.name} 「${stKo(en)}」 면역 (${im})`;
      {
        const pb = srcPriBlock(m, en, self);
        if (pb) return `${m.name} 「${stKo(en)}」 면역 (${pb})`;
      }
      const tb = terrainBlock(m, en);
      if (tb) return `${m.name} 땅 위에 있어서 「${tb}」가 「${stKo(en)}」을(를) 막았다`;
      const wb = weatherBlock(m, en);
      if (wb) return `${m.name} 「날씨 : ${wb}」라 「${stKo(en)}」 상태가 되지 않는다`;
      /* 11-09 감우 55: 「소란피기」 상태인 포켓몬이 필드에 있으면 아무도 「잠듦」이 되지 않는다 */ if (en === 'Sleep') {
        const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
        const up = Object.values(B0.mons || {}).find(x => x && x.entry && x.hp && x.hp.cur > 0 && (x.states || {}).Uproar);
        if (up) return `${m.name} ${up.name}의 「소란피기」 때문에 「잠듦」이 되지 않는다`;
      }
      if (m.states.Comatose && ABN.includes(en)) return `${m.name} 「몽유」라 「${stKo(en)}」이 되지 않음`;
      const fromOther = !self || self.id !== m.id;
      if (fromOther && sideObj(m, '신비의부적') && (ABN.includes(en) || SAFEGUARD_ST.includes(en)))
        return `${m.name} 「신비의부적」이 「${stKo(en)}」을(를) 막았다`;
      if (fromOther && m.states.Substitute && NEG.includes(en)) return `${m.name} 「대타출동」이 「${stKo(en)}」을(를) 막았다`;
      if (ABN.includes(en) && ABN.some(k => m.states[k])) return `${m.name} 이미 상태 이상이라 「${stKo(en)}」이 되지 않음`;
      if (en === 'Burn' && typesOf(m).includes('Fire') && !(o && o.fireOk)) return `${m.name} 불꽃 타입이라 「화상」 없음`;
      if (
        (en === 'Poison' || en === 'Toxic') &&
        !(self && self.id !== m.id && abN(self) === '부식') /* 11-23 특성 부식: 강철 · 독 타입도 독 상태로 */ &&
        (typesOf(m).includes('Poison') || typesOf(m).includes('Steel'))
      )
        return `${m.name} 독·강철 타입이라 「${stKo(en)}」 없음`;
      if (en === 'Paralysis' && typesOf(m).includes('Electric')) return `${m.name} 전기 타입이라 「마비」 없음`;
      if (en === 'Freeze' && typesOf(m).includes('Ice') && (fieldNow().weather || {}).type !== '극한') return `${m.name} 얼음 타입이라 「얼음」 없음`;
    } /* 11-01: 「날씨 : 극한」은 「얼음」 상태 내성을 무효화 */
    /* 11-08 51-2 ㉓: 「이 특성은 변경(파괴)되지 않는다」(변경 보호 특성)는 특성 파괴를 막는다 · ㉑ 떨어뜨리기는 이미 땅 위면 걸리지 않는다 */
    if (!forced && en === 'TraitBroken' && (!self || self.id !== m.id)) {
      const pr = spOf(m, 'protect').find(e => (e.what || ['trait']).includes('trait'));
      if (pr) return `${m.name} 「${pr.name}」 — 특성이 파괴되지 않는다`;
    }
    if (!forced && en === 'SmackDown' && groundedX(m)) return `${m.name} 이미 땅 위라 「${stKo(en)}」 상태가 되지 않는다`;
    const d = stDB()[en] || {};
    let c =
      count != null && +count > 0
        ? +count
        : d.min >= 1000 || !d.min
          ? 1000
          : +d.max > +d.min && +d.max < 1000
            ? +d.min + Math.floor(Math.random() * (+d.max - +d.min + 1))
            : +d.min;
    /* 11-08 51-2 ⑩ 끈기갈고리손톱: 건 쪽이 지니면 「조이기 : 4~5턴」이 늘 5턴 (기술 글의 「4~5턴 동안」은 moveauto 가 굴려 o.roll = '4~5' 로 온다 · 2~5턴 · 고정 턴은 그대로) · ⑪ 조이기를 건 쪽을 남긴다(조임밴드 1/6) */
    let ext = '';
    if (en === 'Bind' && self && self.id !== m.id) {
      if ((!(count != null && +count > 0) || (o && o.roll === '4~5')) && holds(self, '끈기갈고리손톱')) {
        c = 5;
        ext = ` (「끈기갈고리손톱」 ${self.name})`;
      }
      m.bindFrom = self.id;
    }
    if ((en === 'LockOn' || en === 'Gaze') && self && self.id !== m.id) m.lockFrom = self.id; /* ⑰ 건 포켓몬의 기술만 필중 */
    if (!m.states[en]) stOnMark(m, en);
    m.states[en] = c;
    /* 11-23 특성 싱크로: 상대에 의해 화상 · 독 · 마비가 되면 건 쪽도 같은 상태로 */ if (
      self &&
      self.id &&
      self.id !== m.id &&
      self.side !== m.side &&
      name !== '싱크로' &&
      abN(m) === '싱크로' &&
      ['Burn', 'Poison', 'Toxic', 'Paralysis'].includes(en)
    ) {
      try {
        ext += ' · 「싱크로」 — ' + setState(self, en, null, false, m, '싱크로');
      } catch (e) {}
    }
    /* 11-09 감우 54-E: 누가 걸었나 — 웹툴 「상대를 X 상태로 만들었을 때」 계기가 읽는다 */ if (self && self.id && self.id !== m.id) {
      m.stFrom = Object.assign({}, m.stFrom || {});
      m.stFrom[en] = self.id;
      /* 11-09 감우 55: 「N턴 동안」 고정으로 건 것(포텐셜 · 기술의 턴 지정)은 건 포켓몬이 떠나도 남는다 — 웹툴 「건 쪽이 떠나면 해제」가 본다 */ m.stKeep =
        Object.assign({}, m.stKeep || {});
      if (count != null && +count > 0 && +count < 1000 && !(o && o.roll)) m.stKeep[en] = 1;
      else delete m.stKeep[en];
    }
    if (en === 'Uproar') {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      const w = Object.values(B0.mons || {}).filter(x => x && x.entry && x.hp && x.hp.cur > 0 && (x.states || {}).Sleep);
      for (const x of w) delete x.states.Sleep;
      if (w.length) ext += ` · ${w.map(x => x.name).join('·')} 「잠듦」 해제`;
    }
    if (en === 'SmackDown') {
      const off = ['MagnetRise', 'Telekinesis', 'Fly'].filter(k => m.states[k]);
      for (const k of off) delete m.states[k];
      if (m.fx && m.fx.float) m.fx.float = null;
      if (off.length) ext += ` · 「${off.map(stKo).join('」「')}」 해제`;
    }
    if (en === 'TraitBroken') {
      const t = abSync(m);
      if (t) ext += ' · ' + t;
    }
    /* 씨뿌리기: 드레인은 씨를 뿌린 에리어로 (맵툴 seed_src_set) */
    if (en === 'LeechSeed') {
      if (self && self.id !== m.id && self.entry) m.seedFrom = self.side + '_' + self.entry;
      else delete m.seedFrom;
    }
    return `${m.name} 「${stKo(en)}」${c < 1000 ? ' ' + c + '턴' : ''}${ext}${(d.desc || []).length ? ' — ' + d.desc.join(' ') : ''}`;
  }
  function immuneHit(m, en, self) {
    for (const e of (m.fx && m.fx.immune) || []) {
      if (itemOff(m, e)) continue;
      if (e.byfoe && !(self && self.side && m.side && self.side !== m.side)) continue;
      if (hasCond(e) && !condAll(e, m, null, null)) continue;
      if (
        e.states.includes(en) ||
        (en === 'Toxic' && e.states.includes('Poison')) ||
        (e.states.includes('volatile') && NEG.includes(en) && !ABN.includes(en)) ||
        (e.states.includes('abnormal') && ABN.includes(en))
      )
        return e.name;
    }
    return '';
  }
  /* 11-15 망령 「거짓된 성녀는 일루젼이 작동할 때만 ②③ 효과가 유지되면 된다」: 「「X」의 모습일 때 자신 이외에 의한 능력 감소(저하)를 무효화」 — 일루젼으로 변장 중(m.disg)일 때만 */
  function illuNoDrop(m) {
    if (!m || !m.disg) return '';
    for (const p of [].concat(m.pots || [], m.excl ? [m.excl] : [], m.exclX || [])) {
      if (!p || p.ph) continue;
      if (/모습일\s*때[^①②③④]*?자신\s*이외에\s*의한\s*능력\s*감소\s*\(\s*저하\s*\)\s*(?:를|을)\s*무효/.test(String(p.eff || '')))
        return String(p.name || '').replace(/『|』/g, '');
    }
    return '';
  }
  function nodropHit(m, stat, mod) {
    {
      const ip = illuNoDrop(m);
      if (ip) return ip;
    }
    const t = +(((window.OM_APP || {}).ST || {}).state || {}).battle?.turn || 0;
    for (const e of (m.fx && m.fx.nodrop) || []) {
      if (e.until >= 0 && t > e.until) continue;
      if (mod && !e.mod) continue;
      if (e.ncs && !hasSt(m, e.ncs)) continue;
      if (e.ndg && !m.disg) continue;
      if (e.nft && e.nft.length && !(RUNSELF && RUNSELF.id !== m.id && typesOf(RUNSELF).some(t => e.nft.includes(t)))) continue;
      if (!e.st || e.st === stat) return e.name;
    }
    if (mod) return '';
    /* 10-25 망령: 소지품 「클리어참」 — 자신 이외로 인해 능력이 떨어지지 않는다 (레디메이드 없이도, 매직룸이면 무효) */
    if (m && itemNames(m).includes('클리어참') && !itemsDead(m)) return '클리어참';
    return '';
  }
  /* 11-09 감우 54-A: 조건(기술 · 상대타입 …)이 붙은 항목은 q(공격 문맥)를 줄 때만 맞춰 본다 · 확률(pc)은 판정마다 · 「1회」는 noindUse 가 깎는다 */
  function noindHit(m, kind, q) {
    const t = curTurn();
    for (const e of (m && m.fx && m.fx.noind) || []) {
      if (e.until >= 0 && t > e.until) continue;
      if (e.uses === 0) continue;
      if (itemOff(m, e)) continue;
      if (!(e.kind === kind || (e.kind === '' && kind !== 'switch' && kind !== 'freesw' && kind !== 'recoilko' && kind !== 'half'))) continue;
      if (hasCond(e) && !(q ? condAll(e, m, q.defMon || null, q, true) : condAll(e, m, null, null, true))) continue;
      /* 11-23 공격 문맥이 없는 판정(비례 대미지 · 공격 이외의 빈사)도 필드 조건(지역 · 적진알그룹 · 날씨 …)은 본다 — 기술 조건이 붙은 줄은 예전대로 통과 못 함 */ if (
        e.pc
      ) {
        if (q && q.pcr) {
          if (!pcPass(e, m, q)) continue;
        } else if (!rollP(m, +e.pc, {}).ok) continue;
      }
      return e;
    }
    return null;
  }
  function noind(m, kind, q) {
    return !!noindHit(m, kind, q);
  }
  function moldQ(atk, q) {
    try {
      const nm = x => String(x || '').replace(/\s/g, '');
      return spOf(atk, 'mold').some(e => {
        if (e.types && e.types.length && !(q && (q.types || []).some(t => e.types.includes(t)))) return false;
        if (e.mv && e.mv.length && !(q && e.mv.some(x => nm(x) === nm(q.move)))) return false;
        if (e.rng === 'single' && q && q.single === false) return false;
        if (e.rng === 'multi' && q && q.single !== false) return false;
        if (e.ab && nm(atk.ability) !== nm(e.ab)) return false;
        return true;
      });
    } catch (e) {
      return false;
    }
  }
  /* ── 11-26 분수 강화 글 「… 강화(a/b→c/d)」 읽기를 한 곳에 (FRAC) ──
    괄호 · 화살표 · 분수 꼴(FRAC.re 가 붙이는 꼬리)과 「그 포켓몬의 글 목록」(FRAC.texts)은 여기서만 정한다. 읽는 쪽은 앞머리(무엇을 강화하나)만 제 꼴로 붙인다:
    fx stMod(상태의 회복량 · 대미지) · fx fracUp(기술의 위력 · 회복량) · field.js hazFracUp(폭탄 · 지뢰원 비례 대미지) · field.js seedUp(씨뿌리기 드레인) ·
    battle_ui potModsOf(『X』의 회복량) · battle_ui drainUp(기술의 드레인).  FRAC.of(m,i) = 묶음 i 부터 네 숫자 → {from:[n,d], to:[n,d], fromS:'a/b', toS:'c/d'} */
  const FRAC = (() => {
    const TAIL = '[(（]\\s*(\\d+)\\s*\\/\\s*(\\d+)\\s*(?:→|->|⇒|=>|➜)\\s*(\\d+)\\s*\\/\\s*(\\d+)\\s*[)）]';
    const re = (head, flags) => new RegExp(head + TAIL, flags || '');
    const of = (m, i) => ({ from: [+m[i], +m[i + 1]], to: [+m[i + 2], +m[i + 3]], fromS: m[i] + '/' + m[i + 1], toS: m[i + 2] + '/' + m[i + 3] });
    /* [이름, 글] 목록 — 포텐셜(자리만 있는 ph 는 빼고) · 전용 · (opt.ability) 특성 · (opt.items) 소지품 */
    const texts = (m, opt) => {
      opt = opt || {};
      if (!m) return [];
      const L = [
        ...(m.pots || []).filter(p => p && p.name && !p.ph).map(p => [p.name, p.eff]),
        ...(m.excl ? [[m.excl.name, m.excl.eff]] : []),
        ...(m.exclX || []).filter(Boolean).map(x => [x.name, x.eff])
      ];
      if (opt.ability) L.push([m.ability, m.abilityEff]);
      if (opt.items) L.push([m.item, m.itemEff], ...(m.items2 || []).filter(x => x && x.item).map(x => [x.item, x.itemEff]));
      return L.filter(x => x[0] && x[1]);
    };
    return { re, of, texts };
  })();
  /* 11-23 망령 「「나이트헤드」가 「타입 : 물, 고스트」에게 위력이 강화(1/3→1/2)된다. 그리고 이런 것도」 — 글로 읽는다:
    쓰는 쪽의 특성 · 포텐셜 글에 「기술」이 (「타입 : X」에게) 위력이 강화(a/b→c/d) 가 있으면, 그 기술의 비례 대미지 분수 a/b 를 c/d 로 바꾼다. 타입이 적혀 있으면 받는 쪽이 그 타입일 때만. */
  function fracUp(texts, mvName, tys, ops) {
    try {
      const nm = String(mvName || '').replace(/\s/g, '');
      const ko = (tys || []).map(t => TYPE_KO[t] || t);
      const fr = x => String(x).replace(/\s/g, '');
      for (const tx of texts || []) {
        const t = String((tx && tx.eff != null ? tx.eff : tx) || '').replace(/<br\s*\/?>/gi, '\n');
        const re = FRAC.re(
          '[「『]([^」』:]+)[」』](?:이|가|의)\\s*(?:「타입\\s*:\\s*([^」]+)」\\s*에게\\s*)?(?:위력|회복량)(?:이|을)\\s*강화\\s*',
          'g'
        );
        let m;
        while ((m = re.exec(t))) {
          if (m[1].replace(/\s/g, '') !== nm) continue;
          if (
            m[2] &&
            !m[2]
              .split(/[,·\/、]/)
              .map(y => y.trim())
              .filter(Boolean)
              .some(y => ko.includes(y))
          )
            continue;
          const { fromS: from, toS: to } = FRAC.of(m, 3);
          let hit = false;
          const out = (ops || []).map(o => {
            if (o && (o.k === 'dmg' || o.k === 'heal') && fr(o.value) === from) {
              hit = true;
              return Object.assign({}, o, { value: to });
            }
            return o;
          });
          if (hit) return { ops: out, from, to, name: (tx && tx.name) || '', types: m[2] || '' };
        }
      }
    } catch (e) {}
    return null;
  }
  function noindUse(m, kind, q) {
    const e = noindHit(m, kind, q);
    if (!e) return '';
    if (e.uses > 0) {
      e.uses--;
      if (e.uses === 0) m.fx.noind = m.fx.noind.filter(x => x !== e);
    }
    return e.name || '비례 무시';
  } /* 강제 교대 무시(switch)는 「비례 대미지 무시」에 딸려 오지 않는다 */
  /* 11-29 망령 「보스 회복 반감도 적용 시켜줘」 → 보스 = 레이드 배틀이 걸린 포켓몬(m.raid.segments), 받는 회복은 모두 반감 —
    회복을 주는 곳(효과 · 지령 · 4식 · 기술 · 드레인 · 소지품 · 턴 종료)이 값을 이걸로 줄인다. HP 창에서 손으로 넣는 회복은 그대로. 돌려줌 {v, why} 또는 null */
  /* 11-29 00:29 망령 「주인의 호령 회복은 예외로 두자」: 반감하지 않는 회복 (src = 효과 이름) */
  const HEAL_CUT_FREE = [/주인의\s*호령/];
  /* 12-05 망령 「데이터 공개 — 만들어서 자동화」: 구문 「공개 [자신|아군1체|아군전체]」 — 대상의 데이터를 상대 트레이너 모두에게 전체 해석한 것처럼 보이게 한다.
    공개 = 스스로 보여 주는 것이라 해석 차단을 뚫고, 상대의 「해석했을 때」 대신 이쪽의 「데이터가 공개되었을 때」(om:dexreveal)를 부른다.
    「상대해석」 = 「상대는 자신의 데이터를 해석한다(해석시킨다)」 — 상대가 효과로 해석한 것과 같다 (해석 차단에 막히고 상대의 「해석했을 때」가 발동) */
  /* 12-05 망령 「해석 됐다곤 뜨는데 해석은 안 되는」: 효과로 해석하는 쪽 = 효과 주인의 트레이너. 효과를 돌리는 화면(ctx.viewer)은 상대 자리일 수 있다
    (상대 화면이 시합 개시 · 등장을 돌릴 때 — 비독 『변장자의 관찰』이 로르 샤흐트 몫으로 들어가 자기 포켓몬 설구를 해석했다) */
  function fxDexViewer(self, ctx) {
    return (self && self.tid) || ctx.viewer || '';
  }
  function revealViewers(b, self) {
    const mine = teamOf(b, self);
    return Object.values((b && b.trainers) || {})
      .filter(t => t && t.id && teamOf(b, { tid: t.id, side: t.side }) !== mine)
      .map(t => t.id);
  }
  async function revealRun(ts, vws, op, name, self) {
    const by = { free: true, quiet: true, by: name, byMid: (self && self.id) || '' };
    for (const tg of ts) {
      for (const vw of vws)
        await window.OM_DEX_UI.analyze(vw, tg.id, Object.assign({}, by, op.asDex ? { via: 'fx' } : { forced: true, reveal: true, via: 'reveal' }));
      if (!op.asDex) window.dispatchEvent(new CustomEvent('om:dexreveal', { detail: { mid: tg.id, by: name, byMid: by.byMid } }));
    }
  }
  /* 12-05 망령 「②【야생】/자신이 받는 비례 대미지(회복)를 반감한다」(두목의 특권 · 차원의 특권): 구문 「비례무시 반감 회복」 = 비례 대미지 반감 + 비례 회복 반감.
    드레인(준 대미지에 비례)은 비례 회복이 아니라서 빼고, 레이드 반감과 겹쳐도 한 번만 반감한다 */
  function healCutWhy(m, src) {
    const raid = m.raid && +m.raid.segments > 0 && !(src && HEAL_CUT_FREE.some(re => re.test(String(src))));
    if (raid) return '레이드 보스 회복 반감';
    if (src === '드레인') return '';
    const e = noindHit(m, 'half');
    return e && e.kind === 'half' && e.heal ? `비례 회복 반감 — ${e.name || '비례 반감'}` : '';
  }
  function healCut(m, v, src) {
    if (!m || !(+v > 0)) return null;
    const why = healCutWhy(m, src);
    return why ? { v: Math.max(1, Math.floor(+v / 2)), why } : null;
  }
  /* 11-29 망령 「비례 대미지 반감 자동화 안 된 듯」(그란돈 『차원의 특권』 ② 자신이 받는 비례 대미지를 반감한다): 구문 「비례무시 반감」 —
    비례 대미지를 주는 곳(턴 종료 상태 · 날씨 · 설치기 · 소지품 · 반동 · 효과의 대미지)이 이걸로 값을 줄인다. 돌려줌 {v, name} 또는 null */
  function indHalf(m, v) {
    const e = noindHit(m, 'half');
    if (!e || e.kind !== 'half') return null;
    return { v: Math.max(1, Math.floor(+v / 2)), name: e.name || '비례 반감' };
  }
  /* 비례무시 · 비례 반감 · 비례 빈사 막기를 보지 않는 대미지 — 체력 소비(cost · 11-23)와 「기술 대미지로 취급」하는 기술(asMove · 12-27) */
  function skipsIndirect(op) {
    return !!(op.cost || op.asMove);
  }
  /* 12-27 망령(결정 카드 「배리어에 막히게」 · 「응 막히게」): 비례 대미지 기술 · 일격필살 · 포텐셜 구문의 대미지도 레이드 배리어에서 멈춘다.
    웹툴이 시작할 때 useBarrier 로 { of(m) → 배리어 HP, hit(m, 배리어, lines) → 깨짐 처리, hurt(m, v) → 배리어까지만 깎기 } 를 맡긴다(engine/field.js 와 같은 꼴). 체력 소비는 막지 않는다 */
  let BARRIER = null;
  function useBarrier(barrier) {
    BARRIER = barrier || null;
  }
  function raidBarrier(op, m) {
    return BARRIER && !op.cost ? +BARRIER.of(m) || 0 : 0;
  }
  /* 구문이 아닌 대미지(회복반전 · 소지품)를 넣는다. 돌려줌 { d: 깎인 양, stop · broke: 로그에 붙일 말 } — 12-27 망령(결정 카드 「전부 막기」) */
  function landHit(m, v) {
    if (BARRIER && BARRIER.hurt) return BARRIER.hurt(m, v);
    const d = Math.max(0, Math.min(v, m.hp.cur));
    m.hp.latest = m.hp.cur;
    m.hp.cur -= d;
    return { d, stop: '', broke: '' };
  }
  function noindName(m, kind) {
    for (const e of (m.fx && m.fx.noind) || []) {
      if (itemOff(m, e)) continue;
      if (hasCond(e) || e.pc) continue;
      if (e.kind === kind || (e.kind === '' && kind !== 'switch' && kind !== 'freesw')) return e.name;
    }
    const hit = noindHit(m, kind); /* 12-25 조건이 붙은 줄(자진설치:오로라베일 …)이 막았을 때도 이름을 적는다 */
    return (hit && hit.name) || '';
  }
  /* 10-22 망령: 포켓몬마다 상태 변화 사양 바꾸기 — 시트(포텐셜 · 전용 · 특성 · 소지품)에 적어 둔 것만, 배틀 중엔 손대지 않는다.
    ① 효과 글: 『수선녀의 요술』 「아쿠아링」에 의한 회복량을 강화(1/8 → 1/6)한다 처럼 「상태」 … (a/b → c/d)
    ② 자동화 구문: 상태수정 아쿠아링 1/6
    돌려줌 {n,d,name} 또는 null. 턴 종료 처리(field.js)가 아쿠아링 · 뿌리박기 · 독 · 화상 … 의 비율을 이걸로 바꾼다 */
  const RE_STMOD = FRAC.re(
    '「([^」]+)」\\s*(?:상태\\s*)?(?:에\\s*의한|에\\s*따른|로\\s*인한|으로\\s*인한|의)[^(（\\n]{0,24}',
    'g'
  ); /* 묶음: 1 상태 이름 · 2~5 분수(FRAC.of(r,2)) */
  function stMod(m, en) {
    if (!m || !en) return null;
    for (const k in m.auto || {})
      for (const op of (m.auto[k] || {}).ops || []) if (op && op.k === 'stmod' && op.st === en) return { n: +op.n, d: +op.d, name: k };
    for (const [name, eff] of FRAC.texts(m, { ability: 1, items: !itemsDead(m) }))
      for (const r of String(eff).matchAll(RE_STMOD)) {
        const to = FRAC.of(r, 2).to;
        if (stEn(r[1]) === en && to[1] > 0) return { n: to[0], d: to[1], name: String(name).replace(/『|』/g, '') };
      }
    /* 11-26 375 망령 「회복량이던 비례 대미지던 강화하는 경우가 좀 있어」 — 아군 범위: 같은 편 필드의 다른 포켓몬 글이 「아군의 「X」 …(a/b→c/d)」 꼴이면 그 상태에 걸린 이 포켓몬에게도 (마르타 『물가의 성녀』 — 아군의 「환희의노래」 상태의 회복량 1/16→1/8) */
    try {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      for (const o of Object.values(B0.mons || {})) {
        if (!o || o.id === m.id || o.side !== m.side || !o.entry || !(o.hp && +o.hp.cur > 0)) continue;
        for (const p of [].concat(o.pots || [], o.excl ? [o.excl] : [], o.exclX || [])) {
          if (!p || !p.name || p.ph) continue;
          for (const ln of String(p.eff || '')
            .replace(/<br\s*\/?>/g, '\n')
            .split(/\n|(?=[①②③④⑤])/))
            for (const r of ln.matchAll(RE_STMOD)) {
              const to = FRAC.of(r, 2).to;
              if (stEn(r[1]) !== en || !(to[1] > 0)) continue;
              if (!/아군(?:의|에게|이|\s*전체)/.test(ln.slice(0, r.index))) continue;
              return { n: to[0], d: to[1], name: `${o.name} ${String(p.name).replace(/『|』/g, '')}` };
            }
        }
      }
    } catch (e) {}
    return null;
  }
  function floating(m) {
    const f = m.fx && m.fx.float;
    if (!f) return false;
    const t = curTurn();
    return !(f.until >= 0 && t > f.until);
  }
  function curTurn() {
    return +((((window.OM_APP || {}).ST || {}).state || {}).battle || {}).turn || 0;
  }
  function modDesc(e) {
    const parts = [];
    if (e.types && e.types.length) parts.push(e.types.map(t => TYPE_KO[t] || t).join('·'));
    else parts.push('모든 타입');
    if (e.cat === 'physical') parts.push('물리');
    if (e.cat === 'special') parts.push('특수');
    if (e.cat === 'status') parts.push('변화기');
    if (e.fm) parts.push('상대 기술 자체(누구에게 맞든)');
    if (e.uniq) parts.push('【유일】' + (e.uniq === 1 ? '' : ` 『${e.uniq}』`));
    if (e.eff === 'super') parts.push('효과 굉장');
    if (e.eff === 'weak') parts.push('효과 별로');
    if (e.eff === 'normal') parts.push('상성 1배');
    if (e.rng === 'single') parts.push('단일기');
    if (e.rng === 'multi') parts.push('전체기');
    if (e.sb === 'stab') parts.push('타입 일치');
    if (e.sb === 'nonstab') parts.push('타입 비일치');
    if (e.tg && e.tg.length) parts.push('「' + e.tg.join('」「') + '」 기술');
    if (e.pmin) parts.push('위력 ' + e.pmin + ' 이상');
    if (e.pmax) parts.push('위력 ' + e.pmax + ' 이하');
    if (e.stk) parts.push('비축 카운터 ' + (e.stk.lo ? '≤' : '≥') + e.stk.v);
    if (e.ro && e.ro.length) parts.push('『' + e.ro.join('』『') + '』 상대');
    if (e.br && e.br.length) parts.push(e.br.map(r => r.raw).join(' '));
    if (e.st === 'def') parts.push('【수세】');
    if (e.st === 'off') parts.push('【공세】');
    if (e.cg) parts.push(+e.cg < 0 ? '급소에 맞기 쉬움 C+' + -e.cg : '급소 방호 ' + e.cg);
    if (e.cr) parts.push('급소 C+' + e.cr);
    if (e.cx === 'sure') parts.push('확정 급소');
    if (e.cx === 'none') parts.push('급소에 맞지 않음');
    if (e.ed) parts.push('그 기술로 「빈사」 되지 않음');
    if (e.df) parts.push(+e.df === 2 ? '기술로 받을 대미지를 자신의 행동 뒤로 미룸' : '「빈사」가 될 대미지를 자신의 행동 뒤로 미룸');
    if (e.mv && e.mv.length) parts.push('「' + e.mv.join('」「') + '」만');
    if (e.ft && e.ft.length) parts.push('상대 ' + e.ft.map(t => TYPE_KO[t] || t).join('·') + ' 타입');
    if (+e.acc && +e.acc !== 1) parts.push('명중 ×' + e.acc);
    {
      const x = {};
      for (const k of [
        'cs',
        'os',
        'wx',
        'trn',
        'hs',
        'rc',
        'al',
        'oa',
        'ob',
        'rk',
        'sure',
        'phit',
        'it',
        'iw',
        'il',
        'feg',
        'tmu',
        'sc',
        'nx',
        'fab',
        'tm',
        'ab',
        'dx',
        'ndx',
        'dg',
        'oni',
        'fmn',
        'odx',
        'edx',
        'mr',
        'ks',
        'h1',
        'ork',
        'tmv',
        'xmv',
        'pr'
      ])
        if (e[k] != null) x[k] = e[k];
      const cs = condStr(x).trim();
      if (cs) parts.push(cs);
    }
    if (e.pset) parts.push('위력 = ' + e.pset);
    if (e.pc) parts.push((e.pcl || e.pc + '%') + ' 판정마다');
    const dur = e.uses > 0 ? '남은 ' + e.uses + '회' : e.turn >= 0 ? '이번 턴' : e.until >= 0 ? e.until - curTurn() + 1 + '턴' : '해제 전까지';
    return `「${e.name}」 ${e.kind === 'boost' ? '위력 강화' : e.kind === 'eva' ? '회피 강화' : '위력 완화'} ×${e.v} (${parts.join(' / ')} / ${dur})`;
  }

  /* ── 조각 05_attack_read.js — 공격 계산이 읽는 것 (강화 · 완화 · 급소 · 조건) ── */
  /* ===== 공격 계산이 읽는 것: 강화(공격 쪽)·완화(받는 쪽)·급소 ===== */
  function liveMods(m) {
    return onceUnique(heldMods(m));
  }
  /* 지금 살아 있는 강화 · 완화 · 회피 줄 전부 (겹친 고유까지) */
  function heldMods(m) {
    const t = curTurn();
    return ((m.fx && m.fx.mods) || []).filter(
      e => !(e.uses === 0) && !(e.turn >= 0 && e.turn < t) && !(e.until >= 0 && t > e.until) && !itemOff(m, e)
    );
  }
  /* 12-22 망령 「한 번만 걸리게 고치기」: 트레이너 고유의 「아군전체」 상시 배율은 그 트레이너의 포켓몬마다 걸려 와서 필드에 2체면 두 번 곱해졌다(1.33 → 1.77).
    같은 트레이너의 같은 줄(uqT)은 하나만 센다 — 걸린 기록은 둘 다 남겨서, 한 체가 나가도 남은 포켓몬의 것이 이어진다 */
  function onceUnique(list) {
    const seen = new Set();
    return list.filter(e => {
      if (!e.uqT) return true;
      const id = [e.uqT, e.kind, String(e.key).replace(' ← ' + e.src, '')].join('|');
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }
  function matchMod(e, q) {
    /* q: {types[], cat('물리'|'특수'|'변화'), eff(mult), single, stab, tags[], pow, roles[], egg, stance} */
    if (e.types.length && !(q.types || []).some(t => e.types.includes(t))) return false;
    if (e.cat === 'physical' && q.cat !== '물리') return false;
    if (e.cat === 'special' && q.cat !== '특수') return false;
    if (e.cat === 'status' && q.cat !== '변화') return false;
    if (e.eff === 'super' && !(q.eff > 1)) return false;
    if (e.eff === 'weak' && !(q.eff < 1 && q.eff > 0)) return false;
    if (e.eff === 'normal' && q.eff !== 1) return false;
    if (e.rng === 'single' && q.single === false) return false;
    if (e.rng === 'multi' && q.single !== false) return false;
    if (e.sb === 'stab' && !q.stab) return false;
    if (e.sb === 'nonstab' && q.stab) return false;
    if (e.tg && e.tg.length && !(q.tags || []).some(t => e.tg.includes(t))) return false;
    if (e.pmin && !(q.pow >= e.pmin)) return false;
    /* 11-29: 위력이 없는(0 · 「-」) 기술은 「위력 N 이하」에 들지 않는다 — 비례무시 쪽(위력≤ 조건)과 같게 */
    if (e.pmax && !(q.pow > 0 && q.pow <= e.pmax)) return false;
    if (e.ro && e.ro.length && !(q.roles || []).some(r => e.ro.includes(r))) return false;
    if (e.eg && !(q.egg || []).some(g => e.eg.split(',').includes(g))) return false;
    /* 11-08: 기술 이름 조건(기술:) · 상대 타입 조건(상대타입: — 위력 강화는 맞는 쪽, 완화 · 회피는 때리는 쪽 타입) */
    if (e.rc && !q.recoil) return false; /* 11-09 반동기 (이판사판) — q.recoil = 반동 대미지가 있는 기술 */
    if (e.mv && e.mv.length) {
      const nm = x => String(x || '').replace(/\s/g, '');
      if (!e.mv.some(x => nm(x) === nm(q.move))) return false;
    }
    if (e.ft && e.ft.length) {
      const ft = e.kind === 'boost' ? q.defTypes || [] : q.atkTypes || [];
      if (!ft.some(t => e.ft.includes(t))) return false;
    }
    /* 10-26 망령: 【수세】 = 효과를 가진 쪽이 공격을 지시받지 않았을 때, 【공세】 = 그 상대(대상)가 공격을 지시받지 않았을 때.
     q.atkAtk · q.defAtk = 공격하는 쪽 · 맞는 쪽이 이번 턴 공격을 지시받았나 (오레마스가 공개된 지시로 채운다). 없으면 예전처럼 따지지 않는다 */
    if (e.st && (q.atkAtk !== undefined || q.defAtk !== undefined)) {
      const hold = e.kind !== 'boost' ? !!q.defAtk && !q.defKeep : !!q.atkAtk && !q.atkKeep,
        /* 11-06 수세유지: q.atkKeep · q.defKeep = 그 쪽이 【수세】를 지킨 채 공격 (자신의 【수세】만 — 상대의 【공세】 판정은 그대로) */ other =
          e.kind !== 'boost' ? !!q.atkAtk : !!q.defAtk;
      if (e.st === 'def' && hold) return false;
      if (e.st === 'off' && other) return false;
    } else if (e.st && q.stance && e.st !== q.stance) return false;
    return true;
  }
  /* 11-09 망령 「A·B·E 다 고치기」: 위력 · 완화 · 회피 줄의 그때그때 조건 — own = 효과를 가진 쪽, oth = 그 상대.
   상태:X (자신이 X 상태) · 상대상태:X · 날씨:X,Y (만능우산 · 에어록 · 날씨부정이면 날씨 없음, 눈=싸라기눈, 큰가뭄=맑음, 큰비=비, 깊은밤=밤) · 필드:X (필드 · 룸 · 필드의 상태 이름) · HP≤a/b · HP≥a/b · 아군공격 */
  function wxNow(m) {
    const w = (fieldNow().weather || {}).type;
    if (!w) return '';
    if (m && holds(m, '만능우산')) return '';
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    if (Object.values(B0.mons || {}).some(x => x && x.entry && x.hp && x.hp.cur > 0 && /에어록|날씨부정/.test(String(x.ability || '')))) return '';
    return w;
  }
  const WX_EQ = { 싸라기눈: '눈', 큰가뭄: '맑음', 큰비: '비', 깊은밤: '밤' };
  const wxK = x => {
    x = String(x || '').replace(/\s/g, '');
    return WX_EQ[x] || x;
  };
  function trnNow(x) {
    const f = fieldNow();
    const k = String(x || '').replace(/\s/g, '');
    const t = String((f.terrain || {}).type || '').replace(/\s/g, '');
    if (t && (t === k || t === k + '필드' || t.replace(/필드$/, '') === k)) return true;
    if (+((f.etc || {})[k] || 0) > 0) return true;
    const r = f.rooms || {};
    if (+(r[k] || 0) > 0 || (r[k] && typeof r[k] === 'object' && +(r[k].count || 0) > 0)) return true;
    return false;
  }
  let SYN_DEPTH = 0;
  function dynOk(e, own, oth, q) {
    if (!e) return true;
    if (e.syn) {
      if (!own || SYN_DEPTH) return false;
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      SYN_DEPTH++;
      try {
        if (!syncPairs(B0, own).a.has(own.id)) return false;
      } finally {
        SYN_DEPTH--;
      }
    }
    /* 11-23 조건 토큰 「상태:하늘위」 · 「상대상태:하늘위」 = 구문 「하늘위」로 떠 있는 동안 (말레니아 『물새 난격』 「하늘 위에 떠있을 때」) */ const hs =
      (m, k) => (k === 'Fly' || k === '하늘위' ? !!(m && (hasSt(m, 'Fly') || floating(m))) : hasSt(m, k));
    const stateOk = (m, want) => (String(want)[0] === '!' ? !hs(m, String(want).slice(1)) : hs(m, want));
    if (e.cs && !stateOk(own, e.cs)) return false;
    if (e.os && !stateOk(oth, e.os)) return false;
    if (e.obd && !bondOf(oth)) return false;
    if (e.sbd && !bondOf(own)) return false;
    if (e.cst && !(hs(own, e.cst) && +((own && own.stOn) || {})[e.cst] === curTurn())) return false;
    if (e.tron && !traitOn(own, e.tron)) return false;
    if (e.pos && !(q && q.front != null && (e.pos === 'front') === !!q.front)) return false;
    for (const r of e.sc || []) {
      const v = +((own && own.states) || {})[r.st];
      if (!(v > 0) || (r.o === 'eq' ? v !== r.v : r.o === 'le' ? v > r.v : v < r.v)) return false;
    }
    {
      const nq = x => String(x || '').replace(/\s/g, '');
      if (e.oeg && e.oeg.length && !(oth && [].concat(oth.egg || []).some(g => e.oeg.map(nq).includes(nq(g))))) return false;
      if (e.oab && e.oab.length && !(oth && e.oab.map(nq).includes(nq(oth.ability)))) return false;
      if (e.onm && e.onm.length && !(oth && e.onm.map(nq).includes(nq(oth.name)))) return false;
      if (e.anm && e.anm.length) {
        const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
        if (
          !Object.values(B0.mons || {}).some(
            x => x && own && x.id !== own.id && x.entry && x.hp && x.hp.cur > 0 && x.side === own.side && e.anm.map(nq).includes(nq(x.name))
          )
        )
          return false;
      }
    }
    if (e.wx && e.wx.length) {
      const w = wxK(wxNow(own));
      if (!w || !e.wx.some(x => wxK(x) === w)) return false;
    }
    if (e.trn && !trnNow(e.trn)) return false;
    if (e.hl || e.hg) {
      const h = own && own.hp;
      if (!h || !(+h.max > 0)) return false;
      const r = +h.cur / +h.max;
      if (e.hl && r > e.hl + 1e-9) return false;
      if (e.hg && r < e.hg - 1e-9) return false;
    }
    if (e.al && !(own && oth && own.id !== oth.id && own.side && own.side === oth.side)) return false;
    if (e.foe && !(own && oth && own.id !== oth.id && own.side !== oth.side)) return false;
    /* 12-11 망령 「카렌 고유로 정답 맞췄는데 C+3 자동으로 적용 안된」(『목숨을 바친 맹세』 ② 「선언한 기술을 내보낸 포켓몬에게」): 지정한 기술을 이번 턴 내보냈으면 됐다 —
       그 기술의 대상이 나(own)였는지는 보지 않는다 (전엔 「나에게 내보낸 상대」만 받아, 다른 포켓몬을 친 『신속』에 C+3 가 안 붙었다) */
    if (e.dmv) {
      const lm = oth && oth.lastMove;
      if (typeof e.dmv !== 'string' || !lm || String(lm.name || '').replace(/\s/g, '') !== e.dmv.replace(/\s/g, '') || +lm.turn !== curTurnB())
        return false;
    }
    return xOk(e, own, oth, q);
  }
  /* 11-09 감우 (54 작업 B·A·C 「조건 토큰을 한 곳에서」): 위력/완화 줄에만 있던 조건 토큰을 비례무시 · 강화무시 · 추가효과 · 우선도에도 — 낱말 하나를 읽어 op 에 적는다 (읽었으면 true).
    새 토큰: 자진설치:X · 적진설치:X (그 편 설치물 · 장벽) · 랭크:급소≥2 · 랭크:방어≥2 (급소 = 이번 기술의 급소 랭크 C+N) · 필중기 · 소지품:X (자신) · 이계:이름 (전개 중인 이계 · 필드 · 스타디움 이름) ·
    턴:N배수 · 특성:X (자신의 특성) · 해석됨 (자신이 상대에게 해석됨) · 상대해석됨 (상대를 우리 편이 해석함) · 적진해석됨 (적진에 우리 편이 해석한 상대가 있음, 11-21) · 자신역할:X */
  const RK_KO = {
    급소: 'critical',
    공격: 'attack',
    방어: 'defense',
    특공: 'specialattack',
    특방: 'specialdefense',
    스피드: 'speed',
    명중: 'accuracy',
    회피: 'evasion'
  };
  const SPC_RE =
    /^(?:타임|해석됨|미해석|상대해석됨|적진해석됨|변장중|지역[:：]|이계[:：]|필드특성[:：]|아군특성[:：]|날씨[:：]|필드[:：]|상태[:：]|자세[:：]|폼[:：])/; /* 수세유지 줄에 붙일 수 있는 조건 낱말 (그 밖의 낱말은 예전대로 기술 이름) */
  function condTok(w, op) {
    let m;
    /* 11-27 망령 「대치가 이어지는 동안」: 「동조중」 = 이 효과를 가진 포켓몬이 지금 【동조】 대치 중일 때만 (풀리면 꺼지고, 다시 맞서면 켜진다) */
    if (w === '동조중') {
      op.syn = 1;
      return true;
    }
    const sp = s =>
      s
        .split(/[,·]/)
        .map(x => x.trim())
        .filter(Boolean);
    if ((m = w.match(/^기술[:：](.+)$/))) {
      op.mv = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^상대타입[:：](.+)$/))) {
      op.ft = m[1]
        .split(/[,/·]/)
        .map(x => KO_TYPE[x.trim()] || x.trim())
        .filter(Boolean);
      return true;
    }
    /* 11-28 망령 「특성 대상을 확인하는 기능이 없다고?」: 상대특성:미라 = 상대(대상)가 그 특성일 때 (다키야샤히메 『해골조술의 반역』) */
    if ((m = w.match(/^상대특성[:：](.+)$/))) {
      op.oab = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^상대상태[:：](.+)$/))) {
      op.os = stEn(m[1]) || m[1];
      return true;
    }
    /* 12-01 망령 「상태 이상이 아닐 때 — 본인이 상태 이상이 아닐 때도 있는게 좋겠다」: 상태아님:X · 상대상태아님:X (X = 이상 이면 상태 이상 아무것도 없을 때).
       같은 칸(cs · os)에 「!」를 앞에 붙여 담는다 — dynOk 의 stateOk 가 뒤집어 읽는다 (다키야샤히메 『백골야행』이 백귀야행의 2배와 겹치지 않게) */
    if ((m = w.match(/^(상대)?상태아님[:：](.+)$/))) {
      op[m[1] ? 'os' : 'cs'] = '!' + (stEn(m[2]) || m[2]);
      return true;
    }
    /* 12-10 망령 (쿨레르보 『유대 끊기』 「『유대』를 가진 상대에게」 · 『근친살검의 격노』 「「난동부리기」 상태가 된 턴」):
      상대유대 · 자신유대 = 『유대』 포텐셜(이름이 「…유대」 — 사랑의 유대 · 영혼의 유대)을 가졌을 때 · 상태된턴:X = 자신이 이번 턴에 그 상태가 되었을 때 (그 턴만) */
    /* 12-10 망령 (라게르타 『바이키리의 용맹』 「「특성 : 여장부기질」이 발동중일 때」): 특성발동중:X = 자신의 그 특성 조건부 배율이 지금 켜져 있을 때 */
    if ((m = w.match(/^특성발동중[:：](.+)$/))) {
      op.tron = m[1].trim();
      return true;
    }
    if (w === '상대유대' || w === '자신유대') {
      op[w === '상대유대' ? 'obd' : 'sbd'] = 1;
      return true;
    }
    if ((m = w.match(/^상태된턴[:：](.+)$/))) {
      op.cst = stEn(m[1].trim()) || m[1].trim();
      return true;
    }
    /* 11-23 밤 감우 259 망령 「「죽음의카운트 : 2」일 때 「섀도」 기술이 「상성 : 1배」가 된다 — 이쪽도」: 상태턴:죽음의카운트=2 (≤ · ≥ 도) = 자신의 그 상태 남은 턴(카운트)이 그 값일 때 */
    if ((m = w.match(/^상태턴[:：]([^=≤≥<>]+)(=|≤|≥|<=|>=)(\d+)$/))) {
      const k = stEn(m[1].trim()) || m[1].trim();
      op.sc = (op.sc || []).concat([{ st: k, o: m[2] === '=' ? 'eq' : /≤|<=/.test(m[2]) ? 'le' : 'ge', v: +m[3] }]);
      return true;
    }
    if ((m = w.match(/^상태[:：](.+)$/))) {
      op.cs = stEn(m[1]) || m[1];
      return true;
    }
    /* 12-05 망령 「만들어」 (하시히메 『질투희의 희열』 「아군이 「화상」 상태일 때」): 아군상태:화상 = 필드 위 같은 편(자신 포함)에 그 상태인 포켓몬이 살아 있을 때 */
    if ((m = w.match(/^아군상태[:：](.+)$/))) {
      op.ast = stEn(m[1]) || m[1];
      return true;
    }
    /* 12-05 망령 「만들어」 (따라큐 『수수께끼 탈』 「「특성 : 탈」이 발동하지 않았을 때」): 탈미발동 = 이 포켓몬의 탈이 아직 안 깨졌을 때 (웹툴 dsgUsed) */
    if (w === '탈미발동') {
      op.dsg0 = 1;
      return true;
    }
    /* 12-25 망령 「전용을 부른 그 베기부터 · 해당 턴만」 (유키야스 『해파참』): 전용턴 = 자신의 전용이 이번 턴에 발동했거나, 아직 안 써서 이번 기술이 부를 수 있을 때 (exclTurn) */
    if (w === '전용턴') {
      op.xpt = 1;
      return true;
    }
    /* 12-05 망령 「아탈란테는 왜 손으로」 (『마저궁의 저돌』 「「정면」에 내보내는 기술 · 「대각」에 내보내는 기술」): 정면대상 = 맞는 쪽이 같은 에리어(마주 보는 자리) · 대각대상 = 다른 에리어 (웹툴 q.front) */
    if (w === '정면대상' || w === '대각대상') {
      op.pos = w === '정면대상' ? 'front' : 'diag';
      return true;
    }
    /* 12-05 (날렵한 가고일 『가고일은 하늘에 있고』 「「타입 : 비행」일 때」): 자신타입:비행 = 이 효과를 가진 포켓몬이 지금 그 타입일 때 (여럿이면 그중 하나) */
    if ((m = w.match(/^자신타입[:：](.+)$/))) {
      op.mty = m[1]
        .split(/[,/·]/)
        .map(x => KO_TYPE[x.trim()] || x.trim())
        .filter(Boolean);
      return true;
    }
    if ((m = w.match(/^날씨[:：](.+)$/))) {
      op.wx = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^필드[:：](.+)$/))) {
      op.trn = m[1].trim();
      return true;
    }
    if ((m = w.match(/^HP([≤<≥>]=?)(\d+)\/(\d+)$/))) {
      /* 12-25 (타라스크 『석극룡의 석갑』 「HP<1/1」 — 가득일 때는 『익스펜션 : 드래곤』이 이미 걸려 두 번 곱해지던 것): 「<」 · 「>」 는 그 값 자신을 빼고 본다 */
      const strict = m[1].length === 1 && /[<>]/.test(m[1]) ? 1e-6 : 0;
      const fr = +m[2] / +m[3];
      if (/[≤<]/.test(m[1])) op.hl = fr - strict;
      else op.hg = fr + strict;
      op.hs = (op.hs || []).concat([m[1][0] + m[2] + '/' + m[3]]);
      return true;
    }
    if (w === '반동기') {
      op.rc = 1;
      return true;
    }
    if (w === '아군공격') {
      op.al = 1;
      return true;
    }
    /* 11-09 감우 57 (망령 「기술 지정」 — 카렌 『죽음을 각오한 저항』): 상대공격 = 다른 편이 친 것만 · 지정기술 = 선행 입력 때 고른 기술(기술지정 줄)을 이번 턴 내보낸 상대에게만 (12-11: 대상이 누구였든) */
    if (w === '상대공격') {
      op.foe = 1;
      return true;
    }
    if (w === '지정기술') {
      op.dmv = 1;
      return true;
    }
    if ((m = w.match(/^(자진|적진)설치[:：](.+)$/))) {
      op[m[1] === '자진' ? 'oa' : 'ob'] = sp(m[2]);
      return true;
    }
    if ((m = w.match(/^랭크[:：](급소|공격|방어|특공|특방|스피드|명중|회피)([≥>≤<])=?([+\-]?\d+)$/))) {
      op.rk = (op.rk || []).concat([{ s: RK_KO[m[1]], lo: /[≤<]/.test(m[2]) ? 1 : 0, v: +m[3] }]);
      return true;
    }
    if ((m = w.match(/^비축(?:카운터)?[:：]?([≥>≤<])=?(\d+)$/))) {
      op.stk = { lo: /[≤<]/.test(m[1]) ? 1 : 0, v: +m[2] };
      return true;
    } /* 11-18 비축≥2 = 자신의 비축 카운터 */
    if (w === '필중기') {
      op.sure = 1;
      return true;
    }
    /* 11-25 망령 (탄달로스 『도약살해자의 추격』 「따라가때리기 효과가 발동한 기술이 급소에 맞기 쉬워진다(C+3)」): 추격발동 = 이번 기술이 교대하려는 상대를 노린 따라가때리기로 나갔다 (행동 순서의 pursuitHit) */
    if (w === '추격발동') {
      op.phit = 1;
      return true;
    }
    /* 11-23 18시 망령 「「타임」이 발동한 턴 = 자기 트레이너가 타임을 쓴 턴」: 타임 = 자기 트레이너가 이번 턴에 묘수 「타임」을 썼다 · 필드특성:미라 = 필드 위(양쪽 · 자신 제외)에 그 특성인 포켓몬이 살아 있다 (묘지기) */
    if (w === '타임') {
      op.tmu = 1;
      return true;
    }
    if ((m = w.match(/^겹침없음[:：](.+)$/))) {
      op.nx = m[1].replace(/[『』「」_\s]/g, '');
      return true;
    }
    /* 겹침없음:하이블로커 = 그 이름의 「이번 턴」 줄(등장 때 건 ② 등)이 이미 걸려 있으면 이 줄은 쉰다 — 「②가 반드시 발동」이 본디 ②와 두 번 곱해지지 않게 */ if (
      (m = w.match(/^필드특성[:：](.+)$/))
    ) {
      op.fab = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^소지품[:：](.+)$/))) {
      op.it = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^이계[:：](.+)$/))) {
      op.iw = stageName(m[1]);
      return true;
    }
    /* 11-23 17:16 망령 「필드에 「무덤」 지역일 때 발동시키고 싶다」: 지역:무덤 = 전개 중인 필드 · 스타디움 · 이계의 「지역」 칸 (쉼표 · / · 가운뎃점으로 여럿 적었으면 그중 하나) */ if (
      (m = w.match(/^지역[:：](.+)$/))
    ) {
      op.il = m[1].replace(/[「」]/g, '').trim();
      return true;
    }
    /* 11-23 17:26 망령 「이 포텐셜은 적진에 「알그룹 : 인간형 (♀)」이 있어야만 발동할 수 있다」: 적진알그룹:인간형 · 적진알그룹:인간형(♀) = 필드 위 상대 편에 그 알 그룹(· 성별)인 포켓몬이 살아 있을 때 (판정할 때마다 본다) */ if (
      (m = w.match(/^(!)?적진알그룹[:：]([^()（）♂♀]+)(?:[(（]?(♂|♀)[)）]?)?$/))
    ) {
      op.feg = Object.assign(
        {
          e: m[2]
            .split(/[,·\/]/)
            .map(x => x.trim())
            .filter(Boolean),
          g: m[3] || ''
        },
        m[1] ? { neg: 1 } : {}
      );
      return true;
    } /* 앞에 ! = 없을 때 (포텐셜무효 !적진알그룹:인간형(♀) 동안 = 적진에 있어야만 이 포텐셜이 켜진다) */
    if ((m = w.match(/^턴[:：](\d+)배수$/))) {
      op.tm = +m[1];
      return true;
    }
    if ((m = w.match(/^특성[:：](.+)$/))) {
      op.ab = m[1].trim();
      return true;
    }
    if (w === '해석됨') {
      op.dx = 1;
      return true;
    }
    if (w === '미해석') {
      op.ndx = 1;
      return true;
    }
    if (w === '변장중' || w === '일루젼중') {
      op.dg = 1;
      return true;
    }
    if (w === '상대빈손') {
      op.oni = 1;
      return true;
    }
    if ((m = w.match(/^폼[:：](.+)$/))) {
      op.fmn = m[1].replace(/_/g, ' ').trim();
      return true;
    }
    /* 11-23 상대빈손 = 맞는 쪽이 소지품을 지니지 않음 · 폼:밤의이면 = 자신이 그 폼(모습)일 때 */ /* 11-23 변장중 = 「특성 : 일루젼」으로 다른 모습일 때 (거짓된 성녀) */ /* 11-23 미해석 = 자신의 데이터가 해석되어 있지 않을 때 (untraceable · 이중 생활) */ if (
      w === '상대해석됨'
    ) {
      op.odx = 1;
      return true;
    }
    if (w === '적진해석됨') {
      op.edx = 1;
      return true;
    } /* 11-21 적진해석됨 = 적진(필드 위 상대)에 우리 편이 해석한 포켓몬이 있다 */
    if ((m = w.match(/^자신역할[:：](.+)$/))) {
      op.mr = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^자세[:：](.+)$/))) {
      op.ks = m[1].trim();
      return true;
    } /* 지금 자세 (웹툴이 「자세」 기술을 쓰면 m.stance 에 남긴다) */
    if ((m = w.match(/^위력[≥>]=?(\d+)$/))) {
      op.pmin = +m[1];
      return true;
    }
    if ((m = w.match(/^위력[≤<]=?(\d+)$/))) {
      op.pmax = +m[1];
      return true;
    }
    if (w === 'HP=1' || w === 'HP1') {
      op.h1 = 1;
      return true;
    }
    if (w === 'HP가득') {
      op.hg = 1;
      op.hs = (op.hs || []).concat(['≥1/1']);
      return true;
    }
    if ((m = w.match(/^상대랭크[:：](급소|공격|방어|특공|특방|스피드|명중|회피)([≥>≤<])=?([+\-]?\d+)$/))) {
      op.ork = (op.ork || []).concat([{ s: RK_KO[m[1]], lo: /[≤<]/.test(m[2]) ? 1 : 0, v: +m[3] }]);
      return true;
    }
    if (w === '기술머신') {
      op.tmv = 1;
      return true;
    }
    if (w === '기능확장') {
      op.xmv = 1;
      return true;
    } /* 11-11 망령 코유키: 기능확장 = 이번 기술이 「기능 확장」(트레이너 · 포텐셜 · 소지품이 준 기술) · 분류최대 = 「물리기」「특수기」 중 대상에게 더 큰 대미지를 주는 쪽 (셸암즈 꼴 — 웹툴 공격 창이 고름) */
    /* 11-10 망령 「PT에 이 소지품을 든 포켓몬이 있는지 — 아르프 버섯 쪽에도」: PT에소지품:왕의징표석 = 이 트레이너 PT(필드+벤치, 자신 포함)에 그 소지품을 든 살아 있는 포켓몬이 있다 (조건 줄의 「조건 PT에소지품:X」와 같은 뜻 + 줄 끝 · ≥N · !) · ≥N = N체 이상 · 앞에 ! = 없거나 다 빈사 / 아군소지품:X = 필드 위 다른 아군이 들고 있다 */
    if ((m = w.match(/^(!)?PT에소지품[:：]([^≥]+?)(?:≥(\d+))?$/))) {
      op.pit = { n: sp(m[2]), c: m[3] ? +m[3] : 1, neg: m[1] ? 1 : 0 };
      return true;
    }
    /* 11-23 망령 「상대 PT에 【프라이드 : EX】가 있을 때」: 상대PT프라이드:EX · PT프라이드:B이하 (자기 PT, 자신 포함) · 앞에 ! = 없을 때 · ≥N = N체 이상 */
    /* 11-23 상대알그룹:인간형 (맞는 쪽 알 그룹) · 상대이름:X (맞는 쪽 이름) · 아군이름:X (필드 위 자기 편에 그 이름 — 자신 제외) */
    if ((m = w.match(/^상대알그룹[:：](.+)$/))) {
      op.oeg = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^상대이름[:：](.+)$/))) {
      op.onm = sp(m[1].replace(/_/g, ' '));
      return true;
    }
    if ((m = w.match(/^아군이름[:：](.+)$/))) {
      op.anm = sp(m[1].replace(/_/g, ' '));
      return true;
    }
    if ((m = w.match(/^(!)?(상대)?PT(?:에)?프라이드[:：]([^≥]+?)(?:≥(\d+))?$/)) && priSpec(m[3])) {
      op.ppr = { s: m[3], foe: m[2] ? 1 : 0, c: m[4] ? +m[4] : 1, neg: m[1] ? 1 : 0 };
      return true;
    }
    if ((m = w.match(/^아군소지품[:：](.+)$/))) {
      op.ait = sp(m[1]);
      return true;
    }
    if ((m = w.match(/^아군타입[:：](.+)$/))) {
      op.at = m[1]
        .split(/[,/·]/)
        .map(x => KO_TYPE[x.trim()] || x.trim())
        .filter(Boolean);
      return true;
    }
    if ((m = w.match(/^아군특성[:：](.+)$/))) {
      op.aab = sp(m[1]);
      return true;
    }
    /* 11-10 망령 「성별 체크 · 같은 타입」: 성별:♀ (자신) · 상대성별:♂ (수컷 · 암컷 · 무성 도) · 같은타입 (자신과 상대가 타입 하나라도 같음 — 투쟁심) · 다른타입 */
    if ((m = w.match(/^(상대)?성별[:：](.+)$/))) {
      const g = sp(m[2]).map(x => ({ 수컷: '♂', 암컷: '♀', 남: '♂', 여: '♀', '♂': '♂', '♀': '♀', 무성: '무성', '-': '무성' })[x] || x);
      op[m[1] ? 'og' : 'sg'] = g;
      return true;
    }
    if (w === '같은타입') {
      op.stp = 1;
      return true;
    }
    if (w === '다른타입') {
      op.stp = -1;
      return true;
    }
    /* 11-10: 자신을 뺀 필드 위 아군 중 하나라도 그 타입 · 특성 (플러스 · 마이너스 · 직렬 · 동충하초 …) */
    if ((m = w.match(/^(상대)?종족치[:：](HP|공격|방어|특공|특방|스피드)(<=|>=|==|[≤≥<>=])(.+)$/i))) {
      const r = brRhs(m[4], !!m[1]);
      if (!r) return false;
      op.br = (op.br || []).concat([
        {
          w: m[1] ? 'o' : 's',
          s: brSt(m[2]),
          o: { '<=': 'le', '≤': 'le', '>=': 'ge', '≥': 'ge', '<': 'lt', '>': 'gt', '=': 'eq', '==': 'eq' }[m[3]],
          r,
          raw: w.replace(/：/, ':')
        }
      ]);
      return true;
    } /* 11-10 종족치 랭크 조건 */
    /* 11-09 감우 55 (망령 「우선도 조건 토큰은 아군, 상대, +, - 전부 · 우선도 +2 이상 · -7 같이 숫자도」): [아군|상대]우선도+ / 우선도- / 우선도+2이상 / 상대우선도-7 / 우선도-3이하 — 기술을 쓰는 쪽이 이 효과 주인의 아군(자신 포함)인지 상대인지 · 그 기술의 우선도 (숫자 없으면 0보다 큰지 / 작은지) */
    if ((m = w.match(/^(아군|상대)?우선도[:：]?([+\-])(\d+(?:\.\d+)?)?(이상|이하)?$/))) {
      op.pr = (op.pr || []).concat([
        {
          w: m[1] === '아군' ? 'a' : m[1] === '상대' ? 'o' : '',
          s: m[2] === '-' ? -1 : 1,
          n: m[3] != null ? +m[3] : null,
          c: m[4] === '이상' ? 'ge' : m[4] === '이하' ? 'le' : ''
        }
      ]);
      return true;
    } /* 11-09 감우 54-D: 「기술머신」으로 내보낸 기술 (소지품 기능 확장) */
    return false;
  }
  const RK_SK = {};
  for (const k in RK_KO) RK_SK[RK_KO[k]] = k;
  /* 11-10 망령 「종족치 랭크 확인 · 상대와 자신의 랭크 비교」: 종족치:공격≤B (자신) · 상대종족치:HP≥A+ (상대) · 종족치:공격=상대 (같은 능력끼리) · 상대종족치:방어<공격 (오른쪽에 능력 이름만 쓰면 「반대편」의 그 능력 — 상대종족치면 자신의, 종족치면 상대의) · 자신X / 상대X 로 직접 지정도.
    판정할 때마다 지금 종족치(배틀 중 종족치변경 · 폼 체인지 · GM 변경 반영)로 등급을 매기고 사다리(E- … AAA+ · S · EX) 순서로 비교 — B+ 는 「B 이하」가 아니다 */
  const BR_KO = { HP: 0, 공격: 1, 방어: 2, 특공: 3, 특방: 4, 스피드: 5 };
  const BR_SK = ['HP', '공격', '방어', '특공', '특방', '스피드'];
  const brSt = x => BR_KO[/^hp$/i.test(x) ? 'HP' : x];
  const RANKL = [
    '-',
    'E-',
    'E',
    'E+',
    'D-',
    'D',
    'D+',
    'C-',
    'C',
    'C+',
    'B-',
    'B',
    'B+',
    'A-',
    'A',
    'A+',
    'AA-',
    'AA',
    'AA+',
    'AAA-',
    'AAA',
    'AAA+',
    'S',
    'EX'
  ];
  const RANK_LO = {
    'E-': 1,
    'E': 11,
    'E+': 31,
    'D-': 40,
    'D': 46,
    'D+': 55,
    'C-': 60,
    'C': 70,
    'C+': 81,
    'B-': 90,
    'B': 96,
    'B+': 105,
    'A-': 110,
    'A': 120,
    'A+': 131,
    'AA-': 140,
    'AA': 150,
    'AA+': 161,
    'AAA-': 170,
    'AAA': 180,
    'AAA+': 191,
    'S': 200,
    'EX': 256
  };
  function gradeV(v) {
    v = +v || 0;
    const S = window.OM_STATS;
    if (S && S.gradeOf) {
      const g = S.gradeOf(v);
      if (g && g !== '-') return g;
    }
    let g = '-';
    for (const k of RANKL.slice(1)) {
      if (v >= RANK_LO[k]) g = k;
      else break;
    }
    return g;
  }
  const rkIdx = g => {
    g = String(g || '')
      .toUpperCase()
      .replace(/^S[+\-]$/, 'S');
    const i = RANKL.indexOf(g);
    return i < 1 ? null : i;
  };
  function baseRk(m, i) {
    const b = Array.isArray(m && m.base) ? m.base : null;
    if (!b || i == null || b[i] == null) return null;
    return rkIdx(gradeV(+b[i]));
  }
  function brRhs(x, lo) {
    x = String(x || '').trim();
    const ri = rkIdx(x);
    if (ri != null) return { k: 'v', v: ri };
    const q = x.match(/^(자신|상대)?(HP|공격|방어|특공|특방|스피드)?$/i);
    if (!q || (!q[1] && !q[2])) return null;
    return { k: 'st', w: q[1] === '자신' ? 's' : q[1] === '상대' ? 'o' : lo ? 's' : 'o', s: q[2] ? brSt(q[2]) : null };
  }
  function brOk(list, own, oth) {
    for (const r of list || []) {
      const Lm = r.w === 'o' ? oth : own;
      if (!Lm) return false;
      const lv = baseRk(Lm, r.s);
      if (lv == null) return false;
      let rv;
      if (r.r.k === 'v') rv = r.r.v;
      else {
        const Rm = r.r.w === 'o' ? oth : own;
        if (!Rm) return false;
        rv = baseRk(Rm, r.r.s != null ? r.r.s : r.s);
        if (rv == null) return false;
      }
      if (!(r.o === 'le' ? lv <= rv : r.o === 'ge' ? lv >= rv : r.o === 'lt' ? lv < rv : r.o === 'gt' ? lv > rv : lv === rv)) return false;
    }
    return true;
  }
  /* 11-10 망령 「트랜스처럼 배틀 중 종족치 변경 — 해제되면 원래대로」: m.fx.bases 에 출처별로 바꾼 값을 두고, m.base0(처음 바꾸기 전 종족치) 위에 차례로 얹어 실수치 · 최대 HP 를 다시 계산. 모두 풀리면 base0 으로 */
  function setBase(m, nb) {
    if (!Array.isArray(m.base) || nb.join() === m.base.join()) return;
    const S = window.OM_STATS;
    m.base = nb.slice();
    if (S && S.gradeOf) m.ranks = nb.map(S.gradeOf);
    if (!(S && S.statsOf) || m.lv == null || !Array.isArray(m.stats)) return;
    const full = !!(m.hp && m.hp.cur >= m.hp.max),
      oldMax = m.hp ? +m.hp.max : 0;
    const st = S.statsOf(nb, m.iv, m.ev, m.lv);
    const raw = st.slice();
    (m.statCp || []).forEach((j, i) => {
      if (j != null && j !== '' && i > 0) st[i] = raw[+j];
    });
    (m.statAdd || []).forEach((v, i) => {
      if (+v) st[i] = Math.max(1, st[i] + +v);
    });
    if (m.statsOrig) {
      const o = m.statsOrig;
      m.stats = m.stats.map((v, i) => (v !== o[i] ? v : st[i]));
      m.statsOrig = st;
    } else m.stats = st; /* 실수치변경이 걸린 능력은 그 값을 지킨다 */
    if (m.hp) {
      m.hp.max = m.stats[0];
      m.hp.cur = +m.hp.cur <= 0 ? 0 : full ? m.hp.max : Math.max(1, Math.min(m.hp.max, +m.hp.cur + m.hp.max - oldMax));
    }
  }
  /* N랭크 = 알파벳 등급 하나 (C → B), 칸(- · 무 · +)은 유지하고 그 칸의 가장 낮은 값 — 제작기 시트 「종족치를 N랭크 상승」(gradeStep)과 같은 셈 */
  const GL = ['E', 'D', 'C', 'B', 'A', 'AA', 'AAA', 'S', 'EX'];
  function gradeStepV(v, n) {
    const g = gradeV(v);
    if (g === '-' || !n) return v;
    const sb = /\+$/.test(g) ? '+' : /-$/.test(g) ? '-' : '';
    const l = g.replace(/[+\-]$/, '');
    const li = GL.indexOf(l);
    if (li < 0) return v;
    const tl = GL[Math.max(0, Math.min(GL.length - 1, li + n))];
    if (tl === l) return v;
    const cand = [tl + sb, tl, tl + '-'].find(x => RANK_LO[x] != null);
    return cand ? RANK_LO[cand] : v;
  }
  /* 11-10 조건부 배율: 지금 조건(날씨 · 상태 · 아군 타입/특성 · 종족치 랭크 …)이 맞는 것만 곱한다 */
  function cmod(m, k) {
    const L = (m && m.fx && m.fx.cmults) || [];
    let v = 1;
    for (const e of L) {
      const x = +(e.stats || {})[k];
      if (!x || x === 1) continue;
      if (itemOff(m, e)) continue;
      try {
        if (!dynOk(e, m, null, {}) && !(e.alt && xOk(e.alt, m, null, {}))) continue;
      } catch (er) {
        continue;
      }
      v *= x;
    }
    return Math.round(v * 1000) / 1000;
  } /* 11-23 18시 alt = 「「X」 지역일 때 「특성 : Y」가 반드시 발동」이 붙인 또 하나의 조건 — 본디 조건이 안 맞아도 이쪽이 맞으면 켜진다 */
  function baseSync(m) {
    if (!m || !Array.isArray(m.base)) return;
    const L = (m.fx && m.fx.bases) || [];
    if (!L.length) {
      if (m.base0) {
        setBase(m, m.base0);
        delete m.base0;
      }
      return;
    }
    if (!m.base0) m.base0 = m.base.slice();
    const nb = m.base0.slice();
    for (const e of L) for (const i in e.v || {}) nb[+i] = Math.max(1, +e.v[i] || 1);
    setBase(m, nb);
  }
  const pmS = op => (op.pmin ? ' 위력≥' + op.pmin : '') + (op.pmax ? ' 위력≤' + op.pmax : '');
  function condStr(op) {
    let s = '';
    if (op.syn) s += ' 동조중';
    if (op.foe) s += ' 상대공격';
    if (op.dmv) s += ' 지정기술';
    if (op.mv && op.mv.length) s += ' 기술:' + op.mv.join(',');
    if (op.ft && op.ft.length) s += ' 상대타입:' + op.ft.map(t => TYPE_KO[t] || t).join(',');
    if (op.cs) s += stateWord('상태', op.cs);
    for (const r of op.sc || []) s += ' 상태턴:' + stKoW(r.st) + (r.o === 'eq' ? '=' : r.o === 'le' ? '≤' : '≥') + r.v;
    if (op.os) s += stateWord('상대상태', op.os);
    if (op.cst) s += ' 상태된턴:' + stKoW(op.cst);
    if (op.obd) s += ' 상대유대';
    if (op.sbd) s += ' 자신유대';
    if (op.tron) s += ' 특성발동중:' + op.tron;
    if (op.aeg) s += ' 아군알그룹:' + op.aeg.e.join(',') + (op.aeg.g ? '(' + op.aeg.g + ')' : '') + (op.aeg.bd ? '+유대' : '');
    if (op.oab && op.oab.length) s += ' 상대특성:' + op.oab.join(',');
    if (op.wx && op.wx.length) s += ' 날씨:' + op.wx.join(',');
    if (op.trn) s += ' 필드:' + op.trn;
    if (op.hs && op.hs.length) s += op.hs.map(x => ' HP' + x).join('');
    if (op.rc) s += ' 반동기';
    if (op.al) s += ' 아군공격';
    if (op.oa && op.oa.length) s += ' 자진설치:' + op.oa.join(',');
    if (op.ob && op.ob.length) s += ' 적진설치:' + op.ob.join(',');
    for (const r of op.rk || []) s += ' 랭크:' + RK_SK[r.s] + (r.lo ? '≤' : '≥') + r.v;
    if (op.stk) s += ' 비축' + (op.stk.lo ? '≤' : '≥') + op.stk.v;
    if (op.sure) s += ' 필중기';
    if (op.phit) s += ' 추격발동';
    if (op.it && op.it.length) s += ' 소지품:' + op.it.join(',');
    if (op.oeg && op.oeg.length) s += ' 상대알그룹:' + op.oeg.join(',');
    if (op.onm && op.onm.length) s += ' 상대이름:' + op.onm.map(x => x.replace(/\s/g, '_')).join(',');
    if (op.anm && op.anm.length) s += ' 아군이름:' + op.anm.map(x => x.replace(/\s/g, '_')).join(',');
    if (op.ppr) s += ' ' + (op.ppr.neg ? '!' : '') + (op.ppr.foe ? '상대' : '') + 'PT프라이드:' + op.ppr.s + (+op.ppr.c > 1 ? '≥' + op.ppr.c : '');
    if (op.pit) s += ' ' + (op.pit.neg ? '!' : '') + 'PT에소지품:' + (op.pit.n || []).join(',') + (+op.pit.c > 1 ? '≥' + op.pit.c : '');
    if (op.ait && op.ait.length) s += ' 아군소지품:' + op.ait.join(',');
    if (op.iw) s += ' 이계:' + op.iw;
    if (op.il) s += ' 지역:' + op.il;
    if (op.feg && op.feg.e && op.feg.e.length)
      s += ' ' + (op.feg.neg ? '!' : '') + '적진알그룹:' + op.feg.e.join(',') + (op.feg.g ? '(' + op.feg.g + ')' : '');
    if (op.tm) s += ' 턴:' + op.tm + '배수';
    if (op.ab) s += ' 특성:' + op.ab;
    if (op.dx) s += ' 해석됨';
    if (op.ndx) s += ' 미해석';
    if (op.dg) s += ' 변장중';
    if (op.dsg0) s += ' 탈미발동';
    if (op.xpt) s += ' 전용턴';
    if (op.pos) s += op.pos === 'front' ? ' 정면대상' : ' 대각대상';
    if (op.mty && op.mty.length) s += ' 자신타입:' + op.mty.map(t => TYPE_KO[t] || t).join(',');
    if (op.ast) s += ' 아군상태:' + stKo(op.ast);
    if (op.oni) s += ' 상대빈손';
    if (op.fmn) s += ' 폼:' + String(op.fmn).replace(/\s/g, '');
    if (op.odx) s += ' 상대해석됨';
    if (op.edx) s += ' 적진해석됨';
    if (op.mr && op.mr.length) s += ' 자신역할:' + op.mr.join(',');
    if (op.ks) s += ' 자세:' + op.ks;
    if (op.h1) s += ' HP=1';
    for (const r of op.ork || []) s += ' 상대랭크:' + RK_SK[r.s] + (r.lo ? '≤' : '≥') + r.v;
    if (op.tmv) s += ' 기술머신';
    if (op.xmv) s += ' 기능확장';
    for (const r of op.br || []) s += ' ' + r.raw;
    if (op.at && op.at.length) s += ' 아군타입:' + op.at.map(t => TYPE_KO[t] || t).join(',');
    if (op.aab && op.aab.length) s += ' 아군특성:' + op.aab.join(',');
    if (op.sg && op.sg.length) s += ' 성별:' + op.sg.join(',');
    if (op.og && op.og.length) s += ' 상대성별:' + op.og.join(',');
    if (op.stp) s += op.stp > 0 ? ' 같은타입' : ' 다른타입';
    for (const r of op.pr || [])
      s +=
        ' ' +
        (r.w === 'a' ? '아군' : r.w === 'o' ? '상대' : '') +
        '우선도' +
        (r.s < 0 ? '-' : '+') +
        (r.n != null ? r.n : '') +
        (r.c === 'ge' ? '이상' : r.c === 'le' ? '이하' : '');
    if (op.tmu) s += ' 타임';
    if (op.nx) s += ' 겹침없음:' + op.nx;
    if (op.fab && op.fab.length) s += ' 필드특성:' + op.fab.join(',');
    return s;
  }
  const COND_F = [
    'syn',
    'oeg',
    'onm',
    'anm',
    'ppr',
    'stk',
    'mv',
    'ft',
    'cs',
    'os',
    'wx',
    'trn',
    'hl',
    'hg',
    'hs',
    'rc',
    'al',
    'oa',
    'ob',
    'rk',
    'sure',
    'phit',
    'it',
    'iw',
    'il',
    'feg',
    'tmu',
    'sc',
    'nx',
    'fab',
    'tm',
    'ab',
    'dx',
    'ndx',
    'dg',
    'dsg0',
    'xpt',
    'ast',
    'mty',
    'pos',
    'oni',
    'fmn',
    'odx',
    'edx',
    'mr',
    'ks',
    'h1',
    'ork',
    'tmv',
    'xmv',
    'pr',
    'pmin',
    'pmax',
    'tg',
    'types',
    'br',
    'at',
    'aab',
    'oab',
    'sg',
    'og',
    'stp',
    'pit',
    'ait',
    'obd',
    'sbd',
    'cst',
    'tron'
  ];
  /* 11-10 「동안」 효과 (m.fx.whiles): 조건이 맞으면 걸고, 안 맞게 되면 원래대로 — 웹툴이 상태가 바뀔 때마다 whileSync(b) 를 부른다 */
  function whileOne(b, m) {
    const L = [];
    const F = m && m.fx;
    if (!F || !Array.isArray(F.whiles) || !F.whiles.length) return L;
    const prev = RUNB;
    RUNB = b;
    try {
      for (const e of F.whiles) {
        if (e.kind === 'state') continue;
        const ok = whileOk(e, m);
        const cs = condStr(e.c || {}).trim();
        if (ok && !e.on) {
          e.on = 1;
          if (e.kind === 'trait') {
            setAb(m, e.to, e.name);
            L.push(`${m.name} 「${String(e.name).replace(/[『』]/g, '')}」 (${cs}) — 특성 → 「${e.to}」`);
          } else if (e.kind === 'base' && Array.isArray(m.base)) {
            const b0 = (m.base0 || m.base).slice();
            const v = {};
            const parts = [];
            for (const c of e.ch || []) {
              let val;
              if (c.m === 'val') val = c.n;
              else if (c.m === 'rank') val = RANK_LO[RANKL[c.v]];
              else val = gradeStepV(+b0[c.s], c.n);
              v[c.s] = Math.max(1, val);
              parts.push(`${BR_SK[c.s]} ${gradeV(b0[c.s])}→${gradeV(v[c.s])}`);
            }
            const G = fx(m);
            G.bases = G.bases.filter(x => x.key !== 'w:' + e.name);
            G.bases.push({ key: 'w:' + e.name, name: e.name, v, until: -1 });
            const hp0 = m.hp ? m.hp.max : 0;
            baseSync(m);
            L.push(
              `${m.name} 「${String(e.name).replace(/[『』]/g, '')}」 (${cs}) — 종족치 ${parts.join(' · ')}${m.hp && m.hp.max !== hp0 ? ' · 최대 HP ' + hp0 + '→' + m.hp.max : ''}`
            );
          } else if (e.kind === 'off') {
            m.potOff = m.potOff || {};
            m.potOff[e.nm] = cs;
            L.push(`${m.name} 『${e.nm}』 (${cs}) — 이 포텐셜 무효`);
          }
        } else if (!ok && e.on) {
          e.on = 0;
          if (e.kind === 'trait') {
            if (m.ability === e.to) resetAb(m);
            L.push(`${m.name} 「${String(e.name).replace(/[『』]/g, '')}」 조건이 풀려 특성 원래대로 (「${m.ability}」)`);
          } else if (e.kind === 'base') {
            const G = fx(m);
            G.bases = G.bases.filter(x => x.key !== 'w:' + e.name);
            const hp0 = m.hp ? m.hp.max : 0;
            baseSync(m);
            L.push(
              `${m.name} 「${String(e.name).replace(/[『』]/g, '')}」 조건이 풀려 종족치 원래대로${m.hp && m.hp.max !== hp0 ? ' · 최대 HP ' + hp0 + '→' + m.hp.max : ''}`
            );
          } else if (e.kind === 'off') {
            if (m.potOff) delete m.potOff[e.nm];
            L.push(`${m.name} 『${e.nm}』 조건이 풀려 다시 유효`);
          }
        }
      }
    } finally {
      RUNB = prev;
    }
    return L;
  }
  function whileSync(b) {
    const L = [];
    for (const m of Object.values((b && b.mons) || {}))
      if (m && m.entry && m.fx && Array.isArray(m.fx.whiles) && m.fx.whiles.length) L.push(...whileOne(b, m));
    L.push(...whileStates(b));
    return L;
  }
  /* 12-01 망령 「회복반전도 상태변화로」: 「상태 X [대상] [조건] 동안」 — 건 포켓몬(주인)이 필드 위에 있고 조건이 맞는 동안, 대상(자신 · 아군전체 · 상대전체 · 전체 · 자신이외)에게 그 상태를 걸어 둔다.
     나중에 나온 포켓몬에게도 걸고, 조건이 풀리거나 주인이 떠나면 이 줄이 건 상태만 푼다(m.fx.wst 에 표시 — 다른 길로 걸린 같은 상태는 건드리지 않는다) */
  const WHILE_TGT = {
    self: (m, o, same) => m.id === o.id,
    ally: (m, o, same) => same,
    allyx: (m, o, same) => same && m.id !== o.id,
    enemy: (m, o, same) => !same,
    others: (m, o) => m.id !== o.id,
    all: () => true
  };
  function whileOk(e, m) {
    try {
      return xOk(e.c || {}, m, null, null) && dynOk(e.c || {}, m, null, {});
    } catch (_) {
      return false;
    }
  }
  /* 지금 걸려 있어야 하는 것: 포켓몬 id → { 상태: 출처 글 } */
  function whileStateWant(b, live) {
    const want = {};
    for (const o of live) {
      for (const e of ((o.fx || {}).whiles || []).filter(x => x.kind === 'state')) {
        const hit = WHILE_TGT[e.tgt];
        if (!hit || !whileOk(e, o)) continue;
        const by = `${o.name} 「${String(e.name).replace(/[『』]/g, '')}」`;
        for (const m of live) {
          if (!hit(m, o, teamOf(b, m) === teamOf(b, o)) || immuneHit(m, e.st, o)) continue;
          want[m.id] = want[m.id] || {};
          want[m.id][e.st] = want[m.id][e.st] || by;
        }
      }
    }
    return want;
  }
  function whileStates(b) {
    const L = [];
    const mons = Object.values((b && b.mons) || {}).filter(Boolean);
    if (!mons.some(m => m.fx && (m.fx.wst || (m.fx.whiles || []).some(e => e.kind === 'state')))) return L;
    const prev = RUNB;
    RUNB = b;
    try {
      const want = whileStateWant(
        b,
        mons.filter(m => m.entry && alive(m))
      );
      for (const m of mons) {
        const need = want[m.id] || {};
        const mine = (m.fx && m.fx.wst) || {};
        for (const en of Object.keys(mine)) {
          if (need[en]) continue;
          const by = mine[en];
          if (m.states) delete m.states[en];
          delete m.fx.wst[en];
          if (m.entry && alive(m)) L.push(`${m.name} 「${stKo(en)}」 해제 (${by} — 조건이 풀림)`);
        }
        for (const en of Object.keys(need)) {
          m.states = m.states || {};
          if (m.states[en]) continue;
          m.states[en] = 1000;
          fx(m).wst = Object.assign(fx(m).wst || {}, { [en]: need[en] });
          L.push(`${m.name} 「${stKo(en)}」 (${need[en]} — 조건이 맞는 동안)`);
        }
      }
    } finally {
      RUNB = prev;
    }
    return L;
  }
  function whileStateAdd(b, self, en, op, name) {
    const F = fx(self);
    const key = 's:' + name + ':' + en;
    F.whiles = (F.whiles || []).filter(e => e.key !== key);
    F.whiles.push({ key, kind: 'state', st: en, tgt: op.tgt, c: op.wc || {}, name });
    const r = whileStates(b);
    return r.length
      ? r
      : [`${self.name} 「${name}」 — 조건(${condStr(op.wc || {}).trim()})이 맞는 동안 「${stKo(en)}」 (지금은 아님 · 이미 걸려 있음)`];
  }
  /* 11-10 「…일 때 동안」: 줄에서 조건 토큰 · 「동안」을 떼어 낸다 (특성 · 종족치변경 · 포텐셜무효 줄) — 조건이 맞는 동안만 걸리고, 안 맞게 되면 원래대로 (빈사 · 교대 · 부활 · 소지품이 바뀔 때마다 웹툴이 다시 본다) */
  /* 12-05: 「동조중」도 「동안」 조건으로 — 종족치변경 … 동조중 동안 = 【동조】 대치 중에만 (풀리면 원래대로 · 다시 맞서면 다시) */
  function pullWhile(words) {
    const t = {};
    let whl = 0;
    const rest = [];
    for (const w of words) {
      if (w === '동안') {
        whl = 1;
        continue;
      }
      if (/[:：≤≥]|^!/.test(w) || /^(같은타입|다른타입|HP가득|동조중)$/.test(w)) {
        const t2 = {};
        if (condTok(w, t2)) {
          Object.assign(t, t2);
          continue;
        }
      }
      rest.push(w);
    }
    words.length = 0;
    words.push(...rest);
    return { whl, c: t };
  }
  function condCopy(op) {
    const o = {};
    for (const k of COND_F) {
      const v = op[k];
      if (v == null || v === '' || v === 0 || (Array.isArray(v) && !v.length)) continue;
      o[k] = Array.isArray(v) ? v.slice() : v;
    }
    return o;
  }
  function allyHasState(own, en) {
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    const me = teamOf(B0, own);
    return Object.values(B0.mons || {}).some(x => x && x.entry && alive(x) && teamOf(B0, x) === me && (x.states || {})[en]);
  }
  function hasCond(e) {
    return (
      !!e &&
      COND_F.some(k => {
        const v = e[k];
        return !(v == null || v === '' || v === 0 || (Array.isArray(v) && !v.length));
      })
    );
  }
  function stageNow() {
    const s = fieldNow().stage;
    return s && s.name ? s : null;
  }
  /* 12-06 망령 「《절계/마녀사냥의 재판소》」: 이계 · 필드 · 스타디움 이름 앞의 「무엇/」 머리말(이계/ · 필드/ · 스타디움/ · 절계/ …)은 떼고 이름만 —
    구문 · 조건 · 웹툴 전개(stage_ui deployByName · battle_ui stageOpen)가 이 하나로 읽는다 */
  function stageName(s) {
    return String(s || '')
      .replace(/[《》「」『』]/g, '')
      .trim()
      .replace(/^[^\s/]{1,6}\s*\/\s*/, '');
  }
  /* 12-06 망령 (약사여래의 전생 「「회생의기도」로 부활시킨 아군이 「HP : 가득」이 된다」): 쓴 포켓몬의 포텐셜 · 전용 글에 이 꼴이 있고 그 기술이면 가득 — 돌려줌 = 그 포텐셜 이름 */
  const REVIVE_FULL_RE = /「([^」]+)」\s*(?:으로|로)\s*부활(?:시킨|한)\s*아군(?:이|의)\s*「?\s*HP\s*:\s*가득\s*」?/;
  function reviveFull(m, src) {
    const mv = String(src || '')
      .replace(/^기술\s*:\s*/, '')
      .replace(/\s/g, '');
    for (const p of [...((m && m.pots) || []), m && m.excl, ...((m && m.exclX) || [])]) {
      const q = String((p && p.eff) || '').match(REVIVE_FULL_RE);
      if (q && q[1].replace(/\s/g, '') === mv) return p.name || '';
    }
    return '';
  }
  /* 12-06 망령 「같은 이계면 불발」: 같은 이름의 이계 · 필드 · 스타디움이 이미 전개되어 있는가 (날씨 · 필드 · 룸의 11-05 규칙과 같음) */
  function stageUp(name) {
    const s = stageNow();
    const q = x => stageName(x).replace(/\s/g, '');
    return !!(s && q(name) && q(s.name) === q(name));
  }
  function dexList() {
    return (((window.OM_APP || {}).ST || {}).state || {}).dex || {};
  }
  /* 11-21 적진에 우리 편이 해석한 상대가 있나 (필드 위 · 살아 있는 상대) */
  function foeAnalyzed(own) {
    if (!own) return false;
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    const tm = teamOf(B0, own);
    return Object.values(B0.mons || {}).some(m => m && m.entry && m.hp && m.hp.cur > 0 && teamOf(B0, m) !== tm && analyzedBy(m, tm));
  }
  /* 12-05 망령 「카미카쿠시 선택이 안 되고 있다」: 도감(dex)은 방에 쌓여 남는다 — 이 배틀에 없는 트레이너(지난 배틀의 진서현)가 해석해 둔 것까지 세어
    슬렌더 맨 『정체불명의 괴담』(미해석일 때 실패무시)이 꺼져 있었다. 지금 배틀에 앉은 트레이너의 해석만 센다 */
  function analyzedBy(m, team) {
    if (!m) return false;
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    const D = dexList();
    for (const tid in D) {
      const L = (D[tid] || {}).list || [];
      if (!L.includes(m.id)) continue;
      const tr = (B0.trainers || {})[tid];
      if (!tr) continue;
      const tm = teamOf(B0, { tid, side: tr.side });
      if (team == null ? tm !== teamOf(B0, m) : tm === team) return true;
    }
    return false;
  }
  /* 새 조건 토큰 판정 — own = 효과를 가진 쪽, oth = 그 상대, q = 공격 문맥 (없으면 기술 조건은 통과 못 함) */
  /* 조건 낱말 「전용턴」: 웹툴 발동 장부 potTurn._share(이번 턴 · x = 전용) 에 있거나, 【보급】 전용을 이번 등장에 아직 안 썼을 때 */
  function exclTurn(m) {
    const pt = (m && m.potTurn) || {};
    const S0 = pt._share;
    if (S0 && +S0.t === curTurnB() && (S0.u || []).some(x => x && x.x)) return true;
    return [m && m.excl, ...((m && m.exclX) || [])].some(p => p && p.name && headTag(p.eff, '보급') && !(pt._sup || {})[p.name]);
  }
  function xOk(e, own, oth, q) {
    if (!e) return true;
    const sideOf = m => m && m.side;
    const objs = sd => (fieldNow().objects || {})[sd] || {};
    if (e.oa && e.oa.length) {
      const O = objs(sideOf(own));
      if (!e.oa.some(k => +O[k] > 0 || +O[String(k).replace(/\s/g, '')] > 0)) return false;
    }
    if (e.ob && e.ob.length) {
      const sd = sideOf(oth) && sideOf(oth) !== sideOf(own) ? sideOf(oth) : sideOf(own) === 'left' ? 'right' : 'left';
      const O = objs(sd);
      if (!e.ob.some(k => +O[k] > 0)) return false;
    }
    for (const r of e.rk || []) {
      const v =
        r.s === 'critical' ? (q && q.crit != null ? +q.crit : +((own && own.rank) || {}).critical || 0) : +(((own && own.rank) || {})[r.s] || 0);
      if (r.lo ? v > r.v : v < r.v) return false;
    }
    if (e.stk) {
      const v = stockOf(own);
      if (e.stk.lo ? v > e.stk.v : v < e.stk.v) return false;
    }
    if (e.sure && !(q && q.sureMv)) return false;
    if (e.phit && !(q && q.pursuitHit)) return false;
    if (e.it && e.it.length && !e.it.some(n => holds(own, n) || (itemNames(own).some(x => x.includes(n)) && !itemsDead(own)))) return false;
    if (e.iw) {
      const s = stageNow();
      const ns = stageName(s && s.name).replace(/\s/g, ''),
        nw = stageName(e.iw).replace(/\s/g, '');
      if (!s || !ns || !(ns.includes(nw) || nw.includes(ns))) return false;
    }
    if (e.feg && e.feg.e && e.feg.e.length) {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      const nq = x => String(x || '').replace(/\s/g, '');
      const want = e.feg.e.map(nq);
      const gOf = m => {
        const g = String((m && m.gender) || '').trim();
        return g === '♂' || g === '♀' ? g : '무성';
      };
      const has =
        !!own &&
        Object.values(B0.mons || {}).some(
          x =>
            x &&
            x.id !== own.id &&
            x.entry &&
            x.hp &&
            x.hp.cur > 0 &&
            x.side !== own.side &&
            [].concat(x.egg || []).some(g => want.includes(nq(g))) &&
            (!e.feg.g || gOf(x) === e.feg.g)
        );
      if (e.feg.neg ? has : !has) return false;
    }
    if (e.aeg && e.aeg.e && e.aeg.e.length && !allyEggOn(e.aeg, own)) return false;
    if (e.il) {
      const s = stageNow();
      const want = String(e.il)
        .split(/[,·\/]/)
        .map(x => x.replace(/\s/g, ''))
        .filter(Boolean);
      const have = String((s && s.loc) || '')
        .split(/[,·\/]/)
        .map(x => x.replace(/[\s「」]/g, ''))
        .filter(Boolean);
      if (!s || !have.some(h => want.includes(h))) return false;
    }
    if (e.tm && (curTurnB() % e.tm !== 0 || curTurnB() === 0)) return false;
    if (e.nx && own) {
      const nq = x => String(x || '').replace(/[『』「」_\s]/g, '');
      const T = curTurnB();
      if (
        ((own.fx || {}).mods || []).some(
          o => o && o !== e && o.key !== e.key && nq(o.name) === nq(e.nx) && (!e.kind || o.kind === e.kind) && +o.turn === T
        )
      )
        return false;
    }
    if (e.tmu) {
      const tt = (((RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {}).trainers || {})[own && own.tid] || {}).time;
      if (!(tt && curTurnB() > 0 && +tt.turn === curTurnB() && (+tt.sw || 0) >= 1)) return false;
    }
    if (e.fab && e.fab.length) {
      const nq = x => String(x || '').replace(/\s/g, '');
      const want = e.fab.map(nq);
      if (
        !Object.values((RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {}).mons || {}).some(
          x => x && own && x.id !== own.id && x.entry && x.hp && +x.hp.cur > 0 && want.includes(nq(x.ability))
        )
      )
        return false;
    }
    if (e.ab && String((own && own.ability) || '').replace(/\s/g, '') !== String(e.ab).replace(/\s/g, '')) return false;
    if (e.dx && !analyzedBy(own)) return false;
    if (e.ndx && analyzedBy(own)) return false;
    if (e.dg && !(own && own.disg)) return false;
    if (e.dsg0 && !(own && !own.dsgUsed)) return false;
    if (e.xpt && !exclTurn(own)) return false;
    if (e.mty && e.mty.length && !(own && typesOf(own).some(t => e.mty.includes(t)))) return false;
    if (e.ast && !allyHasState(own, e.ast)) return false;
    if (e.oni && !(oth && !itemNames(oth).length)) return false;
    if (e.fmn) {
      const nq = x => String(x || '').replace(/\s/g, '');
      const fm = own && Array.isArray(own.forms) && +own.formIdx >= 0 ? own.forms[+own.formIdx] : null;
      if (!(own && (nq(own.name) === nq(e.fmn) || (fm && nq(fm.name) === nq(e.fmn))))) return false;
    }
    if (e.edx && !foeAnalyzed(own)) return false;
    if (e.odx && !(oth && analyzedBy(oth, teamOf(RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {}, own)))) return false;
    if (e.mr && e.mr.length) {
      const rs = rolesDef(own).flatMap(r => [r, ...roleFams(r)]);
      if (!e.mr.some(r => rs.includes(r))) return false;
    }
    if (e.ks && String((own && own.stance) || '').replace(/\s/g, '') !== String(e.ks).replace(/\s/g, '')) return false;
    if (e.h1 && !(own && own.hp && +own.hp.cur === 1)) return false;
    for (const r of e.ork || []) {
      const v = +(((oth && oth.rank) || {})[r.s] || 0);
      const md = +(((oth && oth.mod) || {})[r.s] || 1);
      const vv = r.lo && r.v < 0 && md < 1 ? Math.min(v, -1) : v;
      if (r.lo ? vv > r.v : vv < r.v) return false;
    } /* 상대랭크:특공≤-1 — 배율 저하(×1 미만)도 감소로 친다 */
    if (e.tmv && !(q && q.tmv)) return false;
    if (e.xmv && !(q && q.xmv)) return false;
    if (e.br && e.br.length && !brOk(e.br, own, oth)) return false;
    {
      const gOf = m => {
        const g = String((m && m.gender) || '').trim();
        return g === '♂' || g === '♀' ? g : '무성';
      };
      if (e.sg && e.sg.length && !e.sg.includes(gOf(own))) return false;
      if (e.og && e.og.length && !(oth && e.og.includes(gOf(oth)))) return false;
      if (e.stp) {
        if (!own || !oth) return false;
        const a = typesOf(own),
          o = typesOf(oth);
        const same = a.some(t => o.includes(t));
        if (e.stp > 0 ? !same : same) return false;
      }
    }
    if (e.ppr && own) {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      const tm = teamOf(B0, own);
      const n = Object.values(B0.mons || {}).filter(x => x && (e.ppr.foe ? teamOf(B0, x) !== tm : x.tid === own.tid) && priOk(x, e.ppr.s)).length;
      const ok = n >= (+e.ppr.c || 1);
      if (e.ppr.neg ? ok : !ok) return false;
    } /* 11-23 PT 프라이드 */
    if (e.pit || (e.ait && e.ait.length)) {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      const hasI = (x, L) => !itemsDead(x) && L.some(n => holds(x, n) || itemNames(x).some(y => y.includes(n)));
      const live = x => x && x.hp && +x.hp.cur > 0;
      if (e.pit) {
        const n = Object.values(B0.mons || {}).filter(x => x && own && x.tid === own.tid && live(x) && hasI(x, e.pit.n || [])).length;
        const ok = n >= (+e.pit.c || 1);
        if (e.pit.neg ? ok : !ok) return false;
      }
      if (
        e.ait &&
        e.ait.length &&
        !Object.values(B0.mons || {}).some(
          x => x && own && x.id !== own.id && x.entry && live(x) && teamOf(B0, x) === teamOf(B0, own) && hasI(x, e.ait)
        )
      )
        return false;
    }
    if ((e.at && e.at.length) || (e.aab && e.aab.length)) {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      const al = Object.values(B0.mons || {}).filter(
        x => x && own && x.id !== own.id && x.entry && x.hp && +x.hp.cur > 0 && teamOf(B0, x) === teamOf(B0, own)
      );
      if (e.at && e.at.length && !al.some(x => typesOf(x).some(t => e.at.includes(t)))) return false;
      if (e.aab && e.aab.length && !al.some(x => e.aab.some(n => String(x.ability || '').replace(/\s/g, '') === String(n).replace(/\s/g, ''))))
        return false;
    }
    for (const r of e.pr || []) {
      if (!q || q.prio == null) return false;
      const p = +q.prio;
      if (r.w) {
        const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
        const u = (B0.mons || {})[q.uid];
        if (!u || !own) return false;
        const same = u.id === own.id || teamOf(B0, u) === teamOf(B0, own);
        if (r.w === 'a' ? !same : same) return false;
      }
      if (r.n == null) {
        if (r.s > 0 ? !(p > 0) : !(p < 0)) return false;
      } else {
        const v = r.s * r.n;
        if (r.c === 'ge' ? p < v : r.c === 'le' ? p > v : Math.abs(p - v) > 1e-9) return false;
      }
    }
    return true;
  }
  function curTurnB() {
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    return +B0.turn || 0;
  }
  /* 기술 · 타입 · 태그 조건까지 한 번에 (비례무시 · 강화무시 · 추가효과 · 우선도) — ftDef: 상대타입을 맞는 쪽(def) 타입으로 볼지 */
  function condAll(e, own, oth, q, ftDef) {
    if (!hasCond(e)) return true;
    const nm = x => String(x || '').replace(/\s/g, '');
    if (e.mv && e.mv.length && !(q && e.mv.some(x => nm(x) === nm(q.move)))) return false;
    if (e.types && e.types.length && !(q && (q.types || []).some(t => e.types.includes(t)))) return false;
    if (e.tg && e.tg.length && !(q && (q.tags || []).some(t => e.tg.includes(t)))) return false;
    if (e.ft && e.ft.length) {
      const ft = q ? (ftDef ? q.defTypes : q.atkTypes) : oth ? typesOf(oth) : [];
      if (!(ft || []).some(t => e.ft.includes(t))) return false;
    }
    if (e.pmin && !(q && +q.pow >= e.pmin)) return false;
    if (e.pmax && !(q && +q.pow > 0 && +q.pow <= e.pmax)) return false;
    return dynOk(e, own, oth, q);
  }
  /* 11-09 감우 B 「판정마다 굴리는 확률」: 지속 효과(위력 · 완화 · 회피 · 강화무시 · 우선도 · 비례무시)에 붙은 확률(e.pc)은 걸 때가 아니라 판정 때마다 굴린다.
    q.pcr = 공격 한 번 · 대상 한 명마다 같은 객체 — 같은 판정 안에서는 한 번만 굴리고 결과를 나눠 쓴다. pcr 이 없으면(미리보기) 적용하지 않는다 */
  /* 11-23 「계산:능력치」가 걸린 위력 줄 가운데 지금 이 기술에 맞는 것 (웹툴 대미지 계산이 공격 쪽 능력치를 바꿔 넣는다) */
  function asOf(atk, def, q) {
    return calcStatOf(atk, def, q, 'as');
  }
  /* 12-17 「상대계산:능력치」 — 받는 쪽 방어(특방) 자리에 넣을 능력치 (서로의 「스피드」로 대미지 계산) */
  function dasOf(atk, def, q) {
    return calcStatOf(atk, def, q, 'das');
  }
  function calcStatOf(atk, def, q, key) {
    try {
      for (const e of liveMods(atk)) {
        if (e.kind !== 'boost' || !e[key] || e.uses === 0) continue;
        const qq = Object.assign({}, q, { roles: (def && def.fx && def.fx.roles) || [], egg: (def && def.egg) || [] });
        if (!matchMod(e, qq)) continue;
        if (!dynOk(e, atk, def, qq)) continue;
        return e[key];
      }
    } catch (e) {}
    return '';
  }
  function pcPass(e, own, q) {
    if (!e || !e.pc) return true;
    if (!q || !q.pcr) return false;
    const k = (e.key || e.name) + '|' + (e.kind || '') + '|' + (own && own.id);
    let r = q.pcr[k];
    if (!r) {
      const x = rollP(own, +e.pc, {});
      r = q.pcr[k] = {
        ok: x.ok,
        txt: `${own ? own.name + ' ' : ''}「${e.name}」 ${e.pcl || e.pc + '%'} 판정 ${x.ok ? '성공' : '실패'} (${x.r}/${x.p})${x.adj || ''}`,
        who: own && own.id
      };
    }
    return r.ok;
  }
  function pcNames(q, out) {
    if (!q || !q.pcr) return;
    for (const k in q.pcr) {
      const r = q.pcr[k];
      if (r.lg) continue;
      r.lg = 1;
      out.names.push({ key: k + '|pc', kind: 'pc', who: r.who, txt: r.txt });
    }
  }
  /* 우선도 확률: 순서 계산이 여러 번 돌아도 그 턴엔 같은 결과 (배틀 · 턴 · 포켓몬 · 효과 열쇠로 정한 난수) */
  function detRoll(m, e) {
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    const s = String(B0.startAt || B0.started || B0.id || '') + '|' + (+B0.turn || 0) + '|' + (m && m.id) + '|' + e.key;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return (h % 100) + 1;
  }
  /* 11-09: 「완화 ×0」 = 무효 (방탄 · 방진 · 텔레파시 …). attackMods 는 ×0 줄을 곱하지 않고, 오레마스가 이것으로 먼저 「효과가 없다」를 띄운다. 변화기는 태그가 걸린 줄(가루 · 볼 …)만 */
  function nullOf(atk, def, q) {
    if (!atk || !def || atk.id === def.id) return '';
    const MOLD = moldQ(atk, q) || !!(q && q.moldMv);
    const defAb = String(def.ability || '')
      .replace(/『|』/g, '')
      .trim();
    for (const e of liveMods(def)) {
      if (e.kind !== 'guard' || +e.v !== 0) continue;
      if (e.hf && !(def.hp && +def.hp.cur >= +def.hp.max)) continue;
      if (MOLD && defAb && e.name === defAb) continue;
      if (q && q.cat === '변화' && !(e.tg && e.tg.length)) continue;
      const qq = Object.assign({}, q, { roles: (atk.fx && atk.fx.roles) || [], egg: atk.egg || [] });
      if (!matchMod(e, qq)) continue;
      if (!dynOk(e, def, atk, qq)) continue;
      if (!pcPass(e, def, q)) continue;
      return e.name || '무효';
    }
    return '';
  }
  /* 11-11 상성 덮어쓰기 줄(위력 ×1 상성×N 상대타입:X [타입:Y] [태그:Z] …): 맞는 줄마다 {ty, v, name} — 웹툴 공격 창이 엔진 effectiveness 의 vsOver 로 넘긴다 (eff 조건은 보지 않는다) */
  function effOver(atk, def, q) {
    const out = [];
    if (!atk || !def) return out;
    for (const e of liveMods(atk)) {
      if (e.kind !== 'boost' || !+e.es) continue;
      /* 11-23 밤 259: 상대타입이 없으면 맞는 쪽 타입 전부를 그 상성으로 (「상성 : 1배」가 된다) */ const qq = Object.assign({}, q || {}, {
        eff: 1,
        roles: (def.fx && def.fx.roles) || [],
        egg: def.egg || []
      });
      const e2 = Object.assign({}, e, { eff: 'all' });
      if (!matchMod(e2, qq)) continue;
      if (!dynOk(e, atk, def, qq)) continue;
      for (const ty of (e.ft || []).length ? e.ft : typesOf(def)) out.push({ ty, v: +e.es, name: e.name });
    }
    return out;
  }
  /* 11-15 망령 「전은영 · 나탈리아 · 아니스 다시 검토」: 【방호】 무시 — 때리는 쪽 포텐셜 글로 맞는 쪽 완화 줄(그 줄을 준 포텐셜 글에 【방호】)을 건너뛴다.
    ① 「자신의 기술이 『올드 타입』『역할 포텐셜』 이외의 포텐셜의 【방호】를 무시」(올드 타입) ② 「「따라가때리기」 효과가 부여된 기술이 대상의 【방호】 포텐셜을 무시」(폭식죄의 추격 — q.pursuit) */
  function isRoleName(n) {
    const k = String(n || '').replace(/『|』|\s/g, '');
    if (!k) return false;
    if (ROLE_FAM[k]) return true;
    for (const f in ROLE_FAM) if (ROLE_FAM[f].some(x => x.replace(/\s/g, '') === k)) return true;
    return false;
  }
  /* 12-28 제보 「서로 올드타입인데 약점내성이 올드타입 방호무시에 당했어요」: 『올드 타입』 ①의 「『올드 타입』 이외」는 포텐셜 이름이 아니라 그것을 지닌 포켓몬을 말한다 —
     맞는 쪽도 올드 타입 계열이면 【방호】를 뚫지 않는다. 계열 이름은 제작기 02_calc.js 의 OLDK 와 같게 */
  const OLD_KINDS = ['올드 타입', '리전 폼', '다이맥스', '메가진화', '고대종', '공명종', '전설종'];
  const hasClass = (m, names) =>
    (m.pots || []).some(
      p =>
        p &&
        !p.ph &&
        /분류/.test(p.kind || '') &&
        names.includes(
          String(p.name || '')
            .replace(/『|』/g, '')
            .trim()
        )
    );
  /* 12-28 망령 「일단 넣어」: 『올드 타입』 ①을 막는 분류의 글 — 적응종 · 변종(하프 = 「…혼혈인 『변종』」)은 그 포켓몬을 때릴 때만, 델타종 · 전설종 ②는 필드 위에 있는 한 누구를 때리든(field).
     except = 그 분류인 포켓몬이 때릴 때는 막지 않는다 */
  const OLD_BLOCK = [
    { re: /『\s*올드\s*타입\s*』의\s*효과를\s*받지\s*않는다/ },
    { re: /『\s*올드\s*타입\s*』을\s*무효화한다/ },
    { re: /혼혈인\s*『\s*변종\s*』/ },
    { re: /필드\s*위에\s*있는\s*한\s*『\s*올드\s*타입\s*』의\s*효과를\s*무효화한다/, field: true },
    { re: /필드\s*위에\s*있는\s*한\s*『\s*전설종\s*』\s*이외의\s*『\s*올드\s*타입\s*』의\s*①을\s*무효화한다/, field: true, except: '전설종' }
  ];
  const blocksOld = (m, row) => (m.pots || []).some(p => p && !p.ph && !(m.potOff || {})[p.name] && row.re.test(String(p.eff || '')));
  /* 때리는 쪽의 『올드 타입』 ①이 이 상대에게 듣나 */
  function oldPierces(atk, def) {
    if (hasClass(def, OLD_KINDS)) return false;
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    const onField = Object.values(B0.mons || {}).filter(m => m && m.entry && m.hp && +m.hp.cur > 0);
    return !OLD_BLOCK.some(row => !(row.except && hasClass(atk, [row.except])) && (row.field ? onField : [def]).some(m => blocksOld(m, row)));
  }
  function hoIgnOf(atk, def, q) {
    if (!atk || !def || atk.id === def.id) return null;
    const L = [].concat(atk.pots || [], atk.excl ? [atk.excl] : [], atk.exclX || []);
    const R = [];
    for (const p of L) {
      if (!p || p.ph) continue;
      const t = String(p.eff || '');
      if (/『\s*올드\s*타입\s*』\s*『\s*역할\s*포텐셜\s*』\s*이외의\s*포텐셜의\s*【\s*방호\s*】\s*(?:를|을)?\s*무시/.test(t) && oldPierces(atk, def))
        R.push({ by: p.name, ok: n => !isRoleName(n) });
      /* 11-26 09:28 망령 「킬러류 이건 이제 자동화 된 거야?」 — 『킬러』 ② 「①이 발동했을 때 대상의 『에이스』 포텐셜의 【방호】 효과를 무시한다」: 맞는 쪽의 그 역할 계열(에이스 · 서브 에이스 · 링크 에이스 · 킬링 에이스) 포텐셜이 거는 【방호】 완화 줄만 건너뛴다. ①(『에이스』에게 ×1.33)이 걸리는 상대 = 그 계열 포텐셜을 가진 상대라 조건은 따로 안 본다 */
      {
        const r = t.match(/(?:대상|상대)의\s*『\s*([^』]+?)\s*』\s*포텐셜의\s*【\s*방호\s*】\s*(?:효과)?(?:를|을)?\s*무시/);
        if (r) {
          const fam = roleFam(r[1]) || r[1].trim();
          R.push({ by: p.name, ok: n => roleFams(n).includes(fam) });
        }
      }
      if (q && q.pursuit && /「\s*따라가때리기\s*」\s*효과가\s*부여된\s*기술이\s*대상의\s*【\s*방호\s*】\s*포텐셜을\s*무시/.test(t))
        R.push({ by: p.name, ok: () => true });
    }
    for (const e of liveMods(atk))
      if (e && e.kind === 'boost' && (e.hoi || e.hot || e.hoa)) R.push({ by: e.name, ok: () => true, p: !!e.hoi, t: !!e.hot, a: !!e.hoa });
    /* 11-26 특성 · 포텐셜의 【방호】 — 글로 읽는 꼴: 「(조건) (「타입 : X」인) 상대(의) 「특성」 · 『포텐셜』(포텐셜)의 【방호】 (효과)를 무시」.
     「특성」이 적혀 있으면 특성 【방호】, 포텐셜이 적혀 있으면 포켓몬 【방호】. 앞에 붙은 조건은 preCond 표(상성 · 위력 · 기술 이름 · 급소 랭크)로 — 모르는 조건(소모 · 아군의 공격 · 상대 상태 …)이면 손으로 */
    for (const p of L) {
      if (!p || p.ph) continue;
      for (const cl of clausesOf(p.eff)) {
        const r = cl.match(HO_TXT);
        if (!r || !(r[2] || r[3])) continue;
        if (!preCond(cl.slice(0, r.index), q, atk, def)) continue;
        if (r[1]) {
          const want = r[1]
            .split(/[,·\/、]/)
            .map(x => KO_TYPE[x.trim()] || x.trim())
            .filter(Boolean);
          const dt = (q && q.defTypes) || def.types || [];
          if (!want.some(t => dt.includes(t))) continue;
        }
        R.push({ by: p.name, ok: () => true, p: !!r[3], a: !!r[2] });
      }
    } /* 11-26 다음기술 방호무시 (포켓몬) · 트레이너방호무시 (트레이너 고유 — 삼각) */
    if (!R.length) return null;
    const DL = [].concat(def.pots || [], def.excl ? [def.excl] : [], def.exclX || []);
    const ho = n => {
      const nm = String(n || '')
        .replace(/『|』/g, '')
        .trim();
      let p = DL.find(
        x =>
          x &&
          String(x.name || '')
            .replace(/『|』/g, '')
            .trim() === nm
      );
      let k = 'p';
      if (!p) {
        const an = String(def.ability || '')
          .replace(/『|』/g, '')
          .trim();
        if (an && an === nm) return /【\s*방호\s*】/.test(String(def.abilityEff || abEff(def.ability) || '')) ? 'a' : '';
      }
      if (!p) {
        const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
        const U = ((B0.trainers || {})[def.tid] || {}).unique || [];
        p = U.find(
          x =>
            x &&
            String(x.name || '')
              .replace(/『|』/g, '')
              .trim() === nm
        );
        k = 't';
      }
      /* 11-26 트레이너 고유의 【방호】 = 't' (트레이너방호무시 · 삼각만) */ return !!p && /【\s*방호\s*】/.test(String(p.eff || '')) ? k : '';
    };
    return e => {
      if (!e) return null;
      const k = ho(e.name);
      if (!k) return null;
      const r = R.find(x => (k === 't' ? x.t : k === 'a' ? x.a : x.p !== false) && x.ok(String(e.name || '')));
      return r ? r.by : null;
    };
  } /* 포켓몬 【방호】 = 예전 규칙(올드 타입 · 추격 · 방호무시) · 트레이너 【방호】 = 트레이너방호무시만 */
  /* 11-26 364 「『X』의 배율을 강화(a배→b배)한다」(풀 플레이트 아머 — 『약점 내성』 0.85→0.67): 그 포켓몬의 포텐셜 · 전용 글에 조건 없이 적혀 있으면 이름이 X 인 위력 · 완화 줄의 배율 a 를 b 로 (「~에 대한」 · 「~때」가 앞에 붙은 줄은 손으로) */
  /* 11-26 368 조건 붙은 꼴: 이름은 『X』 또는 「특성 : X」(샴언니의 인내), 배율은 (a배→b배) 또는 (b배)만(매복악의 매복).
     앞에 붙는 조건은 preCond(표 PRE_COND)가 아는 것만 — 「상성 : a배~b배」가 (아닌|인) 기술에 대한(멸망룡의 용린) · 「통상 교대」로 나온 포켓몬에게(매복악의 매복). 모르는 조건이 붙은 줄은 손으로 */
  const VT_RE =
    /(?:『\s*([^』]+?)\s*』|「\s*특성\s*[:：]\s*([^」]+?)\s*」)\s*의\s*배율을\s*강화\s*\(\s*(?:([\d.]+)\s*배?\s*(?:→|->|⇒)\s*)?([\d.]+)\s*배\s*\)/;
  /* 11-26 글 앞 조건을 한 곳에 (PRE_COND · preCond): 글로 읽는 자동화 — 배율 고치기(vTune) · 【방호】 무시(hoIgnOf) — 가 본문 앞에 붙은 조건을 같은 표로 판정한다.
    머리 태그 【…】/ 와 ①② 는 떼고, 앞에서부터 아는 꼴을 하나씩 떼어 내며 본다. 모르는 말이 남으면 false(손으로) — 새 조건 꼴은 표에 한 줄.
    q = 공격 문맥(attackMods 의 q: eff 상성 · pow 위력 · tags · move) · own = 글 주인 · oth = 맞은편 */
  const pcNq = x => String(x || '').replace(/[『』「」\s]/g, '');
  const PRE_COND = [
    /* 「상성 : a배(~b배)」(가) 인 · 아닌 기술(에 대한 · 이) */
    {
      re: /^「\s*상성\s*[:：]\s*([\d.]+)\s*배\s*(?:[~∼〜-]\s*([\d.]+)\s*배)?\s*」\s*(?:이|가)?\s*(아닌|인)\s*기술(?:에\s*대한|이|가)?/,
      ok: (m, q) => {
        if (!q || q.eff == null || !isFinite(+q.eff)) return false;
        const lo = +m[1],
          hi = m[2] ? +m[2] : lo;
        const inR = +q.eff >= lo - 0.001 && +q.eff <= hi + 0.001;
        return m[3] === '인' ? inR : !inR;
      }
    },
    /* 「통상 교대」로 나온 포켓몬에게 — 맞은편이 이번 턴 통상 교대로 나왔다 */
    { re: /^「\s*통상\s*교대\s*」\s*로\s*나온\s*포켓몬\s*에게/, ok: (m, q, own, oth) => !!(oth && +oth.inSw && +oth.inT === curTurn()) },
    /* 「위력 : N」 이상 · 이하인 기술(「통상기」)이 */
    {
      re: /^「\s*위력\s*[:：]\s*(\d+)\s*」\s*(이상|이하)\s*인\s*(?:「\s*(통상기)\s*」|기술)\s*(?:이|가)/,
      ok: (m, q) => {
        if (!q || !(+q.pow > 0)) return false;
        if (m[3] && !(q.tags || []).includes('통상기')) return false;
        return m[2] === '이상' ? +q.pow >= +m[1] : +q.pow <= +m[1];
      }
    },
    /* 「예리 : C+N」일 때 — 글 주인의 급소 랭크가 N 이상 */
    { re: /^「\s*예리\s*[:：]\s*C\s*\+\s*(\d)\s*」\s*(?:이상\s*)?일\s*때/, ok: (m, q, own) => (+((own && own.rank) || {}).critical || 0) >= +m[1] },
    /* 「기술 이름」이 — 지금 내는 기술 (맨 뒤: 낫표에 콜론이 없는 것만) */
    { re: /^「\s*([^」:：]+?)\s*」\s*(?:이|가)(?=\s|$)/, ok: (m, q) => !!(q && q.move) && pcNq(q.move) === pcNq(m[1]) }
  ];
  /* 걷기 하나로: fn 이 있으면 꼴마다 판정까지(preCond), 없으면 「엔진이 아는 조건뿐인가」만(preCondKnown — 추천기 안내용) */
  function preCondWalk(pre, fn) {
    let s = String(pre || '')
      .replace(/[①②③④⑤]/g, '')
      .replace(/【[^】]*】/g, '')
      .replace(/^[\s\/]+|\s+$/g, '');
    for (let n = 0; s && n < 6; n++) {
      let hit = null;
      for (const R of PRE_COND) {
        const m = s.match(R.re);
        if (m) {
          hit = [R, m];
          break;
        }
      }
      if (!hit || (fn && !fn(hit[0], hit[1]))) return false;
      s = s.slice(hit[1][0].length).replace(/^[\s,]+/, '');
    }
    return !s;
  }
  const preCond = (pre, q, own, oth) => preCondWalk(pre, (R, m) => R.ok(m, q, own, oth));
  const preCondKnown = pre => preCondWalk(pre, null);
  /* 글 한 덩이를 절(줄 · ①②)로 */
  const clausesOf = t =>
    String(t || '')
      .replace(/<br\s*\/?>/g, '\n')
      .split(/\n|(?=[①②③④⑤])/);
  /* 특성 · 포텐셜의 【방호】 무시 글 꼴 (hoIgnOf 가 읽는다) + 엔진이 그 글을 읽는지(hoReads — 추천기가 「엔진이 글로 읽는다」 안내에 쓴다) */
  const HO_TXT =
    /(?:「\s*타입\s*[:：]\s*([^」]+)」\s*인\s*)?상대(?:의)?\s*(「\s*특성\s*」)?\s*(『\s*포텐셜\s*』|포텐셜)?\s*의\s*【\s*방호\s*】\s*(?:효과)?(?:를|을)?\s*무시/;
  function hoReads(text) {
    for (const cl of clausesOf(text)) {
      const r = cl.match(HO_TXT);
      if (r && (r[2] || r[3]) && preCondKnown(cl.slice(0, r.index)))
        return {
          trait: !!r[2],
          pot: !!r[3],
          cond: !!cl
            .slice(0, r.index)
            .replace(/[①②③④⑤]/g, '')
            .replace(/【[^】]*】/g, '')
            .replace(/[\s\/]/g, '')
        };
    }
    return null;
  }
  function vTune(own, e, q, oth) {
    try {
      if (!own || !e || !e.name) return e.v;
      const nq = x => String(x || '').replace(/[『』「」\s]/g, '');
      const nm = nq(e.name);
      for (const p of [].concat(own.pots || [], own.excl ? [own.excl] : [], own.exclX || [])) {
        if (!p || p.ph) continue;
        for (const seg of String(p.eff || '')
          .replace(/<br\s*\/?>/g, '\n')
          .split(/\n|(?=[①②③④⑤])/)) {
          const r = seg.match(VT_RE);
          if (!r || nq(r[1] || r[2]) !== nm) continue;
          if (!preCond(seg.slice(0, r.index), q, own, oth)) continue;
          if (r[3] == null || Math.abs(+e.v - +r[3]) < 0.011) return +r[4];
        }
      }
    } catch (x) {}
    return e.v;
  }
  /* 11-26 366 「「X」(이/가) 상대의 『Y』를 무시한다」(오른 『화산의 노여움』 — 「지진」이 상대의 『병법술』을 무시): 때리는 쪽 포텐셜 · 전용 글에 있으면,
     그 기술(X)을 낼 때 이름이 Y 인 상대 쪽 완화 줄(맞는 포켓몬의 것 · 「기술자체」로 필드에 깔린 것 모두)을 건너뛴다. 【방호】 무시(hoIgnOf)와는 따로 — 이름으로만 본다 */
  function nameIgnOf(atk, q) {
    try {
      if (!atk || !q || !q.move) return null;
      const nq = x => String(x || '').replace(/[『』「」\s]/g, '');
      const mv = nq(q.move);
      const R = [];
      for (const p of [].concat(atk.pots || [], atk.excl ? [atk.excl] : [], atk.exclX || [])) {
        if (!p || p.ph) continue;
        for (const r of String(p.eff || '').matchAll(/「([^」]+)」\s*(?:이|가)\s*상대의\s*『\s*([^』]+?)\s*』\s*(?:을|를)\s*무시/g))
          if (nq(r[1]) === mv) R.push({ by: p.name, nm: nq(r[2]) });
      }
      if (!R.length) return null;
      return e => {
        const r = e && R.find(x => x.nm === nq(e.name) || (e.uniq && x.nm === nq(e.uniq)));
        return r ? r.by : null;
      };
    } catch (x) {
      return null;
    }
  }
  /* 12-29 망령 「병법술이 아군 전체기에 터지는 이슈가 있군요」: 「기술자체」 완화는 「상대의 「전체기」」 — 자기 편이 내보낸 기술에 휘말린 것이면 가진 포켓몬 자신에게도 안 건다 */
  function allyMoveSkip(e, atk, def) {
    if (!e.fm || !atk) return false;
    const b = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    return teamOf(b, atk) === teamOf(b, def);
  }
  /* 12-29 망령 「병법술은 유일이잖아. 중첩이 안되야지」: 완화 줄의 「유일」(uniq = 묶는 이름, 1 이면 자기 이름) — 같은 이름끼리는 누가 가졌든 가장 센 것 하나만.
     seen 에 지금까지 곱한 것을 적고, 새로 곱할 배율을 돌려준다(0 = 이미 같거나 더 센 것이 걸렸다) */
  function uniqTake(seen, e, v, out) {
    if (!e.uniq) return v;
    const nm = e.uniq === 1 ? e.name : e.uniq;
    const was = seen[nm];
    if (was && was.v <= v) return 0;
    if (was) out.names = out.names.filter(x => x.uniq !== nm);
    seen[nm] = { v };
    return was ? v / was.v : v;
  }
  function attackMods(atk, def, q) {
    const out = { boost: 1, guard: 1, cg: 0, cr: 0, cx: '', names: [] };
    const UNIQ = {};
    const HOI = hoIgnOf(atk, def, q);
    const NIG = nameIgnOf(atk, q);
    for (const e of liveMods(atk)) {
      if (e.kind !== 'boost') continue;
      if (+e.acc && +e.v === 1 && !e.cr && !e.cx && !e.sure && !e.next) continue;
      if (+e.es && +e.v === 1 && !e.cr && !e.cx && !e.bc) continue;
      /* 상성 줄은 effOver 몫 */ /* 명중만 바꾸는 줄은 accMods 몫 */ const qq = Object.assign({}, q, {
        roles: (def.fx && def.fx.roles) || [],
        egg: def.egg || []
      });
      if (!matchMod(e.ro && e.ro.length && potSure(atk, e.name) ? Object.assign({}, e, { ro: [] }) : e, qq)) continue;
      if (!dynOk(e, atk, def, qq)) continue;
      if (!pcPass(e, atk, q)) continue;
      if (e.pset) {
        out.pset = +e.pset;
        out.names.push({ key: e.key + '|ps', kind: e.kind, who: atk.id, txt: `${atk.name} 「${e.name}」 위력 = ${e.pset}` });
        if (+e.v === 1) continue;
      }
      const tv = vTune(atk, e, qq, def);
      out.boost *= tv;
      out.cr += e.cr || 0;
      if (e.bc) out.bc = (out.bc || []).concat([e.name]);
      if (e.as) out.as = e.as;
      if (e.pp) out.pp = e.name;
      if (e.pp && +e.ppv > 0 && def && (def.states || {}).Protect) {
        out.boost *= +e.ppv;
        out.names.push({
          key: e.key + '|ppv',
          kind: e.kind,
          who: atk.id,
          txt: `${atk.name} 「${e.name}」 「방어」를 뚫은 대미지 ×${Math.round(e.ppv * 100) / 100}`
        });
      }
      if (e.pb) out.pb = e.name;
      if (e.sh) out.sh = e.name;
      if (e.cx) out.cx = e.cx;
      if (e.sure) out.sure = 1;
      if (e.uturn) out.uturn = 1;
      out.names.push({
        key: e.key,
        kind: e.kind,
        who: atk.id,
        txt: e.next
          ? `${atk.name} 「${e.name}」 다음 기술: ${nextTxt(e)}`
          : +e.v === 1 && (e.pp || e.pb) && !e.cr
            ? `${atk.name} 「${e.name}」 「방어」 ${e.pb ? '해제' : '관통'}`
            : +e.v === 1 && e.as && !e.cr
              ? `${atk.name} 「${e.name}」 「${STAT_KO[e.as] || e.as}」(으)로 대미지 계산${e.das ? ` (받는 쪽은 「${STAT_KO[e.das] || e.das}」)` : ''}`
              : +e.v === 1 && e.bc && !e.cr
                ? `${atk.name} 「${e.name}」 분류 — 물리 · 특수 중 대미지가 큰 쪽`
                : +e.v === 1 && e.cr
                  ? `${atk.name} 「${e.name}」 급소 C+${e.cr}`
                  : `${atk.name} 「${e.name}」 ×${tv}${e.cr ? ' · 급소 C+' + e.cr : ''}`
      });
    }
    const MOLD = atk && def && atk.id !== def.id && (moldQ(atk, q) || !!(q && q.moldMv));
    const defAb = String((def && def.ability) || '')
      .replace(/『|』/g, '')
      .trim();
    for (const e of liveMods(def)) {
      if (e.kind !== 'guard') continue;
      if (allyMoveSkip(e, atk, def)) continue;
      if (e.hf && !(def.hp && +def.hp.cur >= +def.hp.max)) continue;
      /* 11-03: 「HP : 가득」일 때만 (익스펜션 : 드래곤 · 멀티스케일 꼴) */ if (MOLD && defAb && e.name === defAb) {
        out.names.push({ key: '_mold', who: atk.id, txt: `${atk.name} 특성 무시 — ${def.name} 「${defAb}」 완화 무시` });
        continue;
      }
      if (HOI) {
        const by = HOI(e);
        if (by) {
          out.names.push({ key: '_hoi|' + e.key, who: atk.id, txt: `${atk.name} 「${by}」 — ${def.name} 「${e.name}」 【방호】 무시` });
          continue;
        }
      }
      if (NIG) {
        const by = NIG(e);
        if (by) {
          out.names.push({ key: '_nig|' + e.key, who: atk.id, txt: `${atk.name} 「${by}」 — ${def.name} 『${e.name}』 무시` });
          continue;
        }
      }
      const qq = Object.assign({}, q, { roles: (atk.fx && atk.fx.roles) || [], egg: atk.egg || [] });
      if (!matchMod(e, qq)) continue;
      if (!dynOk(e, def, atk, qq)) continue;
      if (+e.v === 0) continue;
      if (!pcPass(e, def, q)) continue;
      /* ×0 = 무효 — nullOf 몫 */ if (e.np && +e.v === 1 && !e.cg && !e.cx && !e.ed && !e.df) continue;
      /* 관통무시만 있는 줄은 웹툴 방어 판정 몫 */ const onlyCx = +e.v === 1 && !e.cg;
      if (onlyCx && (atk.id === def.id || (q && q.cat === '변화'))) continue;
      /* 급소만 막는 효과(조가비갑옷 …)는 자기 기술 · 변화기에선 이름을 안 띄운다 */ const tv = vTune(def, e, qq, atk);
      const take = uniqTake(UNIQ, e, tv, out);
      if (!take) continue;
      out.guard *= take;
      if (e.ed) out.endure = 1;
      if (e.df) {
        out.defer = e.name || '미루기';
        if (+e.df === 2) out.deferAll = 1;
      }
      out.cg += e.cg || 0;
      if (e.cx === 'none') out.cx = 'none';
      out.names.push({
        key: e.key,
        kind: e.kind,
        who: def.id,
        uniq: e.uniq === 1 ? e.name : e.uniq,
        txt: `${def.name} 「${e.name}」 ${e.df ? '빈사 대미지를 행동 뒤로' : e.ed ? (+tv === 1 ? '' : '×' + tv + ' · ') + '빈사 견딤' : onlyCx && e.cx === 'none' ? '급소 없음' : +e.v === 1 && +e.cg < 0 ? '급소에 맞기 쉬움 C+' + -e.cg : +e.v === 1 && +e.cg > 0 ? '급소 방호 ' + e.cg : '×' + tv}`
      });
    }
    /* 11-10 「기술자체」 완화: 필드 위 상대 편(공격하는 쪽의 반대 편) 포켓몬이 가진 것 — 맞는 쪽이 누구든 그 기술에 곱한다 (맞는 쪽 자신의 것은 위 길에서 이미) */
    {
      const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
      const qq = Object.assign({}, q, { roles: (atk.fx && atk.fx.roles) || [], egg: atk.egg || [] });
      for (const M of Object.values(B0.mons || {})) {
        if (!M || M.id === def.id || !M.entry || !M.hp || +M.hp.cur <= 0 || teamOf(B0, M) === teamOf(B0, atk)) continue;
        for (const e of liveMods(M)) {
          if (e.kind !== 'guard' || !e.fm || +e.v === 0) continue;
          if (NIG) {
            const by = NIG(e);
            if (by) {
              out.names.push({ key: '_nig|' + e.key, who: atk.id, txt: `${atk.name} 「${by}」 — ${M.name} 『${e.name}』 무시` });
              continue;
            }
          }
          if (e.st === 'def' && q && typeof q.ordAtkOf === 'function' && q.ordAtkOf(M)) continue;
          if (!matchMod(Object.assign({}, e, { st: '' }), qq)) continue;
          if (!dynOk(e, M, atk, qq)) continue;
          if (!pcPass(e, M, q)) continue;
          const take = uniqTake(UNIQ, e, vTune(def, e), out);
          if (!take) continue;
          out.guard *= take;
          const uniq = e.uniq === 1 ? e.name : e.uniq;
          out.names.push({ key: e.key + '|fm', kind: e.kind, who: M.id, uniq, txt: `${M.name} 「${e.name}」 상대 기술 ×${e.v}` });
        }
      }
    }
    pcNames(q, out);
    out.boost = Math.round(out.boost * 1000) / 1000;
    out.guard = Math.round(out.guard * 1000) / 1000;
    return out;
  }
  /* 11-05 망령 「약점회피 같은 건 자동화 못 시켜?」: 조건부 회피 강화 (구문 「회피 ×1.1 굉장」) — 맞는 쪽(def)의 것만, 조건은 위력 완화와 같은 matchMod. 오레마스 명중 판정이 evaMult 로 곱한다 */
  /* 11-08 망령 「특정 기술일 때 명중률 강화(뇌선인의 뇌법 · 킥의오니 …)」: 때리는 쪽 위력 강화 줄의 「명중×N」 — 조건은 matchMod 그대로. 오레마스 명중 판정이 accMult 에 곱한다 */
  function accMods(atk, def, q) {
    const out = { v: 1, names: [] };
    for (const e of liveMods(atk)) {
      if (e.kind !== 'boost' || !+e.acc || +e.acc === 1) continue;
      const qq = Object.assign({}, q, { roles: (def.fx && def.fx.roles) || [], egg: def.egg || [] });
      if (!matchMod(e, qq)) continue;
      if (!dynOk(e, atk, def, qq)) continue;
      if (!pcPass(e, atk, q)) continue;
      out.v *= +e.acc;
      out.names.push({ key: e.key + '|acc', kind: 'acc', who: atk.id, txt: `${atk.name} 「${e.name}」 명중 ×${e.acc}` });
    }
    out.v = Math.round(out.v * 1000) / 1000;
    return out;
  }
  function evaMods(atk, def, q) {
    const out = { v: 1, names: [] };
    for (const e of liveMods(def)) {
      if (e.kind !== 'eva') continue;
      const qq = Object.assign({}, q, { roles: (atk.fx && atk.fx.roles) || [], egg: atk.egg || [] });
      if (!matchMod(e, qq)) continue;
      if (!dynOk(e, def, atk, qq)) continue;
      if (!pcPass(e, def, q)) continue;
      out.v *= e.v;
      out.names.push({ key: e.key, kind: e.kind, who: def.id, txt: `${def.name} 「${e.name}」 회피 ×${e.v}` });
    }
    out.v = Math.round(out.v * 1000) / 1000;
    return out;
  }
  /* 11-09 감우 54-C: 조건부 강화 무시 목록(F.iuL) — 공격 쪽(atk)의 「공격시」 줄은 맞는 쪽 방어 · 회피, 맞는 쪽(def)의 「받음」 줄은 공격 쪽 공격 · 명중.
    돌려줌 {def:{code,name}, eva, atk, acc} (code 는 웹툴 aigdef/aigatk 값: 0 상승·강화 · 1 감소·저하 · 2 상승(랭크) · 3 강화(배율) · 4 감소(랭크) · 5 저하(배율) · 6 랭크 변화 · 7 변화 모두 · 8 배율 변화) */
  function iuCode(iu) {
    const lv = iu.lv || '';
    if (iu.all) return lv === 'rank' ? 6 : lv === 'mod' ? 8 : 7;
    if (iu.dn) return lv === 'rank' ? 4 : lv === 'mod' ? 5 : 1;
    return lv === 'rank' ? 2 : lv === 'mod' ? 3 : 0;
  }
  /* 11-23 11:09 망령 「「타입 : 악」일 때 자신의 『킬러』가 반드시 발동한다 — 이런 건 되고 있음?」(에마 『에마의 절망』): 자기 포텐셜 글에 「(「타입 : X」일 때) 자신의 『이름』(이|가) 반드시 발동한다」가 있고 조건이 맞으면, 그 포텐셜 줄의 역할 조건(『에이스』 상대일 때만)을 떼고 건다 */
  function potSure(m, name) {
    try {
      if (!m || !name) return false;
      const nq = x => String(x || '').replace(/[『』\s]/g, '');
      const me = nq(name);
      for (const p of [...(m.pots || []), m.excl, ...(m.exclX || [])]) {
        const e = String((p && p.eff) || '');
        for (const cl of e.split(/\n|(?=[①-⑳])/)) {
          const x = cl.match(/(?:「타입\s*:\s*([^」]+)」\s*일\s*때\s*)?자신의\s*『([^』]+)』\s*(?:이|가)\s*반드시\s*발동한다/);
          if (!x || nq(x[2]) !== me) continue;
          if (x[1]) {
            const want = x[1].split(/[,·\/]/).map(t => KO_TYPE[t.trim()] || t.trim());
            if (!typesOf(m).some(t => want.includes(t))) continue;
          }
          return true;
        }
      }
    } catch (e) {}
    return false;
  }
  function iuList(atk, def, q) {
    const o = {};
    const sc = (e, k) => !e.scope || e.scope === 'both' || String(e.scope).split(',').includes(k);
    const roOk = (e, who) =>
      !e.ro ||
      !e.ro.length ||
      ((who && who.fx && who.fx.roles) || [])
        .concat(who && who.role ? [String(who.role).replace(/『|』/g, '')] : [])
        .flatMap(r => [r, ...roleFams(r)])
        .some(r => e.ro.includes(r));
    const t = curTurn();
    for (const e of (atk && atk.fx && atk.fx.iuL) || []) {
      if (e.until >= 0 && t > e.until) continue;
      if (!(e.dir === 'atk' || e.dir === 'both')) continue;
      if (!roOk(e, def) && !potSure(atk, e.name)) continue;
      if (!condAll(e, atk, def, q, true)) continue;
      if (!pcPass(e, atk, q)) continue;
      for (const k of ['def', 'eva']) if (sc(e, k) && !o[k]) o[k] = { code: iuCode(e), name: e.name };
    }
    for (const e of (def && def.fx && def.fx.iuL) || []) {
      if (e.until >= 0 && t > e.until) continue;
      if (!(e.dir === 'recv' || e.dir === 'both')) continue;
      if (!roOk(e, atk)) continue;
      if (!condAll(e, def, atk, q, false)) continue;
      if (!pcPass(e, def, q)) continue;
      for (const k of ['atk', 'acc']) if (sc(e, k) && !o[k]) o[k] = { code: iuCode(e), name: e.name };
    }
    return o;
  }
  /* 쓴 뒤: 횟수 있는 항목을 깎는다 (b 사본의 포켓몬에) */
  function consume(b, names) {
    const out = [];
    for (const n of names || []) {
      const m = b.mons[n.who];
      if (!m || !m.fx) continue;
      if (!Array.isArray(m.fx.mods)) continue;
      /* 11-23 fx 에 sp 만 있는 포켓몬(빈 배열은 DB 에 안 남는다)에서 적용이 멈추던 것 */ const e = m.fx.mods.find(
        x => x.key === n.key && (!n.kind || !x.kind || x.kind === n.kind)
      );
      if (!e) continue;
      if (e.offst && m.states && m.states[e.offst]) {
        delete m.states[e.offst];
        out.push(`${m.name} 「${e.name}」 — 「${stKo(e.offst)}」 상태를 해제했다`);
      }
      if (e.uses > 0) {
        e.uses--;
        if (e.uses === 0) {
          m.fx.mods = m.fx.mods.filter(x => x !== e);
          if (e.next) {
            m.fx.prio = (m.fx.prio || []).filter(x => x.key !== e.key);
            if (m.flags && m.flags.pursuitBy === e.name) {
              delete m.flags.pursuit;
              delete m.flags.pursuitBy;
            }
          }
        }
      }
    }
    return out;
  }
  /* 다음 기술 필중 · 유턴 (공격 창이 명중 전에 본다) */
  function nextOf(m, q) {
    return nextAll(m).filter(e => nextFit(e, q));
  }
  /* 12-10 망령 「속이기 타이밍 같은 거야 — 다른 기술을 내보내면 효과 사라져」: 거르개(기술 · 필중기 · 대상)와 상관없이 기술을 내보내면 「다음 기술」은 모두 쓴 것 (웹툴 공격 적용이 뗀다) */
  function nextAll(m) {
    return ((m && m.fx && m.fx.mods) || []).filter(e => e.next && e.uses !== 0 && !itemOff(m, e));
  }
  /* 11-28: oth = 그 기술의 대상(있으면) — 상대특성 · 상대타입 같은 상대 조건 우선도 (웹툴 순서 열쇠가 고른 대상을 넘긴다) */
  /* 12-25 망령 (로버트 피츠로이 『웨더 쉽』 「②【지원】/『항법술』로 내보내는 「안개제거」의 「우선도 : +1」」):
    【지원】이면 볼 안에 있을 때, 아니면 필드 위일 때 — 같은 트레이너의 포켓몬이 그 포텐셜의 기능 확장으로 낸 그 기술에만 */
  const EXT_PRIO_RE = /『([^』]+)』\s*(?:으로|로)\s*내보내는\s*「([^」]+)」\s*(?:기술)?의\s*「\s*우선도\s*:\s*([+\-]\d+)\s*」/;
  function extPrioOf(m, mv) {
    const via = mv && mv.ext && mv.ext.pot;
    if (!via || !m) return 0;
    const nq = x => String(x || '').replace(/[『』\s]/g, '');
    const B0 = RUNB || (((window.OM_APP || {}).ST || {}).state || {}).battle || {};
    let sum = 0;
    for (const x of Object.values(B0.mons || {})) {
      if (!x || x.tid !== m.tid || !(x.hp && x.hp.cur > 0)) continue;
      for (const p of [...(x.pots || []), x.excl, ...(x.exclX || [])]) {
        if (!p || (x.potOff && x.potOff[p.name])) continue;
        for (const seg of String(p.eff || '').split(/(?=[①②③④⑤])/)) {
          const r = seg.match(EXT_PRIO_RE);
          if (!r || nq(r[1]) !== nq(via) || nq(r[2]) !== nq(mv.name)) continue;
          if (!!x.entry === !/【\s*지원\s*】/.test(seg)) sum += +r[3];
        }
      }
    }
    return sum;
  }
  function prioOf(m, mv, oth) {
    let p = (+(mv && mv.prio) || 0) + extPrioOf(m, mv);
    let set = null;
    const t = curTurn();
    {
      const st = (m && m.states) || {};
      if (st.GlassShoes) p += 0.5;
      if (st.Positioning) p += 1;
    }
    /* 11-08 51-2 ㉒ 유리구두 +0.5 · 자세잡기 +1 (기술을 내보내면 웹툴 공격 적용이 푼다) */ /* 11-07 망령 「복합기는 첫째 · 둘째 타입 관계없다」: 「X 타입 기술」 우선도 조건은 기술의 모든 타입 중 하나라도 맞으면 */ const TS =
      window.OM_STATS;
    const mty = [
      mv && mv.typeEn,
      ...String((mv && mv.type) || '')
        .split(/[()/,]/)
        .map(x => x.trim())
        .filter(Boolean)
        .map(x => (TS && TS.typeEn ? TS.typeEn(x) : x))
    ].filter(Boolean);
    for (const e of (m.fx && m.fx.prio) || []) {
      if (e.turn >= 0 && e.turn < t) continue;
      if (itemOff(m, e)) continue;
      if (e.cat && e.cat !== 'all' && e.cat !== mv.cat) continue;
      if (e.type && !mty.includes(e.type)) continue;
      if (e.tag && !e.tag.split(',').some(x => String(mv.tag || mv.name || '').includes(x.trim()))) continue;
      if (
        hasCond(e) &&
        !condAll(
          e,
          m,
          oth || null,
          {
            move: String((mv && mv.name) || ''),
            types: mty,
            tags: String((mv && mv.tag) || '')
              .split(/[,/·\s]+/)
              .filter(Boolean),
            pow: +(mv && mv.pow) || 0,
            sureMv: !+(mv && mv.acc)
          },
          true
        )
      )
        continue;
      if (e.pc && detRoll(m, e) > +e.pc) continue;
      if (e.mode === 'set') set = e.v;
      else p += e.v;
    }
    return set != null ? set : p;
  }
  /* 11-09 감우: 확률 우선도가 이번 턴 붙었나 (순서 표시 · 로그용) */
  function prioPcNote(m, mv) {
    const out = [];
    for (const e of (m && m.fx && m.fx.prio) || []) {
      if (!e.pc) continue;
      const r = detRoll(m, e);
      out.push(`「${e.name}」 ${e.pcl || e.pc + '%'} ${r <= +e.pc ? '성공' : '실패'} (${r}/${e.pc})`);
    }
    return out;
  }
  /* 턴 종료: 기한 지난 항목 정리 */
  function turnEnd(b) {
    const t = +b.turn || 0;
    const L = [];
    for (const id in b.mons || {}) {
      const m = b.mons[id];
      /* 11-03 21:01 망령 「타입변경 · 특성변경 턴제 지정」: 「타입 변경 물 2턴」 · 「특성 변경 ○○ 2턴」 — 그 턴 종료 때 원래대로 */
      if (m.typeUntil != null && t >= +m.typeUntil) {
        typesUndo(m);
        L.push(`${m.name} 타입 원래대로 (지속 끝)`);
      }
      if (m.abUntil != null && t >= +m.abUntil) {
        if (resetAb(m)) L.push(`${m.name} 특성 원래대로 (지속 끝)`);
        delete m.abUntil;
      }
      if (!m.fx) continue;
      const F = m.fx;
      const gone = [];
      F.mods = F.mods.filter(e => {
        const dead = (e.turn >= 0 && e.turn <= t) || (e.until >= 0 && t >= e.until) || e.uses === 0;
        if (dead) gone.push(e.name);
        return !dead;
      });
      F.noind = F.noind.filter(e => !(e.until >= 0 && t >= e.until));
      F.nodrop = F.nodrop.filter(e => !(e.until >= 0 && t >= e.until));
      if (F.immune) F.immune = F.immune.filter(e => !(e.until >= 0 && t >= e.until));
      if (F.chance) F.chance = F.chance.filter(e => !(e.until >= 0 && t >= e.until));
      if (F.sp) F.sp = F.sp.filter(e => !(e.until >= 0 && t >= e.until));
      if (F.iuL) F.iuL = F.iuL.filter(e => !(e.until >= 0 && t >= e.until));
      F.prio = F.prio.filter(e => !(e.turn >= 0 && e.turn <= t));
      if (F.float && F.float.until >= 0 && t >= F.float.until) F.float = null;
      if (F.bases && F.bases.length) {
        const n0 = F.bases.length;
        F.bases = F.bases.filter(e => !(e.until >= 0 && t >= e.until));
        if (F.bases.length !== n0) {
          baseSync(m);
          L.push(`${m.name} 종족치 원래대로 (지속 끝)`);
        }
      }
      if (gone.length) L.push(`${m.name} 「${gone.join('」「')}」 끝`);
    }
    return L;
  }

  /* ── 조각 06_chips_trigger.js — 카드 효과 칩 · 발동 시점 · 확률 ── */
  /* ===== 포켓몬 카드에 보여 줄 효과 칩 ===== */
  /* every = 화면에서 하나로 묶는 겹친 칩까지 전부 (12-22: 퇴장할 때 그 포켓몬이 건 것이 묶여 안 보여 남던 것 — 웹툴 auraOff) */
  function chips(m, every) {
    const out = [];
    for (const e of every ? heldMods(m) : liveMods(m))
      out.push(
        e.next
          ? { t: '다음 기술', title: e.name + ' — 다음 기술에 ' + nextTxt(e, m), id: 'mods:' + e.key, name: e.name }
          : {
              t: `${e.kind === 'boost' ? '위력' : e.kind === 'eva' ? '회피' : '피해'} ×${e.v}${e.kind === 'eva' && e.eff === 'super' ? ' (약점)' : ''}${e.pc ? ' (' + (e.pcl || e.pc + '%') + ')' : ''}`,
              title: modDesc(e),
              id: 'mods:' + e.key,
              name: e.name
            }
      );
    for (const e of (m.fx && m.fx.noind) || [])
      out.push({
        t: e.kind === 'switch' ? '교대 무시' : e.kind === 'freesw' ? '반드시 교대' : e.kind === 'half' ? '비례 반감' : '비례 무시',
        title: e.name + ' — ' + NOIND_KO[e.kind || ''] + (e.heal ? ' (비례 회복도 반감)' : ''),
        id: 'noind:' + e.key,
        name: e.name
      });
    for (const e of (m.fx && m.fx.prio) || [])
      if (!e.next) out.push({ t: `우선도 ${e.mode === 'set' ? '=' : e.v > 0 ? '+' : ''}${e.v}`, title: e.name, id: 'prio:' + e.key, name: e.name });
    for (const e of (m.fx && m.fx.immune) || [])
      out.push({
        t: '면역 ' + e.states.map(x => (x === 'abnormal' ? '상태 이상' : x === 'volatile' ? '상태 변화' : stKo(x))).join('·'),
        title: e.name,
        id: 'immune:' + e.key,
        name: e.name
      });
    for (const e of (m.fx && m.fx.nodrop) || [])
      out.push({ t: (e.st ? STAT_KO[e.st] + ' ' : '') + '감소 무시', title: e.name, id: 'nodrop:' + e.key, name: e.name });
    for (const e of (m.fx && m.fx.mults) || [])
      out.push({
        t: '배율 ' + multLabel(e.stats),
        title:
          e.name +
          ' — ' +
          Object.entries(e.stats)
            .map(([k, v]) => (STAT_KO[k] || k) + ' ×' + v)
            .join(' · ') +
          (e.temp ? ' (턴 종료까지)' : ''),
        id: 'mults:' + e.key,
        name: e.name
      });
    for (const e of (m.fx && m.fx.cmults) || []) {
      let on = false;
      try {
        on = dynOk(e, m, null, {}) || !!(e.alt && xOk(e.alt, m, null, {}));
      } catch (er) {}
      out.push({
        t: '배율 ' + multLabel(e.stats) + (on ? '' : ' (꺼짐)'),
        title: e.name + ' — 조건부 배율 · 조건:' + condStr(e) + (e.alt ? ' 또는' + condStr(e.alt) : '') + (on ? ' (지금 맞음)' : ' (지금 안 맞음)'),
        id: 'cmults:' + e.key,
        name: e.name
      });
    }
    for (const e of (m.fx && m.fx.bases) || [])
      out.push({
        t:
          '종족치 ' +
          Object.entries(e.v || {})
            .map(([i, v]) => BR_SK[i] + ' ' + gradeV(v))
            .join('·'),
        title: e.name + ' — 배틀 중 종족치 변경 (해제 · 교대하면 원래대로)' + (e.until >= 0 ? ' · ' + e.until + '턴 종료까지' : ''),
        id: 'bases:' + e.key,
        name: e.name
      });
    for (const e of spOf(m)) out.push({ t: SP_KO[e.sp] || e.sp, title: e.name + ' — ' + spDesc(e), id: 'sp:' + e.key, name: e.name });
    for (const e of (m.fx && m.fx.chance) || [])
      out.push({
        t: e.sure ? '확률 반드시' : '확률 ' + (e.v > 0 ? '+' : '') + e.v + '%p',
        title: e.name + ' — 확률 효과 ' + (e.sure ? '반드시 발동' : '발동 확률 보정') + (e.uses > 0 ? ' · 남은 ' + e.uses + '회' : ''),
        id: 'chance:' + e.key,
        name: e.name
      });
    for (const e of (m.fx && m.fx.rkx) || [])
      out.push({
        t: '랭크 ' + rkxTxt(e),
        title: (e.name || '') + ' — 이 포켓몬의 랭크 변화를 ' + rkxTxt(e) + (e.sw ? ' (서로 뒤바꿈)' : ' (대신)'),
        id: 'rkx:' + e.key + '|' + e.a + '|' + e.b,
        name: e.name
      });
    for (const e of (m.fx && m.fx.syncx) || [])
      out.push({
        t: (e.by === 'sure' ? '동조 확정' : '타입 동조') + (hasCond(e) ? ' *' : ''),
        title:
          (e.name || '') +
          ' — ' +
          (e.by === 'sure' ? '맞은편 필드 위 포켓몬 모두와 【동조】' : '같은 「타입」끼리도 【동조】') +
          (hasCond(e) ? ' (조건:' + condStr(e) + ')' : ''),
        id: 'syncx:' + e.key + '|' + e.by,
        name: e.name
      });
    for (const e of (m.fx && m.fx.iuL) || [])
      out.push({
        t: iuLabel(e) + (e.pc ? ' (' + (e.pcl || e.pc + '%') + ')' : '') + ' *',
        title:
          (e.name || '') +
          ' — ' +
          (e.dir === 'recv' ? '받을 때' : e.dir === 'both' ? '주고받을 때' : '공격할 때') +
          ' 상대의 ' +
          scopeKo(e.scope) +
          ' ' +
          iuLabel(e) +
          ' · 조건:' +
          (condStr(e) + (e.types && e.types.length ? ' 타입:' + e.types.map(t => TYPE_KO[t] || t).join(',') : '') || ' 없음') +
          (e.pc ? ' · ' + (e.pcl || e.pc + '%') + ' 판정마다' : ''),
        id: 'iuL:' + e.key,
        name: e.name
      });
    if (m.fx && m.fx.ignoreUp) {
      const iu = m.fx.ignoreUp;
      out.push({
        t: iuLabel(iu),
        title:
          (iu.name || '') +
          ' — ' +
          (iu.dir === 'recv' ? '받을 때' : iu.dir === 'both' ? '주고받을 때' : '공격할 때') +
          ' 상대의 ' +
          scopeKo(iu.scope) +
          ' ' +
          iuLabel(iu) +
          ' (상승·감소 = 랭크, 강화·저하 = 배율)',
        id: 'ignoreUp',
        name: iu.name || iuLabel(iu)
      });
    }
    if (floating(m))
      out.push({
        t: '하늘 위',
        title: ((m.fx && m.fx.float && m.fx.float.name) || '') + ' — 땅 위 효과를 받지 않는다',
        id: 'float',
        name: (m.fx && m.fx.float && m.fx.float.name) || '하늘 위'
      });
    if (m.fx && m.fx.roles && m.fx.roles.length)
      out.push({ t: '역할 ' + m.fx.roles.join('·'), title: (m.fx.rolesBy || '') + ' 역할 취급', id: 'roles', name: m.fx.rolesBy || '역할 취급' });
    if (m.typesOrig)
      out.push({
        t: '타입 변경',
        title: (m.typesBy || '') + ' — 원래 ' + m.typesOrig.map(t => TYPE_KO[t] || t).join('/'),
        id: 'types',
        name: m.typesBy || '타입 변경'
      });
    if (m.abilityOrig != null)
      out.push({
        t: '특성 변경',
        title: (m.abilityBy || '') + ' — 원래 ' + (m.abilityOrig || '없음'),
        id: 'ability',
        name: m.abilityBy || '특성 변경'
      });
    if (m.flags && m.flags.pursuitImmune)
      out.push({
        t: '추격 무시',
        title: (m.flags.pursuitImmuneBy || '') + ' — 이번 턴 교대해도 상대의 「따라가때리기」를 받지 않는다. 턴 종료에 풀린다',
        id: 'pursuitImmune',
        name: m.flags.pursuitImmuneBy || ''
      });
    if (m.flags && m.flags.pursuit)
      out.push({
        t: '추격',
        title: (m.flags.pursuitBy || '') + ' — 따라가때리기(Pursuit): 다음 기술에서 상대가 교대하려 하면 교대 전에 먼저 때린다. 턴 종료에 풀린다',
        id: 'pursuit',
        name: m.flags.pursuitBy || '추격'
      });
    /* 10-26 제보: 같은 효과가 두 길(특성 + 포텐셜 등)로 들어오면 칩이 둘 — 글자와 이름이 같으면 하나로 */ if (!every) {
      const seen = new Set();
      for (let i = out.length - 1; i >= 0; i--) {
        const k = out[i].t + '|' + (out[i].name || '');
        if (seen.has(k)) out.splice(i, 1);
        else seen.add(k);
      }
    }
    return out;
  }
  /* 배율 칩 짧은 글: 5능력이 같은 값이면 「능력 ×1.33」, 나머지는 따로 */
  function multLabel(st) {
    const five = ['attack', 'defense', 'specialattack', 'specialdefense', 'speed'];
    const out = [];
    const v5 = five.map(k => st[k]);
    if (v5.every(v => v != null) && v5.every(v => v === v5[0])) {
      out.push('능력 ×' + v5[0]);
      for (const k in st) if (!five.includes(k)) out.push((STAT_KO[k] || k) + ' ×' + st[k]);
    } else {
      const by = {};
      for (const k in st) (by[st[k]] = by[st[k]] || []).push(STAT_KO[k] || k);
      for (const v in by) out.push(by[v].map(x => x.replace('스피드', '스')).join('·') + ' ×' + v);
    }
    return out.join(' ');
  }
  /* 출처(포텐셜 이름) 가 같은 효과를 한꺼번에 해제 — 디스럽터처럼 여러 효과가 묶인 것 */
  function removeByName(m, name) {
    const F = fx(m);
    let n = 0;
    for (const k of ['mods', 'noind', 'prio', 'immune', 'nodrop', 'chance', 'sp', 'iuL', 'rkx', 'syncx']) {
      const b = F[k].length;
      F[k] = F[k].filter(e => e.name !== name);
      n += b - F[k].length;
    }
    for (const e of F.mults.filter(e => e.name === name)) {
      unmult(m, e);
      n++;
    }
    F.mults = F.mults.filter(e => e.name !== name);
    if (F.ignoreUp && F.ignoreUp.name === name) {
      F.ignoreUp = null;
      n++;
    }
    if (F.float && F.float.name === name) {
      F.float = null;
      n++;
    }
    if (F.roles.length && F.rolesBy === name) {
      F.roles = [];
      F.rolesBy = '';
      n++;
    }
    if (typesOffBy(m, name)) n++;
    if (m.typesPrev && m.typesPrev.by === name) {
      delete m.typesPrev;
      n++;
    }
    if (m.typesOrig && m.typesBy === name) {
      typesUndo(m);
      n++;
    }
    if (m.abilityOrig != null && m.abilityBy === name) {
      resetAb(m);
      n++;
    }
    if (m.flags && m.flags.pursuit && m.flags.pursuitBy === name) {
      delete m.flags.pursuit;
      delete m.flags.pursuitBy;
      n++;
    }
    if (m.flags && m.flags.pursuitImmune && m.flags.pursuitImmuneBy === name) {
      delete m.flags.pursuitImmune;
      delete m.flags.pursuitImmuneBy;
      n++;
    }
    if (F.bases && F.bases.some(e => e.name === name)) {
      F.bases = F.bases.filter(e => e.name !== name);
      baseSync(m);
      n++;
    }
    if (F.cmults && F.cmults.some(e => e.name === name)) {
      n += F.cmults.filter(e => e.name === name).length;
      F.cmults = F.cmults.filter(e => e.name !== name);
    }
    return n;
  }
  function unmult(m, e) {
    m.mod = m.mod || {};
    for (const k in e.stats) {
      const v = +e.stats[k] || 1;
      m.mod[k] = Math.round(((+m.mod[k] || 1) / v) * 1000) / 1000;
      if (Math.abs(m.mod[k] - 1) < 0.002) delete m.mod[k];
      if (e.temp && m.tempMod && m.tempMod[k] != null) {
        m.tempMod[k] = Math.round(((+m.tempMod[k] || 1) / v) * 1000) / 1000;
        if (Math.abs(m.tempMod[k] - 1) < 0.002) delete m.tempMod[k];
      }
    }
  }
  /* 효과 하나 해제 (id 는 chips 의 id) */
  function remove(m, id) {
    const F = fx(m);
    const [kind, key] = id.split(/:(.+)/);
    if (kind === 'syncx') {
      const [kk, by] = String(key).split('|');
      F.syncx = F.syncx.filter(e => !(e.key === kk && e.by === by));
      return true;
    }
    if (kind === 'rkx') {
      const [kk, a, bb] = String(key).split('|');
      F.rkx = F.rkx.filter(e => !(e.key === kk && e.a === a && e.b === bb));
      return true;
    }
    if (['mods', 'noind', 'prio', 'immune', 'nodrop', 'chance', 'sp', 'iuL'].includes(kind)) {
      F[kind] = F[kind].filter(e => e.key !== key);
      if (kind === 'mods') F.prio = F.prio.filter(e => !(e.next && e.key === key));
      return true;
    }
    if (kind === 'mults') {
      const e = F.mults.find(x => x.key === key);
      if (e) unmult(m, e);
      F.mults = F.mults.filter(x => x.key !== key);
      return true;
    }
    if (kind === 'bases') {
      F.bases = (F.bases || []).filter(x => x.key !== key);
      baseSync(m);
      return true;
    }
    if (kind === 'cmults') {
      F.cmults = (F.cmults || []).filter(x => x.key !== key);
      return true;
    }
    if (kind === 'ignoreUp') {
      F.ignoreUp = null;
      return true;
    }
    if (kind === 'float') {
      F.float = null;
      return true;
    }
    if (kind === 'roles') {
      F.roles = [];
      return true;
    }
    if (kind === 'types') {
      typesUndo(m);
      return true;
    }
    if (kind === 'ability') {
      resetAb(m);
      return true;
    }
    if (kind === 'pursuit') {
      if (m.flags) delete m.flags.pursuit;
      return true;
    }
    if (kind === 'pursuitImmune') {
      if (m.flags) {
        delete m.flags.pursuitImmune;
        delete m.flags.pursuitImmuneBy;
      }
      return true;
    }
    return false;
  }
  function untransform(m) {
    const x = m && m.xform;
    if (!x) return '';
    if (m.ability && m.ability !== x.ability) removeByName(m, m.ability);
    m.types = x.types;
    m.ability = x.ability;
    m.abilityEff = x.abilityEff;
    m.stats = x.stats;
    m.rank = x.rank;
    m.moves = x.moves;
    m.image = x.image;
    delete m.xform;
    return `${m.name} 변신이 풀렸다`;
  }
  function removeAll(m) {
    untransform(m);
    const F = fx(m);
    if (Array.isArray(F.whiles)) {
      for (const e of F.whiles) if (e.on && e.kind === 'off' && m.potOff) delete m.potOff[e.nm];
      F.whiles = [];
    }
    delete F.wst;
    delete F.rkn;
    /* 11-10 「동안」 효과도 같이 (특성 · 종족치는 아래에서 되돌림) */ if (F.bases && F.bases.length) {
      F.bases = [];
      baseSync(m);
    } else if (m.base0) baseSync(m);
    F.cmults = [];
    for (const e of F.mults) unmult(m, e);
    F.mults = [];
    F.mods = [];
    F.noind = [];
    F.prio = [];
    F.immune = [];
    F.nodrop = [];
    F.chance = [];
    F.sp = [];
    F.iuL = [];
    F.rkx = [];
    F.syncx = [];
    F.ignoreUp = null;
    F.float = null;
    F.roles = [];
    typesBack(m);
    delete m.abilityTy;
    delete m.abilityFx;
    if (m.abBroken) {
      delete m.abBroken.ty;
      delete m.abBroken.fx;
    }
    resetAb(m);
    if (m.flags) {
      delete m.flags.pursuit;
      delete m.flags.pursuitBy;
      delete m.flags.pursuitImmune;
      delete m.flags.pursuitImmuneBy;
    }
    if (m.abilityBy) delete m.abilityBy;
    F.rolesBy = '';
  }

  /* ===== 발동 시점·확률 (효과 글의 표식) ===== */
  function timing(text) {
    const t = String(text || '');
    const out = {
      entry: /【등장】/.test(t),
      passive: /【상시】/.test(t),
      turnEnd: /【턴 종료】|턴 종료 시/.test(t),
      pre: /【선행】/.test(t),
      uses: (t.match(/【(\d+)\/시】/) || [])[1] || '',
      percent: ''
    };
    for (const [k, v] of [
      ['드물게', '드물게'],
      ['저확률', '저확률'],
      ['중확률', '중확률'],
      ['고확률', '고확률']
    ])
      if (t.includes(k)) out.percent = v;
    return out;
  }
  /* 「N할로」 · 「N% 확률로」 (10-24 망령): 글에 적힌 확률 → % (없으면 0). 「HP 를 3할 회복」 같은 양은 「할로」 · 「확률」 꼴이 아니라 잡히지 않는다 */
  function chanceOf(text) {
    const t = String(text || '');
    let x = t.match(/(\d+(?:\.\d+)?)\s*할(?:의\s*확률)?\s*로/) || t.match(/(\d+(?:\.\d+)?)\s*할\s*[:：]/) || t.match(/(\d+(?:\.\d+)?)\s*할의\s*확률/);
    if (x) return Math.min(100, +x[1] * 10);
    x = t.match(/^\s*[①-⑩]?\s*(\d+(?:\.\d+)?)\s*%\s*[:：]/);
    if (x) return Math.min(100, +x[1]);
    x = t.match(/(\d+(?:\.\d+)?)\s*%\s*(?:의\s*)?확률/) || t.match(/확률\s*(\d+(?:\.\d+)?)\s*%/);
    if (x) return Math.min(100, +x[1]);
    return 0;
  }
  /* 확률 표식 → %: 오레마스 방 설정(rp.pct)이 있으면 그것, 없으면 룰 DB(const campaign.percent_*), 그것도 없으면 기본값. 제작기에는 OM_APP 이 없어 룰 DB 값을 쓴다 */
  function percentBase(label) {
    const C = (DB().const || {}).campaign || {};
    const v = C['percent_' + label];
    if (v == null || v === '') return { 드물게: 10, 저확률: 30, 중확률: 50, 고확률: 60 }[label] || 100;
    return +v > 1 ? +v : +v * 100;
  }
  function percentOf(label) {
    const R = ((((window.OM_APP || {}).ST || {}).state || {}).rp || {}).pct || {};
    const rv = R[label];
    if (rv != null && rv !== '' && isFinite(+rv)) return Math.max(0, Math.min(100, +rv));
    return percentBase(label);
  }

  /* ── 조각 07_dsl.js — 한국어 구문 ↔ op (parse · unparse · describe) ── */
  /* ===== 한국어 구문 ↔ op ===== */
  function tgtOf(words) {
    for (let i = 0; i < words.length; i++) {
      const w = words[i].replace(/\s/g, '');
      const k = KO_TGT[w];
      if (k) {
        words.splice(i, 1);
        return k;
      }
    }
    return null;
  }
  /* 회복 구문(보급회복 …) → op: 대상 낱말 (없으면 자신) · 「하나」 = 쓴 것 중 하나만 */
  function restOp(k, words) {
    let one = 0;
    for (let i = words.length - 1; i >= 0; i--)
      if (/^(하나|1개|한개)$/.test(words[i])) {
        one = 1;
        words.splice(i, 1);
      }
    const t = tgtOf(words);
    return Object.assign({ k }, t && t !== 'self' ? { tgt: t } : {}, one ? { one: 1 } : {});
  }
  const SCOPE_KO = { def: '방어', eva: '회피', atk: '공격', acc: '명중' };
  function scopeKo(s) {
    return s === 'both' || !s
      ? '방어·회피·공격·명중'
      : String(s)
          .split(',')
          .map(x => SCOPE_KO[x] || x)
          .join('·');
  }
  /* 줄 앞 확률 「5할」 「30%」 「저확률」 (뒤에 「로」 「:」 붙어도 됨) · 줄 끝 「있는한」(필드 위에 있는 한) — 어느 명령에나 붙는다 */
  const HOLD_W = /(^|\s)(있는한|필드위에있는한|필드에있는한|필드위동안|\[있는한\])(?=\s|$)/;
  function parseLine(line) {
    line = String(line || '').trim();
    if (!line || line.startsWith('#')) return null;
    let p = 0,
      pl = '',
      hold = 0;
    let x = line.match(/^(\d+(?:\.\d+)?)\s*(할|%)(?:\s*확률)?\s*(?:로)?\s*[:：]?\s+(?=\S)/);
    if (x) {
      p = Math.min(100, x[2] === '할' ? +x[1] * 10 : +x[1]);
      line = line.slice(x[0].length);
    } else if ((x = line.match(/^(드물게|저확률|중확률|고확률)\s*(?:로)?\s*[:：]?\s+(?=\S)/))) {
      pl = x[1];
      line = line.slice(x[0].length);
    }
    if (HOLD_W.test(line)) {
      hold = 1;
      line = line.replace(HOLD_W, ' ').trim();
    }
    /* 11-09 망령: 줄 끝 「대상타입:벌레」 — 그 줄의 대상 중 그 타입인 포켓몬에게만 (어느 명령에나) */ let tt = null;
    {
      const q = line.match(/(^|\s)대상타입[:：](\S+)/);
      if (q) {
        tt = q[2]
          .split(/[,·/]/)
          .map(x => x.trim())
          .filter(Boolean)
          .map(x => KO_TYPE[x] || x);
        line = line.replace(q[0], ' ').trim();
      }
    }
    let each = 0;
    {
      const q = line.match(/(^|\s)(각자|각각)(?=\s|$)/);
      if (q) {
        each = 1;
        line = line.replace(q[0], ' ').trim();
      }
    }
    let tst = '';
    {
      const q = line.match(/(^|\s)대상상태[:：](\S+)/);
      if (q) {
        tst = stEn(q[2]) || q[2];
        line = line.replace(q[0], ' ').trim();
      }
    }
    const tx = {};
    for (const [w, k] of [
      ['대상소지품', 'titem'],
      ['대상특성', 'tabil']
    ]) {
      const q = line.match(new RegExp('(^|\\s)' + w + '[:：](\\S+)'));
      if (q) {
        tx[k] = q[2]
          .split(/[,·]/)
          .map(x => x.replace(/_/g, ' ').trim())
          .filter(Boolean);
        line = line.replace(q[0], ' ').trim();
      }
    }
    {
      const q = line.match(/(^|\s)(대상미등장|이번턴미등장)(?=\s|$)/);
      if (q) {
        tx.tnw = 1;
        line = line.replace(q[0], ' ').trim();
      }
    }
    let tdx = 0;
    {
      const q = line.match(/(^|\s)(대상해석됨|해석된상대)(?=\s|$)/);
      if (q) {
        tdx = 1;
        line = line.replace(q[0], ' ').trim();
      }
    } /* 11-21 */
    /* 11-23 망령: 줄 끝 「대상프라이드:B이하」 · 「대상프라이드:A」 · 「대상프라이드:A,EX」 — 그 줄의 대상 중 그 프라이드인 포켓몬에게만 */ /* 11-23 망령 「포켓몬 이름을 직접 지정하는 케이스」: 줄 끝 「대상이름:엘리자_철허스트」(띄어쓰기는 _ 또는 붙여서 · 여럿은 ,) — 그 줄의 대상 중 그 이름인 포켓몬에게만 */ let tname =
      null;
    {
      const q = line.match(/(^|\s)대상이름[:：](\S+)/);
      if (q) {
        tname = q[2]
          .split(/[,·]/)
          .map(x => x.replace(/_/g, ' ').trim())
          .filter(Boolean);
        line = line.replace(q[0], ' ').trim();
      }
    }
    let tpri = '';
    {
      const q = line.match(/(^|\s)대상프라이드[:：](\S+(?:\s*(?:이하|이상|미만|초과))?)/);
      if (q && priSpec(q[2])) {
        tpri = q[2].replace(/\s+/g, '');
        line = line.replace(q[0], ' ').trim();
      }
    }
    /* 11-03 특수 효과(sp) 구문 뒤의 대상 낱말(아군전체 · 상대전체 …) — 없으면 자신 */
    let spT = null;
    {
      const ws = line.split(/\s+/);
      if (SP_HEADS.has(ws[0]) && !(ws[0] === '회피' && !ws.some(w => /^\d+(할|%)$/.test(w)))) {
        const rest = ws.slice(1);
        const t = tgtOf(rest);
        if (t) {
          spT = t;
          line = [ws[0]].concat(rest).join(' ');
        }
      }
    }
    /* 11-09 감우 54-F: 특수 효과(끌어오기 · 회피 · 반사 …) 줄 끝 「이번턴」 = 이번 턴만 */ let spTurn = 0;
    {
      const h0 = line.split(/\s+/)[0];
      if (SP_HEADS.has(h0) && h0 !== '추가효과' && /(^|\s)이번턴(?=\s|$)/.test(line)) {
        spTurn = 1;
        line = line.replace(/(^|\s)이번턴(?=\s|$)/, ' ').trim();
      }
    }
    const op = parseLine0(line);
    if (op && op.k === 'sp' && spTurn) op.thisTurn = 1;
    if (op && op.k !== '?') {
      if (p) op.p = p;
      if (pl) op.pl = pl;
      if (hold) op.hold = 1;
      if (tt && tt.length) op.ttype = tt;
      if (tst) op.tst = tst;
      Object.assign(op, tx);
      if (each) op.each = 1;
      if (tdx) op.tdx = 1;
      if (tpri) op.tpri = tpri;
      if (tname && tname.length) op.tname = tname;
      if (spT && spT !== 'self' && op.k === 'sp') op.tgt = spT;
    }
    return op;
  }
  const SP_HEADS = new Set([
    '추가효과면역',
    '추가공격',
    '보호',
    '특성무시',
    '실패무시',
    '해석차단',
    '역할무효',
    '기술타입',
    '지속연장',
    '명중확장',
    '회피',
    '추가효과',
    '끌어오기',
    '끌어오기무시',
    '반사'
  ]);
  function parseLine0(line) {
    line = line.trim();
    if (!line || line.startsWith('#')) return null;
    line = line.replace(/^미루기(?=\s|$)/, '완화 ×1 미룸');
    /* 11-09 망령 「빈사가 될 대미지를 자신의 행동 이후로 미룬다」: 미루기 = 완화 ×1 미룸 */ const words = line.split(/\s+/);
    const head = words.shift();
    const n = s => {
      const m = String(s).match(/-?\d+(\.\d+)?/);
      return m ? +m[0] : 0;
    };
    const turns = () => {
      const i = words.findIndex(w => /^\d+턴$/.test(w));
      if (i < 0) return null;
      const v = +words[i].replace('턴', '');
      words.splice(i, 1);
      return v;
    };
    const has = w => {
      const i = words.indexOf(w);
      if (i < 0) return false;
      words.splice(i, 1);
      return true;
    };
    const tagW = () => {
      const i = words.findIndex(w => /^태그[:：]/.test(w));
      if (i < 0) return [];
      const v = words.splice(i, 1)[0].replace(/^태그[:：]/, '');
      return v
        .split(/[,·]/)
        .map(x => x.trim())
        .filter(Boolean);
    };
    const types = () => {
      const i = words.findIndex(w => /^타입[:：]?/.test(w));
      if (i < 0) return [];
      let v = words[i].replace(/^타입[:：]?/, '');
      if (!v && words[i + 1]) {
        v = words[i + 1];
        words.splice(i, 2);
      } else words.splice(i, 1);
      return v
        .split(/[,/·]/)
        .map(x => KO_TYPE[x.trim()] || x.trim())
        .filter(Boolean);
    };
    const spEvade = () => {
      /* 11-23 10:32 망령 「「비단벌레의자세」일 때 「베기」 기술을 중확률로 회피 — 이런 건 왜 자동화 안 돼?」: 확률 낱말(저확률 · 중확률 · 고확률 · 드물게)과 공통 조건 낱말(자세: · 상태: · 날씨: …)도 받는다 */ const pi =
        words.findIndex(w => /^\d+(할|%)$|^(드물게|저확률|중확률|고확률)$/.test(w));
      const pw = words.splice(pi, 1)[0];
      const lab = /^\d/.test(pw) ? '' : pw;
      const pct = lab ? percentBase(lab) : /할$/.test(pw) ? +pw.replace('할', '') * 10 : +pw.replace('%', '');
      const iti = words.findIndex(w => /^소지품[:：]/.test(w));
      const itw = iti >= 0 ? words.splice(iti, 1)[0] : '';
      const op = Object.assign(
        { k: 'sp', sp: 'evade', pct, types: types(), tg: tagW(), cat: has('물리') ? '물리' : has('특수') ? '특수' : has('접촉') ? '접촉' : '' },
        lab ? { pcl: lab } : {},
        itw
          ? {
              it: itw
                .replace(/^소지품[:：]/, '')
                .split(/[,·]/)
                .map(x => x.trim())
                .filter(Boolean)
            }
          : {}
      );
      for (const w of words.slice()) {
        if (/^(타입|태그)[:：]/.test(w)) continue;
        condTok(w, op);
      }
      return op;
    };
    switch (head) {
      /* 11-07 망령 「전용 · 고유 입력에 대상 지정」: 「대상지정 [상대1체|아군1체|자신포함아군1체|아무나1체]」 — 효과는 없고, 웹툴 지시 입력에서 이 포텐셜을 선행 입력할 때 대상을 찍게 한다. 발동하면 구문의 「상대 1체」 · 「아군 1체」 를 그 대상으로 */
      /* 11-18 비축 카운터: 비축 +1 [실패] · 비축 -1 [실패] · 비축 소모 (전부 0) · 비축 꿀꺽 (카운터만큼 회복 후 0) [대상] */
      case '연속무시': {
        const op = { k: 'noconsec', mv: [], ally: has('아군') ? 1 : 0 };
        for (const w of words) {
          const q = w.match(/^기술[:：](.+)$/);
          if (q)
            op.mv = q[1]
              .split(/[,·]/)
              .map(x => x.trim())
              .filter(Boolean);
        }
        return op;
      }
      case '비축': {
        const tgt = tgtOf(words) || 'self';
        if (has('꿀꺽')) return { k: 'stock', mode: 'swallow', tgt };
        if (has('소모') || has('전부') || has('초기화')) return { k: 'stock', mode: 'clear', tgt };
        const fail = has('실패') ? 1 : 0;
        const v = words.find(w => /^[+\-]?\d+$/.test(w));
        const op = { k: 'stock', v: v != null ? +v : 1, tgt, fail };
        if (has('랭크')) op.rk = 1; /* 11-27 「비축 +1 랭크」 = 기술 비축하기 — 방어/특방도 같이 */
        return op;
      }
      case '소모': {
        const w = words.join('');
        const o = /4식|명령/.test(w),
          c = /지령|6령/.test(w);
        const nm = w.replace(/4식|6령/g, '').match(/(\d+)/);
        return { k: 'spend', what: o && c ? 'any' : c ? 'command' : 'order', n: nm ? Math.max(1, +nm[1]) : 1 };
      }
      case '기술지정': {
        /* 11-09 감우 57: 선행 입력 때 기술 이름 하나를 고르게 한다 (웹툴이 「지정기술」 조건에 쓴다) — 상대 = 상대 필드 포켓몬의 해석된 기술을 먼저 보인다 */ const w =
          words.join('');
        return { k: 'msel', who: /아군/.test(w) ? 'ally' : 'enemy' };
      }
      case '대상지정': {
        const w = words.join('').replace(/\s/g, '');
        const t = /자신포함|본인포함/.test(w) ? 'ally1s' : /아무나|누구나|전체1체|전원1체/.test(w) ? 'any1' : /아군/.test(w) ? 'ally1' : 'enemy1';
        return { k: 'tsel', tgt: t };
      }
      case '랭크교환': {
        const pair = has('서로') ? 1 : 0;
        const tgt = tgtOf(words);
        const j = words.filter(w => w !== '서로').join('');
        const q = j.match(/^(.+?)(?:↔|<->|⇄|\/)(.+)$/);
        const a = q ? KO_STAT[q[1]] : KO_STAT[j],
          bb = q ? KO_STAT[q[2]] : '';
        if (!a || (q && !bb) || (!pair && !bb) || a === bb) return { k: '?', raw: line };
        return Object.assign({ k: 'rkswap', a, b: bb || '', pair }, tgt ? { tgt } : {});
      } /* 11-10 */
      /* 11-27 「동조확장 타입 | 확정 [대상] [조건 낱말…]」 — 대상이 없으면 자신 */
      case '동조확장': {
        const by = has('타입') ? 'type' : has('확정') ? 'sure' : '';
        if (!by) return { k: '?', raw: line };
        const op = { k: 'syncx', by, tgt: tgtOf(words) || 'self' };
        for (const w of words) if (w !== '타입' && w !== '확정') condTok(w, op);
        return op;
      }
      case '랭크전환':
      case '랭크교체': {
        const tgt = tgtOf(words) || 'self';
        const dir = has('상승') ? 'up' : has('감소') ? 'down' : '';
        const j = words.filter(w => !/^(상승|감소)$/.test(w)).join('');
        const q = j.match(/^(.+?)(↔|<->|⇄|\/|→|->)(.+)$/);
        if (!q) return { k: '?', raw: line };
        const a = KO_STAT[q[1]],
          bb = KO_STAT[q[3]];
        if (!a || !bb || a === bb) return { k: '?', raw: line };
        return { k: 'rkx', tgt, a, b: bb, sw: /↔|<->|⇄|\//.test(q[2]) ? 1 : 0, dir };
      } /* 11-10 */
      case '랭크':
      case '배율': {
        const cnd = {};
        if (head === '배율') for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], cnd)) words.splice(i, 1);
        /* 11-10 망령 「상태 · 날씨 토큰으로 자동」: 조건이 붙은 배율 = 조건부 배율 (판정할 때마다 조건을 보고 곱한다) */ const tgt =
          tgtOf(words) || 'self';
        const temp = has('임시') || has('턴종료까지');
        const forced = has('강제');
        const p7 = has('명중회피포함') || has('7능력');
        const from = has('기준:정면') || has('기준정면') || has('정면기준') ? 'front' : '';
        const stats = {};
        let rnd = null;
        const picks = [];
        let spdV = null;
        for (const w of words) {
          {
            /* 11-05 망령 「가장 높은 · 낮은 능력치 (상승 · 저하)」: 최고+1 · 최고-1 · 최저×0.67 · 스피드면×1.5 */ const pm = w.match(
              /^(최고|최저)\s*([+\-×x*])\s*(\d+(?:\.\d+)?)$/
            );
            if (pm) {
              if ((head === '랭크' && /[×x*]/.test(pm[2])) || (head === '배율' && /[+\-]/.test(pm[2])))
                return { k: '?', raw: line, why: head === '랭크' ? '랭크는 최고+1 · 최저-1 처럼 적어요' : '배율은 최고×1.3 처럼 적어요' };
              picks.push({ lo: pm[1] === '최저' ? 1 : 0, v: pm[2] === '-' ? -+pm[3] : +pm[3] });
              continue;
            }
            const sm = w.match(/^스피드면\s*([+\-×x*])\s*(\d+(?:\.\d+)?)$/);
            if (sm) {
              spdV = sm[1] === '-' ? -+sm[2] : +sm[2];
              continue;
            }
          }
          let m = w.match(/^무작위(\d+)?(?:개)?\s*([+\-×x*])\s*(\d+(?:\.\d+)?)$/);
          if (m) {
            rnd = { n: +m[1] || 1, v: m[2] === '-' ? -+m[3] : +m[3] };
            continue;
          }
          m = w.match(/^(.+?)\s*([+\-×x*])\s*(\d+(?:\.\d+)?)$/);
          if (!m) continue;
          const k = KO_STAT[m[1]];
          if (!k) continue;
          /* 10-26 점검: 랭크는 ±, 배율은 × 만 — 섞이면 모르는 줄로 */ if (
            (head === '랭크' && /[×x*]/.test(m[2])) ||
            (head === '배율' && /[+\-]/.test(m[2]))
          )
            return { k: '?', raw: line, why: head === '랭크' ? '랭크는 +1 · -1 처럼 적어요 (×는 배율)' : '배율은 ×1.5 처럼 적어요 (+는 랭크)' };
          if (head === '배율' && +m[3] === 1) continue;
          stats[k] = m[2] === '-' ? -+m[3] : +m[3];
        }
        if (rnd && p7) rnd.pool = '7';
        if (spdV != null) picks.forEach(p => (p.spd = spdV));
        if (!rnd && !picks.length && !Object.keys(stats).length) return { k: '?', raw: line, why: '능력치와 값을 못 읽었어요' };
        return Object.assign(
          { k: head === '랭크' ? 'rank' : 'mult', tgt, stats },
          rnd ? { rnd } : {},
          picks.length ? { picks } : {},
          picks.length && from ? { from } : {},
          temp ? { temp: 1 } : {},
          forced ? { forced: 1 } : {},
          cnd
        );
      }
      case '초기화': {
        const what = words.includes('배율') ? 'mult' : words.includes('랭크') ? 'rank' : 'all';
        const only = words.map(w => KO_STAT[w]).filter(Boolean);
        const up = has('상승') ? 1 : has('저하') ? -1 : 0;
        return Object.assign(
          { k: 'reset', what, tgt: tgtOf(words) || 'self' },
          what === 'rank' && only.length ? { only } : {},
          what === 'rank' && up ? { up } : {}
        );
      } /* 11-22 장방이 『뇌선인의 제어』 「자신의 「스피드」의 상승을 초기화」: 초기화 랭크 스피드 상승 = 그 능력치의 오른 몫만 0 */
      case '위력':
      case '완화':
      case '회피': {
        if (head === '회피' && words.some(w => /^\d+(할|%)$|^(드물게|저확률|중확률|고확률)$/.test(w)))
          return spEvade(words); /* 11-06: 「회피 2할」(특수 효과 회피 — 칼솜씨 · 행운)이 아래 회피 강화(×) 줄로 읽혀 ×1 이 되던 것 */
        const op = {
          k: head === '위력' ? 'boost' : head === '회피' ? 'eva' : 'guard',
          tgt: 'self',
          v: 1,
          types: [],
          cat: 'all',
          eff: 'all',
          rng: 'all',
          uses: -1,
          turn: 0,
          tl: 0,
          ro: [],
          st: '',
          tg: [],
          sb: ''
        };
        const vi = words.findIndex(w => /^[×x*]?\d+(\.\d+)?$/.test(w));
        if (vi >= 0) {
          op.v = n(words[vi]);
          words.splice(vi, 1);
        }
        {
          const ei = words.findIndex(w => /^상성[×x*]?\d+(?:\/\d+)?배?$/.test(w));
          if (ei >= 0) {
            const m2 = words[ei].match(/(\d+)(?:\/(\d+))?/);
            op.es = m2[2] ? +m2[1] / +m2[2] : +m2[1];
            words.splice(ei, 1);
          }
        } /* 11-11 망령 「특성 : 참철 같은 것 — 구문으로도」: 상성×2 = 「상대타입:X」 에게 그 타입 몫 상성을 N 배로 (참철 · 산성독 · 프리즈드라이 꼴) */
        op.tgt = tgtOf(words) || 'self';
        op.types = types();
        const CTW = has('비접촉') || has('비접촉기') ? '비접촉' : has('접촉') || has('접촉기') ? '접촉' : '';
        /* 11-23 10:42 망령 「상대의 「비접촉기」의 명중률을 저하(0.8배) — 이런 건?」: 위력 · 완화 · 회피 줄의 낱말 접촉 / 비접촉 = 태그:접촉 / 태그:비접촉 (예전엔 조용히 버려졌다) */ if (
          has('물리') ||
          has('물리기')
        )
          op.cat = 'physical';
        if (has('특수') || has('특수기')) op.cat = 'special';
        if (has('변화') || has('변화기')) op.cat = 'status';
        if (has('기술자체')) op.fm = 1;
        /* 12-29 망령 「병법술은 유일이잖아」: 완화 줄 「유일」 · 「유일:이름」 = 그 이름끼리는 겹치지 않고 가장 센 것 하나만 */
        if (head === '완화') {
          const ui = words.findIndex(w => /^유일(?:[:：].+)?$/.test(w));
          if (ui >= 0) op.uniq = words.splice(ui, 1)[0].replace(/^유일[:：]?/, '') || 1;
        }
        /* 11-10 망령 「병법술은 상대의 전체기 자체에 0.8배」: 완화 줄 「기술자체」 = 이 포켓몬이 필드에 있는 동안 상대 편이 내보낸 그 기술은 누구에게 맞든(자기 편 · 상대 편 모두) 이 배율 — 【수세】는 이 포켓몬 기준 */ /* 11-10 망령 「물리/특수/변화기 다 조건으로 체크할 수 있어?」: 「변화기」 · 「물리기」 · 「특수기」 도 (예전엔 변화기가 모르는 말로 빠져 「모든 기술」이 됐다) */ if (
          has('굉장')
        )
          op.eff = 'super';
        if (has('별로')) op.eff = 'weak';
        if (has('보통')) op.eff = 'normal';
        if (has('단일') || has('단일기')) op.rng = 'single';
        /* 11-23 저녁 감우 256: 「단일기」로 적어도 받는다 — 예전엔 조용히 무시되어 범위 전체로 읽혔다 */ if (has('전체기')) op.rng = 'multi';
        if (has('자속')) op.sb = 'stab';
        if (has('비자속')) op.sb = 'nonstab';
        if (has('이번턴')) op.turn = 1;
        if (has('수세')) op.st = 'def';
        if (has('공세')) op.st = 'off';
        if (has('확정급소')) op.cx = 'sure';
        {
          const ai = words.findIndex(w => /^계산[:：]/.test(w));
          if (ai >= 0) {
            const k =
              KO_STAT[
                words
                  .splice(ai, 1)[0]
                  .replace(/^계산[:：]/, '')
                  .trim()
              ];
            if (k) op.as = k;
          }
          /* 12-17 망령 (에에카틀 『풍신뱀의 질주』 「서로의 「스피드」로 대미지 계산」): 상대계산:능력치 = 받는 쪽도 방어(특수기는 특방) 대신 그 능력치(랭크 · 배율 포함) */
          const di = words.findIndex(w => /^상대계산[:：]/.test(w));
          if (di >= 0) {
            const k =
              KO_STAT[
                words
                  .splice(di, 1)[0]
                  .replace(/^상대계산[:：]/, '')
                  .trim()
              ];
            if (k) op.das = k;
          }
        }
        /* 11-23 10:49 망령 「자신의 「스피드」로 대미지 계산을 실시한다 — 이런 거 자동화는?」: 위력 ×1 계산:스피드 = 그 기술의 대미지를 공격(특공) 대신 그 능력치(랭크 · 배율 포함)로 */ if (
          has('필중화')
        )
          op.sh = 1;
        /* 11-23 위력 ×1 필중화 기술:번개 상대상태:침묵 = 그 조건의 기술이 필중 (아버지의 위광) */ if (has('분류최대')) op.bc = 1;
        if (has('방어관통')) op.pp = 1;
        if (has('방어해제')) {
          op.pp = 1;
          op.pb = 1;
        }
        {
          const pi = words.findIndex(w => /^관통[×x*]\d+(?:\.\d+)?(?:\/\d+)?$/.test(w));
          if (pi >= 0) {
            const m2 = words.splice(pi, 1)[0].match(/(\d+(?:\.\d+)?)(?:\/(\d+))?$/);
            op.ppv = m2[2] ? +m2[1] / +m2[2] : +m2[1];
            op.pp = 1;
          }
        }
        /* 11-23 관통×1/4 = 「방어」를 뚫고 맞힐 때만 대미지 배율 (명계의 여왕) */ if (has('관통무시')) op.np = 1;
        if (has('급소없음')) op.cx = 'none';
        if (has('견딤')) op.ed = 1;
        {
          /* 12-10 망령 (타라스크 『석극룡의 석갑』 「②①의 효과가 발동한 후 「웅크리기」 상태를 해제한다」): 발동후해제:X = 이 완화가 걸린 공격을 받은 뒤 자신의 그 상태를 푼다 */
          const oi = words.findIndex(w => /^발동후해제[:：].+$/.test(w));
          if (oi >= 0) {
            const nm = words.splice(oi, 1)[0].replace(/^발동후해제[:：]/, '');
            op.offst = stEn(nm) || nm;
          }
        }
        if (has('미룸')) op.df = 1;
        if (op.df && has('항상')) op.df = 2;
        /* 11-10 망령 「「이때다!」일 때 저확률로 기술로 받을 대미지를 자신의 행동 이후로 미룬다」: 미룸 항상 = 빈사가 안 돼도 미룬다 */ if (
          has('해제')
        )
          op.remove = 1;
        if (has('HP가득')) op.hf = 1;
        const tl = turns();
        if (tl != null) op.tl = tl;
        const ui = words.findIndex(w => /^\d+회$/.test(w));
        if (ui >= 0) {
          op.uses = +words[ui].replace('회', '');
          words.splice(ui, 1);
        }
        for (let i = words.length - 1; i >= 0; i--) {
          const w = words[i];
          let m;
          if ((m = w.match(/^태그[:：]?(.+)$/))) {
            op.tg = m[1].split(/[,·]/).filter(Boolean);
            words.splice(i, 1);
          } else if ((m = w.match(/^역할[:：]?(.+)$/))) {
            op.ro = m[1].split(/[,·]/).filter(Boolean);
            words.splice(i, 1);
          } else if ((m = w.match(/^위력[≥>=]+(\d+)$/))) {
            op.pmin = +m[1];
            words.splice(i, 1);
          } else if ((m = w.match(/^위력[≤<=]+(\d+)$/))) {
            op.pmax = +m[1];
            words.splice(i, 1);
          } else if ((m = w.match(/^급소방호([+\-]?\d+)$/))) {
            op.cg = +m[1];
            words.splice(i, 1);
          } else if ((m = w.match(/^급소\+(\d+)$/))) {
            op.cr = +m[1];
            words.splice(i, 1);
          } else if ((m = w.match(/^알그룹[:：]?(.+)$/))) {
            op.eg = m[1];
            words.splice(i, 1);
          } else if ((m = w.match(/^명중[×x*](\d+(?:\.\d+)?)$/))) {
            /* 11-08 기술: · 상대타입: · 명중×N / 11-09 상태: · 상대상태: · 날씨: · 필드: · HP≤a/b · 반동기 · 아군공격 / 11-09 감우 54: 공통 조건 토큰(condTok) · 위력 =N (고정 위력) */
            op.acc = +m[1];
            words.splice(i, 1);
          } else if ((m = w.match(/^(?:위력)?=(\d+)$/))) {
            op.pset = +m[1];
            words.splice(i, 1);
          } else if (condTok(w, op)) {
            words.splice(i, 1);
          }
        }
        if (CTW && !(op.tg || []).includes(CTW)) op.tg = [...(op.tg || []), CTW];
        return op;
      }
      case '상태': {
        const state = takeState(words);
        if (words.includes('동안')) {
          const W = pullWhile(words);
          const tgt = tgtOf(words) || 'all';
          if (!WHILE_TGT[tgt]) return { k: '?', raw: line, why: '「동안」 상태 줄의 대상은 자신 · 아군전체 · 상대전체 · 전체 가운데 하나' };
          return { k: 'state', state, tgt, whl: 1, wc: W.c };
        }
        const forced = has('강제');
        const tl = turns();
        const op0 = { k: 'state', state, tgt: tgtOf(words) || 'enemy1', count: tl != null ? tl : -1, forced: forced ? 1 : 0 };
        {
          /* 11-23 저녁 257c: 상태 줄에 붙은 조건 낱말(적진설치:X · 아군이름:X …)은 예전엔 오류도 없이 버려졌다 — parse 가 마지막 줄이면 「조건」 줄로 떼어 앞에 두고, 아니면 알림을 남긴다 */ const C =
              {},
            cw = [];
          for (const w of words) if (!/^(?:상태|상대상태)[:：]/.test(w) && condTok(w, C)) cw.push(w);
          if (cw.length) {
            op0._cond = C;
            op0._cw = cw;
          }
        }
        return op0;
      }
      case '상태확률': {
        const state = takeState(words);
        const ci = words.findIndex(w => /^\d+%$/.test(w));
        const chance = ci >= 0 ? +words.splice(ci, 1)[0].replace('%', '') : 100;
        const pick = has('1체') ? 'one' : '';
        return { k: 'statefx', state, tgt: tgtOf(words) || 'enemy1', chance, pick, ask: '', self: 0 };
      }
      case '치유': {
        const ci = words.findIndex(w => /^\d+%$/.test(w));
        const chance = ci >= 0 ? +words.splice(ci, 1)[0].replace('%', '') : 100;
        const tgt = tgtOf(words) || 'self';
        const rest = words
          .join(',')
          .split(/[,·]/)
          .map(x => x.trim())
          .filter(Boolean);
        const states = !rest.length || rest.includes('이상') || rest.includes('전부') ? 'negative' : rest.map(x => stEn(x) || x);
        return { k: 'cure', tgt, states, chance, self: 0 };
      }
      case '회복': {
        const v = words.find(w => /^\d+\/\d+$|^\d+$|^전부$/.test(w)) || '1/4';
        words.splice(words.indexOf(v), 1);
        const ty = types();
        return Object.assign({ k: 'heal', tgt: tgtOf(words) || 'self', value: v === '전부' ? 'full' : v }, ty.length ? { ytype: ty[0] } : {});
      }
      case '피해': {
        const v = words.find(w => /^\d+\/\d+$|^\d+$/.test(w)) || '1/8';
        words.splice(words.indexOf(v), 1);
        const op = { k: 'dmg', tgt: 'enemy1', value: v, basis: 'max' };
        if (has('현재')) op.basis = 'cur';
        if (has('직전')) op.basis = 'last';
        if (has('받은') || has('받은대미지')) op.basis = 'taken';
        /* 11-10: 받은 대미지의 N (「공격을 받았을 때」 계기가 ctx.taken 을 준다) */ if (has('빈사없음')) op.nofaint = 1;
        if (has('대상수세')) op.odf = 1;
        if (has('대상공세')) op.oat = 1;
        /* 11-26 364 「수세인 포켓몬 전체에게」(코랄리 업화): 그 줄의 대상 중 이번 턴 공격을 지시받지 않은(수세) · 받은(공세) 포켓몬만 — 웹툴이 window.OM_ORDATK 로 알려 준다 */ if (
          has('소비')
        )
          op.cost = 1;
        if (has('드레인')) op.drain = 1;
        {
          const oi = words.findIndex(w => /^대상타입[:：]/.test(w));
          if (oi >= 0) {
            op.otype = KO_TYPE[words[oi].replace(/^대상타입[:：]/, '')] || '';
            words.splice(oi, 1);
          }
        }
        /* 11-15 대상타입:X = 그 타입인 대상만 */ /* 11-10 망령 「HP 드레인 — 아군에게도」: 피해 N 대상 드레인 = 그만큼 깎고 깎은 만큼 자신이 회복 (회복봉인이면 회복 없음 · 대상이 해감액이면 회복 대신 그만큼 피해) */ const ty =
          types();
        if (ty.length) {
          op.basis = 'type';
          op.atype = ty[0];
          if (ty.length > 1) op.atypes = ty;
        }
        const xi = words.findIndex(w => /^제외[:：]?/.test(w));
        if (xi >= 0) {
          op.xtype = KO_TYPE[words[xi].replace(/^제외[:：]?/, '')] || '';
          words.splice(xi, 1);
        }
        const si = words.findIndex(w => /^상태[:：]/.test(w));
        if (si >= 0) {
          op.st = stEn(words[si].replace(/^상태[:：]/, '')) || '';
          words.splice(si, 1);
        }
        op.tgt = tgtOf(words) || 'enemy1';
        return op;
      }
      case '철거': {
        const sd = words.includes('상대') ? 'enemy' : words.includes('양쪽') ? 'both' : 'self';
        const nmW = words.find(w => /^이름[:：]/.test(w));
        const nms = nmW
          ? nmW
              .replace(/^이름[:：]/, '')
              .split(/[,·]/)
              .map(x => x.trim())
              .filter(Boolean)
          : []; /* 11-09 역주술: 「철거 상대 이름:주술」 = 그 이름의 설치물만 */
        return Object.assign(
          { k: 'clearobj', side: sd, what: nms.length ? 'name' : words.includes('장벽') ? 'wall' : words.includes('전부') ? 'all' : 'hazard' },
          nms.length ? { names: nms } : {}
        );
      }
      case '날씨': {
        const w = words.shift() || '';
        if (w === '해제' || w === '초기화') return { k: 'weather', w: '', count: 0 };
        const c = words.find(x => /^\d+$|^계속$/.test(x));
        if (w !== '무작위' && (c === '0' || words.some(x => x === '철거' || x === '해제'))) return { k: 'weather', w, count: 0, off: 1 };
        return { k: 'weather', w: w === '무작위' ? 'random' : w, count: c === '계속' ? 1000 : +c || 5 };
      } /* 11-21 라네 제보: 「턴 0」 · 「철거」 = 그 이름 하나만 걷기 */
      case '필드':
      case '룸': {
        const t = words.shift() || '';
        if (t === '해제' || t === '초기화') return { k: 'terrain', t: '', room: head === '룸', count: 0 };
        const c = words.find(x => /^\d+$|^계속$/.test(x));
        if (c === '0' || words.some(x => x === '철거' || x === '해제'))
          return { k: 'terrain', t, room: head === '룸' || /룸$/.test(t), count: 0, off: 1 };
        return { k: 'terrain', t, room: head === '룸' || /룸$/.test(t), count: c === '계속' ? 1000 : +c || 5 };
      }
      case '필드상태': {
        const e = words.shift() || '';
        if (e === '해제') return { k: 'etc', e: '', count: 0 };
        const c = words.find(x => /^\d+$|^계속$/.test(x));
        if (c === '0' || words.some(x => x === '철거' || x === '해제')) return { k: 'etc', e, count: 0, off: 1 };
        return { k: 'etc', e, count: c === '계속' ? 1000 : +c || 5 };
      }
      case '설치기': {
        let side = 'ally';
        if (has('상대') || has('적진')) side = 'enemy';
        has('아군');
        has('자진');
        const o = words.shift() || '';
        const c = words.find(x => /^\d+$|^계속$/.test(x));
        return { k: 'object', side, o, count: c === '계속' ? 1000 : +c || 5 };
      }
      case '타입': {
        const tn = turns();
        const tgt = tgtOf(words) || 'self';
        let mode = 'add';
        if (has('변경')) mode = 'set';
        if (has('제거') || has('없애기') || has('소실')) mode = 'remove';
        if (has('원래') || has('해제')) mode = 'reset';
        has('추가');
        const ts = words
          .join(',')
          .split(/[,/·]/)
          .map(x => KO_TYPE[x.trim()] || x.trim())
          .filter(Boolean);
        return Object.assign({ k: 'type', tgt, mode, types: ts }, tn > 0 && mode !== 'reset' ? { turns: tn } : {});
      }
      /* 11-08 망령 「소지품 파괴 · 변경 · 추가」: 「소지품 파괴|모두파괴|강탈|주기|교환|지정 이름 [대상]」 (붙여 써도 됨: 소지품파괴 상대1체) — 웹툴 OM_ITEMS.itemOp 가 처리 (점착 · 보호 소지품 · 못 빼는 소지품 · 대역인형 검사 같은 길) */
      case '소지품':
      case '소지품파괴약탈':
      case '소지품파괴':
      case '소지품모두파괴':
      case '소지품전부파괴':
      case '소지품강탈':
      case '소지품약탈':
      case '소지품빼앗기':
      case '소지품주기':
      case '소지품건네주기':
      case '소지품교환':
      case '소지품맞바꾸기':
      case '소지품바꾸기':
      case '소지품지정':
      case '소지품변경':
      case '소지품추가':
      case '소지품더하기': {
        let w = head.replace(/^소지품/, '');
        if (!w) w = words.shift() || '';
        const tgt = tgtOf(words) || 'enemy1';
        const M = {
          파괴약탈: 'rob',
          '파괴(약탈)': 'rob',
          파괴: 'break',
          부수기: 'break',
          모두파괴: 'breakall',
          전부파괴: 'breakall',
          강탈: 'steal',
          약탈: 'steal',
          빼앗기: 'steal',
          주기: 'give',
          건네주기: 'give',
          교환: 'swap',
          맞바꾸기: 'swap',
          바꾸기: 'swap',
          지정: 'set',
          변경: 'set',
          추가: 'add',
          더하기: 'add'
        };
        if (w === '모두' || w === '전부') {
          if (words[0] === '파괴') words.shift();
          w = '모두파괴';
        }
        const mode = M[w];
        if (!mode) return { k: '?', raw: line, why: '소지품 뒤에 파괴 · 모두파괴 · 파괴약탈 · 강탈 · 주기 · 교환 · 지정 · 추가 중 하나' };
        if (mode === 'set' || mode === 'add') {
          const nmw = words
            .join(' ')
            .replace(/^「|」$/g, '')
            .trim();
          if (!nmw) return { k: '?', raw: line, why: (mode === 'add' ? '소지품추가' : '소지품지정') + ' 뒤에 소지품 이름' };
          return { k: 'item', mode, tgt, name: nmw };
        }
        return { k: 'item', mode, tgt };
      }
      case '특성발동': {
        const tgt = tgtOf(words) || 'self';
        const tn = words
          .join(' ')
          .replace(/[「」『』]/g, '')
          .replace(/^특성\s*[:：]\s*/, '')
          .trim();
        if (!tn) return null;
        return { k: 'traitfire', tgt, tn };
      }
      case '특성': {
        const W = pullWhile(words);
        const tu = turns();
        const tgt = tgtOf(words) || (W.whl ? 'self' : 'enemy1');
        let mode = 'set';
        if (has('원래') || has('해제')) mode = 'reset';
        has('변경');
        return Object.assign(
          { k: 'trait', tgt, mode, tn: words.join(' ') },
          tu > 0 && mode !== 'reset' ? { turns: tu } : {},
          W.whl ? { whl: 1, wc: W.c } : {}
        );
      }
      case '특성교환':
        return { k: 'abswap', tgt: tgtOf(words) || 'enemy1' }; /* 12-05 「특성교환 [대상]」 = 자신과 대상의 특성을 맞바꾼다 (기술 : 스킬스왑) */
      /* 12-07 망령 「작은 퀴리의 진단 자동화」: 「특성복사 [대상]」 = 자신이 대상(기본 아군1체)과 같은 특성이 된다 (「아군과 같은 「특성」이 된다」) */
      case '특성복사':
        return { k: 'abcopy', tgt: tgtOf(words) || 'ally1' };
      case '포텐셜무효': {
        const W = pullWhile(words);
        return { k: 'potoff', whl: 1, wc: W.c };
      } /* 11-10 「…일 때 이 포텐셜을 무효화」 — 조건이 맞는 동안 이 포텐셜을 끈다 (웹툴 potOff) */
      case '반드시':
      case '반드시교대': {
        has('교대');
        const tgt = tgtOf(words) || 'self';
        const tl = turns();
        return { k: 'noind', tgt, mode: has('해제') ? 'off' : 'on', kind: 'freesw', turns: tl != null ? tl : -1 };
      }
      case '예고': {
        const state = takeState(words);
        const pi = words.indexOf('위력');
        let pow = 0;
        if (pi >= 0) {
          pow = n(words[pi + 1] || '');
          words.splice(pi, 2);
        }
        const ki = words.indexOf('기술');
        let mv = '';
        if (ki >= 0) {
          mv = words[ki + 1] || '';
          words.splice(ki, 2);
        }
        return { k: 'future', state: stEn(state) || state, mv, pow, tgt: tgtOf(words) || 'enemy1' };
      }
      case '변신': {
        if (has('해제') || has('원래')) return { k: 'transform', mode: 'reset' };
        return { k: 'transform', tgt: tgtOf(words) || 'enemy1', keepImg: has('그림유지') ? 1 : 0 };
      }
      case '교대무시': {
        const tgt = tgtOf(words) || 'self';
        const tl = turns();
        return { k: 'noind', tgt, mode: has('해제') ? 'off' : 'on', kind: 'switch', turns: tl != null ? tl : -1 };
      }
      case '비례무시': {
        const tgt = tgtOf(words) || 'self';
        const tl = turns();
        let kind = '';
        if (has('반동빈사')) kind = 'recoilko';
        if (has('빈사')) kind = 'noko';
        if (has('설치기')) kind = 'hazard';
        if (has('설치기피해')) kind = 'hazdmg';
        if (has('반동')) kind = 'recoil';
        if (has('화상')) kind = 'burn';
        if (has('독')) kind = 'poison';
        if (has('반감')) kind = 'half';
        const healToo = kind === 'half' && has('회복');
        /* 11-25 망령 「②「화상」에 의한 비례 대미지를 받지 않는다」: 비례무시 화상 · 비례무시 독(독 · 맹독) — 턴 끝 상태 대미지만 */ const mode =
          has('해제') ? 'off' : 'on';
        const ui = words.findIndex(w => /^\d+회$/.test(w));
        const uses = ui >= 0 ? +words.splice(ui, 1)[0].replace('회', '') : -1;
        /* 11-09 감우 54-A: 기술별 · 조건부 반동 무시 (기술: · 상대타입: · 상태: · 자진설치: …) · 「1회」 = 한 번 쓰면 사라짐 · 「반동빈사」 = 반동으로는 빈사가 되지 않는다 */ const op =
          { k: 'noind', tgt, mode, kind, turns: tl != null ? tl : -1 };
        if (uses > 0) op.uses = uses;
        if (healToo) op.heal = 1;
        const tg = tagW();
        if (tg.length) op.tg = tg;
        const ty = types();
        if (ty.length) op.types = ty;
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      }
      case '우선도': {
        const vi = words.findIndex(w => /^[+\-=]?\d+(\.\d+)?$/.test(w));
        let v = 0,
          mode = 'add';
        if (vi >= 0) {
          const w = words.splice(vi, 1)[0];
          if (w.startsWith('=')) mode = 'set';
          v = n(w);
        }
        const tgt = tgtOf(words) || 'self';
        const ty = types();
        let cat = 'all';
        if (has('물리') || has('물리기')) cat = '물리';
        if (has('특수') || has('특수기')) cat = '특수';
        if (has('변화') || has('변화기')) cat = '변화';
        const dur = has('이번턴') ? 'turn' : 'keep';
        if (has('해제')) mode = 'off';
        const ti = words.findIndex(w => /^태그[:：]?/.test(w));
        const tag = ti >= 0 ? words.splice(ti, 1)[0].replace(/^태그[:：]?/, '') : '';
        const op = { k: 'prio', tgt, mode, v, cat, type: ty[0] || '', dur, tag };
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      } /* 11-09 감우 54-B: 기술:신속 등 조건 · 줄 앞 확률(저확률:)은 그 턴 한 번 정해지는 난수 */
      case '면역': {
        const tgt = tgtOf(words) || 'self';
        const mode = has('해제') ? 'off' : 'on';
        const byfoe = has('상대에의해') ? 1 : 0;
        /* 11-25 「상대에 의해 「X」 상태가 되지 않는다」 = 면역 X 상대에의해 (건 쪽이 상대 편일 때만 막는다) */ const tl = turns();
        const tt = has('이번턴');
        /* 11-22 「턴 종료 시까지 … 되지 않는다」 = 면역 … 이번턴 (N턴) */ const cop = {};
        const ws = words.filter(w => !condTok(w, cop));
        /* 11-09 감우 55: 면역에도 공통 조건 (HP가득 · 상태:X · 날씨:X …) */ const states = ws
          .filter(w => w !== '해제')
          .join(',')
          .split(/[,·]/)
          .map(x => x.trim())
          .filter(Boolean)
          .map(x => (x === '이상' ? 'abnormal' : /^(?:상태)?변화$/.test(x) ? 'volatile' : stEn(x) || x));
        return Object.assign({ k: 'immune', tgt, mode, states }, cop, byfoe ? { byfoe: 1 } : {}, tt ? { turns: 1 } : tl > 0 ? { turns: tl } : {});
      }
      case '감소무시': {
        const tgt = tgtOf(words) || 'self';
        const tl = turns();
        const mode = has('해제') ? 'off' : 'on';
        /* 11-09 망령 「감소(저하)하지 않는다 — 배율 저하도 막아야지」: 「저하」 · 「배율」 · 「모두」가 있으면 배율 저하(×1 미만)도 막는다 */ const mod =
          has('저하') || has('배율') || has('모두') ? 1 : 0;
        const st = KO_STAT[words.find(w => KO_STAT[w]) || ''] || '';
        /* 11-23 감소무시 … 상태:요격 상대타입:악 — 자신이 그 상태일 때 · 깎는 쪽이 그 타입일 때만 */ const nc = {};
        for (const w of words) {
          const q1 = w.match(/^상태[:：](.+)$/),
            q2 = w.match(/^상대타입[:：](.+)$/);
          if (w === '변장중' || w === '일루젼중') nc.ndg = 1;
          if (q1) nc.ncs = stEn(q1[1]) || q1[1];
          if (q2)
            nc.nft = q2[1]
              .split(/[,/·]/)
              .map(x => KO_TYPE[x.trim()] || x.trim())
              .filter(Boolean);
        }
        return Object.assign({ k: 'nodrop', tgt, mode, st, turns: tl != null ? tl : -1, ytype: '', ro: [] }, mod ? { mod: 1 } : {}, nc);
      }
      case '강화무시': {
        /* 받음 · 공격시 둘 다 쓰거나 「양방향」이면 주고받을 때 모두 (천진) */ const rv = has('받음') || has('받을때'),
          av = has('공격시'),
          bo = has('양방향');
        const dir = bo || (rv && av) ? 'both' : rv ? 'recv' : 'atk';
        const sc = [];
        if (has('방어')) sc.push('def');
        if (has('회피')) sc.push('eva');
        if (has('공격')) sc.push('atk');
        if (has('명중')) sc.push('acc');
        let scope = sc.length ? sc.join(',') : 'both';
        if (has('양쪽') || has('전부')) scope = 'both';
        const dnW = has('감소') || has('저하') || has('하락');
        const upW = has('상승');
        const ri = words.findIndex(w => /^역할[:：]?/.test(w));
        const ro =
          ri >= 0
            ? words
                .splice(ri, 1)[0]
                .replace(/^역할[:：]?/, '')
                .split(',')
                .filter(Boolean)
            : [];
        const allR = has('모두') || (dnW && upW);
        const lv = has('랭크') ? 'rank' : has('배율') ? 'mod' : '';
        const op = Object.assign(
          { k: 'ignoreup', dir, scope, on: has('해제') ? 0 : 1, mode: 0, ro },
          allR ? { all: 1 } : dnW ? { dn: 1 } : {},
          lv ? { lv } : {}
        );
        /* 11-09 감우 54-C: 조건부 강화 무시 — 상대타입: · 기술: · 필중기 · 랭크:급소≥2 · 상대상태: · 특성: … (조건 · 확률이 붙으면 목록 F.iuL 로) */ const tg =
          tagW();
        if (tg.length) op.tg = tg;
        const ty = types();
        if (ty.length) op.types = ty;
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      }
      case '하늘위': {
        const tgt = tgtOf(words) || 'self';
        const tl = turns();
        return { k: 'float', tgt, mode: has('해제') ? 'off' : 'on', turns: tl != null ? tl : -1 };
      }
      case '역할': {
        let mode = 'add';
        if (has('제거')) mode = 'remove';
        if (has('초기화')) mode = 'clear';
        has('추가');
        return {
          k: 'role',
          mode,
          roles: words
            .join(',')
            .split(/[,·]/)
            .map(x => x.trim())
            .filter(Boolean)
        };
      }
      case '추격': {
        const im = has('무시') ? 1 : 0;
        return { k: 'pursuit', on: has('해제') ? 0 : 1, hide: has('숨김') ? 1 : 0, immune: im, tgt: im ? tgtOf(words) || 'self' : 'self' };
      }
      case '추격무시':
        return { k: 'pursuit', on: has('해제') ? 0 : 1, hide: has('숨김') ? 1 : 0, immune: 1, tgt: 'self' };
      case '확률':
      case '확률보정': {
        const tgt = tgtOf(words) || 'self';
        const tl = turns();
        const ui = words.findIndex(w => /^\d+회$/.test(w));
        const uses = ui >= 0 ? +words.splice(ui, 1)[0].replace('회', '') : -1;
        if (has('해제')) return { k: 'chance', tgt, mode: 'off' };
        if (has('반드시') || has('확정')) return { k: 'chance', tgt, sure: 1, v: 0, uses, turns: tl != null ? tl : -1 };
        const vi = words.findIndex(w => /^[+\-]?\d+(\.\d+)?(%|%p|할)?$/.test(w));
        let v = 0;
        if (vi >= 0) {
          const w = words.splice(vi, 1)[0];
          v = /할$/.test(w) ? n(w) * 10 : n(w);
        }
        return { k: 'chance', tgt, v, uses, turns: tl != null ? tl : -1 };
      }
      /* 11-26 363 「가장 마지막에 「X」에 의한 추가 행동」 변형(등장 · 선행 · 상태 계기 …): 추가행동 기술이름 | 추가행동 타입:불꽃 [변화기|물리기|특수기] — 웹툴이 이번 턴 행동 순서 맨 끝에 그 포켓몬의 추가 행동을 넣는다 (기술은 그 이름 · 기능 확장 이름, 타입만 적으면 가진 기술 중 맞는 것) */
      case '추가행동': {
        const op = { k: 'xact', mv: '', ty: '', cat: '' };
        for (const w of words) {
          let m;
          if ((m = w.match(/^타입[:：](.+)$/))) op.ty = m[1].trim();
          else if ((m = w.match(/^(변화|물리|특수)기?$/))) op.cat = m[1];
          else op.mv = (op.mv ? op.mv + ' ' : '') + w.replace(/^기능확장[:：]/, '');
        }
        if (!op.mv && !op.ty) return { k: '?', raw: line, why: '추가행동 기술이름 · 추가행동 타입:불꽃 변화기 처럼 적어요' };
        return op;
      }
      case '다음기술':
      case '다음': {
        has('기술');
        const nf = nextFilterWords(words);
        const tgt = tgtOf(words) || 'self';
        const op = Object.assign({ k: 'next', tgt }, nf);
        if (has('필중')) op.sure = 1;
        if (has('유턴')) op.uturn = 1;
        if (has('추격')) op.pursuit = 1;
        if (has('확정급소')) op.cx = 'sure';
        if (has('분류최대')) op.bc = 1;
        if (has('방어관통')) op.pp = 1;
        if (has('방어해제')) {
          op.pp = 1;
          op.pb = 1;
        }
        if (has('관통무시')) op.np = 1;
        if (has('방호무시')) op.hoi = 1;
        if (has('트레이너방호무시') || has('트레이너방호')) {
          op.hot = 1;
        }
        if (has('특성방호무시') || has('특성방호')) {
          op.hoa = 1;
        }
        /* 11-26 09:31 망령 「(특성의 【방호】 효과 무시는) 방호가 붙은 특성 효과만 끄는 거야」: 특성방호무시 = 맞는 쪽 특성 글에 【방호】가 있을 때 그 특성이 거는 완화 줄만 (특성무시 = 특성 전체와는 다름) */ /* 11-26 07:03 망령 「트레이너의 방호와 포켓몬의 방호는 분리 — 삼각이 아닌 이상 전자는 안 뚫려」: 방호무시 = 포켓몬 【방호】만 · 트레이너방호무시 = 트레이너 고유 【방호】까지(삼각 몫) */ /* 11-26 망령 「방호 태그가 달린 포텐셜 효과 관통」(코랄리 『멸화의 헬 크림즌 플레어』 — 상대와 상대 트레이너의 『방호 포텐셜』을 무효화): 이 다음 기술은 맞는 쪽의 【방호】 포텐셜 · 고유 완화를 건너뛴다 */ for (const w of words) {
          let m;
          if ((m = w.match(/^우선도([+\-]\d+)$/))) op.prio = +m[1];
          else if ((m = w.match(/^급소\+(\d+)$/))) op.cr = +m[1];
          else if ((m = w.match(/^위력[×x*](\d+(?:\.\d+)?)$/))) op.pw = +m[1];
        }
        return op;
      }
      case '효과해제':
      case '효과끄기': {
        const nm = (() => {
          const i = words.findIndex(w => /^이름[:：]/.test(w));
          return i < 0 ? '' : words.splice(i, 1)[0].replace(/^이름[:：]/, '');
        })();
        const tgt = tgtOf(words) || 'self';
        const what = has('포텐셜') || has('전용') || has('고유') ? 'pot' : has('특성') ? 'trait' : has('소지품') ? 'item' : (has('전부'), 'all');
        return Object.assign({ k: 'fxoff', what, tgt }, nm ? { name: nm } : {});
      }
      case '상태초기화':
        return { k: 'resetstates', tgt: tgtOf(words) || 'self', group: has('전부') ? 'negative' : 'condition_abnormal' };
      case '은열쇠':
        return {
          k: 'sk',
          fx: words.join(' ')
        }; /* 11-05 망령 「카드 DB 에 자동화 구문 넣어서 웹툴에서 다 자동화」: 은열쇠 카드 효과 — 오레마스 js/sk3_fx.js 가 읽는다 (체크 · 던전 · 배틀 자리마다). fx.run 에서는 아무것도 안 함 */
      /* 11-24 망령 「(구문이) 없으면 만들어서」 — 아스트라이아 고유. 둘 다 웹툴 묘수 창(「타임」)이 읽는 표시 줄(그 자체로 거는 효과는 없다):
      타임사용 = 「트레이너가 「타임」을 사용할 수 있다」(트레이너 고유면 지시 횟수와 별도의 고유 타임 · 【탈진】 등 제한은 글대로)
      타임선언 [기술] [교대] = 「「타임」을 사용한 턴 확인한 상대에게 … 선언」(기술 = 선언한 기술은 그 턴 실패 · 교대 = 선언한 포켓몬과 교대하려 하면 「검은눈빛」). 낱말이 없으면 둘 다 */
      case '타임사용':
        return { k: 'timeuq' };
      case '타임선언': {
        const mv = has('기술'),
          sw = has('교대');
        return { k: 'timedecl', mv: mv || !sw ? 1 : 0, sw: sw || !mv ? 1 : 0 };
      }
      case '없음':
        return {
          k: 'none'
        }; /* 11-03 22:40 망령 「공용 포텐셜 다 자동화」: 배틀 효과가 없는 포텐셜(바닐라 · 베테랑 · 풍작술 …) — 「자동화 확인」에 「배틀 효과 없음」으로 */
      case '확인':
        return { k: 'confirm', q: words.join(' ').replace(/^["“]|["”]$/g, '') };
      case '상태턴': {
        const tgt = tgtOf(words) || 'self';
        const vi = words.findIndex(w => /^[+\-=]\d+$/.test(w));
        let v = 0,
          mode = 'add';
        if (vi >= 0) {
          const w = words.splice(vi, 1)[0];
          if (w[0] === '=') mode = 'set';
          v = n(w);
        }
        const rest = words.join('');
        const st = rest === '전부' || rest === '모두' ? 'all' : rest === '부정' || rest === '이상' ? 'neg' : stEn(rest) || rest;
        return { k: 'stcount', tgt, st, v, mode };
      }
      case '조건': {
        /* 11-08 망령: 조건 명중 [기술:이름,…] [상대타입:물,…] [타입:바위,…] — 자신의 기술이 맞았을 때 (웹툴이 공격을 적용한 뒤 맞은 대상마다 본다) */ if (
          /^명중/.test(words[0] || '')
        ) {
          const op = { k: 'cond', c: 'on_hit' };
          const ws = words
            .join(' ')
            .replace(/^명중\s*(?:했을\s*때)?/, '')
            .trim()
            .split(/\s+/)
            .filter(Boolean);
          for (const x of ws) {
            let q;
            if ((q = x.match(/^기술[:：](.+)$/)))
              op.mv = q[1]
                .split(/[,·]/)
                .map(y => y.trim())
                .filter(Boolean);
            else if ((q = x.match(/^(?:상대|대상)타입[:：](.+)$/)))
              op.ft = q[1]
                .split(/[,/·]/)
                .map(y => KO_TYPE[y.trim()] || y.trim())
                .filter(Boolean);
            else if ((q = x.match(/^(?:기술)?타입[:：](.+)$/)))
              op.mt = q[1]
                .split(/[,/·]/)
                .map(y => KO_TYPE[y.trim()] || y.trim())
                .filter(Boolean);
            else if ((q = x.match(/^(물리|특수|변화)기?$/))) op.mc = q[1];
            else if ((q = x.match(/^태그[:：](.+)$/)))
              op.htg = q[1]
                .split(/[,·]/)
                .map(y => y.trim())
                .filter(Boolean);
            /* 11-23 조건 명중 태그:베기 */ else if (x === '단일기') op.hsg = 1;
            else if (x === '전체기') op.hsg = 2;
            else if (x === '공격') op.hat = 1;
            else if (x === '상대') op.hfo = 1;
            else if ((q = x.match(/^우선도\s*(?:≥|>=|\+)?\s*([+\-]?\d+)\s*(?:이상|\+)?$/))) op.hpr = +q[1];
            else if (x === '한번' || x === '한번만' || x === '1회') op.once = 1;
            else if (x === '상대공중' || x === '대상공중')
              op.hair = 1; /* 11-26 09:04 망령 「기술의 우선도 체크가 트리거에 안 돼 있다고?」 · 「다음에 내보내는(한 번만)은 구분 시켜」 · 「떨어뜨리기는 비행이나 공중에 떠 있는 대상만」: 우선도≥N(그 기술의 우선도가 N 이상) · 한번(나와서 그 기술을 처음 낼 때만 — 빗나가도 쓴 것 · 필드를 떠나면 다시) · 상대공중(맞은 대상이 땅 위가 아님) */
            else if ((q = x.match(/^(?:상대|대상)역할[:：](!)?(.+)$/))) {
              /* 12-07 망령 「파계승의 서원 ② 자동화」: 상대역할:어태커 (맞은 대상의 역할 — 상위 역할 포함) · 상대역할:!어태커,에이스 = 그 역할이 아닐 때 */
              op.hro = q[2]
                .split(/[,·]/)
                .map(y => y.trim())
                .filter(Boolean);
              if (q[1]) op.hron = 1;
            } else if ((q = x.match(/^(?:상대|대상)소지품[:：](!)?(.+)$/))) {
              op.hit = q[2]
                .split(/[,·]/)
                .map(y => y.trim())
                .filter(Boolean);
              if (q[1]) op.hitn = 1;
            } /* 11-24 조건 명중 단일기 공격 상대 상대소지품:겨냥표적 (· 상대소지품:!X = 안 지님) — 혼란을틈타 */
          }
          return op;
        }
        const w = words.join('');
        if (/아군빈사/.test(w)) return { k: 'cond', c: 'ally_fainted' };
        /* 12-06 「①의 효과가 발동했을 때」: 조건 전개됨 = 이 효과의 이계 줄이 불발하지 않았을 때만 뒤 줄 */
        if (w === '전개됨') return { k: 'cond', c: 'staged' };
        /* 11-09 망령 「일반 포텐셜 구문에도 넣어서 자동화 범위 늘리자」: 조건 설치기:끈적끈적네트 (자진 · 땅 위 전용 설치기면 땅 위일 때만) · 조건 적진설치기:X · 조건 타입:벌레 (자신의 타입) · 조건 소모:나무열매 (방금 쓴 소지품 — 웹툴 「소지품 소모」 계기가 알려 준다) */
        {
          const hz = w.match(/^(적진)?설치기[:：](.+)$/);
          if (hz)
            return {
              k: 'cond',
              c: 'hazard',
              v: hz[2]
                .split(/[,·/]/)
                .map(x => x.trim())
                .filter(Boolean),
              foe: hz[1] ? 1 : 0
            };
        }
        /* 11-09 망령 「아군 타입 · PT 타입 · 알그룹도 다 넣어 두자」: 조건 아군타입:풀 (자신을 뺀 필드 위 아군 중 하나라도) · 조건 PT타입:풀 (소지 전원이 그 타입 — 벤치 포함) · 조건 PT에타입:풀 (소지에 하나라도) · 조건 아군알그룹:X · 조건 적진알그룹:X · 조건 알그룹:X (자신) */
        {
          const q = w.match(/^(아군|PT에|PT|적진|상대)?(타입|알그룹|소지품)[:：](.+)$/i);
          if (q && (q[1] || q[2] !== '타입') && !/≥/.test(q[3])) {
            const isT = q[2] === '타입',
              isI = q[2] === '소지품';
            const v = q[3]
              .split(/[,·/]/)
              .map(x => x.trim())
              .filter(Boolean)
              .map(x => (isT ? KO_TYPE[x] || x : x));
            const wh = (q[1] === '상대' ? '적진' : q[1] || '자신').toUpperCase();
            const c =
              { '아군': 'ally', 'PT에': 'pt_any', 'PT': 'pt_all', '적진': 'foe', '자신': 'self' }[wh] + (isT ? '_type' : isI ? '_item' : '_egg');
            if (v.length && c !== 'foe_type') return isT ? { k: 'cond', c, types: v } : isI ? { k: 'cond', c, items: v } : { k: 'cond', c, eggs: v };
          }
        } /* 11-09 망령 「소지품 조건 — 상대 · 자기 · 아군의 소지품이 ~일 때」: 조건 소지품:X · 아군소지품 · 적진(상대)소지품 · PT소지품 · PT에소지품 (나무열매 = 「…열매」 · 쥬얼 = 「…쥬얼」 · 빈손 = 아무것도 안 지님) */
        {
          const ty = w.match(/^(?:자신)?타입[:：](.+)$/);
          if (ty) {
            const ts = ty[1]
              .split(/[,·/]/)
              .map(x => x.trim())
              .filter(Boolean)
              .map(x => KO_TYPE[x] || x);
            if (ts.length) return { k: 'cond', c: 'self_type', types: ts };
          }
        }
        {
          const us = w.match(/^(?:소모|소지품소모|사용)[:：](.+)$/);
          if (us)
            return {
              k: 'cond',
              c: 'used_item',
              v: us[1]
                .split(/[,·/]/)
                .map(x => x.trim())
                .filter(Boolean)
            };
        }
        {
          const ft = w.match(/^적진타입[:：]?(.+)$/);
          if (ft) {
            const ts = ft[1]
              .split(/[,·/]/)
              .map(x => x.trim())
              .filter(Boolean)
              .map(x => KO_TYPE[x] || x);
            if (ts.length) return { k: 'cond', c: 'foe_type', types: ts };
          }
        }
        {
          const sm = w.match(/^(?:자신)?상태[:：](.+)$/);
          if (sm) return { k: 'cond', c: 'self_state', st: stEn(sm[1]) || sm[1] };
        }
        {
          const iw = w.match(/^이계[:：](.+)$/);
          if (iw) return { k: 'cond', c: 'stage', v: stageName(iw[1]) };
        }
        {
          const wx = w.match(/^날씨[:：](.+)$/);
          if (wx)
            return {
              k: 'cond',
              c: 'weather',
              v: wx[1]
                .split(/[,·]/)
                .map(x => x.trim())
                .filter(Boolean)
            };
        }
        /* 11-09 감우 54: 조건 이계:이름 · 조건 날씨:밤 */ {
          const bw = words.filter(Boolean);
          if (bw.length && bw.every(x => /종족치[:：]/.test(x))) {
            const t = {};
            if (bw.every(x => condTok(x, t)) && t.br) return { k: 'cond', c: 'base', br: t.br };
          }
        } /* 11-10 조건 종족치:공격≤B · 조건 상대종족치:방어<공격 (상대 = 맞은 대상 · 없으면 정면) */
        /* 11-10 망령 「추천기 싹 업데이트」: 조건 줄에도 줄 끝 조건 토큰을 그대로 — 조건 랭크:방어≥+1 · 조건 상대랭크:스피드≤-2 · 조건 상대상태:도발 · 조건 필드:그래스필드 · 조건 성별:♀ 상대성별:♂ · 조건 같은타입 … (낱말이 모두 토큰일 때만 · HP≤ 하나는 아래 hp_le) */
        {
          const bw = words.filter(Boolean);
          if (bw.length && !(bw.length === 1 && /^HP[≤<]/.test(bw[0]))) {
            const t = {};
            if (bw.every(x => condTok(x, t)) && hasCond(t)) return Object.assign({ k: 'cond', c: 'toks' }, condCopy(t));
          }
        }
        const m = w.match(/HP[≤<=]+(\d+\/\d+)/);
        if (m) return { k: 'cond', c: 'hp_le', frac: m[1] };
        return { k: 'confirm', q: words.join(' ') };
      }
      case '해석': {
        const t = tgtOf(words);
        return Object.assign({ k: 'dex', mode: 'scouter' }, t && t !== 'enemy1' ? { tgt: t } : {}, has('강제') ? { force: 1 } : {});
      } /* 11-21: 대상 낱말 (없으면 상대 1체) · 11-26: 「강제」 = 해석 차단을 무시 */
      case '공개': {
        const t = tgtOf(words);
        return Object.assign({ k: 'reveal' }, t && t !== 'self' ? { tgt: t } : {}, has('상대해석') ? { asDex: 1 } : {});
      } /* 12-05: 대상 낱말 (없으면 자신) · 「상대해석」 = 「상대는 자신의 데이터를 해석한다」 꼴 */
      /* 11-21 망령 「소지품 해석」: 데이터 해석과 따로 — 상대의 소지품만 보이게 */
      case '소지품해석': {
        const t = tgtOf(words);
        return Object.assign({ k: 'itemdex' }, t && t !== 'enemy1' ? { tgt: t } : {});
      }
      /* 11-22 망령 「【보급】 횟수를 회복시키는 포텐셜 자동화」: 대상의 【보급】(이번 등장에 쓴 표시)을 지운다 · 하나 = 쓴 【보급】 포텐셜 중 하나만 (여럿이면 고른다) */
      case '보급회복':
        return restOp('suprest', words);
      /* 12-06 망령 『아틀라스원 제복』: 대상의 【탈진】(쓴 턴 표시)을 지운다 · 하나 = 지금 막힌 【탈진】 포텐셜 중 하나만 (여럿이면 고른다) */
      case '탈진회복':
        return restOp('talrest', words);
      case '레이드': {
        const m = words.join(' ').match(/구간[:：]?(\d+)/);
        return { k: 'raid', on: 1, x: m ? +m[1] : '', cond: 'cap', floor: 1, cure: 1, cstat: 1, rup: 1, rmod: 0 };
      }
      /* ----- 11-03 특수 효과(sp) 구문 ----- */
      case '추가공격': {
        const op = {
          k: 'sp',
          sp: 'extra',
          types: types(),
          tg: tagW(),
          cat: has('물리') ? '물리' : has('특수') ? '특수' : '',
          pw: 0.25,
          sure: has('명중판정') ? 0 : 1,
          n: 1
        };
        const pi = words.findIndex(w => /^위력/.test(w));
        if (pi >= 0) {
          const v = words.splice(pi, 1)[0].replace(/^위력[×x*]?/, '');
          op.pw = /\//.test(v) ? +v.split('/')[0] / (+v.split('/')[1] || 1) : +v || 0.25;
        }
        const ni = words.findIndex(w => /^\d+(번|회)$/.test(w));
        if (ni >= 0) op.n = +words.splice(ni, 1)[0].replace(/\D/g, '') || 1;
        return op;
      }
      case '보호': {
        const w = [];
        if (has('특성')) w.push('trait');
        if (has('소지품')) w.push('item');
        if (has('타입')) w.push('type');
        return { k: 'sp', sp: 'protect', what: w.length ? w : ['trait'] };
      }
      case '타입유지':
        return { k: 'sp', sp: 'keeptype', types: types() };
      case '날씨디메리트무시':
        return {
          k: 'sp',
          sp: 'wxdemerit'
        }; /* 11-25 익스펜션 : 비행 ② 「「날씨」에 의한 디메리트를 받지 않는다」 — 자기 기술의 날씨 배율 1 미만 · 받는 날씨 대미지 · 모래바람 턴 끝 대미지를 무시 (득은 그대로) */ /* 11-11 「타입유지 타입:고스트」 = 그 타입이 반드시 유지된다 (익스펜션 : 고스트) */
      case '실패무시': {
        const op = { k: 'sp', sp: 'nofail' };
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      } /* 11-23 「실패무시 기술:트림」 = 그 기술이 효과 글의 실패 조건(나무열매 소모 · 「미래예지」 상태)으로 실패하지 않는다 */
      /* 12-17 「유턴무효 상대랭크:회피≤-1」 = 그 조건의 상대가 내보내는 기술의 「유턴」 효과(명중 후 임의 교대)를 무효화 (헌팅 마크) */
      case '유턴무효': {
        const op = { k: 'sp', sp: 'nouturn' };
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return words.length ? { k: '?', raw: line, why: '유턴무효 뒤에는 조건 낱말만 (상대랭크:회피≤-1 …)' } : op;
      }
      case '특성무시': {
        const op = { k: 'sp', sp: 'mold' };
        const ty = types();
        if (ty.length) op.types = ty;
        if (has('단일기') || has('단일')) op.rng = 'single';
        else if (has('전체기')) op.rng = 'multi';
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      } /* 11-23 「특성무시 타입:불꽃」 · 「특성무시 타입:독 단일」 · 「특성무시 기술:X」 = 그 기술일 때만 (신성화의 성염 · 괴이・팔진풍벽) */
      /* 12-25 망령 「새로 추가한 자동화들은 추천기나 조합 단추에 잘 넣어두고」: 「역할무효 블로커 [정면만]」 = 이 포켓몬이 필드에 있는 동안 맞은편(정면이면 같은 에리어만)의 그 이름 포텐셜을 끈다 — 글로 읽던 rolenull 을 구문으로도 */
      case '역할무효': {
        const front = has('정면만');
        const role = words.join(' ').trim();
        return role
          ? { k: 'rolenull', role, ...(front ? { front: 1 } : {}) }
          : { k: '?', raw: line, why: '역할무효 뒤에 끌 포텐셜 이름 (역할무효 블로커 정면만)' };
      }
      case '해석차단': {
        const op = has('소지품') ? { k: 'sp', sp: 'nodex', item: 1 } : { k: 'sp', sp: 'nodex' }; /* 11-23 해석차단 소지품 = 소지품 해석만 막는다 */
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      } /* 12-05 「해석차단 탈미발동」 — 조건 낱말은 spOf 가 자신 쪽으로 따진다 */
      case '기술타입': {
        const fr = types();
        const to = KO_TYPE[words[words.length - 1]] || '';
        if (!to) return { k: '?', raw: line };
        words.pop();
        const mv = words.join(' ').trim();
        return { k: 'sp', sp: 'mvtype', mv: mv === '전부' ? '' : mv, from: fr[0] || '', to };
      }
      case '지속연장': {
        const ni = words.findIndex(w => /^\+?\d+(턴)?$/.test(w));
        const nn = ni >= 0 ? +words.splice(ni, 1)[0].replace(/\D/g, '') : 3;
        const cop = {};
        const ws = words.filter(w => !condTok(w, cop));
        /* 11-18 망령 「팔지오의 신풍 — 「필드 : 사이코필드」일 때 순풍 +1」: 공통 조건 토큰은 그때(전개할 때) 본다 */ const what = ws
          .join(',')
          .split(/[,·]/)
          .map(x => x.trim())
          .filter(Boolean);
        return Object.assign({ k: 'sp', sp: 'ext', what, n: nn || 3 }, cop);
      }
      case '명중확장': {
        const fl = has('하늘위');
        const t0 = words.shift() || '';
        const ts = t0 === '전부' ? [] : [KO_TYPE[t0] || t0].filter(Boolean);
        const vs = words
          .join(',')
          .split(/[,·]/)
          .map(x => KO_TYPE[x.trim()] || '')
          .filter(Boolean);
        if (!vs.length && !fl) return { k: '?', raw: line };
        return { k: 'sp', sp: 'scrappy', types: ts, vs, float: fl ? 1 : 0 };
      }
      /* 11-09 감우 54-D 「특정 기술 · 조건의 추가 효과」: 추가효과 ×N | =N할 | 반드시 | 부여 N할 상태 | 바꾸기 N할 상태 [타입:X] [태그:Y] [기술:X] [조건…] [이번턴] · 추가효과면역 [조건] (받는 쪽) */
      case '추가효과':
      case '추가효과면역': {
        const imm = head === '추가효과면역' || has('면역');
        const op = { k: 'sp', sp: imm ? 'secimm' : 'secx', v: 2, types: types(), tg: tagW() };
        if (has('이번턴')) op.thisTurn = 1;
        if (has('1회') || has('다음')) op.once = 1;
        /* 11-22 망령 「1/2/3 다 해봐」: 「다음 단일기에 … 부여」 = 한 번 쓰면 사라짐 (웹툴 적용 때 뗀다) */ if (has('단일기') || has('단일'))
          op.rng = 'single';
        else if (has('전체기')) op.rng = 'multi'; /* 11-14 망령 나하루 「「단일기 : 풀」에 … 추가 효과를 부여」 */
        if (!imm) {
          if (has('반드시') || has('확정')) op.mode = 'sure';
          else if (has('부여') || has('더하기') || has('추가')) op.mode = 'add';
          else if (has('바꾸기') || has('변경')) op.mode = 'rep';
          const si = words.findIndex(w => /^=\d+(\.\d+)?할?$/.test(w));
          if (si >= 0) {
            op.mode = 'set';
            op.n = +words.splice(si, 1)[0].replace(/[=할]/g, '');
          }
          if (op.mode === 'add' || op.mode === 'rep') {
            {
              const ti = words.findIndex(w => /^\d+턴$/.test(w));
              if (ti >= 0) op.cnt = +words.splice(ti, 1)[0].replace('턴', '');
            }
            /* 11-23 「추가효과 바꾸기 10할 침묵 2턴 기술:X」 = 그 상태를 N턴 */ const ni = words.findIndex(w => /^\d+(\.\d+)?할$/.test(w));
            op.n = ni >= 0 ? +words.splice(ni, 1)[0].replace('할', '') : 10;
            const sw = words.findIndex(w => !!stEn(w));
            if (sw < 0) return { k: '?', raw: line, why: '부여 · 바꾸기 뒤에 상태 이름 (예: 추가효과 부여 10할 벌레침략 기술:시저크로스)' };
            op.state = stEn(words.splice(sw, 1)[0]);
          } else if (op.mode !== 'sure' && op.mode !== 'set') {
            const vi = words.findIndex(w => /^[×x*]?\d+(\.\d+)?$/.test(w));
            if (vi >= 0) op.v = +words.splice(vi, 1)[0].replace(/[×x*]/, '');
          }
        }
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      }
      /* 12-10 망령 (애니 오클리 『정밀 사격』 「이번 턴 내보내는 「필중기」가 …」): 끌어오기무시 … 필중기 = 필중기에만 */
      case '끌어오기무시':
        return Object.assign(
          {
            k: 'sp',
            sp: 'noredirect',
            types: types(),
            tg: tagW(),
            cat: has('변화기') ? '변화' : has('물리') ? '물리' : has('특수') ? '특수' : ''
          },
          has('필중기') ? { sure: 1 } : {}
        );
      /* 12-25 망령 (로버트 피츠로이 『기상함장의 항로』 「이번 턴 「해일예보」 상태인 상대가 내보내는 공격의 대상을 자신으로 변경한다」):
        「끌어오기 공격 상대상태:해일예보 이번턴」 — 상대 = 그 기술을 내보내는 쪽 · 공격 = 물리 · 특수 */
      case '끌어오기': {
        const op = {
          k: 'sp',
          sp: 'redirect',
          types: types(),
          tg: tagW(),
          cat: has('변화기') ? '변화' : has('물리') ? '물리' : has('특수') ? '특수' : has('공격') ? '공격' : ''
        };
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], op)) words.splice(i, 1);
        return op;
      }
      case '반사': {
        /* 11-23 망령 「기술의 반사」 사양: 반사 [변화기|공격|물리|특수] [타입:벌레] [태그:X] [이번턴] — 분류 낱말이 없고 타입 · 태그만 있으면 그 기술 전부(변화기 · 공격), 아무것도 없으면 예전대로 변화기. 공격 기술의 반사는 웹툴이 「반사한 쪽의 능력치로 원래 쓴 포켓몬에게」 다시 계산한다 */ const ty =
            types(),
          tg = tagW();
        const cat =
          has('변화기') || has('변화')
            ? '변화'
            : has('공격') || has('공격기')
              ? '공격'
              : has('물리') || has('물리기')
                ? '물리'
                : has('특수') || has('특수기')
                  ? '특수'
                  : ty.length || tg.length
                    ? ''
                    : '변화';
        /* 12-06 망령 「매직미러 ② 좀 어떻게」: 제외:가드스왑,하트스왑,… = 그 기술은 반사하지 않는다 (이미 반사된 기술 · 반무적일 때 받은 기술은 웹툴이 늘 뺀다) */
        const xw = words.find(w => /^제외[:：]/.test(w));
        const x = xw
          ? xw
              .replace(/^제외[:：]/, '')
              .split(/[,·]/)
              .map(n => n.replace(/[「」\s]/g, ''))
              .filter(Boolean)
          : [];
        return Object.assign({ k: 'sp', sp: 'bounce', cat, types: ty, tg }, x.length ? { x } : {});
      }
      /* 11-06 망령 「『HP : 1/2 이하』일 때 『우드혼』을 내보낼 때 【수세】가 적용된다」: 공격을 지시받아도 그 기술이면 자신의 【수세】 효과가 켜진 채.
      수세유지 [기술:우드혼,…] [타입:풀] [물리|특수] [HP≤1/2] — 기술 · 타입 · 분류를 안 쓰면 모든 공격 기술 */
      case '수세유지': {
        const hi = words.findIndex(w => /^HP\s*[≤<=]+\s*\d+\/\d+$/.test(w));
        const hp = hi >= 0 ? words.splice(hi, 1)[0].replace(/^HP\s*[≤<=]+\s*/, '') : '';
        const mi = words.findIndex(w => /^기술[:：]/.test(w));
        const mv =
          mi >= 0
            ? words
                .splice(mi, 1)[0]
                .replace(/^기술[:：]/, '')
                .split(/[,·]/)
                .map(x => x.trim())
                .filter(Boolean)
            : [];
        const ty = types();
        const cat = has('물리') ? '물리' : has('특수') ? '특수' : '';
        const cx = {};
        for (let i = words.length - 1; i >= 0; i--) if (SPC_RE.test(words[i]) && condTok(words[i], cx)) words.splice(i, 1);
        const rest = words
          .filter(w => w !== '물리' && w !== '특수')
          .join(' ')
          .trim();
        if (rest && !mv.length)
          mv.push(
            ...rest
              .split(/[,·]/)
              .map(x => x.trim())
              .filter(Boolean)
          );
        return Object.assign({ k: 'sp', sp: 'keepdef', mv, types: ty, cat, hp }, cx);
      }
      /* 11-23 18시 망령 「데이터가 해석된 상대에게 「스타브레이커」를 내보낼 때 「특공」을 가장 높은 종족치와 같은 랭크로」: 기술최고 특공 [기술:스타브레이커,…] [조건 낱말] — 늘 켜진 줄. 그 기술을 낼 때마다(대상마다 조건을 보고) 그 계산에서만 종족치를 가장 높은 종족치 랭크로 (기술사용 … 최고:X 의 늘 켜진 꼴 · 웹툴 공격 창 topShadow) */
      case '기술최고': {
        const mi = words.findIndex(w => /^기술[:：]/.test(w));
        const mv =
          mi >= 0
            ? words
                .splice(mi, 1)[0]
                .replace(/^기술[:：]/, '')
                .replace(/[「」]/g, '')
                .split(/[,·]/)
                .map(x => x.trim())
                .filter(Boolean)
            : [];
        const cx = {};
        for (let i = words.length - 1; i >= 0; i--) if (condTok(words[i], cx)) words.splice(i, 1);
        const st = [];
        for (const w of words)
          for (const x of w.split(/[,·\/]/)) {
            const k = KO_STAT[x.trim()];
            if (k && !st.includes(k)) st.push(k);
          }
        if (!st.length) return { k: '?', raw: line };
        return Object.assign({ k: 'sp', sp: 'topmv', stats: st, mv }, cx);
      }
      /* 11-23 22:38 망령 「(차지 생략 같은 구문 낱말은) 추가해야지」: 차지생략 [기술:X,Y] [이번턴] — 그 포켓몬이 그 기술(없으면 모든 기술)의 「차지」를 건너뛰고 바로 내보낸다. 이번턴이 없으면 필드를 떠날 때까지 (웹툴 지시 실행 · 공격 창이 m.noCharge 를 본다) */
      /* 11-23 22:38: 소지품소모 [이름] — 자신의 그 소지품(없으면 주 소지품)을 다 써서 없앤다 (「소지품 : X」을 소모하여 …). 지니고 있을 때만 하려면 앞줄에 「조건 소지품:X」 */
      case '소지품소모': {
        const tgt = tgtOf(words);
        const nm = words
          .join(' ')
          .replace(/[「」]/g, '')
          .replace(/^소지품\s*[:：]\s*/, '')
          .trim();
        return Object.assign({ k: 'itemuse', name: nm }, tgt && tgt !== 'self' ? { tgt } : {});
      }
      case '차지생략': {
        const mi = words.findIndex(w => /^기술[:：]/.test(w));
        const mv =
          mi >= 0
            ? words
                .splice(mi, 1)[0]
                .replace(/^기술[:：]/, '')
                .replace(/[「」]/g, '')
                .split(/[,·]/)
                .map(x => x.trim())
                .filter(Boolean)
            : [];
        const turn = words.includes('이번턴') ? 1 : 0;
        const rest = words.filter(w => w !== '이번턴' && w !== '자신');
        if (rest.length) return { k: '?', raw: line };
        return { k: 'nocharge', mv, turn };
      }
      case '임의교대': {
        const t = tgtOf(words);
        return t && t !== 'self' ? { k: 'freeswitch', tgt: t } : { k: 'freeswitch' };
      } /* 11-23 「임의교대 아군1체」 = 고른 아군이 임의 교대 (루드라의 마도서) */
      /* 11-09 감우 54-F: 에리어이동 [자신|아군1체|대상] · 폼체인지 [폼 이름] · 이계 이름 [N턴] (필드 · 스타디움 · 이계 전개 — 그 포켓몬 · 트레이너의 「필드 전개」 칸에서 이름으로 찾는다) */
      case '에리어이동':
      case '에리어교대':
        return { k: 'areamove', tgt: tgtOf(words) || 'self' };
      case '폼체인지': {
        const tgt = tgtOf(words) || 'self';
        const nm = words
          .join(' ')
          .replace(/[「」『』]/g, '')
          .trim();
        return { k: 'form', tgt, name: nm };
      }
      /* 12-06 부활 [빈사아군1체] [1/2|가득] — 「회생의기도」 레디메이드 */
      case '부활': {
        const fr = words.find(w => /^\d+\/\d+$/.test(w));
        return { k: 'revive', tgt: 'deadally', v: words.includes('가득') ? 'full' : fr || '1/2' };
      }
      case '이계':
      case '필드전개':
      case '스타디움': {
        const tl = turns();
        const nm = stageName(words.join(' '));
        if (!nm) return { k: '?', raw: line, why: '전개할 이름' };
        return { k: 'stage', name: nm, turns: tl != null ? tl : 0 };
      }
      /* 11-08 망령 「돌던지기가 물 타입에 명중하면 대상을 강제 교대」: 강제교대 [대상 · 상대1체 · 상대전체 …] — 배턴터치 없이, 벤치에서 무작위 1마리 (흡반 · 뿌리박기 · 교대무시는 웹툴이 막는다) */
      case '강제교대': {
        const tgt = tgtOf(words) || 'enemy1';
        return { k: 'forceswitch', tgt };
      }
      case '자세': {
        /* 11-23 10:41 망령 「①【등장】/「비단벌레의자세」가 된다 — 이거는?」: 자세 X [대상] = 지금 자세를 X 로 (조건 낱말 「자세:X」가 보는 값 · 「자세 해제」 = 푼다) */ const tg0 =
          tgtOf(words);
        const nm0 = words
          .join('')
          .replace(/[「」]/g, '')
          .trim();
        if (!nm0) return { k: '?', raw: line };
        const op = { k: 'stance', name: /^(해제|없음|-)$/.test(nm0) ? '' : nm0 };
        if (tg0 && tg0 !== 'self') op.tgt = tg0;
        return op;
      }
      case '초읽기': {
        const n = +((words.join(' ').match(/\d+/) || [])[0] || 1);
        return { k: 'countdown', n: Math.max(1, n) };
      } /* 11-05 망령 「초읽기」 */
      case '기술사용': {
        const ti = words.findIndex(w => /^최고[:：]/.test(w));
        let top = [];
        if (ti >= 0) {
          top = words
            .splice(ti, 1)[0]
            .replace(/^최고[:：]/, '')
            .split(/[,·\/]/)
            .map(x => KO_STAT[x.trim()] || '')
            .filter(Boolean);
        }
        const utg = tgtOf(words);
        /* 11-23 망령 (은 『암부닌의 지원』 「「프라이드 : A」인 아군이 「독침」에 의한 추가 공격」): 「기술사용 독침 아군1체 대상프라이드:A」 = 고른 아군이 그 기술을 내보낸다 */ const mv =
          words
            .join(' ')
            .replace(/[「」]/g, '')
            .trim();
        if (!mv) return { k: '?', raw: line };
        const op = { k: 'usemove', mv };
        if (utg && utg !== 'self') op.tgt = utg;
        if (top.length) op.top = top;
        return op;
      } /* 11-03 망령: 「이때, 「공격」을 가장 높은 종족치와 같은 랭크로」 = 그 기술 한 번만 → 최고:공격 */
      case '종족치': {
        /* 시트 종족치: 종족치 방어,특방 +1 · 종족치 스피드 최대 — 제작기가 시트 종족치 · 실수치에 넣는다 (배틀 중엔 바꾸지 않는다) */ const all =
          words.join(' ');
        const mx = /최대/.test(all);
        const tp = /최고/.test(all);
        const mm = all.match(/(^|\s)([+\-]?\d+)/);
        const nn = mm ? +mm[2] : 1;
        const st = [];
        for (const w of words)
          for (const s of w.split(/[,\/·]/)) {
            const t = s.trim().toUpperCase() === 'HP' ? 'HP' : s.trim();
            if (['HP', '공격', '방어', '특공', '특방', '스피드'].includes(t) && !st.includes(t)) st.push(t);
          }
        if (!st.length || (!mx && !tp && !nn)) return { k: '?', raw: line };
        if (tp) return { k: 'baseup', stats: st, n: 0, max: 0, top: 1 };
        return { k: 'baseup', stats: st, n: mx ? 0 : nn, max: mx ? 1 : 0 };
      }
      /* 11-02 망령 「실수치 변경 매크로」: 시트형(제작기 시트 실수치에 더함) · 배틀형(배틀 중 실수치 · 교대하면 원래대로) */
      case '실수치': {
        const st = [];
        for (const w of words)
          for (const x of w.split(/[,\/·]/)) {
            const t = x.trim().toUpperCase() === 'HP' ? 'HP' : x.trim();
            if (['HP', '공격', '방어', '특공', '특방', '스피드'].includes(t) && !st.includes(t)) st.push(t);
          }
        const cpm = words.join(' ').match(/=\s*(공격|방어|특공|특방|스피드)/);
        if (cpm) {
          const st2 = st.filter(x => x !== 'HP' && x !== cpm[1]);
          if (!st2.length) return { k: '?', raw: line };
          return { k: 'statadd', stats: st2, copy: cpm[1] };
        }
        const mm = words.join(' ').match(/(^|\s)([+\-]\d+)/);
        if (!st.length || !mm) return { k: '?', raw: line };
        return { k: 'statadd', stats: st, n: +mm[2] };
      }
      case '종족치변경': {
        /* 11-10 배틀 중 종족치: 종족치변경 [대상] 공격+1 방어-1 특공=A 스피드=150 복사:상대최고 [N턴|이번턴] — 해제 · 교대 · 지속 끝에 원래대로 · 조건 토큰 + 「동안」 = 조건이 맞는 동안만 */ const W =
          pullWhile(words);
        const tgt = tgtOf(words) || 'self';
        let tl = turns();
        if (has('이번턴')) tl = 1;
        has('있는한');
        const op = { k: 'basechg', tgt, ch: [], turns: tl || 0 };
        for (const w0 of words) {
          let q;
          if ((q = w0.match(/^(HP|공격|방어|특공|특방|스피드)([+\-])(\d+)(?:랭크)?$/i)))
            op.ch.push({ s: brSt(q[1]), m: 'add', n: (q[2] === '-' ? -1 : 1) * +q[3] });
          else if ((q = w0.match(/^(HP|공격|방어|특공|특방|스피드)=(\d+)$/i))) op.ch.push({ s: brSt(q[1]), m: 'val', n: +q[2] });
          else if ((q = w0.match(/^(HP|공격|방어|특공|특방|스피드)=(.+)$/i)) && rkIdx(q[2]) != null)
            op.ch.push({ s: brSt(q[1]), m: 'rank', v: rkIdx(q[2]) });
          else if (/^(?:복사[:：]?)?상대최고(?:복사)?$/.test(w0)) op.copy = 'foeTop';
          else
            return {
              k: '?',
              raw: line,
              why: '모르는 낱말 「' + w0 + '」 — 종족치변경 공격+1 · 방어-1 · 특공=A · 스피드=150 · 복사:상대최고 (+ N턴 · 이번턴)'
            };
        }
        if (!op.ch.length && !op.copy) return { k: '?', raw: line, why: '종족치변경 공격+1 · 방어=A · 스피드=150 · 복사:상대최고 (+ N턴 · 이번턴)' };
        if (W.whl) {
          op.whl = 1;
          op.wc = W.c;
        }
        return op;
      }
      case '실수치변경': {
        const tg = tgtOf(words);
        const st = [];
        for (const w of words)
          for (const x of w.split(/[,\/·]/)) {
            const t = x.trim();
            if (['공격', '방어', '특공', '특방', '스피드'].includes(t) && !st.includes(t)) st.push(t);
          }
        const all = words.join(' ');
        let mode = '',
          n = 0,
          m,
          from = '';
        if ((m = all.match(/=\s*(공격|방어|특공|특방|스피드)/))) {
          mode = 'copy';
          from = m[1];
          const k = st.indexOf(from);
          if (k >= 0) st.splice(k, 1);
        } else if ((m = all.match(/(^|\s)=\s*(\d+)/))) {
          mode = 'set';
          n = +m[2];
        } else if ((m = all.match(/(^|\s)([+\-]\d+)/))) {
          mode = 'add';
          n = +m[2];
        } else if ((m = all.match(/[×x*]\s*(\d+(?:\.\d+)?)/))) {
          mode = 'mul';
          n = +m[1];
        } else if (/교환/.test(all)) mode = 'swap';
        else if (/평균/.test(all)) mode = 'avg';
        else if (/맞바꿈|서로/.test(all)) mode = 'flip';
        if (!st.length || !mode || (mode === 'flip' && st.length !== 2)) return { k: '?', raw: line };
        return Object.assign(
          { k: 'statset', stats: st, mode, n, tgt: tg || (mode === 'swap' || mode === 'avg' ? 'enemy1' : 'self') },
          from ? { from } : {}
        );
      }
      case '상태수정':
      case '상태사양': {
        const st = stEn(takeState(words));
        const f = words.map(w => w.match(/^(\d+)\s*\/\s*(\d+)$/)).find(Boolean);
        if (!st || !f) return { k: '?', raw: line };
        return { k: 'stmod', st, n: +f[1], d: +f[2] };
      }
      default:
        return { k: '?', raw: line };
    }
  }
  /* 여러 줄 구문: 「선택:」 뒤의 「- 라벨 → 구문; 구문」 줄들은 선택지 */
  /* 「선택:」 은 하나만, 「선택 여럿:」(복수 선택: · 다중 선택:) 은 여러 개를 고를 수 있다 */
  /* 12-05 (대서고 미궁 『일렁이는 마력』 「셋 중 하나를 추가」): 「무작위 선택:」 · 「선택(무작위):」 = 묻지 않고 선택지 하나를 무작위로 */
  const CHO = /^(선택|(복수|다중)\s*선택|선택\s*\(?(여럿|복수|다중)\)?|무작위\s*선택|선택\s*\(?무작위\)?)[:：]?$/,
    CHM = /복수|다중|여럿/,
    CHR = /무작위/;
  function parse(text) {
    const ops = [];
    const errs = [];
    let choice = null;
    /* 「;」 는 줄바꿈과 같지만, 선택지 줄(「- 라벨 → …」) 안의 「;」 는 그 선택지의 명령 구분으로 남긴다 */
    /* 10-23 망령: 「선택」 다음 줄이 「-」 없이 바로 구문이면(캐스터: 선택 / 랭크 아군1체 특공+1 / 랭크 아군1체 특방+1) 그 줄 하나하나가 선택지 — 빈 줄에서 끝 */
    const lines = [];
    let inChoice = false,
      bare = null;
    for (const row of String(text || '').split('\n')) {
      const t = row.trim();
      if (CHO.test(t)) {
        inChoice = true;
        bare = null;
        lines.push(t);
        continue;
      }
      if (inChoice && /^[-·•]/.test(t)) {
        if (bare == null) bare = false;
        lines.push(t);
        continue;
      }
      if (inChoice && t && bare !== false) {
        bare = true;
        lines.push('- ' + t + ' → ' + t);
        continue;
      }
      inChoice = false;
      bare = null;
      for (const part of row.split(';')) {
        const pt = part.trim();
        if (CHO.test(pt)) inChoice = true;
        lines.push(part);
      }
    }
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (CHO.test(line)) {
        choice = { k: 'choice', opts: [] };
        if (CHM.test(line)) choice.multi = 1;
        if (CHR.test(line)) choice.rnd = 1;
        ops.push(choice);
        continue;
      }
      if (choice && /^[-·•]/.test(line)) {
        const t = line.replace(/^[-·•]\s*/, '');
        const ai = t.search(/→|->/);
        const label = (ai < 0 ? t : t.slice(0, ai)).trim();
        const body = ai < 0 ? '' : t.slice(ai).replace(/^(→|->)/, '');
        const sub = [];
        for (const seg of body.split(/[;；]\s*|[,，]\s*(?=[가-힣]+\s)/)) {
          const op = parseLine(seg);
          if (op && op.k !== '?') sub.push(op);
          else if (op) errs.push(op.raw);
        }
        choice.opts.push({ label, ops: sub });
        continue;
      }
      choice = null;
      const op = parseLine(line);
      if (!op) continue;
      if (op.k === '?') errs.push(op.raw + (op.why ? ' — ' + op.why : ''));
      else ops.push(op);
    }
    {
      /* 257c: 상태 줄의 조건 낱말 */ const strip = o => {
        if (o && o._cond) {
          delete o._cond;
          delete o._cw;
        }
      };
      for (let i = ops.length - 1; i >= 0; i--) {
        const o = ops[i];
        if (o && o.k === 'choice') {
          for (const c of o.opts || []) for (const s of c.ops || []) strip(s);
          continue;
        }
        if (!o || !o._cond) continue;
        const C = o._cond,
          cw = o._cw;
        strip(o);
        if (i === ops.length - 1) ops.splice(i, 0, Object.assign({ k: 'cond', c: 'toks' }, C));
        else errs.push(`${cw.join(' ')} — 상태 줄에 붙인 조건 낱말은 읽지 않는다 · 「조건 ${cw.join(' ')}」 줄로 따로 적는다`);
      }
    }
    return { ops, errs };
  }
  function unparse(ops) {
    const L0 = unparse0(ops);
    return L0.map((s, i) => {
      const op = (ops || [])[i] || {};
      if (op.k === 'choice') return s;
      return (
        (op.p ? (op.p % 10 === 0 ? op.p / 10 + '할 ' : op.p + '% ') : op.pl ? op.pl + ' ' : '') +
        s +
        (op.ttype && op.ttype.length ? ' 대상타입:' + op.ttype.map(t => TYPE_KO[t] || t).join(',') : '') +
        (op.tst ? ' 대상상태:' + stKoW(op.tst) : '') +
        (op.each ? ' 각자' : '') +
        (op.tpri ? ' 대상프라이드:' + op.tpri : '') +
        (op.tname && op.tname.length ? ' 대상이름:' + op.tname.map(x => x.replace(/\s/g, '_')).join(',') : '') +
        (op.tdx ? ' 대상해석됨' : '') +
        (op.titem ? ' 대상소지품:' + op.titem.join(',') : '') +
        (op.tabil ? ' 대상특성:' + op.tabil.join(',') : '') +
        (op.tnw ? ' 대상미등장' : '') +
        (op.hold ? ' 있는한' : '')
      );
    });
  }
  function unparse0(ops) {
    const L = [];
    const tg = t => (t && t !== 'self' ? ' ' + (TGT_KO[t] || t).replace(/\s/g, '') : '');
    const ty = ts => (ts && ts.length ? ' 타입:' + ts.map(t => TYPE_KO[t] || t).join(',') : '');
    const tga = t => ' ' + (TGT_KO[t || 'enemy1'] || t).replace(/\s/g, '');
    for (const op of ops || []) {
      switch (op.k) {
        case 'rkswap':
          L.push(
            '랭크교환' +
              (op.pair ? ' 서로' : '') +
              (op.tgt && op.tgt !== (op.pair ? 'enemy1' : 'self') ? tg(op.tgt) : '') +
              ' ' +
              (STAT_KO[op.a] || op.a) +
              (op.b ? (op.pair ? '/' : '↔') + (STAT_KO[op.b] || op.b) : '')
          );
          break;
        case 'syncx':
          L.push('동조확장 ' + SYNCX_KO[op.by] + (op.tgt && op.tgt !== 'self' ? tg(op.tgt) : '') + condStr(op));
          break;
        case 'rkx':
          L.push(
            '랭크전환' +
              (op.tgt && op.tgt !== 'self' ? tg(op.tgt) : '') +
              ' ' +
              (STAT_KO[op.a] || op.a) +
              (op.sw ? '↔' : '→') +
              (STAT_KO[op.b] || op.b) +
              (op.dir === 'up' ? ' 상승' : op.dir === 'down' ? ' 감소' : '')
          );
          break;
        case 'rank':
        case 'mult':
          L.push(
            (op.k === 'rank' ? '랭크' : '배율') +
              tg(op.tgt) +
              ' ' +
              [
                ...Object.entries(op.stats || {}).map(([k, v]) => STAT_KO[k] + (op.k === 'rank' ? (v > 0 ? '+' : '') + v : '×' + v)),
                ...(op.rnd
                  ? ['무작위' + (op.rnd.n > 1 ? op.rnd.n + '개' : '') + (op.k === 'rank' ? (op.rnd.v > 0 ? '+' : '') + op.rnd.v : '×' + op.rnd.v)]
                  : []),
                ...(op.picks || []).map(p => (p.lo ? '최저' : '최고') + (op.k === 'rank' ? (p.v > 0 ? '+' : '') + p.v : '×' + p.v)),
                ...((op.picks || []).some(p => p.spd != null)
                  ? ['스피드면' + (op.k === 'rank' ? (op.picks[0].spd > 0 ? '+' : '') + op.picks[0].spd : '×' + op.picks[0].spd)]
                  : []),
                ...(op.from === 'front' ? ['기준:정면'] : [])
              ].join(' ') +
              (op.rnd && op.rnd.pool === '7' ? ' 명중회피포함' : '') +
              (op.k === 'mult' ? condStr(op) : '') +
              (op.temp ? ' 임시' : '') +
              (op.forced ? ' 강제' : '')
          );
          break;
        case 'reset':
          L.push(
            '초기화 ' +
              ({ rank: '랭크', mult: '배율' }[op.what] || '전부') +
              tg(op.tgt) +
              ((op.only || []).length ? ' ' + op.only.map(k => STAT_KO[k] || k).join(' ') : '') +
              (op.up > 0 ? ' 상승' : op.up < 0 ? ' 저하' : '')
          );
          break;
        case 'boost':
        case 'guard':
        case 'eva': {
          let s = (op.k === 'boost' ? '위력' : op.k === 'eva' ? '회피' : '완화') + ' ×' + op.v + tg(op.tgt) + ty(op.types);
          if (op.cat === 'physical') s += ' 물리';
          if (op.cat === 'special') s += ' 특수';
          if (op.cat === 'status') s += ' 변화기';
          if (op.fm) s += ' 기술자체';
          if (op.uniq) s += ' 유일' + (op.uniq === 1 ? '' : ':' + op.uniq);
          if (op.eff === 'super') s += ' 굉장';
          if (op.eff === 'weak') s += ' 별로';
          if (op.eff === 'normal') s += ' 보통';
          if (op.rng === 'single') s += ' 단일';
          if (op.rng === 'multi') s += ' 전체기';
          if (op.sb === 'stab') s += ' 자속';
          if (op.sb === 'nonstab') s += ' 비자속';
          if (op.tg && op.tg.length) s += ' 태그:' + op.tg.join(',');
          if (op.pmin) s += ' 위력≥' + op.pmin;
          if (op.pmax) s += ' 위력≤' + op.pmax;
          if (op.ro && op.ro.length) s += ' 역할:' + op.ro.join(',');
          if (op.st === 'def') s += ' 수세';
          if (op.st === 'off') s += ' 공세';
          if (op.cg) s += ' 급소방호' + op.cg;
          if (op.cr) s += ' 급소+' + op.cr;
          if (op.cx === 'sure') s += ' 확정급소';
          if (op.bc) s += ' 분류최대';
          if (op.as) s += ' 계산:' + (STAT_KO[op.as] || op.as);
          if (op.das) s += ' 상대계산:' + (STAT_KO[op.das] || op.das);
          if (op.pb) s += ' 방어해제';
          else if (op.sh) s += ' 필중화';
          if (op.pp) s += ' 방어관통';
          if (+op.ppv > 0) s += ' 관통×' + (op.ppv === 0.25 ? '1/4' : op.ppv === 0.5 ? '1/2' : Math.abs(op.ppv - 1 / 3) < 1e-6 ? '1/3' : op.ppv);
          if (op.np) s += ' 관통무시';
          if (op.es) s += ' 상성×' + (op.es === 0.5 ? '1/2' : op.es === 0.25 ? '1/4' : op.es);
          if (op.cx === 'none') s += ' 급소없음';
          if (op.ed) s += ' 견딤';
          if (op.offst) s += ' 발동후해제:' + stKoW(op.offst);
          if (op.df) s += +op.df === 2 ? ' 미룸 항상' : ' 미룸';
          if (op.hf) s += ' HP가득';
          if (op.eg) s += ' 알그룹:' + op.eg;
          s += condStr(op);
          if (op.acc && +op.acc !== 1) s += ' 명중×' + op.acc;
          if (op.pset) s += ' =' + op.pset;
          if (op.uses > 0) s += ' ' + op.uses + '회';
          if (op.turn) s += ' 이번턴';
          if (op.tl > 0) s += ' ' + op.tl + '턴';
          if (op.remove) s += ' 해제';
          L.push(s);
          break;
        }
        case 'state':
          if (op.whl) L.push('상태 ' + stKoW(op.state) + tga(op.tgt) + condStr(op.wc || {}) + ' 동안');
          else L.push('상태 ' + stKoW(op.state) + tga(op.tgt) + (op.count > 0 ? ' ' + op.count + '턴' : '') + (op.forced ? ' 강제' : ''));
          break;
        case 'statefx':
          L.push('상태확률 ' + stKoW(op.state) + ' ' + op.chance + '%' + tga(op.tgt) + (op.pick === 'one' ? ' 1체' : ''));
          break;
        case 'cure':
          L.push(
            '치유' +
              tg(op.tgt) +
              ' ' +
              (op.states === 'negative' ? '이상' : op.states.map(stKoW).join(',')) +
              (op.chance && op.chance < 100 ? ' ' + op.chance + '%' : '')
          );
          break;
        case 'heal':
          L.push('회복 ' + (op.value === 'full' ? '전부' : op.value) + tg(op.tgt) + (op.ytype ? ty([op.ytype]) : ''));
          break;
        case 'dmg':
          L.push(
            '피해 ' +
              op.value +
              tga(op.tgt) +
              (op.basis === 'cur'
                ? ' 현재'
                : op.basis === 'last'
                  ? ' 직전'
                  : op.basis === 'taken'
                    ? ' 받은'
                    : op.basis === 'type'
                      ? ty(op.atypes && op.atypes.length ? op.atypes : [op.atype])
                      : '') +
              (op.xtype ? ' 제외:' + (TYPE_KO[op.xtype] || op.xtype) : '') +
              (op.otype ? ' 대상타입:' + (TYPE_KO[op.otype] || op.otype) : '') +
              (op.odf ? ' 대상수세' : '') +
              (op.oat ? ' 대상공세' : '') +
              (op.st ? ' 상태:' + stKo(op.st) : '') +
              (op.nofaint ? ' 빈사없음' : '') +
              (op.cost ? ' 소비' : '') +
              (op.drain ? ' 드레인' : '')
          );
          break;
        case 'weather':
          L.push(op.w ? '날씨 ' + (op.w === 'random' ? '무작위' : op.w) + ' ' + (op.off ? '0' : op.count >= 1000 ? '계속' : op.count) : '날씨 해제');
          break;
        case 'terrain':
          L.push((op.room ? '룸 ' : '필드 ') + (op.t ? op.t + ' ' + (op.off ? '0' : op.count >= 1000 ? '계속' : op.count) : '해제'));
          break;
        case 'etc':
          L.push('필드상태 ' + (op.e ? op.e + ' ' + (op.off ? '0' : op.count >= 1000 ? '계속' : op.count) : '해제'));
          break;
        case 'clearobj':
          L.push(
            '철거 ' +
              (op.side === 'enemy' ? '상대 ' : op.side === 'both' ? '양쪽 ' : '아군 ') +
              (op.what === 'name' ? '이름:' + (op.names || []).join(',') : { hazard: '설치기', wall: '장벽', all: '전부' }[op.what || 'hazard'])
          );
          break;
        case 'object':
          L.push(
            '설치기 ' +
              (op.side === 'enemy' ? '상대 ' : '아군 ') +
              op.o +
              (op.count && op.count !== 5 ? ' ' + (op.count >= 1000 ? '계속' : op.count) : '')
          );
          break;
        case 'type':
          L.push(
            '타입' +
              tg(op.tgt) +
              ' ' +
              { add: '추가', set: '변경', reset: '원래', remove: '제거' }[op.mode] +
              (op.mode === 'reset' ? '' : ' ' + (op.types || []).map(t => TYPE_KO[t] || t).join(',')) +
              (op.turns > 0 ? ' ' + op.turns + '턴' : '')
          );
          break;
        case 'traitfire':
          L.push('특성발동 ' + op.tn + tg(op.tgt));
          break;
        case 'trait':
          L.push(
            '특성' +
              tga(op.tgt) +
              ' ' +
              (op.mode === 'reset' ? '원래' : '변경 ' + op.tn) +
              (op.turns > 0 ? ' ' + op.turns + '턴' : '') +
              (op.whl ? condStr(op.wc || {}) + ' 동안' : '')
          );
          break;
        case 'potoff':
          L.push('포텐셜무효' + (op.whl ? condStr(op.wc || {}) + ' 동안' : ''));
          break;
        case 'abswap':
          L.push('특성교환' + tga(op.tgt));
          break;
        case 'abcopy':
          L.push('특성복사' + tga(op.tgt));
          break;
        case 'item':
          L.push(
            '소지품' +
              { rob: '파괴약탈', break: '파괴', breakall: '모두파괴', steal: '강탈', give: '주기', swap: '교환', set: '지정', add: '추가' }[op.mode] +
              tga(op.tgt) +
              (op.mode === 'set' || op.mode === 'add' ? ' ' + (op.name || '') : '')
          );
          break;
        case 'future':
          L.push(
            '예고 ' +
              stKoW(op.state) +
              (op.mv && op.mv !== stKo(op.state) ? ' 기술 ' + op.mv : '') +
              (op.pow ? ' 위력 ' + op.pow : '') +
              tga(op.tgt || 'enemy1')
          );
          break;
        case 'transform':
          L.push(op.mode === 'reset' ? '변신 해제' : '변신' + tga(op.tgt || 'enemy1') + (op.keepImg ? ' 그림유지' : ''));
          break;
        case 'noind':
          if (op.kind === 'freesw') {
            L.push('반드시 교대' + tg(op.tgt) + (op.turns > 0 ? ' ' + op.turns + '턴' : '') + (op.mode === 'off' ? ' 해제' : ''));
            break;
          }
          if (op.kind === 'switch') {
            L.push('교대무시' + tg(op.tgt) + (op.turns > 0 ? ' ' + op.turns + '턴' : '') + (op.mode === 'off' ? ' 해제' : ''));
            break;
          }
          L.push(
            '비례무시' +
              tg(op.tgt) +
              {
                '': '',
                noko: ' 빈사',
                hazard: ' 설치기',
                hazdmg: ' 설치기피해',
                recoil: ' 반동',
                recoilko: ' 반동빈사',
                burn: ' 화상',
                poison: ' 독',
                half: ' 반감'
              }[op.kind || ''] +
              (op.heal ? ' 회복' : '') +
              ty(op.types) +
              (op.tg && op.tg.length ? ' 태그:' + op.tg.join(',') : '') +
              condStr(op) +
              pmS(op) +
              (op.uses > 0 ? ' ' + op.uses + '회' : '') +
              (op.turns > 0 ? ' ' + op.turns + '턴' : '') +
              (op.mode === 'off' ? ' 해제' : '')
          );
          break;
        case 'prio':
          L.push(
            '우선도 ' +
              (op.mode === 'set' ? '=' : op.v > 0 ? '+' : '') +
              op.v +
              tg(op.tgt) +
              (op.type ? ty([op.type]) : '') +
              (op.cat && op.cat !== 'all' ? ' ' + op.cat : '') +
              (op.tag ? ' 태그:' + op.tag : '') +
              condStr(op) +
              pmS(op) +
              (op.dur === 'turn' ? ' 이번턴' : '') +
              (op.mode === 'off' ? ' 해제' : '')
          );
          break;
        case 'immune':
          L.push(
            '면역' +
              tg(op.tgt) +
              ' ' +
              (op.states || []).map(s => (s === 'abnormal' ? '이상' : s === 'volatile' ? '변화' : stKoW(s))).join(',') +
              (op.byfoe ? ' 상대에의해' : '') +
              condStr(op) +
              (op.turns > 0 ? ' ' + op.turns + '턴' : '') +
              (op.mode === 'off' ? ' 해제' : '')
          );
          break;
        case 'nodrop':
          L.push(
            '감소무시' +
              tg(op.tgt) +
              (op.st ? ' ' + STAT_KO[op.st] : '') +
              (op.mod ? ' 저하' : '') +
              (op.ncs ? ' 상태:' + stKoW(op.ncs) : '') +
              (op.ndg ? ' 변장중' : '') +
              (op.nft && op.nft.length ? ' 상대타입:' + op.nft.map(t => TYPE_KO[t] || t).join(',') : '') +
              (op.turns > 0 ? ' ' + op.turns + '턴' : '') +
              (op.mode === 'off' ? ' 해제' : '')
          );
          break;
        case 'ignoreup':
          L.push(
            '강화무시 ' +
              (op.dir === 'both' ? '양방향' : op.dir === 'recv' ? '받음' : '공격시') +
              ' ' +
              (op.scope === 'both' || !op.scope
                ? '양쪽'
                : String(op.scope)
                    .split(',')
                    .map(x => SCOPE_KO[x] || x)
                    .join(' ')) +
              (op.all ? ' 모두' : op.dn ? ' 감소' : '') +
              iuLv(op.lv) +
              (op.ro && op.ro.length ? ' 역할:' + op.ro.join(',') : '') +
              ty(op.types) +
              (op.tg && op.tg.length ? ' 태그:' + op.tg.join(',') : '') +
              condStr(op) +
              pmS(op) +
              (op.on ? '' : ' 해제')
          );
          break;
        case 'float':
          L.push('하늘위' + tg(op.tgt) + (op.turns > 0 ? ' ' + op.turns + '턴' : '') + (op.mode === 'off' ? ' 해제' : ''));
          break;
        case 'noconsec':
          L.push('연속무시' + ((op.mv || []).length ? ' 기술:' + op.mv.join(',') : '') + (op.ally ? ' 아군' : ''));
          break;
        case 'stock':
          L.push(
            '비축' +
              (op.mode === 'swallow' ? ' 꿀꺽' : op.mode === 'clear' ? ' 소모' : ' ' + (+op.v > 0 ? '+' : '') + (+op.v || 0)) +
              (op.tgt && op.tgt !== 'self' ? tg(op.tgt) : '') +
              (op.fail ? ' 실패' : '') +
              (op.rk ? ' 랭크' : '')
          );
          break;
        case 'role':
          L.push('역할 ' + { add: '추가', remove: '제거', clear: '초기화' }[op.mode] + ' ' + (op.roles || []).join(','));
          break;
        case 'pursuit':
          L.push('추격' + (op.immune ? ' 무시' + tg(op.tgt) : '') + (op.on ? '' : ' 해제') + (op.hide ? ' 숨김' : ''));
          break;
        case 'fxoff':
          L.push(
            '효과해제' + tg(op.tgt) + (op.name ? ' 이름:' + op.name : ' ' + ({ pot: '포텐셜', trait: '특성', item: '소지품' }[op.what] || '전부'))
          );
          break;
        case 'resetstates':
          L.push('상태초기화' + tg(op.tgt) + (op.group === 'negative' ? ' 전부' : ''));
          break;
        case 'confirm':
          L.push('확인 "' + op.q + '"');
          break;
        case 'spend':
          L.push('소모 ' + ({ order: '4식', command: '지령', any: '4식지령' }[op.what] || '4식') + (op.n > 1 ? ' ' + op.n : ''));
          break;
        case 'msel':
          L.push('기술지정 ' + (op.who === 'ally' ? '아군' : '상대'));
          break;
        case 'tsel':
          L.push('대상지정 ' + ({ enemy1: '상대1체', ally1: '아군1체', ally1s: '자신포함아군1체', any1: '아무나1체' }[op.tgt] || '상대1체'));
          break;
        case 'none':
          L.push('없음');
          break;
        case 'timeuq':
          L.push('타임사용');
          break;
        case 'timedecl':
          L.push('타임선언' + (op.mv ? ' 기술' : '') + (op.sw ? ' 교대' : ''));
          break;
        case 'sk':
          L.push('은열쇠 ' + (op.fx || ''));
          break;
        case 'cond':
          L.push(
            '조건 ' +
              (op.c === 'on_hit'
                ? '명중' + (hitDesc(op) ? ' ' + hitDesc(op) : '')
                : op.c === 'ally_fainted'
                  ? '아군빈사'
                  : op.c === 'self_state'
                    ? '상태:' + stKoW(op.st)
                    : op.c === 'foe_type'
                      ? '적진타입 ' + (op.types || []).map(t => TYPE_KO[t] || t).join(',')
                      : op.c === 'hazard'
                        ? (op.foe ? '적진설치기:' : '설치기:') + (op.v || []).join(',')
                        : op.c === 'self_type'
                          ? '타입:' + (op.types || []).map(t => TYPE_KO[t] || t).join(',')
                          : /^(ally|pt_any|pt_all|foe|self)_(type|egg|item)$/.test(op.c)
                            ? { ally: '아군', pt_any: 'PT에', pt_all: 'PT', foe: '적진', self: '' }[op.c.replace(/_(type|egg|item)$/, '')] +
                              (/_type$/.test(op.c)
                                ? '타입:' + (op.types || []).map(t => TYPE_KO[t] || t).join(',')
                                : /_item$/.test(op.c)
                                  ? '소지품:' + (op.items || []).join(',')
                                  : '알그룹:' + (op.eggs || []).join(','))
                            : op.c === 'used_item'
                              ? '소모:' + (op.v || []).join(',')
                              : op.c === 'staged'
                                ? '전개됨'
                                : op.c === 'stage'
                                  ? '이계:' + op.v
                                  : op.c === 'weather'
                                    ? '날씨:' + (op.v || []).join(',')
                                    : op.c === 'base'
                                      ? (op.br || []).map(r => r.raw).join(' ')
                                      : op.c === 'toks'
                                        ? condStr(op).trim()
                                        : 'HP≤' + op.frac)
          );
          break;
        case 'stcount':
          L.push(
            '상태턴' +
              tg(op.tgt) +
              ' ' +
              (op.st === 'all' ? '전부' : op.st === 'neg' ? '부정' : stKoW(op.st)) +
              ' ' +
              (op.mode === 'set' ? '=' : op.v >= 0 ? '+' : '') +
              op.v
          );
          break;
        case 'choice':
          L.push(
            (op.rnd ? '무작위 선택:' : op.multi ? '선택 여럿:' : '선택:') +
              '\n' +
              op.opts.map(o => '- ' + o.label + ' → ' + unparse(o.ops).join('; ')).join('\n')
          );
          break;
        case 'chance':
          L.push(
            op.mode === 'off'
              ? '확률 해제' + tg(op.tgt)
              : '확률 ' +
                  (op.sure ? '반드시' : (op.v > 0 ? '+' : '') + op.v + '%') +
                  tg(op.tgt) +
                  (op.uses > 0 ? ' ' + op.uses + '회' : '') +
                  (op.turns > 0 ? ' ' + op.turns + '턴' : '')
          );
          break;
        case 'xact':
          L.push('추가행동 ' + [op.mv, op.ty ? '타입:' + op.ty : '', op.cat ? op.cat + '기' : ''].filter(Boolean).join(' '));
          break;
        case 'next':
          L.push(
            '다음기술' +
              tg(op.tgt) +
              (op.sure ? ' 필중' : '') +
              (op.uturn ? ' 유턴' : '') +
              (op.pursuit ? ' 추격' : '') +
              (op.prio ? ' 우선도' + (op.prio > 0 ? '+' : '') + op.prio : '') +
              (op.cr ? ' 급소+' + op.cr : '') +
              (op.cx === 'sure' ? ' 확정급소' : '') +
              (op.pw && +op.pw !== 1 ? ' 위력×' + op.pw : '') +
              (op.pb ? ' 방어해제' : op.pp ? ' 방어관통' : '') +
              (op.bc ? ' 분류최대' : '') +
              (op.hoi ? ' 방호무시' : '') +
              (op.hot ? ' 트레이너방호무시' : '') +
              (op.hoa ? ' 특성방호무시' : '') +
              (op.nmv && op.nmv.length ? ' 기술:' + op.nmv.join(',') : '') +
              (op.nsk ? ' 필중기' : '') +
              (op.non ? ' 대상:' + (Object.keys(KO_TGT).find(k => KO_TGT[k] === op.non) || op.non) : '')
          );
          break;
        case 'raid':
          L.push('레이드' + (op.x ? ' 구간:' + op.x : ''));
          break;
        case 'dex':
          L.push('해석' + (op.tgt ? tg(op.tgt) : '') + (op.force ? ' 강제' : ''));
          break;
        case 'reveal':
          L.push('공개' + (op.tgt ? tg(op.tgt) : '') + (op.asDex ? ' 상대해석' : ''));
          break;
        case 'itemdex':
          L.push('소지품해석' + (op.tgt ? tg(op.tgt) : ''));
          break;
        case 'suprest':
          L.push('보급회복' + (op.tgt ? tg(op.tgt) : '') + (op.one ? ' 하나' : ''));
          break;
        case 'talrest':
          L.push('탈진회복' + (op.tgt ? tg(op.tgt) : '') + (op.one ? ' 하나' : ''));
          break;
        case 'basechg':
          L.push(
            '종족치변경' +
              tg(op.tgt) +
              (op.copy ? ' 복사:상대최고' : '') +
              (op.ch || [])
                .map(c => ' ' + BR_SK[c.s] + (c.m === 'add' ? (c.n > 0 ? '+' : '') + c.n : '=' + (c.m === 'rank' ? RANKL[c.v] : c.n)))
                .join('') +
              (op.turns > 0 ? ' ' + op.turns + '턴' : '') +
              (op.whl ? condStr(op.wc || {}) + ' 동안' : '')
          );
          break;
        case 'baseup':
          L.push('종족치 ' + op.stats.join(',') + ' ' + (op.top ? '최고' : op.max ? '최대' : (op.n > 0 ? '+' : '') + op.n));
          break;
        case 'sp': {
          const T = op.types && op.types.length ? ' 타입:' + op.types.map(t => TYPE_KO[t] || t).join(',') : '',
            G = op.tg && op.tg.length ? ' 태그:' + op.tg.join(',') : '',
            C = op.cat ? ' ' + op.cat : '';
          L.push(
            (
              {
                _x: 0,
                extra: () =>
                  '추가공격' +
                  T +
                  G +
                  C +
                  (+op.pw !== 0.25 ? ' 위력×' + op.pw : '') +
                  (op.sure ? '' : ' 명중판정') +
                  (op.n > 1 ? ' ' + op.n + '번' : ''),
                protect: () => '보호 ' + (op.what || ['trait']).map(w => (w === 'item' ? '소지품' : w === 'type' ? '타입' : '특성')).join(' '),
                nofail: () => '실패무시' + condStr(op),
                nouturn: () => '유턴무효' + condStr(op),
                mold: () => '특성무시' + T + condStr(op) + (op.rng === 'single' ? ' 단일' : op.rng === 'multi' ? ' 전체기' : ''),
                keeptype: () => '타입유지' + T,
                wxdemerit: () => '날씨디메리트무시',
                nodex: () => '해석차단' + (op.item ? ' 소지품' : '') + condStr(op),
                mvtype: () => '기술타입 ' + (op.from ? '타입:' + (TYPE_KO[op.from] || op.from) : op.mv || '전부') + ' ' + (TYPE_KO[op.to] || op.to),
                ext: () => '지속연장 ' + ((op.what || []).join(',') || '날씨') + ' +' + op.n + condStr(op),
                scrappy: () =>
                  '명중확장 ' +
                  (op.types && op.types.length ? TYPE_KO[op.types[0]] || op.types[0] : '전부') +
                  ((op.vs || []).length ? ' ' + op.vs.map(t => TYPE_KO[t] || t).join(',') : '') +
                  (op.float ? ' 하늘위' : ''),
                evade: () =>
                  '회피 ' +
                  (op.pcl || (op.pct % 10 === 0 ? op.pct / 10 + '할' : op.pct + '%')) +
                  T +
                  G +
                  C +
                  ((op.it || []).length ? ' 소지품:' + op.it.join(',') : '') +
                  condStr(Object.assign({}, op, { types: [], tg: [], it: [] })),
                secx: () =>
                  '추가효과 ' +
                  (op.mode === 'sure'
                    ? '반드시'
                    : op.mode === 'set'
                      ? '=' + op.n + '할'
                      : op.mode === 'add'
                        ? '부여 ' + op.n + '할 ' + stKoW(op.state) + (op.cnt ? ' ' + op.cnt + '턴' : '')
                        : op.mode === 'rep'
                          ? '바꾸기 ' + op.n + '할 ' + stKoW(op.state) + (op.cnt ? ' ' + op.cnt + '턴' : '')
                          : '×' + op.v) +
                  T +
                  G +
                  condStr(op) +
                  pmS(op) +
                  (op.rng === 'single' ? ' 단일기' : op.rng === 'multi' ? ' 전체기' : '') +
                  (op.thisTurn ? ' 이번턴' : ''),
                secimm: () => '추가효과면역' + T + G + condStr(op) + pmS(op),
                redirect: () => '끌어오기' + T + G + (op.cat ? ' ' + (op.cat === '변화' ? '변화기' : op.cat) : '') + condStr(op),
                noredirect: () => '끌어오기무시' + T + G + (op.cat ? ' ' + (op.cat === '변화' ? '변화기' : op.cat) : '') + (op.sure ? ' 필중기' : ''),
                bounce: () =>
                  '반사' +
                  (op.cat === '변화' || (!op.cat && !T && !G) ? ' 변화기' : op.cat ? ' ' + op.cat : '') +
                  T +
                  G +
                  ((op.x || []).length ? ' 제외:' + op.x.join(',') : ''),
                keepdef: () =>
                  '수세유지' +
                  ((op.mv || []).length ? ' 기술:' + op.mv.join(',') : '') +
                  T +
                  C +
                  (op.hp ? ' HP≤' + op.hp : '') +
                  (spCond(op) ? ' ' + spCond(op) : ''),
                topmv: () =>
                  '기술최고 ' +
                  (op.stats || []).map(k => STAT_KO[k] || k).join(',') +
                  ((op.mv || []).length ? ' 기술:' + op.mv.join(',') : '') +
                  (spCond(op) ? ' ' + spCond(op) : '')
              }[op.sp] || (() => '# ' + JSON.stringify(op))
            )() +
              (op.tgt && op.tgt !== 'self' ? ' ' + (TGT_KO[op.tgt] || op.tgt).replace(/\s/g, '') : '') +
              (op.thisTurn && op.sp !== 'secx' ? ' 이번턴' : '') +
              (op.once ? ' 1회' : '')
          );
          break;
        }
        case 'itemuse':
          L.push('소지품소모' + (op.name ? ' ' + op.name : '') + tg(op.tgt));
          break;
        case 'nocharge':
          L.push('차지생략' + ((op.mv || []).length ? ' 기술:' + op.mv.join(',') : '') + (op.turn ? ' 이번턴' : ''));
          break;
        case 'freeswitch':
          L.push('임의교대' + (op.tgt && op.tgt !== 'self' ? tg(op.tgt) : ''));
          break;
        case 'areamove':
          L.push('에리어이동' + tg(op.tgt));
          break;
        case 'appoint':
          L.push('임명 ' + op.from + '→' + op.role + ' ' + op.turns + '턴');
          break;
        case 'rolenull':
          L.push('역할무효 ' + op.role + (op.front ? ' 정면만' : ''));
          break;
        case 'form':
          L.push('폼체인지' + tg(op.tgt) + (op.name ? ' ' + op.name : ''));
          break;
        case 'revive':
          L.push('부활 ' + (op.v === 'full' ? '가득' : op.v || '1/2'));
          break;
        case 'stage':
          L.push('이계 ' + op.name + (op.turns > 0 ? ' ' + op.turns + '턴' : ''));
          break;
        case 'forceswitch':
          L.push('강제교대' + tga(op.tgt));
          break;
        case 'countdown':
          L.push('초읽기' + (+op.n > 1 ? ' ' + op.n : ''));
          break;
        case 'stance':
          L.push('자세 ' + (op.name || '해제') + tg(op.tgt));
          break;
        case 'usemove':
          L.push('기술사용 ' + op.mv + tg(op.tgt) + (op.top && op.top.length ? ' 최고:' + op.top.map(k => STAT_KO[k] || k).join(',') : ''));
          break;
        case 'statadd':
          L.push('실수치 ' + op.stats.join(',') + ' ' + (op.copy ? '=' + op.copy : (op.n > 0 ? '+' : '') + op.n));
          break;
        case 'statset':
          L.push(
            '실수치변경 ' +
              op.stats.join(',') +
              ' ' +
              ({
                add: (op.n > 0 ? '+' : '') + op.n,
                set: '=' + op.n,
                mul: '×' + op.n,
                swap: '교환',
                avg: '평균',
                flip: '맞바꿈',
                copy: '=' + (op.from || '')
              }[op.mode] || '') +
              tga(op.tgt || 'self')
          );
          break;
        case 'stmod':
          L.push('상태수정 ' + stKoW(op.st) + ' ' + op.n + '/' + op.d);
          break;
        default:
          L.push('# ' + JSON.stringify(op));
      }
    }
    return L;
  }
  /* 사람이 읽는 설명 (미리보기·로그) */
  function describe(ops) {
    return unparse(ops);
  }
  /* 11-25: 실제로 걸지 않고 그 상태가 될 수 있는지만 본다 (복사본에 setState) — 될 수 없으면 까닭 글, 되면 '' */
  function canState(m, en, self, o) {
    try {
      const c = JSON.parse(JSON.stringify(m || {}));
      const s = self && m && self.id === m.id ? c : self;
      const r = setState(c, en, null, false, s, '', o || null);
      return (c.states || {})[en] ? '' : String(r || '될 수 없다');
    } catch (e) {
      return '';
    }
  }
  /* 11-26 망령 「효과 해석도 차단에 막힘 — 「차단을 무시」라고 적힌 효과만 돌파」: 효과 · 기술 글이 해석 차단을 뚫는다고 적었는가.
    웹툴(도감 · 기술 해석)과 추천기가 이 하나를 같이 쓴다 */
  const DEX_PIERCE_RE = /(?:해석\s*)?차단(?:을|도|조차)?\s*(?:무시|돌파|관통)|강제\s*(?:로|적으로)?\s*(?:데이터\s*)?해석/;
  function dexPierce(text) {
    return DEX_PIERCE_RE.test(String(text || '').replace(/<br\s*\/?>/gi, ' '));
  }
  return {
    FRAC,
    hoReads,
    preCondKnown,
    stageName,
    stageUp,
    dexPierce,
    canState,
    fracUp,
    moldQ,
    potSure,
    asOf,
    dasOf,
    traitMods,
    priRank,
    priSpec,
    priOk,
    effPride,
    priSelfSet,
    srcPriBlock,
    PRI_ORD,
    supTgt,
    noHeal,
    healInv,
    effOver,
    rkRedir,
    rkToAb,
    whileSync,
    cmod,
    prioPcNote,
    noindUse,
    indHalf,
    useBarrier,
    landHit,
    healCut,
    noindHit,
    condTok,
    condStr,
    condAll,
    hasCond,
    pcPass,
    iuList,
    xOk,
    nodropHit,
    hitOk,
    hitDesc,
    syncPairs,
    syncRoles,
    syncXOf,
    stockOf,
    stockRank,
    setStock,
    isCountSt,
    roleFam,
    roleFams,
    ROLE_FAM,
    spOf,
    noBounce,
    noUturnBy,
    spDesc,
    SP_KO,
    reAura,
    effOf,
    rmChance,
    rollP,
    lineChance,
    release,
    nextOf,
    nextAll,
    scopeKo,
    chanceOf,
    setAb,
    resetAb,
    abLeave,
    abReturn,
    stMod,
    untransform,
    FUTURE,
    rm,
    rmAll,
    autoOf,
    bondOf,
    stOnMark,
    run,
    attackMods,
    nullOf,
    dynOk,
    evaMods,
    accMods,
    consume,
    prioOf,
    turnEnd,
    chips,
    remove,
    removeAll,
    removeByName,
    stackCap,
    stackNow,
    timing,
    percentOf,
    percentBase,
    detRoll,
    parse,
    unparse,
    describe,
    noind,
    noindName,
    floating,
    terrainBlock,
    weatherBlock,
    magicRoom,
    itemOff,
    abSync,
    holds,
    useItem,
    immuneHit,
    liveMods,
    modDesc,
    TGT_KO,
    STAT_KO,
    TYPE_KO,
    NEG,
    MCODES,
    headTag,
    ABN,
    stEn,
    stKo
  };
})();
