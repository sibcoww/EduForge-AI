namespace EduForge.Domain;

public sealed class SubjectEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string NormalizedName { get; set; } = "";
    public string Status { get; set; } = "Pending";
    public string Reason { get; set; } = "";
    public Guid Version { get; set; } = Guid.NewGuid();
}
public sealed class AiPreferenceTemplate
{
    public string Purpose { get; set; } = "Material";
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TeacherId { get; set; }
    public string Name { get; set; } = "";
    public string NormalizedName { get; set; } = "";
    public string Requirements { get; set; } = "";
    public Guid Version { get; set; } = Guid.NewGuid();
}
