using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using System.Net;
using System.Net.Sockets;
using TallerOs.Api.Data;
using TallerOs.Api.Mail;

namespace TallerOs.IntegrationTests;

public sealed class Assignment3MailTests
{
    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    public async Task H03_BlankRecipientIsRecordedAndDoesNotStopTheBatch(string recipient)
    {
        var database = Path.Combine(Path.GetTempPath(), $"talleros-h03-{Guid.NewGuid():N}.db");
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        try
        {
            await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
                .UseSqlite($"Data Source={database};Pooling=False").Options);
            await db.Database.EnsureCreatedAsync();
            db.EmailOutbox.AddRange(
                new QueuedEmail { Recipient = recipient, Subject = "Primero", CreatedUtc = DateTimeOffset.UnixEpoch },
                new QueuedEmail { Recipient = "next@example.test", Subject = "Segundo", CreatedUtc = DateTimeOffset.UnixEpoch.AddSeconds(1) });
            await db.SaveChangesAsync();
            var settings = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["DEMO_MODE"] = "true",
                ["SMTP_HOST"] = "127.0.0.1",
                ["SMTP_PORT"] = port.ToString(System.Globalization.CultureInfo.InvariantCulture),
                ["SMTP_FROM"] = "queue@example.test",
                ["SMTP_USE_TLS"] = "false",
                ["SMTP_USE_AUTHENTICATION"] = "false"
            }).Build();

            Assert.Equal(0, await new OutboxSender(db, settings, TimeProvider.System).SendPending());
            db.ChangeTracker.Clear();

            var invalid = await db.EmailOutbox.SingleAsync(item => item.Subject == "Primero");
            var next = await db.EmailOutbox.SingleAsync(item => item.Subject == "Segundo");
            Assert.Equal((MailState.Failed, 1), (invalid.State, invalid.Attempts));
            Assert.Equal("La dirección de correo tiene un formato inválido.", invalid.LastError);
            Assert.Equal((MailState.Pending, 1), (next.State, next.Attempts));
            Assert.StartsWith("Fallo de SMTP", next.LastError);
        }
        finally
        {
            File.Delete(database);
            File.Delete(database + ".send-mail.lock");
        }
    }
}
