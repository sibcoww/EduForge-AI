using System.Net;
using System.Net.Http.Json;
using EduForge.Api;
using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.Hosting;
using Xunit;

namespace EduForge.Tests;
public sealed class DiagnosticsTests
{
    [Fact]
    public async Task LogsOnlyRouteTemplateAndRejectsArbitraryBrowserData()
    {
        var directory = Path.Combine(Path.GetTempPath(), "eduforge-diagnostics-" + Guid.NewGuid().ToString("N"));
        using var original = new ApiFactory();
        using var factory = original.WithWebHostBuilder(builder => builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?> {
            ["Diagnostics:Enabled"] = "true", ["Diagnostics:Directory"] = directory
        })));
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("Origin", "http://localhost:3000");
        var response = await client.GetAsync("/missing/private-token?password=secret-password");
        Assert.True(response.Headers.Contains("X-Request-ID"));
        var accepted = await client.PostAsJsonAsync("/api/diagnostics/browser", new BrowserDiagnostic("navigation", "tests"));
        Assert.Equal(HttpStatusCode.NoContent, accepted.StatusCode);
        var rejected = await client.PostAsJsonAsync("/api/diagnostics/browser", new BrowserDiagnostic("secret-password", "private-token"));
        Assert.Equal(HttpStatusCode.BadRequest, rejected.StatusCode);
        var text = string.Join("", Directory.GetFiles(directory).Select(File.ReadAllText));
        Assert.Contains("navigation", text);
        Assert.DoesNotContain("private-token", text);
        Assert.DoesNotContain("secret-password", text);
    }
}
