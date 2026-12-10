using System;
using System.Collections.Generic;

namespace Luduran.PlayFloor
{
    public sealed class ScoreSystem
    {
        public int BonusPoints { get; private set; }
        public int CoinsTaken { get; private set; }
        public int CleanStreak { get; private set; }
        public int Multiplier { get { return Math.Min(4, 1 + CleanStreak / 10); } }

        private void Add(int basePoints) { BonusPoints += basePoints * Multiplier; }
        public void Coin() { CoinsTaken++; Add(10); CleanStreak++; }
        public void ArcBonus() { Add(50); }
        public void ArrowFollowed() { Add(25); CleanStreak++; }
        public void CleanObstacle() { Add(5); CleanStreak++; }
        public void Hit() { CleanStreak = 0; }
        public int Total(double distanceMeters) { return (int)Math.Floor(distanceMeters) + BonusPoints; }
    }

    /// <summary>
    /// Nucleo do jogo, sem nenhuma dependencia de tela, sensor ou sistema
    /// operacional. O mesmo motor roda no simulador, nos testes e, quando o
    /// fornecedor do piso for definido, no hardware real pela interface de
    /// entrada. Passo de tempo fixo para a logica ser reproduzivel.
    /// </summary>
    public sealed class GameEngine
    {
        public const double FixedStep = 1.0 / 60.0;
        private readonly GameConfig _config;
        private double _accumulator;
        private double _jumpLeft, _slideLeft, _invincibleLeft, _countdownLeft;
        private readonly Dictionary<int, int> _arcTaken = new Dictionary<int, int>();

        public TrackGenerator Track { get; }
        public ScoreSystem Score { get; } = new ScoreSystem();
        public SessionState State { get; private set; }
        public int Lane { get; private set; }
        public int Lives { get; private set; }
        public double Distance { get; private set; }
        public double Elapsed { get; private set; }
        public bool Jumping { get { return _jumpLeft > 0; } }
        public bool Sliding { get { return _slideLeft > 0; } }
        public bool Invincible { get { return _invincibleLeft > 0; } }
        public Theme Theme { get { return Themes.ForDistance(Distance); } }
        public double Speed
        {
            get { return Math.Min(_config.MaxSpeed, _config.StartSpeed + Distance / 180.0); }
        }
        public int Points { get { return Score.Total(Distance); } }
        public GameMode Mode { get { return _config.Mode; } }

        public GameEngine(GameConfig config)
        {
            _config = config ?? throw new ArgumentNullException(nameof(config));
            Track = new TrackGenerator(_config.Seed, _config.RowSpacingMeters);
            Lives = _config.Lives;
            _countdownLeft = _config.Mode == GameMode.Attraction ? 0 : _config.CountdownSeconds;
            State = _countdownLeft > 0 ? SessionState.Countdown : SessionState.Running;
            Track.EnsureGeneratedUntil(240);
        }

        public void Apply(PlayerAction action)
        {
            if (State != SessionState.Running) return;
            switch (action)
            {
                case PlayerAction.Left: Lane = Math.Max(-1, Lane - 1); break;
                case PlayerAction.Right: Lane = Math.Min(1, Lane + 1); break;
                case PlayerAction.Jump: if (!Jumping && !Sliding) _jumpLeft = 0.65; break;
                case PlayerAction.Slide: if (!Jumping && !Sliding) _slideLeft = 0.65; break;
            }
        }

        public void Advance(double seconds)
        {
            if (seconds < 0 || seconds > 5) throw new ArgumentOutOfRangeException(nameof(seconds));
            _accumulator += seconds;
            while (_accumulator >= FixedStep)
            {
                _accumulator -= FixedStep;
                Step(FixedStep);
            }
        }

        private void Step(double dt)
        {
            if (State == SessionState.Finished) return;
            if (State == SessionState.Countdown)
            {
                _countdownLeft -= dt;
                if (_countdownLeft <= 0) State = SessionState.Running;
                return;
            }

            Elapsed += dt;
            if (_jumpLeft > 0) _jumpLeft -= dt;
            if (_slideLeft > 0) _slideLeft -= dt;
            if (_invincibleLeft > 0) _invincibleLeft -= dt;

            if (_config.Mode == GameMode.Attraction) DriveAttraction();

            double before = Distance;
            Distance += Speed * dt;
            Track.EnsureGeneratedUntil(Distance + 240);
            ResolveCrossings(before, Distance);
            Track.PruneBehind(Distance);

            if (Lives <= 0) State = SessionState.Finished;
            else if (_config.Mode == GameMode.Event && Elapsed >= _config.EventSeconds)
                State = SessionState.Finished;
        }

        private void DriveAttraction()
        {
            // O jogador automatico le a proxima fileira e ocupa a faixa livre.
            Obstacle next = null;
            foreach (Obstacle o in Track.Obstacles)
                if (!o.Resolved && o.Z > Distance && (next == null || o.Z < next.Z)) next = o;
            if (next == null) return;
            var blocked = new HashSet<int>();
            foreach (Obstacle o in Track.Obstacles)
                if (Math.Abs(o.Z - next.Z) < 0.01) blocked.Add(o.Lane);
            for (int lane = -1; lane <= 1; lane++)
                if (!blocked.Contains(lane)) { Lane = lane; return; }
        }

        public bool Collides(ObstacleKind kind)
        {
            if (kind == ObstacleKind.Low) return !Jumping;
            if (kind == ObstacleKind.High) return !Sliding;
            return true; // faixa inteira so se resolve trocando de faixa
        }

        private void ResolveCrossings(double before, double after)
        {
            foreach (Obstacle o in Track.Obstacles)
            {
                if (o.Resolved || o.Z <= before || o.Z > after) continue;
                o.Resolved = true;
                if (o.Lane != Lane) { Score.CleanObstacle(); continue; }
                if (!Collides(o.Kind)) { Score.CleanObstacle(); continue; }
                if (Invincible) continue;
                Lives--;
                Score.Hit();
                _invincibleLeft = 1.2;
            }
            foreach (Coin c in Track.Coins)
            {
                if (c.Resolved || c.Z <= before || c.Z > after) continue;
                c.Resolved = true;
                if (c.Lane != Lane) continue;
                c.Taken = true;
                Score.Coin();
                if (c.Arc)
                {
                    int n = _arcTaken.TryGetValue(c.GroupId, out int v) ? v + 1 : 1;
                    _arcTaken[c.GroupId] = n;
                    if (n == 5) Score.ArcBonus();
                }
            }
            foreach (DirectionArrow a in Track.Arrows)
            {
                if (a.Resolved || a.Z <= before || a.Z > after) continue;
                a.Resolved = true;
                if (a.SafeLane == Lane) Score.ArrowFollowed();
            }
        }

        public SessionResult Result(string playerName)
        {
            return new SessionResult
            {
                PlayerName = (playerName ?? "").Trim(),
                Points = Points,
                DistanceMeters = Math.Round(Distance, 1),
                Coins = Score.CoinsTaken,
                Seconds = Math.Round(Elapsed, 1),
                Mode = _config.Mode.ToString(),
                FinishedAtUtc = DateTime.UtcNow.ToString("o")
            };
        }
    }
}
