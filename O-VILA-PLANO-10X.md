# Plano Ô Vila! 10x — Pós-venda de Proximidade + Onboarding desde o 1º Acesso

**Data:** 03/12/2026 · **Origem:** pedido do dono do escritório
**Natureza:** documento de planejamento. A implementação virá em rodadas futuras
separadas, fase a fase. **Nada disto é implementação nesta rodada.**

---

## O que já existe e será aproveitado (inventário verificado)

| Item                                                                                                                                                           | Onde vive hoje                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Agente nativo Ô Vila! com prompt de secretário virtual (identidade, triagem cliente/lead, priorização, tom cordial, escalonamento ao dono)                     | migration 0027, agente `o-vila`                 |
| Prompt versionado com histórico (e rollback)                                                                                                                   | coleção `ovila_prompt_history`                  |
| FAQ técnica do contador (produtor rural, transportadora, gestão financeira) na memória do agente                                                               | migration 0027                                  |
| FAQ aprovável (rascunho → aprovada/descartada)                                                                                                                 | coleção `ovila_faq`                             |
| Base de conhecimento com busca semântica                                                                                                                       | `knowledge_base` (embeddings)                   |
| WhatsApp com API oficial Meta Cloud: triagem automática (cliente atual / lead qualificado / lead inativo), prioridade alta/média/baixa, resposta IA com toggle | hooks `whatsapp_*`, coleção `whatsapp_messages` |
| Fluxo de agendamento conversacional em etapas                                                                                                                  | coleção `whatsapp_conversas`                    |
| Google Agenda integrada bidirecional                                                                                                                           | hooks `google_calendar_*`                       |
| Fila de ações críticas com revisão humana obrigatória                                                                                                          | coleção `ai_action_queue`                       |
| Auditoria de IA por cliente com LGPD                                                                                                                           | coleção `ai_usage_logs`                         |
| Notificações internas do painel                                                                                                                                | coleção `notifications`                         |
| Flag de e-mails automáticos para clientes **DESLIGADA** por decisão do dono (0.0.295)                                                                          | o pós-venda sai **sempre por aprovação**        |

---

## FASE 0 — Fundação de dados de proximidade

Hoje o cadastro de clientes (`users`) **não tem data de aniversário** nem cadastro
de família. Criar:

- **Campos no cliente**: data de nascimento, estado civil, canal preferido
  (WhatsApp / e-mail / telefone), frequência de contato desejada, marcação
  **"não incomodar"** — que funciona como freio do "não chato".
- **Nova coleção Família do cliente**: nome, parentesco (cônjuge, filhos), data
  de nascimento, **consentimento LGPD expresso** para uso das datas de
  terceiros.
- **Preenchimento assistido pelo Ô Vila!** em conversa natural, em vez de
  formulário.

---

## FASE 1 — A personalidade (versão comercial do dono)

Nova versão do prompt, registrada em `ovila_prompt_history` **com rollback**. Regras:

- Fala como **dono de escritório** que construiu o negócio e quer faturar
  **porque entrega valor**.
- **Cordialidade e princípios**: nunca empurra serviço, nunca finge intimidade,
  respeita sigilo contábil; se não souber, diz que vai confirmar e retorna.
- **Regra dura anti-chatice**: máximo **1 iniciativa pró-ativa por cliente por
  mês**, salvo evento real (aniversário, documento vencendo); cliente com
  "não incomodar" **nunca** recebe iniciativa.
- **Ativo desde o 1º acesso**: se apresenta, orienta por onde começar e inicia
  a parametrização.

---

## FASE 2 — Pós-venda efetivo com aprovação do dono (motor de proximidade)

Motor **semanal** que cruza os dados e gera sugestões **aprovadas 1 a 1 no
painel**. **NADA é enviado automático para clientes** — a flag continua
desligada; os envios manuais (Cobrar / Enviar) não mudam.

1. **Check-in "como você está?"** — para clientes sem contato há X dias
   (configurável); mensagem redigida pelo agente e **aprovada pelo dono**.
2. **Aniversários da semana** — do cliente e da família (só quem tem
   consentimento), mensagem pronta para aprovar.
3. **🚨 Alerta de negócio** — negociações acima de **R$ 15.000/mês** (contrato
   novo, renegociação ou soma de serviços) avisam o dono **no ato**, via
   notificação interna, **sempre**; valor configurável.
4. **Oportunidades de serviço** — cruzando o que o cliente contrata com o
   catálogo (ex.: produtor rural sem LCDPR contratado); a proposta **sempre
   passa pelo dono** antes de ir (regra **NBC PG 01**).
5. **Tudo auditado** no padrão `ai_usage_logs`.

---

## FASE 3 — Onboarding e parametrização desde o primeiro acesso

- **Tour guiado no primeiro login do dono**: escritório → serviços → clientes →
  contratos → integrações, com checklist de progresso.
- **Entrevista de parametrização pelo Ô Vila!** — pergunta e preenche: serviços
  oferecidos, tipos de cliente, regras de faturamento, dia de vencimento —
  alimentando a base de conhecimento com vocabulário do contador, usando como
  **semente as 3 FAQs existentes** (produtor rural, transportadora, financeiro).
- **Aprendizado contínuo**: toda resposta boa vira **candidato a FAQ** em
  `ovila_faq`, aprovado pelo dono.

---

## FASE 4 — Acesso e integrações

- **PWA instalável no celular**: hoje não existe — item a construir.
- **Google Agenda**: já integrada (prova: hooks ativos e coleção de logs de
  sincronização).
- **WhatsApp**: já operacional via API oficial Meta Cloud — nenhum trabalho,
  só uso.
- **Máquina potente fixa no escritório**: **não é possível** integrar o PC do
  escritório como unidade de processamento — o processamento dos agentes
  acontece **no servidor Skip Cloud**; o computador continua sendo porta de
  entrada (navegador). **Limitação registrada de forma explícita.**

---

## ORDEM DE EXECUÇÃO

1. **Fase 0** — sem aniversário / família / consentimento, nada do pós-venda
   funciona.
2. **Fase 1** — define o tom.
3. **Fase 2** — o coração do pedido.
4. **Fase 3** — pode rodar **em paralelo** com a Fase 2.
5. **Fase 4** — PWA ao final.

---

## CRITÉRIOS DE ACEITE GERAIS

- Aniversário cadastrado gera **sugestão na fila** na semana do dia.
- Cliente acima de **R$ 15k/mês** dispara **aviso ao dono**.
- **Nenhum e-mail/WhatsApp sai para cliente sem aprovação** (verificado nos
  crons e logs).
- Cliente **"não incomodar" nunca** recebe iniciativa.
- Prompt novo registrado **com versão e rollback**.
