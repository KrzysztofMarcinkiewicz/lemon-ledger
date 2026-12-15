// Lemon Ledger desktop launcher (Windows).
//
// The game's index.html is embedded in this exe. On launch it is written to
// %LOCALAPPDATA%\LemonLedger\index.html and opened in an app-mode window of Edge
// (or Chrome/Brave), with its own profile folder so the best score persists.
// If no such browser is found, the default browser opens the file instead.
//
// Built by desktop\build.ps1 with the C# compiler that ships with Windows (.NET Framework 4).
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

static class LemonLedger
{
    [STAThread]
    static void Main()
    {
        try
        {
            string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LemonLedger");
            Directory.CreateDirectory(home);
            string page = Path.Combine(home, "index.html");
            WriteIfChanged(page, ReadEmbeddedGame());

            string url = new Uri(page).AbsoluteUri;
            string browser = FindBrowser();
            if (browser == null)
            {
                Process.Start(new ProcessStartInfo(page) { UseShellExecute = true });
                return;
            }

            string profile = Path.Combine(home, "profile");
            string args = "--app=\"" + url + "\" --user-data-dir=\"" + profile + "\"" +
                          " --no-first-run --no-default-browser-check --window-size=1180,900";
            Process.Start(new ProcessStartInfo(browser, args) { UseShellExecute = false });
        }
        catch (Exception error)
        {
            MessageBox.Show("Lemon Ledger could not start:\n\n" + error.Message, "Lemon Ledger",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static byte[] ReadEmbeddedGame()
    {
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("index.html"))
        using (MemoryStream copy = new MemoryStream())
        {
            if (stream == null) throw new InvalidOperationException("The game file is missing from this build.");
            stream.CopyTo(copy);
            return copy.ToArray();
        }
    }

    // Only rewrite when the embedded game differs, so a newer exe updates the copy on disk.
    static void WriteIfChanged(string path, byte[] content)
    {
        if (File.Exists(path))
        {
            byte[] existing = File.ReadAllBytes(path);
            if (existing.Length == content.Length && Convert.ToBase64String(existing) == Convert.ToBase64String(content)) return;
        }
        File.WriteAllBytes(path, content);
    }

    // Chromium browsers that support --app windows, in order of preference.
    static string FindBrowser()
    {
        string[] exes = { "msedge.exe", "chrome.exe", "brave.exe" };
        foreach (string exe in exes)
        {
            foreach (RegistryKey root in new[] { Registry.CurrentUser, Registry.LocalMachine })
            {
                using (RegistryKey key = root.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe))
                {
                    string path = key == null ? null : key.GetValue(null) as string;
                    if (!string.IsNullOrEmpty(path) && File.Exists(path.Trim('"'))) return path.Trim('"');
                }
            }
        }
        string[] fallbacks =
        {
            @"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe",
            @"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe",
            @"%ProgramFiles%\Google\Chrome\Application\chrome.exe",
            @"%LocalAppData%\Google\Chrome\Application\chrome.exe",
            @"%ProgramFiles%\BraveSoftware\Brave-Browser\Application\brave.exe",
            @"%LocalAppData%\BraveSoftware\Brave-Browser\Application\brave.exe"
        };
        foreach (string candidate in fallbacks)
        {
            string path = Environment.ExpandEnvironmentVariables(candidate);
            if (File.Exists(path)) return path;
        }
        return null;
    }
}
