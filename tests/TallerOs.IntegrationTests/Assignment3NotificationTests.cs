using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.DependencyInjection;
using TallerOs.Api.Data;
using TallerOs.Api.Infrastructure.Access;

namespace TallerOs.IntegrationTests;

public sealed class Assignment3NotificationTests
{
    [Fact]
    public async Task H01_NoEligibleAdministratorsProducesAnOperationalWarning()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        db.Users.AddRange(
            new UserAccount { Email = "inactive@example.test", Role = UserRole.Administrator, IsEnabled = false, EmailConfirmed = true },
            new UserAccount { Email = "unconfirmed@example.test", Role = UserRole.Administrator },
            new UserAccount { Email = "standard@example.test", EmailConfirmed = true });
        await db.SaveChangesAsync();
        var logger = new RecordingLogger();
        using var services = new ServiceCollection()
            .AddSingleton(db)
            .AddSingleton<ILogger<NotificationRecipients>>(logger)
            .AddSingleton<NotificationRecipients>()
            .BuildServiceProvider();
        var recipients = services.GetRequiredService<NotificationRecipients>();

        var empty = await recipients.ActiveAdministrators(default);
        db.Users.Add(new UserAccount { Email = "eligible@example.test", Role = UserRole.Administrator, EmailConfirmed = true });
        await db.SaveChangesAsync();
        var available = await recipients.ActiveAdministrators(default);

        Assert.Empty(empty);
        Assert.Single(available);
        var warning = Assert.Single(logger.Warnings);
        Assert.Equal("No hay administradores activos y confirmados para recibir la notificación.", warning);
    }

    private sealed class RecordingLogger : ILogger<NotificationRecipients>
    {
        public List<string> Warnings { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => logLevel == LogLevel.Warning;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (IsEnabled(logLevel)) Warnings.Add(formatter(state, exception));
        }
    }
}
