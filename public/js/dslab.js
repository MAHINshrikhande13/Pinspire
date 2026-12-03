(function () {
  let labData = null;
  let workingHeap = [];
  let workingList = [];

  const heapViz = document.getElementById('heapViz');
  const heapStatusMsg = document.getElementById('heapStatusMsg');
  const extractMaxBtn = document.getElementById('extractMaxBtn');
  const resetHeapBtn = document.getElementById('resetHeapBtn');

  const llBoardSelect = document.getElementById('llBoardSelect');
  const llPinIdInput = document.getElementById('llPinIdInput');
  const llInsertHeadBtn = document.getElementById('llInsertHeadBtn');
  const llDeleteBtn = document.getElementById('llDeleteBtn');
  const llResetBtn = document.getElementById('llResetBtn');
  const llSizeBadge = document.getElementById('llSizeBadge');
  const llViz = document.getElementById('llViz');

  const triePrefixInput = document.getElementById('triePrefixInput');
  const trieMatchesBox = document.getElementById('trieMatchesBox');
  const trieViz = document.getElementById('trieViz');

  const graphFromSelect = document.getElementById('graphFromSelect');
  const graphToSelect = document.getElementById('graphToSelect');
  const graphPathBtn = document.getElementById('graphPathBtn');
  const graphPathText = document.getElementById('graphPathText');
  const graphViz = document.getElementById('graphViz');

  const perfTableBody = document.getElementById('perfTableBody');
  const complexityChartViz = document.getElementById('complexityChartViz');
  const refreshLabBtn = document.getElementById('refreshLabBtn');

  // ---------- A. MAX HEAP SVG TREE ----------
  function renderHeap() {
    heapViz.innerHTML = '';
    if (!workingHeap || workingHeap.length === 0) {
      heapViz.innerHTML = '<div class="empty-inline">No pins in MaxHeap yet. Create a pin to visualize the heap tree.</div>';
      return;
    }

    const displayNodes = workingHeap.slice(0, 15); // clean 4-level binary tree
    const width = 760;
    const levelHeight = 76;
    const levels = Math.floor(Math.log2(displayNodes.length)) + 1;
    const height = Math.max(220, levels * levelHeight + 40);

    const coords = displayNodes.map((_, i) => {
      const level = Math.floor(Math.log2(i + 1));
      const posInLevel = i - (Math.pow(2, level) - 1);
      const nodesInLevel = Math.pow(2, level);
      const x = ((posInLevel + 0.5) / nodesInLevel) * width;
      const y = level * levelHeight + 42;
      return { x, y };
    });

    let svg = `<svg viewBox="0 0 ${width} ${height}" width="100%" style="min-width: 560px;">`;

    // Draw parent-child edges
    for (let i = 0; i < displayNodes.length; i += 1) {
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < displayNodes.length) {
        svg += `<line x1="${coords[i].x}" y1="${coords[i].y}" x2="${coords[left].x}" y2="${coords[left].y}" stroke="rgba(120,120,140,0.45)" stroke-width="2" />`;
      }
      if (right < displayNodes.length) {
        svg += `<line x1="${coords[i].x}" y1="${coords[i].y}" x2="${coords[right].x}" y2="${coords[right].y}" stroke="rgba(120,120,140,0.45)" stroke-width="2" />`;
      }
    }

    // Draw nodes
    displayNodes.forEach((node, i) => {
      const isRoot = i === 0;
      const fill = isRoot ? '#E60023' : '#FFFFFF';
      const stroke = isRoot ? '#E60023' : 'rgba(230,0,35,0.45)';
      const textColor = isRoot ? '#FFFFFF' : '#252525';

      svg += `
        <g>
          <circle cx="${coords[i].x}" cy="${coords[i].y}" r="24" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />
          <text x="${coords[i].x}" y="${coords[i].y - 3}" text-anchor="middle" font-size="11" font-weight="700" fill="${textColor}">#${node.id}</text>
          <text x="${coords[i].x}" y="${coords[i].y + 11}" text-anchor="middle" font-size="10" fill="${textColor}">${node.score}</text>
        </g>
      `;
    });

    svg += '</svg>';
    heapViz.innerHTML = svg;
  }

  function heapifyDownLocal(arr, idx) {
    let curr = idx;
    const len = arr.length;
    while (true) {
      const l = 2 * curr + 1;
      const r = 2 * curr + 2;
      let largest = curr;
      if (l < len && arr[l].score > arr[largest].score) largest = l;
      if (r < len && arr[r].score > arr[largest].score) largest = r;
      if (largest !== curr) {
        [arr[curr], arr[largest]] = [arr[largest], arr[curr]];
        curr = largest;
      } else {
        break;
      }
    }
  }

  extractMaxBtn.addEventListener('click', () => {
    if (workingHeap.length === 0) return;
    const max = workingHeap[0];
    if (workingHeap.length === 1) {
      workingHeap.pop();
    } else {
      workingHeap[0] = workingHeap.pop();
      heapifyDownLocal(workingHeap, 0);
    }
    heapStatusMsg.textContent = `Extracted Root Pin #${max.id} (score ${max.score}) and re-heapified!`;
    renderHeap();
  });

  resetHeapBtn.addEventListener('click', () => {
    if (!labData) return;
    workingHeap = labData.heap.slice();
    heapStatusMsg.textContent = 'Heap reset to live database state.';
    renderHeap();
  });

  // ---------- B. LINKED LIST ----------
  function renderLinkedList(animateIndex = -1) {
    llViz.innerHTML = '';
    llSizeBadge.textContent = `Size: ${workingList.length}`;

    if (!labData || labData.boards.length === 0) {
      llViz.innerHTML = '<div class="empty-inline" style="width: 100%;">No boards created yet.</div>';
      return;
    }

    const head = document.createElement('span');
    head.className = 'll-head';
    head.textContent = 'HEAD';
    llViz.appendChild(head);

    workingList.forEach((pinId, idx) => {
      const arrow = document.createElement('span');
      arrow.className = 'path-arrow';
      arrow.textContent = '→';
      llViz.appendChild(arrow);

      const node = document.createElement('span');
      node.className = `ll-node${idx === animateIndex ? ' is-animated' : ''}`;
      node.textContent = `Pin #${pinId} (pos ${idx})`;
      llViz.appendChild(node);
    });

    const arrowEnd = document.createElement('span');
    arrowEnd.className = 'path-arrow';
    arrowEnd.textContent = '→';
    llViz.appendChild(arrowEnd);

    const nullChip = document.createElement('span');
    nullChip.className = 'll-null';
    nullChip.textContent = 'NULL';
    llViz.appendChild(nullChip);
  }

  function loadSelectedBoardList() {
    if (!labData || labData.boards.length === 0) {
      workingList = [];
      renderLinkedList();
      return;
    }
    const boardId = Number(llBoardSelect.value);
    const board = labData.boards.find((b) => b.id === boardId) || labData.boards[0];
    workingList = board.nodes.slice();
    renderLinkedList();
  }

  llBoardSelect.addEventListener('change', loadSelectedBoardList);
  llInsertHeadBtn.addEventListener('click', () => {
    const val = Number.parseInt(llPinIdInput.value, 10) || Math.floor(Math.random() * 90 + 10);
    workingList.unshift(val);
    renderLinkedList(0);
  });
  llDeleteBtn.addEventListener('click', () => {
    const val = Number.parseInt(llPinIdInput.value, 10);
    if (!val) return;
    const idx = workingList.indexOf(val);
    if (idx !== -1) {
      workingList.splice(idx, 1);
      renderLinkedList();
    }
  });
  llResetBtn.addEventListener('click', loadSelectedBoardList);

  // ---------- C. TRIE ----------
  function renderTrie(prefix = '') {
    trieViz.innerHTML = '';
    const tree = labData ? labData.trie : null;
    if (!tree || !tree.children || tree.children.length === 0) {
      trieViz.innerHTML = '<div class="empty-inline">Trie is empty. Create a user, board, or pin to populate the Trie.</div>';
      return;
    }

    const norm = prefix.trim().toLowerCase();
    const container = document.createElement('div');
    container.className = 'trie-tree-box';

    function renderBranch(node, pathSoFar) {
      const box = document.createElement('div');
      const isMatch = norm.length > 0 && norm.startsWith(pathSoFar) && pathSoFar.length > 0;
      box.className = `trie-branch${isMatch ? ' is-highlighted' : ''}`;

      const endMark = node.isEndOfWord ? ' ★' : '';
      box.textContent = `${node.char}${endMark}`;

      if (node.children && node.children.length > 0) {
        const sub = document.createElement('div');
        sub.style.display = 'flex';
        sub.style.flexWrap = 'wrap';
        sub.style.gap = '6px';
        sub.style.marginTop = '6px';
        node.children.forEach((child) => {
          sub.appendChild(renderBranch(child, pathSoFar + child.char));
        });
        box.appendChild(sub);
      }
      return box;
    }

    tree.children.forEach((child) => {
      container.appendChild(renderBranch(child, child.char));
    });
    trieViz.appendChild(container);
  }

  triePrefixInput.addEventListener('input', async () => {
    const prefix = triePrefixInput.value.trim();
    renderTrie(prefix);

    if (!prefix) {
      trieMatchesBox.textContent = '';
      return;
    }

    const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(prefix)}`, {
      credentials: 'same-origin'
    });
    if (!res.ok) return;
    const { suggestions } = await res.json();
    if (suggestions.length === 0) {
      trieMatchesBox.textContent = `No Trie matches for "${prefix}".`;
    } else {
      trieMatchesBox.textContent =
        'Matches: ' +
        suggestions.map((s) => `${s.term} (${s.type}${s.pinId ? ` #${s.pinId}` : ''})`).join(' • ');
    }
  });

  // ---------- D. GRAPH SVG ----------
  function renderGraph(highlightPathIds = []) {
    graphViz.innerHTML = '';
    const graph = labData ? labData.graph : null;
    if (!graph || !graph.nodes || graph.nodes.length === 0) {
      graphViz.innerHTML = '<div class="empty-inline">No registered users in the Graph yet.</div>';
      return;
    }

    const nodes = graph.nodes;
    const edges = graph.edges;
    const width = 760;
    const height = 320;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.36;

    const posMap = new Map();
    nodes.forEach((u, idx) => {
      const angle = (2 * Math.PI * idx) / nodes.length - Math.PI / 2;
      posMap.set(u.id, {
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
        username: u.username
      });
    });

    const pathEdges = new Set();
    for (let i = 0; i < highlightPathIds.length - 1; i += 1) {
      pathEdges.add(`${highlightPathIds[i]}->${highlightPathIds[i + 1]}`);
    }
    const pathNodeSet = new Set(highlightPathIds);

    let svg = `
      <svg viewBox="0 0 ${width} ${height}" width="100%" style="min-width: 520px;">
        <defs>
          <marker id="arrowGray" markerWidth="8" markerHeight="8" refX="22" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="rgba(120,120,140,0.6)" />
          </marker>
          <marker id="arrowRed" markerWidth="9" markerHeight="9" refX="22" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#E60023" />
          </marker>
        </defs>
    `;

    edges.forEach((e) => {
      const from = posMap.get(e.follower_id);
      const to = posMap.get(e.following_id);
      if (!from || !to) return;
      const isHighlighted = pathEdges.has(`${e.follower_id}->${e.following_id}`);
      svg += `<line x1="${from.x}" y1="${from.y}" x2="${to.x}" y2="${to.y}"
        stroke="${isHighlighted ? '#E60023' : 'rgba(120,120,140,0.45)'}"
        stroke-width="${isHighlighted ? 3 : 1.6}"
        marker-end="url(#${isHighlighted ? 'arrowRed' : 'arrowGray'})" />`;
    });

    nodes.forEach((u) => {
      const p = posMap.get(u.id);
      const isHighlighted = pathNodeSet.has(u.id);
      svg += `
        <g>
          <circle cx="${p.x}" cy="${p.y}" r="22"
            fill="${isHighlighted ? '#E60023' : '#FFFFFF'}"
            stroke="${isHighlighted ? '#E60023' : 'rgba(230,0,35,0.5)'}" stroke-width="2.5" />
          <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" font-size="11" font-weight="700"
            fill="${isHighlighted ? '#FFFFFF' : '#252525'}">@${u.username.slice(0, 7)}</text>
        </g>
      `;
    });

    svg += '</svg>';
    graphViz.innerHTML = svg;
  }

  graphPathBtn.addEventListener('click', async () => {
    const fromId = graphFromSelect.value;
    const toId = graphToSelect.value;
    if (!fromId || !toId) return;

    const res = await fetch(`/api/follow/shortest-path?from=${fromId}&to=${toId}`, {
      credentials: 'same-origin'
    });
    const data = await res.json();
    if (!data.reachable || data.path.length === 0) {
      graphPathText.textContent = 'No directed path found.';
      renderGraph([]);
      return;
    }

    graphPathText.textContent = data.path.map((p) => `@${p.username}`).join(' → ');
    renderGraph(data.path.map((p) => p.id));
  });

  // ---------- E. PERFORMANCE TABLE ----------
  function renderPerfTable(benchmarks) {
    perfTableBody.innerHTML = '';
    benchmarks.forEach((row) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${row.ds}</strong></td>
        <td>${row.operation}</td>
        <td><code>${row.complexity}</code></td>
        <td>${row.timeMs.toFixed(4)} ms</td>
      `;
      perfTableBody.appendChild(tr);
    });
  }

  // ---------- F. COMPLEXITY CHART (O(1), O(log n), O(n)) ----------
  function renderComplexityChart() {
    const sizes = [10, 50, 100, 500, 1000];
    const width = 760;
    const height = 260;
    const padL = 55;
    const padB = 36;
    const padT = 24;
    const padR = 30;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxVal = 1000;
    const xPos = (i) => padL + (i / (sizes.length - 1)) * plotW;
    const yPos = (val) => padT + plotH - (val / maxVal) * plotH;

    const o1Pts = sizes.map((_, i) => `${xPos(i)},${yPos(1)}`).join(' ');
    const oLogPts = sizes.map((n, i) => `${xPos(i)},${yPos(Math.log2(n) * 18)}`).join(' ');
    const oNPts = sizes.map((n, i) => `${xPos(i)},${yPos(n)}`).join(' ');

    let svg = `<svg viewBox="0 0 ${width} ${height}" width="100%" style="min-width: 520px;">`;
    svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${height - padB}" stroke="rgba(120,120,140,0.5)" />`;
    svg += `<line x1="${padL}" y1="${height - padB}" x2="${width - padR}" y2="${height - padB}" stroke="rgba(120,120,140,0.5)" />`;

    sizes.forEach((n, i) => {
      svg += `<text x="${xPos(i)}" y="${height - 12}" text-anchor="middle" font-size="11" fill="#777777">n=${n}</text>`;
    });

    svg += `<polyline fill="none" stroke="#10B981" stroke-width="3" points="${o1Pts}" />`;
    svg += `<polyline fill="none" stroke="#3B82F6" stroke-width="3" points="${oLogPts}" />`;
    svg += `<polyline fill="none" stroke="#E60023" stroke-width="3" points="${oNPts}" />`;

    // Legend
    svg += `
      <rect x="80" y="16" width="12" height="12" rx="3" fill="#10B981" />
      <text x="98" y="26" font-size="12" font-weight="600" fill="#252525">O(1) Constant</text>
      <rect x="210" y="16" width="12" height="12" rx="3" fill="#3B82F6" />
      <text x="228" y="26" font-size="12" font-weight="600" fill="#252525">O(log n) Logarithmic</text>
      <rect x="380" y="16" width="12" height="12" rx="3" fill="#E60023" />
      <text x="398" y="26" font-size="12" font-weight="600" fill="#252525">O(n) Linear</text>
    `;

    svg += '</svg>';
    complexityChartViz.innerHTML = svg;
  }

  async function loadDSLab() {
    const res = await fetch('/api/dslab/overview', { credentials: 'same-origin' });
    if (!res.ok) return;
    labData = await res.json();

    workingHeap = labData.heap.slice();
    renderHeap();

    llBoardSelect.innerHTML = '';
    labData.boards.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `${b.name} (@${b.username})`;
      llBoardSelect.appendChild(opt);
    });
    loadSelectedBoardList();

    renderTrie(triePrefixInput.value);

    graphFromSelect.innerHTML = '';
    graphToSelect.innerHTML = '';
    labData.graph.nodes.forEach((u) => {
      const o1 = document.createElement('option');
      o1.value = u.id;
      o1.textContent = `@${u.username}`;
      graphFromSelect.appendChild(o1);

      const o2 = document.createElement('option');
      o2.value = u.id;
      o2.textContent = `@${u.username}`;
      graphToSelect.appendChild(o2);
    });
    renderGraph([]);

    renderPerfTable(labData.benchmarks);
    renderComplexityChart();
  }

  refreshLabBtn.addEventListener('click', loadDSLab);
  loadDSLab();
})();
