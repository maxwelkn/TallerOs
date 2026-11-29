using System.Net;
using System.Net.Http.Json;
using TallerOs.Application.Audit;

namespace TallerOs.IntegrationTests;

public sealed class AuditHttpTests(WorkshopHttpFixture api) : IClassFixture<WorkshopHttpFixture>
{
    [Theory]
    [InlineData(null, HttpStatusCode.Unauthorized)]
    [InlineData("standard", HttpStatusCode.Forbidden)]
    public async Task RD_06_DirectQueryRequiresAdministrator(string? role, HttpStatusCode status)
    {
        using var response = await api.Send("GET", "/api/admin/audit", role);

        Assert.Equal(status, response.StatusCode);
    }

    [Fact]
    public async Task RF_AUD_06_HistoryExposesNoOperationsThatCanChangeAnExistingEntry()
    {
        using var content = new MultipartFormDataContent();
        var file = new ByteArrayContent([42]);
        file.Headers.ContentType = new("text/plain");
        content.Add(file, "file", "audit.txt");
        using var uploaded = await api.Send("POST", "/api/documents", "standard", content: content);
        uploaded.EnsureSuccessStatusCode();
        var before = await ReadHistory();
        var entry = Assert.Single(before);

        foreach (var method in new[] { "POST", "PUT", "PATCH", "DELETE" })
        {
            using var collection = await api.Send(method, "/api/admin/audit", "administrator", "{}");
            using var item = await api.Send(method, $"/api/admin/audit/{entry.Id}", "administrator", "{}");
            Assert.Equal(HttpStatusCode.MethodNotAllowed, collection.StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, item.StatusCode);
        }

        Assert.Equal(before, await ReadHistory());
    }

    private async Task<AuditView[]> ReadHistory()
    {
        using var response = await api.Send("GET", "/api/admin/audit", "administrator");
        response.EnsureSuccessStatusCode();
        return Assert.IsType<AuditView[]>(await response.Content.ReadFromJsonAsync<AuditView[]>());
    }
}
