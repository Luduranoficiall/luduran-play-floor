using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Luduran.PlayFloor.Tests
{
    public static class TestMain
    {
        private static int _passed, _failed;
        private static void Check(string name, bool condition)
        {
            if (condition) { _passed++; Console.WriteLine("ok   " + name); }
            else { _failed++; Console.WriteLine("FALHA " + name); }
        }

        private static GameEngine Running(GameMode mode = GameMode.Free, ulong seed = 42)
        {
            return new GameEngine(new GameConfig { Mode = mode, Seed = seed, CountdownSeconds = 0 });
        }

        public static int Main()
        {
            // Determinismo
            var a = new TrackGenerator(7, 18); a.EnsureGeneratedUntil(2000);
            var b = new TrackGenerator(7, 18); b.EnsureGeneratedUntil(2000);
            Check("mesma semente gera a mesma pista",
                a.Obstacles.Count == b.Obstacles.Count &&
                a.Obstacles.Zip(b.Obstacles, (x, y) => x.Z == y.Z && x.Lane == y.Lane && x.Kind == y.Kind).All(v => v));
            var c = new TrackGenerator(8, 18); c.EnsureGeneratedUntil(2000);
            Check("semente diferente gera pista diferente",
                a.Obstacles.Count != c.Obstacles.Count ||
                a.Obstacles.Zip(c.Obstacles, (x, y) => x.Lane == y.Lane && x.Kind == y.Kind).Any(v => !v));

            // Caminho sempre viavel, em 20 sementes e 5 km cada
            bool viable = true, gentle = true;
            for (ulong seed = 1; seed <= 20; seed++)
            {
                var t = new TrackGenerator(seed, 18); t.EnsureGeneratedUntil(5000);
                foreach (var row in t.Obstacles.GroupBy(o => o.Z))
                    if (new HashSet<int>(row.Select(o => o.Lane)).Count >= 3) viable = false;
                for (int i = 1; i < t.SafeRows.Count; i++)
                    if (Math.Abs(t.SafeRows[i].Value - t.SafeRows[i - 1].Value) > 1) gentle = false;
                foreach (var safe in t.SafeRows)
                    if (t.Obstacles.Any(o => o.Z == safe.Key && o.Lane == safe.Value)) viable = false;
            }
            Check("toda fileira deixa faixa livre em 20 sementes", viable);
            Check("faixa livre alcancavel com uma troca por fileira", gentle);
            Check("sem bloqueio de faixa inteira no trecho de aprendizado",
                a.Obstacles.Where(o => o.Z < 400).All(o => o.Kind != ObstacleKind.FullLane));
            Check("moedas e setas sao geradas", a.Coins.Count > 50 && a.Arrows.Count > 20);

            // Temas
            Check("tema inicial", Themes.ForDistance(0).Name == "Centro da Cidade");
            Check("tema comercial", Themes.ForDistance(400).Name == "Distrito Comercial");
            Check("tema industrial", Themes.ForDistance(900).Name == "Zona Industrial");
            Check("tema neon", Themes.ForDistance(3000).Name == "Distrito Neon");

            // Controles e limites
            var e = Running();
            e.Apply(PlayerAction.Left); e.Apply(PlayerAction.Left);
            Check("faixa nao passa da esquerda", e.Lane == -1);
            e.Apply(PlayerAction.Right); e.Apply(PlayerAction.Right); e.Apply(PlayerAction.Right);
            Check("faixa nao passa da direita", e.Lane == 1);
            e.Apply(PlayerAction.Jump);
            Check("pulo ativo", e.Jumping);
            e.Apply(PlayerAction.Slide);
            Check("deslize nao entra no meio do pulo", !e.Sliding);
            Check("pulo vence barreira baixa", !e.Collides(ObstacleKind.Low));
            Check("pulo nao vence bloqueio alto", e.Collides(ObstacleKind.High));
            Check("faixa inteira sempre colide", e.Collides(ObstacleKind.FullLane));

            // Contagem regressiva segura o jogo
            var countdown = new GameEngine(new GameConfig { Mode = GameMode.Event, CountdownSeconds = 3 });
            countdown.Advance(1.0);
            Check("contagem nao anda a distancia", countdown.Distance == 0 && countdown.State == SessionState.Countdown);
            countdown.Advance(2.5);
            Check("depois da contagem o jogo corre", countdown.State == SessionState.Running && countdown.Distance > 0);

            // Modo evento termina no tempo, atracao nao bate
            var ev = new GameEngine(new GameConfig { Mode = GameMode.Event, CountdownSeconds = 0, EventSeconds = 10, Lives = 99 });
            for (int i = 0; i < 12; i++) ev.Advance(1.0);
            Check("evento termina no tempo da sessao", ev.State == SessionState.Finished);
            var attract = Running(GameMode.Attraction);
            for (int i = 0; i < 180; i++) attract.Advance(1.0);
            Check("atracao corre 3 minutos sem bater", attract.Lives == 3 && attract.Distance > 1500);
            Check("velocidade cresce e respeita o teto", attract.Speed > 8 && attract.Speed <= 20);
            Check("atracao pontua e coleta", attract.Points > attract.Distance && attract.Score.CoinsTaken > 0);

            // Pontuacao da especificacao
            var s = new ScoreSystem();
            s.Coin(); Check("moeda vale 10", s.BonusPoints == 10);
            s.ArrowFollowed(); Check("seta vale 25", s.BonusPoints == 35);
            for (int i = 0; i < 10; i++) s.CleanObstacle();
            Check("multiplicador sobe a cada 10 limpas", s.Multiplier == 2);
            for (int i = 0; i < 100; i++) s.CleanObstacle();
            Check("multiplicador tem teto x4", s.Multiplier == 4);
            s.Hit(); Check("batida zera o multiplicador", s.Multiplier == 1);
            Check("distancia vale 1 ponto por metro", new ScoreSystem().Total(123.9) == 123);

            // Entrada do piso, calibracao e ruido
            var calibration = new FloorCalibration();
            var last = new Dictionary<string, DateTime>();
            DateTime now = DateTime.UtcNow;
            Check("pisada firme aceita", calibration.Accepts(new FloorStepEvent(1, 2, 0.9, now), last));
            Check("pisada dupla imediata recusada", !calibration.Accepts(new FloorStepEvent(1, 2, 0.9, now.AddMilliseconds(30)), last));
            Check("ruido abaixo do limiar recusado", !calibration.Accepts(new FloorStepEvent(0, 2, 0.1, now), last));
            Check("painel fora da grade recusado", !calibration.Accepts(new FloorStepEvent(9, 2, 1.0, now), last));
            calibration.DisabledPanels.Add(FloorCalibration.Key(2, 2));
            Check("painel desativado nao derruba o jogo", !calibration.Accepts(new FloorStepEvent(2, 2, 1.0, now), last));
            Check("fileira da frente pula", calibration.ActionFor(new FloorStepEvent(1, 5, 1, now), 0) == PlayerAction.Jump);
            Check("fileira de tras desliza", calibration.ActionFor(new FloorStepEvent(1, 0, 1, now), 0) == PlayerAction.Slide);
            Check("coluna esquerda troca de faixa", calibration.ActionFor(new FloorStepEvent(0, 2, 1, now), 0) == PlayerAction.Left);
            var simulated = new SimulatedFloorInput(); simulated.Step(1, 2);
            Check("simulador entrega o mesmo evento", simulated.TryRead(out FloorStepEvent step) && step.Column == 1);
            Check("fila vazia nao inventa evento", !simulated.TryRead(out _));

            // Ranking, telemetria e arquivo corrompido
            string dir = Path.Combine(Path.GetTempPath(), "playfloor-" + Guid.NewGuid().ToString("N"));
            string path = Path.Combine(dir, "evento.json");
            var store = new EventStore(path);
            store.Record(new SessionResult { PlayerName = "Ana; teste", Points = 500, DistanceMeters = 300, Seconds = 75 });
            store.Record(new SessionResult { PlayerName = "Beto", Points = 900, DistanceMeters = 400, Seconds = 75 });
            Check("ranking ordena por pontos", store.Ranking(2)[0].PlayerName == "Beto");
            Check("ranking persiste e recarrega", new EventStore(path).Sessions.Count == 2);
            Check("telemetria conta sessoes", store.TelemetryReport().Contains("Sessoes: 2"));
            Check("csv escapa separador do nome", !store.ExportCsv().Contains("Ana; teste"));
            File.WriteAllText(path, "lixo");
            Check("arquivo corrompido nao derruba o stand", new EventStore(path).Sessions.Count == 0);
            Directory.Delete(dir, true);

            // Entradas invalidas
            bool threw = false;
            try { Running().Advance(-1); } catch (ArgumentOutOfRangeException) { threw = true; }
            Check("tempo negativo recusado", threw);

            Console.WriteLine(_passed + " aprovadas, " + _failed + " falhas");
            return _failed == 0 ? 0 : 1;
        }
    }
}
