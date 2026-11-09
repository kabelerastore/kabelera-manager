# Gerente Comercial da Kabelera — Design

**Data:** 2026-11-09
**Autor:** Patrícia Alexandrina (sócia, Marketing e Marca) + Claude
**Status:** aprovado em brainstorming, pronto pra plano de implementação

---

## 1. Visão geral

Criar uma **funcionária-skill** (no padrão da Fortuna e da Claudina) que seja a **gerente comercial da Kabelera**, dona dos dois canais de parceria da marca:

- **Afiliados / especialistas** — salões de cachos, trancistas afro, influencers que vendem no próprio salão (modelo cupom + comissão). Pipeline já existe no app (tabela `afiliados`, 42 perfis carregados).
- **B2B / atacado** — lojas multimarcas e pontos de venda que revendem a Kabelera (modelo atacado/revenda). Pipeline a criar.

Ela cobre o ciclo comercial inteiro: **pesquisa → análise de potencial → argumentos de pitch → registro no pipeline → material/proposta → abordagem personalizada → envio escalonado → leitura de respostas → métricas**.

Princípio central: **cada canal funciona ATIVO + PASSIVO**.
- **Ativo:** a gerente sai atrás (prospecção: pesquisa, dossiê, e-mail, proposta sob medida).
- **Passivo:** quem encontra a Kabelera se cadastra sozinho por uma landing HTML.
- Os dois fluxos, nos dois segmentos, caem no **mesmo pipeline** (abas Afiliados e B2B) e no **mesmo dashboard comercial**.

Escopo: **só comercial** (B2B + Afiliados). **Tráfego pago continua 100% com a Fortuna** (`/trafego`) — esta skill não toca anúncios.

**Nome/persona:** em aberto. Patrícia batiza depois (renomear é trivial). No spec e no código usar o placeholder `gerente-comercial`.

---

## 2. Regras duras (inegociáveis — vão pra skill)

1. **Nada é enviado sem ok explícito de Patrícia OU do Caio** (qualquer um dos dois destrava — não precisa dos dois). Ela monta tudo e espera.
2. **Preview obrigatório antes de qualquer envio em lote:** lista final + corpo de cada e-mail + anexo/link. Só dispara depois do "pode mandar".
3. **Dossiê sempre:** todo alvo vem com pesquisa + análise de potencial + argumentos, pra Patrícia/Caio refinarem antes.
4. **Personalização obrigatória:** o contato prova que ela estudou o alvo ("vi que você é referência em tranças afro na Zona Leste…"). Nada de e-mail genérico.
5. **Material certo por segmento:** Afiliado recebe material de afiliado; B2B recebe material de atacado. **O pitch de captação de investimento NUNCA vai pra parceiro/loja** — fica só pra investidor.
6. **Só números reais:** comissão, cupom, margem, pedido mínimo, condições de atacado — apenas o que Patrícia/Caio fornecerem. Nunca inventar número.
7. **Tudo em HTML:** todo material que ela cria é página web conectável ao site (base por segmento, proposta por alvo, landings). Nada de PDF/pptx como entregável.
8. **Leitura do app/web é livre; escrita (novos registros, mudança de status) é mostrada antes de gravar.**
9. **Idioma e voz:** português brasileiro correto, voz da marca Kabelera (direta, afrocentrada, identidade amarelo `#fffa2a`/preto). Sem fórmula de "girl boss", sem "apareça todo dia", sem promessa de resultado rápido.

---

## 3. O ciclo comercial (por alvo)

1. **Pesquisa** — caça na web por região/critério (ou aceita lista pronta de Patrícia/Caio). Coleta: nome, @instagram, região/bairro, contato público, porte/seguidores.
2. **Análise de potencial** — investiga cada marca/pessoa e produz um **dossiê**: o que faz, público, encaixe com a Kabelera, engajamento, região. Fecha com **nota de potencial (alto / médio / baixo) + justificativa**.
3. **Argumentos de pitch sob medida** — pra cada alvo, as vantagens e os argumentos certos daquele caso (especialista ≠ atacadista). Insumo do e-mail e da proposta.
4. **Registro no Kabelera Manager** — grava no app (não em planilha): Afiliados na aba existente; B2B na aba nova. Status inicial "A contatar" (ou "Lead recebido" se veio pela landing).
5. **Material / proposta** — monta rascunho em HTML (base do segmento + proposta sob medida do alvo); Patrícia/Caio validam.
6. **Abordagem personalizada** — e-mail no tom da marca que prova que ela estudou o alvo, com o link/anexo do material certo. Dossiê + rascunho vão pra revisão.
7. **Envio escalonado** — só depois do ok de um dos dois, ela **espaça e agenda** os envios ao longo do tempo (proteção de reputação do e-mail).
8. **Leitura de respostas** — lê a caixa da Kabelera (`contato.kabelera@gmail.com`) pra detectar respostas e atualizar o status no pipeline.
9. **Métricas** — tudo que ela faz alimenta o dashboard comercial (ver §4, Frente 5).

---

## 4. As 6 frentes (decomposição + ordem)

Ordem de construção aprovada: **1 → 3 → 4 → 5 → 2 → 6**. Cada frente ganha seu próprio ciclo spec → plano → implementação; este documento é o retrato-mãe.

### Frente 1 — Aba B2B no app *(build pequeno)*
Nova tabela `b2b` no Supabase espelhando `afiliados`, com campos de revenda. View nova no Kabelera Manager no mesmo padrão da aba Afiliados.

Campos propostos (ajustar no plano): `id`, `empresa`, `regiao`, `cidade`, `instagram`, `site`, `contato`, `responsavel`, `porte`, `status` (default `'A contatar'`), `potencial` (alto/médio/baixo), `pedido_minimo`, `condicao_atacado`, `origem` (`ativo` | `landing`), `data_contato`, `respondeu` (bool), `data_resposta`, `custo`, `vendas` (numeric), `decisao`, `obs`, `is_active`, `created_at`, `updated_at`. RLS no mesmo molde de `afiliados` (select/insert/update a `authenticated`), **mais** um insert público/anon restrito pra captação da landing (ver Frente 2).

Observação: a tabela `afiliados` atual não tem `data_contato`/`respondeu`/`data_resposta`/`origem`/`custo` — pra o dashboard (Frente 5) medir contatos e respostas por dia, essas colunas precisam ser **adicionadas também à `afiliados`** via migração. Decidir no plano da Frente 1 (ou numa migração compartilhada).

### Frente 3 — A skill (o cérebro) *(coração do projeto)*
A skill `gerente-comercial` (nome placeholder). Implementa todo o ciclo §3 e todas as regras §2. Lê o app (abas afiliados/b2b), pesquisa na web, escreve dossiês/argumentos/e-mails/propostas, propõe escrita no pipeline (mostrando antes), e orquestra o envio via Gmail da Kabelera. Catalogar em `02 — Arsenal/Skills & Agentes` do Obsidian ao final.

### Frente 4 — Materiais-base + propostas sob medida *(co-criados, HTML)*
- **Base por segmento** (2 páginas HTML): uma de Afiliado (cupom, comissão, como ganha) e uma de B2B (atacado, margem, pedido mínimo). Com os **números reais** que Patrícia vai fornecer.
- **Proposta sob medida por alvo** (HTML): a apresentação específica de cada salão/loja, puxando do dossiê e dos argumentos. Rascunho dela → validação.

### Frente 5 — Dashboard comercial no app *(build médio)*
Nova view de métricas no Kabelera Manager (padrão da aba Métricas já existente). Mede, por canal e por período:
- Prospecções feitas, contatos enviados, respostas recebidas, **taxa de resposta**.
- O que fechou / não fechou, vendas, **custo**, avanço no tempo.
- Captações/dia (ativo vs passivo).

Fonte: tabelas `afiliados` + `b2b` (status, datas, custo, vendas, origem). Pode exigir um log leve de eventos de contato se a contagem diária não sair só dos campos de data.

### Frente 2 — Landings HTML (apresentação online + captação) *(build grande, conecta no app)*
Páginas HTML pra ir pro ar num domínio, **ativo + passivo**. Cada uma apresenta e capta contato, alimentando o pipeline.

- **Landing Afiliado:** apresenta a parceria (cupom, comissão, como ganha) + prova social + **captação** ("quero ser afiliado": e-mail + contato) → insere na aba Afiliados como lead (`origem='landing'`, status `'Lead recebido'`).
- **Landing B2B:** apresenta a marca + prova social (dados que Patrícia vai fornecer) + **captação** (e-mail + contato) + **próximo passo: calculadora de orçamento/pedido** (escolhe produtos e quantidades, vê valor no atacado, envia) → insere na aba B2B como lead + pedido de orçamento, pra responderem depois.

Integração: captação escreve no Supabase do Kabelera Manager (insert público/anon com RLS restrita — só insert, nunca leitura). **Dependência:** a calculadora exige um **catálogo de produtos com preço de atacado** — não existe tabela de produtos no app hoje; definir no plano da Frente 2 (tabela `produtos` ou catálogo embutido).

É o build mais pesado; fica pro fim da sequência, com seu próprio spec detalhado.

### Frente 6 — Cadência diária + agendamento escalonado *(infra, decidir no plano)*
- **Preparo diário** do dossiê + rascunhos (pelo menos diário): Patrícia/Caio chamam a skill, ou deixamos agendado na nuvem — decidir no plano.
- **Gate de aprovação:** ok de Patrícia OU Caio.
- **Envio escalonado pós-ok:** os e-mails não saem todos de uma vez; são espaçados/agendados ao longo do tempo.

**Decisão de implementação em aberto (resolver no plano da Frente 6):** por qual e-mail e com qual mecanismo os disparos saem de forma agendada/escalonada. Candidatos:
- (a) Gmail da Kabelera via MCP — pessoal e já logado, mas só envia com sessão viva; escalonar exigiria rotina agendada na nuvem (skill `schedule`/cron).
- (b) Infra que o app já tem (Resend + pg_cron do Kabelera Manager) — robusta pra agendar/espaçar, mas sai de `@kabelera.com.br`, não do Gmail; avaliar se é bom pra abordagem fria.
Resolver antes de implementar a Frente 6.

---

## 5. Integração e arquitetura

- **Pipeline único no Kabelera Manager** (`projetos/kabelera-manager`, Supabase ref `wlrkfgbusvpaexndsdse`): abas Afiliados (existe) + B2B (nova). Fonte de verdade do comercial.
- **Dashboard comercial** lê desse mesmo banco.
- **Landings** escrevem no mesmo banco (insert anon restrito).
- **Skill** lê o banco, pesquisa na web, e usa o **Gmail da Kabelera** (`contato.kabelera@gmail.com`) pra abordagem e pra ler respostas.
- **Materiais** são HTML conectáveis ao site da Kabelera.

Segurança: seguir o playbook do Kabelera Manager — RLS é a única proteção, chave publishable é pública por design, insert anon da landing deve ser **só insert** (nunca select), todo campo vindo do usuário (nome da empresa, etc.) passa por `esc()` ao renderizar no app.

---

## 6. Dependências de dados (de Patrícia / Caio)

Pra o projeto ser verdadeiro, faltam informações que só eles têm:
1. **Condições comerciais Afiliado:** % de cupom pro cliente, % de comissão pro salão, regras.
2. **Condições comerciais B2B:** pedido mínimo, desconto de atacado, margem sugerida, prazos.
3. **Catálogo de produtos + preço de atacado** (pra calculadora da landing B2B).
4. **Prova social / dados:** pra quem a Kabelera já vendeu, resultados, números pra apresentação B2B.

Patrícia confirmou que as condições comerciais (1 e 2) **já existem e serão fornecidas**.

---

## 7. Fora de escopo

- Tráfego pago / anúncios (fica com a Fortuna).
- Aplicar metodologia da Frente 1 da Lamirrer (PIFO/MPM/Theta) — isto é Kabelera, marca separada.
- Pitch de captação de investimento (existe, mas não é material de parceria).
- Botão formal de aprovação dentro do app (aprovação é por "ok" na conversa; adicionar botão só se pedido no futuro).

---

## 8. Próximo passo

Escrever o **plano de implementação da Frente 1 (Aba B2B)** primeiro (menor, destrava o registro dos dois canais), depois a Frente 3 (Skill). As demais frentes ganham plano próprio na sua vez.
