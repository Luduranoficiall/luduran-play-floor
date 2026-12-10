using System;

namespace Luduran.PlayFloor
{
    public static class Program
    {
        public static int Main(string[] args)
        {
            Console.WriteLine("Luduran Play Floor, motor em C# puro sobre .NET 8");
            Console.WriteLine("Demonstração do modo atração, sem piso físico. O hardware real ainda não foi testado.");
            var engine = new GameEngine(new GameConfig { Mode = GameMode.Attraction });
            for (int second = 0; second < 90; second++) engine.Advance(1.0);
            SessionResult r = engine.Result("demonstração automática");
            Console.WriteLine("Distância em metros: " + r.DistanceMeters);
            Console.WriteLine("Pontos: " + r.Points);
            Console.WriteLine("Moedas: " + r.Coins);
            Console.WriteLine("Vidas restantes: " + engine.Lives);
            Console.WriteLine("Tema atual: " + engine.Theme.Name);
            Console.WriteLine("Advergame com ativação presencial a partir de R$ 14.997, hardware do piso por conta do cliente.");
            Console.WriteLine("WhatsApp: https://wa.me/5512996262600");
            return engine.Lives == 3 ? 0 : 1;
        }
    }
}
