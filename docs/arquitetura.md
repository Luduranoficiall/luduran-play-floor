# Arquitetura do Luduran Play Floor

## Princípio central

O núcleo do jogo não sabe se está rodando no piso real, no simulador ou em teste. Entrada e saída passam por interfaces próprias, e a lógica inteira é determinística por semente, então a mesma sessão se repete em teste, em demonstração e em evento.

## Componentes em C# puro

| Componente | Responsabilidade |
|---|---|
| `GameEngine` | Passo de tempo fixo de 1/60 de segundo, estados da sessão, jogador, colisão, velocidade progressiva, modos e fim de corrida. |
| `TrackGenerator` | Pista procedural por fileiras, com a garantia testada de pelo menos uma faixa livre por fileira e mudança de no máximo uma faixa entre fileiras. |
| `ScoreSystem` | Distância, moedas, arco completo, setas, desvio limpo e multiplicador até x4. |
| `DeterministicRandom` | Xorshift64 próprio. Sem depender do gerador da plataforma, a pista é igual em qualquer máquina. |
| `IFloorInput` e `IFloorDisplay` | Contratos de entrada e saída. Simulador e piso real implementam o mesmo contrato. |
| `SimulatedFloorInput` | Teclado, mouse e toque geram os mesmos eventos de pisada do sensor. |
| `FloorCalibration` | Grade configurável, limiar por painel, janela contra ruído e pisada dupla, painel desativado sem derrubar o jogo e mapeamento painel para ação. |
| `EventStore` | Ranking, telemetria e CSV em arquivo local, com escrita atômica para queda de energia não corromper o evento. |

## Decisões e limites reais

1. Sem engine de terceiros por decisão de produto. O núcleo é código próprio e a apresentação do simulador usa canvas com projeção em perspectiva desenhada à mão.
2. O simulador web espelha as regras do núcleo em lógica pura testada, porque navegador não roda o processo C# do stand. A fonte da regra é o núcleo C#, e os dois lados têm bateria própria.
3. O adaptador de sensores reais não existe ainda. Protocolo serial ou de rede, latência ponta a ponta e sensibilidade só se medem com o piso do fornecedor na frente. A meta de projeto é resposta abaixo de 50 milissegundos, e ela está registrada como meta, não como resultado.
4. Persistência local sem banco na versão 1, conforme a especificação. Ranking de um stand não precisa de servidor, e funciona sem internet no evento.
5. Modo desafio de 2 jogadores fica para a fase 2, quando o tamanho real da grade for conhecido.

## Segurança e dados

O jogo guarda só nome digitado pelo operador, placar e tempos da sessão, em arquivo local do evento. Nenhum segredo no código, nenhuma chamada de rede no núcleo e nenhum dado de cliente na demonstração. Nome com separador é escapado na exportação, e arquivo corrompido abre vazio em vez de derrubar o stand.
