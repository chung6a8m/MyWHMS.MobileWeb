using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using MyWHMS.Administration;

var connectionString = Environment.GetEnvironmentVariable("MW01B_SQL");
var settings = new SqlConnectionStringBuilder(connectionString);
if (settings.DataSource != @"(localdb)\MSSQLLocalDB" || settings.InitialCatalog != "MyWhmsMobileB_Trial" || !settings.IntegratedSecurity)
    throw new InvalidOperationException("Unexpected fixture database.");
var clock = new FixtureClock();
using var host = MyWHMS.Program.CreateHostBuilder(new string[] {
    "--urls", "http://127.0.0.1:5181",
    "--applicationName", "MyWHMS.Web", "--environment", "Production",
    "--Data:Default:ConnectionString", connectionString!,
    "--Data:Default:ProviderName", "Microsoft.Data.SqlClient",
    "--DataProtection:FolderPath", Environment.GetEnvironmentVariable("MW01B_KEYS")!,
    "--BackgroundJobs:Enabled", "false", "--Logging:LogLevel:Default", "Warning",
    "--UseForwardedHeaders", "True", "--AccountRateLimit:PermitLimit", "64"
}).ConfigureWebHost(web => web.ConfigureServices(services =>
    services.PostConfigure<CookieAuthenticationOptions>(CookieAuthenticationDefaults.AuthenticationScheme,
        options => options.TimeProvider = clock))).Build();
await host.StartAsync();
await using var sql = new SqlConnection(connectionString);
await sql.OpenAsync();
string[] passwords = [Guid.NewGuid().ToString("N"), Guid.NewGuid().ToString("N"), Guid.NewGuid().ToString("N")];
int[] accounts = new int[3];
for (var index = 0; index < passwords.Length; index++) {
    string? salt = null;
    var hash = UserHelper.GenerateHash(passwords[index], ref salt);
    using var command = new SqlCommand(index == 0 ? """
        UPDATE dbo.Users SET PasswordHash = @hash, PasswordSalt = @salt
        OUTPUT inserted.UserId WHERE Username = N'admin';
        """ : """
        IF EXISTS (SELECT 1 FROM dbo.Users WHERE Username = @name)
            UPDATE dbo.Users SET PasswordHash = @hash, PasswordSalt = @salt, IsActive = 1
            OUTPUT inserted.UserId WHERE Username = @name;
        ELSE INSERT dbo.Users (Username, DisplayName, Email, NormalizedUsername, NormalizedEmail,
            Source, PasswordHash, PasswordSalt, InsertDate, InsertUserId, IsActive)
        OUTPUT inserted.UserId
        VALUES (@name, @name, @mail, UPPER(@name), UPPER(@mail), N'site', @hash, @salt, SYSUTCDATETIME(), @admin, 1);
        """, sql);
    var username = "mobile-test-" + index;
    command.Parameters.AddWithValue("@hash", hash);
    command.Parameters.AddWithValue("@salt", salt);
    command.Parameters.AddWithValue("@name", username);
    command.Parameters.AddWithValue("@mail", username + "@example.test");
    command.Parameters.AddWithValue("@admin", accounts[0]);
    accounts[index] = (int)(await command.ExecuteScalarAsync())!;
}
using var identity = new SqlCommand("IF NOT EXISTS (SELECT 1 FROM dbo.SalesOrder) DBCC CHECKIDENT ('dbo.SalesOrder', RESEED, 9007199254740993);", sql);
await identity.ExecuteNonQueryAsync();
using var sqlVersionCommand = new SqlCommand("SELECT CONVERT(varchar(32), SERVERPROPERTY('ProductVersion'));", sql);
var sqlVersion = (string)(await sqlVersionCommand.ExecuteScalarAsync())!;
var start = new ProcessStartInfo("node") {
    CreateNoWindow = true, UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true,
};
start.ArgumentList.Add(Environment.GetEnvironmentVariable("MW01B_BROWSER")!);
var backendAssemblyPath = typeof(MyWHMS.Program).Assembly.Location;
string backendAssemblySha256;
using (var backendAssemblyFile = File.OpenRead(backendAssemblyPath))
    backendAssemblySha256 = Convert.ToHexString(SHA256.HashData(backendAssemblyFile)).ToLowerInvariant();
using var browser = Process.Start(start)!;
await browser.StandardInput.WriteLineAsync(JsonSerializer.Serialize(new {
    passwords, accounts, sqlVersion, runtimeVersion = Environment.Version.ToString(), hostPid = Environment.ProcessId,
    backendAssemblyPath, backendAssemblySha256,
}));
using var deadline = new CancellationTokenSource(TimeSpan.FromMinutes(6));
try {
    while (await browser.StandardOutput.ReadLineAsync(deadline.Token) is { } line) {
        if (line == "expire") {
            clock.Advance(TimeSpan.FromMinutes(31));
            await browser.StandardInput.WriteLineAsync("expired");
        } else if (line == "stop-host" && Environment.GetEnvironmentVariable("MW01D_TRIAL_ROOT") is not null) {
            await host.StopAsync();
            await browser.StandardInput.WriteLineAsync("host-stopped");
        } else {
            Console.WriteLine(line);
        }
    }
    await browser.WaitForExitAsync(deadline.Token);
    return browser.ExitCode;
} finally {
    if (!browser.HasExited)
        browser.Kill(entireProcessTree: true);
    await host.StopAsync();
}

sealed class FixtureClock : TimeProvider
{
    private TimeSpan offset;
    internal void Advance(TimeSpan amount) => offset += amount;
    public override DateTimeOffset GetUtcNow() => DateTimeOffset.UtcNow.Add(offset);
}
