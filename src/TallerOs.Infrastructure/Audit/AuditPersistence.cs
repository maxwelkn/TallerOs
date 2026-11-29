using Microsoft.EntityFrameworkCore;
using TallerOs.Application.Audit;
using TallerOs.Domain.Audit;

namespace TallerOs.Infrastructure.Audit;

public static class AuditPersistence
{
    public static void StageAuditEntry(this DbContext context, AuditEntry entry) => context.Add(entry);

    public static void MapAuditEntries(this ModelBuilder model)
    {
        var audit = model.Entity<AuditEntry>().ToTable("AuditEntries");
        audit.HasKey(item => item.Id);
        audit.Property(item => item.Id).ValueGeneratedNever();
        audit.Property(item => item.Action).HasConversion<string>();
        audit.Property(item => item.Entity).HasConversion<string>();
        audit.Property(item => item.ResetOrigin).HasConversion<string>();
        audit.Property(item => item.OccurredUtc).HasConversion(value => value.UtcTicks,
            value => new DateTimeOffset(value, TimeSpan.Zero));
        audit.HasIndex(item => item.OccurredUtc);
        audit.HasIndex(item => new { item.ActorId, item.OccurredUtc });
        audit.HasIndex(item => new { item.Entity, item.OccurredUtc });
    }
}

public sealed class AuditReader(DbContext primary, DbContext documents) : IAuditReader
{
    public async Task<IReadOnlyList<AuditEntry>> List(AuditFilter filter, CancellationToken cancellationToken)
    {
        var primaryEntries = await Read(primary, filter, cancellationToken);
        var documentEntries = await Read(documents, filter, cancellationToken);
        return primaryEntries.Concat(documentEntries)
            .OrderByDescending(item => item.OccurredUtc).ThenBy(item => item.Id).ToArray();
    }

    private static Task<List<AuditEntry>> Read(DbContext context, AuditFilter filter, CancellationToken cancellationToken)
    {
        var entries = context.Set<AuditEntry>().AsNoTracking();
        if (filter.ActorId is { } actor) entries = entries.Where(item => item.ActorId == actor);
        if (filter.Entity is { } entity) entries = entries.Where(item => item.Entity == entity);
        if (filter.From is { } from) entries = entries.Where(item => item.OccurredUtc >= from);
        if (filter.Until is { } until) entries = entries.Where(item => item.OccurredUtc < until);
        return entries.ToListAsync(cancellationToken);
    }
}
