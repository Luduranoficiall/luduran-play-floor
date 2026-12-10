using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;

namespace Luduran.PlayFloor
{
    /// <summary>
    /// Ranking do dia e telemetria em arquivo local, sem banco na versao 1.
    /// Escrita atomica por arquivo temporario e troca, para queda de energia
    /// no stand nao corromper o ranking do evento.
    /// </summary>
    public sealed class EventStore
    {
        private readonly string _path;
        public List<SessionResult> Sessions { get; private set; } = new List<SessionResult>();

        public EventStore(string path)
        {
            _path = path ?? throw new ArgumentNullException(nameof(path));
            if (File.Exists(_path))
            {
                try
                {
                    Sessions = JsonSerializer.Deserialize<List<SessionResult>>(File.ReadAllText(_path))
                               ?? new List<SessionResult>();
                }
                catch (JsonException) { Sessions = new List<SessionResult>(); }
            }
        }

        public void Record(SessionResult result)
        {
            if (result == null) throw new ArgumentNullException(nameof(result));
            Sessions.Add(result);
            Save();
        }

        public List<SessionResult> Ranking(int top)
        {
            return Sessions.OrderByDescending(s => s.Points).ThenByDescending(s => s.DistanceMeters)
                           .Take(Math.Max(0, top)).ToList();
        }

        public void Clear() { Sessions.Clear(); Save(); }

        public string TelemetryReport()
        {
            if (Sessions.Count == 0) return "Nenhuma sessao registrada ainda.";
            double avgSeconds = Sessions.Average(s => s.Seconds);
            double avgPoints = Sessions.Average(s => (double)s.Points);
            var sb = new StringBuilder();
            sb.AppendLine("Relatorio do evento, Luduran Play Floor");
            sb.AppendLine("Sessoes: " + Sessions.Count);
            sb.AppendLine("Tempo medio por sessao em segundos: " + Math.Round(avgSeconds, 1));
            sb.AppendLine("Placar medio: " + Math.Round(avgPoints, 1));
            sb.AppendLine("Melhor placar: " + Sessions.Max(s => s.Points));
            return sb.ToString();
        }

        public string ExportCsv()
        {
            var sb = new StringBuilder();
            sb.AppendLine("jogador;pontos;distancia_m;moedas;segundos;modo;fim_utc");
            foreach (SessionResult s in Sessions)
                sb.AppendLine(string.Join(";", Escape(s.PlayerName), s.Points, s.DistanceMeters,
                    s.Coins, s.Seconds, s.Mode, s.FinishedAtUtc));
            return sb.ToString();
        }

        private static string Escape(string value)
        {
            return (value ?? "").Replace(";", ",").Replace("\n", " ").Replace("\r", " ");
        }

        private void Save()
        {
            string dir = Path.GetDirectoryName(Path.GetFullPath(_path));
            Directory.CreateDirectory(dir);
            string temp = _path + ".tmp";
            File.WriteAllText(temp, JsonSerializer.Serialize(Sessions,
                new JsonSerializerOptions { WriteIndented = true }));
            if (File.Exists(_path)) File.Replace(temp, _path, null);
            else File.Move(temp, _path);
        }
    }
}
