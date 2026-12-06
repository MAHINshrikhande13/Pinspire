// ==========================================================================
// PINSPIRE — DS LAB INTERACTIVE VISUALIZATIONS & BENCHMARKS (public/js/dslab.js)
// Builds all diagrams directly from live PostgreSQL-backed API snapshots.
// ==========================================================================

import { apiRequest } from './api.js';
import { escapeHtml } from './app.js';

let overviewData = null;

// Heap simulation state (cloned from real snapshot for step ExtractMax animation)
let heapArray = [];
let extractedItems = [];
let heapAnimating = false;

// Linked List simulation state (cloned from selected real board)
let simListNodes = [];
let llAnimating = false;

// Graph shortest path highlight state
let highlightedNodeIds = new Set();
let highlightedEdges = new Set();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ==========================================================================
// 1. MAX-HEAP SVG TREE + EXTRACT MAX STEP ANIMATION
// ==========================================================================

function renderHeapTree(highlightIndices = []) {
  const stage = document.getElementById('heap-svg-stage');
  const sizePill = document.getElementById('heap-size-pill');
  const extractedStrip = document.getElementById('heap-extracted-strip');

  sizePill.textContent = `${heapArray.length} pin${heapArray.length === 1 ? '' : 's'} in heap`;

  if (extractedItems.length > 0) {
    extractedStrip.innerHTML =
      `<span class="glass-pill"><strong>Extracted Max Order:</strong></span>` +
      extractedItems
        .map(
          (item, i) =>
            `<span class="glass-pill">#${i + 1}: Pin #${item.id} (${Number(item.score).toFixed(1)})</span>`
        )
        .join('');
  } else {
    extractedStrip.innerHTML = '';
  }

  if (heapArray.length === 0) {
    stage.innerHTML =
      '<div class="inline-empty">No pins in the heap. <a href="/create.html" style="text-decoration:underline;">Create a pin</a> or click Reset Heap!</div>';
    return;
  }

  // Show up to top 15 nodes (4 levels) cleanly in the SVG tree
  const visibleCount = Math.min(heapArray.length, 15);
  const levels = Math.floor(Math.log2(visibleCount)) + 1;
  const width = 760;
  const levelHeight = 76;
  const height = Math.max(220, levels * levelHeight + 48);

  const coords = [];
  for (let i = 0; i < visibleCount; i++) {
    const level = Math.floor(Math.log2(i + 1));
    const levelStart = Math.pow(2, level) - 1;
    const posInLevel = i - levelStart;
    const nodesInLevel = Math.pow(2, level);
    const x = ((posInLevel + 0.5) / nodesInLevel) * (width - 60) + 30;
    const y = level * levelHeight + 42;
    coords.push({ x, y });
  }

  const hlSet = new Set(highlightIndices);
  let edgesSvg = '';
  for (let i = 0; i < visibleCount; i++) {
    const left = 2 * i + 1;
    const right = 2 * i + 2;
    if (left < visibleCount) {
      edgesSvg += `<line x1="${coords[i].x}" y1="${coords[i].y}" x2="${coords[left].x}" y2="${coords[left].y}" stroke="rgba(255,255,255,0.38)" stroke-width="2"/>`;
    }
    if (right < visibleCount) {
      edgesSvg += `<line x1="${coords[i].x}" y1="${coords[i].y}" x2="${coords[right].x}" y2="${coords[right].y}" stroke="rgba(255,255,255,0.38)" stroke-width="2"/>`;
    }
  }

  let nodesSvg = '';
  for (let i = 0; i < visibleCount; i++) {
    const item = heapArray[i];
    const isHl = hlSet.has(i);
    const fill = isHl ? 'rgba(230, 0, 35, 0.85)' : i === 0 ? 'rgba(16, 185, 129, 0.72)' : 'rgba(99, 102, 241, 0.65)';
    const stroke = isHl ? '#ffffff' : 'rgba(255,255,255,0.6)';
    const titleShort = escapeHtml((item.title || `Pin #${item.id}`).slice(0, 10));

    nodesSvg += `
      <g>
        <circle cx="${coords[i].x}" cy="${coords[i].y}" r="24" fill="${fill}" stroke="${stroke}" stroke-width="${isHl ? 3 : 1.5}"/>
        <text x="${coords[i].x}" y="${coords[i].y - 2}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700">${Number(item.score).toFixed(1)}</text>
        <text x="${coords[i].x}" y="${coords[i].y + 11}" text-anchor="middle" fill="rgba(255,255,255,0.88)" font-size="9">#${item.id}</text>
        <text x="${coords[i].x}" y="${coords[i].y + 37}" text-anchor="middle" fill="currentColor" font-size="10">${titleShort}</text>
      </g>
    `;
  }

  stage.innerHTML = `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${edgesSvg}${nodesSvg}</svg>`;
}

async function stepExtractMax() {
  if (heapAnimating || heapArray.length === 0) return;
  heapAnimating = true;
  const status = document.getElementById('heap-step-status');

  if (heapArray.length === 1) {
    status.textContent = `Extracting last root Pin #${heapArray[0].id}...`;
    renderHeapTree([0]);
    await sleep(450);
    extractedItems.push(heapArray.pop());
    status.textContent = 'Heap is now empty';
    renderHeapTree();
    heapAnimating = false;
    return;
  }

  const lastIdx = heapArray.length - 1;
  status.textContent = `Step 1: Swap root (#${heapArray[0].id}) with last leaf (#${heapArray[lastIdx].id})`;
  renderHeapTree([0, lastIdx]);
  await sleep(550);

  const maxItem = heapArray[0];
  heapArray[0] = heapArray.pop();
  extractedItems.push(maxItem);

  // Sift down with visual animation
  let current = 0;
  while (true) {
    const left = 2 * current + 1;
    const right = 2 * current + 2;
    let largest = current;

    if (left < heapArray.length && heapArray[left].score > heapArray[largest].score) {
      largest = left;
    }
    if (right < heapArray.length && heapArray[right].score > heapArray[largest].score) {
      largest = right;
    }

    if (largest === current) break;

    status.textContent = `Step 2: heapifyDown index ${current} <-> ${largest}`;
    renderHeapTree([current, largest]);
    await sleep(500);

    const tmp = heapArray[current];
    heapArray[current] = heapArray[largest];
    heapArray[largest] = tmp;
    current = largest;
  }

  status.textContent = `Extracted Pin #${maxItem.id} (score ${Number(maxItem.score).toFixed(1)})`;
  renderHeapTree([current]);
  heapAnimating = false;
}

// ==========================================================================
// 2. LINKED LIST BOARD VIEW + INSERT/DELETE ANIMATION
// ==========================================================================

function renderLinkedList(highlightPos = -1, deletingPos = -1) {
  const container = document.getElementById('ll-diagram');
  const pill = document.getElementById('ll-size-pill');
  pill.textContent = `${simListNodes.length} node${simListNodes.length === 1 ? '' : 's'}`;

  if (simListNodes.length === 0) {
    container.innerHTML = `
      <span class="glass-pill">HEAD</span>
      <span class="ll-arrow">&rarr;</span>
      <span class="glass-pill">NULL (empty board)</span>
    `;
    return;
  }

  const nodesHtml = simListNodes
    .map((node, idx) => {
      const cls =
        idx === deletingPos
          ? 'll-node-box deleting'
          : idx === highlightPos
            ? 'll-node-box highlight'
            : 'll-node-box';
      const nextLabel = idx + 1 < simListNodes.length ? `Pin #${simListNodes[idx + 1].pinId}` : 'NULL';
      return `
        <div class="${cls}">
          <div class="ll-node-data">
            <div style="font-weight:700;">Pin #${node.pinId}</div>
            <div style="font-size:0.72rem;color:var(--text-muted);">${escapeHtml((node.title || '').slice(0, 16))}</div>
          </div>
          <div class="ll-node-next">next: ${nextLabel}</div>
        </div>
        <span class="ll-arrow">&rarr;</span>
      `;
    })
    .join('');

  container.innerHTML = `
    <span class="glass-pill"><strong>HEAD</strong></span>
    <span class="ll-arrow">&rarr;</span>
    ${nodesHtml}
    <span class="glass-pill">NULL</span>
  `;
}

function loadSelectedBoardIntoSim() {
  const select = document.getElementById('ll-board-select');
  const boardId = Number(select.value);
  const board = (overviewData?.boards || []).find((b) => b.id === boardId);
  simListNodes = board ? board.nodes.map((n) => ({ ...n })) : [];
  document.getElementById('ll-step-status').textContent = board
    ? `Loaded "${board.name}" (${simListNodes.length} nodes)`
    : 'No boards yet';
  renderLinkedList();
}

async function animateLinkedListInsert(mode) {
  if (llAnimating) return;
  llAnimating = true;
  const status = document.getElementById('ll-step-status');
  const demoPinId = Math.floor(Math.random() * 900) + 100;
  const newNode = { pinId: demoPinId, title: `Preview Node`, position: 0 };

  if (mode === 'head') {
    status.textContent = 'O(1): Point newNode.next = head, update head';
    simListNodes.unshift(newNode);
    renderLinkedList(0, -1);
    await sleep(600);
    status.textContent = `Inserted Pin #${demoPinId} at HEAD (preview)`;
  } else {
    status.textContent = 'O(1) with tail pointer: Point tail.next = newNode';
    simListNodes.push(newNode);
    renderLinkedList(simListNodes.length - 1, -1);
    await sleep(600);
    status.textContent = `Inserted Pin #${demoPinId} at TAIL (preview)`;
  }
  llAnimating = false;
}

async function animateLinkedListDeleteTail() {
  if (llAnimating || simListNodes.length === 0) return;
  llAnimating = true;
  const status = document.getElementById('ll-step-status');

  for (let i = 0; i < simListNodes.length - 1; i++) {
    status.textContent = `Traversing to node before tail (step ${i + 1}/${simListNodes.length})...`;
    renderLinkedList(i, -1);
    await sleep(280);
  }

  status.textContent = 'Unlinking tail node...';
  renderLinkedList(-1, simListNodes.length - 1);
  await sleep(450);

  const removed = simListNodes.pop();
  renderLinkedList();
  status.textContent = `Unlinked Pin #${removed.pinId} (preview)`;
  llAnimating = false;
}

// ==========================================================================
// 3. TRIE LIVE PREFIX PATH & SUBTREE SVG
// ==========================================================================

async function updateTrieView(prefix) {
  const stage = document.getElementById('trie-svg-stage');
  const statsPill = document.getElementById('trie-stats-pill');
  const timePill = document.getElementById('trie-time-pill');
  const strip = document.getElementById('trie-matches-strip');

  try {
    const data = await apiRequest(`/api/dslab/trie?prefix=${encodeURIComponent(prefix)}`);
    statsPill.textContent = `${data.wordCount} indexed terms`;
    timePill.textContent = `${data.elapsedMs} ms`;

    if (data.suggestions && data.suggestions.length > 0) {
      strip.innerHTML =
        `<span class="glass-pill"><strong>Matches:</strong></span>` +
        data.suggestions
          .map((s) => `<span class="glass-pill">${escapeHtml(s.term)} (${escapeHtml(s.type)})</span>`)
          .join('');
    } else {
      strip.innerHTML = prefix
        ? '<span class="glass-pill">No words start with this prefix in current DB</span>'
        : '';
    }

    if (!prefix) {
      stage.innerHTML =
        '<div class="inline-empty">Type any prefix above (username, pin title, tag, or board name) to visualize the Trie nodes.</div>';
      return;
    }

    if (!data.found) {
      stage.innerHTML = `<div class="inline-empty">Prefix "<strong>${escapeHtml(prefix)}</strong>" diverged at depth ${data.path.length} — not found in Trie.</div>`;
      return;
    }

    // Draw horizontal prefix path + immediate child branches from the prefix node
    const path = data.path;
    const lastNodeChildren = data.subtree[0]?.children || [];
    const width = Math.max(640, (path.length + 3) * 90);
    const height = Math.max(240, Math.max(1, lastNodeChildren.length) * 44 + 80);
    const centerY = height / 2;

    let svg = '';
    const nodePositions = [{ x: 54, y: centerY, label: 'ROOT', isEnd: false }];
    path.forEach((p, idx) => {
      nodePositions.push({
        x: 54 + (idx + 1) * 90,
        y: centerY,
        label: p.char,
        isEnd: p.isEndOfWord,
      });
    });

    // Draw highlighted prefix edges
    for (let i = 0; i < nodePositions.length - 1; i++) {
      const a = nodePositions[i];
      const b = nodePositions[i + 1];
      svg += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#34d399" stroke-width="3"/>`;
    }

    const tip = nodePositions[nodePositions.length - 1];
    const shownChildren = lastNodeChildren.slice(0, 6);
    shownChildren.forEach((ch, idx) => {
      const cy = 44 + idx * ((height - 88) / Math.max(1, shownChildren.length - 1 || 1));
      const cx = tip.x + 110;
      svg += `<line x1="${tip.x}" y1="${tip.y}" x2="${cx}" y2="${cy}" stroke="rgba(255,255,255,0.45)" stroke-width="2" stroke-dasharray="4 3"/>`;
      svg += `<circle cx="${cx}" cy="${cy}" r="18" fill="rgba(99, 102, 241, 0.72)" stroke="rgba(255,255,255,0.65)" stroke-width="1.5"/>`;
      svg += `<text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">${escapeHtml(ch)}</text>`;
    });

    // Draw prefix path nodes on top
    nodePositions.forEach((n, idx) => {
      const isRoot = idx === 0;
      const fill = isRoot ? 'rgba(255,255,255,0.22)' : 'rgba(16, 185, 129, 0.8)';
      const stroke = n.isEnd ? '#fbbf24' : '#ffffff';
      svg += `<circle cx="${n.x}" cy="${n.y}" r="${isRoot ? 24 : 21}" fill="${fill}" stroke="${stroke}" stroke-width="${n.isEnd ? 3 : 2}"/>`;
      svg += `<text x="${n.x}" y="${n.y + 4}" text-anchor="middle" fill="#ffffff" font-size="${isRoot ? 10 : 14}" font-weight="700">${escapeHtml(n.label)}</text>`;
    });

    stage.innerHTML = `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  } catch (err) {
    stage.innerHTML = `<div class="inline-empty">${escapeHtml(err.message)}</div>`;
  }
}

// ==========================================================================
// 4. DIRECTED FOLLOW GRAPH SVG + BFS SHORTEST PATH HIGHLIGHT
// ==========================================================================

function renderGraphSVG() {
  const stage = document.getElementById('graph-svg-stage');
  const pill = document.getElementById('graph-stats-pill');
  const nodes = overviewData?.graph?.nodes || [];
  const edges = overviewData?.graph?.edges || [];

  pill.textContent = `${nodes.length}V, ${edges.length}E`;

  if (nodes.length === 0) {
    stage.innerHTML =
      '<div class="inline-empty">No registered users yet. <a href="/signup.html" style="text-decoration:underline;">Sign up</a> to create graph vertices!</div>';
    return;
  }

  const width = 760;
  const height = 340;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(125, Math.max(70, nodes.length * 16));

  const posMap = new Map();
  nodes.forEach((u, idx) => {
    const angle = (2 * Math.PI * idx) / nodes.length - Math.PI / 2;
    posMap.set(u.id, {
      x: nodes.length === 1 ? cx : cx + radius * Math.cos(angle),
      y: nodes.length === 1 ? cy : cy + radius * Math.sin(angle),
      user: u,
    });
  });

  const defs = `
    <defs>
      <marker id="arrow-default" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(255,255,255,0.55)" />
      </marker>
      <marker id="arrow-highlight" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
      </marker>
    </defs>
  `;

  let edgesSvg = '';
  for (const e of edges) {
    const a = posMap.get(e.from);
    const b = posMap.get(e.to);
    if (!a || !b) continue;
    const edgeKey = `${e.from}->${e.to}`;
    const isHl = highlightedEdges.has(edgeKey);

    // Slight curve offset so bidirectional edges A->B and B->A don't overlap
    const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.14;
    const my = (a.y + b.y) / 2 + (b.x - a.x) * 0.14;

    edgesSvg += `
      <path
        d="M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}"
        fill="none"
        stroke="${isHl ? '#34d399' : 'rgba(255,255,255,0.38)'}"
        stroke-width="${isHl ? 3.5 : 1.8}"
        marker-end="url(#${isHl ? 'arrow-highlight' : 'arrow-default'})"
      />
    `;
  }

  let nodesSvg = '';
  for (const [id, info] of posMap.entries()) {
    const isHl = highlightedNodeIds.has(id);
    const fill = isHl ? 'rgba(230, 0, 35, 0.88)' : 'rgba(99, 102, 241, 0.78)';
    nodesSvg += `
      <g>
        <circle cx="${info.x}" cy="${info.y}" r="22" fill="${fill}" stroke="${isHl ? '#34d399' : 'rgba(255,255,255,0.75)'}" stroke-width="${isHl ? 3 : 1.8}"/>
        <text x="${info.x}" y="${info.y + 4}" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">#${id}</text>
        <text x="${info.x}" y="${info.y + 36}" text-anchor="middle" fill="currentColor" font-size="11" font-weight="600">@${escapeHtml(info.user.username)}</text>
      </g>
    `;
  }

  stage.innerHTML = `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${defs}${edgesSvg}${nodesSvg}</svg>`;
}

async function highlightShortestPath() {
  const fromId = document.getElementById('graph-from-select').value;
  const toId = document.getElementById('graph-to-select').value;
  const status = document.getElementById('graph-path-status');

  if (!fromId || !toId) return;

  try {
    const res = await apiRequest(
      `/api/dslab/graph-path?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`
    );

    highlightedNodeIds = new Set(res.path);
    highlightedEdges = new Set();
    for (let i = 0; i < res.path.length - 1; i++) {
      highlightedEdges.add(`${res.path[i]}->${res.path[i + 1]}`);
    }

    if (res.found) {
      const userById = new Map((overviewData?.graph?.nodes || []).map((u) => [u.id, u.username]));
      const names = res.path.map((id) => `@${userById.get(id) || id}`).join(' -> ');
      status.textContent = `${names} (${res.hops} hops · ${res.elapsedMs} ms)`;
    } else {
      status.textContent = `No path found (${res.elapsedMs} ms)`;
    }

    renderGraphSVG();
  } catch (err) {
    status.textContent = err.message;
  }
}

// ==========================================================================
// 5. PERFORMANCE TABLE & O(1) / O(log n) / O(n) CHART
// ==========================================================================

function renderPerformancePanel(benchmarks) {
  const tbody = document.getElementById('perf-table-body');
  tbody.innerHTML = benchmarks
    .map(
      (b) => `
      <tr>
        <td><strong>${escapeHtml(b.structure)}</strong><br><span style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(b.feature)}</span></td>
        <td>${escapeHtml(b.operation)}</td>
        <td><span class="glass-pill">${escapeHtml(b.bigO)}</span></td>
        <td>${escapeHtml(b.dataSize)}</td>
        <td><strong>${b.measuredMs} ms</strong></td>
      </tr>
    `
    )
    .join('');

  // Render SVG asymptotic comparison chart: O(1), O(log n), O(n)
  const chartStage = document.getElementById('bigo-chart-stage');
  const w = 380;
  const h = 220;
  const pad = 34;
  const maxN = 32;

  const toX = (n) => pad + (n / maxN) * (w - pad * 2);
  const toY = (val) => h - pad - (val / maxN) * (h - pad * 2);

  const ptsO1 = [];
  const ptsLog = [];
  const ptsOn = [];
  for (let n = 1; n <= maxN; n++) {
    ptsO1.push(`${toX(n).toFixed(1)},${toY(1.5).toFixed(1)}`);
    ptsLog.push(`${toX(n).toFixed(1)},${toY(Math.log2(n) * 3.2).toFixed(1)}`);
    ptsOn.push(`${toX(n).toFixed(1)},${toY(n).toFixed(1)}`);
  }

  chartStage.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
      <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
      <line x1="${pad}" y1="${pad}" x2="${pad}" y2="${h - pad}" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>
      <polyline fill="none" stroke="#34d399" stroke-width="2.5" points="${ptsO1.join(' ')}"/>
      <polyline fill="none" stroke="#60a5fa" stroke-width="2.5" points="${ptsLog.join(' ')}"/>
      <polyline fill="none" stroke="#f87171" stroke-width="2.5" points="${ptsOn.join(' ')}"/>
      <text x="${w - pad}" y="${h - 10}" text-anchor="end" fill="currentColor" font-size="10">Input size (n)</text>
      <text x="${pad + 8}" y="${pad + 12}" fill="#f87171" font-size="11" font-weight="700">O(n) — Linear</text>
      <text x="${pad + 8}" y="${pad + 28}" fill="#60a5fa" font-size="11" font-weight="700">O(log n) — Heap</text>
      <text x="${pad + 8}" y="${pad + 44}" fill="#34d399" font-size="11" font-weight="700">O(1) — Hash/Head</text>
    </svg>
  `;
}

// ==========================================================================
// BOOTSTRAP DS LAB
// ==========================================================================

async function loadDSLab() {
  try {
    overviewData = await apiRequest('/api/dslab/overview');

    // 1. Heap
    heapArray = (overviewData.heap?.items || []).map((x) => ({ ...x }));
    extractedItems = [];
    document.getElementById('heap-step-status').textContent = 'Ready';
    renderHeapTree();

    // 2. Boards Linked List
    const boardSelect = document.getElementById('ll-board-select');
    const boards = overviewData.boards || [];
    if (boards.length === 0) {
      boardSelect.innerHTML = '<option value="">No boards created yet</option>';
    } else {
      boardSelect.innerHTML = boards
        .map((b) => `<option value="${b.id}">${escapeHtml(b.name)} (@${escapeHtml(b.username)} · ${b.pinsCount})</option>`)
        .join('');
    }
    loadSelectedBoardIntoSim();

    // 3. Trie
    const currentPrefix = document.getElementById('dslab-trie-input').value.trim();
    await updateTrieView(currentPrefix);

    // 4. Graph
    const graphUsers = overviewData.graph?.nodes || [];
    const fromSel = document.getElementById('graph-from-select');
    const toSel = document.getElementById('graph-to-select');
    if (graphUsers.length === 0) {
      fromSel.innerHTML = '<option value="">No users</option>';
      toSel.innerHTML = '<option value="">No users</option>';
    } else {
      const opts = graphUsers
        .map((u) => `<option value="${u.id}">@${escapeHtml(u.username)} (#${u.id})</option>`)
        .join('');
      fromSel.innerHTML = opts;
      toSel.innerHTML = opts;
      if (graphUsers.length > 1) {
        toSel.value = String(graphUsers[graphUsers.length - 1].id);
      }
    }
    highlightedNodeIds = new Set();
    highlightedEdges = new Set();
    renderGraphSVG();

    // 5. Benchmarks
    renderPerformancePanel(overviewData.benchmarks || []);
  } catch (err) {
    console.error('[DS Lab]', err);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('dslab-refresh-btn').addEventListener('click', loadDSLab);
  document.getElementById('heap-extract-btn').addEventListener('click', stepExtractMax);
  document.getElementById('heap-reset-btn').addEventListener('click', () => {
    heapArray = (overviewData?.heap?.items || []).map((x) => ({ ...x }));
    extractedItems = [];
    document.getElementById('heap-step-status').textContent = 'Reset to live DB heap';
    renderHeapTree();
  });

  document.getElementById('ll-board-select').addEventListener('change', loadSelectedBoardIntoSim);
  document.getElementById('ll-anim-head-btn').addEventListener('click', () => animateLinkedListInsert('head'));
  document.getElementById('ll-anim-tail-btn').addEventListener('click', () => animateLinkedListInsert('tail'));
  document.getElementById('ll-anim-del-btn').addEventListener('click', animateLinkedListDeleteTail);
  document.getElementById('ll-reset-btn').addEventListener('click', loadSelectedBoardIntoSim);

  let trieTimer = null;
  document.getElementById('dslab-trie-input').addEventListener('input', (e) => {
    clearTimeout(trieTimer);
    const val = e.target.value.trim();
    trieTimer = setTimeout(() => updateTrieView(val), 150);
  });

  document.getElementById('graph-path-btn').addEventListener('click', highlightShortestPath);

  await loadDSLab();
});
