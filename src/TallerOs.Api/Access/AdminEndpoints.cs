using Microsoft.EntityFrameworkCore;
using TallerOs.Api.Data;
using TallerOs.Api.Http;
using TallerOs.Application.Common;

namespace TallerOs.Api.Access;

public static partial class AccessEndpoints
{
    public static void MapAdminEndpoints(this WebApplication app)
    {
        var admin = app.MapGroup("/api/admin/users");
        admin.MapGet("/", async (AppDbContext db) =>
            Results.Ok(await db.Users.OrderBy(x => x.Email).Select(x => new
            {
                x.Id, x.Name, x.Email, role = x.Role.ToString(), active = x.IsEnabled, x.EmailConfirmed
            }).ToListAsync()));
        admin.MapPut("/{id:guid}/role", async (Guid id, ChangeRoleRequest request, HttpContext http, AccessService service) =>
            AdminResult(await service.ChangeRole(http.CurrentUser().Id, id, request.Role)));
        admin.MapPut("/{id:guid}/enabled", async (Guid id, bool enabled, HttpContext http, AccessService service) =>
            AdminResult(await service.SetEnabled(http.CurrentUser().Id, id, enabled)));
        admin.MapPost("/{id:guid}/force-reset", async (Guid id, HttpContext http, AccessService service) =>
            AdminResult(await service.ForceReset(http.CurrentUser().Id, id)));
    }

    private static IResult AdminResult(Outcome<string> result) =>
        result.Failure == Failure.None ? Results.Ok(new { message = result.Value }) : result.ToHttp();
}
