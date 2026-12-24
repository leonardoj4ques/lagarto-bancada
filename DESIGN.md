# DESIGN.md | Padrão Visual e Ergonomia PWA (v2.0)
Diretrizes técnicas de identidade visual, proporção, áreas seguras e ergonomia para o **LAGARTO | Infusões & CMV** (React 19 + Tailwind CSS v4 + Vite PWA).

## 1. Direção Visual: Alambique & Botica Brasileira
* **Tema Claro (padrão):** papel linho quente (`#F4EFE6`), cartões creme (`#FCF9F4`), campos elevados (`#FFFFFF`), superfície secundária (`#EAE2D4`), bordas quentes (`#DDD4C5`), tinta carvão (`#1C1917`), texto secundário (`#5C554C`).
* **Tema Escuro opcional (Modo Escuro de Balcão):** ardósia quente (`#141210`), cartões (`#1D1A17`), campos (`#26221E`), bordas (`#37312B`), tinta creme (`#F5EFE6`), texto secundário (`#B5ABA0`).
* **Acentos funcionais:** âmbar de barril (`#9A4A12` no claro, `#D9823B` no escuro) para ações primárias e teor alcoólico; verde botânico (`#27543E` / `#54A87E`) para botânicos e CMV ótimo; terracota (`#A93226` / `#E06D60`) para alertas e CMV elevado.
* **Geometria:** cartões com cantos suaves (`rounded-xl`), campos e botões táteis (`rounded-lg`), pílulas e barras de progresso (`rounded-full`).
* **Tokens semânticos:** todas as cores vivem em variáveis CSS (`--lagarto-*`) mapeadas no `@theme inline` em `src/index.css`, com sincronização automática de `<meta name="theme-color" id="lagarto-theme-color">` e restauração para preto e branco puro em `@media print`.

## 2. Unidade, Frame Base e Fluidez
* Validação primária em retrato móvel de `375 px` a `440 px` (`390 x 844 px` como referência), paisagem curta (`844 x 390 px`), tablets e desktop (`1280 px+`).
* Cartões e listas ocupam a largura útil (`w-full`) respeitando margens laterais e crescem conforme o conteúdo (`min-h`, sem altura fixa).
* Densidade configurável por aparelho (`Automática`, `Compacta`, `Confortável`) via `html[data-density]`.

## 3. Safe Area e Sangria de Fundo
* Manter `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />` no `index.html`.
* Respeitar os 4 lados via `env(safe-area-inset-top/right/bottom/left)`.
* **Cabeçalho superior iOS standalone:** preservar `padding-top: calc(env(safe-area-inset-top, 0px) + 20px)` com fundo sólido `var(--lagarto-paper)` na faixa da barra de status.
* **Tab Bar inferior móvel:** 4 abas fixas (`Infusões`, `CMV`, `Biblioteca`, `Lotes`) com altura útil de `56 px` acima de `env(safe-area-inset-bottom)`.

## 4. Ergonomia, Tipografia e Acessibilidade
* Alvo de toque mínimo de `44 x 44 px` (`min-h-[44px] min-w-[44px]`) em todos os controles clicáveis.
* Todos os campos `<input>`, `<select>` e `<textarea>` usam `font-size >= 16px` (`text-base`) para evitar zoom automático no Safari iOS, com `inputMode="decimal"` nos campos numéricos e `touch-action: manipulation`.
* Usar `min-h-[100dvh]` no contêiner raiz, `max-h-[*dvh]` em modais, `overflow-x-clip` contra rolagem lateral e `tabular-nums` em todos os indicadores.
* Padrão `pt-BR`: vírgula decimal (`0,62 ml/g`, `R$ 12,50`) e espaço antes das unidades (`270 ml`, `1.000 ml`).
