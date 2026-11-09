# Frente 1 — Aba B2B no Kabelera Manager — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar ao Kabelera Manager uma aba "B2B / Atacado" — pipeline de lojas multimarcas e pontos de venda — espelhando a aba Afiliados já existente, com nova tabela no Supabase e CRUD.

**Architecture:** Mesmo padrão da aba Afiliados: tabela Postgres `public.b2b` (RLS pra `authenticated`), camada de dados em `supabase-client.js` (mapeadores snake↔camel + CRUD), e uma view em `app.js` (`viewB2b`) com edição inline. Reutiliza as classes CSS `.afil-*` e os helpers `afilMoney`/`afilLink`/`esc`/`icon`/`showToast` pra não duplicar estilo nem utilitário. Sem backend novo além da tabela.

**Tech Stack:** HTML/CSS/JS vanilla (ES5, var, sem build), Supabase JS v2 (via `KMDB`), testes `node --test` (node:test + node:assert), deploy GitHub Pages com cache-busting `?v=N`.

## Global Constraints

- **Espelhar o padrão Afiliados** — mesma forma de tabela, mapeadores, CRUD e view; divergir só onde o B2B difere (sem máquina de cupom/comissão/venda-mensal).
- **ES5 / estilo do arquivo** — `var`, funções nomeadas, concatenação de string com `+`, sem template literals no `app.js`/`supabase-client.js` (seguir o código ao redor).
- **RLS é a única proteção** — chave publishable é pública por design; políticas B2B iguais às de `afiliados` (select/insert/update a `authenticated`). Insert anônimo da landing NÃO entra nesta frente (é da Frente 2).
- **Todo texto de usuário renderizado passa por `esc()`** — regra de segurança do app (XSS). Nenhum valor vai pro HTML sem `esc()`.
- **Exclusão é lógica** — `is_active=false`, nunca DELETE.
- **Cache-busting ao fazer deploy** — bumpar `?v=N` no `index.html` de todo asset alterado.
- **Português brasileiro correto** em toda string visível.
- **A migração SQL é rodada manualmente pela Patrícia** no SQL Editor do Supabase (projeto ref `wlrkfgbusvpaexndsdse`), como foi com `afiliados.sql` — o plano entrega o arquivo e as instruções, não executa.

---

## File Structure

- `supabase/b2b.sql` — **criar.** DDL da tabela `public.b2b` + políticas RLS. Rodado uma vez no SQL Editor.
- `supabase-client.js` — **modificar.** Adicionar `b2bFromRow`, `b2bToRow`, `listB2b`, `insertB2b`, `updateB2b`, `setB2bActive` e exportá-los. Bump `?v=14→15` no index.
- `test/b2b.test.js` — **criar.** Testes dos mapeadores `b2bFromRow`/`b2bToRow` (padrão de `test/mappers.test.js`, com stubs Node).
- `app.js` — **modificar.** Estado (`b2b`,`b2bLoaded`), item de nav, branch no `renderContent`, título, constantes `B2B_STATUS`/`B2B_POTENCIAL`, `viewB2b()`, `addB2bFlow()`, `removeB2b()`, handler `change` e handler `click`. Bump `?v=25→26` no index.
- `index.html` — **modificar.** Só os dois bumps de versão de asset.

---

## Task 1: Migração SQL da tabela `b2b`

**Files:**
- Create: `supabase/b2b.sql`

**Interfaces:**
- Produces: tabela `public.b2b` com colunas que os mapeadores da Task 2 leem/escrevem: `id, empresa, regiao, cidade, instagram, site, contato, status, potencial, pedido_minimo, condicao_atacado, origem, data_contato, vendas, decisao, obs, is_active, created_at, updated_at`.

- [ ] **Step 1: Escrever o arquivo de migração**

Create `supabase/b2b.sql`:

```sql
-- B2B / Atacado: pipeline de lojas multimarcas e pontos de venda (prospecção + revenda).
-- Espelha a tabela public.afiliados, sem a máquina de cupom/comissão/venda-mensal.
-- Rodar UMA vez no SQL Editor do Supabase.

create table if not exists public.b2b (
  id uuid primary key default gen_random_uuid(),
  empresa text not null,
  regiao text default '',
  cidade text default '',
  instagram text default '',
  site text default '',
  contato text default '',
  status text default 'A contatar',
  potencial text default '',
  pedido_minimo text default '',
  condicao_atacado text default '',
  origem text not null default 'ativo',  -- 'ativo' (nós prospectamos) | 'landing' (entrou sozinho)
  data_contato date,
  vendas numeric default 0,
  decisao text default '',
  obs text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.b2b enable row level security;

drop policy if exists b2b_select on public.b2b;
create policy b2b_select on public.b2b for select to authenticated using (true);
drop policy if exists b2b_insert on public.b2b;
create policy b2b_insert on public.b2b for insert to authenticated with check (true);
drop policy if exists b2b_update on public.b2b;
create policy b2b_update on public.b2b for update to authenticated using (true) with check (true);
```

- [ ] **Step 2: Conferir o arquivo**

Run: `cat supabase/b2b.sql`
Expected: o conteúdo acima, sem erro de digitação. (Não há como rodar o SQL localmente — ele roda no painel do Supabase; a Patrícia executa no deploy.)

- [ ] **Step 3: Commit**

```bash
git add supabase/b2b.sql
git commit -m "feat(b2b): migracao SQL da tabela de pipeline B2B"
```

---

## Task 2: Camada de dados do B2B em `supabase-client.js`

**Files:**
- Modify: `supabase-client.js` (adicionar funções perto das de afiliados, ~linha 160; e no `return {...}`, ~linha 190)
- Test: `test/b2b.test.js` (criar)

**Interfaces:**
- Consumes: `client()`, `must()` (já existem no módulo); formato de linha da Task 1.
- Produces (usados pela Task 3):
  - `KMDB.b2bFromRow(row) -> obj camelCase` com campos: `id, empresa, regiao, cidade, instagram, site, contato, status, potencial, pedidoMinimo, condicaoAtacado, origem, dataContato, vendas(Number), decisao, obs, isActive, createdAt`
  - `KMDB.b2bToRow(obj) -> row snake_case` (só chaves presentes; `data_contato` vira `null` se vazio; `vendas` vira Number)
  - `KMDB.listB2b() -> Promise<obj[]>` (só `is_active=true`, ordenado por `created_at`)
  - `KMDB.insertB2b(obj) -> Promise<obj>`
  - `KMDB.updateB2b(id, patch) -> Promise<obj>` (seta `updated_at`)
  - `KMDB.setB2bActive(id, active) -> Promise`

- [ ] **Step 1: Escrever os testes que falham**

Create `test/b2b.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert');
// Carrega supabase-client em contexto Node com stubs globais mínimos (padrão do mappers.test.js).
global.window = {};
global.self = global.window;
window.KM_CONFIG = { url: 'http://x', anonKey: 'k' };
window.supabase = { createClient: () => ({ auth: {}, from: () => ({}) }) };
const KMDB = require('../supabase-client.js');

test('b2bFromRow converte snake_case para camelCase e aplica defaults', () => {
  const row = { id: 'b1', empresa: 'Loja X', regiao: 'Sul', cidade: 'SP', instagram: '@x',
    site: 'x.com', contato: 'a@x.com', status: 'Em conversa', potencial: 'Alto',
    pedido_minimo: '50 peças', condicao_atacado: '-40%', origem: 'landing',
    data_contato: '2026-11-09', vendas: '1234.5', decisao: 'Manter', obs: 'ok',
    is_active: true, created_at: '2026-11-09T00:00:00Z' };
  const b = KMDB.b2bFromRow(row);
  assert.strictEqual(b.empresa, 'Loja X');
  assert.strictEqual(b.pedidoMinimo, '50 peças');
  assert.strictEqual(b.condicaoAtacado, '-40%');
  assert.strictEqual(b.origem, 'landing');
  assert.strictEqual(b.dataContato, '2026-11-09');
  assert.strictEqual(b.vendas, 1234.5);
  assert.strictEqual(b.isActive, true);
});

test('b2bFromRow aplica defaults quando campos vêm vazios', () => {
  const b = KMDB.b2bFromRow({ id: 'b2', empresa: 'Y', is_active: true, created_at: 'z' });
  assert.strictEqual(b.status, 'A contatar');
  assert.strictEqual(b.origem, 'ativo');
  assert.strictEqual(b.vendas, 0);
  assert.strictEqual(b.potencial, '');
  assert.strictEqual(b.dataContato, '');
});

test('b2bToRow converte camelCase para snake_case, sem id, data vazia vira null', () => {
  const row = KMDB.b2bToRow({ empresa: 'Z', pedidoMinimo: '30', condicaoAtacado: '-35%',
    dataContato: '', vendas: '10', origem: 'ativo' });
  assert.strictEqual(row.empresa, 'Z');
  assert.strictEqual(row.pedido_minimo, '30');
  assert.strictEqual(row.condicao_atacado, '-35%');
  assert.strictEqual(row.data_contato, null);
  assert.strictEqual(row.vendas, 10);
  assert.ok(!('id' in row));
  assert.ok(!('pedidoMinimo' in row));
});
```

- [ ] **Step 2: Rodar os testes pra ver falhar**

Run: `node --test test/b2b.test.js`
Expected: FAIL — `KMDB.b2bFromRow is not a function` (ainda não existe).

- [ ] **Step 3: Implementar os mapeadores e o CRUD**

Em `supabase-client.js`, logo depois da função `afiliadoToRow` (termina na linha ~78, antes do comentário `// ---- runtime (browser) ----`), adicionar:

```js
  function b2bFromRow(r) {
    return { id: r.id, empresa: r.empresa, regiao: r.regiao || '', cidade: r.cidade || '',
      instagram: r.instagram || '', site: r.site || '', contato: r.contato || '',
      status: r.status || 'A contatar', potencial: r.potencial || '',
      pedidoMinimo: r.pedido_minimo || '', condicaoAtacado: r.condicao_atacado || '',
      origem: r.origem || 'ativo', dataContato: r.data_contato || '',
      vendas: Number(r.vendas) || 0, decisao: r.decisao || '', obs: r.obs || '',
      isActive: r.is_active, createdAt: r.created_at };
  }
  function b2bToRow(b) {
    var row = {};
    ['empresa','regiao','cidade','instagram','site','contato','status','potencial','origem','decisao','obs'].forEach(function (k) { if (b[k] !== undefined) row[k] = b[k]; });
    if (b.pedidoMinimo !== undefined) row.pedido_minimo = b.pedidoMinimo;
    if (b.condicaoAtacado !== undefined) row.condicao_atacado = b.condicaoAtacado;
    if (b.dataContato !== undefined) row.data_contato = b.dataContato || null;
    if (b.vendas !== undefined) row.vendas = Number(b.vendas) || 0;
    return row;
  }
```

Depois, logo após a função `setAfiliadoActive` (linha ~160), adicionar o CRUD:

```js
  async function listB2b() {
    return (must(await client().from('b2b').select('*').eq('is_active', true).order('created_at'))).map(b2bFromRow);
  }
  async function insertB2b(b) { return b2bFromRow(must(await client().from('b2b').insert(b2bToRow(b)).select().single())); }
  async function updateB2b(id, patch) {
    var row = b2bToRow(patch); row.updated_at = new Date().toISOString();
    return b2bFromRow(must(await client().from('b2b').update(row).eq('id', id).select().single()));
  }
  async function setB2bActive(id, active) { return must(await client().from('b2b').update({ is_active: active }).eq('id', id)); }
```

Por fim, no objeto `return { ... }` (a linha dos afiliados é ~190: `afiliadoFromRow: afiliadoFromRow, ...`), adicionar logo depois dela:

```js
    b2bFromRow: b2bFromRow, b2bToRow: b2bToRow,
    listB2b: listB2b, insertB2b: insertB2b, updateB2b: updateB2b, setB2bActive: setB2bActive,
```

- [ ] **Step 4: Rodar os testes pra ver passar**

Run: `node --test test/b2b.test.js`
Expected: PASS — 3 testes ok.

- [ ] **Step 5: Rodar a suíte inteira pra garantir que nada quebrou**

Run: `npm test`
Expected: todos os testes passam (os existentes + os 3 novos).

- [ ] **Step 6: Commit**

```bash
git add supabase-client.js test/b2b.test.js
git commit -m "feat(b2b): mapeadores e CRUD no supabase-client + testes"
```

---

## Task 3: View "B2B / Atacado" em `app.js` + nav + wiring

**Files:**
- Modify: `app.js` (estado ~168, NAV ~420, renderContent ~522, pageTitleFor ~467, bloco novo depois de `removeAfiliado` ~676, change handler ~1625, click handler ~1492)
- Modify: `index.html` (bumps de versão)

**Interfaces:**
- Consumes: `KMDB.listB2b/insertB2b/updateB2b/setB2bActive` (Task 2); helpers já existentes `esc`, `icon`, `showToast`, `afilMoney`, `afilLink`; constante `AFIL_DECISAO` (já existe, ~linha 539); `state`, `renderContent`, `parseHash` (já resolve `#/b2b` → `name:'b2b'` pela regra genérica da linha 398).
- Produces: aba navegável em `#/b2b` com tabela editável inline.

- [ ] **Step 1: Adicionar o estado**

Em `app.js`, na definição de `state` (linha 168 termina em `afiliados:[], afiliadosLoaded:false`), trocar essa linha por:

```js
  afiliados:[], afiliadosLoaded:false,
  b2b:[], b2bLoaded:false
```

- [ ] **Step 2: Adicionar o item de navegação**

Em `NAV_AFTER_AREAS` (~linha 420), logo depois da linha do afiliados `{route:'#/afiliados', label:'Afiliados', icon:'sales', match:'afiliados'},`, inserir:

```js
  {route:'#/b2b', label:'B2B / Atacado', icon:'sales', match:'b2b'},
```

- [ ] **Step 3: Ligar no `renderContent`**

Em `renderContent` (~linha 522), logo depois de `else if(r.name==='afiliados') el.innerHTML = viewAfiliados();`, inserir:

```js
  else if(r.name==='b2b') el.innerHTML = viewB2b();
```

- [ ] **Step 4: Adicionar o título da página**

Em `pageTitleFor` (~linha 467), logo depois da linha do afiliados, inserir:

```js
  if(r.name==='b2b') return ['B2B / Atacado', 'Lojas multimarcas e pontos de venda: prospecção e revenda'];
```

- [ ] **Step 5: Adicionar as constantes + a view + add/remove**

Em `app.js`, logo depois da função `removeAfiliado` (termina ~linha 676, antes do comentário `/* ======================= MAPAS MENTAIS ======================= */`), inserir o bloco inteiro:

```js
/* ======================= B2B / ATACADO ======================= */
var B2B_STATUS = ['A contatar','Contatado','Em conversa','Proposta enviada','Cliente ativo','Recusou','Pausado'];
var B2B_POTENCIAL = ['','Alto','Médio','Baixo'];

function viewB2b(){
  if(!state.b2bLoaded){
    KMDB.listB2b().then(function(list){ state.b2b=list; state.b2bLoaded=true; if(state.route.name==='b2b') renderContent(); })
      .catch(function(){ showToast('Não foi possível carregar o B2B.'); });
    return '<div class="empty-state" style="padding:40px 0;">Carregando B2B...</div>';
  }
  var list = state.b2b.slice().sort(function(a,b){ return String(a.empresa).localeCompare(String(b.empresa)); });
  var ativos=0, vendas=0, leads=0;
  list.forEach(function(b){ if(b.status==='Cliente ativo')ativos++; vendas+=(b.vendas||0); if(b.origem==='landing')leads++; });

  var banner = '<div class="afil-rules"><b>Canal B2B:</b> lojas multimarcas e pontos de venda. Prospecção ativa (nós buscamos) + passiva (cadastro pela landing). Preencha pedido mínimo e condição de atacado com os números reais.</div>';

  var kpis = '<div class="afil-kpis">'+
    '<div class="afil-kpi"><span>Clientes ativos</span><b>'+ativos+'</b><small>de '+list.length+' no pipeline</small></div>'+
    '<div class="afil-kpi"><span>Vendas acumuladas</span><b>'+afilMoney(vendas)+'</b><small>total no atacado</small></div>'+
    '<div class="afil-kpi"><span>Leads da landing</span><b>'+leads+'</b><small>entraram sozinhos</small></div>'+
  '</div>';

  var addForm = '<div class="afil-add">'+
    '<input id="b2bEmpresa" placeholder="Nome da empresa/loja">'+
    '<input id="b2bIg" placeholder="@instagram">'+
    '<input id="b2bReg" placeholder="Região">'+
    '<input id="b2bCidade" placeholder="Cidade">'+
    '<button class="btn btn-primary" id="b2bAddBtn">'+icon('plus',16)+'<span>Incluir</span></button>'+
  '</div>';

  var rows='';
  list.forEach(function(b){
    var lk = afilLink(b.instagram);
    var igHtml = lk ? '<a href="'+lk+'" target="_blank" rel="noopener" class="afil-ig">'+esc(b.instagram)+'</a>' : '<span class="afil-ig">'+esc(b.instagram)+'</span>';
    var origemBadge = b.origem==='landing' ? ' <span style="font-size:10px;background:#fffa2a;color:#000;padding:1px 6px;border-radius:7px;font-weight:700;">landing</span>' : '';
    rows += '<tr>'+
      '<td><b>'+esc(b.empresa)+'</b>'+origemBadge+'<br>'+igHtml+'</td>'+
      '<td>'+esc(b.regiao)+(b.cidade?'<br><small>'+esc(b.cidade)+'</small>':'')+'</td>'+
      '<td><input class="afil-in" data-b2b-id="'+b.id+'" data-b2b-field="contato" value="'+esc(b.contato)+'" placeholder="e-mail/WhatsApp"></td>'+
      '<td><input class="afil-date" type="date" data-b2b-id="'+b.id+'" data-b2b-field="dataContato" value="'+esc(b.dataContato||'')+'"></td>'+
      '<td><select class="afil-sel" data-b2b-id="'+b.id+'" data-b2b-field="status">'+B2B_STATUS.map(function(s){return '<option'+(s===b.status?' selected':'')+'>'+s+'</option>';}).join('')+'</select></td>'+
      '<td><select class="afil-sel" data-b2b-id="'+b.id+'" data-b2b-field="potencial">'+B2B_POTENCIAL.map(function(p){return '<option value="'+p+'"'+(p===(b.potencial||'')?' selected':'')+'>'+(p||'—')+'</option>';}).join('')+'</select></td>'+
      '<td><input class="afil-in" data-b2b-id="'+b.id+'" data-b2b-field="pedidoMinimo" value="'+esc(b.pedidoMinimo)+'" placeholder="ex: 50 peças"></td>'+
      '<td><input class="afil-in" data-b2b-id="'+b.id+'" data-b2b-field="condicaoAtacado" value="'+esc(b.condicaoAtacado)+'" placeholder="ex: -40%"></td>'+
      '<td><input class="afil-num" type="number" min="0" step="1" data-b2b-id="'+b.id+'" data-b2b-field="vendas" value="'+(b.vendas||0)+'"></td>'+
      '<td><select class="afil-sel" data-b2b-id="'+b.id+'" data-b2b-field="decisao">'+AFIL_DECISAO.map(function(d){return '<option value="'+d+'"'+(d===(b.decisao||'')?' selected':'')+'>'+(d||'—')+'</option>';}).join('')+'</select></td>'+
      '<td><input class="afil-in" data-b2b-id="'+b.id+'" data-b2b-field="obs" value="'+esc(b.obs)+'" placeholder="obs"> <span class="trash" data-del-b2b="'+b.id+'">excluir</span></td>'+
    '</tr>';
  });

  return '<div class="afil-wrap">'+
    banner + kpis + addForm +
    '<div class="afil-tablewrap"><table class="afil-table"><thead><tr>'+
      '<th>Empresa</th><th>Região / cidade</th><th>Contato</th><th>Data contato</th><th>Status</th><th>Potencial</th><th>Pedido mín.</th><th>Cond. atacado</th><th>Vendas</th><th>Decisão</th><th>Obs.</th>'+
    '</tr></thead><tbody>'+rows+'</tbody></table></div>'+
  '</div>';
}

function addB2bFlow(){
  var empresa=(document.getElementById('b2bEmpresa').value||'').trim();
  if(!empresa){ showToast('Dê um nome à empresa.'); return; }
  var novo={ empresa:empresa, instagram:(document.getElementById('b2bIg').value||'').trim(),
    regiao:(document.getElementById('b2bReg').value||'').trim(), cidade:(document.getElementById('b2bCidade').value||'').trim(),
    site:'', contato:'', status:'A contatar', potencial:'', pedidoMinimo:'', condicaoAtacado:'',
    origem:'ativo', dataContato:null, vendas:0, decisao:'', obs:'' };
  KMDB.insertB2b(novo).then(function(row){ state.b2b.push(row); renderContent(); showToast('Empresa incluída.'); })
    .catch(function(){ showToast('Não foi possível incluir.'); });
}
function removeB2b(id){
  KMDB.setB2bActive(id,false).then(function(){ state.b2b=state.b2b.filter(function(x){return x.id!==id;}); renderContent(); showToast('Empresa removida.'); })
    .catch(function(){ showToast('Não foi possível remover.'); });
}
```

- [ ] **Step 6: Ligar o handler de `change` (edição inline)**

No listener `document.addEventListener('change', ...)`, logo depois do bloco do afiliados (termina com o `return;` da linha ~1641, antes de `if(e.target.id==='mmColor' ...)`), inserir:

```js
  var b2bEl = e.target.closest('[data-b2b-id]');
  if(b2bEl){
    var bid=b2bEl.getAttribute('data-b2b-id'), bfld=b2bEl.getAttribute('data-b2b-field');
    var b=state.b2b.find(function(x){return x.id===bid;});
    if(!b) return;
    var bval=b2bEl.value, bpatch={};
    if(bfld==='vendas'){ b.vendas=parseFloat(String(bval).replace(',','.'))||0; bpatch.vendas=b.vendas; }
    else if(bfld==='dataContato'){ b.dataContato=bval||null; bpatch.dataContato=b.dataContato; }
    else { b[bfld]=bval; bpatch[bfld]=bval; }
    KMDB.updateB2b(bid, bpatch).catch(function(){ showToast('Não salvou a alteração.'); });
    renderContent();
    return;
  }
```

- [ ] **Step 7: Ligar o handler de `click` (incluir / excluir)**

No handler de clique, logo depois do bloco `// ---- Afiliados ----` (a linha do `delAfil` ~1492), inserir:

```js

  // ---- B2B / Atacado ----
  if(e.target.closest('#b2bAddBtn')){ addB2bFlow(); return; }
  var delB2b=e.target.closest('[data-del-b2b]');
  if(delB2b){ removeB2b(delB2b.getAttribute('data-del-b2b')); return; }
```

- [ ] **Step 8: Bump das versões de asset no `index.html`**

Em `index.html`, trocar:
- `app.js?v=25` → `app.js?v=26`
- `supabase-client.js?v=14` → `supabase-client.js?v=15`

Run: `grep -oE '(app|supabase-client)\.js\?v=[0-9]+' index.html | sort -u`
Expected: `app.js?v=26` e `supabase-client.js?v=15`.

- [ ] **Step 9: Rodar a suíte (garantir que o app.js não quebrou sintaxe)**

Run: `npm test`
Expected: todos os testes passam (os mapeadores B2B via `node --test` carregam `supabase-client.js`; `app.js` não é testado por unidade, então a verificação dele é no navegador no passo seguinte).

- [ ] **Step 10: Verificação no navegador (obrigatória — lição do projeto)**

Subir local e abrir:

Run: `npm run serve` (serve em `http://localhost:5173`)
Conferir, logado:
1. Item "B2B / Atacado" aparece na sidebar (abaixo de Afiliados).
2. Clicar nele abre a aba sem erro no console; título "B2B / Atacado".
3. Incluir uma empresa pelo formulário → aparece na tabela (e persiste após recarregar — exige a tabela já criada no Supabase; se ainda não rodou o `b2b.sql`, o carregamento mostra o toast de erro: nesse caso rodar a migração primeiro).
4. Editar status/potencial/contato/vendas inline → recarregar a página → valor mantido.
5. "excluir" some a linha (exclusão lógica) e não volta no reload.

> **Pré-requisito do passo 3-5:** a migração `supabase/b2b.sql` (Task 1) já precisa ter sido rodada no SQL Editor do Supabase pela Patrícia. Sem a tabela, a view carrega mas o CRUD falha com toast.

- [ ] **Step 11: Commit**

```bash
git add app.js index.html
git commit -m "feat(b2b): aba B2B/Atacado com pipeline editavel (nav, view, CRUD inline)"
```

---

## Deploy (após as 3 tasks aprovadas)

1. Patrícia roda `supabase/b2b.sql` no SQL Editor do Supabase (projeto `wlrkfgbusvpaexndsdse`).
2. `git push` no `master` (conta `kabelerastore`) → GitHub Pages publica.
3. Conferir no ar (`https://gerenciador.kabelera.com.br`) com `?v=26`/`?v=15` ativos (hard refresh no mobile).

---

## Self-Review (feito)

- **Cobertura do spec (Frente 1):** tabela `b2b` espelhando afiliados ✓ (Task 1); campos de revenda `pedido_minimo`/`condicao_atacado` ✓; `status` default "A contatar" ✓; `potencial` alto/médio/baixo ✓ (Task 3 constante); `origem` ativo/landing pro princípio ativo+passivo ✓ (coluna + badge); view no padrão da aba Afiliados ✓; RLS igual afiliados ✓. Colunas de dashboard (`respondeu`/`data_resposta`/`custo`) **fora de escopo** — são da Frente 5, como o spec indica. Insert anônimo da landing **fora de escopo** — Frente 2.
- **Placeholders:** nenhum "TBD/TODO"; todo passo tem código ou comando reais.
- **Consistência de tipos:** `b2bFromRow`/`b2bToRow`/`listB2b`/`insertB2b`/`updateB2b`/`setB2bActive` usados na Task 3 batem com os nomes definidos/exportados na Task 2; campos camelCase (`pedidoMinimo`, `condicaoAtacado`, `dataContato`) idênticos entre mapeador, view, add-flow e change-handler.
