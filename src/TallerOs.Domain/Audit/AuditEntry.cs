namespace TallerOs.Domain.Audit;

public enum AuditEntity { PermissionRequest, Document, UserAccount }

public enum AuditAction
{
    PermissionApproved, PermissionRejected, DocumentUploaded, DocumentDeleted,
    RoleChanged, UserDisabled, UserEnabled, PasswordResetCompleted, PasswordResetForced
}

public enum PasswordResetOrigin { LegacyUnknown, SelfService, Administrator }

public sealed class AuditEntry
{
    private AuditEntry() { }

    public AuditEntry(Guid actorId, AuditAction action, AuditEntity entity, Guid entityId,
        DateTimeOffset occurredUtc, string before, string after, PasswordResetOrigin? resetOrigin = null)
    {
        Id = Guid.NewGuid();
        ActorId = actorId;
        Action = action;
        Entity = entity;
        EntityId = entityId;
        OccurredUtc = occurredUtc.ToUniversalTime();
        Before = before;
        After = after;
        ResetOrigin = resetOrigin;
    }

    public Guid Id { get; private set; }
    public Guid ActorId { get; private set; }
    public AuditAction Action { get; private set; }
    public AuditEntity Entity { get; private set; }
    public Guid EntityId { get; private set; }
    public DateTimeOffset OccurredUtc { get; private set; }
    public string Before { get; private set; } = "";
    public string After { get; private set; } = "";
    public PasswordResetOrigin? ResetOrigin { get; private set; }
}
