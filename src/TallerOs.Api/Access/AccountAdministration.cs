using Microsoft.EntityFrameworkCore;
using TallerOs.Api.Data;
using TallerOs.Application.Common;
using TallerOs.Domain.Audit;
using TallerOs.Infrastructure.Audit;

namespace TallerOs.Api.Access;

public sealed partial class AccessService
{
    public async Task<Outcome<string>> ChangeRole(Guid actorId, Guid id, string? requestedRole)
    {
        if (!Enum.TryParse<UserRole>(requestedRole, true, out var role) || !Enum.IsDefined(role))
            return Outcome<string>.Fail(Failure.Invalid, "Rol no válido.");

        await using var transaction = await db.Database.BeginTransactionAsync();
        var user = await db.Users.FindAsync(id);
        if (user is null) return MissingUser();

        if (user.Role != role)
        {
            var before = user.Role.ToString();
            user.Role = role;
            StageAccountAudit(actorId, user.Id, AuditAction.RoleChanged, before, role.ToString());
            await db.SaveChangesAsync();
        }

        await transaction.CommitAsync();
        return new("Rol actualizado.");
    }

    public async Task<Outcome<string>> SetEnabled(Guid actorId, Guid id, bool enabled)
    {
        if (id == actorId && !enabled)
            return Outcome<string>.Fail(Failure.Invalid, "No puedes desactivarte a ti mismo.");

        await using var transaction = await db.Database.BeginTransactionAsync();
        var user = await db.Users.FindAsync(id);
        if (user is null) return MissingUser();

        var wasEnabled = user.IsEnabled;
        user.IsEnabled = enabled;
        if (!enabled) await RevokeSessions(user.Id);
        if (wasEnabled != enabled)
        {
            var action = enabled ? AuditAction.UserEnabled : AuditAction.UserDisabled;
            StageAccountAudit(actorId, user.Id, action, AccountState(wasEnabled), AccountState(enabled));
        }

        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return new(enabled ? "Usuario reactivado." : "Usuario desactivado.");
    }

    private static Outcome<string> MissingUser() =>
        Outcome<string>.Fail(Failure.NotFound, "Usuario no encontrado.");

    private static string AccountState(bool enabled) => enabled ? "Enabled" : "Disabled";

    private void StageAccountAudit(Guid actorId, Guid userId, AuditAction action, string before, string after,
        PasswordResetOrigin? origin = null) =>
        db.StageAuditEntry(new AuditEntry(actorId, action, AuditEntity.UserAccount, userId, Now, before, after, origin));
}
