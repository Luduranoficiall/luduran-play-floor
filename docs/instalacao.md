# Instalação e operação do Luduran Play Floor

## Motor em C#

Pré-requisito: .NET 8.

```bash
dotnet run -c Release
./test.sh
```

A demonstração de console roda o modo atração por 90 segundos de jogo e imprime distância, pontos, moedas e vidas. Os testes rodam o núcleo C# e a lógica do simulador em Node.

## Simulador em tela

A pasta `wwwroot/` é uma página estática completa. Sirva a pasta em qualquer hospedagem estática ou abra por um servidor local simples. Controles: setas ou WASD, botões de toque no celular e clique nos painéis da grade para simular a pisada no painel exato.

Uso comercial: demonstração sem hardware, validação do tema da marca antes do evento e ambiente de teste do desenvolvimento inteiro.

## Implantação em evento real, na ordem

1. Definir o fornecedor do piso e obter o protocolo dos sensores e o formato de saída dos painéis.
2. Escrever o adaptador de entrada desse protocolo atrás de `IFloorInput`, sem tocar no núcleo.
3. Calibrar painel a painel com `FloorCalibration`, gravar limiares e desativar painel com defeito.
4. Medir a latência ponta a ponta no piso real e ajustar sensibilidade e janela de ruído com gente pisando de verdade.
5. Configurar tema da marca, tempo de sessão e ranking, e fazer o ensaio completo antes do primeiro evento pago.
6. No dia, o operador inicia sessões, acompanha o ranking e exporta o relatório de telemetria ao fim.

Nada disso foi executado ainda, porque não existe piso definido. Esta é a ordem de implantação, não um histórico.
