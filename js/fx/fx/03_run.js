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
