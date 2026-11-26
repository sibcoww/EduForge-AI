using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EduForge.Application;
using Xunit;
namespace EduForge.Tests;
public sealed class MaterialObjectiveFlowTests
{
    sealed class TopicAi : IAiService {
        public GenerateMaterial? Received;
        public Task<string> GenerateMaterialAsync(GenerateMaterial request,CancellationToken ct){Received=request;return Task.FromResult("Цикл for перебирает элементы. range(3) даёт 0, 1, 2.");}
        public Task<SaveQuiz> GenerateQuizAsync(string title,string materialText,GenerateQuiz input,CancellationToken ct)=>throw new NotSupportedException();
    }
    sealed class Objectives : ILearningObjectivesAiService {
        public GenerateMaterial? Brief;public List<SourceExcerpt>? Sources;
        public Task<List<string>> SuggestObjectivesAsync(string title,List<SourceBlock> blocks,MaterialTeachingContext context,CancellationToken ct)=>Task.FromResult(new List<string>{"Объяснять цикл for"});
        public Task<List<string>> SuggestFromBriefAsync(GenerateMaterial brief,List<SourceExcerpt> sources,CancellationToken ct){Brief=brief;Sources=sources;return Task.FromResult(new List<string>{"Объяснять цикл for","Определять результат range(3)"});}
    }
    static async Task Login(HttpClient client,string email){var r=await client.PostAsJsonAsync("/api/auth/register",new{email,name="Teacher",password="Synthetic test password only!"});r.EnsureSuccessStatusCode();client.DefaultRequestHeaders.Add("Cookie",r.Headers.GetValues("Set-Cookie").Single().Split(';')[0]);}
    [Fact]
    public async Task ProposesGoalsBeforeMaterialExistsAndPersistsSharedPlan(){
        var ai=new Objectives();var topic=new TopicAi();using var factory=new ApiFactory(topic){ObjectivesAi=ai};using var client=factory.Browser();await Login(client,"brief-goals@example.test");
        var response=await client.PostAsJsonAsync("/api/ai/material/objectives",new{material=new{subject="Python",topic="Циклы for",requirements="Для детей 10–14 лет; 80 минут",level="Начинающий",language="Русский"},sources=Array.Empty<object>()});
        response.EnsureSuccessStatusCode();Assert.Equal("Циклы for",ai.Brief!.Topic);Assert.Contains("10–14",ai.Brief.Requirements);Assert.Empty(ai.Sources!);
        var goals=(await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("objectives").EnumerateArray().Select(x=>x.GetString()!).ToArray();
        var generated=await client.PostAsJsonAsync("/api/ai/material",new{subject="Python",topic="Циклы",requirements="Для детей 10–14 лет; 80 минут",objectives=goals});generated.EnsureSuccessStatusCode();var result=await generated.Content.ReadFromJsonAsync<JsonElement>();Assert.Equal(goals,topic.Received!.Objectives);
        var created=await client.PostAsJsonAsync("/api/materials",new{title="Циклы",subject="Python",content=result.GetProperty("content").GetString(),generationRunId=result.GetProperty("generationRunId").GetGuid(),objectives=goals});created.EnsureSuccessStatusCode();var id=(await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var context=await client.GetFromJsonAsync<LearningContext>($"/api/materials/{id}/learning");Assert.Equal(goals,context!.Objectives.Select(x=>x.Text));Assert.False(context.PlanNeedsReview);
        using var other=factory.Browser();await Login(other,"brief-goals-other@example.test");Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync($"/api/materials/{id}/learning")).StatusCode);
        (await client.PutAsJsonAsync($"/api/materials/{id}",new{title="Циклы",subject="Python",content="Объяснение изменено"})).EnsureSuccessStatusCode();
        Assert.True((await client.GetFromJsonAsync<LearningContext>($"/api/materials/{id}/learning"))!.PlanNeedsReview);
    }
    [Fact]
    public async Task InvalidGoalsAndForeignSourcesAreRejected(){
        using var factory=new ApiFactory{ObjectivesAi=new Objectives()};using var client=factory.Browser();await Login(client,"brief-invalid@example.test");
        var bad=await client.PostAsJsonAsync("/api/materials",new{title="Test",subject="Python",content="Text",objectives=new[]{"Duplicate","duplicate"}});Assert.Equal(HttpStatusCode.BadRequest,bad.StatusCode);
        var foreign=await client.PostAsJsonAsync("/api/ai/material/objectives",new{material=new{subject="Python",topic="Циклы",requirements=""},sources=new[]{new{documentId=Guid.NewGuid(),sectionIds=new[]{Guid.NewGuid()}}}});Assert.Equal(HttpStatusCode.NotFound,foreign.StatusCode);
        var invalid=await client.PostAsJsonAsync("/api/ai/material",new{subject="Python",topic="Циклы",requirements="",objectives=Array.Empty<string>()});Assert.Equal(HttpStatusCode.BadRequest,invalid.StatusCode);
    }
}
