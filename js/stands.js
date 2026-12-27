/* 스탠딩의 순서 · 복장 — 제작기 · 세션 노트 · 웹툴이 이 파일 하나를 같이 불러 쓴다 (모양은 css/stands.css).
   12-27 망령 「(순서 정렬) 넣어둬 — 추가된 감정이 사복 아래에 부끄러움 제복이 있으니 불편하더라고」 · 「복장 분리 기능이 있으면 — 같은 리스트에 항상 추적되니 불편」
   · 「제복/사복으로 분리하지 말고 좀 범용적으로 쓸 수 있게 복장 편집을 따로 만들어야지」: 복장 이름은 정해 두지 않고 인물마다 마음대로 짓는다.
   저장 모양: stands[{label, src, point, kind, outfit?, no?}] · standActive(지금 표정이 몇 번째인지, -1 = 웹툴의 초상).
   · outfit = 복장 이름(없으면 복장 없음). 복장의 차례는 목록에 처음 나오는 차례이고, 같은 복장끼리 붙어 있게 둔다.
   · no = 순서를 바꿔도 안 변하는 번호. 웹툴 채팅 줄은 그때의 표정을 이 번호(sx)로 기억한다 — no 가 없는 옛 목록은 자리 번호가 곧 no 다.
   고치는 함수는 모두 {stands, active} 를 받아 새 {stands, active} 를 돌려준다. active 는 늘 같은 그림을 따라간다 */
'use strict';
window.OM_STANDS = (() => {
  const ALL = '*';
  const NO_OUTFIT = '복장 없음';
  const DRAG_START = 6;
  const HOLD_MS = 220;
  const SCROLL_EDGE = 56;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
  const squeeze = v => String(v || '').replace(/\s+/g, '');

  /* ----- 읽기 ----- */
  const outfitOf = s => String((s && s.outfit) || '');
  const groupsOf = list => [...new Set((list || []).map(outfitOf))];
  const outfits = list => groupsOf(list).filter(Boolean);
  /* 복장까지 붙인 이름: 사복 + 웃음 → 「사복 웃음」 */
  function nameOf(s) {
    const label = String((s && s.label) || '기본');
    const outfit = outfitOf(s);
    return !outfit || label === outfit || label.startsWith(outfit + ' ') ? label : `${outfit} ${label}`;
  }
  function numbered(list) {
    let next = Math.max(-1, ...(list || []).filter(s => s && s.no != null).map(s => +s.no)) + 1;
    return (list || []).map(s => (s && s.no != null ? s : Object.assign({}, s, { no: next++ })));
  }
  /* 채팅 줄의 번호(sx) ↔ 지금 목록의 자리 */
  const at = (list, no) => numbered(list).findIndex(s => +s.no === +no);
  const noOf = (list, index) => (index < 0 ? index : (numbered(list)[index] || { no: index }).no);
  /* 저장된 목록 한 칸에서 순서 · 복장 값만 (옮겨 적을 때 빠뜨리지 않게) */
  const extra = s =>
    Object.assign({}, outfitOf(s) ? { outfit: outfitOf(s).slice(0, 20) } : {}, s && s.no != null && +s.no >= 0 ? { no: Math.floor(+s.no) } : {});
  /* 지금 입고 있는 복장 */
  const outfitNow = (list, active) => outfitOf((list || [])[active] || (list || [])[0]);
  /* 표정 이름 → 자리. 지금 복장에서 먼저 찾고, 「사복 웃음」처럼 복장까지 쓴 이름 → 다른 복장의 같은 이름 → 복장 이름만(같은 표정, 없으면 첫 장) 차례 */
  function find(list, active, text) {
    const L = list || [];
    const now = outfitNow(L, active);
    const label = String(text || '').trim();
    const want = squeeze(label);
    if (!want) return -1;
    const here = s => outfitOf(s) === now;
    const tests = [
      s => here(s) && (s.label || '') === label,
      s => here(s) && squeeze(s.label) === want,
      s => squeeze(nameOf(s)) === want,
      s => (s.label || '') === label,
      s => squeeze(s.label) === want
    ];
    for (const test of tests) {
      const hit = L.findIndex(test);
      if (hit >= 0) return hit;
    }
    const outfit = outfits(L).find(name => squeeze(name) === want);
    if (!outfit) return -1;
    const mood = String((L[active] || {}).label || '');
    const same = L.findIndex(s => outfitOf(s) === outfit && (s.label || '') === mood);
    return same >= 0 ? same : L.findIndex(s => outfitOf(s) === outfit);
  }
  /* 입력줄에서 알아볼 수 있는 이름 전부 (표정 · 복장까지 붙인 이름 · 복장 이름) */
  const callNames = list => [...new Set([...(list || []).flatMap(s => [String(s.label || ''), nameOf(s)]), ...outfits(list)])].filter(Boolean);

  /* ----- 고치기 ----- */
  function grouped(list, order) {
    const all = [...new Set([...order, ...groupsOf(list)])];
    return all.flatMap(name => list.filter(s => outfitOf(s) === name));
  }
  function edit(state, change, order) {
    const before = numbered(state.stands);
    const next = grouped(change(before.slice()), order || groupsOf(before));
    if (state.active < 0) return { stands: next, active: next.length ? state.active : 0 };
    const on = before[state.active];
    const kept = on ? next.findIndex(s => s.no === on.no) : -1;
    return { stands: next, active: kept >= 0 ? kept : Math.max(0, Math.min(state.active, next.length - 1)) };
  }
  function freeLabel(label, taken) {
    let out = label;
    for (let n = 2; taken.has(out); n++) out = `${label} ${n}`;
    return out;
  }
  const labelsIn = (list, outfit) => new Set(list.filter(s => outfitOf(s) === outfit).map(s => s.label || ''));
  /* 복장 안에서 쓸 짧은 이름: 사복의 「사복 웃음」 → 「웃음」 · 「사복」 → 「기본」 (채팅에서는 복장까지 쓴 이름으로도 계속 찾아진다) */
  function shortLabel(label, outfit) {
    if (label === outfit) return '기본';
    return label.startsWith(outfit + ' ') ? label.slice(outfit.length).trim() : label;
  }
  /* 다른 복장으로 옮긴 한 칸. 복장에서 빼면 어느 복장이었는지 알게 이름에 붙여 둔다(「사복 웃음」) */
  function dressed(s, outfit, taken) {
    const out = Object.assign({}, s);
    const label = String(s.label || '기본');
    let want = label;
    if (outfit) {
      out.outfit = outfit;
      want = shortLabel(label, outfit);
    } else {
      delete out.outfit;
      want = nameOf(s);
    }
    out.label = freeLabel(want, taken);
    return out;
  }
  /* 한 복장(또는 「복장 없음」)을 통째로 새 복장에 담으면 새 복장이 그 자리를 물려받는다 */
  function orderAfter(state, rest, outfit) {
    const order = groupsOf(state.stands);
    if (order.includes(outfit)) return order;
    const emptied = order.findIndex(name => !rest.some(s => outfitOf(s) === name));
    return emptied < 0 ? order : [...order.slice(0, emptied), outfit, ...order.slice(emptied)];
  }
  function assign(state, indexes, outfit) {
    const goes = (s, i) => indexes.includes(i) && outfitOf(s) !== outfit;
    const order = orderAfter(
      state,
      state.stands.filter((s, i) => !goes(s, i)),
      outfit
    );
    const pack = list => {
      const going = indexes.map(i => list[i]).filter(s => s && outfitOf(s) !== outfit);
      const rest = list.filter(s => !going.includes(s));
      const taken = labelsIn(rest, outfit);
      for (const s of going) {
        const moved = dressed(s, outfit, taken);
        taken.add(moved.label);
        rest.push(moved);
      }
      return rest;
    };
    return edit(state, pack, order);
  }
  /* 끌어 놓기: target 카드의 앞(after = false)이나 뒤로. 다른 복장의 카드 옆이면 그 복장으로 들어간다 */
  function dropAt(state, from, target, after) {
    const list = numbered(state.stands);
    if (from === target || !list[from] || !list[target]) return state;
    const outfit = outfitOf(list[target]);
    const base = outfitOf(list[from]) === outfit ? state : assign(state, [from], outfit);
    return edit(base, rows => {
      const moving = rows.find(s => s.no === list[from].no);
      const rest = rows.filter(s => s !== moving);
      rest.splice(rest.findIndex(s => s.no === list[target].no) + (after ? 1 : 0), 0, moving);
      return rest;
    });
  }
  const neighbor = (list, index, step) => {
    const mates = list.map((s, i) => i).filter(i => outfitOf(list[i]) === outfitOf(list[index]));
    const hit = mates[mates.indexOf(index) + step];
    return hit == null ? -1 : hit;
  };
  function nudge(state, index, step) {
    const target = neighbor(state.stands, index, step);
    return target < 0 ? state : dropAt(state, index, target, step > 0);
  }
  /* 이름순: 「기본」을 맨 앞에 두고 가나다 · 숫자 차례. 복장 안에서만 바꾼다 (outfit = ALL 이면 복장마다) */
  function sortNames(state, outfit) {
    const rank = s => ((s.label || '기본') === '기본' ? 0 : 1);
    const cmp = (a, b) => rank(a) - rank(b) || String(a.label || '').localeCompare(String(b.label || ''), 'ko', { numeric: true });
    return edit(state, list => {
      const hit = s => outfit === ALL || outfitOf(s) === outfit;
      return [...list.filter(s => !hit(s)), ...list.filter(hit).sort(cmp)];
    });
  }
  const renameOutfit = (state, from, to) =>
    edit(
      state,
      list => list.map(s => (outfitOf(s) === from ? Object.assign({}, s, { outfit: to }) : s)),
      groupsOf(state.stands).map(name => (name === from ? to : name))
    );
  /* 복장만 없앤다 — 그림은 「복장 없음」으로 남는다 */
  const dropOutfit = (state, outfit) =>
    assign(
      state,
      state.stands.map((s, i) => i).filter(i => outfitOf(state.stands[i]) === outfit),
      ''
    );
  function moveOutfit(state, outfit, step) {
    const order = groupsOf(state.stands);
    const from = order.indexOf(outfit);
    const to = from + step;
    if (from < 0 || to < 0 || to >= order.length) return state;
    [order[from], order[to]] = [order[to], order[from]];
    return edit(state, list => list, order);
  }
  /* 새 그림 넣기: 그 복장에 같은 이름이 있으면 그림만 바꾸고(rep), 없으면 그 복장의 맨 뒤에 더한다.
     이름이 있는 복장의 이름으로 시작하면(「사복 웃음」) 고른 복장이 무엇이든 그 복장의 「웃음」으로 본다 */
  function put(state, item, outfit) {
    const list = state.stands;
    const label = String(item.label || '').trim() || '기본';
    const called = outfits(list)
      .sort((a, b) => b.length - a.length)
      .find(name => label === name || label.startsWith(name + ' '));
    const into = called || outfit;
    const short = called ? shortLabel(label, called) : label;
    const hit = list.findIndex(s => outfitOf(s) === into && [label, short].includes(s.label || ''));
    if (hit >= 0) return { stands: list.map((s, i) => (i === hit ? Object.assign({}, s, { src: item.src }) : s)), active: state.active, rep: true };
    const added = Object.assign({}, item, { label: short }, into ? { outfit: into } : {});
    /* 순서도 복장도 안 건드린 목록에는 번호를 새로 달지 않는다 */
    if (!into && !list.some(s => outfitOf(s) || s.no != null)) return { stands: [...list, added], active: state.active, rep: false };
    const next = edit(state, rows => [...rows, added]);
    return { stands: numbered(next.stands), active: next.active, rep: false };
  }
  const remove = (state, index) => edit(state, list => list.filter((s, i) => i !== index));
  /* 다른 곳에서 새로 받은 목록에서, 지금 쓰던 그림의 자리 */
  function follow(oldList, active, list) {
    if (active < 0) return active;
    const on = (oldList || [])[active];
    const hit = on ? (list || []).findIndex(s => s.src === on.src) : -1;
    return hit >= 0 ? hit : Math.max(0, Math.min(active, (list || []).length - 1));
  }
  /* 순서 · 복장이 같은지 볼 때 쓰는 글자 */
  const signature = list => (list || []).map(s => `${outfitOf(s)}/${s.label || ''}=${s.src || ''}`).join('|');

  /* ----- 고르는 화면: 복장 탭 (표정 고르기 창 · 시트 미리 보기) -----
     [data-offilter] 안에 filterBar 와 칸들(itemAttr)을 두면 탭을 누를 때 그 복장의 칸만 보인다. 복장이 없으면 탭도 없다 */
  const chip = (attr, name, count, on) =>
    `<button type="button" class="ofchip ${on ? 'on' : ''}" ${attr}="${esc(name)}" aria-pressed="${on}">${name === ALL ? '전체' : esc(name || NO_OUTFIT)}<small>${count}</small></button>`;
  const countOf = (list, name) => (name === ALL ? list.length : list.filter(s => outfitOf(s) === name).length);
  function filterBar(list, active) {
    if (!outfits(list).length) return '';
    const now = outfitNow(list, active);
    return `<div class="ofrow offbar">${[...groupsOf(list), ALL].map(name => chip('data-offtab', name, countOf(list, name), name === now)).join('')}</div>`;
  }
  const itemAttr = (list, active, index) =>
    outfits(list).length ? `data-ofname="${esc(outfitOf(list[index]))}" ${outfitOf(list[index]) === outfitNow(list, active) ? '' : 'hidden'}` : '';
  function applyFilter(box) {
    const on = box.querySelector('.offbar .on');
    if (!on) return;
    const name = on.dataset.offtab;
    box.querySelectorAll('[data-ofname]').forEach(item => (item.hidden = name !== ALL && item.dataset.ofname !== name));
  }
  document.addEventListener('click', e => {
    const tab = e.target.closest && e.target.closest('[data-offtab]');
    const box = tab && tab.closest('[data-offilter]');
    if (!box) return;
    tab.parentElement.querySelectorAll('[data-offtab]').forEach(b => {
      b.classList.toggle('on', b === tab);
      b.setAttribute('aria-pressed', b === tab);
    });
    applyFilter(box);
  });

  /* ----- 고치는 화면: 위의 줄(bar) · 카드 묶음(grid) · 카드 아래의 단추(tools) -----
     보던 탭 · 고른 그림은 인물(key)마다 이 화면에서만 기억한다 */
  const VIEWS = {};
  const viewOf = key => (VIEWS[key] = VIEWS[key] || { tab: null, editing: false, picked: new Set(), fresh: [], undo: null });
  /* 창을 닫을 때: 다음에 열면 지금 복장부터 보이게 */
  const forget = key => void delete VIEWS[key];
  function tabOf(key, state) {
    const v = viewOf(key);
    v.fresh = v.fresh.filter(name => !outfits(state.stands).includes(name));
    if (!outfits(state.stands).length && !v.fresh.length) return ALL;
    if (v.tab === ALL || groupsOf(state.stands).includes(v.tab) || v.fresh.includes(v.tab)) return v.tab;
    return outfitNow(state.stands, state.active);
  }
  /* 새로 올리는 그림이 들어갈 복장 */
  const uploadTo = (key, state) => (tabOf(key, state) === ALL ? '' : tabOf(key, state));
  const pickedIn = (v, list) => list.map((s, i) => i).filter(i => v.picked.has(list[i].src));
  const srcsOf = list =>
    list
      .map(s => s.src)
      .sort()
      .join('|');
  const canUndo = (v, state) => !!v.undo && srcsOf(v.undo.stands) === srcsOf(state.stands);

  function outfitRow(list, name, index, all) {
    return `<div class="ofline"><button type="button" class="ofbtn" data-of="ofup" data-name="${esc(name)}" ${index ? '' : 'disabled'} aria-label="${esc(name)} 앞으로">▲</button><button type="button" class="ofbtn" data-of="ofdown" data-name="${esc(name)}" ${index < all - 1 ? '' : 'disabled'} aria-label="${esc(name)} 뒤로">▼</button><input type="text" data-ofrename="${esc(name)}" value="${esc(name)}" maxlength="20" aria-label="복장 이름"><small>${countOf(list, name)}장</small><button type="button" class="ofbtn" data-of="ofdel" data-name="${esc(name)}" title="복장만 없애요 — 그림은 「${NO_OUTFIT}」으로 남아요">복장 없애기</button></div>`;
  }
  function panel(v, state) {
    const list = state.stands;
    const has = groupsOf(list).filter(Boolean);
    const names = [...has, ...v.fresh];
    const n = pickedIn(v, list).length;
    const into = [...names, ...(list.some(s => outfitOf(s)) ? [''] : [])];
    return `<div class="ofpanel">
    ${names.length ? `<div class="oflines">${names.map((name, i) => (i < has.length ? outfitRow(list, name, i, has.length) : outfitRow(list, name, 0, 1))).join('')}</div>` : ''}
    <div class="ofrow"><input type="text" data-ofnew maxlength="20" placeholder="새 복장 이름" aria-label="새 복장 이름"><button type="button" class="ofbtn ${n && v.fresh.length ? '' : 'pri'}" data-of="ofadd">${n ? `고른 ${n}장으로 복장 만들기` : '복장 만들기'}</button></div>
    <div class="ofrow ofpickrow"><b>${n ? `${n}장 고름` : '아래 그림을 눌러서 고르기'}</b><button type="button" class="ofbtn" data-of="pickall">${n ? '고르기 풀기' : '보이는 것 모두'}</button>${
      n
        ? into
            .map(
              name =>
                `<button type="button" class="ofbtn ${v.fresh.includes(name) ? 'pri' : ''}" data-of="into" data-name="${esc(name)}">→ ${esc(name || NO_OUTFIT)}</button>`
            )
            .join('')
        : ''
    }</div></div>`;
  }
  function bar(key, state) {
    const v = viewOf(key);
    const list = state.stands;
    if (!list.length && !v.fresh.length) return '';
    const tab = tabOf(key, state);
    const names = [...groupsOf(list), ...v.fresh];
    const chips =
      outfits(list).length || v.fresh.length ? [...names, ALL].map(name => chip('data-oftab', name, countOf(list, name), name === tab)) : [];
    return `<div class="ofbar"><div class="ofrow">${chips.join('')}<span class="ofgap"></span>${canUndo(v, state) ? '<button type="button" class="ofbtn" data-of="undo">↶ 되돌리기</button>' : ''}<button type="button" class="ofbtn" data-of="sort" title="「기본」을 맨 앞에 두고 이름순으로">이름순</button><button type="button" class="ofbtn ${v.editing ? 'on' : ''}" data-of="editing" aria-pressed="${v.editing}">복장 편집</button></div>${v.editing ? panel(v, state) : ''}</div>`;
  }
  function grid(key, state, card) {
    const list = state.stands;
    const tab = tabOf(key, state);
    if (tab !== ALL && !countOf(list, tab)) return '<div class="ofempty">아직 이 복장의 그림이 없어요. 지금 올리면 이 복장으로 들어가요.</div>';
    const heads = tab === ALL && outfits(list).length > 0;
    return groupsOf(list)
      .filter(name => tab === ALL || name === tab)
      .map(name => {
        const cards = list.map((s, i) => (outfitOf(s) === name ? card(s, i) : '')).join('');
        return (heads ? `<div class="ofhead">${esc(name || NO_OUTFIT)}<small>${countOf(list, name)}장</small></div>` : '') + cards;
      })
      .join('');
  }
  const cardAttr = (key, state, index) =>
    `data-ofi="${index}"${viewOf(key).editing ? ` data-ofpicked="${viewOf(key).picked.has(state.stands[index].src) ? 1 : 0}"` : ''}`;
  function tools(key, state, index) {
    if (viewOf(key).editing || state.stands.length < 2) return '';
    const step = (kind, sign, mark, word) =>
      `<button type="button" class="ofbtn" data-of="${kind}" data-i="${index}" ${neighbor(state.stands, index, sign) < 0 ? 'disabled' : ''} title="${word}" aria-label="${word}">${mark}</button>`;
    return `<div class="oftools">${step('prev', -1, '◀', '한 칸 앞으로')}${step('next', 1, '▶', '한 칸 뒤로')}</div>`;
  }

  /* 단추마다 하는 일. ctx = {v, state, tab, name, index, root, host} → 바뀐 {stands, active} 를 돌려주면 저장하고, 안 돌려주면 다시 그리기만 */
  const ACTIONS = {
    prev: c => nudge(c.state, c.index, -1),
    next: c => nudge(c.state, c.index, 1),
    sort: c => sortNames(c.state, c.tab),
    undo: c => c.v.undo,
    editing: c => {
      c.v.editing = !c.v.editing;
      c.v.picked.clear();
      c.v.tab = c.v.editing ? ALL : null;
    },
    pickall: c => {
      if (pickedIn(c.v, c.state.stands).length) return c.v.picked.clear();
      c.state.stands.filter(s => c.tab === ALL || outfitOf(s) === c.tab).forEach(s => c.v.picked.add(s.src));
    },
    into: c => {
      const next = assign(c.state, pickedIn(c.v, c.state.stands), c.name);
      c.v.picked.clear();
      return next;
    },
    ofadd: c => addOutfit(c),
    ofup: c => moveOutfit(c.state, c.name, -1),
    ofdown: c => moveOutfit(c.state, c.name, 1),
    ofdel: c => {
      c.v.fresh = c.v.fresh.filter(name => name !== c.name);
      return outfits(c.state.stands).includes(c.name) ? dropOutfit(c.state, c.name) : undefined;
    }
  };
  function nameProblem(v, list, name) {
    if (!name || name === ALL) return '복장 이름을 적어 주세요';
    return outfits(list).includes(name) || v.fresh.includes(name) ? `「${name}」 복장이 이미 있어요` : '';
  }
  /* 고른 그림이 있으면 바로 담고, 없으면 빈 복장을 만들며 이름이 그 말로 시작하는 그림(「사복 웃음」)을 미리 골라 준다 */
  function addOutfit(c) {
    const input = c.root.querySelector('[data-ofnew]');
    const name = input.value.trim();
    const bad = nameProblem(c.v, c.state.stands, name);
    if (bad) return void c.host.toast(bad);
    const picked = pickedIn(c.v, c.state.stands);
    if (picked.length) {
      c.v.picked.clear();
      return assign(c.state, picked, name);
    }
    c.v.fresh.push(name);
    c.state.stands.filter(s => !outfitOf(s) && String(s.label || '').startsWith(name)).forEach(s => c.v.picked.add(s.src));
  }

  /* host = {key, get(): {stands, active}, set({stands, active}): 저장하고 다시 그리기, redraw(): 다시 그리기만, toast(글)}.
     root 는 다시 그려도 남아 있는 요소여야 한다. 카드에는 cardAttr, 그림 자리에는 data-ofpic 을 붙인다 */
  function bind(root, host) {
    const commit = next => {
      const state = host.get();
      if (!next || signature(next.stands) === signature(state.stands)) return host.redraw();
      viewOf(host.key).undo = next === viewOf(host.key).undo ? null : { stands: state.stands.slice(), active: state.active };
      host.set({ stands: next.stands, active: next.active });
    };
    const run = button => {
      const v = viewOf(host.key);
      const state = host.get();
      const kind = button.dataset.of;
      const index = +button.dataset.i;
      const no = kind === 'prev' || kind === 'next' ? noOf(state.stands, index) : null;
      commit(ACTIONS[kind]({ v, state, tab: tabOf(host.key, state), name: button.dataset.name, index, root, host }));
      if (no == null) return;
      const again = root.querySelector(`[data-of="${kind}"][data-i="${at(host.get().stands, no)}"]`);
      if (again) again.focus({ preventScroll: false });
    };
    root.addEventListener(
      'click',
      e => {
        const button = e.target.closest('[data-of]');
        const tab = e.target.closest('[data-oftab]');
        const pic = viewOf(host.key).editing && e.target.closest('[data-ofpic]');
        if (!button && !tab && !pic) return;
        e.preventDefault();
        e.stopPropagation();
        if (button) return ACTIONS[button.dataset.of] && !button.disabled && run(button);
        if (tab) viewOf(host.key).tab = tab.dataset.oftab;
        else {
          const { picked } = viewOf(host.key);
          const { src } = host.get().stands[+pic.closest('[data-ofi]').dataset.ofi];
          if (!picked.delete(src)) picked.add(src);
        }
        host.redraw();
      },
      true
    );
    root.addEventListener(
      'change',
      e => {
        const from = e.target.dataset.ofrename;
        if (from == null) return;
        e.stopPropagation();
        const v = viewOf(host.key);
        const { stands } = host.get();
        const to = e.target.value.trim();
        const bad = to === from ? '' : nameProblem(v, stands, to);
        if (bad) host.toast(bad);
        if (bad || to === from) return host.redraw();
        if (v.tab === from) v.tab = to;
        v.fresh = v.fresh.map(name => (name === from ? to : name));
        commit(renameOutfit(host.get(), from, to));
      },
      true
    );
    root.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || e.target.dataset.ofnew == null) return;
      e.preventDefault();
      run(root.querySelector('[data-of="ofadd"]'));
    });
    /* 카드 그림을 브라우저가 파일처럼 끌고 가면 「그림 올리기」 자리가 켜진다 — 카드 안에서는 우리 끌기만 */
    root.addEventListener('dragstart', e => {
      if (e.target.closest && e.target.closest('[data-ofi]')) e.preventDefault();
    });
    root.addEventListener('touchmove', holdStill, { passive: false });
    root.addEventListener('contextmenu', holdStill);
    root.addEventListener('pointerdown', e => dragStart(root, e, (from, spot) => commit(dropOn(host.get(), from, spot))));
  }
  const dropOn = (state, from, spot) => (spot.outfit != null ? assign(state, [from], spot.outfit) : dropAt(state, from, spot.index, spot.after));

  /* ----- 끌기: 카드를 그대로 잡아당긴다 (12-27 망령 「손잡이 말고 그냥 자연스럽게 당기게」) -----
     마우스는 바로. 손가락은 옆으로 당기거나 잠깐 누르고 있으면 들리고, 위아래로 쓸면 그냥 화면이 넘어간다(css 의 touch-action: pan-y) */
  let lifted = false;
  /* 들고 있는 동안에는 화면이 같이 넘어가거나 길게 누르기 메뉴가 뜨지 않게 */
  const holdStill = e => {
    if (lifted) e.preventDefault();
  };
  function grabbed(e) {
    const card = e.target.closest('[data-ofi]');
    if (!card || lifted || !e.isPrimary || e.button || card.dataset.ofpicked != null) return null;
    const pic = e.target.closest('[data-ofpic]');
    const control = e.target.closest('button,input,select,label,a');
    return !control || (pic && control.contains(pic)) ? card : null;
  }
  function spotAt(root, card, x, y) {
    const under = document.elementFromPoint(x, y);
    if (!under || !root.contains(under)) return null;
    const tab = under.closest('[data-oftab]');
    if (tab && tab.dataset.oftab !== ALL) return { el: tab, outfit: tab.dataset.oftab };
    const over = under.closest('[data-ofi]');
    if (!over || over === card) return null;
    const box = over.getBoundingClientRect();
    return { el: over, index: +over.dataset.ofi, after: x > box.left + box.width / 2 };
  }
  function scrollBox(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    }
    return document.scrollingElement;
  }
  function edgeScroll(box, y) {
    const r = box === document.scrollingElement ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect();
    if (y < r.top + SCROLL_EDGE) box.scrollTop -= 14;
    else if (y > r.bottom - SCROLL_EDGE) box.scrollTop += 14;
  }
  function swallowClick() {
    const stop = e => {
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', stop, { capture: true }), 0);
  }
  function dragStart(root, e, drop) {
    const card = grabbed(e);
    if (!card) return;
    const from = +card.dataset.ofi;
    const box = card.getBoundingClientRect();
    const scroller = scrollBox(card);
    let ghost = null;
    let spot = null;
    let last = e;
    const mark = next => {
      if (spot) spot.el.classList.remove('ofbefore', 'ofafter', 'ofover');
      spot = next;
      if (spot) spot.el.classList.add(spot.outfit != null ? 'ofover' : spot.after ? 'ofafter' : 'ofbefore');
    };
    const lift = () => {
      clearTimeout(hold);
      lifted = true;
      ghost = card.cloneNode(true);
      ghost.classList.add('ofghost');
      ghost.style.width = box.width + 'px';
      ghost.style.height = box.height + 'px';
      ghost.style.transformOrigin = `${e.clientX - box.left}px ${e.clientY - box.top}px`;
      card.parentElement.appendChild(ghost);
      card.classList.add('oflifted');
      requestAnimationFrame(tick);
    };
    const tick = () => {
      if (!ghost) return;
      edgeScroll(scroller, last.clientY);
      ghost.style.left = box.left + last.clientX - e.clientX + 'px';
      ghost.style.top = box.top + last.clientY - e.clientY + 'px';
      mark(spotAt(root, card, last.clientX, last.clientY));
      requestAnimationFrame(tick);
    };
    const hold = e.pointerType === 'mouse' ? 0 : setTimeout(lift, HOLD_MS);
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      last = ev;
      const dx = Math.abs(ev.clientX - e.clientX);
      const dy = Math.abs(ev.clientY - e.clientY);
      if (ghost || Math.hypot(dx, dy) <= DRAG_START) return;
      if (ev.pointerType === 'mouse' || dx > dy) lift();
      else end(ev);
    };
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      clearTimeout(hold);
      if (!ghost) return;
      const hit = ev.type === 'pointerup' ? spotAt(root, card, ev.clientX, ev.clientY) : null;
      mark(null);
      ghost.remove();
      ghost = null;
      lifted = false;
      card.classList.remove('oflifted');
      swallowClick();
      if (hit) drop(from, hit);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }

  return {
    outfits,
    outfitOf,
    nameOf,
    at,
    noOf,
    extra,
    find,
    callNames,
    put,
    remove,
    follow,
    signature,
    filterBar,
    itemAttr,
    applyFilter,
    uploadTo,
    forget,
    bar,
    grid,
    cardAttr,
    tools,
    bind,
    assign,
    dropAt,
    nudge,
    sortNames,
    renameOutfit,
    dropOutfit,
    moveOutfit
  };
})();
