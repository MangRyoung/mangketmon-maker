/* PNG 로 찍을 때의 빛깔 고치기 — 제작기 · 웹툴이 같이 쓰는 한 벌(12-14 · 그전엔 maker.js 와 웹툴 sheet_ui.js 에 같은 코드가 따로 있었다).
   OM_PNGFIX(복제 문서, 뿌리) = html2canvas onclone 에서 부른다 · OM_PNGFIX.rgb(값) · OM_PNGFIX.bad(못 읽는 색 함수 찾기). 세션 노트는 js/cardshot.js(color-mix 까지 읽는 다른 판) */
'use strict';
window.OM_PNGFIX = (() => {
  /* html2canvas 1.4 는 color(srgb …) · oklch 같은 새 색 함수를 못 읽는다 (color-mix 의 계산 값이 그 꼴) → 복제본의 계산된 색을 rgba 로 바꿔 넣는다 (::before · ::after 는 규칙으로) */
  const PNG_PROPS = [
    'color',
    'background-color',
    'background-image',
    'border-top-color',
    'border-right-color',
    'border-bottom-color',
    'border-left-color',
    'outline-color',
    'text-decoration-color',
    'box-shadow',
    'text-shadow',
    'fill',
    'stroke'
  ];
  const PNG_BAD = /color\(|oklch\(|oklab\(|\blab\(|\blch\(/;
  function pngRgb(v) {
    v = String(v).replace(
      /color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+%?))?\)/g,
      (_, r, g, b, a) =>
        `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a == null ? 1 : /%$/.test(a) ? parseFloat(a) / 100 : +a})`
    );
    if (PNG_BAD.test(v)) {
      let cx = null;
      try {
        cx = document.createElement('canvas').getContext('2d');
      } catch (e) {}
      v = v.replace(/(color|oklch|oklab|lab|lch)\([^()]*\)/g, m => {
        if (!cx) return 'rgba(0,0,0,0)';
        cx.fillStyle = 'rgba(0,0,0,0)';
        cx.fillStyle = m;
        const f = String(cx.fillStyle);
        return /^(#|rgb)/.test(f) ? f : 'rgba(0,0,0,0)';
      });
    }
    return v;
  }
  function pngFix(cdoc, root) {
    const W = cdoc.defaultView;
    if (!W) return;
    const css = [];
    let n = 0;
    const els = [root, ...root.querySelectorAll('*')];
    for (const el of els) {
      const cs = W.getComputedStyle(el);
      for (const p of PNG_PROPS) {
        const v = cs.getPropertyValue(p);
        if (v && PNG_BAD.test(v)) el.style.setProperty(p, pngRgb(v), 'important');
      }
      for (const ps of ['::before', '::after']) {
        const c2 = W.getComputedStyle(el, ps);
        if (!c2 || c2.content === 'none' || c2.content === 'normal') continue;
        const fx = [];
        for (const p of PNG_PROPS) {
          const v = c2.getPropertyValue(p);
          if (v && PNG_BAD.test(v)) fx.push(`${p}:${pngRgb(v)} !important`);
        }
        if (fx.length) {
          const k = 'pngfx' + n++;
          el.classList.add(k);
          css.push(`.${k}${ps}{${fx.join(';')}}`);
        }
      }
    }
    if (css.length) {
      const s = cdoc.createElement('style');
      s.textContent = css.join('\n');
      cdoc.head.appendChild(s);
    }
  }
  return Object.assign(pngFix, { rgb: pngRgb, bad: PNG_BAD });
})();
