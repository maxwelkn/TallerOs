using TallerOs.Application.Common;
using TallerOs.Application.Notifications;
using TallerOs.Application.Access;
using TallerOs.Domain.Permissions;
using TallerOs.Domain.Audit;

namespace TallerOs.Application.Permissions;

public sealed class PermissionRequestService(IPermissionRequestStore store, ICurrentActor currentActor,
    IAccessPermissions access, IPermissionCatalog catalog, TimeProvider clock, INotificationPublisher notifications)
{
    public async Task<Outcome<PermissionRequestView>> Create(string? permission, CancellationToken cancellationToken = default)
    {
        var actor = currentActor.Get();
        if (actor is null) return Outcome<PermissionRequestView>.Fail(Failure.Unauthorized, "Inicia sesión.");
        if (actor.IsAdministrator)
            return Outcome<PermissionRequestView>.Fail(Failure.Forbidden, "Solo un usuario Estándar solicita permisos.");
        if (string.IsNullOrWhiteSpace(permission) || !catalog.Contains(permission))
            return Outcome<PermissionRequestView>.Fail(Failure.Invalid, "Permiso no válido.");
        if (await access.HasPermission(actor.Id, permission, cancellationToken))
            return Outcome<PermissionRequestView>.Fail(Failure.Conflict, "Ya tienes ese permiso.");

        var request = PermissionRequest.Create(actor.Id, permission, clock.GetUtcNow());
        store.Add(request);
        await notifications.StageForAdministrators($"permission-created:{request.Id}", "Solicitud de permiso",
            $"La solicitud {request.Id} pide el permiso {request.Permission}.", cancellationToken);
        if (!await store.Save(cancellationToken)) return Conflict();
        return new(PermissionRequestView.From(request));
    }

    public async Task<Outcome<IReadOnlyList<PermissionRequestView>>> List(bool pendingOnly,
        CancellationToken cancellationToken = default)
    {
        var actor = currentActor.Get();
        if (actor is null)
            return Outcome<IReadOnlyList<PermissionRequestView>>.Fail(Failure.Unauthorized, "Inicia sesión.");
        if (pendingOnly && !actor.IsAdministrator)
            return Outcome<IReadOnlyList<PermissionRequestView>>.Fail(Failure.Forbidden, "Se requiere Administrador.");
        var requests = await store.List(pendingOnly ? null : actor.Id, pendingOnly, cancellationToken);
        return new(requests.Select(PermissionRequestView.From).ToArray());
    }

    public async Task<Outcome<PermissionRequestView>> Resolve(Guid id, bool approve, string? reason = null,
        CancellationToken cancellationToken = default)
    {
        var actor = currentActor.Get();
        if (actor is null) return Outcome<PermissionRequestView>.Fail(Failure.Unauthorized, "Inicia sesión.");
        if (!actor.IsAdministrator)
            return Outcome<PermissionRequestView>.Fail(Failure.Forbidden, "Se requiere Administrador.");
        var request = await store.Find(id, cancellationToken);
        if (request is null) return Outcome<PermissionRequestView>.Fail(Failure.NotFound, "Solicitud no encontrada.");
        if (request.RequesterId == actor.Id)
            return Outcome<PermissionRequestView>.Fail(Failure.Forbidden, "No puedes resolver tu propia solicitud.");
        if (!approve && (string.IsNullOrWhiteSpace(reason) || reason.Length > 1000))
            return Outcome<PermissionRequestView>.Fail(Failure.Invalid, "Indica un motivo de hasta 1000 caracteres.");

        var before = request.Status;
        var now = clock.GetUtcNow();
        try
        {
            if (approve)
            {
                request.Approve(actor.Id, now);
                await access.StageGrant(request.RequesterId, request.Permission, cancellationToken);
                request.Apply();
            }
            else request.Reject(actor.Id, now, reason);
        }
        catch (PermissionRuleException error)
        {
            return Outcome<PermissionRequestView>.Fail(Failure.Conflict, error.Message);
        }

        var message = approve
            ? $"La solicitud {request.Id} fue aprobada."
            : $"La solicitud {request.Id} fue rechazada. Motivo: {request.RejectionReason}";
        await notifications.StageForUser(request.RequesterId, $"permission-resolved:{request.Id}",
            "Resolución de solicitud de permiso", message, cancellationToken);
        var action = approve ? AuditAction.PermissionApproved : AuditAction.PermissionRejected;
        var audit = new AuditEntry(actor.Id, action, AuditEntity.PermissionRequest, request.Id, now,
            before.ToString(), request.Status.ToString());
        if (!await store.Save(cancellationToken, audit)) return Conflict();
        return new(PermissionRequestView.From(request));
    }

    private static Outcome<PermissionRequestView> Conflict() =>
        Outcome<PermissionRequestView>.Fail(Failure.Conflict, "La solicitud cambió. Consulta su estado antes de reintentar.");
}
