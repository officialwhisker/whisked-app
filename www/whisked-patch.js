/* Whisked patch: separate Ingredients + Steps lists, and Watch / Steps with the video playing in-app.
   Add AFTER the main script in www/index.html:  <script src="whisked-patch.js"></script>  (just before </body>) */
(function () {
  const $ = (id) => document.getElementById(id);
  const KINDS = [
    ['ingredients', '🥣 Ingredients', 'e.g. 2 cups all-purpose flour'],
    ['steps', '👩‍🍳 Steps', 'e.g. Preheat oven to 350°F']
  ];
  const BOX = 'background-color:var(--card-color);border-color:var(--border-color)';
  const INPUT = 'flex-1 px-3 py-2 rounded-xl border text-sm font-medium focus:outline-none';
  const ADDBTN = 'px-3.5 py-2 rounded-xl text-xs font-extrabold text-white brand-gradient shrink-0';
  let draft = { ingredients: [], steps: [] };

  // ---------- data: old recipes (one "notes" list) become ingredients; notes stay in sync for search/counts ----------
  function norm(r) {
    if (!r.ingredients && !r.steps) {
      const done = new Set(r.checkedItems || []);
      r.ingredients = (r.notes || '').split('\n').map((s) => s.trim()).filter(Boolean).map((t, i) => ({ t, done: done.has(i) }));
      r.steps = [];
    }
    r.ingredients = r.ingredients || [];
    r.steps = r.steps || [];
  }
  function sync(r) {
    const all = [...r.ingredients, ...r.steps];
    r.notes = all.map((x) => x.t).join('\n');
    r.checkedItems = all.flatMap((x, i) => (x.done ? [i] : []));
  }

  // ---------- Add Recipe modal: two list builders ----------
  function buildDraftUI() {
    const blk = $('draftRecipeListContainer').parentElement;
    blk.innerHTML = '<div class="space-y-3">' + KINDS.map(([k, label, ph]) => `
      <div class="space-y-1.5">
        <p class="text-xs font-extrabold opacity-80">${label} <span id="dc-${k}" class="opacity-60">0</span></p>
        <div class="flex gap-2">
          <input id="di-${k}" placeholder="${ph}" class="${INPUT}" style="${BOX}"
            onkeydown="if(event.key==='Enter'){event.preventDefault();wAdd('${k}')}" />
          <button type="button" onclick="wAdd('${k}')" class="${ADDBTN}"><i class="fa-solid fa-plus mr-1"></i> Add</button>
        </div>
        <div id="dl-${k}" class="space-y-1 max-h-32 overflow-y-auto"></div>
      </div>`).join('') +
      '</div><p class="text-[11px] opacity-65">Both lists become checklists in <strong>Watch / Steps</strong>.</p>';
  }
  function renderDraft(k) {
    $('dc-' + k).textContent = draft[k].length;
    $('dl-' + k).innerHTML = draft[k].map((t, i) => `
      <div class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold" style="${BOX}">
        <span class="truncate"><b class="opacity-60 mr-1">${i + 1}.</b>${escapeHtml(t)}</span>
        <span class="shrink-0 flex gap-1">
          <button type="button" onclick="wMove('${k}',${i},-1)" class="w-6 h-6 rounded-lg" style="background-color:var(--bg-color)"><i class="fa-solid fa-chevron-up text-[10px]"></i></button>
          <button type="button" onclick="wMove('${k}',${i},1)" class="w-6 h-6 rounded-lg" style="background-color:var(--bg-color)"><i class="fa-solid fa-chevron-down text-[10px]"></i></button>
          <button type="button" onclick="wRm('${k}',${i})" class="w-6 h-6 rounded-lg text-rose-500"><i class="fa-solid fa-xmark text-[10px]"></i></button>
        </span>
      </div>`).join('');
  }
  window.wAdd = (k) => { const el = $('di-' + k), t = el.value.trim(); if (!t) return; draft[k].push(t); el.value = ''; renderDraft(k); el.focus(); };
  window.wRm = (k, i) => { draft[k].splice(i, 1); renderDraft(k); };
  window.wMove = (k, i, d) => { const a = draft[k], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; renderDraft(k); };

  window.openAddRecipeModal = function () {
    $('addRecipeForm').reset();
    draft = { ingredients: [], steps: [] };
    KINDS.forEach(([k]) => renderDraft(k));
    $('addRecipeModal').classList.remove('hidden');
    setTimeout(() => $('recipeUrlInput').focus(), 60);
  };

  window.handleSaveRecipe = function (e) {
    e.preventDefault();
    KINDS.forEach(([k]) => { const el = $('di-' + k); if (el.value.trim()) { draft[k].push(el.value.trim()); el.value = ''; } });
    let url = $('recipeUrlInput').value.trim();
    const title = $('recipeTitleInput').value.trim();
    if (!url || !title) return;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    const d = document.querySelector('input[name="recipeDifficulty"]:checked');
    const r = {
      id: 'rec_' + Date.now(), title, url,
      category: $('recipeCategoryInput').value,
      difficulty: d ? d.value : 'Beginner',
      bakeMins: Math.max(1, parseInt($('recipeTimeInput').value, 10) || 20),
      ingredients: draft.ingredients.map((t) => ({ t, done: false })),
      steps: draft.steps.map((t) => ({ t, done: false }))
    };
    sync(r);
    recipes.unshift(r);
    saveState();
    closeAddRecipeModal();
    renderRecipes();
    showToast('🧁 Recipe saved to Whisked!');
  };

  // ---------- Watch / Steps modal: video + checklists side by side ----------
  function buildDetailUI() {
    const card = $('recipeDetailModal').firstElementChild;
    card.className = 'whisk-card w-full max-w-5xl rounded-3xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4';
    card.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <div>
          <span id="detailMetaBadge" class="inline-block text-xs font-extrabold px-3 py-1 rounded-full mb-1.5" style="background-color:var(--bg-color);color:var(--primary-color)"></span>
          <h2 id="detailTitle" class="text-xl sm:text-2xl font-extrabold leading-snug"></h2>
        </div>
        <button onclick="closeRecipeDetailModal()" class="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:opacity-80" style="background-color:var(--bg-color)"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2" style="background-color:var(--bg-color);border-color:var(--border-color)">
        <div class="flex items-center gap-2 min-w-0 flex-1"><i class="fa-solid fa-link text-xs shrink-0" style="color:var(--primary-color)"></i><span id="detailUrlText" class="text-xs font-bold truncate opacity-85"></span></div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" onclick="copyActiveRecipeLink()" class="px-3 py-1.5 rounded-xl border text-xs font-extrabold hover:opacity-90" style="${BOX}"><i class="fa-regular fa-copy mr-1"></i> Copy Link</button>
          <a id="detailOpenExternalBtn" href="#" target="_blank" rel="noopener noreferrer" class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white brand-gradient hover:opacity-95"><i class="fa-solid fa-arrow-up-right-from-square mr-1"></i> Open in Browser</a>
        </div>
      </div>
      <div class="lg:grid lg:grid-cols-5 lg:gap-5">
        <div id="detailVideoCol" class="lg:col-span-3 lg:sticky lg:top-0 lg:self-start z-10 pb-3 space-y-2" style="background-color:var(--card-color)">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold opacity-75"><i class="fa-solid fa-tv mr-1" style="color:var(--secondary-color)"></i> Player:</span>
            <div class="flex items-center gap-1.5">
              <button type="button" id="playerModeEmbedBtn" onclick="switchDetailPlayerMode('embed')">Clean Video Player</button>
              <button type="button" id="playerModeFullBtn" onclick="switchDetailPlayerMode('full')">Full Source Page</button>
            </div>
          </div>
          <div id="detailPlayerContainer" class="rounded-2xl overflow-hidden border bg-black relative"></div>
          <p class="text-[11px] opacity-65 text-center">Video not showing? Some sites block in-app playback. Try <b>Full Source Page</b> or <b>Open in Browser</b>.</p>
        </div>
        <div id="detailLists" class="lg:col-span-2 space-y-3 mt-3 lg:mt-0"></div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" onclick="startTimerFromActiveRecipe()" class="px-4 py-2.5 rounded-2xl text-xs font-extrabold text-white brand-gradient hover:opacity-95 shadow"><i class="fa-solid fa-stopwatch mr-1.5"></i> Start Baking Timer</button>
        <button type="button" onclick="closeRecipeDetailModal()" class="px-4 py-2.5 rounded-2xl border text-xs font-extrabold hover:opacity-80" style="border-color:var(--border-color)">Done</button>
      </div>`;
  }

  window.openRecipeDetailModal = function (id) {
    const r = recipes.find((x) => x.id === id);
    if (!r) return;
    norm(r);
    activeDetailRecipe = r;
    activeDetailMode = 'embed';
    const p = parseVideoLink(r.url);
    $('detailMetaBadge').innerHTML = `<i class="${p.icon} mr-1"></i> ${escapeHtml(p.platform)} • ${escapeHtml(r.category)} • ${r.bakeMins} mins`;
    $('detailTitle').textContent = r.title;
    $('detailUrlText').textContent = r.url;
    $('detailOpenExternalBtn').href = r.url;
    renderDetailPlayer();
    renderDetailChecklist();
    $('recipeDetailModal').classList.remove('hidden');
  };

  window.renderDetailPlayer = function () {
    const r = activeDetailRecipe;
    if (!r) return;
    const p = parseVideoLink(r.url), c = $('detailPlayerContainer');
    const on = 'px-3 py-1 rounded-full text-xs font-extrabold text-white brand-gradient';
    const off = 'px-3 py-1 rounded-full text-xs font-extrabold opacity-75 hover:opacity-100';
    $('playerModeEmbedBtn').className = activeDetailMode === 'embed' ? on : off;
    $('playerModeFullBtn').className = activeDetailMode === 'full' ? on : off;
    // TikTok / Instagram are vertical: give them a tall frame instead of a 16:9 crop
    const portrait = !p.isDirectVideo && ['TikTok', 'Instagram'].includes(p.platform);
    c.classList.toggle('aspect-video', !portrait);
    c.style.cssText = 'border-color:var(--border-color);' + (portrait ? 'width:min(100%,360px);height:min(70vh,640px);margin:0 auto' : '');
    // on phones, keep a landscape video pinned at the top while the lists scroll underneath
    const col = $('detailVideoCol');
    col.classList.toggle('sticky', !portrait);
    col.classList.toggle('top-0', !portrait);
    if (p.isDirectVideo) {
      c.innerHTML = `<video src="${escapeHtml(p.fullUrl)}" controls playsinline class="w-full h-full object-contain"></video>`;
      return;
    }
    const src = activeDetailMode === 'full' ? p.fullUrl : p.embedUrl;
    c.innerHTML = `<iframe src="${escapeHtml(src)}" class="w-full h-full border-0"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
      allowfullscreen referrerpolicy="origin"></iframe>`;
  };

  window.renderDetailChecklist = function () {
    const r = activeDetailRecipe, box = $('detailLists');
    if (!r || !box) return;
    box.innerHTML = KINDS.map(([k, label, ph]) => {
      const a = r[k] || [], n = a.filter((x) => x.done).length;
      const rows = a.length ? a.map((x, i) => `
        <div class="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold" style="${BOX}">
          <div onclick="wToggle('${k}',${i})" class="cursor-pointer flex items-center gap-2.5 flex-1 min-w-0 select-none">
            <span class="w-5 h-5 rounded-md flex items-center justify-center text-white text-xs shrink-0"
              style="${x.done ? 'background:linear-gradient(135deg,var(--primary-color),var(--secondary-color))' : 'border:1.5px solid var(--border-color)'}">${x.done ? '<i class="fa-solid fa-check"></i>' : ''}</span>
            <span class="${x.done ? 'line-through opacity-50' : ''}">${k === 'steps' ? `<b>${i + 1}.</b> ` : ''}${escapeHtml(x.t)}</span>
          </div>
          <button onclick="wDelItem('${k}',${i})" title="Remove" class="w-6 h-6 rounded-lg text-rose-500 hover:bg-rose-50 shrink-0"><i class="fa-solid fa-xmark text-[10px]"></i></button>
        </div>`).join('') : '<p class="text-xs opacity-65 italic">Nothing here yet. Add one below.</p>';
      return `
        <div class="p-3.5 rounded-2xl border space-y-2" style="background-color:var(--bg-color);border-color:var(--border-color)">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-extrabold" style="color:var(--secondary-color)">${label}</h3>
            <span class="text-[11px] font-bold opacity-65">${n}/${a.length} done</span>
          </div>
          ${rows}
          <div class="flex gap-2">
            <input id="dq-${k}" placeholder="${ph}" class="${INPUT} text-xs" style="${BOX}"
              onkeydown="if(event.key==='Enter'){event.preventDefault();wAddItem('${k}')}" />
            <button type="button" onclick="wAddItem('${k}')" class="${ADDBTN}"><i class="fa-solid fa-plus"></i></button>
          </div>
        </div>`;
    }).join('');
  };

  function persist() {
    sync(activeDetailRecipe);
    saveState();
    renderDetailChecklist();
    renderRecipes();
  }
  window.wToggle = (k, i) => { const x = activeDetailRecipe[k][i]; x.done = !x.done; persist(); };
  window.wDelItem = (k, i) => { activeDetailRecipe[k].splice(i, 1); persist(); };
  window.wAddItem = (k) => {
    const t = $('dq-' + k).value.trim();
    if (!t) return;
    activeDetailRecipe[k].push({ t, done: false });
    persist();
    $('dq-' + k).focus();
  };

  // ---------- start up ----------
  function init() {
    recipes.forEach((r) => { norm(r); sync(r); });
    saveState();
    buildDraftUI();
    buildDetailUI();
    renderRecipes();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
