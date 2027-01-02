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

