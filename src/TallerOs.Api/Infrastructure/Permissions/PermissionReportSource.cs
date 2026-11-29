using System.Globalization;
using Microsoft.EntityFrameworkCore;
using TallerOs.Api.Data;
using TallerOs.Application.Reports;

namespace TallerOs.Api.Infrastructure.Permissions;

public sealed class PermissionReportSource(AppDbContext db) : IPermissionReportSource
{
    public async Task<IReadOnlyList<PermissionRequestSample>> Read(Guid? requesterId, ReportDateRange range,
        CancellationToken cancellationToken)
    {
        var from = range.From.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var to = range.To.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var requests = db.PermissionRequests.FromSql($"""
            SELECT * FROM PermissionRequests
            WHERE date(substr(CreatedUtc, 1, 19) || substr(CreatedUtc, -6)) BETWEEN {from} AND {to}
            """).AsNoTracking();
        if (requesterId is { } owner) requests = requests.Where(request => request.RequesterId == owner);
        return await requests.Select(request => new PermissionRequestSample(request.CreatedUtc, request.Status.ToString()))
            .ToListAsync(cancellationToken);
    }
}
