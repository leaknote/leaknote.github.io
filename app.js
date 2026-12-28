/* 유출노트 — 공통 스크립트 (인덱스의 '내 유출 점검'·필터·정렬만 담당. 외부 요청 없음) */
(function () {
  'use strict';
  var dataEl = document.getElementById('check-data');
  if (!dataEl) return;

  var DATA;
  try { DATA = JSON.parse(dataEl.textContent); } catch (e) { return; }

  var incidents = DATA.incidents || [];
  var byId = {};
  incidents.forEach(function (inc) { byId[inc.id] = inc; });
  var tagMap = DATA.tagMap || {};
  var STORAGE_KEY = DATA.storageKey || 'yuchulnote.checked.v1';
  var nKnown = incidents.filter(function (inc) { return inc.leakConfirmed; }).length;
  var SUMMARY_WARN = '<p class="summary-warn">' + esc(DATA.siteWarn || '이 목록에 없어도 안전하다는 뜻이 아닙니다. 공식 채널에서 직접 확인하세요.') + '</p>' +
    '<p class="summary-scope">' + esc(DATA.scopeNote || '') + '</p>';

  var state = { cat: 'all', query: '', sort: 'date-desc', checked: {}, flag: null };
  var checkedCount = 0;

  // ---------- DOM ----------
  var qInput = document.getElementById('q');
  var qClear = document.getElementById('q-clear');
  var sortSel = document.getElementById('sort');
  var chipBtns = Array.prototype.slice.call(document.querySelectorAll('.chips .chip'));
  var flagLinks = Array.prototype.slice.call(document.querySelectorAll('[data-flag]'));
  var flagBar = document.getElementById('flag-bar');
  var flagBarText = document.getElementById('flag-bar-text');
  var flagClear = document.getElementById('flag-clear');
  var FLAG_LABEL = { sue: '소송 진행·제기된 사고', considering: '소송 검토 중(소송 제기 전 단계) 사고', comp: '보상 확정 사고' };
  var checklist = document.getElementById('checklist');
  var checklistCount = document.getElementById('checklist-count');
  var checkedBadge = document.getElementById('checked-badge');
  var checkEmpty = document.getElementById('check-empty');
  var checkInputs = Array.prototype.slice.call(document.querySelectorAll('#check-grid input[type="checkbox"]'));
  var checkLabels = checkInputs.map(function (i) { return i.closest('.check-item'); });
  var cardItems = Array.prototype.slice.call(document.querySelectorAll('#card-list .card-item'));
  var cardList = document.getElementById('card-list');
  var listEmpty = document.getElementById('list-empty');
  var resultCount = document.getElementById('result-count');
  var resetBtn = document.getElementById('reset-filters');
  var summaryEl = document.getElementById('check-summary');
  var summaryBody = document.getElementById('summary-body');
  var summaryLive = document.getElementById('summary-live');

  // ---------- 유틸 ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function normalize(s) { return String(s).toLowerCase().replace(/\s+/g, ''); }
  function tagsOf(item) { return tagMap[item] || []; }

  // ---------- 저장 ----------
  function loadChecked() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        arr.forEach(function (id) { if (byId[id]) state.checked[id] = true; });
      }
    } catch (e) { /* localStorage 사용 불가 시 메모리만 사용 */ }
  }
  function saveChecked() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.keys(state.checked)));
    } catch (e) {}
  }

  // ---------- 필터·정렬 ----------
  function hasFlag(el) {
    if (!state.flag) return true;
    return (' ' + (el.dataset.flags || '') + ' ').indexOf(' ' + state.flag + ' ') !== -1;
  }
  function applyFilters() {
    var q = state.query, cat = state.cat;
    var shownCards = 0, shownChecks = 0;
    cardItems.forEach(function (li) {
      var card = li.firstElementChild;
      var ok = (cat === 'all' || card.dataset.cat === cat) && (!q || card.dataset.search.indexOf(q) !== -1) && hasFlag(card);
      li.hidden = !ok;
      if (ok) shownCards++;
    });
    checkLabels.forEach(function (label) {
      var ok = (cat === 'all' || label.dataset.cat === cat) && (!q || label.dataset.search.indexOf(q) !== -1) && hasFlag(label);
      label.hidden = !ok;
      if (ok) shownChecks++;
    });
    flagLinks.forEach(function (a) {
      a.setAttribute('aria-pressed', state.flag === a.dataset.flag ? 'true' : 'false');
    });
    if (flagBar) {
      if (state.flag) {
        flagBar.hidden = false;
        flagBarText.textContent = FLAG_LABEL[state.flag] + '만 보는 중 — ' + shownCards + '건';
      } else {
        flagBar.hidden = true;
      }
    }

    listEmpty.hidden = shownCards > 0;
    checkEmpty.hidden = shownChecks > 0;
    if (q || cat !== 'all' || state.flag) {
      resultCount.innerHTML = '조건에 맞는 사고 <strong>' + shownCards + '</strong>건';
      checklistCount.textContent = incidents.length + '곳 중 ' + shownChecks + '곳';
    } else {
      resultCount.innerHTML = '전체 <strong>' + incidents.length + '</strong>건 <span class="rc-sub">(확정·보도 ' + nKnown + ' · 미확인 ' + (incidents.length - nKnown) + ')</span>';
      checklistCount.textContent = '전체 ' + incidents.length + '곳';
    }
    if (q && !checklist.open) checklist.open = true;
  }

  function applySort() {
    if (!cardList) return;
    var items = Array.prototype.slice.call(cardList.children);
    items.sort(function (a, b) {
      var ca = byId[a.dataset.id], cb = byId[b.dataset.id];
      if (!ca || !cb) return 0;
      if (state.sort === 'scale-desc') {
        var sa = ca.scaleNum == null ? -1 : ca.scaleNum;
        var sb = cb.scaleNum == null ? -1 : cb.scaleNum;
        if (sa !== sb) return sb - sa;
      }
      if (ca.date !== cb.date) return ca.date < cb.date ? 1 : -1;
      return 0;
    });
    items.forEach(function (li) { cardList.appendChild(li); });
  }

  function setCategory(cat) {
    state.cat = cat;
    chipBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.cat === cat ? 'true' : 'false');
    });
    applyFilters();
  }

  function setQueryFromInput() {
    state.query = normalize(qInput.value);
    qClear.hidden = qInput.value.length === 0;
    applyFilters();
  }

  // ---------- 체크 상태 ----------
  function setChecked(id, on) {
    if (!byId[id]) return;
    if (on) state.checked[id] = true; else delete state.checked[id];
    var input = null;
    for (var i = 0; i < checkInputs.length; i++) {
      if (checkInputs[i].dataset.id === id) { input = checkInputs[i]; break; }
    }
    if (input) {
      input.checked = !!on;
      var lab = input.closest('.check-item');
      if (lab) lab.classList.toggle('is-checked', !!on);
    }
    saveChecked();
    renderSummary();
  }

  function clearAll() {
    state.checked = {};
    checkInputs.forEach(function (inp) {
      inp.checked = false;
      var lab = inp.closest('.check-item');
      if (lab) lab.classList.remove('is-checked');
    });
    saveChecked();
    renderSummary();
  }

  // ---------- 요약 계산 ----------
  function unionOf(items) {
    var counts = {};
    items.forEach(function (inc) {
      (inc.items || []).forEach(function (it) {
        if (tagsOf(it).indexOf('unknown') !== -1) return;
        counts[it] = (counts[it] || 0) + 1;
      });
    });
    return Object.keys(counts).map(function (k) { return [k, counts[k]]; })
      .sort(function (a, b) {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0], 'ko');
      });
  }

  function pickActions(tags) {
    var has = function (t) { return Object.prototype.hasOwnProperty.call(tags, t); };
    var specific = (DATA.rules || []).filter(function (r) {
      if ((r.unless || []).some(has)) return false;
      return (r.tags || []).some(has);
    }).sort(function (a, b) { return a.priority - b.priority; }).slice(0, 3);
    if (specific.length < 3) {
      (DATA.defaults || []).forEach(function (d) {
        if (specific.length >= 3) return;
        if ((d.avoid || []).some(has)) return;
        specific.push(d);
      });
    }
    return specific.slice(0, 3);
  }

  function renderSummary() {
    var ids = incidents.map(function (inc) { return inc.id; }).filter(function (id) { return state.checked[id]; });
    var chosen = ids.map(function (id) { return byId[id]; });
    var confirmed = chosen.filter(function (inc) { return inc.leakConfirmed; });
    var unconfirmed = chosen.filter(function (inc) { return !inc.leakConfirmed; });
    var N = chosen.length, M = confirmed.length;

    checkedCount = N;
    if (checkedBadge) {
      checkedBadge.hidden = N === 0;
      checkedBadge.textContent = N + '곳 체크';
    }
    if (summaryLive) {
      summaryLive.textContent = N === 0 ? '체크한 서비스 없음' : '체크한 ' + N + '곳 중 ' + M + '곳에서 유출';
    }

    if (N === 0) {
      summaryEl.classList.remove('has-result');
      summaryBody.innerHTML =
        '<p class="summary-empty"><strong>아직 체크한 서비스가 없습니다.</strong> 아래 체크리스트에서 내가 쓰는 서비스를 골라 보세요.</p>' +
        '<p class="summary-sub">체크한 내용은 이 브라우저에만 저장되며 서버로 전송되지 않습니다.</p>' + SUMMARY_WARN;
      return;
    }

    summaryEl.classList.add('has-result');
    var html = '';
    html += '<p class="summary-headline">체크한 <strong>' + N + '</strong>곳 중 <strong>' + M + '</strong>곳에서 유출</p>';
    if (unconfirmed.length) {
      html += '<p class="summary-sub">유출 여부가 확인되지 않은 곳: ' +
        unconfirmed.map(function (inc) { return esc(inc.name); }).join(', ') +
        ' — 유출 항목 계산에서 제외했습니다.</p>';
    }

    // 유출 항목 합집합
    var union = unionOf(confirmed);
    var tagSet = {};
    union.forEach(function (pair) {
      tagsOf(pair[0]).forEach(function (t) { tagSet[t] = true; });
    });
    if (union.length) {
      html += '<div class="summary-block"><h3>유출 항목 합집합 <span class="hint">숫자는 유출된 체크 서비스 수</span></h3><ul class="item-tags">';
      union.forEach(function (pair) {
        var tags = tagsOf(pair[0]);
        var sensitive = tags.some(function (t) { return ['rrn', 'card', 'account', 'password', 'idcard', 'usim'].indexOf(t) !== -1; });
        html += '<li class="item-tag' + (sensitive ? ' is-sensitive' : '') + '">' + esc(pair[0]) +
          ' <span class="cnt">' + pair[1] + '</span></li>';
      });
      html += '</ul></div>';
    }

    // 지금 할 일 3단계
    var actions = pickActions(tagSet);
    html += '<div class="summary-block"><h3>지금 할 일 3단계</h3><ol class="steps steps--compact">';
    actions.forEach(function (a, i) {
      html += '<li><span class="num" aria-hidden="true">' + (i + 1) + '</span><div class="step-body">' +
        '<p class="step-title">' + esc(a.title) + '</p>' +
        '<p class="step-desc">' + esc(a.body) + '</p></div></li>';
    });
    html += '</ol>';

    // 필요한 채널 링크(중복 제거)
    var links = [], seen = {};
    actions.forEach(function (a) {
      (a.links || []).forEach(function (l) {
        if (!seen[l.url]) { seen[l.url] = true; links.push(l); }
      });
    });
    html += '<div class="summary-links">';
    if (links.length) {
      html += '<span class="label">바로 가기</span>';
      links.forEach(function (l) {
        html += '<a class="step-link" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + '<span class="ext" aria-hidden="true">↗</span></a>';
      });
    }
    html += '<a class="step-link step-link--primary" href="#channels">공식 확인 채널 보기 →</a>';
    html += '</div></div>';

    // 체크한 서비스
    html += '<div class="summary-block"><h3>체크한 서비스</h3><div class="checked-chips">';
    chosen.forEach(function (inc) {
      html += '<span class="checked-chip"><a href="incident/' + esc(inc.id) + '.html">' + esc(inc.name) + '</a>' +
        '<button type="button" data-uncheck="' + esc(inc.id) + '" aria-label="' + esc(inc.name) + ' 체크 해제">✕</button></span>';
    });
    html += '</div><button type="button" class="btn btn-outline" id="clear-checked" style="min-height:44px">체크 모두 지우기</button></div>';

    summaryBody.innerHTML = html;
    summaryBody.insertAdjacentHTML('beforeend', SUMMARY_WARN);
  }

  // ---------- 초기화 ----------
  loadChecked();
  checkInputs.forEach(function (inp) {
    var on = !!state.checked[inp.dataset.id];
    inp.checked = on;
    var lab = inp.closest('.check-item');
    if (lab) lab.classList.toggle('is-checked', on);
  });

  qInput.addEventListener('input', setQueryFromInput);
  qClear.addEventListener('click', function () {
    qInput.value = '';
    setQueryFromInput();
    qInput.focus();
  });
  chipBtns.forEach(function (b) {
    b.addEventListener('click', function () { setCategory(b.dataset.cat); });
  });
  flagLinks.forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      var f = a.dataset.flag;
      state.flag = (state.flag === f) ? null : f;
      applyFilters();
      if (state.flag) {
        var target = document.getElementById('incidents');
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
  if (flagClear) flagClear.addEventListener('click', function () {
    state.flag = null;
    applyFilters();
  });
  sortSel.addEventListener('change', function () { state.sort = sortSel.value; applySort(); });
  checklist.addEventListener('change', function (ev) {
    var inp = ev.target;
    if (!inp || inp.type !== 'checkbox') return;
    setChecked(inp.dataset.id, inp.checked);
  });
  summaryEl.addEventListener('click', function (ev) {
    var un = ev.target.closest ? ev.target.closest('[data-uncheck]') : null;
    if (un) { setChecked(un.getAttribute('data-uncheck'), false); return; }
    if (ev.target.closest && ev.target.closest('#clear-checked')) clearAll();
  });
  resetBtn.addEventListener('click', function () {
    qInput.value = '';
    state.query = '';
    qClear.hidden = true;
    state.flag = null;
    setCategory('all');
    renderSummary && null;
  });

  applySort();
  applyFilters();
  renderSummary();
})();

/* 상세 페이지 '지금 할 일 3단계' 완료 표시 — localStorage(yuchulnote.steps.v1)에만 저장 */
(function () {
  var stepsList = document.querySelector('.steps[data-incident]');
  if (!stepsList) return;
  var KEY = 'yuchulnote.steps.v1';
  var id = stepsList.getAttribute('data-incident');
  var all = {};
  try { all = JSON.parse(window.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { all = {}; }
  var done = all[id] || {};
  var boxes = Array.prototype.slice.call(stepsList.querySelectorAll('.step-check'));
  var progress = document.getElementById('steps-progress');
  function updateProgress() {
    if (!progress) return;
    var n = boxes.filter(function (b) { return b.checked; }).length;
    progress.textContent = n ? ('완료 ' + n + '/' + boxes.length) : '';
  }
  boxes.forEach(function (box) {
    var k = box.getAttribute('data-step');
    box.checked = !!done[k];
    var item = box.closest('.step-item');
    if (item) item.classList.toggle('is-done', box.checked);
    box.addEventListener('change', function () {
      if (box.checked) done[k] = true; else delete done[k];
      all[id] = done;
      if (item) item.classList.toggle('is-done', box.checked);
      try { window.localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
      updateProgress();
    });
  });
  updateProgress();
})();

/* 푸터 번역 링크(English · 日本語) — 현재 페이지 경로를 Google 번역 프록시 주소에 반영 */
(function () {
  var links = document.querySelectorAll('.footer-tr a[data-tr-lang]');
  if (!links.length) return;
  var path = location.pathname.replace(/^\/+/, '');
  for (var i = 0; i < links.length; i++) {
    var lang = links[i].getAttribute('data-tr-lang');
    links[i].href = 'https://leaknote-github-io.translate.goog/' + path + location.search +
      (location.search ? '&' : '?') + '_x_tr_sl=ko&_x_tr_tl=' + lang + '&_x_tr_hl=ko';
  }
})();

/* 상세 페이지 ‘업체에 보낼 문의문 초안’ 복사 (2026-12-29) — navigator.clipboard 우선, 실패 시 선택 복사 후 안내 */
(function () {
  var btn = document.querySelector('[data-copy-target]');
  if (!btn) return;
  var target = document.getElementById(btn.getAttribute('data-copy-target'));
  var status = document.getElementById('copy-status');
  if (!target) return;
  var label = btn.textContent;
  function say(msg) { if (status) status.textContent = msg; }
  function fallbackCopy() {
    try {
      var range = document.createRange();
      range.selectNodeContents(target);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      var ok = document.execCommand && document.execCommand('copy');
      sel.removeAllRanges();
      return !!ok;
    } catch (e) { return false; }
  }
  function done() {
    say('문의문을 복사했습니다. 업체 고객센터에 붙여넣어 보내세요.');
    btn.textContent = '복사됨 ✓';
    window.setTimeout(function () { btn.textContent = label; }, 2500);
  }
  function fail() {
    say('자동 복사가 되지 않았습니다. 문의문을 길게 눌러 전체 선택한 뒤 복사해 주세요.');
  }
  btn.addEventListener('click', function () {
    var text = target.textContent || '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { if (fallbackCopy()) done(); else fail(); });
    } else if (fallbackCopy()) {
      done();
    } else {
      fail();
    }
  });
})();

/* 상세 페이지 반응 3버튼(당연/부족/분노) — localStorage(yuchulnote.reaction.v1)에만 저장, 전송 없음 (2026-12-29) */
(function () {
  var group = document.querySelector('.reaction-btns[data-incident]');
  if (!group) return;
  var KEY = 'yuchulnote.reaction.v1';
  var id = group.getAttribute('data-incident');
  var status = document.getElementById('reaction-status');
  var all = {};
  try { all = JSON.parse(window.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { all = {}; }
  var btns = Array.prototype.slice.call(group.querySelectorAll('.reaction-btn'));
  function paint(val) {
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-reaction') === val ? 'true' : 'false');
    });
  }
  paint(all[id] || null);
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-reaction');
      if (all[id] === v) {
        delete all[id];
        paint(null);
        if (status) status.textContent = '선택을 취소했습니다.';
      } else {
        all[id] = v;
        paint(v);
        if (status) status.textContent = '‘' + v + '’으로 저장했습니다. 이 브라우저에만 저장되며 어디로도 전송되지 않습니다.';
      }
      try { window.localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
    });
  });
})();
