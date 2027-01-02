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

