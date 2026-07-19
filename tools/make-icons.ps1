# ClearTube — generates icons/icon{16,32,48,128}.png
# Run: powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1

Add-Type -AssemblyName System.Drawing

$outDir = Join-Path (Split-Path $PSScriptRoot -Parent) 'icons'
New-Item -ItemType Directory -Force $outDir | Out-Null

function New-Icon([int]$size, [string]$path) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)

    # Rounded-rect background with sky gradient
    $r = [Math]::Max(2, [Math]::Round($size * 0.22))
    $d = $r * 2
    $bgPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $bgPath.AddArc(0, 0, $d, $d, 180, 90)
    $bgPath.AddArc($size - $d - 1, 0, $d, $d, 270, 90)
    $bgPath.AddArc($size - $d - 1, $size - $d - 1, $d, $d, 0, 90)
    $bgPath.AddArc(0, $size - $d - 1, $d, $d, 90, 90)
    $bgPath.CloseFigure()

    $rect = New-Object System.Drawing.Rectangle 0, 0, $size, $size
    $c1 = [System.Drawing.Color]::FromArgb(255, 56, 189, 248)   # sky
    $c2 = [System.Drawing.Color]::FromArgb(255, 37, 99, 235)    # blue
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $c1, $c2, 55)
    $g.FillPath($brush, $bgPath)

    # White shield
    $p = @(
        @(0.50, 0.10), @(0.80, 0.20), @(0.80, 0.54),
        @(0.68, 0.74), @(0.50, 0.88), @(0.32, 0.74), @(0.20, 0.54), @(0.20, 0.20)
    )
    $shield = $p | ForEach-Object {
        New-Object System.Drawing.PointF ([float]($_[0] * $size)), ([float]($_[1] * $size))
    }
    $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
    $g.FillPolygon($white, $shield)

    # Blue play triangle inside the shield
    $t = @( @(0.42, 0.32), @(0.42, 0.62), @(0.66, 0.47) )
    $tri = $t | ForEach-Object {
        New-Object System.Drawing.PointF ([float]($_[0] * $size)), ([float]($_[1] * $size))
    }
    $blue = New-Object System.Drawing.SolidBrush $c2
    $g.FillPolygon($blue, $tri)

    $g.Dispose()
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "created $path"
}

foreach ($s in 16, 32, 48, 128) {
    New-Icon $s (Join-Path $outDir "icon$s.png")
}
