using System.Security.Claims;
using System.Text.Json;
using EduForge.Application;
using EduForge.Domain;
using EduForge.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace EduForge.Api;
public static class MaterialObjectiveFlow
{
    public static bool Valid(List<string>? objectives,bool required=false) => objectives is null ? !required : objectives.Count is >=1 and <=30 && objectives.All(x=>TeachingValidation.Text(x,500)) && objectives.Select(x=>x.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count()==objectives.Count;
    public static bool ValidBrief(GenerateMaterial? p) => p is not null&&TeachingValidation.Text(p.Subject,100)&&TeachingValidation.Text(p.Topic,200)&&TeachingValidation.Text(p.Level,50)&&TeachingValidation.Text(p.Language,50)&&p.Requirements is not null&&p.Requirements.Length<=4000;
    public static void MapMaterialObjectives(this WebApplication app)
    {
        app.MapPost("/api/ai/material/objectives",async(SourceMaterialRequest input,ClaimsPrincipal user,MaterialDbContext db,ILearningObjectivesAiService ai,GenerationRecorder recorder,CancellationToken ct)=>{
            if(!ValidBrief(input.Material)||input.Sources is null||input.Sources.Count>8||input.Sources.Any(s=>s is null||s.SectionIds is null||s.SectionIds.Count is <1 or >60||s.SectionIds.Distinct().Count()!=s.SectionIds.Count)||input.Sources.Select(s=>s.DocumentId).Distinct().Count()!=input.Sources.Count)return Results.BadRequest(new{message="Укажите тему, предмет, уровень, язык и корректные источники."});
            var owner=Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);var excerpts=new List<SourceExcerpt>();
            foreach(var selection in input.Sources){var doc=await db.SourceDocuments.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==selection.DocumentId&&x.TeacherId==owner,ct);if(doc is null)return Results.NotFound();var sections=JsonSerializer.Deserialize<List<SourceSection>>(doc.Sections,ControlledLearning.Json)!;
                if(selection.SectionIds.Any(id=>sections.All(s=>s.Id!=id)))return Results.BadRequest(new{message="Выбранный фрагмент источника не найден."});
                excerpts.AddRange(sections.Where(s=>selection.SectionIds.Contains(s.Id)).Select(s=>new SourceExcerpt(doc.Id,s.Id,doc.Name,s.Label,s.Text)));}
            if(excerpts.Count>60||excerpts.Sum(s=>s.Text.Length)>50000)return Results.BadRequest(new{message="Выберите до 60 фрагментов общим объёмом до 50 000 символов."});
            try{var (run,goals)=await recorder.Record(owner,"LearningObjectives","brief-objectives-v1",input.Material,excerpts,ai,async()=>{
                var proposed=await ai.SuggestFromBriefAsync(input.Material,excerpts,ct);
                if(!Valid(proposed,true)||proposed.Count>8)throw new AiUnavailableException("AI предложил некорректные цели. Измените вводные или добавьте цели вручную.");
                return proposed.Select(x=>x.Trim()).ToList();},ct);
                return Results.Ok(new{Objectives=goals,GenerationRunId=run.Id});
            }catch(AiUnavailableException ex){return Results.Problem(ex.Message,statusCode:503);}catch(HttpRequestException){return Results.Problem("Не удалось связаться с AI-провайдером.",statusCode:503);}catch(TaskCanceledException)when(!ct.IsCancellationRequested){return Results.Problem("AI не ответил вовремя. Введите цели вручную или повторите запрос.",statusCode:504);}
        }).RequireAuthorization().RequireRateLimiting("ai");
    }
    public static async Task SaveInitialPlan(Material material,List<string>? goals,MaterialDbContext db,ControlledLearning learning,CancellationToken ct)
    {
        if(goals is null)return;
        var context=await learning.Context(material,ct);
        db.LearningPlans.Add(new MaterialLearningPlan{MaterialId=material.Id,ConfirmedRevision=context.RevisionId,Objectives=JsonSerializer.Serialize(goals.Select(x=>new LearningObjective(Guid.NewGuid(),x.Trim())),ControlledLearning.Json)});
        await db.SaveChangesAsync(ct);
    }
}
