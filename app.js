/* ═══════════════════════════════════════════════════════════════════════
   동씨침 정통 처방툴 — 앞문(app.js)

   이 파일에는 혈위·처방 데이터가 없습니다. 검색어와 필터만 서버로 보내고,
   서버(서울 Edge Function `dongssi`)가 만든 HTML 조각을 그립니다.
   배포 때 CFG.url 만 실제 함수 주소로 바꾸면 됩니다. 키는 넣지 않습니다.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CFG = window.DONGSSI_CFG || { url: '/functions/v1/dongssi' };

  var state = {
    tab: 'recipes',
    q: { recipes: '', points: '' },
    group: '',
    part: '',
    meta: null,
    token: { recipes: 0, points: 0 }
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function api(mode, payload) {
    var body = Object.assign({ mode: mode }, payload || {});
    return fetch(CFG.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.json().then(function (j) {
        if (!res.ok || !j.ok) {
          var msg = (j && j.error && j.error.message) || '자료를 불러오지 못했습니다.';
          throw new Error(msg);
        }
        return j;
      });
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, ms);
    };
  }

  function isWide() { return window.matchMedia('(min-width: 1080px)').matches; }

  /* ── 읽기 도구(Reader) 방지 ───────────────────────────────────
     Safari 는 <p>·<article>·<section> 같은 글(기사) 태그가 쌓인
     페이지를 글 페이지로 보고 읽기 도구로 넘긴다. 서버가 보내는
     화면 조각도 넣기 전에 같은 태그를 div 로 바꿔, 문서 안에
     글 태그가 하나도 남지 않게 한다. 클래스·글자·링크는 그대로라
     화면은 100% 같다. */
  var ARTICLE_TAGS = { ARTICLE: 1, SECTION: 1, ASIDE: 1, HEADER: 1, FOOTER: 1, P: 1 };

  function deArticle(root) {
    if (!root || !root.querySelectorAll) return root;
    $$('article, section, aside, header, footer, p', root).forEach(function (old) {
      if (!ARTICLE_TAGS[old.tagName]) return;
      var box = document.createElement('div');
      for (var i = 0; i < old.attributes.length; i++) {
        box.setAttribute(old.attributes[i].name, old.attributes[i].value);
      }
      if (old.tagName === 'P') box.classList.add('tx');
      while (old.firstChild) box.appendChild(old.firstChild);
      old.parentNode.replaceChild(box, old);
    });
    return root;
  }

  function setHTML(el, html) {
    el.innerHTML = html;
    return deArticle(el);
  }

  /* ── 초기 ───────────────────────────────────────────────────── */
  function init() {
    bindTabs();
    bindSearch();
    bindSheet();
    bindHomeScreen();

    api('meta').then(function (res) {
      state.meta = res.data;
      paintMeta();
      paintFilters();
      loadRecipes();
      if (state.tab === 'points') loadPoints();
      if (state.tab === 'guide') loadGuide();
      handleHash();
    }).catch(function (e) {
      $('#metaLine').textContent = '자료를 불러오지 못했습니다';
      setHTML($('#recipeResults'), errorBox(e));
      $('#recipeResults').setAttribute('aria-busy', 'false');
    });

    api('banner').then(function (res) {
      setHTML($('#bannerSlot'), res.html);
      var funnel = $('#bannerSlot .funnel');
      if (funnel) funnel.classList.add('promo', 'instapaper_hide');   // 읽기 도구가 고르지 않는 블록으로 표시
    }).catch(function () { /* 안내 카드는 없어도 된다 */ });
  }

  function paintMeta() {
    var m = state.meta;
    $('#metaLine').innerHTML = '수록 <b>' + m.points + '혈</b> · 증상 처방 <b>' + m.recipes + '개</b><br>'
      + esc(m.edition || '1973년 수정판');
  }

  function paintFilters() {
    var g = [{ id: '', label: '전체', count: state.meta.recipes }].concat(state.meta.groups);
    $('#groupChips').innerHTML = g.map(function (x) {
      return '<button type="button" class="chipbtn' + (state.group === x.id ? ' is-active' : '') + '"'
        + ' data-group="' + esc(x.id) + '" title="' + esc(x.hint || '') + '">'
        + esc(x.label) + '<span class="n">' + x.count + '</span></button>';
    }).join('');

    var p = [{ id: '', label: '전 부위', count: state.meta.points }].concat(state.meta.parts);
    $('#partChips').innerHTML = p.map(function (x) {
      return '<button type="button" class="chipbtn' + (state.part === x.id ? ' is-active' : '') + '"'
        + ' data-part="' + esc(x.id) + '" title="' + esc(x.label || '') + '">'
        + esc(x.short || x.label) + '<span class="n">' + x.count + '</span></button>';
    }).join('');

    $('#groupChips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-group]');
      if (!b) return;
      state.group = b.getAttribute('data-group');
      $$('#groupChips .chipbtn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      loadRecipes();
    });
    $('#partChips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-part]');
      if (!b) return;
      state.part = b.getAttribute('data-part');
      $$('#partChips .chipbtn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      loadPoints();
    });
  }

  /* ── 탭 ─────────────────────────────────────────────────────── */
  function bindTabs() {
    $$('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var id = tab.getAttribute('data-tab');
        if (id === state.tab) return;
        state.tab = id;
        $$('.tab').forEach(function (t) {
          var on = t === tab;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        ['recipes', 'points', 'guide'].forEach(function (k) {
          $('#panel-' + k).hidden = k !== id;
        });
        if (id === 'points' && !$('#pointResults').dataset.loaded) loadPoints();
        if (id === 'guide' && !$('#guideBody').dataset.loaded) loadGuide();
        if (id !== 'guide') history.replaceState(null, '', '#' + id);
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      });
    });
  }

  function bindSearch() {
    var runR = debounce(function () { loadRecipes(); }, 140);
    var runP = debounce(function () { loadPoints(); }, 140);

    $('#q-recipes').addEventListener('input', function (e) {
      state.q.recipes = e.target.value;
      runR();
    });
    $('#q-points').addEventListener('input', function (e) {
      state.q.points = e.target.value;
      runP();
    });
    [['#q-recipes', loadRecipes], ['#q-points', loadPoints]].forEach(function (pair) {
      $(pair[0]).addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); pair[1](); }
      });
    });
  }

  /* ── 목록 ───────────────────────────────────────────────────── */
  function busy(el, on) { el.setAttribute('aria-busy', on ? 'true' : 'false'); }

  function skeleton() {
    return '<div class="skeleton" aria-hidden="true">' + new Array(6).fill('<span></span>').join('') + '</div>';
  }

  function errorBox(e) {
    return '<div class="empty"><strong>잠시 불러오지 못했습니다.</strong><p>'
      + esc(e && e.message ? e.message : '연결을 확인해 주세요.') + '</p></div>';
  }

  function loadRecipes() {
    var el = $('#recipeResults');
    var t = ++state.token.recipes;
    busy(el, true);
    el.innerHTML = skeleton();
    api('recipes', { q: state.q.recipes, group: state.group }).then(function (res) {
      if (t !== state.token.recipes) return;
      setHTML(el, res.html);
      el.dataset.loaded = '1';
      busy(el, false);
    }).catch(function (e) {
      if (t !== state.token.recipes) return;
      setHTML(el, errorBox(e));
      busy(el, false);
    });
  }

  function loadPoints() {
    var el = $('#pointResults');
    var t = ++state.token.points;
    busy(el, true);
    el.innerHTML = skeleton();
    api('points', { q: state.q.points, part: state.part }).then(function (res) {
      if (t !== state.token.points) return;
      setHTML(el, res.html);
      el.dataset.loaded = '1';
      busy(el, false);
    }).catch(function (e) {
      if (t !== state.token.points) return;
      setHTML(el, errorBox(e));
      busy(el, false);
    });
  }

  var guideLoaded = false;
  function loadGuide() {
    if (guideLoaded) return;
    var el = $('#guideBody');
    busy(el, true);
    el.innerHTML = '<p class="loading">침법 요약을 불러오는 중입니다…</p>';
    api('guide').then(function (res) {
      setHTML(el, res.html);
      guideLoaded = true;
      busy(el, false);
    }).catch(function (e) {
      setHTML(el, errorBox(e));
      busy(el, false);
    });
  }

  /* ── 상세 열기 ──────────────────────────────────────────────── */
  var sheet = $('#sheet');
  var sheetBody = $('#sheetBody');

  function openPoint(no) {
    api('point', { no: no }).then(function (res) {
      present(res.html, 'point', no);
    }).catch(function (e) { showError(e); });
  }
  function openRecipe(id) {
    api('recipe', { id: id }).then(function (res) {
      present(res.html, 'recipe', id);
    }).catch(function (e) { showError(e); });
  }

  function present(html, kind, key) {
    var side = kind === 'point' ? $('#pointSide') : $('#recipeSide');
    var wide = isWide();
    if (wide && side && !$('#panel-' + (kind === 'point' ? 'points' : 'recipes')).hidden) {
      setHTML(side, html);
      side.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } else {
      setHTML(sheetBody, html);
      $('.sheet-title', sheet).textContent = kind === 'point' ? '혈위 상세' : '처방 상세';
      if (!sheet.open) sheet.showModal();
      sheetBody.scrollTop = 0;
    }
    history.replaceState(null, '', kind === 'point' ? '#p=' + encodeURIComponent(key) : '#r=' + encodeURIComponent(key));
  }

  function showError(e) {
    var box = errorBox(e);
    setHTML(sheetBody, box);
    $('.sheet-title', sheet).textContent = '오류';
    if (!sheet.open) sheet.showModal();
  }

  function bindSheet() {
    $('#sheetClose').addEventListener('click', function () { sheet.close(); });
    sheet.addEventListener('click', function (e) {
      if (e.target === sheet) sheet.close();
    });
    sheet.addEventListener('close', function () {
      if (location.hash.indexOf('#p=') === 0 || location.hash.indexOf('#r=') === 0) {
        history.replaceState(null, '', '#' + state.tab);
      }
    });

    document.addEventListener('click', function (e) {
      var p = e.target.closest('[data-point]');
      if (p) { e.preventDefault(); openPoint(p.getAttribute('data-point')); return; }
      var r = e.target.closest('[data-recipe]');
      if (r) { e.preventDefault(); openRecipe(r.getAttribute('data-recipe')); }
    });
  }

  /* ── 홈 화면에 추가 안내 ─────────────────────────────────────── */
  function bindHomeScreen() {
    var dlg = $('#hsSheet');
    var open = $('#hsOpen');
    if (!dlg || !open) return;
    open.addEventListener('click', function () {
      if (!dlg.open) dlg.showModal();
    });
    $('#hsClose').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) dlg.close();
    });
  }

  function handleHash() {
    var h = location.hash || '';
    var m;
    if ((m = h.match(/^#p=(.+)$/))) {
      openPoint(decodeURIComponent(m[1]));
    } else if ((m = h.match(/^#r=(.+)$/))) {
      openRecipe(decodeURIComponent(m[1]));
    } else if (h === '#points' || h === '#guide') {
      var tab = $('.tab[data-tab="' + h.slice(1) + '"]');
      if (tab) tab.click();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
