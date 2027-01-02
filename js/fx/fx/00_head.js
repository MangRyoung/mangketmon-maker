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

