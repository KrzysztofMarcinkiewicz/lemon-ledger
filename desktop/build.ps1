# Builds dist\LemonLedger.exe: a small Windows launcher with index.html embedded.
# Needs only Windows (.NET Framework 4 C# compiler). Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File desktop\build.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { $csc = Join-Path $env:WINDIR "Microsoft.NET\Framework\v4.0.30319\csc.exe" }
if (-not (Test-Path $csc)) { throw "C# compiler not found. It ships with .NET Framework 4, part of Windows 10 and 11." }
New-Item -ItemType Directory -Force $dist | Out-Null

# Draw a lemon icon (256x256 PNG wrapped in an .ico container).
Add-Type -AssemblyName System.Drawing
$size = 256
$bmp = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)
$leaf = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(55, 132, 86))
$g.TranslateTransform(170, 62); $g.RotateTransform(-35)
$g.FillEllipse($leaf, -18, -42, 36, 84)
$g.ResetTransform()
$g.TranslateTransform(128, 140); $g.RotateTransform(-25)
$g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(217, 182, 54))), -104, -78, 208, 160)
$g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 223, 81))), -98, -80, 196, 150)
$g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(140, 255, 248, 200))), -60, -58, 70, 34)
$g.Dispose()
$png = New-Object System.IO.MemoryStream
$bmp.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
$pngBytes = $png.ToArray()
$ico = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $ico
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]1)          # ICONDIR: reserved, type icon, 1 image
$w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0)  # 256x256, no palette
$w.Write([UInt16]1); $w.Write([UInt16]32)                              # planes, bits per pixel
$w.Write([UInt32]$pngBytes.Length); $w.Write([UInt32]22)               # size, offset
$w.Write($pngBytes); $w.Flush()
$iconPath = Join-Path $dist "lemon.ico"
[System.IO.File]::WriteAllBytes($iconPath, $ico.ToArray())

$out = Join-Path $dist "LemonLedger.exe"
& $csc /nologo /target:winexe /optimize+ /out:$out /win32icon:$iconPath `
  "/resource:$(Join-Path $root 'index.html'),index.html" `
  /reference:System.Windows.Forms.dll `
  (Join-Path $PSScriptRoot "LemonLedger.cs")
if ($LASTEXITCODE -ne 0) { throw "Compile failed." }
Remove-Item $iconPath
Write-Host ("Built {0} ({1:N0} KB)" -f $out, ((Get-Item $out).Length / 1KB))
