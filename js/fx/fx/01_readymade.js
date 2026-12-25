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

