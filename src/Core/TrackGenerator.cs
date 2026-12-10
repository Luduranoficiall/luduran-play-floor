using System;
using System.Collections.Generic;

namespace Luduran.PlayFloor
{
    /// <summary>
    /// Geracao procedural da pista por fileiras. Garantia central: toda fileira
    /// de obstaculos deixa pelo menos uma faixa totalmente livre, e a faixa
    /// livre muda no maximo uma faixa por fileira, entao o caminho viavel
    /// sempre existe para um jogador humano no piso.
    /// </summary>
    public sealed class TrackGenerator
    {
        private readonly DeterministicRandom _random;
        private readonly double _spacing;
        private double _nextRowZ;
        private int _lastSafeLane;
        private int _nextGroupId = 1;

        public List<Obstacle> Obstacles { get; } = new List<Obstacle>();
        public List<Coin> Coins { get; } = new List<Coin>();
        public List<DirectionArrow> Arrows { get; } = new List<DirectionArrow>();
        /// <summary>Faixa livre garantida de cada fileira, na ordem da pista.</summary>
        public List<KeyValuePair<double, int>> SafeRows { get; } = new List<KeyValuePair<double, int>>();

        public TrackGenerator(ulong seed, double spacingMeters)
        {
            if (spacingMeters < 8) throw new ArgumentOutOfRangeException(nameof(spacingMeters));
            _random = new DeterministicRandom(seed);
            _spacing = spacingMeters;
            _nextRowZ = 36.0; // respiro inicial para o jogador se posicionar
            _lastSafeLane = 0;
        }

        public void EnsureGeneratedUntil(double z)
        {
            while (_nextRowZ <= z) GenerateRow();
        }

        private void GenerateRow()
        {
            double rowZ = _nextRowZ;
            _nextRowZ += _spacing;

            int shift = _random.NextInt(3) - 1;
            int safeLane = Math.Max(-1, Math.Min(1, _lastSafeLane + shift));
            _lastSafeLane = safeLane;
            SafeRows.Add(new KeyValuePair<double, int>(rowZ, safeLane));

            double density = rowZ < 400 ? 0.55 : rowZ < 900 ? 0.75 : rowZ < 1500 ? 0.88 : 0.95;
            for (int lane = -1; lane <= 1; lane++)
            {
                if (lane == safeLane) continue;
                if (_random.NextDouble() > density) continue;
                int pick = _random.NextInt(10);
                ObstacleKind kind = pick < 4 ? ObstacleKind.Low : pick < 7 ? ObstacleKind.High : ObstacleKind.FullLane;
                if (rowZ < 400 && kind == ObstacleKind.FullLane) kind = ObstacleKind.Low;
                Obstacles.Add(new Obstacle(rowZ, lane, kind));
                if (kind == ObstacleKind.Low && _random.NextDouble() < 0.5)
                {
                    int group = _nextGroupId++;
                    for (int i = -2; i <= 2; i++) Coins.Add(new Coin(rowZ + i * 1.6, lane, group, true));
                }
            }

            // Linha de moedas na faixa livre recompensa a leitura certa da pista.
            if (_random.NextDouble() < 0.7)
            {
                int group = _nextGroupId++;
                for (int i = 0; i < 5; i++) Coins.Add(new Coin(rowZ - 6.0 + i * 1.6, safeLane, group, false));
            }

            if (_random.NextDouble() < 0.6) Arrows.Add(new DirectionArrow(rowZ - 9.0, safeLane));
        }

        public int SafeLaneNear(double z)
        {
            int safe = 0; double best = double.MaxValue;
            foreach (DirectionArrow a in Arrows)
            {
                double d = Math.Abs(a.Z + 9.0 - z);
                if (d < best) { best = d; safe = a.SafeLane; }
            }
            return safe;
        }

        public void PruneBehind(double z)
        {
            Obstacles.RemoveAll(o => o.Resolved && o.Z < z - 30);
            Coins.RemoveAll(c => c.Resolved && c.Z < z - 30);
            Arrows.RemoveAll(a => a.Resolved && a.Z < z - 30);
        }
    }
}
