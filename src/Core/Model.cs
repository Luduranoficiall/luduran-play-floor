using System;
using System.Collections.Generic;

namespace Luduran.PlayFloor
{
    public enum ObstacleKind { Low, High, FullLane }
    public enum GameMode { Event, Free, Attraction }
    public enum PlayerAction { None, Left, Right, Jump, Slide }
    public enum SessionState { Countdown, Running, Finished }

    public sealed class Obstacle
    {
        public double Z; public int Lane; public ObstacleKind Kind; public bool Resolved;
        public Obstacle(double z, int lane, ObstacleKind kind) { Z = z; Lane = lane; Kind = kind; }
    }

    public sealed class Coin
    {
        public double Z; public int Lane; public int GroupId; public bool Arc; public bool Taken; public bool Resolved;
        public Coin(double z, int lane, int groupId, bool arc) { Z = z; Lane = lane; GroupId = groupId; Arc = arc; }
    }

    public sealed class DirectionArrow
    {
        public double Z; public int SafeLane; public bool Resolved;
        public DirectionArrow(double z, int safeLane) { Z = z; SafeLane = safeLane; }
    }

    public sealed class Theme
    {
        public string Name; public double FromMeters; public string Palette;
        public Theme(string name, double from, string palette) { Name = name; FromMeters = from; Palette = palette; }
    }

    public static class Themes
    {
        public static readonly Theme[] All = new Theme[]
        {
            new Theme("Centro da Cidade", 0, "dia claro"),
            new Theme("Distrito Comercial", 400, "fim de tarde"),
            new Theme("Zona Industrial", 900, "noite com neon"),
            new Theme("Distrito Neon", 1500, "noite fechada")
        };

        public static Theme ForDistance(double meters)
        {
            Theme current = All[0];
            foreach (Theme t in All) if (meters >= t.FromMeters) current = t;
            return current;
        }
    }

    /// <summary>Gerador pseudoaleatorio deterministico proprio, xorshift64.
    /// A mesma semente produz sempre a mesma pista, em teste e em evento.</summary>
    public sealed class DeterministicRandom
    {
        private ulong _state;
        public DeterministicRandom(ulong seed) { _state = seed == 0 ? 0x9E3779B97F4A7C15UL : seed; }

        public ulong NextUInt64()
        {
            ulong x = _state;
            x ^= x << 13; x ^= x >> 7; x ^= x << 17;
            _state = x;
            return x;
        }

        public int NextInt(int exclusiveMax)
        {
            if (exclusiveMax <= 0) throw new ArgumentOutOfRangeException(nameof(exclusiveMax));
            return (int)(NextUInt64() % (ulong)exclusiveMax);
        }

        public double NextDouble() { return (NextUInt64() >> 11) * (1.0 / 9007199254740992.0); }
    }

    public sealed class GameConfig
    {
        public ulong Seed = 20261210UL;
        public GameMode Mode = GameMode.Event;
        public double EventSeconds = 75.0;
        public double CountdownSeconds = 3.0;
        public double StartSpeed = 8.0;
        public double MaxSpeed = 20.0;
        public double RowSpacingMeters = 18.0;
        public int Lives = 3;
    }

    public sealed class SessionResult
    {
        public string PlayerName { get; set; } = "";
        public int Points { get; set; }
        public double DistanceMeters { get; set; }
        public int Coins { get; set; }
        public double Seconds { get; set; }
        public string Mode { get; set; } = "";
        public string FinishedAtUtc { get; set; } = "";
    }
}
