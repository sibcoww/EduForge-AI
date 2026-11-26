using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EduForge.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class SeparateMaterialAndTestPreferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_AiPreferenceTemplate_TeacherId_NormalizedName",
                table: "AiPreferenceTemplate");

            migrationBuilder.AddColumn<string>(
                name: "Purpose",
                table: "AiPreferenceTemplate",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "Material");

            migrationBuilder.CreateIndex(
                name: "IX_AiPreferenceTemplate_TeacherId_Purpose_NormalizedName",
                table: "AiPreferenceTemplate",
                columns: new[] { "TeacherId", "Purpose", "NormalizedName" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_AiPreferenceTemplate_TeacherId_Purpose_NormalizedName",
                table: "AiPreferenceTemplate");

            migrationBuilder.DropColumn(
                name: "Purpose",
                table: "AiPreferenceTemplate");

            migrationBuilder.CreateIndex(
                name: "IX_AiPreferenceTemplate_TeacherId_NormalizedName",
                table: "AiPreferenceTemplate",
                columns: new[] { "TeacherId", "NormalizedName" },
                unique: true);
        }
    }
}
