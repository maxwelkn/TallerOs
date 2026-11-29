using System.Data.Common;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using TallerOs.Api.Data;
using TallerOs.Api.Infrastructure.Permissions;
using TallerOs.Api.Infrastructure.Workshop;
using TallerOs.Application.Access;
using TallerOs.Application.Reports;
using TallerOs.Domain.Permissions;
using TallerOs.Domain.Workshop;

namespace TallerOs.IntegrationTests;

public sealed class Assignment3ReportTests
{
    [Fact]
    public async Task H02_BothReportsApplyUtcDateBoundariesInSqlite()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var commands = new ReadCommandRecorder();
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection).AddInterceptors(commands).Options);
        await db.Database.EnsureCreatedAsync();
        var actor = new UserAccount { Email = "report@example.test" };
        var localEndOfDay = new DateTimeOffset(2026, 11, 2, 0, 59, 59, TimeSpan.FromHours(1)).AddTicks(9_999_999);
        var nextDayUtc = localEndOfDay.AddTicks(1);
        var customer = Customer.Create("Cliente ficticio", "8090000000");
        var vehicle = Vehicle.Create(customer.Id, "AUDIT-A3", "Automóvil", VehicleType.Automobile);
        db.Users.Add(actor);
        db.Customers.Add(customer);
        db.Vehicles.Add(vehicle);
        db.PermissionRequests.AddRange(
            PermissionRequest.Create(actor.Id, "WorkOrders.Read", localEndOfDay),
            PermissionRequest.Create(actor.Id, "WorkOrders.Read", nextDayUtc));
        db.WorkOrders.AddRange(Deliver(vehicle.Id, actor.Id, localEndOfDay), Deliver(vehicle.Id, actor.Id, nextDayUtc));
        await db.SaveChangesAsync();
        commands.Parameters.Clear();
        var reports = new ReportService(new TestActor(actor.Id), new PermissionReportSource(db), new WorkshopReportSource(db));

        var permissions = await reports.PermissionRequests("2026-11-01", "2026-11-01", default);
        var deliveries = await reports.WorkshopDeliveryTimes("2026-11-01", "2026-11-01", default);

        Assert.Equal(new PermissionRequestTotal("2026-11", "Pending", 1), Assert.Single(permissions.Value!));
        Assert.Equal(new WorkshopDeliveryTime("Automobile", 1, 1), Assert.Single(deliveries.Value!));
        Assert.Equal(2, commands.Parameters.Count);
        Assert.All(commands.Parameters, parameters =>
            Assert.Equal(2, parameters.Count(value => value == "2026-11-01")));
    }

    private static WorkOrder Deliver(Guid vehicle, Guid receiver, DateTimeOffset end)
    {
        var order = WorkOrder.Receive(vehicle, "Recepción ficticia", receiver, end.AddHours(-1));
        order.AddDiagnosis("Diagnóstico ficticio");
        order.MoveTo(WorkOrderStatus.Diagnosed);
        order.MoveTo(WorkOrderStatus.Authorized, customerAuthorizationConfirmed: true);
        order.MoveTo(WorkOrderStatus.InRepair);
        order.MoveTo(WorkOrderStatus.Delivered, workCompletionConfirmed: true, deliveryConfirmed: true, changedUtc: end);
        return order;
    }

    private sealed class TestActor(Guid id) : ICurrentActor
    {
        public Actor Get() => new(id, false);
    }

    private sealed class ReadCommandRecorder : DbCommandInterceptor
    {
        public List<string?[]> Parameters { get; } = [];

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command,
            CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
        {
            Parameters.Add(command.Parameters.Cast<DbParameter>().Select(parameter => parameter.Value?.ToString()).ToArray());
            return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }
    }
}
