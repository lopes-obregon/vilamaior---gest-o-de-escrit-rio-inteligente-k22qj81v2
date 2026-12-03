# Planejamento — Prioridades e Pesquisa de Mercado (23/11/2026)

> **Plano Ô Vila! 10x — Pós-venda de Proximidade + Onboarding desde o 1º Acesso**
> (03/12/2026): ver **[O-VILA-PLANO-10X.md](./O-VILA-PLANO-10X.md)**.

Documento de registro: **nada disto é implementação nesta rodada**. O objetivo é
fixar a ordem de prioridade acordada com o escritório a partir da pesquisa de
mercado de 23/11 (7 sistemas comparados) e dos pré-requisitos técnicos da
revenda.

## Ordem de prioridade acordada

1. **O1–O3 — Correções básicas e estabilidade** (primeiro, sempre).
2. **Pré-requisitos técnicos da revenda (O12)** — ver seção abaixo; corrigir
   isso DEPOIS, com outros escritórios já usando, sai mais caro e envolve
   dados de terceiros.
3. **O16 — Captação de clientes novos.**
4. **O17 — Venda de mais serviços aos clientes atuais.**

## O12 — Revenda do sistema para outros escritórios (sobe para MÉDIO PRAZO)

Vender o sistema a outros escritórios (revenda) passa a ser médio prazo, logo
depois de O1–O3, **condicionado aos pré-requisitos abaixo**:

- **Multi-tenancy real**: separação total de dados por escritório.
- **Chaves de integração guardadas só no servidor** (nunca expostas ao
  frontend de outros escritórios).
- **Todos os lançamentos na auditoria** (rastreabilidade completa).

⚠️ **Restrição contratual (Termos da Skip/ADAPTA, verificados):** a revenda do
acesso **não é permitida como está** — a licença é "exclusivamente para fins
internos". Caminhos possíveis (a avaliar, sem ação agora):

1. Acordo **Enterprise** com a ADAPTA;
2. Vender **serviço/BPO** usando o sistema internamente (não revender o acesso);
3. **Infraestrutura própria** antes de revender.

## O16 — Captação de clientes novos (NOVA)

- Registro de interessados **com origem e consentimento** (LGPD).
- Funil até a proposta, com **resultado por campanha**.
- Benchmark: entre os 7 sistemas comparados, **só o Omie** tem algo parecido.

## O17 — Venda de mais serviços aos clientes atuais (NOVA)

- O sistema mostra **o que cada cliente contrata** e **avisa** quando surge
  necessidade (mudança de regime, Reforma Tributária etc.).
- **Proposta sempre passa por pessoa** antes de enviar.

## Regras de marketing (obrigatórias para O16/O17)

- **NBC PG 01 (Código de Ética)**: publicidade contábil de natureza
  técnica/científica; **vedada mercantilização**; caráter **informativo**,
  **moderada e discreta**.
- **SEAE** abriu análise em 2021 dos artigos 11, 12 e 15 da NBC PG 01 —
  **conferir no site do CFC a redação vigente antes de campanhas**.
- Contatos captados sujeitos à **LGPD**.

## Estado atual (registro)

- Banco Inter: mTLS impossível na JSVM do PocketBase ($http.send sem client
  cert) — configuração da tela funcional (URL base por ambiente, anexo de
  certificado para PEM, método HTTP + path separados), mas emissão real segue
  **bloqueada por plataforma**; Asaas segue como provedor funcional.
