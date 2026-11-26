namespace EduForge.Application;

public record MaterialTeachingContext(string Level, string Language, string Requirements);
public interface ILearningObjectivesAiService
{
    Task<List<string>> SuggestObjectivesAsync(string title, List<SourceBlock> blocks, MaterialTeachingContext context, CancellationToken ct);
    Task<List<string>> SuggestFromBriefAsync(GenerateMaterial brief, List<SourceExcerpt> sources, CancellationToken ct)
        => SuggestObjectivesAsync(brief.Topic, sources.Count>0?sources.Select(s=>new SourceBlock(s.SectionId,"paragraph",s.Text)).ToList():[new(Guid.NewGuid(),"paragraph",brief.Subject+": "+brief.Topic)],new(brief.Level,brief.Language,brief.Requirements),ct);
}
