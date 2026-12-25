# LAGARTO | Bancada

Aplicativo de bancada para produção artesanal de infusões, escalonamento de pré-batch, controle de lotes e cálculo de CMV de bebidas em ambiente de bar. Funciona offline-first como PWA instalável, com login Google opcional e sincronização na nuvem para uso individual ou em equipe.

![React 19](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth_%26_Firestore-DD2C00?style=flat-square&logo=firebase&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline_First-27543E?style=flat-square)

**App em produção:** https://lagarto-bar.vercel.app

## Visão Geral

O **LAGARTO** centraliza os cálculos operacionais e financeiros da bancada de bar em uma interface única, utilizável no celular, tablet ou desktop sem depender de conexão ativa. Ele cobre desde a formulação técnica de infusões e licores (teor alcoólico estimado, diluição por água de frutas, dulçor e rendimento real pós-filtragem) até o preparo de coquetéis em pré-batch e a precificação de drinques ou garrafas por meta de CMV.

<!-- Adicionar screenshots da interface aqui -->

## Funcionalidades

### Infusões, Pré-Batch e CMV
* **Calculadora de Infusões:** estima ABV final (`% v/v`), dulçor adicionado (`g/L`), composição volumétrica, rendimento em garrafas, escalonamento proporcional de receita e ajuste reverso para atingir uma meta de graduação.
* **Calculadora de Pré-Batch:** dimensiona receitas por tamanho/quantidade de garrafas ou número de doses, separa ingredientes que vão na garrafa dos insumos frescos adicionados na hora do serviço (copo, gelo e guarnição em campos individuais), calcula pré-diluição opcional e indica segurança de armazenamento em freezer.
* **Calculadora de CMV guiada:** calcula custo por dose, custo por litro, CMV real, lucro bruto, margem e preço sugerido por meta editável de CMV, com importação direta da bancada de infusões, de lotes salvos ou de receitas de pré-batch.

### Gestão de Lotes e Biblioteca
* **Caderno de lotes:** registra status (`Macerando`, `Filtrado`, `Envasado`), código de lote com máscara estruturada, data prevista de coagem com barra de progresso, notas de bancada e repetição rápida de formulações.
* **Biblioteca editável com custos:** catálogo inicial com **18 botânicos/frutas** e **53 bases líquidas** de coquetelaria (destilados, licores, vermutes, xaropes e não alcoólicos), com busca sem acento, filtros, cadastro rápido e preço de compra opcional (`R$/L` e `R$/kg`) integrado ao CMV.
* **Fichas técnicas e exportação:** geração de ficha completa e rótulo físico em PDF A4 via `jsPDF` (carregado sob demanda), além de compartilhamento de texto formatado.

### Experiência de Bancada e PWA
* **PWA instalável e offline-first:** precache de ativos com Workbox (`vite-plugin-pwa`), rascunho automático no dispositivo e funcionamento completo sem internet após o primeiro carregamento.
* **Ergonomia de balcão:** tema claro padrão e **Modo Escuro de Balcão** sincronizado com a barra de status, densidade configurável por dispositivo (`Automática`, `Compacta`, `Confortável`), suporte a safe areas no iOS, alvos de toque mínimos de `44 x 44 px` e atalho `Ctrl/Cmd + S` no desktop.

### Dados, Sincronização e Modo Equipe
* **Uso local sem conta:** funciona diretamente no `localStorage` do navegador, sem obrigatoriedade de login, com exportação e importação completa em `.json`.
* **Espaço Pessoal na nuvem:** login opcional com Google (Firebase Auth) para sincronizar biblioteca, lotes, receitas de pré-batch, fichas de CMV e preferências entre dispositivos com cache local persistente multi-aba.
* **Modo Equipe / Bar:** criação de espaços compartilhados com código de convite de 8 caracteres (com atalho para WhatsApp), papéis de **Admin** e **Bartender**, e controle de visibilidade financeira (`allowTeamCmv`) validado tanto na interface quanto no servidor via `firestore.rules`.

## Metodologia de Cálculo

Todos os indicadores são **estimativas determinísticas** voltadas ao controle técnico de produção e precificação:

| Módulo | Fórmula / Premissa |
| :--- | :--- |
| **Água cedida por botânicos** | `Peso (g) × Polpa útil (%) × Umidade (%) × Fator de extração (%)` |
| **Deslocamento do açúcar sólido** | `0,62 ml/g` somado ao volume teórico final |
| **Teor alcoólico estimado (% v/v)** | `(Álcool puro das bases / Volume teórico total) × 100` |
| **Dulçor adicionado (g/L)** | `(Açúcar sólido + Açúcar dos xaropes) / (Volume teórico em litros)` com classificação: `Seco` (`0`), `Levemente adocicado` (`<= 30`), `Doce / Infusão adocicada` (`<= 100`), `Perfil licor` (`> 100`) |
| **Micro-medidas no Pré-Batch** | `1 dash = 0,8 ml` e `1 gota = 0,05 ml`; alerta térmico por ABV (`>= 25%` freezer seguro, `15% a 24,9%` risco de cristalização, `< 15%` geladeira) |
| **Custo efetivo no CMV** | `Qtd efetiva = Qtd / (1 - Perda%)`; `Custo linha = Qtd efetiva × (Preço embalagem / Tamanho embalagem)` |
| **CMV % e Preço sugerido** | `CMV % = (Custo por dose / Preço de venda) × 100`; `Preço sugerido = Custo por dose / (Meta CMV / 100)` |
| **Faixas de referência de CMV** | **Drinque / Dose:** ótimo `<= 25%`, saudável `<= 35%`, atenção `> 35%`. **Garrafa / Lote:** ótimo `<= 35%`, saudável `<= 50%`, atenção `> 50%`. |

## Stack Tecnológica

* **Frontend:** React 19, TypeScript (`strict`), Vite 8, `lucide-react`
* **Estilização:** Tailwind CSS v4 (`@tailwindcss/vite`) com tokens semânticos CSS em `src/index.css` e diretrizes em `DESIGN.md`
* **PWA / Offline:** `vite-plugin-pwa` (Workbox) + `localStorage` + persistência multi-aba do Firestore
* **Backend / Auth:** Firebase SDK v13 (Firebase Auth com Google Sign-In e Cloud Firestore Enterprise com regras em `firestore.rules`)
* **Exportação de PDF:** `jspdf` (carregamento dinâmico sob demanda)
* **Testes e Qualidade:** `tsx --test` (testes unitários em `src/utils/*.test.ts` e `src/hooks/*.test.ts`) e checagem de tipos com `tsc --noEmit`

## Como rodar localmente

### Pré-requisitos
* **Bun** (lockfile oficial do projeto: `bun.lock`) ou **Node.js 22+** com `npm`.

### 1. Clonar e instalar dependências

```bash
git clone https://github.com/leonardoj4ques/lagarto-bancada.git
cd lagarto-bancada
bun install
```

Se preferir usar `npm`:

```bash
npm install
```

### 2. Configuração do Firebase (opcional para nuvem)

O aplicativo inicia e funciona normalmente em modo local (`localStorage`) sem exigir configuração adicional.

Para conectar a um projeto Firebase próprio, a aplicação lê a configuração pública do SDK diretamente do arquivo `firebase-applet-config.json` na raiz do repositório (importado em `src/firebase.ts`). O arquivo deve conter as seguintes chaves:

```json
{
  "apiKey": "",
  "appId": "",
  "authDomain": "",
  "messagingSenderId": "",
  "projectId": "",
  "projectNumber": "",
  "storageBucket": "",
  "version": "",
  "firestoreDatabaseId": ""
}
```

> **Observação:** para o login com Google funcionar localmente, o domínio `localhost` precisa estar autorizado no Firebase Authentication do projeto configurado, e as regras de segurança em `firestore.rules` devem estar publicadas no banco definido em `firestoreDatabaseId`.

### 3. Comandos disponíveis

| Comando | Ação |
| :--- | :--- |
| `bun run dev` / `npm run dev` | Sobe o servidor de desenvolvimento Vite em `http://localhost:3000` |
| `bun run build` / `npm run build` | Gera o build de produção e o Service Worker PWA em `dist/` |
| `bun run preview` / `npm run preview` | Serve localmente o build gerado em `dist/` |
| `bun run test` / `npm test` | Executa a suíte de testes unitários com `tsx --test` |
| `bun run lint` / `npm run lint` | Executa a verificação estrita de tipos TypeScript (`tsc --noEmit`) |
| `bun run clean` / `npm run clean` | Remove a pasta `dist/` |

## Créditos

Projeto idealizado e desenvolvido por **Leonardo Jaques** ([@leonardoj4ques](https://github.com/leonardoj4ques)).
