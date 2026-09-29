# MAJUSTUDIO — Auditoria de migrations e testes

Checkpoint auditado: `majustudio-contextual-canvas-v1` / `e578419`.

## Migrations

As migrations são histórico imutável de produção. Não devem ser renomeadas, reordenadas nem removidas depois de aplicadas.

### Sequência atual

- `0001`–`0014`: fundação, Library, DNA, Canvas e geração legada.
- `0015_library_prepared_kind.sql`
- `0015_poyo_image_engine.sql`
- `0016_restore_dna_authorities.sql`
- `0016_video_source_frames.sql`
- `0017_reset_stage6_provider.sql`
- `0018_stage6_core_v1.sql`
- `0019_stage6a_generation_execution.sql`
- `0020_generation_provenance.sql`
- `0021_generation_result_lineage.sql`
- `0022_backfill_generated_library.sql`

Os números repetidos `0015` e `0016` fazem parte do histórico existente e ficam preservados. A regra daqui para frente é nunca reutilizar número anterior; a próxima migration deve começar em `0023_...`.

## Testes

A suíte Stage 6 parece grande porque muitos arquivos são contratos pequenos e independentes. Eles ainda protegem o motor atual: preflight, provider-neutrality, idempotência, R2, provenance, lineage, segurança, persistência e finalização.

### Manter

- testes de arquitetura/fail-closed/provider-neutrality;
- testes de idempotência e transações;
- testes de provenance/lineage;
- testes de R2, persistência e cleanup;
- testes de Canvas/resultados;
- testes de DNA e referências;
- testes de image generation, animation e Motion Transfer;
- testes de reset que impedem a volta do Agent/browser/worker legado.

### Removido nesta auditoria

`tests/stage6-applied-migrations.test.ts`

Era um teste de marcador superficial: verificava apenas se `0018_stage6_core_v1.sql` continha `generation_preflights` e se `0017_reset_stage6_provider.sql` continha `Stage 6`. A mesma área já é coberta por `stage6-core-v1.test.js` e `stage6-migrations-v2.test.ts`, que verificam contratos estruturais mais úteis.

## Regra de manutenção

1. Código/runtime morto: remover.
2. Migration aplicada: preservar para sempre.
3. Teste antigo: só remover quando o mesmo contrato estiver comprovadamente coberto por teste atual.
4. Cada novo marco deve sair de branch curta, PR, CI verde, merge e remoção da branch.
5. Tags apenas em checkpoints importantes.
