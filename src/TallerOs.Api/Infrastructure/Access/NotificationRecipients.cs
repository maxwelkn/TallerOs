using Microsoft.EntityFrameworkCore;
using TallerOs.Api.Data;
using TallerOs.Application.Access;

namespace TallerOs.Api.Infrastructure.Access;

public sealed class NotificationRecipients(AppDbContext db, ILogger<NotificationRecipients> logger) : INotificationRecipients
{
    public async Task<IReadOnlyList<NotificationRecipient>> ActiveAdministrators(CancellationToken cancellationToken)
    {
        var recipients = await db.Users.AsNoTracking()
            .Where(user => user.Role == UserRole.Administrator && user.IsEnabled && user.EmailConfirmed)
            .Select(user => new NotificationRecipient(user.Id, user.Email))
            .ToListAsync(cancellationToken);
        if (recipients.Count == 0)
            logger.LogWarning("No hay administradores activos y confirmados para recibir la notificación.");

        return recipients;
    }

    public Task<NotificationRecipient?> Find(Guid userId, CancellationToken cancellationToken) =>
        db.Users.AsNoTracking().Where(user => user.Id == userId)
            .Select(user => new NotificationRecipient(user.Id, user.Email))
            .SingleOrDefaultAsync(cancellationToken);
}
