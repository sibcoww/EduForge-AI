using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;
namespace EduForge.Tests;
public sealed class TeachingCatalogTests
{
    [Fact]
    public async Task MaterialAndTestPreferencesAreSeparate(){
        using var factory=new ApiFactory();using var client=factory.Browser();await Login(client,"wish-purpose@example.test");
        foreach(var purpose in new[]{"Material","Test"}) (await client.PostAsJsonAsync("/api/preference-templates/remember",new{name="Простые формулировки",purpose})).EnsureSuccessStatusCode();
        var materials=(await client.GetFromJsonAsync<JsonElement[]>("/api/preference-templates?purpose=Material"))!;
        var tests=(await client.GetFromJsonAsync<JsonElement[]>("/api/preference-templates?purpose=Test"))!;
        Assert.Single(materials);Assert.Single(tests);Assert.NotEqual(materials[0].GetProperty("id").GetGuid(),tests[0].GetProperty("id").GetGuid());
        Assert.Equal("Test",tests[0].GetProperty("purpose").GetString());
    }
    [Fact]
    public async Task EnteredWishesAreRememberedWithoutDuplicatesAndLongTextIsPreserved(){
        using var factory=new ApiFactory();using var client=factory.Browser();await Login(client,"wish-chips@example.test");
        var first=await client.PostAsJsonAsync("/api/preference-templates/remember",new{name="Дети 10–14 лет"});first.EnsureSuccessStatusCode();var initial=await first.Content.ReadFromJsonAsync<JsonElement>();
        var duplicate=await client.PostAsJsonAsync("/api/preference-templates/remember",new{name=" дети   10–14 лет "});duplicate.EnsureSuccessStatusCode();
        Assert.Equal(initial.GetProperty("id").GetGuid(),(await duplicate.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid());
        var text=string.Join(" ",Enumerable.Repeat("Подробные примеры для начинающих",20));
        var longWish=await client.PostAsJsonAsync("/api/preference-templates/remember",new{name=text});longWish.EnsureSuccessStatusCode();var saved=await longWish.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(text,saved.GetProperty("requirements").GetString());Assert.True(saved.GetProperty("name").GetString()!.Length<=100);
        Assert.Equal(2,(await client.GetFromJsonAsync<JsonElement[]>("/api/preference-templates"))!.Length);
    }
    static async Task Login(HttpClient client,string email){var r=await client.PostAsJsonAsync("/api/auth/register",new{email,name="Teacher",password="Synthetic test password only!"});r.EnsureSuccessStatusCode();client.DefaultRequestHeaders.Add("Cookie",r.Headers.GetValues("Set-Cookie").Single().Split(';')[0]);}
    [Fact]
    public async Task TemplatesArePrivateVersionedAndNamesAreUniquePerTeacher(){
        using var factory=new ApiFactory();using var a=factory.Browser();using var b=factory.Browser();await Login(a,"templates-a@example.test");await Login(b,"templates-b@example.test");
        var r=await a.PostAsJsonAsync("/api/preference-templates",new{name="10–14 лет",requirements="Занятие 80 минут. Объясняй простыми словами."});r.EnsureSuccessStatusCode();var t=await r.Content.ReadFromJsonAsync<JsonElement>();var id=t.GetProperty("id").GetGuid();var version=t.GetProperty("version").GetGuid();
        Assert.Empty((await b.GetFromJsonAsync<JsonElement[]>("/api/preference-templates"))!);
        Assert.Equal(HttpStatusCode.NotFound,(await b.PutAsJsonAsync($"/api/preference-templates/{id}",new{name="Changed",requirements="Other",version})).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await b.DeleteAsync($"/api/preference-templates/{id}?version={version}")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await a.PostAsJsonAsync("/api/preference-templates",new{name=" 10–14 лет ",requirements="Other"})).StatusCode);
        (await b.PostAsJsonAsync("/api/preference-templates",new{name="10–14 лет",requirements="Independent"})).EnsureSuccessStatusCode();
        (await a.PutAsJsonAsync($"/api/preference-templates/{id}",new{name="10–14 лет",requirements="Updated",version})).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict,(await a.DeleteAsync($"/api/preference-templates/{id}?version={version}")).StatusCode);
        var latest=(await a.GetFromJsonAsync<JsonElement[]>("/api/preference-templates"))!.Single();
        (await a.DeleteAsync($"/api/preference-templates/{id}?version={latest.GetProperty("version").GetGuid()}")).EnsureSuccessStatusCode();
        Assert.Empty((await a.GetFromJsonAsync<JsonElement[]>("/api/preference-templates"))!);
    }
    [Fact]
    public async Task SubjectsNeedAdminApprovalWhileCustomMaterialsRemainAllowed(){
        using var factory=new ApiFactory{AdminEmail="catalog-admin@example.test"};using var user=factory.Browser();using var admin=factory.Browser();await Login(user,"catalog-user@example.test");await Login(admin,"catalog-admin@example.test");
        var proposal=await user.PostAsJsonAsync("/api/subjects",new{name="Авторский   курс"});proposal.EnsureSuccessStatusCode();var entry=await proposal.Content.ReadFromJsonAsync<JsonElement>();var id=entry.GetProperty("id").GetGuid();
        var duplicate=await user.PostAsJsonAsync("/api/subjects",new{name=" авторский курс "});Assert.Equal(id,(await duplicate.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid());
        Assert.DoesNotContain((await user.GetFromJsonAsync<JsonElement[]>("/api/subjects"))!,x=>x.GetProperty("id").GetGuid()==id);
        Assert.Equal(HttpStatusCode.Forbidden,(await user.GetAsync("/api/admin/subjects")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await user.PutAsJsonAsync($"/api/admin/subjects/{id}",new{name="Авторский курс",status="Approved",reason="",version=Guid.NewGuid()})).StatusCode);
        (await user.PostAsJsonAsync("/api/materials",new{title="Lesson",subject="Авторский курс",content="Text"})).EnsureSuccessStatusCode();
        var pending=(await admin.GetFromJsonAsync<JsonElement[]>("/api/admin/subjects"))!.Single(x=>x.GetProperty("id").GetGuid()==id);var version=pending.GetProperty("version").GetGuid();
        (await admin.PutAsJsonAsync($"/api/admin/subjects/{id}",new{name="Авторский курс",status="Approved",reason="",version})).EnsureSuccessStatusCode();
        Assert.Contains((await user.GetFromJsonAsync<JsonElement[]>("/api/subjects"))!,x=>x.GetProperty("id").GetGuid()==id);
        Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync($"/api/admin/subjects/{id}",new{name="Авторский курс",status="Rejected",reason="Stale",version})).StatusCode);
        var approved=(await admin.GetFromJsonAsync<JsonElement[]>("/api/admin/subjects"))!.Single(x=>x.GetProperty("id").GetGuid()==id);
        (await admin.PutAsJsonAsync($"/api/admin/subjects/{id}",new{name="Авторский курс",status="Rejected",reason="Не подходит для общих рекомендаций",version=approved.GetProperty("version").GetGuid()})).EnsureSuccessStatusCode();
        Assert.DoesNotContain((await user.GetFromJsonAsync<JsonElement[]>("/api/subjects"))!,x=>x.GetProperty("id").GetGuid()==id);
        Assert.Single((await user.GetFromJsonAsync<JsonElement[]>("/api/materials"))!);
    }
}
