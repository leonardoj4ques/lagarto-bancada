# LAGARTO | Infusões & CMV
Aplicativo de bancada e caderno técnico para produção artesanal de infusões, licores, pré-bateladas e controle financeiro de CMV de bebidas. Funciona como PWA instalável em celulares, tablets e computadores, com operação 100% offline após o primeiro acesso.

**App em produção:** https://lagarto-bancada.vercel.app

## Recursos principais
* **Calculadora de Infusões:** estima teor alcoólico final (% v/v), dulçor adicionado (g/L), composição visual do volume, escalonamento de receitas e ajuste reverso para meta de graduação.
* **Calculadora de CMV de Bebidas:** calcula custo real por dose ou garrafa, CMV %, lucro bruto, custo por litro e preço sugerido por meta de CMV, com importação direta da bancada atual ou de lotes salvos e reaproveitamento de infusões prontas dentro de drinques.
* **Identidade Alambique & Botica Brasileira + Modo Escuro de Balcão:** tema claro artesanal como padrão e modo escuro opcional para operação em bares com baixa iluminação, sincronizado com a barra de status do aparelho.
* **Layout adaptativo multi-dispositivo:** ajusta espaçamento, grades e áreas seguras (inclusive em celulares rotacionados) com densidade configurável por aparelho (`Automática`, `Compacta` ou `Confortável`).
* **Biblioteca editável com custos:** catálogos de frutas, botânicos e bases alcoólicas com busca, filtros, ordenação e preço de compra opcional (`R$/L` e `R$/kg`) integrado ao CMV.
* **Caderno de lotes:** rascunho automático, barra de progresso de maceração, contagem regressiva para coar, repetição rápida de receitas e atalho `Ctrl/Cmd + S` no desktop.
* **Fichas técnicas e PDF:** compartilhamento nativo e exportação de arquivo A4 em PDF via `jsPDF` sob demanda, mesmo sem internet.
* **Backup local (.json):** exportação e importação completa de lotes, fichas de CMV, biblioteca e preferências com confirmação prévia e desfazer.

## Metodologia de cálculo
Os valores exibidos são **estimativas determinísticas** voltadas ao controle artesanal e de bar:
* **Infusões:** balanço volumétrico considerando álcool puro das bases, água cedida pelas frutas (`Peso × Polpa útil × Umidade × Fator de extração`) e deslocamento do açúcar sólido (`0,62 ml/g`).
* **CMV:** custo unitário efetivo por insumo considerando preço de compra, tamanho da embalagem, percentual de perda, custo de embalagem ou guarnição, rendimento e precificação reversa por meta de CMV.

Todos os dados permanecem exclusivamente no armazenamento local (`localStorage`) do dispositivo, sem contas ou servidores externos.

## Stack e comandos
* React 19, TypeScript (`strict`), Vite e Tailwind CSS v4
* `vite-plugin-pwa` (manifesto e cache offline)
* `jsPDF` (carregado sob demanda) e `lucide-react`
* Comandos locais: `npm run dev`, `npm test`, `npm run lint` e `npm run build`

## Créditos
Projeto idealizado e desenvolvido por **Leonardo Jaques** (`@leonardoj4ques`).
