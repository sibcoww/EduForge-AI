using System.Security.Claims;
using System.Text;
using System.Text.RegularExpressions;
using EduForge.Domain;
using EduForge.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace EduForge.Api;
public record SubjectProposal(string Name);
public record SubjectDecision(string Name, string Status, string Reason, Guid Version);
public record PreferenceInput(string Name, string Requirements, Guid Version = default, string Purpose = "Material");
public record RememberPreference(string Name, string Purpose = "Material");
public static class TeachingCatalogEndpoints
{
    static Guid Owner(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public static string Clean(string value) => Regex.Replace(value.Normalize(NormalizationForm.FormKC), @"\s+", " ").Trim();
    static string Key(string value) => Clean(value).ToUpperInvariant();
    static bool ValidName(string? value) => !string.IsNullOrWhiteSpace(value) && value.Length <= 100 && Clean(value).Length is > 0 and <= 100 && !value.Any(char.IsControl);
    public static void MapTeachingCatalog(this WebApplication app)
    {
        var subjects = app.MapGroup("/api/subjects").RequireAuthorization();
        subjects.MapGet("/", async (MaterialDbContext db, CancellationToken ct) => Results.Ok(await db.Set<SubjectEntry>().AsNoTracking().Where(x=>x.Status=="Approved").OrderBy(x=>x.Name).Select(x=>new {x.Id,x.Name}).ToListAsync(ct)));
        subjects.MapPost("/", async (SubjectProposal input, MaterialDbContext db, CancellationToken ct) => {
            if (!ValidName(input.Name)) return Results.BadRequest(new {message="Укажите название предмета до 100 символов без управляющих символов."});
            var normalized = Key(input.Name);
            var existing = await db.Set<SubjectEntry>().SingleOrDefaultAsync(x=>x.NormalizedName==normalized,ct);
            if (existing is not null) return Results.Ok(new {existing.Id,existing.Name,existing.Status});
            var entry = new SubjectEntry {Name=Clean(input.Name),NormalizedName=normalized}; db.Add(entry);
            try {await db.SaveChangesAsync(ct);} catch (DbUpdateException) {return Results.Conflict(new {message="Название уже предложено. Обновите список."});}
            return Results.Ok(new {entry.Id,entry.Name,entry.Status});
        }).RequireRateLimiting("join");
        var admin = app.MapGroup("/api/admin/subjects").RequireAuthorization();
        admin.AddEndpointFilter(async (context,next) => {
            var db=context.HttpContext.RequestServices.GetRequiredService<MaterialDbContext>();
            var teacher=await db.Teachers.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==Owner(context.HttpContext.User),context.HttpContext.RequestAborted);
            return teacher is not null && AdminEndpoints.IsAdmin(teacher.Email,app.Configuration) ? await next(context) : Results.Forbid();
        });
        admin.MapGet("/", async (MaterialDbContext db,CancellationToken ct)=>Results.Ok(await db.Set<SubjectEntry>().AsNoTracking().OrderBy(x=>x.Status).ThenBy(x=>x.Name).ToListAsync(ct)));
        admin.MapPut("/{id:guid}", async(Guid id,SubjectDecision input,MaterialDbContext db,CancellationToken ct)=>{
            if(!ValidName(input.Name)||input.Status is not ("Approved" or "Rejected")||input.Reason is null||input.Reason.Length>500||input.Status=="Rejected"&&string.IsNullOrWhiteSpace(input.Reason)) return Results.BadRequest(new{message="Проверьте название и решение. Для отклонения укажите причину до 500 символов."});
            var entry=await db.Set<SubjectEntry>().SingleOrDefaultAsync(x=>x.Id==id,ct); if(entry is null)return Results.NotFound();
            if(entry.Version!=input.Version)return Results.Conflict(new{message="Предмет уже изменён. Обновите список."});
            entry.Name=Clean(input.Name);entry.NormalizedName=Key(input.Name);entry.Status=input.Status;entry.Reason=input.Reason.Trim();entry.Version=Guid.NewGuid();
            try {await db.SaveChangesAsync(ct);} catch(DbUpdateConcurrencyException){return Results.Conflict(new{message="Решение устарело. Обновите список."});} catch(DbUpdateException){return Results.Conflict(new{message="Такое название уже есть в справочнике. Выберите другое название."});}
            return Results.Ok(entry);
        });
        var templates=app.MapGroup("/api/preference-templates").RequireAuthorization();
        templates.MapGet("/",async(string? purpose,ClaimsPrincipal user,MaterialDbContext db,CancellationToken ct)=>Results.Ok(await db.Set<AiPreferenceTemplate>().AsNoTracking().Where(x=>x.TeacherId==Owner(user)&&(purpose==null||x.Purpose==purpose)).OrderBy(x=>x.Name).Select(x=>new{x.Id,x.Name,x.Requirements,x.Version,x.Purpose}).ToListAsync(ct)));
        templates.MapPost("/",async(PreferenceInput input,ClaimsPrincipal user,MaterialDbContext db,CancellationToken ct)=>await Save(null,input,user,db,ct));
        templates.MapPost("/remember",async(RememberPreference input,ClaimsPrincipal user,MaterialDbContext db,CancellationToken ct)=>{
            if(input.Purpose is not ("Material" or "Test"))return Results.BadRequest();
            if(string.IsNullOrWhiteSpace(input.Name)||input.Name.Length>4000)return Results.BadRequest(new{message="Пожелание: от 1 до 4000 символов."});
            var text=input.Name.Trim();var owner=Owner(user);
            var own=await db.Set<AiPreferenceTemplate>().Where(x=>x.TeacherId==owner&&x.Purpose==input.Purpose).ToListAsync(ct);
            var existing=own.FirstOrDefault(x=>string.Equals(Clean(x.Requirements),Clean(text),StringComparison.OrdinalIgnoreCase));
            if(existing is not null)return Results.Ok(new{existing.Id,existing.Name,existing.Requirements,existing.Version,existing.Purpose});
            var name=Clean(text);
            if(name.Length>100)name=name[..85]+" · "+Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(text)))[..12];
            return await Save(null,new PreferenceInput(name,text,Purpose:input.Purpose),user,db,ct);
        });
        templates.MapPut("/{id:guid}",async(Guid id,PreferenceInput input,ClaimsPrincipal user,MaterialDbContext db,CancellationToken ct)=>await Save(id,input,user,db,ct));
        templates.MapDelete("/{id:guid}",async(Guid id,Guid version,ClaimsPrincipal user,MaterialDbContext db,CancellationToken ct)=>{
            var entry=await db.Set<AiPreferenceTemplate>().SingleOrDefaultAsync(x=>x.Id==id&&x.TeacherId==Owner(user),ct);if(entry is null)return Results.NotFound();
            if(entry.Version!=version)return Results.Conflict(new{message="Шаблон изменён. Обновите список."});
            db.Remove(entry);try{await db.SaveChangesAsync(ct);}catch(DbUpdateConcurrencyException){return Results.Conflict(new{message="Шаблон изменён. Обновите список."});}return Results.NoContent();
        });
    }
    static async Task<IResult> Save(Guid? id,PreferenceInput input,ClaimsPrincipal user,MaterialDbContext db,CancellationToken ct)
    {
        if(input.Purpose is not ("Material" or "Test")||!ValidName(input.Name)||string.IsNullOrWhiteSpace(input.Requirements)||input.Requirements.Length>4000)return Results.BadRequest(new{message="Название шаблона: до 100 символов; пожелания: от 1 до 4000 символов. Тип: материал или тест."});
        var owner=Owner(user);var entry=id is null?new AiPreferenceTemplate{TeacherId=owner}:await db.Set<AiPreferenceTemplate>().SingleOrDefaultAsync(x=>x.Id==id&&x.TeacherId==owner,ct);
        if(entry is null)return Results.NotFound();
        if(id is not null&&entry.Version!=input.Version)return Results.Conflict(new{message="Шаблон изменён. Обновите список."});
        if(id is null&&await db.Set<AiPreferenceTemplate>().CountAsync(x=>x.TeacherId==owner,ct)>=100)return Results.BadRequest(new{message="Можно сохранить до 100 личных шаблонов."});
        entry.Name=Clean(input.Name);entry.NormalizedName=Key(input.Name);entry.Requirements=input.Requirements.Trim();entry.Purpose=input.Purpose;entry.Version=Guid.NewGuid();if(id is null)db.Add(entry);
        try{await db.SaveChangesAsync(ct);}catch(DbUpdateConcurrencyException){return Results.Conflict(new{message="Шаблон изменён. Обновите список."});}catch(DbUpdateException){return Results.Conflict(new{message="Шаблон с таким названием уже существует."});}
        return Results.Ok(new{entry.Id,entry.Name,entry.Requirements,entry.Version,entry.Purpose});
    }
}
