using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace EduForge.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddTeachingCatalogAndPreferenceTemplates : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AiPreferenceTemplate",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TeacherId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    NormalizedName = table.Column<string>(type: "text", nullable: false),
                    Requirements = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    Version = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AiPreferenceTemplate", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AiPreferenceTemplate_Teachers_TeacherId",
                        column: x => x.TeacherId,
                        principalTable: "Teachers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SubjectEntry",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    NormalizedName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Status = table.Column<string>(type: "text", nullable: false),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Version = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubjectEntry", x => x.Id);
                });

            migrationBuilder.InsertData(
                table: "SubjectEntry",
                columns: new[] { "Id", "Name", "NormalizedName", "Reason", "Status", "Version" },
                values: new object[,]
                {
                    { new Guid("974df4f7-4311-40c8-8d29-000000000001"), "HTML", "HTML", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000001") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000002"), "CSS", "CSS", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000002") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000003"), "JavaScript", "JAVASCRIPT", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000003") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000004"), "TypeScript", "TYPESCRIPT", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000004") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000005"), "Python", "PYTHON", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000005") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000006"), "Алгоритмы", "АЛГОРИТМЫ", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000006") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000007"), "Анализ данных", "АНАЛИЗ ДАННЫХ", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000007") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000008"), "C#", "C#", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000008") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000009"), "SQL", "SQL", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000009") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000010"), "3D-моделирование", "3D-МОДЕЛИРОВАНИЕ", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000010") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000011"), "Tinkercad", "TINKERCAD", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000011") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000012"), "SketchUp", "SKETCHUP", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000012") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000013"), "Blender", "BLENDER", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000013") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000014"), "Дизайн", "ДИЗАЙН", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000014") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000015"), "Типографика", "ТИПОГРАФИКА", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000015") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000016"), "Figma", "FIGMA", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000016") },
                    { new Guid("974df4f7-4311-40c8-8d29-000000000017"), "Photoshop", "PHOTOSHOP", "", "Approved", new Guid("974df4f7-4311-40c8-8d29-000000000017") }
                });

            migrationBuilder.CreateIndex(
                name: "IX_AiPreferenceTemplate_TeacherId_NormalizedName",
                table: "AiPreferenceTemplate",
                columns: new[] { "TeacherId", "NormalizedName" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SubjectEntry_NormalizedName",
                table: "SubjectEntry",
                column: "NormalizedName",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AiPreferenceTemplate");

            migrationBuilder.DropTable(
                name: "SubjectEntry");
        }
    }
}
