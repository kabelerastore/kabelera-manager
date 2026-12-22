(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KM = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) {
    return (s == null ? '' : String(s)).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; });
  }
  function escRegex(s) {
    return (s == null ? '' : String(s)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  function mentionify(text, users) {
    var out = esc(text);
    (users || []).forEach(function (u) {
      var first = String(u.name).split(' ')[0];
      var re = new RegExp('@' + escRegex(u.name) + '|@' + escRegex(first), 'g');
      out = out.replace(re, '<b style="color:var(--accent)">$&</b>');
    });
    return out;
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function toISODate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function addDaysISO(iso, n) {
    var p = iso.split('-');
    var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    d.setDate(d.getDate() + n);
    return toISODate(d);
  }

  var FLOWS = {
    creative: ['Backlog', 'Planejamento', 'Iniciado', 'Em Andamento', 'Em produção', 'Revisão', 'Aprovação', 'Programado', 'Concluído', 'Adiado'],
    comercial: ['Novo Lead', 'Iniciado', 'Em Andamento', 'Contato', 'Qualificação', 'Proposta', 'Negociação', 'Fechado', 'Pós-venda', 'Concluído', 'Adiado'],
    financeiro: ['Pendente', 'Iniciado', 'Em Andamento', 'Programado', 'Aguardando', 'Pago/Recebido', 'Conciliado', 'Concluído', 'Adiado'],
    admin: ['Solicitado', 'A Fazer', 'Iniciado', 'Em Andamento', 'Aguardando Terceiro', 'Revisão', 'Concluído', 'Adiado']
  };
  var FINAL_STATUSES = {
    creative: ['Concluído'], comercial: ['Fechado', 'Pós-venda', 'Concluído'],
    financeiro: ['Pago/Recebido', 'Conciliado', 'Concluído'], admin: ['Concluído']
  };
  var RETURN_RULES = { creative: { 'Aprovação': 'Em produção' } };

  function isFinalStatus(flow, status) { return (FINAL_STATUSES[flow] || []).indexOf(status) > -1; }
  function nextStatusOnApprove(flow, status) {
    if (flow === 'creative' && status === 'Aprovação') return 'Programado';
    if (isFinalStatus(flow, status)) return status; // ja concluido/final: nao avanca
    var cols = FLOWS[flow] || [];
    var i = cols.indexOf(status);
    if (i === -1 || i === cols.length - 1) return status;
    var next = cols[i + 1];
    if (next === 'Adiado') return status; // "Adiado" e estacionamento, nunca destino de aprovacao
    return next;
  }
  function priorityRank(p) { return { 'Baixa': 0, 'Média': 1, 'Alta': 2, 'Urgente': 3 }[p] || 0; }
  function priorityClass(p) { return { 'Baixa': 'pr-good', 'Média': 'pr-warning', 'Alta': 'pr-serious', 'Urgente': 'pr-critical' }[p] || 'pr-good'; }
  function normalizeTheme(raw) { return raw === 'light' ? 'light' : 'dark'; }

  // ---- Mapas mentais (operacoes puras de arvore) ----
  var MM_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
  var MM_FALLBACK = '#8a8f99';
  var mmSeq = 0;
  function mmSafeColor(c) { return (typeof c === 'string' && MM_COLOR_RE.test(c)) ? c : MM_FALLBACK; }
  function mmNewNode(text, color) {
    mmSeq += 1;
    return { id: 'n_' + Date.now().toString(36) + '_' + mmSeq, text: text || '', color: mmSafeColor(color), collapsed: false, children: [] };
  }
  function mmFind(root, id) {
    if (!root) return null;
    if (root.id === id) return root;
    var kids = root.children || [];
    for (var i = 0; i < kids.length; i++) { var f = mmFind(kids[i], id); if (f) return f; }
    return null;
  }
  function mmFindParent(root, id) {
    var kids = (root && root.children) || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].id === id) return root;
      var f = mmFindParent(kids[i], id); if (f) return f;
    }
    return null;
  }
  function mmAddChild(root, parentId, node) {
    var p = mmFind(root, parentId); if (p) { p.children = p.children || []; p.children.push(node); }
    return root;
  }
  function mmAddSibling(root, nodeId, node) {
    var p = mmFindParent(root, nodeId); if (!p) return root; // raiz => no-op
    var i = p.children.indexOf(mmFind(root, nodeId));
    p.children.splice(i + 1, 0, node);
    return root;
  }
  function mmRemove(root, id) {
    var p = mmFindParent(root, id); if (!p) return root; // raiz => no-op
    var n = mmFind(root, id);
    p.children.splice(p.children.indexOf(n), 1);
    return root;
  }
  function mmIsDescendant(root, ancestorId, maybeId) {
    var a = mmFind(root, ancestorId); if (!a) return false;
    return !!mmFind({ id: '__mm_probe__', children: a.children }, maybeId);
  }
  function mmMove(root, nodeId, newParentId, index) {
    if (nodeId === newParentId) return root;
    var p = mmFindParent(root, nodeId); if (!p) return root; // raiz => no-op
    if (mmIsDescendant(root, nodeId, newParentId)) return root; // laco => no-op
    var np = mmFind(root, newParentId); if (!np) return root;
    var n = mmFind(root, nodeId);
    p.children.splice(p.children.indexOf(n), 1);
    np.children = np.children || [];
    var idx = (typeof index === 'number') ? Math.max(0, Math.min(index, np.children.length)) : np.children.length;
    np.children.splice(idx, 0, n);
    return root;
  }
  function mmUpdate(root, id, patch) {
    var n = mmFind(root, id); if (!n) return root;
    if (patch.text !== undefined) n.text = patch.text;
    if (patch.color !== undefined) n.color = mmSafeColor(patch.color);
    if (patch.collapsed !== undefined) n.collapsed = !!patch.collapsed;
    return root;
  }
  function mmDefaultChildColor(root, parentId) {
    var p = mmFind(root, parentId); return (p && p.color) ? p.color : '#2f80ed';
  }
  // copia profunda do ramo com ids novos (pra duplicar / colar)
  function mmClone(node) {
    var c = mmNewNode(node.text, node.color);
    c.collapsed = !!node.collapsed;
    c.children = (node.children || []).map(mmClone);
    return c;
  }
  // duplica o ramo (com tudo que pendura) logo abaixo dele; devolve a copia (ou null na raiz)
  function mmDuplicate(root, id) {
    var p = mmFindParent(root, id); if (!p) return null;
    var n = mmFind(root, id); var c = mmClone(n);
    p.children.splice(p.children.indexOf(n) + 1, 0, c);
    return c;
  }
  // onde cai um ramo solto sobre o alvo: 'before' | 'after' (irmao) ou 'child'
  // devolve {parentId, index} ou null se nao da (raiz como irma, etc.)
  function mmDropSlot(root, targetId, where) {
    if (where === 'child') { var t = mmFind(root, targetId); return t ? { parentId: t.id, index: (t.children || []).length } : null; }
    var p = mmFindParent(root, targetId); if (!p) return null;
    var i = p.children.indexOf(mmFind(root, targetId));
    return { parentId: p.id, index: where === 'before' ? i : i + 1 };
  }
  // move o ramo pra antes/depois/dentro do alvo (reordenar como no MindMaster)
  function mmMoveRelative(root, nodeId, targetId, where) {
    if (nodeId === targetId) return root;
    var p = mmFindParent(root, nodeId); if (!p) return root; // raiz => no-op
    if (mmIsDescendant(root, nodeId, targetId)) return root;  // laco => no-op
    var n = mmFind(root, nodeId);
    p.children.splice(p.children.indexOf(n), 1); // tira primeiro, depois calcula o indice
    var slot = mmDropSlot(root, targetId, where);
    if (!slot) { p.children.push(n); return root; }
    var np = mmFind(root, slot.parentId); np.children = np.children || [];
    np.children.splice(slot.index, 0, n);
    if (where === 'child') np.collapsed = false;
    return root;
  }
  // insere uma copia do ramo antes/depois/dentro do alvo; devolve a copia (ou null)
  function mmCopyRelative(root, node, targetId, where) {
    var slot = mmDropSlot(root, targetId, where); if (!slot) return null;
    var c = mmClone(node); var np = mmFind(root, slot.parentId);
    np.children = np.children || []; np.children.splice(slot.index, 0, c);
    if (where === 'child') np.collapsed = false;
    return c;
  }
  // layout: com opts.sizes ({id:{w,h}}) o filho comeca onde o pai termina (+hgap)
  // e a altura de cada ramo e respeitada; sem sizes, colunas fixas (colW)
  function mmLayout(root, opts) {
    opts = opts || {}; var colW = opts.colW || 220, gap = opts.gap || 44, startY = opts.startY || 24;
    var sizes = opts.sizes || null, hgap = opts.hgap || 56, vgap = opts.vgap || 12;
    var out = []; var y = startY;
    (function walk(n, depth, parentId, x) {
      var sz = sizes && sizes[n.id];
      var pos = { id: n.id, x: sizes ? x : depth * colW, y: 0, depth: depth, parentId: parentId };
      var kids = n.collapsed ? [] : (n.children || []);
      var childX = sizes ? x + (sz ? sz.w : 0) + hgap : 0;
      if (!kids.length) {
        if (sizes) { var h = Math.max(sz ? sz.h : 0, gap - vgap); pos.y = y + h / 2; y += h + vgap; }
        else { pos.y = y; y += gap; }
      }
      else {
        var first, last, y0 = y, startIdx = out.length;
        kids.forEach(function (k, i) { var cp = walk(k, depth + 1, n.id, childX); if (i === 0) first = cp; last = cp; });
        pos.y = (first.y + last.y) / 2;
        // pai mais alto que o bloco dos filhos (texto em varias linhas): abre espaco
        if (sizes && sz) {
          var span = (y - vgap) - y0;
          if (span < sz.h) {
            var extra = sz.h - span;
            for (var j = startIdx; j < out.length; j++) out[j].y += extra / 2;
            pos.y += extra / 2; y += extra;
          }
        }
      }
      out.push(pos); return pos;
    })(root, 0, null, 0);
    return out;
  }

  return {
    esc: esc, escRegex: escRegex, mentionify: mentionify,
    toISODate: toISODate, addDaysISO: addDaysISO,
    FLOWS: FLOWS, FINAL_STATUSES: FINAL_STATUSES, RETURN_RULES: RETURN_RULES,
    isFinalStatus: isFinalStatus, nextStatusOnApprove: nextStatusOnApprove,
    priorityRank: priorityRank, priorityClass: priorityClass,
    normalizeTheme: normalizeTheme,
    mmNewNode: mmNewNode, mmSafeColor: mmSafeColor, mmFind: mmFind, mmFindParent: mmFindParent,
    mmAddChild: mmAddChild, mmAddSibling: mmAddSibling, mmRemove: mmRemove, mmIsDescendant: mmIsDescendant,
    mmMove: mmMove, mmUpdate: mmUpdate, mmDefaultChildColor: mmDefaultChildColor, mmLayout: mmLayout,
    mmClone: mmClone, mmDuplicate: mmDuplicate, mmDropSlot: mmDropSlot,
    mmMoveRelative: mmMoveRelative, mmCopyRelative: mmCopyRelative
  };
});
