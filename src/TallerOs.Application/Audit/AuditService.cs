using System.Globalization;
using TallerOs.Application.Common;
using TallerOs.Domain.Audit;

namespace TallerOs.Application.Audit;

public enum AuditViewer { Anonymous, Standard, Administrator }

public sealed record AuditFilter(Guid? ActorId, AuditEntity? Entity, DateTimeOffset? From, DateTimeOffset? Until);

public sealed record AuditView(Guid Id, Guid ActorId, string Action, string Entity, Guid EntityId,
    DateTimeOffset OccurredUtc, string Before, string After, string? ResetOrigin)
{
    public static AuditView From(AuditEntry entry) => new(entry.Id, entry.ActorId, entry.Action.ToString(),
        entry.Entity.ToString(), entry.EntityId, entry.OccurredUtc, entry.Before, entry.After,
        entry.ResetOrigin?.ToString());
}

public interface IAuditReader
{
    Task<IReadOnlyList<AuditEntry>> List(AuditFilter filter, CancellationToken cancellationToken);
}

public sealed class AuditService(IAuditReader reader)
{
    public async Task<Outcome<IReadOnlyList<AuditView>>> List(AuditViewer viewer,
        string? actorId, string? entity, string? from, string? to,
        CancellationToken cancellationToken = default)
    {
        if (viewer == AuditViewer.Anonymous)
            return Outcome<IReadOnlyList<AuditView>>.Fail(Failure.Unauthorized, "Inicia sesión.");
        if (viewer != AuditViewer.Administrator)
            return Outcome<IReadOnlyList<AuditView>>.Fail(Failure.Forbidden, "Se requiere Administrador.");

        Guid? actorFilter = null;
        if (actorId is not null)
        {
            if (!Guid.TryParse(actorId, out var id) || id == Guid.Empty)
                return Invalid("actorId debe ser un identificador válido.");
            actorFilter = id;
        }

        AuditEntity? entityFilter = null;
        if (entity is not null)
        {
            if (!Enum.TryParse<AuditEntity>(entity, true, out var parsed)
                || !string.Equals(entity, parsed.ToString(), StringComparison.OrdinalIgnoreCase)
                || !Enum.IsDefined(parsed))
                return Invalid("entity debe ser PermissionRequest, Document o UserAccount.");
            entityFilter = parsed;
        }

        if (!TryDate(from, out var first) || !TryDate(to, out var last) || first > last)
            return Invalid("Usa fechas YYYY-MM-DD y un rango en orden.");

        var until = last is { } day && day < DateOnly.MaxValue ? Midnight(day.AddDays(1)) : (DateTimeOffset?)null;
        var entries = await reader.List(new(actorFilter, entityFilter,
            first is { } start ? Midnight(start) : null, until), cancellationToken);
        return new(entries.Select(AuditView.From).ToArray());
    }

    private static bool TryDate(string? value, out DateOnly? date)
    {
        date = null;
        if (value is null) return true;
        if (!DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            return false;
        date = parsed;
        return true;
    }

    private static DateTimeOffset Midnight(DateOnly date) => new(date.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);

    private static Outcome<IReadOnlyList<AuditView>> Invalid(string message) =>
        Outcome<IReadOnlyList<AuditView>>.Fail(Failure.Invalid, message);
}
