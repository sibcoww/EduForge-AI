using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace EduForge.Tests;
public sealed class MaterialRegenerationTests
{
    [Fact]
    public async Task ReplacingMaterialPreservesPrivateCopyAndRejectsStaleVersion()
    {
        using var factory = new ApiFactory(); using var client = factory.Browser();
        var login = await client.PostAsJsonAsync("/api/auth/register", new { email="regeneration@example.test", password="Synthetic test password only!", name="Teacher" });
        login.EnsureSuccessStatusCode(); client.DefaultRequestHeaders.Add("Cookie",login.Headers.GetValues("Set-Cookie").Single().Split(';')[0]);
        var created = await client.PostAsJsonAsync("/api/materials", new { title="Lesson", subject="Python", content="Original text" });
        created.EnsureSuccessStatusCode(); var material = await created.Content.ReadFromJsonAsync<JsonElement>();
        var id = material.GetProperty("id").GetGuid(); var time = material.GetProperty("updatedAt").GetString();
        var response = await client.PutAsJsonAsync($"/api/materials/{id}", new { title="Lesson", subject="Python", content="New text", preservePrevious=true, expectedUpdatedAt=time });
        response.EnsureSuccessStatusCode();
        var list = (await client.GetFromJsonAsync<JsonElement[]>("/api/materials"))!;
        Assert.Equal(2,list.Length);
        var backup = Assert.Single(list, m=>m.GetProperty("id").GetGuid()!=id);
        Assert.Contains("Original text",backup.GetProperty("content").GetString());
        Assert.EndsWith("до перегенерации",backup.GetProperty("title").GetString());
        var stale = await client.PutAsJsonAsync($"/api/materials/{id}", new { title="Lesson", subject="Python", content="Must not replace", preservePrevious=true, expectedUpdatedAt=time });
        Assert.Equal(HttpStatusCode.Conflict,stale.StatusCode);
        var normalStale = await client.PutAsJsonAsync($"/api/materials/{id}", new { title="Lesson", subject="Python", content="Stale second tab", expectedUpdatedAt=time });
        Assert.Equal(HttpStatusCode.Conflict,normalStale.StatusCode);
        Assert.Equal(2,(await client.GetFromJsonAsync<JsonElement[]>("/api/materials"))!.Length);
        var current = await client.GetFromJsonAsync<JsonElement>($"/api/materials/{id}");
        Assert.Contains("New text",current.GetProperty("content").GetString());
    }
}
