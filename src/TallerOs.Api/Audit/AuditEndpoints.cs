using TallerOs.Api.Http;
using TallerOs.Application.Audit;
using TallerOs.Application.Access;

namespace TallerOs.Api.Audit;

public static class AuditEndpoints
{
    public static void MapAuditEndpoints(this WebApplication app) =>
        app.MapGet("/api/admin/audit", async (string? actorId, string? entity, string? from, string? to,
            AuditService service, ICurrentActor currentActor, HttpResponse response, CancellationToken cancellationToken) =>
        {
            response.Headers.CacheControl = "no-store";
            var viewer = currentActor.Get() switch
            {
                null => AuditViewer.Anonymous,
                { IsAdministrator: true } => AuditViewer.Administrator,
                _ => AuditViewer.Standard
            };
            return (await service.List(viewer, actorId, entity, from, to, cancellationToken)).ToHttp();
        });
}
