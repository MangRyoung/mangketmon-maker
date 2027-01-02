/* ---------- 기술 자동화: 기술 DB 효과 글 → 자동 적용 데이터 ----------
   효과 글을 문장마다 읽어서 아는 꼴만 op 로 바꾼다. 모르는 문장(조건부·특수 처리)은 notes 로 남겨 손으로 처리하게 한다.
   · 레디메이드 「기술 : 이름」 이 있으면 그것이 이긴다 (DB 관리에서 손으로 고친 자동화).
   결과 {groups, recoil, drain, notes, src}
    groups: [{n:확률(할, 10=확정), sec:「N할」로 적힌 부가효과(은밀망토·하늘의은총 대상), label, who:'target'|'once', ops, oneOf?:[ops…], when:'hit'|'use'}]
            who='target' 은 맞은 대상마다 굴리고, 'once' 는 기술 한 번에 한 번 (자신·상대 전체 같은 것)
            op.tgt 'target' = 이 기술을 맞은 대상 (적용할 때 실제 포켓몬으로 바꾼다)
    recoil: {frac:'1/3', basis:'dealt'|'max', when:'hit'|'miss'}   drain: '1/2' (가한 대미지 비례 회복) */
'use strict';
window.OM_MOVEAUTO = (() => {
  const FX = () => window.OM_FX;
  const KO_STAT = {
    공격: 'attack',
    방어: 'defense',
    특공: 'specialattack',
    특방: 'specialdefense',
    스피드: 'speed',
    명중: 'accuracy',
    회피: 'evasion',
    C: 'critical',
    급소: 'critical'
  };
  const COND = /(때|라면|경우|이라면|으면|않으면|하면|이성에게|중 무작위|무작위한|에 따라|만큼 오른|비례해)/;
  const TAG_ONLY = /^(「[^」]+」)+\s*기술$/;
  const SILENT =
    /^「필중기」$|^「날씨」가 전개되어 있지 않으면 실패한다$|^「우선도」\s*[+-]\d+$|^「연속 제한[^」]*」$|^기술이 급소에 맞기 쉽다|^「(차지|설치기|다이브)」 기술$|^「연속기\s*:[^」]*」$|^통상기$|^「설치기」$|^「설치기\s*:[^」]*」$|무시하지만 위력이 저하|^대상의 랭크 변화를 무시한다$|^이 피해는 기술 대미지로 취급한다$|^「장벽」의 효과를 무시한다$/; /* 랭크 무시는 공격 창이 굴릴 때 처리 (성스러운칼 · 야금야금) */
  const OBJ = {
    리플렉터: 5,
    빛의장막: 5,
    오로라베일: 5,
    신비의부적: 5,
    흰안개: 5,
    주술: 5,
    검은숲: 5,
    얼음의장벽: 4,
    신기루: 4,
    순풍: 4,
    무지개: 4,
    습원: 4,
    불바다: 4,
    돌격: 4,
    압정뿌리기: 1000,
    압정: 1000,
    독압정: 1000,
    지뢰원: 1000,
    끈적끈적네트: 1000,
    기뢰: 1000,
    트램펄린: 1000,
    스텔스록: 1000,
    불기둥: 1000,
    장미원: 1000,
    가시원: 1000,
    얼음꼬챙이: 1000,
    전기발판: 1000,
    아이스번: 1000,
    저주의묘: 1000,
    악의소굴: 1000,
    전파탑: 1000
  };
  const TERR = ['그래스필드', '일렉트릭필드', '미스트필드', '사이코필드'],
    ROOMS = ['트릭룸', '매직룸', '원더룸', '블랙룸'],
    ETC = { 중력: '중력', 증력: '중력', 물놀이: '물놀이', 흙놀이: '흙놀이' };
  /* 필드·날씨·설치기·교대 문장: 다 읽으면 true. 읽은 op 는 G(op, 대상별?) 로, 교대는 F 플래그로 */
  function fieldSent(s, mv, G, F) {
    const turns = (s.match(/(\d+)턴 동안/) || [])[1];
    let hit = false,
      fld = false,
      sw = false;
    let m;
    if ((m = s.match(/「날씨\s*:\s*([^」]+)」(?:으로|로)\s*만(?:든다|들고)/)) && !/일 때|라면/.test(s)) {
      G({ k: 'weather', w: m[1].trim(), count: +turns || 5 });
      hit = true;
      fld = true;
    }
    if ((m = s.match(/「필드(?:의 상태)?\s*:\s*([^」]+)」/)) && /만(든다|들고|들어)|설치/.test(s) && !/일 때|라면/.test(s)) {
      const t = m[1].trim();
      if (TERR.includes(t)) {
        G({ k: 'terrain', t, count: +turns || 5 });
        hit = true;
        fld = true;
      } else if (ROOMS.includes(t)) {
        G({ k: 'terrain', t, room: true, count: +turns || 5 });
        hit = true;
        fld = true;
      } else if (ETC[t]) {
        G({ k: 'etc', e: ETC[t], count: +turns || 5 });
        hit = true;
        fld = true;
      } else if (t === '습원' && /서로의/.test(s)) {
        G({ k: 'object', side: 'self', o: '습원', count: +turns || 4 });
        G({ k: 'object', side: 'enemy', o: '습원', count: +turns || 4 });
        hit = true;
        fld = true;
      }
    }
    if (!hit && (m = s.match(/필드(?:의 상태)?를\s*(?:\d+턴 동안\s*)?「(중력|물놀이|흙놀이)」\s*상태로/))) {
      G({ k: 'etc', e: m[1], count: +turns || 5 });
      hit = true;
      fld = true;
    }
    if ((m = s.match(/(자진|적진)(?:에|을)\s*(?:\d+턴 동안\s*)?「([^」]+)」(?:을|를)?\s*(?:설치|전개|상태로)/)) && OBJ[m[2]]) {
      const o = m[2] === '압정' ? '압정뿌리기' : m[2];
      G({ k: 'object', side: m[1] === '자진' ? 'self' : 'enemy', o, count: +turns || OBJ[o] });
      hit = true;
      fld = true;
    }
    if (/자진의 「설치물」(?:과[^」]*」)?을 철거/.test(s)) {
      G({ k: 'clearobj', side: 'self', what: 'hazard' });
      hit = true;
    }
    if (/「장벽」을 철거/.test(s)) {
      G({ k: 'clearobj', side: 'enemy', what: 'wall' });
      hit = true;
    }
    if (/「필드」를 철거/.test(s)) {
      G({ k: 'terrain', t: '', count: 0 });
      hit = true;
    }
    /* 11-07 망령: 안개제거 「필드의 상태를 정상으로 만든다」 = 날씨 · 필드 · 룸 · 중력류 해제 + 양쪽 설치기 · 장벽 철거 (망령 결정) */
    if (/필드의 상태를 정상으로/.test(s)) {
      G({ k: 'weather', w: '', count: 0 });
      G({ k: 'terrain', t: '', count: 0 });
      G({ k: 'terrain', t: '', room: true, count: 0 });
      G({ k: 'etc', e: '', count: 0 });
      G({ k: 'clearobj', side: 'both', what: 'hazard' });
      G({ k: 'clearobj', side: 'both', what: 'wall' });
      hit = true;
      fld = true;
    }
    /* 11-07 천지를먹기 「「날씨」를 해제하고 공격한다」 — 날씨가 없으면 실패는 웹툴 공격 창이 막는다 */
    if (/「날씨」를 해제/.test(s) && !/일 때|라면/.test(s)) {
      G({ k: 'weather', w: '', count: 0 });
      hit = true;
      fld = true;
    }
    if (/대상을\s*(?:「배턴」 효과를 부여하여\s*)?강제\s*교대\s*시(킨다|키고)/.test(s)) {
      F.forceSwitch = true;
      hit = sw = true;
    }
    if (/임의 교대(한다|를 행한다)$/.test(s) && !/때|라면|할 수 있/.test(s)) {
      F.selfSwitch = /「배턴」/.test(s) ? 'batton' : 'free';
      hit = sw = true;
    }
    if (!hit) return false;
    if (fld && !sw) return true; /* 설치·전개 뒤의 설명은 효과 엔진이 안다 */
    /* 아는 말만 남았는지: 남으면 손으로 볼 몫을 notes 에 */
    const rest = s
      .replace(/「[^」]*」/g, '')
      .replace(
        /\d+턴 동안|필드의 상태를|필드를|만들고|만든다|만들어|으로|로|자진에|적진에|자진의|적진을|을|를|설치하여|설치한다|전개한다|명중 시|명중 후|철거한다|대상을|강제 교대시킨다|강제 교대시키고|효과를 부여하여|임의 교대한다|임의 교대를 행한다|상태로|상태가 되고|서로의|필드 전체에|과|와|\s|,/g,
        ''
      );
    return rest.length <= 2 ? true : 'partial';
  }
  const statsOf = s => {
    const o = {};
    for (const k of String(s)
      .split(/[\/,·]/)
      .map(x => x.trim())
      .filter(Boolean)) {
      if (!KO_STAT[k]) return null;
      o[KO_STAT[k]] = 1;
    }
    return Object.keys(o).length ? o : null;
  };
  const ALIAS = { 바인드: 'Bind' };
  const stEn = k => ALIAS[k] || (FX() ? FX().stEn(k) : '');
  const turnsOf = s => {
    const m = s.match(/(\d+)(?:~(\d+))?턴\s*동안/);
    return m ? (m[2] ? { min: +m[1], max: +m[2] } : { min: +m[1], max: +m[1] }) : null;
  };

  /* 01-01 망령 「사이코스톰으로 맞은 조이기가 … 죽여도 자동으로 해제되지 않네요」: 「4~5턴 동안」처럼 굴려서 정한 턴은 op.roll = '4~5' —
     「N턴 동안」 고정으로 건 것이 아니라서 건 포켓몬이 떠나면 풀린다(fx setState 가 stKeep 을 안 남긴다) */
  /* 한 문장에서 랭크 변화들: 「공격/방어 : +1」 · 「공격/특공」-1 · 「반동 (특공) : -2」 */
  function ranks(s) {
    const out = [];
    const re = /「(반동\s*\(([^)]+)\)|[^」:]+?)\s*(?::\s*([+-]\d+))?」\s*([+-]\d+)?/g;
    let m;
    while ((m = re.exec(s))) {
      const v = m[3] || m[4];
      if (!v) continue;
      const recoil = !!m[2];
      const st = statsOf(recoil ? m[2] : m[1]);
      if (!st) continue;
      const stats = {};
      for (const k in st) stats[k] = +v;
      out.push({ stats, recoil, at: m.index });
    }
    return out;
  }
  /* 한 문장에서 상태: 「화상」 · 「독」「혼란」 · 「화상/마비/얼음」 중 하나 */
  function states(s) {
    const out = [];
    const re = /「([^」]+)」/g;
    let m;
    while ((m = re.exec(s))) {
      const parts = m[1].split('/').map(x => x.trim());
      const en = parts.map(stEn);
      if (en.every(Boolean)) out.push({ en, at: m.index });
    }
    return out;
  }

  function whoFor(s, v, mv) {
    if (/자신의|자신에게|자신은|사용 후 자신|자신이/.test(s)) return 'self';
    if (/상대 전체(에게|의|를)/.test(s)) return 'enemy';
    if (/아군 전체(에게|의|를)/.test(s)) return 'ally';
    if (/대상(에게|의|을|를|은)/.test(s)) return 'target';
    const r = String(mv.range || '');
    if (r === '자신' || r === '자진') return 'self';
    if (mv.cat === '변화') return 'target';
    return v > 0 ? 'self' : 'target';
  }

  /* 12-27 망령 「안 걸리게 바꿀까요? 응」 · 「그거 둘 다 빼」(용의분노 · 일격필살): 대미지가 비례로 적혀 있어도 기술 대미지인 것 —
    글에 그렇게 적힌 것(나이트헤드 · 분노의앞니 …) · 일격필살 · 위력 없는 공격기의 비례 대미지(용의분노)
    12-27 망령 「그건 예외야」: 일격필살만은 『두목의 특권』 · 『차원의 특권』의 비례 반감을 받는다(keepHalf) */
  const MOVE_DAMAGE = [
    { re: /기술 대미지로 취급/ },
    { re: /대상의 「최대 HP」만큼의 대미지를 입힌다/, keepHalf: 1 },
    { re: /(^|[.\s])대상에게 \d+\/\d+(만큼)?의 비례 대미지를 입힌다/, noPower: 1 }
  ];
  function moveDamageOf(mv) {
    const noPower = mv.cat !== '변화' && !parseFloat(mv.pow);
    return MOVE_DAMAGE.find(x => x.re.test(String(mv.eff || '')) && (!x.noPower || noPower));
  }
  /* 그런 기술이 대상에게 주는 비례 대미지에 asMove 를 붙인다 — fx 의 dmg 가 비례무시 · 비례 반감을 보지 않는다(keepHalf 면 반감은 본다) */
  function markMoveDamage(mv, groups) {
    const hit = moveDamageOf(mv);
    if (!hit) return groups;
    const flags = hit.keepHalf ? { asMove: 1, keepHalf: 1 } : { asMove: 1 };
    const mark = o => (o.k === 'dmg' && o.tgt !== 'self' ? Object.assign({}, o, flags) : o);
    return groups.map(g => Object.assign({}, g, { ops: g.ops.map(mark) }));
  }

  /* 01-03 망령 「저주 방어 관통해야 됐는데 안됬네. 되게 해둬」(방어가 막은 게 아니라 HP 소비 · 「저주」가 자동이 아니었다):
     「「타입 : X」(이외)가 사용하면 …」 — 뒤 글을 따로 읽어 쓰는 쪽 타입 조건 byTy 를 붙인다 (고르는 것은 forUser). 못 읽는 말이 섞이면 null */
  function userTypeGroups(s, mv) {
    const m = s.match(/^「타입\s*:\s*([^」]+)」\s*(이외)?(?:이|가) 사용하면\s*(.+)$/);
    const KO = (FX() && FX().TYPE_KO) || {};
    const ty = m && Object.keys(KO).find(k => KO[k] === m[1].trim());
    if (!ty) return null;
    const r = parse({ name: '', cat: mv.cat, range: mv.range, eff: m[3] }, { text: 1 });
    if (!r.groups.length || r.notes.length) return null;
    return r.groups.map(g => Object.assign(g, { byTy: { ty, not: m[2] ? 1 : 0 }, label: `${m[1].trim()}${m[2] ? ' 이외' : ''} — ${g.label}` }));
  }
  /* 쓰는 쪽 타입이 맞는 묶음만 남긴다 */
  function forUser(r, types) {
    if (!r || !r.groups.some(g => g.byTy)) return r;
    return Object.assign({}, r, { groups: r.groups.filter(g => !g.byTy || types.includes(g.byTy.ty) !== !!g.byTy.not) });
  }
  function parse(mv, opt) {
    mv = mv || {};
    opt = opt || {};
    const name = String(mv.name || '').trim();
    /* opt.text: 구문(포켓몬별 · 레디메이드)을 건너뛰고 효과 글만 읽는다 — 제작기 구문 칸의 「지금 상태 · 추천」용 (11-08) */
    /* 11-08 망령 「포켓몬마다 기술을 따로」: 포켓몬별 덮어쓰기 구문(mv.auto, 제작기 p.moves[i].ov.auto)이 레디메이드보다 먼저 */
    const OWN = String(mv.auto || '').trim();
    const OR = OWN && FX() && FX().parse ? FX().parse(OWN) : null;
    const R = opt.text ? null : OR && OR.ops.length ? { ops: OR.ops, own: 1 } : FX() && FX().rm ? FX().rm('기술 : ' + name) : null;
    if (R && R.ops && R.ops.length) {
      const when = mv.cat === '변화' && /필드|자신|아군|자기|장|자진/.test(String(mv.range || '')) ? 'use' : 'hit';
      /* 11-10: 자진(황금극장 「이때다!」) — 맞힘 없이 쓰면 건다 */ const lab = R.own
        ? '포켓몬별 구문 「' + name + '」'
        : '레디메이드 「기술 : ' + name + '」';
      /* 11-08: 「상대1체」 줄은 맞은 대상마다(who target) — 순서가 걸린 구문(조건 · 선택 · 확인)이 있으면 예전처럼 한 번에 */
      const seq = R.ops.some(o => o && ['cond', 'choice', 'confirm'].includes(o.k));
      const tg = seq ? [] : R.ops.filter(o => o && o.tgt === 'enemy1'),
        rest = seq ? R.ops : R.ops.filter(o => !(o && o.tgt === 'enemy1'));
      const groups = [
        ...(rest.length ? [{ n: 10, label: lab, who: 'once', ops: rest, when }] : []),
        ...(tg.length ? [{ n: 10, label: lab, who: 'target', ops: tg.map(o => Object.assign({}, o, { tgt: 'target' })), when: 'hit' }] : [])
      ];
      const TX = parse(mv, Object.assign({}, opt, { text: 1 })) || {};
      const FX0 = {};
      for (const k of [
        'drainVs',
        'firstOnly',
        'failHit',
        'failNoAtk',
        'failLate',
        'failNoBerry',
        'failNoSt',
        'failNoStKo',
        'effVs',
        'accNot',
        'accIs',
        'onlyVs',
        'onlyVsL',
        'mold',
        'noRedirect',
        'koHeal',
        'counter',
        'iai',
        'stance'
      ])
        if (TX[k]) FX0[k] = TX[k]; /* 11-09 감우 55: 구문이 있어도 효과 글의 실패 조건 · 상성 플래그는 그대로 */
      return Object.assign({ groups: markMoveDamage(mv, groups), recoil: null, drain: null, notes: [], src: R.own ? 'own' : 'rm' }, FX0);
    } /* 11-05: 필드 전체 · 자신 대상 변화기(초읽기 …)는 맞힐 상대가 없어도 쓰면 건다 */
    /* 예고 공격(「지연」 기술: 미래예지 계열): 쓸 때는 대미지 없이 대상에게 예고 상태만 걸고, 다음 턴 종료 때 터진다 */
    {
      const fut = (FX() && FX().FUTURE) || [];
      const en = FX() && FX().stEn ? FX().stEn(name) : '';
      if ((en && fut.includes(en)) || (mv.tag === '지연' && /다음 턴 가장 마지막/.test(String(mv.eff || '')))) {
        const st = en || (String(mv.eff || '').match(/대상을 「([^」]+)」 상태로/) || [])[1] || 'FutureSight';
        return {
          groups: [{ n: 10, label: '예고 「' + name + '」', who: 'target', ops: [{ k: 'future', state: st, mv: name, tgt: 'target' }], when: 'hit' }],
          recoil: null,
          drain: null,
          notes: [],
          src: 'parse',
          delay: 1
        };
      }
    }
    const txt = String(mv.eff || '')
      .replace(/\r/g, '')
      .replace(/\n+/g, ' ');
    const sents = txt
      .split(/[.。](?!\d)/)
      .map(x => x.trim())
      .filter(Boolean);
    const groups = [],
      notes = [],
      FL = {};
    let recoil = null,
      drain = null,
      critSure = false,
      selfFaint = false;
    for (let s of sents) {
      if (TAG_ONLY.test(s) || SILENT.test(s)) continue;
      const own = userTypeGroups(s, mv);
      if (own) {
        groups.push(...own);
        continue;
      }
      /* 11-09 감우 55: 실패 조건 · 상성 · 명중 · 특성 무시 · 끌어오기 무시 · 쓰러뜨리면 회복 · 자세 → 거합 타입 · 되돌려주기 — 플래그로 (웹툴 공격 창이 본다) */
      {
        let x;
        if (/^필드에 등장하여 최초로 내보내지 않으면 실패한다$/.test(s)) {
          FL.firstOnly = 1;
          continue;
        }
        if (/^(?:포켓몬의\s*)?공격을 받으면 실패한다$/.test(s)) {
          FL.failHit = 1;
          continue;
        }
        if (/^대상이 공격하지 않으면 실패한다$/.test(s)) {
          FL.failNoAtk = 1;
          continue;
        }
        if (/^대상보다 먼저 행동하지 않으면 실패한다$/.test(s)) {
          FL.failLate = 1;
          continue;
        }
        /* 11-23 망령 「응」(트림 · 추월의 실패를 웹툴이 판정): 「「X」 상태가 아니라면 실패한다」 = 대상이 그 상태가 아니면 · 「「나무열매」를 소모한 상태가 아니면 실패한다」 = 쓰는 쪽이 이번 배틀에서 나무열매를 소모한 적이 없으면 */
        if (/^「나무열매」를 소모한 상태가 아니(?:라)?면 실패한다$/.test(s)) {
          FL.failNoBerry = 1;
          continue;
        }
        if ((x = s.match(/^(?:대상이\s*)?「([^」:]+)」\s*상태가 아니(?:라)?면 실패한다$/))) {
          const en = FX() && FX().stEn ? FX().stEn(x[1].replace(/\s/g, '')) : '';
          if (en) {
            FL.failNoSt = en;
            FL.failNoStKo = x[1];
            continue;
          }
        }
        if ((x = s.match(/^「타입\s*:\s*([^」]+)」에게\s*「상성\s*:\s*(\d+(?:\/\d+)?)배」(?:가\s*된다)?$/))) {
          const tys = x[1]
            .split(/[,·、]/)
            .map(t => t.trim())
            .filter(Boolean)
            .map(t => (FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === t) : ''))
            .filter(Boolean);
          const v = x[2].includes('/') ? +x[2].split('/')[0] / +x[2].split('/')[1] : +x[2];
          if (tys.length) {
            FL.effVs = tys.length === 1 ? { ty: tys[0], v } : tys.map(ty => ({ ty, v }));
            continue;
          }
        } /* 11-11 「타입 : 악, 고스트」 여럿 · 「…1배」.(가 된다 없이 — 니힐레이저) */
        if ((x = s.match(/^「타입\s*:\s*([^」]+)」(?:이|가) 아니라면 「명중\s*:\s*(\d+)」(?:이|가) 된다$/))) {
          const ty = FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === x[1].trim()) : '';
          if (ty) {
            FL.accNot = { ty, acc: +x[2] };
            continue;
          }
        }
        /* 12-21 망령 「전파잭 같이 특정 타입일 때 명중률 바뀌는 것들 자동화 되있어?」: 「타입 : X」일 때 「명중 : N」이 된다 — 내보내는 쪽이 그 타입일 때 (맹독의 「타입 : 독」이 내보내면 과 같은 쪽) */
        if ((x = s.match(/^「타입\s*:\s*([^」]+)」일 때 「명중\s*:\s*(\d+)」(?:이|가) 된다$/))) {
          const ty = FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === x[1].trim()) : '';
          if (ty) {
            FL.accIs = { ty, acc: +x[2] };
            continue;
          }
        }
        if ((x = s.match(/^「타입\s*:\s*([^」]+)」\s*이외에게 내보내면 실패한다$/))) {
          const tys = x[1]
            .split(/[,·、\/]/)
            .map(t => t.trim())
            .filter(Boolean)
            .map(t => (FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === t) : ''))
            .filter(Boolean);
          if (tys.length) {
            FL.onlyVs = tys[0];
            if (tys.length > 1) FL.onlyVsL = tys;
            continue;
          }
        } /* 11-15 여럿(「타입 : 강철, 악」 — 파동공진파를 자기 타입으로 바꿔 쓴 글) */
        /* 11-23 망령 「기술의 반사」: 되찌기(「벌레」 기술을 반사한다) · 천벌적면(자신에 대한 공격을 반사한다) · 매직코트(… 해로운 「변화기」를 반사한다) — 쓰면 이번 턴 자신에게 「반사」를 건다 */
        if ((x = s.match(/^「([^」:]+)」\s*기술을 반사한다$/))) {
          const ty = FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === x[1].trim()) : '';
          if (ty) {
            groups.push({ n: 10, label: s, who: 'once', ops: [{ k: 'sp', sp: 'bounce', cat: '', types: [ty], tg: [], thisTurn: 1 }], when: 'use' });
            continue;
          }
        }
        if (/^자신에 대한 공격을 반사한다$/.test(s)) {
          groups.push({ n: 10, label: s, who: 'once', ops: [{ k: 'sp', sp: 'bounce', cat: '공격', types: [], tg: [], thisTurn: 1 }], when: 'use' });
          continue;
        }
        if (/^자신(?:\(자진\))?을 대상으로 하는 (?:대상|상대)의 (?:해로운\s*)?「변화기」를 반사한다$/.test(s)) {
          groups.push({ n: 10, label: s, who: 'once', ops: [{ k: 'sp', sp: 'bounce', cat: '변화', types: [], tg: [], thisTurn: 1 }], when: 'use' });
          continue;
        }
        if (/^대상의 「특성」을 무시한다$/.test(s)) {
          FL.mold = 1;
          continue;
        }
        if (/^「기술의 대상을 변경하는 효과」를 무시한다$/.test(s)) {
          FL.noRedirect = 1;
          continue;
        }
        if ((x = s.match(/^이 기술로 대상을 쓰러뜨렸을 때 자신의 「HP」를 (\d+\/\d+)만큼 회복한다$/))) {
          FL.koHeal = x[1];
          continue;
        }
        if ((x = s.match(/^마지막으로 자신을 「(물리기|특수기)」로 공격한 대상의 에리어로 받은 대미지를 (\d+(?:\.\d+)?)배로 되돌려준다$/))) {
          FL.counter = { cat: x[1] === '물리기' ? '물리' : '특수', mul: +x[2] };
          continue;
        }
        if ((x = s.match(/^이 턴 동안 가장 마지막으로 자신을 공격한 에리어에 최근에 받은 기술 대미지를 (\d+(?:\.\d+)?)배로 되돌려준다$/))) {
          FL.counter = { cat: '', mul: +x[1], turn: 1 };
          continue;
        }
        if ((x = s.match(/^「자세」를 변경하고 다음 「거합」 기술을 「([^」]+)」 기술로 만든다$/))) {
          const ty = FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === x[1].trim()) : '';
          if (ty) {
            FL.iai = ty;
            continue;
          }
        }
        if (/^「자세」를 변경하고\s+/.test(s)) {
          FL.stance = 1;
          s = s.replace(/^「자세」를 변경하고\s+/, '');
        }
        if (/^에리어를 이동한다$/.test(s)) {
          groups.push({ n: 10, label: '에리어 이동', who: 'once', ops: [{ k: 'areamove', tgt: 'self' }], when: 'use' });
          continue;
        }
        if ((x = s.match(/^(?:명중 시\s*)?대상의 「소지품」을 (모두\s*)?파괴한다$/))) {
          groups.push({ n: 10, label: s, who: 'target', ops: [{ k: 'item', mode: x[1] ? 'breakall' : 'break', tgt: 'target' }], when: 'hit' });
          continue;
        }
        if (/^대상의 「최대 HP」만큼의 대미지를 입힌다$/.test(s)) {
          groups.push({
            n: 10,
            label: '일격 — 대상의 최대 HP 만큼',
            who: 'target',
            ops: [{ k: 'dmg', tgt: 'target', basis: 'max', value: '1/1' }],
            when: 'hit'
          });
          continue;
        }
      }
      const hitOnly = /^명중 후\s*/.test(s);
      s = s.replace(/^명중 후\s*/, '').replace(/^사용 후\s*(?=자신)/, '');
      /* 11-15 망령 「에리어 이동 해야지」: 「명중 후 에리어를 이동한다」(흘림가지 · 물베기 · 수평차기 · 사이드와인더) — 맞혔을 때 */
      if (/^에리어를 이동한다$/.test(s)) {
        groups.push({
          n: 10,
          label: (hitOnly ? '명중 후 ' : '') + '에리어 이동',
          who: 'once',
          ops: [{ k: 'areamove', tgt: 'self' }],
          when: hitOnly ? 'hit' : 'use'
        });
        continue;
      }
      /* 반동 비례 대미지 */
      let m =
        s.match(/^(명중하지 않았을 때\s*)?「반동 비례 대미지\s*:\s*(최대\s*HP\s*)?(\d+\/\d+)」$/) ||
        s.match(/^(명중하지 않았을 때\s*)?공격 후\s*「반동 비례 대미지\s*:\s*(최대\s*HP\s*)?(\d+\/\d+)」$/);
      if (m) {
        recoil = { frac: m[3], basis: m[2] ? 'max' : 'dealt', when: m[1] ? 'miss' : 'hit' };
        continue;
      }
      /* 발버둥: 「최대 HP」의 1/4만큼의 비례 대미지를 받는다 · 이 비례 대미지는 무시할 수 없다 */
      m = s.match(/^「최대\s*HP」의\s*(\d+\/\d+)만큼의 비례 대미지를 받는다$/);
      if (m) {
        recoil = { frac: m[1], basis: 'max', when: 'hit' };
        continue;
      }
      if (recoil && /^이 비례 대미지는 무시할 수 없다$/.test(s)) {
        recoil.hard = true;
        continue;
      }
      m = s.match(/^(\d+\/\d+)의 드레인$/);
      if (m) {
        drain = m[1];
        continue;
      }
      /* 11-18 망령 「물마름 — 「타입 : 물」에게 1/2의 드레인」 (맥 콘 글린 『환상을 마시다』 = 「타입 : 페어리」에게도): 그 타입을 맞힌 몫만 드레인 */
      m = s.match(/^「타입\s*:\s*([^」]+)」에게\s*(\d+\/\d+)의 드레인$/);
      if (m) {
        drain = m[2];
        const tys = m[1]
          .split(/[,·、\/]/)
          .map(t => t.trim())
          .filter(Boolean)
          .map(t => (FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === t) : ''))
          .filter(Boolean);
        if (tys.length) FL.drainVs = tys;
        continue;
      }
      m = s.match(/^(?:자신의\s*)?「HP」를\s*(\d+\/\d+)만큼 회복한다$/);
      if (m) {
        groups.push({ n: 10, label: 'HP ' + m[1] + ' 회복', who: 'once', ops: [{ k: 'heal', tgt: 'self', value: m[1] }], when: 'use' });
        continue;
      }
      /* 11-26 376 생명의물방울 「「HP」를 1/4만큼 회복시킨다」(범위 : 아군 전체) — 예전엔 손으로. 범위가 아군 전체인 기술만 (다른 「회복시킨다」 꼴은 대상이 달라 그대로 손) */
      m = s.match(/^「HP」를\s*(\d+\/\d+)만큼 회복시킨다$/);
      if (m && /아군\s*전체/.test(String(mv.range || ''))) {
        groups.push({ n: 10, label: '아군 전체 HP ' + m[1] + ' 회복', who: 'once', ops: [{ k: 'heal', tgt: 'ally', value: m[1] }], when: 'use' });
        continue;
      }
      if (/^반드시 급소에 맞는다$/.test(s)) {
        critSure = true;
        continue;
      }
      {
        const once = [];
        const fr = fieldSent(s, mv, op => once.push(op), FL);
        if (fr) {
          if (once.length) groups.push({ n: 10, label: s, who: 'once', ops: once, when: 'hit' });
          if (fr === 'partial') notes.push(s);
          continue;
        }
      }
      if (/^사용 후 「빈사」 상태가 된다$/.test(s)) {
        selfFaint = true;
        continue;
      }
      /* 「충전」 상태가 되어 …(설명) — 자기에게 상태만 걸고 뒷말은 상태 DB 가 맡는다 (충전·도우미류). 기간은 상태 DB 기본값 */
      m = s.match(/^(?:(?:다음|이번) 턴 종료 시까지\s*|\d+턴 동안\s*)?(?:자신(?:은|이)\s*)?「([^」]+)」\s*상태가 되(?:어|며|고|어서)\s+(.+)$/);
      if (m && stEn(m[1]) && !COND.test(m[2].replace(/만큼 오른|비례해/g, ''))) {
        const who = 'self';
        groups.push({ n: 10, label: s, who: 'once', ops: [{ k: 'state', tgt: who, state: stEn(m[1]) }], when: 'hit' });
        if (/회복|치유|올린다|내린다|입힌다/.test(m[2])) notes.push(s);
        continue;
      }
      if (/^사용자와 대상의 「얼음」을 치유한다$/.test(s)) {
        groups.push(
          { n: 10, label: s, who: 'once', ops: [{ k: 'cure', tgt: 'self', states: ['Freeze'] }], when: 'hit' },
          { n: 10, label: s, who: 'target', ops: [{ k: 'cure', tgt: 'target', states: ['Freeze'] }], when: 'hit' }
        );
        continue;
      }
      /* 11-07 망령 「대타가 굴릴 때와 적용할 때 1/4 를 각각 뺀다」: 대역인형 소환은 웹툴 battle_ui 가 HP 비용 · 실패(HP 모자람 · 이미 인형)를 함께 맡는다 → 여기서는 비용을 안 만든다 */
      m = s.match(/^「HP」를 (?:「최대 HP」의 )?(\d+\/\d+)만큼 소비하여\s*(.+)$/);
      if (m && /「대역인형」/.test(m[2])) {
        s = m[2];
        m = null;
      }
      if (m) {
        groups.push({
          n: 10,
          label: 'HP ' + m[1] + ' 소비',
          who: 'once',
          ops: [{ k: 'dmg', tgt: 'self', value: m[1], nofaint: 1, cost: 1 }],
          when: 'use'
        });
        s = m[2];
      }
      m = s.match(/^(대상|상대 전체)의 「얼음」을 치유한다$/);
      if (m) {
        groups.push({
          n: 10,
          label: s,
          who: m[1] === '대상' ? 'target' : 'once',
          ops: [{ k: 'cure', tgt: m[1] === '대상' ? 'target' : 'enemy', states: ['Freeze'] }],
          when: 'hit'
        });
        continue;
      }
      m = s.match(/^대상에게 (\d+\/\d+)(?:만큼)?의 비례 대미지를 입힌다$/);
      if (m) {
        groups.push({ n: 10, label: s, who: 'target', ops: [{ k: 'dmg', tgt: 'target', basis: 'max', value: m[1] }], when: 'hit' });
        continue;
      } /* 11-09 감우 55: 지구던지기 · 나이트헤드 · 소닉붐 · 용의분노 (최대 HP 비례) */
      /* 11-26 망령 (루파 「불옮기기」 — 대상을 「타입 : 불꽃」으로 만든다): 대상 · 자신을 「타입 : X」(으)로 만든다 → 타입 바꾸기 (스틸코트 · 물붓기 류). 웹툴은 맞은 대상에게 FX 「타입 … 변경」으로 건다 */
      /* 11-26 망령 「숲의저주 · 핼러윈 같은 유사 기술도」: 대상(자신)에게 「타입 : X」를 추가한다 (DB 글은 「추가힌다」 오타도) → 타입 더하기 */
      m = s.match(/^(대상|자신)에게\s*「타입\s*:\s*([^」]+)」\s*(?:을|를)\s*추가(?:한|힌)다$/);
      if (m) {
        const tys = m[2]
          .split(/[,·、\/]/)
          .map(t => t.trim())
          .filter(Boolean)
          .map(t => (FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === t) : ''))
          .filter(Boolean);
        if (tys.length) {
          const me = m[1] === '자신';
          groups.push({
            n: 10,
            label: s,
            who: me ? 'once' : 'target',
            ops: [{ k: 'type', tgt: me ? 'self' : 'target', mode: 'add', types: tys }],
            when: 'hit'
          });
          continue;
        }
      }
      m = s.match(/^(대상|자신)(?:을|를|의 타입을)\s*「타입\s*:\s*([^」]+)」\s*(?:으로|로)\s*만든다$/);
      if (m) {
        const tys = m[2]
          .split(/[,·、\/]/)
          .map(t => t.trim())
          .filter(Boolean)
          .map(t => (FX() && FX().TYPE_KO ? Object.keys(FX().TYPE_KO).find(k => FX().TYPE_KO[k] === t) : ''))
          .filter(Boolean);
        if (tys.length) {
          const me = m[1] === '자신';
          groups.push({
            n: 10,
            label: s,
            who: me ? 'once' : 'target',
            ops: [{ k: 'type', tgt: me ? 'self' : 'target', mode: 'set', types: tys }],
            when: 'hit'
          });
          continue;
        }
      }
      m = s.match(/^대상에게 「현재 HP」의 (\d+\/\d+)만큼의 비례 대미지를 입힌다$/);
      if (m) {
        groups.push({ n: 10, label: s, who: 'target', ops: [{ k: 'dmg', tgt: 'target', basis: 'cur', value: m[1] }], when: 'hit' });
        continue;
      }
      /* 10-23 망령 「상태변화를 거는 기술」: 「대상을 (N턴 동안) 「X」 상태로 만들어 (설명)」 — 상태만 걸고 뒷말(설명)은 상태 DB 가 맡는다. 앞의 N할 · 이성 조건도 읽는다 */
      {
        const sm = s
          .replace(/^\d+\/시\/\s*/, '')
          .replace(/^다음 자신의 행동 시까지\s*/, '')
          .replace(/^자신을 제외한 포켓몬 하나를/, '대상을')
          .match(
            /^(?:(\d+)할(?:의 확률)?로\s*)?(?:(\d+)(?:~(\d+))?턴 동안\s*)?(대상|상대 전체|상대|자신|아군|이성인 상대 전체|이성)(?:을|를)\s*(?:(\d+)(?:~(\d+))?턴 동안\s*|\d+번 행동할 동안\s*|(?:다음 )?턴 종료 시\s*까지\s*)?「([^」]+)」\s*상태로 만(?:들어|들고|들며|든다)\s*(.*)$/
          );
        const en = sm ? stEn(sm[7]) : '';
        if (sm && en) {
          const rest = sm[8] || '';
          const n2 = sm[1] ? +sm[1] : 10;
          const lo = +(sm[2] || sm[5] || 0),
            hi = +(sm[3] || sm[6] || lo);
          const cnt = lo ? lo + Math.floor(Math.random() * (hi - lo + 1)) : undefined;
          const W = sm[4];
          const all = /상대 전체/.test(W);
          const self = W === '자신';
          const who = self || all ? 'once' : 'target';
          const tgt = self ? 'self' : all ? 'enemy' : 'target';
          const op = { k: 'state', tgt, state: en };
          if (cnt) op.count = cnt;
          if (hi > lo) op.roll = lo + '~' + hi;
          groups.push({ n: n2, label: (n2 < 10 ? n2 + '할 ' : '') + '「' + sm[7] + '」', who, ops: [op], when: 'hit' });
          if (/이성/.test(W)) notes.push('「' + sm[7] + '」은 이성일 때만 — 동성이면 적용 전에 체크를 끈다');
          if (/다음에 내보낼 기술|지정한|직전에 사용한 기술/.test(rest)) notes.push(s);
          continue;
        }
      }
      if (COND.test(s) && !/^(\d+)할/.test(s)) {
        notes.push(s);
        continue;
      }
      /* 확률: 맨 앞 N할 (한 문장에 하나) */
      let n = 10;
      const cm = s.match(/^(\d+)할\s*(?:의\s*확률로\s*)?/);
      if (cm) {
        n = +cm[1];
        s = s.slice(cm[0].length);
      }
      if (COND.test(s)) {
        notes.push((cm ? cm[0] : '') + s);
        continue;
      }
      const rk = ranks(s),
        st = states(s);
      const rest = s
        .replace(/「[^」]*」\s*([+-]\d+)?/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      /* 남는 말이 아는 꼴(대상에게, 상태로 만든다 …)뿐일 때만 자동 */
      const okRest =
        /^(대상에게|대상의|대상을|자신의|자신에게|상대 전체에게|상대 전체를|상대 전체의|아군 전체의|아군 전체에게|아군의|사용 후 자신의|\d+(~\d+)?턴 동안|상태로 만든다|상태가 된다|중 하나|한다|,|\s)*$/.test(
          rest
        );
      if (!okRest || (!rk.length && !st.length)) {
        notes.push((cm ? cm[0] : '') + s);
        continue;
      }
      const label = (n < 10 ? n + '할 ' : '') + s;
      const byWho = {};
      const add = (who, op) => {
        (byWho[who] = byWho[who] || []).push(op);
      };
      for (const r of rk) {
        const v = +Object.values(r.stats)[0];
        const who = r.recoil ? 'self' : whoFor(s, v, mv);
        add(who, Object.assign({ k: 'rank', tgt: who, stats: r.stats }, r.recoil ? { recoil: 1 } : {}));
      } /* 11-09 감우 54-A: 「반동 (특공) : -2」 = 능력 반동 — 웹툴이 「비례무시 반동」으로 막을 수 있게 표시 */
      let oneOf = null;
      const tt = turnsOf(s);
      for (const x of st) {
        const who = whoFor(s, -1, mv);
        const mk = en =>
          Object.assign(
            { k: 'state', tgt: who, state: en, count: tt ? tt.min + Math.floor(Math.random() * (tt.max - tt.min + 1)) : undefined },
            tt && tt.max > tt.min ? { roll: tt.min + '~' + tt.max } : {}
          );
        if (x.en.length > 1 && /중 하나/.test(s)) {
          oneOf = { who, ops: x.en.map(en => [mk(en)]) };
          continue;
        }
        for (const en of x.en) add(who, mk(en));
      }
      if (oneOf) groups.push({ n, sec: !!cm, label, who: oneOf.who === 'target' ? 'target' : 'once', ops: [], oneOf: oneOf.ops, when: 'hit' });
      for (const who in byWho) groups.push({ n, sec: !!cm, label, who: who === 'target' ? 'target' : 'once', ops: byWho[who], when: 'hit' });
    }
    if (OBJ[name] && /^(자진|적진)$/.test(String(mv.range || '')) && !groups.some(g => g.ops.some(o => o.k === 'object'))) {
      const t = (txt.match(/(\d+)턴 동안/) || [])[1];
      groups.push({
        n: 10,
        label: '「' + name + '」 설치',
        who: 'once',
        ops: [{ k: 'object', side: mv.range === '자진' ? 'self' : 'enemy', o: name, count: +t || OBJ[name] }],
        when: 'hit'
      });
      const i = notes.findIndex(x => x.includes(name));
      if (i >= 0) notes.splice(i, 1);
      else if (notes.length === 1) notes.length = 0;
    }
    if (ROOMS.includes(name) && !groups.some(g => g.ops.some(o => o.k === 'terrain'))) {
      groups.push({ n: 10, label: '「' + name + '」', who: 'once', ops: [{ k: 'terrain', t: name, room: true, count: 5 }], when: 'hit' });
      const i = notes.findIndex(x => x.includes(name));
      if (i >= 0) notes.splice(i, 1);
    }
    return {
      groups: markMoveDamage(mv, groups),
      recoil,
      drain,
      critSure,
      selfFaint,
      forceSwitch: !!FL.forceSwitch,
      selfSwitch: FL.selfSwitch || '',
      notes,
      src: 'parse',
      ...(() => {
        const o = {};
        for (const k of [
          'drainVs',
          'firstOnly',
          'failHit',
          'failNoAtk',
          'failLate',
          'failNoBerry',
          'failNoSt',
          'failNoStKo',
          'effVs',
          'accNot',
          'accIs',
          'onlyVs',
          'onlyVsL',
          'mold',
          'noRedirect',
          'koHeal',
          'counter',
          'iai',
          'stance'
        ])
          if (FL[k]) o[k] = FL[k];
        return o;
      })()
    };
  }

  /* 사람이 읽는 한 줄 요약 */
  function describe(a) {
    if (!a) return '';
    const L = [];
    for (const g of a.groups) {
      const body = g.oneOf ? g.oneOf.map(o => FX().unparse(o).join(' ')).join(' 또는 ') : FX().unparse(g.ops).join(' / ');
      L.push((g.n < 10 ? g.n + '할 ' : '') + body);
    }
    if (a.recoil)
      L.push(
        `반동 ${a.recoil.basis === 'max' ? '최대 HP ' : '가한 대미지 '}${a.recoil.frac}${a.recoil.when === 'miss' ? ' (빗나갔을 때)' : ''}${a.recoil.hard ? ' (무시 불가)' : ''}`
      );
    if (a.drain) L.push(`드레인 ${a.drain}`);
    if (a.selfFaint) L.push('사용 후 자신 빈사');
    if (a.forceSwitch) L.push('대상 강제 교대');
    if (a.selfSwitch) L.push(a.selfSwitch === 'batton' ? '배턴터치 교대' : '임의 교대');
    if (a.critSure) L.push('확정 급소');
    if (a.firstOnly) L.push('나온 뒤 첫 기술이 아니면 실패');
    if (a.failHit) L.push('이번 턴 공격을 받으면 실패');
    if (a.failNoAtk) L.push('대상이 공격하지 않으면 실패');
    if (a.failLate) L.push('대상보다 늦으면 실패');
    if (a.onlyVs) L.push((a.onlyVsL || [a.onlyVs]).map(t => FX().TYPE_KO[t] || t).join('/') + ' 이외에게 실패');
    if (a.effVs) {
      const E = Array.isArray(a.effVs) ? a.effVs : [a.effVs];
      L.push(E.map(e => FX().TYPE_KO[e.ty] || e.ty).join('/') + '에게 상성 ×' + E[0].v);
    }
    if (a.accNot) L.push((FX().TYPE_KO[a.accNot.ty] || a.accNot.ty) + '가 아니면 명중 ' + a.accNot.acc);
    if (a.accIs) L.push('자신이 ' + (FX().TYPE_KO[a.accIs.ty] || a.accIs.ty) + '이면 명중 ' + a.accIs.acc);
    if (a.mold) L.push('특성 무시');
    if (a.noRedirect) L.push('끌어오기 무시');
    if (a.koHeal) L.push('쓰러뜨리면 HP ' + a.koHeal + ' 회복');
    if (a.counter) L.push((a.counter.cat ? a.counter.cat + '기로 ' : '') + '받은 대미지 ×' + a.counter.mul + ' 되돌려주기');
    if (a.iai) L.push('다음 거합 기술 → ' + (FX().TYPE_KO[a.iai] || a.iai));
    return L.join(' · ').replace(/ target/g, ' 대상');
  }
  const auto = a =>
    !!a &&
    !!(
      a.groups.length ||
      a.recoil ||
      a.drain ||
      a.selfFaint ||
      a.critSure ||
      a.forceSwitch ||
      a.selfSwitch ||
      a.firstOnly ||
      a.failHit ||
      a.failNoAtk ||
      a.failLate ||
      a.failNoBerry ||
      a.failNoSt ||
      a.effVs ||
      a.accNot ||
      a.accIs ||
      a.onlyVs ||
      a.mold ||
      a.noRedirect ||
      a.koHeal ||
      a.counter ||
      a.iai
    );
  return { parse, describe, auto, forUser };
})();
