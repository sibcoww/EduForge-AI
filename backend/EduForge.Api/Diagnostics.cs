using System.Diagnostics;
using System.Text.Json;

namespace EduForge.Api;

// Only explicitly selected fields. Never serialize requests, headers or exception messages.
public sealed class DiagnosticLog
{
    private readonly object gate = new();
    private readonly string? directory;
    public bool Enabled => directory is not null;
    public DiagnosticLog(IConfiguration config, IWebHostEnvironment environment)
    {
        if (environment.IsDevelopment() && config.GetValue<bool>("Diagnostics:Enabled"))
        {
            directory = Path.GetFullPath(config["Diagnostics:Directory"] ?? Path.Combine(environment.ContentRootPath, "diagnostic-logs"));
            Directory.CreateDirectory(directory);
        }
    }
    public void Write(string kind, object data)
    {
        if (directory is null) return;
        try { lock (gate) {
            var today = DateTime.UtcNow.ToString("yyyy-MM-dd");
            var path = Path.Combine(directory, $"diagnostics-{today}.jsonl");
            if (File.Exists(path) && new FileInfo(path).Length >= 5 * 1024 * 1024)
                File.Move(path, Path.Combine(directory, $"diagnostics-{today}-previous.jsonl"), true);
            File.AppendAllText(path, JsonSerializer.Serialize(new { time = DateTimeOffset.UtcNow, kind, data }) + Environment.NewLine);
            foreach (var file in Directory.EnumerateFiles(directory, "diagnostics-*.jsonl"))
                if (File.GetLastWriteTimeUtc(file) < DateTime.UtcNow.AddDays(-14)) File.Delete(file);
        }} catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        { Console.Error.WriteLine("Diagnostic file unavailable; application continues."); }
    }
}
public record BrowserDiagnostic(string Kind, string Page);
public static class DiagnosticEndpoints
{
    private static readonly HashSet<string> Kinds = ["navigation", "button_click", "form_submit", "javascript_error", "unhandled_rejection", "offline", "online"];
    private static readonly HashSet<string> Pages = ["home", "materials", "library", "tests", "groups", "sessions", "assignments", "profile", "admin", "experiments", "join", "enroll", "shared", "tasks", "reset", "other"];
    public static void MapDiagnostics(this WebApplication app)
    {
        app.MapPost("/api/diagnostics/browser", (BrowserDiagnostic input, DiagnosticLog log, HttpContext context) => {
            if (!log.Enabled) return Results.NotFound();
            if (!Kinds.Contains(input.Kind ?? "") || !Pages.Contains(input.Page ?? "")) return Results.BadRequest();
            log.Write("browser", new { input.Kind, input.Page, requestId = context.TraceIdentifier });
            return Results.NoContent();
        }).WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(1024)).RequireRateLimiting("join");
    }
    public static void UseDiagnostics(this WebApplication app)
    {
        app.Use(async (context, next) => {
            var id = Guid.NewGuid().ToString("N");
            context.TraceIdentifier = id;
            Activity.Current?.SetTag("diagnostic.request_id", id);
            context.Response.Headers["X-Request-ID"] = id;
            var timer = Stopwatch.StartNew();
            try { await next(); }
            catch (Exception ex) {
                context.RequestServices.GetRequiredService<DiagnosticLog>().Write("exception", new { requestId = id, type = ex.GetType().Name });
                throw;
            }
            finally {
                var route = (context.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText;
                if (route != "/health" && route != "/api/diagnostics/browser")
                    context.RequestServices.GetRequiredService<DiagnosticLog>().Write("request", new {
                        requestId = id, method = context.Request.Method, route = route ?? "unmatched",
                        status = context.Response.StatusCode, durationMs = timer.ElapsedMilliseconds,
                        authenticated = context.User.Identity?.IsAuthenticated == true
                    });
            }
        });
    }
}
