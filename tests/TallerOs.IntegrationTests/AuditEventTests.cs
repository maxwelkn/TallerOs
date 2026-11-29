using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Routing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using TallerOs.Api.Access;
using TallerOs.Api.Audit;
using TallerOs.Api.Data;
using TallerOs.Api.Infrastructure.Access;
using TallerOs.Api.Infrastructure.Permissions;
using TallerOs.Api.Mail;
using TallerOs.Application.Access;
using TallerOs.Application.Audit;
using TallerOs.Application.Common;
using TallerOs.Application.Documents;
using TallerOs.Application.Notifications;
using TallerOs.Application.Permissions;
using TallerOs.Domain.Audit;
using TallerOs.Domain.Permissions;
using TallerOs.Infrastructure.Audit;
using TallerOs.Infrastructure.Documents;

namespace TallerOs.IntegrationTests;

public sealed class AuditEventTests : IAsyncLifetime
{
    private static readonly DateTimeOffset Now = new(2026, 11, 29, 23, 59, 59, TimeSpan.Zero);
    private readonly DirectoryInfo directory = Directory.CreateTempSubdirectory("talleros-audit-");
    private readonly AuditActor actor = new(new(Guid.NewGuid(), true));
    private readonly FixedClock clock = new(Now);
    private readonly UserAccount user = new() { Email = "audit@example.test", EmailConfirmed = true };
    private readonly PasswordHasher<UserAccount> hasher = new();
    private const string Permission = "WorkOrders.Read";

    public Task InitializeAsync() => Task.CompletedTask;

    public Task DisposeAsync()
    {
        directory.Delete(recursive: true);
        return Task.CompletedTask;
    }

    [Theory]
    [InlineData(true, AuditAction.PermissionApproved, "Applied")]
    [InlineData(false, AuditAction.PermissionRejected, "Rejected")]
    public async Task RF_AUD_02_ResolutionPersistsActorAndBeforeAndAfter(bool approve, AuditAction action, string after)
    {
        await using var db = Primary();
        await db.Database.MigrateAsync();
        var request = PermissionRequest.Create(user.Id, Permission, Now.AddMinutes(-1));
        db.Add(request);
        await db.SaveChangesAsync();
        var service = Permissions(db);

        var result = await service.Resolve(request.Id, approve, approve ? null : "Motivo ficticio");

        Assert.Equal(Failure.None, result.Failure);
        await using var reopened = Primary();
        await AssertEntry(reopened, actor.Value.Id, request.Id, action, AuditEntity.PermissionRequest, "Pending", after);
        Assert.Equal(approve, await reopened.UserPermissions.AnyAsync());
    }

    [Theory]
    [InlineData(false, AuditAction.DocumentUploaded, "Absent", "Available")]
    [InlineData(true, AuditAction.DocumentDeleted, "Available", "Deleted")]
    public async Task RF_AUD_03_DocumentChangesPersistAllFields(bool delete, AuditAction action, string before, string after)
    {
        await using var db = Documents();
        await db.Database.MigrateAsync();
        var service = DocumentService(db);
        if (delete)
        {
            clock.Instant = Now.AddMinutes(-1);
            var uploaded = await Upload(service);
            clock.Instant = Now;
            db.ChangeTracker.Clear();
            Assert.Equal(Failure.None, (await service.Delete(uploaded.Id)).Failure);
        }
        else
        {
            await Upload(service);
        }

        await using var reopened = Documents();
        var document = await reopened.Documents.SingleAsync();
        Assert.Equal(delete, document.IsDeleted);
        await AssertEntry(reopened, actor.Value.Id, document.Id, action, AuditEntity.Document, before, after);
    }

    [Fact]
    public async Task RF_AUD_04_RoleChangePersistsPreviousAndNewRoleOnce()
    {
        await using var db = Primary();
        await SeedUser(db);
        var service = Access(db);

        var changed = await service.ChangeRole(actor.Value.Id, user.Id, "Administrator");
        var repeated = await service.ChangeRole(actor.Value.Id, user.Id, "Administrator");

        Assert.Equal(Failure.None, changed.Failure);
        Assert.Equal(Failure.None, repeated.Failure);
        await using var reopened = Primary();
        await AssertEntry(reopened, actor.Value.Id, user.Id, AuditAction.RoleChanged, AuditEntity.UserAccount,
            "Standard", "Administrator");
        Assert.Equal(1, await reopened.Set<AuditEntry>().CountAsync());
    }

    [Theory]
    [InlineData(false, AuditAction.UserDisabled, "Enabled", "Disabled")]
    [InlineData(true, AuditAction.UserEnabled, "Disabled", "Enabled")]
    public async Task RF_AUD_04_AccountActivationRecordsTheTransition(bool enabled, AuditAction action, string before, string after)
    {
        user.IsEnabled = !enabled;
        await using var db = Primary();
        await SeedUser(db);
        var service = Access(db);

        var result = await service.SetEnabled(actor.Value.Id, user.Id, enabled);

        Assert.Equal(Failure.None, result.Failure);
        await using var reopened = Primary();
        Assert.Equal(enabled, (await reopened.Users.SingleAsync()).IsEnabled);
        await AssertEntry(reopened, actor.Value.Id, user.Id, action, AuditEntity.UserAccount, before, after);
    }

    [Fact]
    public async Task RF_AUD_05_SelfServiceRecordsTheAccountAndKeepsSecretsOut()
    {
        await using var db = Primary();
        await SeedUser(db);
        var service = Access(db);
        await service.RequestRecovery(user.Email);
        Assert.Empty(await db.Set<AuditEntry>().ToListAsync());
        var code = await CodeFromQueue(db);
        var password = AccessService.NewSecret() + "z2";

        var completed = await service.ResetPassword(code, password);
        var reused = await service.ResetPassword(code, password);

        Assert.True(completed.Ok);
        Assert.False(reused.Ok);
        await using var reopened = Primary();
        var entry = await AssertEntry(reopened, user.Id, user.Id, AuditAction.PasswordResetCompleted,
            AuditEntity.UserAccount, "PreviousCredential", "NewCredential", PasswordResetOrigin.SelfService);
        Assert.Equal(1, await reopened.Set<AuditEntry>().CountAsync());
        var json = System.Text.Json.JsonSerializer.Serialize(entry);
        Assert.DoesNotContain(password, json);
        Assert.DoesNotContain(code, json);
        Assert.DoesNotContain((await reopened.Users.SingleAsync()).PasswordHash, json);
        Assert.DoesNotContain(AccessService.HashSecret(code), json);
    }

    [Fact]
    public async Task RF_AUD_05_ForceResetRecordsTheAdministratorAndPreservesOriginOnCompletion()
    {
        await using var db = Primary();
        await SeedUser(db);
        var service = Access(db);

        var forced = await service.ForceReset(actor.Value.Id, user.Id);
        var completed = await service.ResetPassword(await CodeFromQueue(db), AccessService.NewSecret() + "z2");

        Assert.Equal(Failure.None, forced.Failure);
        Assert.True(completed.Ok);
        await using var reopened = Primary();
        await AssertEntry(reopened, actor.Value.Id, user.Id, AuditAction.PasswordResetForced,
            AuditEntity.UserAccount, "PreviousCredential", "RecoveryRequired", PasswordResetOrigin.Administrator);
        await AssertEntry(reopened, user.Id, user.Id, AuditAction.PasswordResetCompleted,
            AuditEntity.UserAccount, "RecoveryRequired", "NewCredential", PasswordResetOrigin.Administrator);
    }

    [Fact]
    public async Task RF_AUD_02_AuditWriteFailureRollsBackPermissionAndGrant()
    {
        await using var db = Primary();
        await db.Database.MigrateAsync();
        var request = PermissionRequest.Create(user.Id, Permission, Now);
        db.Add(request);
        await db.SaveChangesAsync();
        await RejectAuditInsert(db);
        var service = Permissions(db);

        await Assert.ThrowsAsync<DbUpdateException>(() => service.Resolve(request.Id, true));

        await using var reopened = Primary();
        Assert.Equal(PermissionRequestStatus.Pending, (await reopened.PermissionRequests.SingleAsync()).Status);
        Assert.False(await reopened.UserPermissions.AnyAsync());
        Assert.False(await reopened.Set<AuditEntry>().AnyAsync());
    }

    [Fact]
    public async Task RF_AUD_03_AuditWriteFailureLeavesNeitherDocumentNorFile()
    {
        await using var db = Documents();
        await db.Database.MigrateAsync();
        await RejectAuditInsert(db);
        var service = DocumentService(db);
        using var stream = new MemoryStream([42]);

        var result = await service.Upload("audit.txt", "text/plain", 1, stream);

        Assert.Equal(Failure.Unavailable, result.Failure);
        await using var reopened = Documents();
        Assert.False(await reopened.Documents.AnyAsync());
        Assert.False(await reopened.Set<AuditEntry>().AnyAsync());
        Assert.Empty(Directory.EnumerateFiles(Path.Combine(directory.FullName, "files"), "*", SearchOption.AllDirectories));
    }

    [Fact]
    public async Task RF_AUD_04_AuditWriteFailureRollsBackAccountState()
    {
        await using var db = Primary();
        await SeedUser(db);
        await RejectAuditInsert(db);
        var service = Access(db);

        await Assert.ThrowsAsync<DbUpdateException>(() => service.SetEnabled(actor.Value.Id, user.Id, false));

        await using var reopened = Primary();
        Assert.True((await reopened.Users.SingleAsync()).IsEnabled);
        Assert.False(await reopened.Set<AuditEntry>().AnyAsync());
    }

    [Fact]
    public async Task RF_AUD_07_FiltersBothDatabasesAndIncludesTheLastTickOfTheLastDay()
    {
        await using var primary = Primary();
        await using var documents = Documents();
        await primary.Database.MigrateAsync();
        await documents.Database.MigrateAsync();
        var first = new DateTimeOffset(2026, 11, 28, 0, 0, 0, TimeSpan.Zero);
        var nextDay = first.AddDays(2);
        var account = new AuditEntry(actor.Value.Id, AuditAction.UserDisabled, AuditEntity.UserAccount, user.Id,
            first, "Enabled", "Disabled");
        var upload = new AuditEntry(actor.Value.Id, AuditAction.DocumentUploaded, AuditEntity.Document, Guid.NewGuid(),
            nextDay.AddTicks(-1), "Absent", "Available");
        var deletion = new AuditEntry(user.Id, AuditAction.DocumentDeleted, AuditEntity.Document, upload.EntityId,
            nextDay, "Available", "Deleted");
        primary.Add(account);
        documents.AddRange(upload, deletion);
        await primary.SaveChangesAsync();
        await documents.SaveChangesAsync();
        var service = new AuditService(new AuditReader(primary, documents));

        var byActor = await service.List(AuditViewer.Administrator, actor.Value.Id.ToString(), null, null, null);
        var byEntity = await service.List(AuditViewer.Administrator, null, "Document", null, null);
        var byDate = await service.List(AuditViewer.Administrator, null, null, "2026-11-28", "2026-11-29");
        var combined = await service.List(AuditViewer.Administrator, actor.Value.Id.ToString(), "Document", null, "2026-11-29");

        Assert.Equal(new[] { upload.Id, account.Id }, byActor.Value!.Select(entry => entry.Id));
        Assert.Equal(new[] { deletion.Id, upload.Id }, byEntity.Value!.Select(entry => entry.Id));
        Assert.Equal(new[] { upload.Id, account.Id }, byDate.Value!.Select(entry => entry.Id));
        Assert.Equal(upload.Id, Assert.Single(combined.Value!).Id);
    }

    [Fact]
    public async Task RF_AUD_06_EndpointCatalogContainsOnlyTheReadOperationWithoutStartingAHost()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.Services.AddSingleton(new AuditService(new UnexpectedReader()));
        builder.Services.AddSingleton<ICurrentActor>(actor);
        await using var app = builder.Build();

        app.MapAuditEndpoints();

        var endpoint = Assert.IsType<RouteEndpoint>(Assert.Single(
            ((IEndpointRouteBuilder)app).DataSources.SelectMany(source => source.Endpoints)));
        Assert.Equal("/api/admin/audit", endpoint.RoutePattern.RawText);
        Assert.Equal("GET", Assert.Single(endpoint.Metadata.GetRequiredMetadata<HttpMethodMetadata>().HttpMethods));
    }

    [Fact]
    public async Task RD_09_MigrationsKeepExistingMetadataAndAllowUsingAnOlderRecoveryCode()
    {
        await using var primary = Primary();
        await using var documents = Documents();
        await primary.GetService<IMigrator>().MigrateAsync("20261126220536_AddWorkshopReportData");
        await documents.GetService<IMigrator>().MigrateAsync("20261111004344_AddDocuments");

        user.PasswordHash = hasher.HashPassword(user, AccessService.NewSecret() + "z2");
        primary.Add(user);
        await primary.SaveChangesAsync();
        var code = AccessService.NewSecret();
        var hash = AccessService.HashSecret(code);
        var expires = Now.AddMinutes(15);
        await primary.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO RecoveryCodes (Id, UserId, CodeHash, IssuedUtc, ExpiresUtc)
            VALUES ({Guid.NewGuid()}, {user.Id}, {hash}, {Now}, {expires})
            """);
        var document = TallerOs.Domain.Documents.Document.Create("previo.txt", "text/plain", 1, user.Id, Now);
        documents.Add(document);
        await documents.SaveChangesAsync();

        await primary.Database.MigrateAsync();
        await documents.Database.MigrateAsync();
        var reset = await Access(primary).ResetPassword(code, AccessService.NewSecret() + "z2");

        Assert.True(reset.Ok);
        await AssertEntry(primary, user.Id, user.Id, AuditAction.PasswordResetCompleted, AuditEntity.UserAccount,
            "PreviousCredential", "NewCredential", PasswordResetOrigin.LegacyUnknown);
        Assert.Equal(document.Id, (await documents.Documents.SingleAsync()).Id);
        Assert.Empty(await documents.Set<AuditEntry>().ToListAsync());
    }

    [Fact]
    public async Task RF_AUD_07_StandardAccountIsRejectedWithoutReadingStorage()
    {
        var service = new AuditService(new UnexpectedReader());

        var result = await service.List(AuditViewer.Standard, null, null, null, null);

        Assert.Equal(Failure.Forbidden, result.Failure);
    }

    [Theory]
    [InlineData("invalid", null, null, null)]
    [InlineData(null, "0", null, null)]
    [InlineData(null, "", null, null)]
    [InlineData(null, null, "2026-02-29", null)]
    [InlineData(null, null, "2026-12-01", "2026-11-30")]
    public async Task RD_07_InvalidFiltersAreRejectedBeforeStorage(string? id, string? entity, string? from, string? to)
    {
        var service = new AuditService(new UnexpectedReader());

        var result = await service.List(AuditViewer.Administrator, id, entity, from, to);

        Assert.Equal(Failure.Invalid, result.Failure);
    }

    private AppDbContext Primary() => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseSqlite(PathFor("primary.db")).Options);

    private DocumentDbContext Documents() => new(new DbContextOptionsBuilder<DocumentDbContext>()
        .UseSqlite(PathFor("documents.db")).Options);

    private string PathFor(string file) => new SqliteConnectionStringBuilder
    {
        DataSource = Path.Combine(directory.FullName, file), Pooling = false
    }.ToString();

    private AccessService Access(AppDbContext db) => new(db, hasher, clock, new ConfigurationBuilder().Build(),
        new EmailQueue(db, clock));

    private PermissionRequestService Permissions(AppDbContext db) => new(new PermissionRequestStore(db), actor,
        new AccessPermissions(db), new ConfiguredPermissionCatalog([Permission]), clock, new NoNotifications());

    private DocumentService DocumentService(DocumentDbContext db) => new(
        new DocumentStore(db, NullLogger<DocumentStore>.Instance),
        new LocalDocumentFiles(Path.Combine(directory.FullName, "files"), NullLogger<LocalDocumentFiles>.Instance),
        actor, clock);

    private async Task SeedUser(AppDbContext db)
    {
        await db.Database.MigrateAsync();
        user.PasswordHash = hasher.HashPassword(user, AccessService.NewSecret() + "z2");
        db.Add(user);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
    }

    private static async Task<DocumentView> Upload(DocumentService service)
    {
        using var stream = new MemoryStream([42]);
        var result = await service.Upload("audit.txt", "text/plain", 1, stream);
        return Assert.IsType<DocumentView>(result.Value);
    }

    private static async Task<string> CodeFromQueue(AppDbContext db) =>
        Regex.Match((await db.EmailOutbox.SingleAsync()).Body, "[0-9A-F]{64}").Value;

    private static Task RejectAuditInsert(DbContext db) => db.Database.ExecuteSqlRawAsync(
        "CREATE TRIGGER reject_audit BEFORE INSERT ON AuditEntries BEGIN SELECT RAISE(ABORT, 'test'); END;");

    private static async Task<AuditEntry> AssertEntry(DbContext db, Guid actorId, Guid entityId, AuditAction action,
        AuditEntity entity, string before, string after, PasswordResetOrigin? origin = null)
    {
        var entry = await db.Set<AuditEntry>().SingleAsync(item => item.Action == action);
        Assert.NotEqual(Guid.Empty, entry.Id);
        Assert.Equal(actorId, entry.ActorId);
        Assert.Equal(entityId, entry.EntityId);
        Assert.Equal(action, entry.Action);
        Assert.Equal(entity, entry.Entity);
        Assert.Equal(Now, entry.OccurredUtc);
        Assert.Equal(TimeSpan.Zero, entry.OccurredUtc.Offset);
        Assert.Equal(before, entry.Before);
        Assert.Equal(after, entry.After);
        Assert.Equal(origin, entry.ResetOrigin);
        return entry;
    }

    private sealed record AuditActor(Actor Value) : ICurrentActor
    {
        public Actor Get() => Value;
    }

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Instant { get; set; } = now;
        public override DateTimeOffset GetUtcNow() => Instant;
    }

    private sealed class NoNotifications : INotificationPublisher
    {
        public Task StageForAdministrators(string eventKey, string subject, string message, CancellationToken cancellationToken) =>
            Task.CompletedTask;

        public Task StageForUser(Guid userId, string eventKey, string subject, string message, CancellationToken cancellationToken) =>
            Task.CompletedTask;
    }

    private sealed class UnexpectedReader : IAuditReader
    {
        public Task<IReadOnlyList<AuditEntry>> List(AuditFilter filter, CancellationToken cancellationToken) =>
            throw new InvalidOperationException("El filtro llegó al almacenamiento.");
    }
}
