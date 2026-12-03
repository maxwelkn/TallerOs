using Microsoft.EntityFrameworkCore;
using TallerOs.Api.Data;
using TallerOs.Application.Workshop;
using TallerOs.Domain.Workshop;

namespace TallerOs.Api.Infrastructure.Workshop;

public sealed class VehicleStore(AppDbContext db) : IVehicleStore
{
    public Task<string?> FindCustomerName(Guid id, CancellationToken cancellationToken) =>
        (from vehicle in db.Vehicles
         join customer in db.Customers on vehicle.CustomerId equals customer.Id
         where vehicle.Id == id
         select customer.Name).SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<Vehicle>> List(CancellationToken cancellationToken) =>
        await db.Vehicles.AsNoTracking().OrderBy(x => x.LicensePlate).ThenBy(x => x.Id).ToListAsync(cancellationToken);

    public void Add(Vehicle vehicle) => db.Vehicles.Add(vehicle);

    public Task<bool> Save(CancellationToken cancellationToken) => WorkshopPersistence.Save(db, cancellationToken);
}
