using System.Globalization;
using Microsoft.EntityFrameworkCore;
using TallerOs.Api.Data;
using TallerOs.Application.Reports;
using TallerOs.Domain.Workshop;

namespace TallerOs.Api.Infrastructure.Workshop;

public sealed class WorkshopReportSource(AppDbContext db) : IWorkshopReportSource
{
    public async Task<IReadOnlyList<DeliveryTimeSample>> Read(Guid? receivedBy, ReportDateRange range,
        CancellationToken cancellationToken)
    {
        var from = range.From.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var to = range.To.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var orders = db.WorkOrders.FromSql($"""
            SELECT * FROM WorkOrders
            WHERE date(substr(DeliveredUtc, 1, 19) || substr(DeliveredUtc, -6)) BETWEEN {from} AND {to}
            """).AsNoTracking().Where(order => order.Status == WorkOrderStatus.Delivered && order.ReceivedUtc != null);
        if (receivedBy is { } owner) orders = orders.Where(order => order.ReceivedBy == owner);

        return await orders.Join(db.Vehicles.AsNoTracking(), order => order.VehicleId, vehicle => vehicle.Id,
                (order, vehicle) => new { order.ReceivedUtc, order.DeliveredUtc, vehicle.Type })
            .Select(row => new DeliveryTimeSample(row.DeliveredUtc!.Value, row.ReceivedUtc!.Value, row.Type.ToString()))
            .ToListAsync(cancellationToken);
    }
}
