/* ============================================================
   성주희 · 반도체 FAB 33년 — 화면 UI (3D와 무관하게 항상 동작)
   탭 · 역량 패널 · 스크롤 리빌 · 헤더 · 메일 복사
   ============================================================ */
(function () {
  'use strict';

  const CAPS = [
    {
      num: '01',
      title: 'FAB 양산운영',
      short: '생산관리 TFT 리더로서 라인 셋업과 Ramp-up을 거쳐 월 8만 장 산출 기준의 양산을 안정화하고, 생산 인원 380명의 조직과 EPI(에피택시)부터 EDS(전기적 다이 선별)·WLBI까지 전 공정을 운영했습니다.',
      color: 0x7fc4ff
    },
    {
      num: '02',
      title: '공정·직무교육',
      short: 'FAB 생산 라인의 흐름과 공정 간 연계 원리를 현장 언어로 구조화하여, 신규 입사자와 직무전환 인력이 현장에 즉시 안착하도록 교육합니다.',
      color: 0x62e4ff
    },
    {
      num: '03',
      title: 'ISO·ESG 기준',
      short: 'ISO 9001·14001·45001 선임심사원 및 ESG 심사원 자격을 바탕으로, 현장 운영 프로세스가 국제 표준과 안전·환경 기준에 부합하는지 점검합니다.',
      color: 0xd8b673
    },
    {
      num: '04',
      title: '생산혁신 현장적용',
      short: '현장 작업자 VOC(현장 개선 요청)와 공정 지표에서 병목을 도출하고, 캐파 증대·자재 구조 개선·업무 전산화를 통해 측정 가능한 생산성 향상과 원가절감으로 연결합니다.',
      color: 0xc3d3e4
    }
  ];
  window.__CAPS = CAPS;

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const focusCard = document.getElementById('focus-card');
  const focusNum = document.getElementById('focus-num');
  const focusTitle = document.getElementById('focus-title');
  const focusText = document.getElementById('focus-text');
  const focusLink = document.getElementById('focus-link');
  const tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  const capCards = Array.prototype.slice.call(document.querySelectorAll('[data-cap-card]'));
  const nodeLabels = Array.prototype.slice.call(document.querySelectorAll('.node-label'));

  let active = 0;

  function renderPanel(i, animate) {
    const c = CAPS[i];
    if (!c || !focusCard) return;
    focusNum.textContent = c.num;
    focusTitle.textContent = c.title;
    focusText.textContent = c.short;
    focusLink.setAttribute('href', '#cap-' + i);
    focusCard.setAttribute('aria-labelledby', 'tab-' + i);
    if (animate) {
      focusCard.classList.remove('is-switching');
      void focusCard.offsetWidth;
      focusCard.classList.add('is-switching');
    }
    tabs.forEach(function (t, k) { t.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    nodeLabels.forEach(function (l, k) { l.classList.toggle('is-active', k === i); });
    capCards.forEach(function (card) {
      card.classList.toggle('is-active', Number(card.dataset.capCard) === i);
    });
  }

  function select(i) {
    if (i < 0 || i >= CAPS.length) return;
    const changed = i !== active;
    active = i;
    window.__activeCap = active;
    renderPanel(i, changed);
    if (typeof window.__focusCapability === 'function') window.__focusCapability(i);
  }

  window.__selectCapability = select;
  window.__activeCap = 0;

  tabs.forEach(function (t, i) { t.addEventListener('click', function () { select(i); }); });
  nodeLabels.forEach(function (l, i) {
    l.addEventListener('click', function (e) { e.stopPropagation(); select(i); });
  });
  capCards.forEach(function (card) {
    card.addEventListener('click', function () { select(Number(card.dataset.capCard)); });
  });

  renderPanel(0, false);

  /* ---------- 헤더 ---------- */
  const topbar = document.getElementById('topbar');
  function onScrollTop() {
    if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 24);
  }
  onScrollTop();
  window.addEventListener('scroll', onScrollTop, { passive: true });

  /* ---------- 스크롤 리빌 ---------- */
  const revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !REDUCED) {
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- 값 복사 (이메일·휴대폰) ---------- */
  const copyBtns = Array.prototype.slice.call(document.querySelectorAll('[data-copy]'));
  copyBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const value = btn.dataset.copy;
      const label = btn.querySelector('span');
      if (!value) return;
      function done() {
        if (!label) return;
        const prev = label.textContent;
        label.textContent = '복사됨';
        btn.classList.add('is-done');
        setTimeout(function () { label.textContent = prev; btn.classList.remove('is-done'); }, 1800);
      }
      function fallbackCopy() {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        ta.remove();
        done();
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(done, fallbackCopy);
      } else {
        fallbackCopy();
      }
    });
  });
})();
