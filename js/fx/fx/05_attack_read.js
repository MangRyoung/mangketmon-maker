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

