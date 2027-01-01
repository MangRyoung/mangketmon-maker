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
