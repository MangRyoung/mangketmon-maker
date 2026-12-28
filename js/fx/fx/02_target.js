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

