using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

// GUI subsystem: launching the game never allocates a console window.
internal static class PreviewLauncher
{
    [STAThread]
    private static int Main()
    {
        string root = AppDomain.CurrentDomain.BaseDirectory;
        string script = Path.Combine(root, "tools", "launch-preview.ps1");
        try
        {
            if (!File.Exists(script)) throw new FileNotFoundException("Oyun başlatma dosyası bulunamadı.", script);
            string powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),
                "WindowsPowerShell", "v1.0", "powershell.exe");
            var start = new ProcessStartInfo(powershell,
                "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + script + "\"");
            start.WorkingDirectory = root;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            start.WindowStyle = ProcessWindowStyle.Hidden;
            using (Process child = Process.Start(start))
            {
                child.WaitForExit();
                return child.ExitCode;
            }
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "TikMnG · Yukarı Bak", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
