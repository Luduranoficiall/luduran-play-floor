# Luduran Play Floor

Motor de jogo runner para piso LED interativo, em C# puro sobre .NET 8, sem Unity e sem engine de terceiros, com simulador em tela para demonstrar sem carregar um piso.

Eu desenvolvi este motor para ativação de marca em eventos, shoppings, feiras e stands: o jogador joga com o próprio corpo sobre os painéis, desvia de obstáculos, coleta moedas e segue as setas de direção, em sessões curtas com ranking do dia.

## Valor

Advergame com ativação presencial a partir de R$ 14.997, com hardware do piso e estrutura do evento por conta do cliente. Inglês: from US$ 3,000. Espanhol: desde € 2.500. Contrato PJ, sigilo, LGPD e Nota Fiscal pelo CNPJ MEI 65.222.435/0001-26. Empresa de São José dos Campos, 100% home office, atendendo todo o Brasil. Fale comigo neste link: https://wa.me/5512996262600 e eu monto o escopo do seu evento por texto.

## O que existe e o que ainda não existe

Existe e está testado: o núcleo completo do jogo em C# puro, a geração procedural determinística com caminho sempre viável, os três modos, a pontuação, o ranking com telemetria, o perfil de calibração da grade com tratamento de ruído e pisada dupla, e o simulador web jogável no celular e no computador.

Ainda não existe: teste em piso físico. Não há piso nem fornecedor definido, então o adaptador de protocolo dos sensores reais entra quando o fornecedor for escolhido, pela mesma interface de entrada que o simulador já usa. Nenhuma parte deste repositório finge que esse teste aconteceu.

## O jogo

1. Corrida sem parar em 3 faixas, com barreira baixa para pular, bloqueio alto para deslizar e bloqueio de faixa inteira para trocar de faixa.
2. Moedas em linha e em arco, setas de direção para a faixa segura, multiplicador de sequência até x4 e 3 vidas com invencibilidade breve.
3. Quatro temas por distância: Centro da Cidade, Distrito Comercial, Zona Industrial e Distrito Neon.
4. Modos Evento com sessão de 75 segundos e contagem regressiva, Livre até perder as vidas e Atração automática, para o piso nunca ficar morto no stand.
5. Ranking do dia, exportação em CSV e relatório de telemetria do evento.

## Como rodar

Pré-requisito do motor: .NET 8. Do simulador: qualquer navegador atual.

```bash
dotnet run -c Release
./test.sh
```

O simulador fica em `wwwroot/` e abre como página estática, sem servidor e sem instalar nada.

## Evidências da construção

1. Núcleo C# compilado e executado em .NET 8, com 45 verificações aprovadas, incluindo caminho viável em 20 sementes ao longo de 5 km cada, modo atração por 3 minutos sem bater, calibração, ruído, painel desativado, ranking e arquivo corrompido.
2. Demonstração automática de 90 segundos: 933,9 metros, 9.268 pontos, 124 moedas e 3 vidas restantes.
3. Simulador web com lógica pura testada em Node. São 30 testes e 9.809 asserções aprovadas.

## Documentação

Arquitetura em `docs/arquitetura.md` e instalação e operação em `docs/instalacao.md`.
