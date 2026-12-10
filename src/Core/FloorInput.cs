using System;
using System.Collections.Generic;

namespace Luduran.PlayFloor
{
    public sealed class FloorStepEvent
    {
        public int Column; public int Row; public double Pressure; public DateTime AtUtc;
        public FloorStepEvent(int column, int row, double pressure, DateTime atUtc)
        { Column = column; Row = row; Pressure = pressure; AtUtc = atUtc; }
    }

    /// <summary>Entrada do piso. O nucleo so conhece esta interface.</summary>
    public interface IFloorInput
    {
        bool TryRead(out FloorStepEvent step);
    }

    /// <summary>Saida visual. Piso real e simulador implementam o mesmo contrato.</summary>
    public interface IFloorDisplay
    {
        void Draw(GameEngine engine);
    }

    public sealed class SimulatedFloorInput : IFloorInput
    {
        private readonly Queue<FloorStepEvent> _queue = new Queue<FloorStepEvent>();
        public void Step(int column, int row) { _queue.Enqueue(new FloorStepEvent(column, row, 1.0, DateTime.UtcNow)); }
        public bool TryRead(out FloorStepEvent step)
        {
            if (_queue.Count == 0) { step = null; return false; }
            step = _queue.Dequeue(); return true;
        }
    }

    /// <summary>
    /// Perfil de calibracao da grade: limiar por painel, painel desativado e
    /// janela contra ruido e pisada dupla. Esta e a parte do hardware que nao
    /// depende do fornecedor. O adaptador de protocolo dos sensores reais
    /// entra quando o fornecedor do piso for definido, e nada aqui finge que
    /// esse teste ja aconteceu.
    /// </summary>
    public sealed class FloorCalibration
    {
        public int Columns { get; set; } = 3;
        public int Rows { get; set; } = 6;
        public double DefaultThreshold { get; set; } = 0.35;
        public int DebounceMilliseconds { get; set; } = 120;
        public Dictionary<string, double> Thresholds { get; set; } = new Dictionary<string, double>();
        public List<string> DisabledPanels { get; set; } = new List<string>();

        public static string Key(int column, int row) { return column + ":" + row; }

        public bool Accepts(FloorStepEvent step, Dictionary<string, DateTime> lastAccepted)
        {
            if (step == null) return false;
            if (step.Column < 0 || step.Column >= Columns || step.Row < 0 || step.Row >= Rows) return false;
            string key = Key(step.Column, step.Row);
            if (DisabledPanels.Contains(key)) return false;
            double threshold = Thresholds.TryGetValue(key, out double t) ? t : DefaultThreshold;
            if (step.Pressure < threshold) return false;
            if (lastAccepted.TryGetValue(key, out DateTime last) &&
                (step.AtUtc - last).TotalMilliseconds < DebounceMilliseconds) return false;
            lastAccepted[key] = step.AtUtc;
            return true;
        }

        /// <summary>
        /// Mapeamento painel para acao na grade padrao de 3 colunas: coluna
        /// define a faixa, fileira da frente pula, fileira de tras desliza.
        /// A acao exata e configuravel na calibracao do evento real.
        /// </summary>
        public PlayerAction ActionFor(FloorStepEvent step, int currentLane)
        {
            if (step.Row == Rows - 1) return PlayerAction.Jump;
            if (step.Row == 0) return PlayerAction.Slide;
            int targetLane = step.Column - 1;
            if (targetLane < currentLane) return PlayerAction.Left;
            if (targetLane > currentLane) return PlayerAction.Right;
            return PlayerAction.None;
        }
    }
}
